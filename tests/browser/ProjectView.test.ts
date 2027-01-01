import { afterEach, describe, expect, it } from 'vitest'
import { createApp, h, nextTick, shallowRef } from 'vue'
import type { App } from 'vue'
import { Group, Path, Rectangle, SymbolDefinition } from 'paper/hosted'
import type { SymbolItem } from 'paper/hosted'
import { clipboardType } from '../../src/project/clipboard.ts'
import { symbolType } from '../../src/project/symbols.ts'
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
          selectsItems: !selectsPoints,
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
    url.value = 'scriptographer://local/projects/Two Cards'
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

  it('lists in its context menu what applies to what is right-clicked', async () => {
    const project = await mount()
    const canvas = root.querySelector('canvas')!
    const rightClick = async (point: [number, number]) => {
      const { left, top } = canvas.getBoundingClientRect()
      const { x, y } = project.view!.projectToView(point)
      const init = {
        clientX: left + x,
        clientY: top + y,
        button: 2,
        bubbles: true,
        cancelable: true
      }
      const options = { ...init, isPrimary: true, pointerId: 1 }
      canvas.dispatchEvent(
        new PointerEvent('pointerdown', { ...options, buttons: 2 })
      )
      canvas.dispatchEvent(new PointerEvent('pointerup', options))
      const event = new MouseEvent('contextmenu', init)
      canvas.dispatchEvent(event)
      await nextTick()
      expect(event.defaultPrevented).toBe(true)
    }
    const getLabels = () =>
      [...root.querySelectorAll('.menu button span')].map(
        ({ textContent }) => textContent
      )
    const choose = async (label: string) => {
      const index = getLabels().indexOf(label)
      root
        .querySelectorAll<HTMLElement>('.menu button')
        [index].click()
      await nextTick()
      expect(getLabels()).toEqual([])
    }
    const a = Path.circle([50, 50], 20)
    const b = Path.circle([120, 50], 20)
    a.fillColor = b.fillColor = 'red'
    b.selected = true
    project.commit('Draw')
    // No tool gets the press:
    let presses = 0
    project.view!.on('mousedown', () => presses++)
    await rightClick([50, 50])
    expect(presses).toBe(0)
    expect(project.selectedItems).toEqual([a])
    expect(getLabels()).toEqual([
      'Undo',
      'Delete',
      'Duplicate',
      'Group',
      'Bring Forward',
      'Bring to Front',
      'Send Backward',
      'Send to Back',
      'Lock',
      'Hide'
    ])
    await choose('Bring to Front')
    expect(project.activeLayer.children).toEqual([b, a])
    // What is selected stays so, as all of it is meant:
    b.selected = true
    project.commit('Select')
    await rightClick([50, 50])
    expect(getLabels()).toContain('Group')
    await choose('Group')
    await rightClick([120, 50])
    expect(getLabels()).toContain('Ungroup')
    await choose('Lock')
    // Without a selection, it is about the project and the view:
    await rightClick([120, 50])
    expect(getLabels()).toEqual([
      'Undo',
      'Select All',
      'Unlock All',
      'Zoom to Fit',
      'Fit All',
      'Actual Size'
    ])
    press('Escape')
    await nextTick()
    expect(getLabels()).toEqual([])
  })

  it('copies and pastes symbols as symbols, and as SVG', async () => {
    const project = await mount()
    const definition = new SymbolDefinition(Path.circle([0, 0], 10))
    definition.place([50, 50]).selected = true
    project.commit('Draw')
    const copied = new DataTransfer()
    const dispatch = (type: string, clipboardData: DataTransfer) =>
      document.body.dispatchEvent(
        new ClipboardEvent(type, {
          clipboardData,
          bubbles: true,
          cancelable: true
        })
      )
    dispatch('copy', copied)
    dispatch('paste', copied)
    const [layer] = project.layers
    expect(layer.children!.length).toBe(2)
    expect((layer.lastChild as SymbolItem).definition).toBe(definition)
    // What can't be read, as from a newer version, comes as SVG:
    const newer = new DataTransfer()
    newer.setData('text/plain', copied.getData('text/plain'))
    newer.setData(clipboardType, '{"version":1000}')
    dispatch('paste', newer)
    expect(layer.children!.length).toBe(3)
    const [width, pastedWidth] = [layer.firstChild!, layer.lastChild!].map(
      item => item.bounds.width
    )
    expect(pastedWidth).toBeCloseTo(width, 3)
    // Without that, all stays as it is:
    newer.setData('text/plain', 'Text')
    dispatch('paste', newer)
    expect(layer.children!.length).toBe(3)
    expect(layer.lastChild!.selected).toBe(true)
  })

  it('places a symbol where it drops', async () => {
    const project = await mount()
    new SymbolDefinition(Path.circle([0, 0], 10)).place([50, 50])
    project.commit('Draw')
    const [definition] = project.definitions.symbols
    const dataTransfer = new DataTransfer()
    dataTransfer.setData(symbolType, definition.key!)
    root
      .querySelector('canvas')!
      .dispatchEvent(
        new DragEvent('drop', {
          dataTransfer,
          clientX: 120,
          clientY: 80,
          bubbles: true
        })
      )
    const placed = project.activeLayer.lastChild as SymbolItem
    expect(placed.definition).toBe(definition)
    const { x, y } = project.view!.projectToView(placed.position)
    expect(x).toBeCloseTo(120)
    expect(y).toBeCloseTo(80)
    expect(project.history.undoLabel).toBe('Place Symbol')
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

  it('shows several artboards with their names, and one without', async () => {
    const project = await mount()
    const getNames = () =>
      [...root.querySelectorAll('.artboard-name')].map(
        ({ textContent, className }) =>
          `${textContent.trim()}${/ active/.test(className) ? '*' : ''}`
      )
    expect(root.querySelectorAll('.artboard').length).toBe(1)
    expect(getNames()).toEqual([])
    const { id } = project.sheets.add({
      name: 'Poster',
      bounds: { x: 820, y: 0, width: 400, height: 600 }
    })
    // Also before that is a step, as while a script animates:
    await nextTick()
    expect(getNames()).toEqual(['Artboard 1*', 'Poster'])
    const [first, second] = root.querySelectorAll('.artboard')
    const { zoom } = view.value!
    const from = first.getBoundingClientRect()
    const to = second.getBoundingClientRect()
    expect(to.left - from.left).toBeCloseTo(820 * zoom, 1)
    expect(to.width).toBeCloseTo(400 * zoom, 1)
    project.sheets.set(id, { name: 'Card' })
    await nextTick()
    expect(getNames()).toEqual(['Artboard 1*', 'Card'])
    // The press goes to the canvas, which tools can draw on there, too:
    const pressName = async (index: number) => {
      const name = root.querySelectorAll('.artboard-name')[index]
      const { left, top } = name.getBoundingClientRect()
      const init = { clientX: left + 5, clientY: top + 5 }
      const canvas = document.elementFromPoint(init.clientX, init.clientY)!
      expect(canvas.tagName).toBe('CANVAS')
      canvas.dispatchEvent(
        new PointerEvent('pointerdown', {
          ...init,
          isPrimary: true,
          bubbles: true
        })
      )
      await nextTick()
      return getNames()
    }
    expect(await pressName(1)).toEqual(['Artboard 1', 'Card*'])
    expect(await pressName(0)).toEqual(['Artboard 1*', 'Card'])
    // Where names overlap, the upper one is pressed, also after reordering:
    project.sheets.set(id, { bounds: project.sheets.get(1).bounds })
    await nextTick()
    expect(await pressName(0)).toEqual(['Artboard 1', 'Card*'])
    project.sheets.move(id, 0)
    await nextTick()
    expect(await pressName(0)).toEqual(['Card', 'Artboard 1*'])
  })

  it('activates the artboard that is pressed, but not on panning', async () => {
    const project = await mount()
    const { sheets } = project
    const { id } = sheets.add({
      name: '',
      bounds: { x: 820, y: 0, width: 400, height: 600 }
    })
    project.view!.center = new Rectangle(820, 0, 400, 600).center
    const canvas = root.querySelector('canvas')!
    const { left, top, width, height } = canvas.getBoundingClientRect()
    const pressMiddle = (button: number, isPrimary = true) => {
      for (const type of ['pointerdown', 'pointerup']) {
        canvas.dispatchEvent(
          new PointerEvent(type, {
            button,
            pointerId: 1,
            isPrimary,
            clientX: left + width / 2,
            clientY: top + height / 2,
            bubbles: true,
            cancelable: true
          })
        )
      }
    }
    // What a tool finds that draws on the active one:
    const found: number[] = []
    project.view!.on('mousedown', () => {
      found.push(sheets.active.id)
    })
    press(' ')
    pressMiddle(0)
    document.dispatchEvent(new KeyboardEvent('keyup', { key: ' ' }))
    pressMiddle(2)
    // A second finger:
    pressMiddle(0, false)
    expect(sheets.active.id).toBe(1)
    // A field that is still being edited is the one of the first artboard:
    const field = document.body.appendChild(document.createElement('input'))
    const changed: number[] = []
    field.addEventListener('change', () => changed.push(sheets.active.id))
    field.focus()
    document.execCommand('insertText', false, '500')
    pressMiddle(0)
    field.remove()
    expect(changed).toEqual([1])
    expect(sheets.active.id).toBe(id)
    expect(found.at(-1)).toBe(id)
  })

  it('exports and fits the active artboard', async () => {
    const project = await mount()
    const { getPNG, getSVG, fit } = view.value!
    const { id } = project.sheets.add({
      name: '',
      bounds: { x: 1000, y: 50, width: 300, height: 200 }
    })
    project.sheets.activate(id)
    expect(getSVG()).toContain('viewBox="1000,50,300,200"')
    fit()
    expect(project.view!.center.toString()).toBe('{ x: 1150, y: 150 }')
    // Browsers can't make pictures of twice the size of this one:
    const bounds = { x: 0, y: 0, width: 16384, height: 100 }
    project.sheets.set(id, { bounds })
    const image = await createImageBitmap(await getPNG(2))
    expect([image.width, image.height]).toEqual([16384, 100])
  })

  it('names exported files after the artboard if there are several', async () => {
    const project = await mount()
    const names: string[] = []
    // Stands in for the browser's download, which leaves no trace in the page:
    const { click } = HTMLAnchorElement.prototype
    HTMLAnchorElement.prototype.click = function () {
      names.push(this.download)
    }
    try {
      const { exportSVG, exportPNG } = view.value!
      exportSVG()
      project.sheets.add({
        name: 'Poster',
        bounds: { x: 820, y: 0, width: 20, height: 20 }
      })
      exportSVG()
      project.sheets.activate(2)
      await exportPNG()
    } finally {
      HTMLAnchorElement.prototype.click = click
    }
    expect(names).toEqual([
      'Test.json.svg',
      'Test.json – Artboard 1.svg',
      'Test.json – Poster.png'
    ])
  })

  it('fits all artboards, also as it opens', async () => {
    const saved = await mount()
    saved.sheets.add({
      name: '',
      bounds: { x: 2000, y: 0, width: 800, height: 600 }
    })
    saved.commit('Add Artboard')
    const file = serializeProject(saved)
    app.unmount()
    const project = await mount(file)
    const { bounds } = project.view!
    expect(bounds.contains(new Rectangle(0, 0, 2800, 600))).toBe(true)
    press('1', { code: 'Digit1', shiftKey: true })
    expect(project.view!.center.x).toBeCloseTo(400)
    press('º', { code: 'Digit0', altKey: true, metaKey: true })
    expect(project.view!.center.x).toBeCloseTo(1400)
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
    expect(getEnabled()).toEqual([
      'Select All',
      'Zoom to Fit',
      'Fit All',
      'Actual Size'
    ])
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
      'Fit All',
      'Actual Size'
    ]
    expect(getEnabled()).toEqual(selected)
    press('g', { metaKey: true })
    // A group on its own is grouped already:
    expect(getEnabled()).toEqual(
      selected.flatMap(label =>
        label === 'Group' ? ['Ungroup', 'Edit Contents'] : label
      )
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

  it('goes into groups with double-clicks, and out with Escape and the bar', async () => {
    const project = await mount()
    const canvas = root.querySelector('canvas')!
    const doubleClick = async () => {
      canvas.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))
      await nextTick()
    }
    const getNames = () =>
      [
        ...root.querySelectorAll(
          '.focus-bar > :is(button:not(.icon), span)'
        )
      ].map(element => element.textContent.trim())
    const inner = new Group([Path.circle([50, 50], 10)])
    const outer = new Group([inner])
    outer.name = 'Tree'
    outer.selected = true
    project.commit('Draw')
    // As the tool selects what is clicked:
    await doubleClick()
    expect(project.focusedGroup).toBe(outer)
    inner.selected = true
    project.commit('Select')
    await doubleClick()
    expect(getNames()).toEqual(['Layer', 'Tree', 'Group'])
    press('Escape')
    await nextTick()
    expect(project.focusedGroup).toBe(outer)
    expect(getNames()).toEqual(['Layer', 'Tree'])
    project.deselectAll()
    project.commit('Deselect')
    await doubleClick()
    expect(project.focusedGroup).toBe(null)
    expect(getNames()).toEqual([])
    await doubleClick()
    root
      .querySelector<HTMLElement>('.focus-bar button:not(.icon)')!
      .click()
    expect(project.focusedGroup).toBe(null)
    expect(project.history.undoLabel).toBe('Draw')
  })

  it('opens a placed symbol with a double-click, in place of it', async () => {
    const project = await mount()
    const symbol = new SymbolDefinition(Path.circle([0, 0], 10), {
      name: 'Leaf'
    })
    const placed = symbol.place([50, 50])
    placed.scale(2)
    placed.selected = true
    project.commit('Draw')
    root
      .querySelector('canvas')!
      .dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))
    await nextTick()
    const { group } = project.openSymbol!
    expect(project.focusedGroup).toBe(group)
    expect(group.bounds.width).toBeCloseTo(40, 3)
    const current = root.querySelector('.focus-bar .current')!
    expect(current.textContent.trim()).toBe('Leaf')
    press('Escape')
    await nextTick()
    expect(project.openSymbol).toBe(null)
    expect(project.selectedItems).toEqual([placed])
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
