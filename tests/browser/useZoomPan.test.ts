import { afterEach, describe, expect, it } from 'vitest'
import { PaperScope, Project } from 'paper/hosted'
import { useZoomPan } from '../../src/ui/useZoomPan.ts'

describe('useZoomPan, in a page', () => {
  const container = document.body.appendChild(document.createElement('div'))
  container.style.cssText =
    'position: fixed; left: 50px; top: 30px; width: 400px; height: 300px'

  afterEach(() => container.replaceChildren())

  it('zooms fast around the pointer, and in full once the wheel rests', async () => {
    const canvas = container.appendChild(document.createElement('canvas'))
    canvas.style.cssText = 'position: absolute; inset: 0'
    canvas.width = 400
    canvas.height = 300
    new PaperScope().activate()
    const view = new Project(canvas).view!
    useZoomPan(view, canvas)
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
    new PaperScope().activate()
    const view = new Project(canvas).view!
    useZoomPan(view, canvas)
    canvas.dispatchEvent(
      new WheelEvent('wheel', { cancelable: true, ctrlKey: true, deltaY: 40 })
    )
    expect(view.fastZoom).toBe(true)
    canvas.dispatchEvent(
      new WheelEvent('wheel', { cancelable: true, deltaY: 10 })
    )
    expect(view.fastZoom).toBe(false)
  })
})
