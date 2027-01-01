import { afterEach, describe, expect, it, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import { createApp, h, nextTick } from 'vue'
import type { App } from 'vue'
import { Group, Layer, Path, SymbolDefinition } from 'paper/hosted'
import { enter } from '../../src/project/focus.ts'
import { Project } from '../../src/project/Project.ts'
import { scope } from '../../src/scope.ts'
import LayersPanel from '../../src/ui/LayersPanel.vue'
import '../../src/theme/theme.css'
import '../../src/theme/wireframe.css'

describe('LayersPanel', () => {
  let app: App
  const root = document.body.appendChild(document.createElement('div'))
  // For the theme's rules:
  root.id = 'app'

  // The lock and the eye of the item's row, which follows its layer's:
  function getToggles() {
    const [eye, lock] =
      root.querySelectorAll<HTMLButtonElement>(
        'li.item .toggle'
      )
    return { lock, eye }
  }

  afterEach(() => app.unmount())

  it('shows on its lock and its eye what a click on them changed', async () => {
    scope.activate()
    const project = new Project(document.createElement('canvas'))
    const item = Path.rectangle({ point: [0, 0], size: [100, 50] })
    project.commit('Draw')
    app = createApp(() => h(LayersPanel, { project }))
    app.mount(root)
    expect(getToggles().lock.title).toBe('Lock')
    getToggles().lock.click()
    await nextTick()
    expect(item.locked).toBe(true)
    expect(getToggles().lock.title).toBe('Unlock')
    expect([...getToggles().lock.classList]).toContain('set')
    getToggles().lock.click()
    await nextTick()
    expect(item.locked).toBe(false)
    expect(getToggles().lock.title).toBe('Lock')
    getToggles().eye.click()
    await nextTick()
    expect(item.visible).toBe(false)
    expect(getToggles().eye.title).toBe('Show')
  })

  it('takes a click on a lock that the pointer has not shown yet', () => {
    scope.activate()
    const project = new Project(document.createElement('canvas'))
    Path.rectangle({ point: [0, 0], size: [100, 50] })
    project.commit('Draw')
    app = createApp(() => h(LayersPanel, { project }))
    app.mount(root)
    // As on a touch screen, where nothing hovers before the tap:
    const { lock } = getToggles()
    const { left, top, width, height } = lock.getBoundingClientRect()
    const hit = document.elementFromPoint(left + width / 2, top + height / 2)
    expect(hit?.closest('button')).toBe(lock)
  })
  it('picks rows apart from what is selected on the artboard', async () => {
    scope.activate()
    const project = new Project(document.createElement('canvas'))
    const items = [0, 1, 2, 3].map(x =>
      Path.rectangle({ point: [x * 20, 0], size: [10, 10] })
    )
    project.commit('Draw')
    app = createApp(() => h(LayersPanel, { project }))
    app.mount(root)
    const getRows = () => [...root.querySelectorAll<HTMLElement>('li.item')]
    const getPicked = () =>
      getRows().map(row => row.classList.contains('picked'))
    const getSelected = () =>
      getRows().map(row => !!row.querySelector('.selection.set'))
    const click = async (target: Element, options: MouseEventInit = {}) => {
      target.dispatchEvent(
        new MouseEvent('click', { bubbles: true, ...options })
      )
      await nextTick()
    }
    // Selecting on the artboard marks the item, which is the last row, and
    // picks no row:
    items[0].selected = true
    project.commit('Select')
    await nextTick()
    expect(getSelected()).toEqual([false, false, false, true])
    expect(getPicked()).toEqual([false, false, false, false])
    // Picking rows leaves the selection as it is:
    await click(getRows()[0])
    await click(getRows()[2], { shiftKey: true })
    expect(getPicked()).toEqual([true, true, true, false])
    await click(getRows()[1], { metaKey: true })
    expect(getPicked()).toEqual([true, false, true, false])
    expect(project.selectedItems).toEqual([items[0]])
    // A click on the mark selects, and keeps the picked rows:
    await click(getRows()[1].querySelector('.selection')!)
    expect(project.selectedItems).toEqual([items[2]])
    expect(getSelected()).toEqual([false, true, false, false])
    expect(getPicked()).toEqual([true, false, true, false])
    // The marks have the color in which the layer shows its selection:
    project.activeLayer.data.selectionColor = 'red'
    project.commit('Color')
    await nextTick()
    const getColors = () =>
      [...root.querySelectorAll('.selection.set')].map(
        mark => getComputedStyle(mark, '::before').backgroundColor
      )
    expect(new Set(getColors())).toEqual(new Set(['rgb(255, 0, 0)']))
    expect(root.querySelector('li.layer .selection.set')).not.toBeNull()
  })

  it("selects a layer's unlocked visible items from its square", async () => {
    scope.activate()
    const project = new Project(document.createElement('canvas'))
    const first = project.activeLayer
    const a = Path.rectangle({ point: [0, 0], size: [10, 10], name: 'a' })
    const hidden = Path.rectangle({
      point: [10, 0],
      size: [10, 10],
      visible: false
    })
    const locked = Path.rectangle({
      point: [20, 0],
      size: [10, 10],
      locked: true
    })
    const second = new Layer()
    const b = Path.rectangle({ point: [30, 0], size: [10, 10], name: 'b' })
    project.commit('Draw')
    app = createApp(() => h(LayersPanel, { project }))
    app.mount(root)
    const [top, bottom] = root.querySelectorAll('li.layer')
    const click = async (target: Element, options: MouseEventInit = {}) => {
      target.dispatchEvent(
        new MouseEvent('click', { bubbles: true, ...options })
      )
      await nextTick()
    }
    // Clicking the layer row still only activates it:
    await click(bottom)
    expect(project.activeLayer).toBe(first)
    expect(project.selectedItems).toEqual([])
    // Clicking its square selects its visible unlocked items:
    await click(bottom.querySelector('.selection')!)
    expect(project.selectedItems).toEqual([a])
    expect(hidden.selected).toBe(false)
    expect(locked.selected).toBe(false)
    // Shift-clicking another layer's square adds its items, and again removes:
    await click(top.querySelector('.selection')!, { shiftKey: true })
    expect(project.selectedItems).toEqual([a, b])
    expect(project.activeLayer).toBe(first)
    await click(top.querySelector('.selection')!, { shiftKey: true })
    expect(project.selectedItems).toEqual([a])
    // A hidden or locked layer's square is disabled:
    second.visible = false
    project.commit('Visibility')
    await nextTick()
    expect(
      (top.querySelector('.selection') as HTMLButtonElement).disabled
    ).toBe(true)
    second.visible = true
    second.locked = true
    project.commit('Lock')
    await nextTick()
    expect(
      (top.querySelector('.selection') as HTMLButtonElement).disabled
    ).toBe(true)
  })

  it('reorders layers when a layer row is dragged onto another', async () => {
    scope.activate()
    const project = new Project(document.createElement('canvas'))
    project.activeLayer.name = 'Bottom'
    new Layer({ name: 'Middle' })
    new Layer({ name: 'Top' })
    project.commit('New Layers')
    app = createApp(() => h(LayersPanel, { project }))
    app.mount(root)
    const [top, , bottom] = root.querySelectorAll('li.layer')
    expect((bottom as HTMLElement).draggable).toBe(true)
    bottom.dispatchEvent(new DragEvent('dragstart', { bubbles: true }))
    const { top: topY } = top.getBoundingClientRect()
    top.dispatchEvent(
      new DragEvent('dragover', { bubbles: true, clientY: topY + 1 })
    )
    top.dispatchEvent(new DragEvent('drop', { bubbles: true }))
    await nextTick()
    expect(project.layers.map(layer => layer.name)).toEqual([
      'Middle',
      'Top',
      'Bottom'
    ])
    // Drag back below Middle:
    const [first, , last] = root.querySelectorAll('li.layer')
    first.dispatchEvent(new DragEvent('dragstart', { bubbles: true }))
    const { bottom: bottomY } = last.getBoundingClientRect()
    last.dispatchEvent(
      new DragEvent('dragover', { bubbles: true, clientY: bottomY - 1 })
    )
    last.dispatchEvent(new DragEvent('drop', { bubbles: true }))
    await nextTick()
    expect(project.layers.map(layer => layer.name)).toEqual([
      'Bottom',
      'Middle',
      'Top'
    ])
    project.undo()
    expect(project.layers.map(layer => layer.name)).toEqual([
      'Middle',
      'Top',
      'Bottom'
    ])
    // Dragging a layer over an open layer's lower half or its items stands
    // for that layer and shows the drop line below its last shown row:
    const middle = project.layers[0]
    middle.activate()
    Path.rectangle({ point: [0, 0], size: [10, 10], name: 'm1' })
    Path.rectangle({ point: [10, 0], size: [10, 10], name: 'm2' })
    project.commit('Draw')
    await nextTick()
    const [rowBottom, , rowMiddle] = root.querySelectorAll('li.layer')
    const [rowM2, rowM1] = root.querySelectorAll('li.item')
    rowBottom.dispatchEvent(new DragEvent('dragstart', { bubbles: true }))
    const { bottom: middleBottom } = rowMiddle.getBoundingClientRect()
    rowMiddle.dispatchEvent(
      new DragEvent('dragover', { bubbles: true, clientY: middleBottom - 1 })
    )
    await nextTick()
    expect(rowMiddle.classList.contains('drop-below')).toBe(false)
    expect(rowM1.classList.contains('drop-below')).toBe(true)
    rowM2.dispatchEvent(new DragEvent('dragover', { bubbles: true }))
    await nextTick()
    expect(rowM1.classList.contains('drop-below')).toBe(true)
    rowM2.dispatchEvent(new DragEvent('drop', { bubbles: true }))
    await nextTick()
    expect(project.layers.map(layer => layer.name)).toEqual([
      'Bottom',
      'Middle',
      'Top'
    ])
  })

  it('drags all picked rows, in their order', async () => {
    scope.activate()
    const project = new Project(document.createElement('canvas'))
    for (const name of ['a', 'b', 'c', 'd']) {
      Path.rectangle({ point: [0, 0], size: [10, 10], name })
    }
    project.commit('Draw')
    app = createApp(() => h(LayersPanel, { project }))
    app.mount(root)
    const [, rowC, rowB, rowA] = root.querySelectorAll('li.item')
    rowB.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    rowA.dispatchEvent(
      new MouseEvent('click', { bubbles: true, shiftKey: true })
    )
    rowB.dispatchEvent(new DragEvent('dragstart', { bubbles: true }))
    const { top } = rowC.getBoundingClientRect()
    rowC.dispatchEvent(
      new DragEvent('dragover', { bubbles: true, clientY: top + 1 })
    )
    rowC.dispatchEvent(new DragEvent('drop', { bubbles: true }))
    expect(project.activeLayer.children!.map(item => item.name)).toEqual([
      'c',
      'a',
      'b',
      'd'
    ])
  })
  it('moves what is selected to another layer by its mark', async () => {
    scope.activate()
    const project = new Project(document.createElement('canvas'))
    const createPath = (name: string) =>
      Path.rectangle({ point: [0, 0], size: [10, 10], name })
    const a = createPath('a')
    const b = createPath('b')
    createPath('c')
    new Layer()
    createPath('d')
    a.selected = b.selected = true
    project.commit('Draw')
    app = createApp(() => h(LayersPanel, { project }))
    app.mount(root)
    const getRow = (name: string) =>
      [...root.querySelectorAll('li.item')].find(
        row => row.querySelector('.name')!.textContent!.trim() === name
      )!
    const getMark = (row: Element) => row.querySelector('.selection')!
    const getNames = () =>
      project.layers.map(layer => layer.children!.map(item => item.name))
    // It stays where it is, as nothing visible follows the pointer:
    const setDragImage = vi.spyOn(DataTransfer.prototype, 'setDragImage')
    // It takes no other place in its own layer:
    await userEvent.dragAndDrop(getMark(getRow('a')), getRow('c'))
    const [[image]] = setDragImage.mock.calls
    setDragImage.mockRestore()
    expect((image as HTMLImageElement).naturalWidth).toBe(1)
    expect(getNames()).toEqual([['a', 'b', 'c'], ['d']])
    // A row of another layer stands for the layer:
    await userEvent.dragAndDrop(getMark(getRow('a')), getRow('d'))
    expect(getNames()).toEqual([['b', 'c'], ['d', 'a']])
    project.undo()
    await nextTick()
    // The mark of the layer takes all that is selected in it:
    const [top, bottom] = root.querySelectorAll('li.layer')
    await userEvent.dragAndDrop(getMark(bottom), top)
    expect(getNames()).toEqual([['c'], ['d', 'a', 'b']])
    // While a row goes where it is dropped:
    await userEvent.dragAndDrop(getRow('b'), getRow('c'))
    expect(getNames()[1]).toEqual(['d', 'a'])
  })

  it('marks the layer that new items go into, in its color', async () => {
    scope.activate()
    const project = new Project(document.createElement('canvas'))
    const layer = project.activeLayer
    new Layer()
    project.commit('New Layer')
    app = createApp(() => h(LayersPanel, { project }))
    app.mount(root)
    const [added, first] = root.querySelectorAll<HTMLElement>('li.layer')
    const getBackgrounds = () =>
      [added, first].map(row => getComputedStyle(row).backgroundColor)
    const none = 'rgba(0, 0, 0, 0)'
    const [marked, unmarked] = getBackgrounds()
    expect(marked).not.toBe(none)
    expect(unmarked).toBe(none)
    first.click()
    await nextTick()
    expect(project.activeLayer).toBe(layer)
    expect(getBackgrounds()[0]).toBe(none)
    expect([none, marked]).not.toContain(getBackgrounds()[1])
  })

  it('moves each level in by the same step, with or without a triangle', () => {
    scope.activate()
    const project = new Project(document.createElement('canvas'))
    const createPath = () => Path.rectangle({ point: [0, 0], size: [10, 10] })
    createPath()
    new Group([createPath()])
    // An empty layer, which has no triangle:
    new Layer()
    project.commit('Draw')
    app = createApp(() => h(LayersPanel, { project }))
    app.mount(root)
    const getLefts = () =>
      [...root.querySelectorAll('.name')].map(
        name => name.getBoundingClientRect().left
      )
    const [empty, layer, group, path] = getLefts()
    expect(empty).toBe(layer)
    expect(group).toBeGreaterThan(layer)
    expect(path).toBe(group)
  })

  it('deletes picked rows or the active layer in one step, never the last layer', async () => {
    scope.activate()
    const project = new Project(document.createElement('canvas'))
    const first = project.activeLayer
    first.name = 'First'
    Path.rectangle({ point: [0, 0], size: [10, 10], name: 'a' })
    Path.rectangle({ point: [10, 0], size: [10, 10], name: 'b' })
    Path.rectangle({ point: [20, 0], size: [10, 10], name: 'c' })
    project.commit('Draw')
    let panel: { canDelete: boolean; remove(): void } | null = null
    app = createApp(() =>
      h(LayersPanel, {
        project,
        ref: instance => (panel = instance as any)
      })
    )
    app.mount(root)
    const getChildNames = () => first.children!.map(item => item.name)
    const getLayerNames = () => project.layers.map(layer => layer.name)
    // With one layer and no picked rows, nothing can be deleted:
    expect(panel!.canDelete).toBe(false)
    panel!.remove()
    expect(getLayerNames()).toEqual(['First'])
    // Pick two rows, collapse the layer so they no longer show:
    const [rowC, rowB] = root.querySelectorAll('li.item')
    rowC.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    rowB.dispatchEvent(
      new MouseEvent('click', { bubbles: true, shiftKey: true })
    )
    await nextTick()
    expect(panel!.canDelete).toBe(true)
    const disclosure = root.querySelector<HTMLButtonElement>(
      'li.layer .disclosure'
    )!
    disclosure.click()
    await nextTick()
    expect(panel!.canDelete).toBe(false)
    panel!.remove()
    expect(getChildNames()).toEqual(['a', 'b', 'c'])
    // Expand again and delete the shown picked rows in one undo step:
    disclosure.click()
    await nextTick()
    expect(panel!.canDelete).toBe(true)
    panel!.remove()
    await nextTick()
    expect(getChildNames()).toEqual(['a'])
    expect(panel!.canDelete).toBe(false)
    project.undo()
    await nextTick()
    expect(getChildNames()).toEqual(['a', 'b', 'c'])
    // With two layers, deleting removes the active layer, never the last:
    new Layer({ name: 'Top' })
    project.commit('New Layer')
    await nextTick()
    expect(panel!.canDelete).toBe(true)
    panel!.remove()
    await nextTick()
    expect(getLayerNames()).toEqual(['First'])
    expect(project.activeLayer).toBe(first)
    expect(panel!.canDelete).toBe(false)
    panel!.remove()
    expect(getLayerNames()).toEqual(['First'])
    project.undo()
    expect(getLayerNames()).toEqual(['First', 'Top'])
  })

  it('dims hidden and locked rows, including their children', async () => {
    scope.activate()
    const project = new Project(document.createElement('canvas'))
    const layer = project.activeLayer
    const path = Path.rectangle({ point: [0, 0], size: [10, 10], name: 'Box' })
    project.commit('Draw')
    app = createApp(() => h(LayersPanel, { project }))
    app.mount(root)
    const getRows = () => [...root.querySelectorAll('li')]
    const getOpacities = () =>
      getRows().map(
        row => +getComputedStyle(row.querySelector('.name')!).opacity
      )
    expect(getOpacities()).toEqual([1, 1])
    path.visible = false
    project.commit('Visibility')
    await nextTick()
    expect(getRows()[1].classList.contains('hidden')).toBe(true)
    expect(getOpacities()[0]).toBe(1)
    expect(getOpacities()[1]).toBeLessThan(1)
    path.visible = true
    layer.visible = false
    project.commit('Visibility')
    await nextTick()
    expect(getRows().map(row => row.classList.contains('hidden'))).toEqual([
      true,
      true
    ])
    expect(getOpacities().every(opacity => opacity < 1)).toBe(true)
    layer.visible = true
    layer.locked = true
    project.commit('Lock')
    await nextTick()
    expect(getRows().map(row => row.classList.contains('locked'))).toEqual([
      true,
      true
    ])
    expect(getOpacities().every(opacity => opacity < 1)).toBe(true)
  })

  it('opens the focused group, and dims what is outside of it', async () => {
    scope.activate()
    const project = new Project(document.createElement('canvas'))
    const outside = Path.circle([10, 10], 5)
    const group = new Group([Path.circle([30, 10], 5)])
    project.commit('Draw')
    app = createApp(() => h(LayersPanel, { project }))
    app.mount(root)
    enter(project, group)
    await nextTick()
    const rows = [...root.querySelectorAll('li')]
    expect(rows.map(row => row.classList.contains('outside'))).toEqual([
      false,
      false,
      false,
      true
    ])
    rows.at(-1)!.querySelector<HTMLElement>('.selection')!.click()
    expect(outside.selected).toBe(true)
  })

  it('shows the art of the open symbol in place of it, and renames it', async () => {
    scope.activate()
    const project = new Project(document.createElement('canvas'))
    const symbol = new SymbolDefinition(Path.circle([0, 0], 10), {
      name: 'Leaf'
    })
    const placed = symbol.place([50, 50])
    project.commit('Draw')
    app = createApp(() => h(LayersPanel, { project }))
    app.mount(root)
    enter(project, placed)
    await nextTick()
    const getNames = () =>
      [...root.querySelectorAll('li .name')].map(name =>
        name.textContent!.trim()
      )
    expect(getNames()).toEqual(['Layer', 'Leaf', 'Path'])
    const name = root.querySelectorAll('li .name')[1]
    name.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))
    await nextTick()
    const input = root.querySelector<HTMLInputElement>('li input.name')!
    input.value = 'Blossom'
    input.dispatchEvent(new FocusEvent('blur'))
    await nextTick()
    expect(symbol.name).toBe('Blossom')
    expect(getNames()).toEqual(['Layer', 'Blossom', 'Path'])
    expect(project.openSymbol).not.toBe(null)
  })

  it('tells given names from those of the kinds of items', () => {
    scope.activate()
    const project = new Project(document.createElement('canvas'))
    Path.rectangle({ point: [0, 0], size: [10, 10] })
    Path.rectangle({ point: [0, 0], size: [10, 10], name: 'Window' })
    project.commit('Draw')
    app = createApp(() => h(LayersPanel, { project }))
    app.mount(root)
    const names = [...root.querySelectorAll('li.item .name')]
    expect(names.map(name => name.textContent!.trim())).toEqual([
      'Window',
      'Path'
    ])
    expect(names.map(name => name.classList.contains('given'))).toEqual([
      true,
      false
    ])
  })
})
