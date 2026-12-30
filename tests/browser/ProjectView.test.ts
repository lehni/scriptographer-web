import { afterEach, describe, expect, it } from 'vitest'
import { createApp, h, nextTick, shallowRef } from 'vue'
import type { App } from 'vue'
import { Group, Path, Rectangle } from 'paper/hosted'
import { serializeProject } from '../../src/project/file.ts'
import type { Project } from '../../src/project/Project.ts'
import { BrowserStorage } from '../../src/storage/BrowserStorage.ts'
import ProjectView from '../../src/ui/ProjectView.vue'

describe('ProjectView', () => {
  let app: App
  const view = shallowRef<InstanceType<typeof ProjectView>>()
  const url = shallowRef('')
  const root = document.body.appendChild(document.createElement('div'))
  root.style.cssText = 'position: fixed; inset: 0'

  async function mount(file?: Uint8Array, selectsPoints = false) {
    url.value = 'scriptographer://local/projects/Test.json'
    const project = await new Promise<Project>(resolve => {
      app = createApp(() =>
        h(ProjectView, {
          ref: view,
          url: url.value,
          storage: new BrowserStorage(`test-${Math.random()}`),
          file,
          onLoad: resolve,
          hasTransformBox: !selectsPoints,
          selectsPoints,
          style: 'width: 100%; height: 100%'
        })
      )
      app.mount(root)
    })
    return project
  }

  function press(key: string, modifiers?: KeyboardEventInit) {
    document.body.dispatchEvent(
      new KeyboardEvent('keydown', {
        key,
        bubbles: true,
        cancelable: true,
        ...modifiers
      })
    )
  }

  afterEach(() => app.unmount())

  it('names the project after its file, also once that is renamed', async () => {
    const project = await mount()
    expect(project.name).toBe('Test.json')
    url.value = 'scriptographer://local/projects/Two%20Cards'
    await nextTick()
    expect(project.name).toBe('Two Cards')
  })

  it('nudges the selection with the arrow keys', async () => {
    const project = await mount()
    const path = Path.rectangle({ point: [0, 0], size: [10, 10] })
    path.selected = true
    project.commit('Draw')
    press('ArrowRight')
    press('ArrowDown', { shiftKey: true })
    expect(path.bounds.point.toString()).toBe('{ x: 1, y: 10 }')
    expect(project.history.undoLabel).toBe('Move')
  })

  it('shows the task bar below the box, also when it is turned', async () => {
    const project = await mount()
    const path = Path.circle([200, 150], 50)
    // As after a rotation, of which a circle shows nothing itself:
    path.data.boxRotation = 45
    path.selected = true
    project.commit('Draw')
    await nextTick()
    const getRect = (selector: string) =>
      root.querySelector(selector)!.getBoundingClientRect()
    expect(
      getRect('.task-bar').top - getRect('.transform-box').bottom
    ).toBeCloseTo(12, 0)
  })

  it('keeps the task bar within the view', async () => {
    const project = await mount()
    const { width } = root.getBoundingClientRect()
    // A small item at the view's right edge:
    const path = Path.circle(project.view!.viewToProject([width - 5, 100]), 2)
    path.selected = true
    project.commit('Draw')
    // The bar knows its width once it shows:
    await new Promise(requestAnimationFrame)
    await nextTick()
    const bar = root.querySelector('.task-bar')!.getBoundingClientRect()
    expect(bar.right).toBeLessThanOrEqual(width - 8)
  })

  it('pans and zooms with the wheel over the handles of the box', async () => {
    const project = await mount()
    const path = Path.circle([200, 150], 50)
    path.selected = true
    project.commit('Draw')
    await nextTick()
    const view = project.view!
    const { left, top } = root.getBoundingClientRect()
    const handle = root.querySelector('.transform-box .handle')!
    const sendWheel = (init: WheelEventInit) => {
      const { x, y, width, height } = handle.getBoundingClientRect()
      const clientX = x + width / 2
      const clientY = y + height / 2
      handle.dispatchEvent(
        new WheelEvent('wheel', {
          bubbles: true,
          cancelable: true,
          clientX,
          clientY,
          ...init
        })
      )
      return [clientX - left, clientY - top] as [number, number]
    }
    const { tx } = view.matrix
    sendWheel({ deltaX: 20 })
    expect(view.matrix.tx).toBeLessThan(tx)
    await nextTick()
    // Around the pointer, where the corner of the box is:
    const corner = path.bounds.topLeft
    const point = sendWheel({ deltaY: -40, ctrlKey: true })
    expect(view.projectToView(corner).isClose(point, 1)).toBe(true)
  })

  it('gives another selection a box of its own', async () => {
    const project = await mount()
    const a = Path.circle([200, 150], 50)
    const b = Path.circle([400, 150], 50)
    a.selected = true
    project.commit('Draw')
    await nextTick()
    const box = root.querySelector('.transform-box')
    a.selected = false
    b.selected = true
    project.commit('Select')
    await nextTick()
    expect(root.querySelector('.transform-box')).not.toBe(box)
  })

  it('shows the box of what a project has selected when it opens', async () => {
    const saved = await mount()
    Path.circle([200, 150], 50).selected = true
    saved.commit('Draw')
    const file = serializeProject(saved)
    app.unmount()
    await mount(file)
    await nextTick()
    expect(root.querySelector('.transform-box')).not.toBe(null)
    expect(root.querySelector('.task-bar')).not.toBe(null)
  })

  it('makes pictures of the artboard, or of another part', async () => {
    await mount()
    const getSize = async (blob: Blob) => {
      const { width, height } = await createImageBitmap(blob)
      return `${width} ${height}`
    }
    const { getPNG, getSVG } = view.value!
    const artboard = await getSize(await getPNG(1))
    expect(await getSize(await getPNG(2))).toBe(
      artboard
        .split(' ')
        .map(side => +side * 2)
        .join(' ')
    )
    const bounds = new Rectangle(10, 20, 30, 40)
    expect(await getSize(await getPNG(2, bounds))).toBe('60 80')
    expect(getSVG(bounds)).toContain('viewBox="10,20,30,40"')
  })

  it('selects all points with ⌘A for a tool that works on them', async () => {
    const project = await mount(undefined, true)
    const path = Path.rectangle({ point: [0, 0], size: [10, 10] })
    project.commit('Draw')
    press('a', { metaKey: true })
    expect(path.fullySelected).toBe(true)
  })

  it('locks the selection with ⌘2 and unlocks all with ⌥⌘2', async () => {
    const project = await mount()
    const path = Path.rectangle({ point: [0, 0], size: [10, 10] })
    path.selected = true
    project.commit('Draw')
    // Digits go by their place on the keyboard:
    press('2', { code: 'Digit2', metaKey: true })
    expect(path.locked).toBe(true)
    expect(project.history.undoLabel).toBe('Lock')
    press('2', { code: 'Digit2', metaKey: true, altKey: true })
    expect(path.locked).toBe(false)
    expect(path.selected).toBe(true)
    expect(project.history.undoLabel).toBe('Unlock All')
  })

  it('runs ⌘] when ] is typed with Option as on a Swiss German keyboard', async () => {
    const project = await mount()
    const a = Path.rectangle({ point: [0, 0], size: [10, 10] })
    const b = Path.rectangle({ point: [20, 0], size: [10, 10] })
    a.selected = true
    project.commit('Draw')
    press(']', { code: 'Digit6', metaKey: true, altKey: true })
    expect(project.activeLayer.children).toEqual([b, a])
  })

  it('tells which commands apply to the selection', async () => {
    const project = await mount()
    const getEnabled = () =>
      view.value!.commands.flatMap(({ label, isEnabled }) =>
        !isEnabled || isEnabled() ? [label] : []
      )
    expect(getEnabled()).toEqual(['Select All', 'Zoom to Fit', 'Actual Size'])
    const path = Path.rectangle({ point: [0, 0], size: [10, 10] })
    path.selected = true
    project.commit('Draw')
    const selected = [
      'Undo',
      'Select All',
      'Deselect',
      'Delete',
      'Duplicate',
      'Group',
      'Bring Forward',
      'Bring to Front',
      'Send Backward',
      'Send to Back',
      'Lock',
      'Hide',
      'Zoom to Fit',
      'Actual Size'
    ]
    expect(getEnabled()).toEqual(selected)
    press('g', { metaKey: true })
    // A group on its own is grouped already:
    expect(getEnabled()).toEqual(
      selected.map(label => (label === 'Group' ? 'Ungroup' : label))
    )
    project.undo()
    expect(getEnabled()).toContain('Redo')
    project.selectedItems[0].data.boxRotation = 30
    expect(getEnabled()).toContain('Reset Bounding Box')
    view.value!.commands.find(({ label }) => label === 'Hide')!.run()
    expect(getEnabled()).toContain('Show All')
    view.value!.commands.find(({ label }) => label === 'Show All')!.run()
    expect(getEnabled()).not.toContain('Show All')
  })

  it('groups with ⌘G and ungroups with ⇧⌘G', async () => {
    const project = await mount()
    const a = Path.rectangle({ point: [0, 0], size: [10, 10] })
    const b = Path.rectangle({ point: [20, 0], size: [10, 10] })
    a.selected = b.selected = true
    project.commit('Draw')
    press('g', { metaKey: true })
    expect(a.parent).toBeInstanceOf(Group)
    expect(a.parent).toBe(b.parent)
    expect(project.history.undoLabel).toBe('Group')
    // With Shift, the key comes as a capital:
    press('G', { metaKey: true, shiftKey: true })
    expect(a.parent).toBe(project.activeLayer)
    expect(b.parent).toBe(project.activeLayer)
    expect(project.history.undoLabel).toBe('Ungroup')
  })

  it('zooms with ⌘+, ⌘- and ⌘0 while keeping ⇧1, ⇧0, + and -', async () => {
    const project = await mount()
    const fitZoom = project.view!.zoom
    const pressEvent = (key: string, init: KeyboardEventInit = {}) => {
      const event = new KeyboardEvent('keydown', {
        key,
        bubbles: true,
        cancelable: true,
        ...init
      })
      document.body.dispatchEvent(event)
      return event
    }
    expect(pressEvent('=', { metaKey: true }).defaultPrevented).toBe(true)
    expect(project.view!.zoom).toBeGreaterThan(fitZoom)
    const zoomedIn = project.view!.zoom
    expect(pressEvent('-', { metaKey: true }).defaultPrevented).toBe(true)
    expect(project.view!.zoom).toBeLessThan(zoomedIn)
    pressEvent('+')
    expect(project.view!.zoom).toBeGreaterThan(fitZoom)
    expect(
      pressEvent('0', { code: 'Digit0', metaKey: true }).defaultPrevented
    ).toBe(true)
    expect(project.view!.zoom).toBeCloseTo(fitZoom, 6)
    pressEvent('0', { code: 'Digit0', shiftKey: true })
    expect(project.view!.zoom).toBe(1)
    pressEvent('1', { code: 'Digit1', shiftKey: true })
    expect(project.view!.zoom).toBeCloseTo(fitZoom, 6)
    // Swiss German layout: + is ⇧1 and = is ⇧0:
    expect(
      pressEvent('+', { code: 'Digit1', metaKey: true, shiftKey: true })
        .defaultPrevented
    ).toBe(true)
    expect(project.view!.zoom).toBeGreaterThan(fitZoom)
    const afterPlus = project.view!.zoom
    expect(
      pressEvent('=', { code: 'Digit0', metaKey: true, shiftKey: true })
        .defaultPrevented
    ).toBe(true)
    expect(project.view!.zoom).toBeGreaterThan(afterPlus)
  })

  it('shows Ungroup in the task bar when a single group is selected', async () => {
    const project = await mount()
    const a = Path.rectangle({ point: [100, 100], size: [20, 20] })
    const b = Path.rectangle({ point: [140, 100], size: [20, 20] })
    a.selected = b.selected = true
    project.commit('Draw')
    await nextTick()
    const getButtons = () =>
      [...root.querySelectorAll<HTMLButtonElement>('.task-bar button')].map(
        button => button.title
      )
    expect(getButtons()).toContain('Group (⌘G)')
    expect(getButtons()).not.toContain('Ungroup (⇧⌘G)')
    root.querySelector<HTMLButtonElement>('button[title="Group (⌘G)"]')!.click()
    await nextTick()
    expect(a.parent).toBeInstanceOf(Group)
    expect(getButtons()).toContain('Ungroup (⇧⌘G)')
    expect(getButtons()).not.toContain('Group (⌘G)')
    root
      .querySelector<HTMLButtonElement>('button[title="Ungroup (⇧⌘G)"]')!
      .click()
    await nextTick()
    expect(a.parent).toBe(project.activeLayer)
  })
})
