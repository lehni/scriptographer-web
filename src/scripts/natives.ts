import type { Project } from '../project/Project.ts'
import {
  canDeletePaint,
  getPaintName,
  getPaints
} from '../project/swatches.ts'
import type { Paint } from '../project/swatches.ts'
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
  artboards: typeof artboards
  swatches: typeof swatches
  evaluate(source: string, url: string): Promise<unknown>
  getScriptURL(file: string): string | undefined
}

// Scripts load as classic scripts from blobs, not through eval(), so that
// every browser names their files in stack traces, also in handlers called
// later. Classic, as modules would make them strict. Each blob hands its
// function to its slot. Safari names a script by its blob, the others by
// its sourceURL, and both map to the script's URL:
const slots = new Map<number, (value: unknown) => void>()
const scriptURLs = new Map<string, string>()
let count = 0
Object.defineProperty(globalThis, '__scriptographerEvaluated', {
  value: (id: number, value: unknown) => slots.get(id)!(value)
})

function evaluate(source: string, url: string) {
  const id = count++
  // A call, not an assignment, so that V8 doesn't name the function after it.
  // The line break ends the source's sourceURL comment:
  const file = URL.createObjectURL(
    new Blob([`__scriptographerEvaluated(${id}, ${source}\n)`], {
      type: 'text/javascript'
    })
  )
  const script = document.createElement('script')
  scriptURLs.set(file, url).set(url, url)
  return new Promise((resolve, reject) => {
    slots.set(id, resolve)
    // The script calls its slot as it runs, before it's loaded. One that
    // didn't parse loads all the same, without the call:
    script.onload = () =>
      reject(new SyntaxError(`Unable to evaluate '${url}'.`))
    script.onerror = () => reject(new Error(`Unable to load '${url}'.`))
    script.src = file
    document.head.append(script)
  }).finally(() => {
    slots.delete(id)
    script.remove()
    URL.revokeObjectURL(file)
  })
}

// The artboards of the project that a script asks for, as JSON:
const artboards = {
  get: ({ sheets }: Project) =>
    JSON.stringify(sheets.list.map(entry => ({ ...entry, locked: false }))),
  getActive: ({ sheets }: Project) => sheets.active.id,
  setActive: ({ sheets }: Project, id: number) => sheets.activate(id),
  set: ({ sheets }: Project, id: number, json: string) =>
    sheets.set(id, JSON.parse(json)),
  add: ({ sheets }: Project, json: string) => sheets.add(JSON.parse(json)).id,
  remove: ({ sheets }: Project, id: number) => sheets.remove(id)
}

// The swatches and patterns of the project that a script asks for, in the
// order of their panel:
const swatches = {
  getKeys: (project: Project) =>
    JSON.stringify(getPaints(project).map(({ key }) => key)),
  getGroup: () => null,
  add({ library }: Project, paint: Paint, group: string | null) {
    if (group != null) {
      throw new Error('Groups of swatches are not supported here.')
    }
    library.create(paint)
  },
  // Core gives the colors that refer to it colors of their own before:
  remove(project: Project, key: string) {
    const paint = getPaints(project).find(it => it.key === key)
    if (paint) {
      if (!canDeletePaint(project, paint)) {
        throw new Error(
          `Unable to remove '${getPaintName(paint)}': it is in use.`
        )
      }
      project.library.remove([key])
    }
  }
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
    evaluate,
    artboards,
    swatches,
    // Kept for the errors of handlers called after the script loaded:
    getScriptURL: file => scriptURLs.get(file),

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
