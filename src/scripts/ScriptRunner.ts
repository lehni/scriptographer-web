import { shallowRef } from 'vue'
import type { PaperScope } from 'paper/hosted'
import type { Project } from '../project/Project.ts'
import { createScriptScope } from '../scope.ts'
import type { Storage } from '../storage/Storage.ts'
import type { Core } from './core.ts'

// Runs scripts on a project, each run and each later change as a unit of
// work. One script runs at a time, as Core keeps the state of one.
export class ScriptRunner {
  core: Core
  project: Project
  storage: Storage
  onError: (error: unknown, url: string) => void
  running = shallowRef<string | null>(null)
  #scope: PaperScope | null = null
  #preferences: string | null = null
  // While a script loads, its changes wait for it to be done:
  #isLoading = false

  constructor({
    core,
    project,
    storage,
    onError
  }: Pick<ScriptRunner, 'core' | 'project' | 'storage' | 'onError'>) {
    this.core = core
    this.project = project
    this.storage = storage
    this.onError = onError
  }

  async run(url: string, source: string) {
    const { core, project } = this
    const view = project.view!
    this.stop()
    this.#preferences = (
      ((await this.storage.getSetting(`preferences:${url}`)) as string) ?? null
    )
    this.#scope = createScriptScope(project)
    this.running.value = url
    this.#isLoading = true
    core.setScript(null, null, this.#preferences)
    try {
      await core.executeScript(this.#scope, source, url)
    } catch (error) {
      this.onError(error, url)
    }
    this.#isLoading = false
    this.#commit()
    // After the script's own frame handler, so that each frame's changes are
    // a step:
    view.on('frame', this.#commit)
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
      this.#commit()
      // What PaperScript installed for the script:
      view.onFrame = view.onResize = null
      view.off('frame', this.#commit)
      this.#scope!.remove()
      this.#scope = null
      this.running.value = null
    }
  }

  // Ends a unit of the script's work: a step, when it changed the project,
  // and its preferences, when it changed them.
  #commit = () => {
    const url = this.running.value
    if (url && !this.#isLoading) {
      this.project.commit(getName(url))
      const preferences = this.core.getPreferences()
      if (preferences !== this.#preferences) {
        this.#preferences = preferences
        this.storage.setSetting(`preferences:${url}`, preferences)
      }
    }
  }
}

// 'scriptographer://local/scripts/tools/Wobble.js' is 'Wobble':
function getName(url: string) {
  return decodeURIComponent(url.split('/').at(-1)!).replace(/\.[^.]+$/, '')
}
