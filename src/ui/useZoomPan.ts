// The wheel's feel, the pinch and the pan's keys and cursors are those of a
// document view in a design app, here on a Paper.js view.
import { shallowRef } from 'vue'
import { useEventListener } from '@vueuse/core'
import type { Point, Rectangle, View } from 'paper/hosted'

type PointLike = Point | [number, number]

const minZoom = 0.01
const maxZoom = 64
// The room that fit() leaves around the bounds, in pixels:
const fitMargin = 40
// How much faster the view moves than the gesture that drives it:
const cameraSpeed = 1.5

// WebKit's own event for a trackpad pinch, which TypeScript doesn't know:
type GestureEvent = MouseEvent & { scale: number }

export function useZoomPan(view: View, element: HTMLElement) {
  const document = element.ownerDocument
  const window = document.defaultView!
  const zoom = shallowRef(view.zoom)
  const matrix = shallowRef(view.matrix.values)

  function update() {
    zoom.value = view.zoom
    matrix.value = view.matrix.values
  }

  // Zooms around the given point of the view, or its middle.
  function zoomTo(value: number, center?: PointLike) {
    view.scale(
      Math.min(Math.max(value, minZoom), maxZoom) / view.zoom,
      center ? view.viewToProject(center) : view.center
    )
    update()
  }

  function fit(bounds: Rectangle) {
    const { width, height } = view.viewSize
    view.zoom = Math.min(
      Math.max(
        Math.min(
          (width - fitMargin * 2) / bounds.width,
          (height - fitMargin * 2) / bounds.height
        ),
        minZoom
      ),
      maxZoom
    )
    view.center = bounds.center
    update()
  }

  function panBy(x: number, y: number) {
    view.center = view.center.add([x / view.zoom, y / view.zoom])
    update()
  }

  function getPoint(event: MouseEvent): PointLike {
    const { left, top } = element.getBoundingClientRect()
    return [event.clientX - left, event.clientY - top]
  }

  view.on('resize', update)

  // The wheel pans, and zooms with Cmd or Ctrl, which is also how browsers
  // report a pinch on a trackpad.
  useEventListener(
    element,
    'wheel',
    (event: WheelEvent) => {
      event.preventDefault()
      if (event.ctrlKey || event.metaKey) {
        zoomTo(getWheelZoom(view.zoom, event.deltaY), getPoint(event))
      } else {
        const unit =
          event.deltaMode === window.WheelEvent.DOM_DELTA_PAGE
            ? element.clientHeight
            : event.deltaMode === window.WheelEvent.DOM_DELTA_LINE
              ? 16
              : 1
        // Shift turns a vertical wheel sideways where the system doesn't:
        const isSideways = event.shiftKey && !event.deltaX
        panBy(
          (isSideways ? event.deltaY : event.deltaX) * unit * cameraSpeed,
          (isSideways ? 0 : event.deltaY) * unit * cameraSpeed
        )
      }
    },
    { passive: false }
  )

  // Safari reports a pinch as gesture events of its own:
  let gestureZoom = 1
  useEventListener(element, 'gesturestart', (event: Event) => {
    event.preventDefault()
    gestureZoom = view.zoom
  })
  useEventListener(element, 'gesturechange', (event: Event) => {
    event.preventDefault()
    const gesture = event as GestureEvent
    zoomTo(gestureZoom * gesture.scale ** cameraSpeed, getPoint(gesture))
  })

  // Dragging pans with the space bar held, or with the middle button.
  let isSpaceDown = false
  let last: { x: number; y: number } | null = null

  function showCursor() {
    element.style.cursor = last ? 'grabbing' : isSpaceDown ? 'grab' : ''
  }

  function release() {
    isSpaceDown = false
    last = null
    showCursor()
  }

  useEventListener(document, 'keydown', (event: KeyboardEvent) => {
    // In a field, the space bar types:
    const target = event.target as Element | null
    if (
      event.key === ' ' &&
      !target?.closest?.('input, textarea, [contenteditable]')
    ) {
      event.preventDefault()
      isSpaceDown = true
      showCursor()
    }
  })

  useEventListener(document, 'keyup', (event: KeyboardEvent) => {
    if (event.key === ' ') {
      release()
    }
  })

  // A window that loses focus never sends the keyup:
  useEventListener(window, 'blur', release)

  // Capture, so that tools don't take the press that pans:
  useEventListener(
    element,
    'pointerdown',
    (event: PointerEvent) => {
      if (event.button === 1 || event.button === 0 && isSpaceDown) {
        event.preventDefault()
        event.stopPropagation()
        element.setPointerCapture(event.pointerId)
        last = { x: event.clientX, y: event.clientY }
        showCursor()
      }
    },
    { capture: true }
  )

  useEventListener(element, 'pointermove', (event: PointerEvent) => {
    if (last) {
      panBy(last.x - event.clientX, last.y - event.clientY)
      last = { x: event.clientX, y: event.clientY }
    }
  })

  useEventListener(element, ['pointerup', 'pointercancel'], () => {
    last = null
    showCursor()
  })

  return { zoom, matrix, zoomTo, fit }
}

// Where one wheel event takes the zoom. log1p dampens the large deltas of
// mice while keeping the small ones of trackpads responsive.
function getWheelZoom(zoom: number, deltaY: number) {
  const delta = Math.sign(deltaY) * Math.log1p(Math.abs(deltaY))
  return zoom * 2 ** (-delta * 0.05 * cameraSpeed)
}
