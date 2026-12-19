import { beforeEach, describe, expect, it } from 'vitest'
import { PaperScope, Point, Project, Rectangle } from 'paper/hosted'
import type { View } from 'paper/hosted'
import { useZoomPan } from '../../src/ui/useZoomPan.ts'

describe('useZoomPan', () => {
  let view: View
  let element: HTMLElement
  let zoomPan: ReturnType<typeof useZoomPan>

  function sendWheel(init: WheelEventInit) {
    const { WheelEvent } = element.ownerDocument.defaultView!
    element.dispatchEvent(
      new WheelEvent('wheel', { bubbles: true, cancelable: true, ...init })
    )
  }

  beforeEach(() => {
    new PaperScope().activate()
    view = new Project([800, 600]).view!
    element = view.element!
    // In the page, where the window hears its wheel:
    element.ownerDocument.body.replaceChildren(element)
    zoomPan = useZoomPan(view, element)
  })

  it('keeps the project point under the point it zooms around', () => {
    const point = new Point(200, 150)
    const before = view.viewToProject(point)
    zoomPan.zoomTo(2, point)
    expect(zoomPan.zoom.value).toBe(2)
    expect(view.zoom).toBe(2)
    expect(view.viewToProject(point).isClose(before, 1e-9)).toBe(true)
    expect(view.center.equals([400, 300])).toBe(false)
  })

  it('zooms around the middle of the view without a point', () => {
    zoomPan.zoomTo(4)
    expect(view.center.isClose(new Point(400, 300), 1e-9)).toBe(true)
  })

  it('steps through the levels between the powers of two', () => {
    const steps = (direction: 1 | -1, count: number) =>
      Array.from({ length: count }, () => {
        zoomPan.step(direction)
        return zoomPan.zoom.value
      })
    expect(steps(1, 3)).toEqual([1.5, 2, 3])
    expect(steps(-1, 5)).toEqual([2, 1.5, 1, 0.75, 0.5])
    // From a zoom between the levels, to the next one either way:
    zoomPan.zoomTo(0.83)
    expect(steps(1, 1)).toEqual([1])
    zoomPan.zoomTo(0.83)
    expect(steps(-1, 1)).toEqual([0.75])
  })

  it('keeps the zoom within 1% and 64000%', () => {
    zoomPan.zoomTo(10000)
    expect(zoomPan.zoom.value).toBe(640)
    zoomPan.zoomTo(0.0001)
    expect(zoomPan.zoom.value).toBe(0.01)
  })

  it('fits bounds with a margin of 40 px', () => {
    zoomPan.fit(new Rectangle(100, 100, 800, 600))
    expect(zoomPan.zoom.value).toBeCloseTo(520 / 600)
    expect(view.projectToView([500, 100]).y).toBeCloseTo(40)
    expect(view.projectToView([500, 700]).y).toBeCloseTo(560)
    expect(view.projectToView([500, 400]).x).toBeCloseTo(400)
  })

  // Zooming with the wheel is left to the browser: the wheel events of the
  // DOM on Node carry no modifier keys and no position.
  it('pans with the wheel', () => {
    sendWheel({ deltaX: 20, deltaY: 10 })
    expect(view.center.isClose(new Point(430, 315), 1e-9)).toBe(true)
    expect(zoomPan.zoom.value).toBe(1)
  })

  it('tells the matrix of the view as it changes', () => {
    zoomPan.zoomTo(2)
    expect(zoomPan.matrix.value).toEqual(view.matrix.values)
    sendWheel({ deltaY: 10 })
    expect(zoomPan.matrix.value).toEqual(view.matrix.values)
  })

  it('pans by whole device pixels, and keeps the rest for later', () => {
    // 0.4 pixels of the wheel are 0.6 of the view:
    sendWheel({ deltaX: 0.4 })
    expect(view.matrix.tx).toBe(-1)
    sendWheel({ deltaX: 0.4 })
    expect(view.matrix.tx).toBe(-1)
    sendWheel({ deltaX: 0.4 })
    expect(view.matrix.tx).toBe(-2)
  })
})
