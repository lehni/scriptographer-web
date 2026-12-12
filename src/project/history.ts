import type { Root } from './records.ts'

// One undo or redo step: the project as it was on the other side of a
// change, with the bytes it keeps that the root next to it doesn't share.
export type Step = { label: string; root: Root; bytes: number }

export class History {
  byteBudget: number
  minSteps: number
  #undo: Step[] = []
  #redo: Step[] = []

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
    return this.#undo.at(-1)?.label ?? null
  }

  get redoLabel() {
    return this.#redo.at(-1)?.label ?? null
  }

  // Adds the step back to the project as it was before a change, which ends
  // what could be redone. Past the budget, the oldest steps go.
  push(step: Step) {
    const steps = this.#undo
    steps.push(step)
    this.#redo = []
    let bytes = steps.reduce((sum, { bytes }) => sum + bytes, 0)
    while (bytes > this.byteBudget && steps.length > this.minSteps) {
      bytes -= steps.shift()!.bytes
    }
  }

  // Both take the current root and return the step to go to, or null.
  undo(current: Root) {
    return move(this.#undo, this.#redo, current)
  }

  redo(current: Root) {
    return move(this.#redo, this.#undo, current)
  }
}

function move(from: Step[], to: Step[], current: Root) {
  const step = from.pop() ?? null
  if (step) {
    to.push({ ...step, root: current })
  }
  return step
}
