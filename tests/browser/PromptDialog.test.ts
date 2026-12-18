import { afterEach, describe, expect, it } from 'vitest'
import { createApp, h } from 'vue'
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

  it('starts on OK where it has no field', () => {
    mount([{ name: 'note', type: 'text', value: 'Hello' }])
    expect(document.activeElement!.textContent).toBe('OK')
  })
})
