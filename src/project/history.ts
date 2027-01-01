import type { Item, Project } from 'paper/hosted'
import type { Artboard } from './artboards.ts'
import type { Entry as Definition } from './library.ts'

// Whose list of children changed: a container, or the project for its layers.
export type Owner = Item | Project

// One undo or redo step: what a unit of work changed, as the content of its
// items, the children of their owners, the artboards and the definitions,
// before and after.
export class Step {
  label: string
  // By item, as Project#exportContent() gives it:
  contents = new Map<Item, { before: string; after: string }>()
  // By owner. The lists are never changed:
  lists = new Map<Owner, { before: readonly Item[]; after: readonly Item[] }>()
  artboards: Record<'before' | 'after', readonly Artboard[]> | null = null
  definitions: Record<'before' | 'after', readonly Definition[]> | null = null

  constructor(label: string) {
    this.label = label
  }

  get isEmpty() {
    return (
      !this.contents.size &&
      !this.lists.size &&
      !this.artboards &&
      !this.definitions
    )
  }

  // Content that changes again, as with the selections that follow a step,
  // keeps its first `before`, and goes when it is back there.
  setContent(item: Item, before: string, after: string) {
    const entry = this.contents.get(item)
    if ((entry?.before ?? before) === after) {
      this.contents.delete(item)
    } else if (entry) {
      entry.after = after
    } else {
      this.contents.set(item, { before, after })
    }
  }

  setList(owner: Owner, before: readonly Item[], after: readonly Item[]) {
    this.lists.set(owner, { before, after })
  }

  // The length of all its texts.
  getBytes() {
    let bytes = 0
    for (const { before, after } of this.contents.values()) {
      bytes += before.length + after.length
    }
    // Lists share the definitions that didn't change:
    if (this.definitions) {
      const { before, after } = this.definitions
      const shared = new Set(before).intersection(new Set(after))
      for (const definition of [...before, ...after]) {
        bytes += shared.has(definition) ? 0 : definition.content.length
      }
    }
    return bytes
  }
}

export class History {
  byteBudget: number
  minSteps: number
  #undo: Entry[] = []
  #redo: Entry[] = []

  constructor({ byteBudget = 256 * 1024 * 1024, minSteps = 20 } = {}) {
    this.byteBudget = byteBudget
    this.minSteps = minSteps
  }

  get canUndo() {
    return this.#undo.length > 0
  }

  get canRedo() {
    return this.#redo.length > 0
  }

  // What undo and redo would do, for menus:
  get undoLabel() {
    return this.last?.label ?? null
  }

  get redoLabel() {
    return this.#redo.at(-1)?.step.label ?? null
  }

  // The step that undo would undo, which takes the selections that follow:
  get last() {
    return this.#undo.at(-1)?.step ?? null
  }

  // Adds a step, which ends what could be redone. Past the budget, the oldest
  // steps go.
  push(step: Step, bytes: number) {
    const entries = this.#undo
    entries.push({ step, bytes })
    this.#redo = []
    let total = entries.reduce((sum, { bytes }) => sum + bytes, 0)
    while (total > this.byteBudget && entries.length > this.minSteps) {
      total -= entries.shift()!.bytes
    }
  }

  // Both return the step to apply, its `before` or `after` side, or null.
  undo() {
    return move(this.#undo, this.#redo)
  }

  redo() {
    return move(this.#redo, this.#undo)
  }
}

type Entry = { step: Step; bytes: number }

export function isSameList(a: readonly Item[], b: readonly Item[]) {
  return a.length === b.length && a.every((item, index) => item === b[index])
}

function move(from: Entry[], to: Entry[]) {
  const entry = from.pop()
  if (entry) {
    to.push(entry)
  }
  return entry?.step ?? null
}
