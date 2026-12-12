import type { PaperScope } from 'paper/hosted'
import { scope } from '../scope.ts'
import type { Natives } from './natives.ts'

// What Core's bundle adds to the natives, for the shell to call:
export type Core = {
  executeScript(
    scope: PaperScope,
    source: string,
    url: string
  ): Promise<void> | void
  callHandler(name: string): boolean
  setScript(
    file: string | null,
    directory: string | null,
    preferences: string | null
  ): void
  getPreferences(): string | null
  keepsAlive(): boolean
  formatError(error: unknown): string
  takePalettes(): unknown[]
  handlePaletteEvent(
    id: number,
    type: 'change' | 'click' | 'close',
    name?: string,
    value?: unknown
  ): void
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
  return natives as Natives & Core
}
