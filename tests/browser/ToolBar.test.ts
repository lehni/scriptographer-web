import { afterEach, describe, expect, it, vi } from 'vitest'
import { createApp, h } from 'vue'
import type { App } from 'vue'
import ToolBar from '../../src/ui/ToolBar.vue'

describe('ToolBar', () => {
  let app: App
  const root = document.body.appendChild(document.createElement('div'))
  const tools = [
    'scriptographer://built-in/scripts/Select.js',
    'scriptographer://built-in/scripts/Direct Select.js',
    'scriptographer://built-in/scripts/Pen.js'
  ]

  afterEach(() => app.unmount())

  it('ignores keys already claimed with preventDefault', () => {
    const onPick = vi.fn()
    const onLend = vi.fn()
    app = createApp(() =>
      h(ToolBar, {
        tools,
        tool: tools[2],
        onPick,
        onLend
      })
    )
    app.mount(root)
    const dispatch = (key: string, prevented: boolean) => {
      const event = new KeyboardEvent('keydown', {
        key,
        bubbles: true,
        cancelable: true
      })
      if (prevented) {
        event.preventDefault()
      }
      window.dispatchEvent(event)
    }
    dispatch('v', true)
    expect(onPick).not.toHaveBeenCalled()
    dispatch('v', false)
    expect(onPick).toHaveBeenCalledWith(tools[0])
    dispatch('Meta', true)
    expect(onLend).not.toHaveBeenCalled()
    dispatch('Meta', false)
    expect(onLend).toHaveBeenCalledWith(tools[1])
  })
})
