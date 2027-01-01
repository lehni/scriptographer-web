import { afterEach, describe, expect, it } from 'vitest'
import { createApp, h, nextTick, reactive } from 'vue'
import type { App } from 'vue'
import '../../src/theme/theme.css'
import DockShell from '../../src/ui/dock/DockShell.vue'
import { createLayout } from '../../src/ui/dock/layout.ts'

describe('DockShell', () => {
  let app: App
  const root = document.body.appendChild(document.createElement('div'))

  afterEach(() => app.unmount())

  it('keeps a side as wide as the headers of its panels', async () => {
    const layout = reactive(
      createLayout(
        { left: [['editor']], right: [], bottom: [] },
        { left: 400, right: 200, bottom: 200 }
      )
    )
    app = createApp(() =>
      h(
        DockShell,
        {
          layout,
          panels: [{ id: 'editor', title: 'A title that takes its room' }],
          style: { width: '800px', height: '400px' }
        },
        {
          // What a panel holds doesn't count:
          panel: () => h('div', { style: { width: '600px' } })
        }
      )
    )
    app.mount(root)
    const side = root.querySelector('.side.left')!
    const header = side.querySelector('.tabs')!
    expect(side.clientWidth).toBe(400)
    // In whole pixels, also after a pointer that isn't:
    layout.sides.left.size = 350.4
    await nextTick()
    expect(side.getBoundingClientRect().width).toBe(350)
    layout.sides.left.size = 60
    await nextTick()
    expect(side.clientWidth).toBeGreaterThan(160)
    expect(side.clientWidth).toBeLessThan(400)
    expect(header.scrollWidth).toBe(header.clientWidth)
  })

  it('folds a stack to its header, showing what it holds while it does', async () => {
    const layout = reactive(
      createLayout(
        { left: [['scripts'], ['editor']], right: [], bottom: [] },
        { left: 300, right: 200, bottom: 200 }
      )
    )
    app = createApp(() =>
      h(
        DockShell,
        {
          layout,
          panels: [
            { id: 'scripts', title: 'Scripts' },
            { id: 'editor', title: 'Editor' }
          ],
          style: { width: '800px', height: '400px' }
        },
        { panel: () => h('div', { style: { height: '600px' } }) }
      )
    )
    app.mount(root)
    const [scripts, editor] = root.querySelectorAll<HTMLElement>(
      '.side.left > .dock-stack'
    )
    const header = scripts.querySelector<HTMLElement>('.tabs')!
    layout.sides.left.stacks[0].isCollapsed = true
    await nextTick()
    expect(scripts.querySelector('.body')).not.toBeNull()
    await new Promise(resolve => setTimeout(resolve, 400))
    expect(scripts.querySelector('.body')).toBeNull()
    expect(scripts.offsetHeight).toBe(header.offsetHeight)
    // The other stack takes the room, with the line above it, also with more
    // to hold than it has:
    expect(editor.offsetHeight).toBe(400 - scripts.offsetHeight)
  })

  it('moves tabs, and whole stacks by the rest of their header', async () => {
    const layout = reactive(
      createLayout(
        { left: [], right: [['layers', 'symbols']], bottom: [] },
        { left: 200, right: 200, bottom: 200 }
      )
    )
    app = createApp(() =>
      h(DockShell, {
        layout,
        panels: [
          { id: 'layers', title: 'Layers' },
          { id: 'symbols', title: 'Symbols' }
        ],
        // Within the window of the test, for the drop to find its place:
        style: { width: '400px', height: '400px' }
      })
    )
    app.mount(root)
    const shell = root.firstElementChild!.getBoundingClientRect()
    const find = (selector: string) =>
      root.querySelector<HTMLElement>(selector)!
    const getOrder = () =>
      [...root.querySelectorAll('.tab')].map(tab => tab.textContent!.trim())
    const drag = async (
      element: HTMLElement,
      x: number,
      y: number,
      onMove?: () => void
    ) => {
      // Only a real pointer can be captured:
      element.setPointerCapture = () => {}
      const { left, top } = element.getBoundingClientRect()
      const send = (type: string, x: number, y: number) =>
        element.dispatchEvent(
          new PointerEvent(type, { clientX: x, clientY: y, bubbles: true })
        )
      send('pointerdown', left + 5, top + 5)
      send('pointermove', shell.left + x, shell.top + y)
      await nextTick()
      onMove?.()
      send('pointerup', shell.left + x, shell.top + y)
      await nextTick()
    }
    const getSymbols = () => find('[data-panel="symbols"]')
    const content = find('.dock-stack')
    await drag(getSymbols(), 205, 10, () =>
      expect(find('.tab.mark').textContent!.trim()).toBe('Layers')
    )
    expect(getOrder()).toEqual(['Symbols', 'Layers'])
    await drag(getSymbols(), 380, 10, () =>
      expect(find('.grip.mark')).not.toBeNull()
    )
    expect(getOrder()).toEqual(['Layers', 'Symbols'])
    // It is still the same stack:
    expect(find('.dock-stack')).toBe(content)
    await drag(getSymbols(), 60, 100)
    expect(layout.floating.map(({ panels }) => panels)).toEqual([['symbols']])
    expect(layout.sides.right.stacks.length).toBe(1)
    await drag(getSymbols(), 390, 390)
    expect(layout.floating).toEqual([])
    const { stacks } = layout.sides.right
    expect(stacks.map(({ panels }) => panels)).toEqual([
      ['layers'],
      ['symbols']
    ])
    await drag(getSymbols(), 390, 10)
    expect(stacks.map(({ panels }) => panels)).toEqual([['layers', 'symbols']])
    await drag(find('.grip'), 150, 100)
    expect(layout.floating.map(({ panels }) => panels)).toEqual([
      ['layers', 'symbols']
    ])
    // Over itself it moves too:
    const { x } = layout.floating[0]
    const { left } = find('.grip').getBoundingClientRect()
    await drag(find('.grip'), left - shell.left + 25, 105)
    expect(layout.floating[0].x).toBe(x + 20)
  })

  it('draws a line below the last stack only if all are folded', async () => {
    const layout = reactive(
      createLayout(
        { left: [['scripts'], ['editor']], right: [], bottom: [] },
        { left: 300, right: 200, bottom: 200 }
      )
    )
    app = createApp(() =>
      h(DockShell, {
        layout,
        panels: [
          { id: 'scripts', title: 'Scripts' },
          { id: 'editor', title: 'Editor' }
        ]
      })
    )
    app.mount(root)
    const [first, last] = layout.sides.left.stacks
    const getLine = () =>
      getComputedStyle(root.querySelector('.dock-stack:last-child')!)
        .borderBottomWidth
    last.isCollapsed = true
    await nextTick()
    expect(getLine()).toBe('0px')
    first.isCollapsed = true
    await nextTick()
    expect(getLine()).toBe('1px')
  })
})
