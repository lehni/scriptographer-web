import { shallowRef } from 'vue'
import type { PaperScope } from 'paper/hosted'
import type { Project } from '../project/Project.ts'
import { createScriptScope } from '../scope.ts'
import type { Storage } from '../storage/Storage.ts'
import type { Step } from '../ui/ComponentsForm.vue'
import type { Core, PaletteEventType } from './core.ts'
import { getScriptName } from './useScripts.ts'

// What the console's code runs as, which names its steps:
const consoleURL = 'scriptographer://local/scripts/Console'

type Script = {
  url: string
  scope: PaperScope
  preferences: string | null
  // While it loads, its changes wait for it to be done:
  isLoading: boolean
  commit(): void
}

// Runs scripts on a project, side by side, each in a scope of its own, with
// each run and each later change as a unit of work named after the script.
// The view sends its mouse and key events to one tool: the one picked last.
export class ScriptRunner {
  core: Core
  project: Project
  storage: Storage
  onError: (error: unknown, url: string) => void
  // For what the shell shows of a script, as its palettes:
  onStop: ((url: string) => void) | null
  // The URLs of the running scripts, in the order they started:
  running = shallowRef<string[]>([])
  // The URLs of the running scripts that have a tool, for the toolbar:
  tools = shallowRef<string[]>([])
  // The URL of the script whose tool the view uses:
  tool = shallowRef<string | null>(null)
  // The cursor that this tool asks for, if any:
  cursor = shallowRef<string | null>(null)
  #scripts = new Map<string, Script>()
  // While a drag lasts, its changes wait for it to end:
  #isDragging = false
  // The URL of the script whose tool the view uses meanwhile, see lend():
  #lent: string | null = null
  #frame: number | null = null

  constructor({
    core,
    project,
    storage,
    onError,
    onStop = null
  }: Pick<ScriptRunner, 'core' | 'project' | 'storage' | 'onError'> &
    Partial<Pick<ScriptRunner, 'onStop'>>) {
    this.core = core
    this.project = project
    this.storage = storage
    this.onError = onError
    this.onStop = onStop
  }

  // The URL of the script a prompt belongs to: the one that loads last, or
  // else the picked tool, from whose handlers prompts come later.
  get asking() {
    return (
      [...this.#scripts.values()].findLast(script => script.isLoading)?.url ??
      this.tool.value
    )
  }

  // Runs the script at `url`, anew when it runs already.
  async run(url: string, source: string) {
    const { core, project, storage } = this
    this.beginWork()
    this.stop(url)
    const script: Script = {
      url,
      scope: createScriptScope(project),
      preferences: null,
      isLoading: true,
      commit: () => this.#commit(script)
    }
    // Before waiting, so that a run started meanwhile stops this one:
    this.#scripts.set(url, script)
    this.#update()
    this.#requestFrame()
    script.preferences = (
      ((await storage.getSetting(`preferences:${url}`)) as string) ?? null
    )
    // Unless it was stopped while it waited, for its preferences or a prompt:
    const isRunning = () => this.#scripts.get(url) === script
    if (isRunning()) {
      core.setScript(script.scope, null, null, script.preferences)
      try {
        await core.executeScript(script.scope, source, url)
      } catch (error) {
        this.onError(error, url)
      }
    }
    if (isRunning()) {
      script.isLoading = false
      script.commit()
      const { tool } = script.scope
      if (tool) {
        // Tools change their cursor with what is below it:
        tool.on('mousemove', () => this.#updateCursor())
        this.pick(url)
      }
      this.#update()
    }
  }

  // Runs code that ends when its run does: what is typed into the console,
  // or what comes from elsewhere under a URL of its own, which names its step.
  async evaluate(source: string, url = consoleURL) {
    await this.run(url, source)
    this.stop(url)
  }

  // Makes the tool of the script at `url` the one the view uses, and tells
  // both tools, as Tool#activate() does within one scope. Returns whether
  // the script has a tool, which it may have gained only in its source.
  pick(url: string): boolean {
    const previous = this.#getTool(this.tool.value)
    const tool = this.#getTool(url)
    if (tool) {
      if (tool !== previous) {
        previous?.emit('deactivate')
        tool.emit('activate', previous)
      }
      this.tool.value = url
      this.#useTool()
    }
    return !!tool
  }

  // Lends the view to the tool of the script at `url` for a while, as long
  // as a key is held, and gives it back to the picked tool with null.
  // Neither tool is told, so the picked one goes on where it was. A drag
  // ends with the tool that it began with.
  lend(url: string | null) {
    this.#lent = url
    if (!this.#isDragging) {
      this.#useTool()
    }
  }

  // Ends a unit of work of the script at `url` that the runner can't see
  // end, as after a prompt of its handlers.
  commit(url: string) {
    const script = this.#scripts.get(url)
    if (script) {
      script.commit()
    }
  }

  // Begins a unit of work, of a script that runs or of the person, which the
  // shell tells of. What an animation changed until now becomes a step of
  // its own first, so that the work's step holds only what the work did.
  // The changes of a press wait for endWork().
  beginWork(isPress = false) {
    if (!this.#isDragging && this.project.view!.responds('frame')) {
      this.project.commit('Animation')
    }
    this.#isDragging ||= isPress
  }

  // Ends the work of a press or a key as a step of the script whose tool the
  // view uses, named after it. The shell tells of it once all else handled
  // the event, as tools may keep their other handlers from hearing it.
  endWork() {
    const { tool } = this.project.view!.scope
    this.#isDragging = false
    for (const script of this.#scripts.values()) {
      if (tool && script.scope.tool === tool) {
        script.commit()
      }
    }
    // The tool that a drag began with also ended it, see lend():
    this.#useTool()
  }

  // Ends the work that the scripts did on their own since the last frame, in
  // timers or after waiting, as a step. While anything animates, its frames
  // are no steps: an animation becomes one when it stops, or where other
  // work begins, see beginWork().
  endFrame() {
    const isStep = !this.project.view!.responds('frame')
    for (const script of [...this.#scripts.values()]) {
      this.#commit(script, { isStep })
    }
  }

  stop(url: string) {
    const script = this.#scripts.get(url)
    if (script) {
      // First, as the commit of what onStop changed would stop it again:
      this.#scripts.delete(url)
      if (this.tool.value === url) {
        script.scope.tool!.emit('deactivate')
      }
      try {
        this.core.stopScript(script.scope)
      } catch (error) {
        this.onError(error, url)
      }
      this.onStop?.(url)
      script.isLoading = false
      script.commit()
      if (this.tool.value === url) {
        this.project.view!.scope.tool = null!
        this.tool.value = null
        this.cursor.value = null
        this.#isDragging = false
      }
      script.scope.remove()
      this.#update()
    }
  }

  stopAll() {
    for (const url of [...this.#scripts.keys()].reverse()) {
      this.stop(url)
    }
  }

  // The palettes of the scripts that are new or changed since the last call.
  takePalettes() {
    return [...this.#scripts.values()].flatMap(({ url, scope }) =>
      this.core.takePalettes(scope).map(palette => ({ url, palette }))
    )
  }

  // What the person does in a palette is a step named `label`: after the
  // titled group of the component, or else the palette. The changes of a
  // value while it's dragged wait for the one that ends the drag.
  handlePaletteEvent(
    url: string,
    id: number,
    type: PaletteEventType,
    name?: string,
    value?: unknown,
    { label, isDragging }: Step = { isDragging: false }
  ) {
    const script = this.#scripts.get(url)
    if (script) {
      this.#isDragging = isDragging
      this.core.handlePaletteEvent(script.scope, id, type, name, value)
      this.#commit(script, { label })
    }
  }

  takeCanvas(url: string, id: number, name: string) {
    const script = this.#scripts.get(url)
    return script ? this.core.takeCanvas(script.scope, id, name) : null
  }

  // Calls endFrame() on each frame while scripts run.
  #requestFrame() {
    this.#frame ??= requestAnimationFrame(() => {
      this.#frame = null
      this.endFrame()
      if (this.#scripts.size) {
        this.#requestFrame()
      }
    })
  }

  #update() {
    const scripts = [...this.#scripts.values()]
    this.running.value = scripts.map(({ url }) => url)
    this.tools.value = scripts
      .filter(({ scope }) => scope.tool)
      .map(({ url }) => url)
  }

  #getTool(url: string | null) {
    return this.#scripts.get(url ?? '')?.scope.tool ?? null
  }

  // Gives the view the tool that it is lent to, or else the picked one.
  #useTool() {
    const tool = this.#getTool(this.#lent) ?? this.#getTool(this.tool.value)
    if (tool) {
      this.project.view!.scope.tool = tool
      this.#updateCursor()
    }
  }

  #updateCursor() {
    this.cursor.value = this.project.view!.scope.tool?.cursor ?? null
  }

  // Ends a unit of the script's work: a step, when it changed the project,
  // and its preferences, when it changed them. A script with nothing left
  // to do, no tool, handlers, palettes or timers, ends with it. Without
  // `isStep`, the project's changes wait, see endFrame().
  #commit(
    script: Script,
    { label = getScriptName(script.url), isStep = true } = {}
  ) {
    const { url, scope } = script
    if (!script.isLoading && !this.#isDragging) {
      if (isStep) {
        this.project.commit(label)
      }
      this.#updateCursor()
      // A script may make its tool later, in its handlers:
      if (!!scope.tool !== this.tools.value.includes(url)) {
        this.#update()
      }
      const preferences = this.core.getPreferences(scope)
      if (preferences !== script.preferences) {
        script.preferences = preferences
        this.storage.setSetting(`preferences:${url}`, preferences)
      }
      if (!this.core.keepsRunning(scope)) {
        this.stop(url)
      }
    }
  }
}
