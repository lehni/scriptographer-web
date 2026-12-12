// What Scriptographer Core's bundle asks of its host, see its NATIVES.md. A
// browser's realm has most of it already, so the shell gives only the rest.
export type Natives = {
  print(text: string): void
  readModule(url: string): string
  ask(question: { type: string }): unknown
  canvas: { properties: string[]; release(): void }
}

export function createNatives({
  print,
  readModule
}: Pick<Natives, 'print' | 'readModule'>): Natives {
  return {
    print,
    readModule,

    // The bundle sets up its own canvas classes as it loads, also where the
    // browser's are used:
    canvas: { properties: [], release() {} },

    // Prompts and file pickers come with the palettes' components:
    ask({ type }) {
      throw new Error(`Unsupported question: '${type}'.`)
    }
  }
}
