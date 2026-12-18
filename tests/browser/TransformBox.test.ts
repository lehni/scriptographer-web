import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createApp, h, nextTick, shallowRef } from 'vue'
import type { App } from 'vue'
import { Group, Path } from 'paper/hosted'
import type { Item, Rectangle } from 'paper/hosted'
import { Project } from '../../src/project/Project.ts'
import { scope } from '../../src/scope.ts'
import TransformBox from '../../src/ui/TransformBox.vue'

type Modifiers = { shiftKey?: boolean; altKey?: boolean }

describe('TransformBox', () => {
  let app: App
  let project: Project
  // What is selected:
  let path: Item
  // At the window's corner, so that points of the window are the view's:
  const root = document.body.appendChild(document.createElement('div'))
  root.style.cssText =
    'position: fixed; left: 0; top: 0; width: 800px; height: 600px'

  // Shows the box around the given items, as the project view does:
  function mount(matrix = [1, 0, 0, 1, 0, 0]) {
    const bounds = shallowRef(path.bounds.clone())
    project.on('commit', () => (bounds.value = path.bounds.clone()))
    app = createApp(() =>
      h(TransformBox, { project, bounds: bounds.value, matrix })
    )
    app.mount(root)
  }

  function send(type: string, [x, y]: number[], modifiers?: Modifiers) {
    const options = { clientX: x, clientY: y, bubbles: true, ...modifiers }
    // What lies under a press is the handle, and the window hears the rest:
    const target =
      type === 'pointerdown' ? document.elementFromPoint(x, y)! : window
    target.dispatchEvent(new PointerEvent(type, options))
  }

  async function drag(from: number[], to: number[], modifiers?: Modifiers) {
    send('pointerdown', from)
    send('pointermove', to, modifiers)
    await nextTick()
    send('pointerup', to, modifiers)
    await nextTick()
  }

  const describeBounds = ({ bounds }: { bounds: Rectangle }) =>
    [bounds.x, bounds.y, bounds.width, bounds.height]
      .map(value => Math.round(value * 100) / 100)
      .join(' ')

  function getBox() {
    const { left, top, width, height } = root
      .querySelector('.transform-box')!
      .getBoundingClientRect()
    return [left, top, width, height].map(Math.round).join(' ')
  }

  beforeEach(() => {
    scope.activate()
    project = new Project(document.createElement('canvas'))
    path = Path.rectangle({ point: [100, 100], size: [200, 100] })
    path.selected = true
    project.commit('Draw')
  })

  afterEach(() => app.unmount())

  it('shows a box with eight handles around the selection', () => {
    mount()
    expect(getBox()).toBe('100 100 200 100')
    expect(root.querySelectorAll('.handle').length).toBe(8)
  })

  it('scales from a corner about the opposite one, as one step', async () => {
    mount()
    send('pointerdown', [300, 200])
    send('pointermove', [400, 300])
    await nextTick()
    // The items and the box follow while the handle is dragged:
    expect(describeBounds(path)).toBe('100 100 300 200')
    expect(getBox()).toBe('100 100 300 200')
    // What else ends a unit of work meanwhile, as scripts do with each
    // frame, makes no step of a part of the drag:
    project.commit('Frame')
    send('pointermove', [400, 300])
    expect(project.history.undoLabel).toBe('Draw')
    send('pointerup', [400, 300])
    await nextTick()
    expect(project.history.undoLabel).toBe('Scale')
    expect(getBox()).toBe('100 100 300 200')
    project.undo()
    expect(describeBounds(path)).toBe('100 100 200 100')
  })

  it('scales one axis from a side', async () => {
    mount()
    await drag([200, 100], [230, 50])
    expect(describeBounds(path)).toBe('100 50 200 150')
  })

  it('keeps the proportions with Shift', async () => {
    mount()
    await drag([300, 200], [500, 210], { shiftKey: true })
    expect(describeBounds(path)).toBe('100 100 400 200')
    // From a side, the other axis follows about that side's middle:
    await drag([300, 300], [300, 200], { shiftKey: true })
    expect(describeBounds(path)).toBe('200 100 200 100')
  })

  it('scales about the centre with Alt', async () => {
    mount()
    await drag([300, 200], [320, 210], { altKey: true })
    expect(describeBounds(path)).toBe('80 90 240 120')
  })

  it('flips what is dragged across the opposite side', async () => {
    mount()
    await drag([300, 150], [0, 150])
    expect(describeBounds(path)).toBe('0 100 100 100')
    expect(getBox()).toBe('0 100 100 100')
  })

  it('rotates from outside a corner about the centre', async () => {
    mount()
    // From outside the top right corner, a quarter turn around (200, 150):
    send('pointerdown', [310, 90])
    send('pointermove', [260, 260])
    await nextTick()
    // The box turns as it is, with the items:
    expect(getBox()).toBe('150 50 100 200')
    expect(describeBounds(path)).toBe('150 50 100 200')
    send('pointerup', [260, 260])
    await nextTick()
    expect(describeBounds(path)).toBe('150 50 100 200')
    expect(project.history.undoLabel).toBe('Rotate')
    // The box is upright again around what was turned:
    expect(getBox()).toBe('150 50 100 200')
  })

  it('rotates in steps of 45° with Shift', async () => {
    mount()
    await drag([310, 90], [330, 190], { shiftKey: true })
    // An eighth of a turn of a rectangle of 200 by 100:
    const side = 300 / Math.SQRT2
    expect(path.bounds.width).toBeCloseTo(side, 6)
    expect(path.bounds.height).toBeCloseTo(side, 6)
  })

  it('leaves all as it was when Escape ends a drag', async () => {
    mount()
    send('pointerdown', [300, 200])
    send('pointermove', [400, 300])
    const event = new KeyboardEvent('keydown', {
      key: 'Escape',
      bubbles: true,
      cancelable: true
    })
    expect(describeBounds(path)).toBe('100 100 300 200')
    document.body.dispatchEvent(event)
    // The key is the box's, not a command of the app:
    expect(event.defaultPrevented).toBe(true)
    send('pointerup', [400, 300])
    await nextTick()
    expect(describeBounds(path)).toBe('100 100 200 100')
    expect(getBox()).toBe('100 100 200 100')
    expect(project.history.undoLabel).toBe('Draw')
  })

  it('makes no step of a press that barely moves', async () => {
    mount()
    await drag([300, 200], [302, 201])
    expect(describeBounds(path)).toBe('100 100 200 100')
    expect(project.history.undoLabel).toBe('Draw')
  })

  it('follows the zoom and pan of the view', async () => {
    mount([0.5, 0, 0, 0.5, 50, 20])
    expect(getBox()).toBe('100 70 100 50')
    await drag([200, 120], [250, 120])
    expect(describeBounds(path)).toBe('100 100 300 100')
  })

  it('scales all that is selected, groups as a whole', async () => {
    const other = Path.rectangle({ point: [100, 300], size: [50, 50] })
    const inner = Path.rectangle({ point: [300, 300], size: [50, 50] })
    const group = new Group([other, inner])
    path.selected = false
    group.selected = true
    path = group
    project.commit('Group')
    mount()
    expect(getBox()).toBe('100 300 250 50')
    await drag([350, 350], [600, 400])
    expect(describeBounds(other)).toBe('100 300 100 100')
    expect(describeBounds(inner)).toBe('500 300 100 100')
  })

  it('scales a straight line along its length', async () => {
    const line = Path.line({ from: [100, 400], to: [300, 400] })
    path.selected = false
    line.selected = true
    path = line
    project.commit('Line')
    mount()
    await drag([300, 400], [400, 450])
    expect(describeBounds(line)).toBe('100 400 300 0')
  })
})
