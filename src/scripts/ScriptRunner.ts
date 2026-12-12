import { shallowRef } from 'vue'
import type { PaperScope } from 'paper/hosted'
import type { Project } from '../project/Project.ts'
import { createScriptScope } from '../scope.ts'
import { getScriptName } from './useScripts.ts'
import type { Storage } from '../storage/Storage.ts'
import type { Core } from './core.ts'

// Runs scripts on a project, each run and each later change as a unit of
// work. One script runs at a time, as Core keeps the state of one.
export class ScriptRunner {
  core: Core
  project: Project
  storage: Storage
  onError: (error: unknown, url: string) => void
  // For what the shell shows of a script, as its palettes:
  onStop: (() => void) | null
  running = shallowRef<string | null>(null)
  #scope: PaperScope | null = null
  #preferences: string | null = null
  // While a script loads, or a drag lasts, its changes wait for it to end:
  #isLoading = false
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

  async run(url: string, source: string) {
    const { core, project } = this
    const view = project.view!
    this.stop()
    this.#preferences = (
      ((await this.storage.getSetting(`preferences:${url}`)) as string) ?? null
    )
    const scope = createScriptScope(project)
    this.#scope = scope
    this.running.value = url
    this.#isLoading = true
    core.setScript(null, null, this.#preferences)
    try {
      await core.executeScript(scope, source, url)
    } catch (error) {
      this.onError(error, url)
    }
    // Unless it was stopped while it waited, as for a prompt:
    if (this.#scope === scope) {
      this.#isLoading = false
      this.#commit()
      // The view sends its mouse and key events to its scope's tool:
      view.scope.tool = scope.tool
      // After the script's own frame handler, so that each frame's changes
      // are a step:
      view.on({
        frame: this.#commit,
        mousedown: this.#startDrag,
        mouseup: this.#endDrag
      })
    }
  }

  stop() {
    const { core, project } = this
    const view = project.view!
    if (this.running.value) {
      try {
        core.callHandler('onStop')
      } catch (error) {
        this.onError(error, this.running.value)
      }
      this.onStop?.()
      this.#commit()
      // What PaperScript installed for the script:
      view.onFrame = view.onResize = null
      view.off({
        frame: this.#commit,
        mousedown: this.#startDrag,
        mouseup: this.#endDrag
      })
      view.scope.tool = null!
      this.#isDragging = false
      this.#scope!.remove()
      this.#scope = null
      this.running.value = null
    }
  }

  #startDrag = () => {
    this.#isDragging = true
  }

  #endDrag = () => {
    this.#isDragging = false
  }

  // Ends a unit of the script's work: a step, when it changed the project,
  // and its preferences, when it changed them.
  #commit = () => {
    const url = this.running.value
    if (url && !this.#isLoading && !this.#isDragging) {
      this.project.commit(getScriptName(url))
      const preferences = this.core.getPreferences()
      if (preferences !== this.#preferences) {
        this.#preferences = preferences
        this.storage.setSetting(`preferences:${url}`, preferences)
      }
    }
  }
}
