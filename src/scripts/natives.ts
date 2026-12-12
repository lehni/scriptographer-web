import type { Component } from '../ui/ComponentsForm.vue'

// What Scriptographer Core's bundle asks of its host, see its NATIVES.md. A
// browser's realm has most of it already, so the shell gives only the rest.
// What scripts ask the person: on the web, only prompts reach the host, as
// the bundle shows alerts and confirms with the browser's own dialogs.
export type Question = {
  type: string
  title?: string
  components?: Component[]
}

export type Natives = {
  print(text: string): void
  readModule(url: string): string
  ask(question: Question): unknown
  canvas: { properties: string[]; release(): void }
}

export function createNatives({
  print,
  readModule,
  prompt
}: Pick<Natives, 'print' | 'readModule'> & {
  prompt(
    title: string,
    components: Component[]
  ): Promise<Record<string, unknown> | null>
}): Natives {
  return {
    print,
    readModule,

    // The bundle sets up its own canvas classes as it loads, also where the
    // browser's are used:
    canvas: { properties: [], release() {} },

    // The script gets the answer as a Promise:
    ask({ type, title, components }) {
      if (type === 'prompt') {
        return prompt(title!, components!)
      } else {
        throw new Error(`Unsupported question: '${type}'.`)
      }
    }
  }
}
