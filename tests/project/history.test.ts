import { beforeEach, describe, expect, it } from 'vitest'
import { Layer, PaperScope, Path, Project } from 'paper/hosted'
import { History, Step } from '../../src/project/history.ts'

describe('Step', () => {
  let layer: Layer
  let a: Path
  let b: Path

  beforeEach(() => {
    new PaperScope().activate()
    new Project()
    layer = new Layer()
    a = new Path()
    b = new Path()
  })

  it('keeps the first before and the last after of an item', () => {
    const step = new Step('Move')
    step.setContent(a, 'x', 'y')
    step.setContent(a, 'y', 'z')
    expect(step.contents.get(a)).toEqual({ before: 'x', after: 'z' })
  })

  it('drops an entry that returns to its start', () => {
    const step = new Step('Move')
    expect(step.isEmpty).toBe(true)
    step.setContent(a, 'x', 'y')
    expect(step.isEmpty).toBe(false)
    step.setContent(a, 'y', 'x')
    expect(step.isEmpty).toBe(true)
    step.setList(layer, [a, b], [b, a])
    expect(step.isEmpty).toBe(false)
  })

  it('weighs its texts', () => {
    const step = new Step('Fill')
    step.setContent(a, 'xx', 'yyy')
    step.setContent(b, 'x', 'y')
    step.setList(layer, [a, b], [a])
    expect(step.getBytes()).toBe(7)
  })
})

describe('History', () => {
  const [move, fill, draw] = ['Move', 'Fill', 'Draw'].map(
    label => new Step(label)
  )

  it('undoes and redoes the steps in order', () => {
    const history = new History()
    expect(history.canUndo).toBe(false)
    expect(history.last).toBeNull()
    history.push(move, 1)
    history.push(fill, 1)
    expect(history.last).toBe(fill)
    expect(history.undo()).toBe(fill)
    expect(history.last).toBe(move)
    expect(history.undo()).toBe(move)
    expect(history.undo()).toBeNull()
    expect(history.canUndo).toBe(false)
    expect(history.redo()).toBe(move)
    expect(history.redo()).toBe(fill)
    expect(history.redo()).toBeNull()
    expect(history.undo()).toBe(fill)
  })

  it('names what undo and redo would do', () => {
    const history = new History()
    expect([history.undoLabel, history.redoLabel]).toEqual([null, null])
    history.push(move, 1)
    history.push(fill, 1)
    history.undo()
    expect([history.undoLabel, history.redoLabel]).toEqual(['Move', 'Fill'])
  })

  it('ends what could be redone with a new step', () => {
    const history = new History()
    history.push(move, 1)
    history.undo()
    expect(history.canRedo).toBe(true)
    history.push(fill, 1)
    expect(history.canRedo).toBe(false)
    expect(history.redo()).toBeNull()
  })

  it('drops the oldest steps past the byte budget', () => {
    const history = new History({ byteBudget: 250, minSteps: 1 })
    history.push(move, 100)
    history.push(fill, 100)
    history.push(draw, 100)
    expect(history.undo()).toBe(draw)
    expect(history.undo()).toBe(fill)
    expect(history.undo()).toBeNull()
  })

  it('keeps the newest steps whatever they weigh', () => {
    const history = new History({ byteBudget: 250, minSteps: 2 })
    history.push(move, 1000)
    history.push(fill, 1000)
    history.push(draw, 1000)
    expect(history.undo()).toBe(draw)
    expect(history.undo()).toBe(fill)
    expect(history.undo()).toBeNull()
  })

  it('keeps the weight of steps that are undone and redone', () => {
    const history = new History({ byteBudget: 250, minSteps: 1 })
    history.push(move, 100)
    history.push(fill, 100)
    history.undo()
    history.redo()
    history.push(draw, 100)
    expect(history.undo()).toBe(draw)
    expect(history.undo()).toBe(fill)
    expect(history.undo()).toBeNull()
  })
})
