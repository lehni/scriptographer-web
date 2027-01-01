import type { PaperScope } from 'paper/hosted'
import { scope } from '../scope.ts'
import type {
  Component,
  ComponentEventType
} from '../ui/ComponentsForm.vue'
import type { Natives } from './natives.ts'

// A palette as Core reports it, for the shell to show:
export type Palette = { id: number; title: string; components: Component[] }

// What the person does in a palette, as Core takes it:
export type PaletteEventType = ComponentEventType | 'close'

// What Core's bundle adds to the natives, for the shell to call:
export type Core = {
  // Gives projects their artboards for scripts, through the natives:
  setupArtboards(paper: PaperScope): void
  // And their swatches:
  setupSwatches(paper: PaperScope): void
  // Each script runs in a scope of its own, and Core keeps its state there:
  executeScript(
    scope: PaperScope,
    source: string,
    url: string
  ): Promise<void>
  setScript(
    scope: PaperScope,
    file: string | null,
    directory: string | null,
    preferences: string | null
  ): void
  getPreferences(scope: PaperScope): string | null
  callHandler(scope: PaperScope, name: string): boolean
  // Whether the script has work of its own left: a tool, handlers, palettes,
  // timers, or a run that waits.
  keepsRunning(scope: PaperScope): boolean
  stopScript(scope: PaperScope): void
  takePalettes(scope: PaperScope): Palette[]
  handlePaletteEvent(
    scope: PaperScope,
    id: number,
    type: PaletteEventType,
    name?: string,
    value?: unknown
  ): void
  // What a canvas component of a palette draws, at the size it was told:
  takeCanvas(scope: PaperScope, id: number, name: string): ImageData | null
  formatError(error: unknown): string
}

let core: Promise<Core> | null = null

// Loads Core's bundles into the page, once. They are scripts that read
// what they need from the global object as they load: acorn, Paper.js as
// `paper`, and the natives, to which they add what the shell calls.
export function loadCore(natives: Natives): Promise<Core> {
  return (core ??= load(natives))
}

async function load(natives: Natives) {
  Object.assign(globalThis, { paper: scope, __scriptographer: natives })
  await import('../../vendor/acorn.js')
  await import('../../vendor/scriptographer-web.js')
  await import('../../vendor/scriptographer.js')
  const core = natives as Natives & Core
  core.setupArtboards(scope)
  core.setupSwatches(scope)
  return core
}
