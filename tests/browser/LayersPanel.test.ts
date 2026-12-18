import { afterEach, describe, expect, it } from 'vitest'
import { createApp, h, nextTick } from 'vue'
import type { App } from 'vue'
import { Path } from 'paper/hosted'
import { Project } from '../../src/project/Project.ts'
import { scope } from '../../src/scope.ts'
import LayersPanel from '../../src/ui/LayersPanel.vue'

describe('LayersPanel', () => {
  let app: App
  const root = document.body.appendChild(document.createElement('div'))

  // The lock and the eye of the item's row, which follows its layer's:
  function getToggles() {
    const [lock, eye] =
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
})
