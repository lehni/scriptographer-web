import { afterEach, describe, expect, it } from 'vitest'
import { PaperScope, Project } from 'paper/hosted'
import { useZoomPan } from '../../src/ui/useZoomPan.ts'

describe('useZoomPan, in a page', () => {
  const container = document.body.appendChild(document.createElement('div'))
  container.style.cssText =
    'position: fixed; left: 50px; top: 30px; width: 400px; height: 300px'

  afterEach(() => container.replaceChildren())

  it('zooms around the pointer while the drawn picture is moved', () => {
    const canvas = container.appendChild(document.createElement('canvas'))
    canvas.style.cssText = 'position: absolute; inset: 0'
    canvas.width = 400
    canvas.height = 300
    new PaperScope().activate()
    const view = new Project(canvas).view!
    // Every redraw counts as slow:
    const zoomPan = useZoomPan(view, canvas, { slowRedraw: 0 })
    zoomPan.zoomTo(1.5, [0, 0])
    const point: [number, number] = [100, 60]
    const before = view.viewToProject(point)

    function zoom(target: Element) {
      const event = new WheelEvent('wheel', {
        bubbles: true,
        cancelable: true,
        ctrlKey: true,
        deltaY: 40,
        clientX: 50 + point[0],
        clientY: 30 + point[1]
      })
      target.dispatchEvent(event)
      return event.defaultPrevented
    }

    // The picture shrinks towards the pointer, and is moved for it:
    expect(zoom(canvas)).toBe(true)
    expect(canvas.style.transform).not.toBe('')
    // The pointer is measured the same then, also beside the picture:
    expect(zoom(canvas)).toBe(true)
    expect(zoom(container)).toBe(true)
    canvas.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
    expect(canvas.style.transform).toBe('')
    expect(view.zoom).toBeLessThan(1.5)
    expect(view.viewToProject(point).isClose(before, 1e-6)).toBe(true)
  })
})
