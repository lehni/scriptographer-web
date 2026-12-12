import { shallowRef } from 'vue'
import type { PaperScope } from 'paper/hosted'
import type { Project } from '../project/Project.ts'
import { createScriptScope } from '../scope.ts'
import type { Storage } from '../storage/Storage.ts'
import type { Core } from './core.ts'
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
  // An animation's frames continue one step:
  commitFrame(): void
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
  // The URL of the script whose tool the view uses:
  tool = shallowRef<string | null>(null)
  #scripts = new Map<string, Script>()
  // While a drag lasts, its changes wait for it to end:
  #isDragging = false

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

  // The URL of the script that loads last, to which a prompt belongs:
  get loading() {
    return [...this.#scripts.values()].findLast(script => script.isLoading)?.url
  }

  // Runs the script at `url`, anew when it runs already.
  async run(url: string, source: string) {
    const { core, project, storage } = this
    this.stop(url)
    const script: Script = {
      url,
      scope: createScriptScope(project),
      preferences: (
        ((await storage.getSetting(`preferences:${url}`)) as string) ?? null
      ),
      isLoading: true,
      commit: () => this.#commit(script),
      commitFrame: () => this.#commit(script, { merge: true })
    }
    this.#scripts.set(url, script)
    this.#update()
    core.setScript(script.scope, null, null, script.preferences)
    try {
      await core.executeScript(script.scope, source, url)
    } catch (error) {
      this.onError(error, url)
    }
    // Unless it was stopped while it waited, as for a prompt:
    if (this.#scripts.get(url) === script) {
      script.isLoading = false
      script.commit()
      // After the script's own handlers, so that what each frame, drag or
      // key changes is a step of this script:
      project.view!.on('frame', script.commitFrame)
      const { tool } = script.scope
      if (tool) {
        tool.on({
          mousedown: () => (this.#isDragging = true),
          mouseup: () => {
            this.#isDragging = false
            script.commit()
          },
          keydown: script.commit
        })
        this.pick(url)
      }
    }
  }

  // Runs code typed into the console, which ends when its run does:
  async evaluate(source: string) {
    await this.run(consoleURL, source)
    this.stop(consoleURL)
  }

  // Makes the tool of the script at `url` the one the view uses, and tells
  // both tools, as Tool#activate() does within one scope.
  pick(url: string) {
    const { scope } = this.project.view!
    const previous = scope.tool
    const tool = this.#scripts.get(url)!.scope.tool!
    if (tool !== previous) {
      previous?.emit('deactivate')
      scope.tool = tool
      tool.emit('activate', previous)
    }
    this.tool.value = url
  }

  stop(url: string) {
    const script = this.#scripts.get(url)
    if (script) {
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
      this.project.view!.off('frame', script.commitFrame)
      if (this.tool.value === url) {
        this.project.view!.scope.tool = null!
        this.tool.value = null
        this.#isDragging = false
      }
      script.scope.remove()
      this.#scripts.delete(url)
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

  handlePaletteEvent(
    url: string,
    id: number,
    type: 'change' | 'click' | 'close',
    name?: string,
    value?: unknown
  ) {
    const script = this.#scripts.get(url)
    if (script) {
      this.core.handlePaletteEvent(script.scope, id, type, name, value)
    }
  }

  #update() {
    this.running.value = [...this.#scripts.keys()]
  }

  // Ends a unit of the script's work: a step, when it changed the project,
  // and its preferences, when it changed them.
  #commit(script: Script, options?: { merge: boolean }) {
    const { url, scope } = script
    if (!script.isLoading && !this.#isDragging) {
      this.project.commit(getScriptName(url), options)
      const preferences = this.core.getPreferences(scope)
      if (preferences !== script.preferences) {
        script.preferences = preferences
        this.storage.setSetting(`preferences:${url}`, preferences)
      }
    }
  }
}
