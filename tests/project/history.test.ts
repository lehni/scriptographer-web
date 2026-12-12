import { describe, expect, it } from 'vitest'
import { History } from '../../src/project/history.ts'
import { createRoot } from '../../src/project/records.ts'

describe('History', () => {
  const [a, b, c, d] = [createRoot(), createRoot(), createRoot(), createRoot()]

  it('undoes and redoes the steps in order', () => {
    const history = new History()
    expect(history.canUndo).toBe(false)
    history.push({ label: 'Move', root: a, bytes: 1 })
    history.push({ label: 'Fill', root: b, bytes: 1 })
    expect(history.undo(c)).toMatchObject({ label: 'Fill', root: b })
    expect(history.undo(b)).toMatchObject({ label: 'Move', root: a })
    expect(history.undo(a)).toBeNull()
    expect(history.canUndo).toBe(false)
    expect(history.redo(a)).toMatchObject({ label: 'Move', root: b })
    expect(history.redo(b)).toMatchObject({ label: 'Fill', root: c })
    expect(history.redo(c)).toBeNull()
    expect(history.undo(c)).toMatchObject({ label: 'Fill', root: b })
  })

  it('names what undo and redo would do', () => {
    const history = new History()
    expect([history.undoLabel, history.redoLabel]).toEqual([null, null])
    history.push({ label: 'Move', root: a, bytes: 1 })
    history.push({ label: 'Fill', root: b, bytes: 1 })
    history.undo(c)
    expect([history.undoLabel, history.redoLabel]).toEqual(['Move', 'Fill'])
  })

  it('merges the frames of animations into one step', () => {
    const history = new History()
    history.push({ label: 'Wave', root: a, bytes: 1 })
    history.push({ label: 'Wave', root: b, bytes: 1 }, { merge: true })
    history.push({ label: 'Orbit', root: c, bytes: 1 }, { merge: true })
    history.push({ label: 'Wave', root: d, bytes: 1 }, { merge: true })
    expect(history.undo(createRoot())?.root).toBe(b)
    expect(history.undo(b)?.root).toBe(a)
    expect(history.undo(a)).toBeNull()
  })

  it('starts a new step of frames after undo', () => {
    const history = new History()
    history.push({ label: 'Wave', root: a, bytes: 1 }, { merge: true })
    history.push({ label: 'Wave', root: b, bytes: 1 }, { merge: true })
    history.undo(c)
    history.push({ label: 'Wave', root: d, bytes: 1 }, { merge: true })
    expect(history.undo(createRoot())?.root).toBe(d)
    expect(history.canUndo).toBe(false)
  })

  it('ends what could be redone with a new step', () => {
    const history = new History()
    history.push({ label: 'Move', root: a, bytes: 1 })
    history.undo(b)
    expect(history.canRedo).toBe(true)
    history.push({ label: 'Fill', root: a, bytes: 1 })
    expect(history.canRedo).toBe(false)
    expect(history.redo(d)).toBeNull()
  })

  it('drops the oldest steps past the byte budget', () => {
    const history = new History({ byteBudget: 250, minSteps: 1 })
    history.push({ label: '1', root: a, bytes: 100 })
    history.push({ label: '2', root: b, bytes: 100 })
    history.push({ label: '3', root: c, bytes: 100 })
    expect(history.undo(d)!.label).toBe('3')
    expect(history.undo(c)!.label).toBe('2')
    expect(history.undo(b)).toBeNull()
  })

  it('keeps the newest steps whatever they weigh', () => {
    const history = new History({ byteBudget: 250, minSteps: 2 })
    history.push({ label: '1', root: a, bytes: 1000 })
    history.push({ label: '2', root: b, bytes: 1000 })
    history.push({ label: '3', root: c, bytes: 1000 })
    expect(history.undo(d)!.label).toBe('3')
    expect(history.undo(c)!.label).toBe('2')
    expect(history.undo(b)).toBeNull()
  })
})
