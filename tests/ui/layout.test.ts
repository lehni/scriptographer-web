import { beforeEach, describe, expect, it } from 'vitest'
import { reactive } from 'vue'
import {
  createLayout,
  findStack,
  getShown,
  movePanel,
  moveStack,
  setHidden
} from '../../src/ui/dock/layout.ts'
import type { Layout } from '../../src/ui/dock/layout.ts'

describe('layout', () => {
  let layout: Layout
  const list = (side: 'left' | 'right' | 'bottom') =>
    layout.sides[side].stacks.map(stack => stack.panels)

  beforeEach(() => {
    // Reactive, as the shell holds it:
    layout = reactive(
      createLayout(
        {
          left: [['scripts'], ['editor', 'console']],
          right: [['properties'], ['layers']],
          bottom: []
        },
        { left: 400, right: 260, bottom: 200 }
      )
    )
  })

  it('creates stacks along the sides, showing their first panels', () => {
    expect(list('left')).toEqual([['scripts'], ['editor', 'console']])
    expect(list('right')).toEqual([['properties'], ['layers']])
    expect(findStack(layout, 'console')!.active).toBe('editor')
    expect(layout.sides.left.size).toBe(400)
  })

  it('moves a panel into a stack as its front tab', () => {
    const stack = findStack(layout, 'properties')!
    movePanel(layout, 'layers', { stack })
    expect(list('right')).toEqual([['properties', 'layers']])
    expect(stack.active).toBe('layers')
  })

  it('moves a tab before another or to the end, in its stack or a new one', () => {
    const stack = findStack(layout, 'editor')!
    movePanel(layout, 'console', { stack, before: 'editor' })
    expect(list('left')).toEqual([['scripts'], ['console', 'editor']])
    expect(stack.active).toBe('console')
    movePanel(layout, 'console', { stack })
    movePanel(layout, 'layers', { stack, before: 'console' })
    expect(list('left')).toEqual([['scripts'], ['editor', 'layers', 'console']])
    expect(list('right')).toEqual([['properties']])
  })

  it('moves a whole stack, which stays folded', () => {
    const stack = findStack(layout, 'editor')!
    stack.active = 'console'
    stack.isCollapsed = true
    const before = findStack(layout, 'layers')!
    moveStack(layout, stack, { side: 'right', before })
    expect(list('left')).toEqual([['scripts']])
    expect(list('right')).toEqual([
      ['properties'],
      ['editor', 'console'],
      ['layers']
    ])
    moveStack(layout, stack, { side: 'right', before: stack })
    expect(list('right').length).toBe(3)
    moveStack(layout, stack, { x: 20, y: 30 })
    moveStack(layout, layout.floating[0], { x: 40, y: 50 })
    expect(layout.floating).toEqual([
      {
        panels: ['editor', 'console'],
        active: 'console',
        size: 1,
        isCollapsed: true,
        x: 40,
        y: 50
      }
    ])
  })

  it('moves the tabs of a stack into another one', () => {
    const stack = findStack(layout, 'editor')!
    const target = findStack(layout, 'layers')!
    stack.active = 'console'
    moveStack(layout, stack, { stack: target, before: 'layers' })
    expect(list('left')).toEqual([['scripts']])
    expect(target.panels).toEqual(['editor', 'console', 'layers'])
    expect(target.active).toBe('console')
    moveStack(layout, target, { stack: target })
    expect(target.panels).toEqual(['editor', 'console', 'layers'])
  })

  it('moves a panel to a side, before a stack or at its end', () => {
    movePanel(layout, 'console', { side: 'bottom' })
    expect(list('left')).toEqual([['scripts'], ['editor']])
    expect(list('bottom')).toEqual([['console']])
    const before = findStack(layout, 'properties')!
    movePanel(layout, 'scripts', { side: 'right', before })
    expect(list('left')).toEqual([['editor']])
    expect(list('right')).toEqual([['scripts'], ['properties'], ['layers']])
  })

  it('moves a panel within its side', () => {
    movePanel(layout, 'layers', {
      side: 'right',
      before: findStack(layout, 'properties')!
    })
    expect(list('right')).toEqual([['layers'], ['properties']])
    movePanel(layout, 'layers', {
      side: 'right',
      before: findStack(layout, 'layers')!
    })
    expect(list('right')).toEqual([['layers'], ['properties']])
  })

  it('shows another tab when the front one leaves', () => {
    const stack = findStack(layout, 'editor')!
    movePanel(layout, 'editor', { x: 20, y: 30 })
    expect(stack.active).toBe('console')
    expect(layout.floating).toEqual([
      {
        panels: ['editor'],
        active: 'editor',
        size: 1,
        isCollapsed: false,
        x: 20,
        y: 30
      }
    ])
    movePanel(layout, 'editor', { x: 40, y: 50 })
    expect(layout.floating.length).toBe(1)
    expect(layout.floating[0].x).toBe(40)
  })

  it('adds a panel it does not know', () => {
    movePanel(layout, 'palette', {
      side: 'right',
      before: findStack(layout, 'layers')!
    })
    expect(list('right')).toEqual([['properties'], ['palette'], ['layers']])
  })

  it('hides a panel in its place, and shows it there in front again', () => {
    setHidden(layout, 'console', true)
    setHidden(layout, 'console', true)
    expect(layout.hidden).toEqual(['console'])
    expect(list('left')).toEqual([['scripts'], ['editor', 'console']])
    setHidden(layout, 'console', false)
    expect(layout.hidden).toEqual([])
    expect(findStack(layout, 'console')!.active).toBe('console')
  })

  it('opens a collapsed stack for a panel that shows or arrives', () => {
    const stack = findStack(layout, 'editor')!
    stack.isCollapsed = true
    setHidden(layout, 'console', false)
    expect(stack.isCollapsed).toBe(false)
    expect(stack.active).toBe('console')
    stack.isCollapsed = true
    movePanel(layout, 'scripts', { stack })
    expect(stack.isCollapsed).toBe(false)
  })

  it('shows the panels there are, and another in front of a missing one', () => {
    const stack = findStack(layout, 'editor')!
    expect(getShown(stack, ['editor', 'console'])).toEqual({
      panels: ['editor', 'console'],
      active: 'editor'
    })
    expect(getShown(stack, ['console'])).toEqual({
      panels: ['console'],
      active: 'console'
    })
    expect(getShown(stack, [])).toEqual({ panels: [], active: null })
  })
})
