import { afterEach, describe, expect, it } from 'vitest'
import { effectScope } from 'vue'
import type { EffectScope } from 'vue'
import { PaperScope, Project } from 'paper/hosted'
import { useZoomPan } from '../../src/ui/useZoomPan.ts'

describe('useZoomPan, in a page', () => {
  const container = document.body.appendChild(document.createElement('div'))
  container.style.cssText =
    'position: fixed; left: 50px; top: 30px; width: 400px; height: 300px'
  let activeScope: EffectScope | null = null

  function mount(canvas: HTMLCanvasElement) {
    new PaperScope().activate()
    const view = new Project(canvas).view!
    activeScope = effectScope()
    activeScope.run(() => useZoomPan(view, canvas))
    return view
  }

  afterEach(() => {
    activeScope?.stop()
    activeScope = null
    container.replaceChildren()
  })

  it('zooms fast around the pointer, and in full once the wheel rests', async () => {
    const canvas = container.appendChild(document.createElement('canvas'))
    canvas.style.cssText = 'position: absolute; inset: 0'
    canvas.width = 400
    canvas.height = 300
    const view = mount(canvas)
    const point: [number, number] = [100, 60]
    const before = view.viewToProject(point)
    for (let i = 0; i < 3; i++) {
      const event = new WheelEvent('wheel', {
        bubbles: true,
        cancelable: true,
        ctrlKey: true,
        deltaY: 40,
        clientX: 50 + point[0],
        clientY: 30 + point[1]
      })
      canvas.dispatchEvent(event)
      expect(event.defaultPrevented).toBe(true)
    }
    expect(view.zoom).toBeLessThan(1)
    expect(view.fastZoom).toBe(true)
    expect(view.viewToProject(point).isClose(before, 1e-6)).toBe(true)
    await new Promise(resolve => setTimeout(resolve, 400))
    expect(view.fastZoom).toBe(false)
  })

  it('ends a fast zoom as soon as the wheel pans', () => {
    const canvas = container.appendChild(document.createElement('canvas'))
    canvas.width = 400
    canvas.height = 300
    const view = mount(canvas)
    canvas.dispatchEvent(
      new WheelEvent('wheel', {
        bubbles: true,
        cancelable: true,
        ctrlKey: true,
        deltaY: 40
      })
    )
    expect(view.fastZoom).toBe(true)
    canvas.dispatchEvent(
      new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY: 10 })
    )
    expect(view.fastZoom).toBe(false)
  })

  it('zooms around its middle from anywhere else in the page', () => {
    const canvas = container.appendChild(document.createElement('canvas'))
    canvas.width = 400
    canvas.height = 300
    const panel = document.body.appendChild(document.createElement('div'))
    const view = mount(canvas)
    const center = view.center.clone()
    // A pinch, or the wheel with Cmd, which would zoom the page:
    const zoom = new WheelEvent('wheel', {
      bubbles: true,
      cancelable: true,
      ctrlKey: true,
      deltaY: -40,
      clientX: 5,
      clientY: 5
    })
    panel.dispatchEvent(zoom)
    expect(zoom.defaultPrevented).toBe(true)
    expect(view.zoom).toBeGreaterThan(1)
    expect(view.center.isClose(center, 1e-9)).toBe(true)
    // The wheel alone is the panel's, to scroll:
    const scroll = new WheelEvent('wheel', {
      bubbles: true,
      cancelable: true,
      deltaY: 40
    })
    panel.dispatchEvent(scroll)
    expect(scroll.defaultPrevented).toBe(false)
    expect(view.center.isClose(center, 1e-9)).toBe(true)
    panel.remove()
  })

  it('yields Space during primary drags, but pans from focused buttons and after right-click', () => {
    const canvas = container.appendChild(document.createElement('canvas'))
    canvas.width = 400
    canvas.height = 300
    mount(canvas)
    const pressSpace = (target: EventTarget = document.body) => {
      const event = new KeyboardEvent('keydown', {
        key: ' ',
        bubbles: true,
        cancelable: true
      })
      target.dispatchEvent(event)
      return event
    }
    // After clicking a button (which keeps focus), Space still arms panning:
    const button = document.body.appendChild(document.createElement('button'))
    button.click()
    button.focus()
    expect(pressSpace(button).defaultPrevented).toBe(true)
    expect(canvas.style.cursor).toBe('grab')
    document.dispatchEvent(new KeyboardEvent('keyup', { key: ' ' }))
    expect(canvas.style.cursor).toBe('')
    button.remove()
    // Right-click (whose context menu can take pointerup) does not block Space:
    canvas.dispatchEvent(
      new PointerEvent('pointerdown', { button: 2, bubbles: true })
    )
    expect(pressSpace().defaultPrevented).toBe(true)
    expect(canvas.style.cursor).toBe('grab')
    document.dispatchEvent(new KeyboardEvent('keyup', { key: ' ' }))
    expect(canvas.style.cursor).toBe('')
    // During an active primary-button canvas drag, Space belongs to the tool:
    canvas.dispatchEvent(
      new PointerEvent('pointerdown', { button: 0, bubbles: true })
    )
    expect(pressSpace().defaultPrevented).toBe(false)
    expect(canvas.style.cursor).toBe('')
    window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }))
  })
})
