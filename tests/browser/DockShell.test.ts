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
    layout.sides.left.size = 60
    await nextTick()
    expect(side.clientWidth).toBeGreaterThan(160)
    expect(side.clientWidth).toBeLessThan(400)
    expect(header.scrollWidth).toBe(header.clientWidth)
  })
})
