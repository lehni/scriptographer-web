import { afterEach, describe, expect, it } from 'vitest'
import { createApp, h, nextTick } from 'vue'
import type { App } from 'vue'
import type { Component } from '../../src/ui/ComponentsForm.vue'
import PromptDialog from '../../src/ui/PromptDialog.vue'

describe('PromptDialog', () => {
  let app: App
  const root = document.body.appendChild(document.createElement('div'))

  function mount(components: Component[]) {
    app = createApp(() => h(PromptDialog, { title: 'Test', components }))
    app.mount(root)
  }

  afterEach(() => app.unmount())

  it('starts in its first field, for the person to type at once', () => {
    mount([{ name: 'code', type: 'string', label: 'Code', value: '' }])
    expect(document.activeElement).toBe(root.querySelector('input'))
  })

  it('moves by its header', async () => {
    mount([{ name: 'note', type: 'text', value: 'Hello' }])
    const form = root.querySelector('form')!
    const header = form.querySelector('header')!
    const before = form.getBoundingClientRect()
    const send = (type: string, x: number, y: number) =>
      header.dispatchEvent(
        new PointerEvent(type, { bubbles: true, clientX: x, clientY: y })
      )
    send('pointerdown', 100, 100)
    send('pointermove', 130, 80)
    send('pointerup', 130, 80)
    // Up, it stays where it is:
    send('pointermove', 200, 200)
    await nextTick()
    const after = form.getBoundingClientRect()
    expect([after.x - before.x, after.y - before.y]).toEqual([30, -20])
  })

  it('starts on OK where it has no field', () => {
    mount([{ name: 'note', type: 'text', value: 'Hello' }])
    expect(document.activeElement!.textContent).toBe('OK')
  })
})
