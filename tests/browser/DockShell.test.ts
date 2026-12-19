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
          panels: [{ id: 'editor', title: 'Editor' }],
          style: { width: '800px', height: '400px' }
        },
        {
          actions: () => h('button', 'An action that takes its room'),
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
    layout.sides.left.size = 300.4
    await nextTick()
    expect(side.getBoundingClientRect().width).toBe(300)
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
})
