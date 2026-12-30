// The wheel's feel, the pinch and the pan's keys and cursors are those of a
// document view in a design app, here on a Paper.js view.
import { shallowRef } from 'vue'
import { useEventListener } from '@vueuse/core'
import type { Point, Rectangle, View } from 'paper/hosted'
import { isEditing } from './dom.ts'

type PointLike = Point | [number, number]

const minZoom = 0.01
const maxZoom = 640
// The room that fit() leaves around the bounds, in pixels:
const fitMargin = 40
// How much faster the view moves than the gesture that drives it:
const cameraSpeed = 1.5

// WebKit's own event for a trackpad pinch, which TypeScript doesn't know:
type GestureEvent = MouseEvent & { scale: number }

// How long a zoom gesture rests before the view draws in full again:
const zoomRest = 300

export function useZoomPan(view: View, element: HTMLElement) {
  const document = element.ownerDocument
  const window = document.defaultView!
  // Also holds what lies over the view, such as the handles of the selection:
  const container = element.parentElement!
  // The parts of device pixels that pans have left over, see panBy():
  let rest = { x: 0, y: 0 }
  let timer: ReturnType<typeof setTimeout> | null = null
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

  // Zooms to the next of the levels, in or out, around the middle:
  function step(direction: 1 | -1) {
    const current = zoom.value
    let index = Math.round(2 * Math.log2(current)) - direction
    while (direction * (getLevel(index) - current) <= current * 1e-6) {
      index += direction
    }
    zoomTo(getLevel(index))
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

  // Zooms as a step of a gesture: until it rests, the view scales its last
  // picture instead of drawing each step anew.
  function zoomFast(value: number, center?: PointLike) {
    view.fastZoom = true
    clearTimeout(timer ?? undefined)
    timer = setTimeout(() => (view.fastZoom = false), zoomRest)
    zoomTo(value, center)
  }

  // Pans by whole device pixels, for which the view moves its picture and
  // only draws what this uncovers. The rest goes into the next pan. A pan
  // ends a zoom gesture, which would otherwise draw it from the zoom's
  // scaled picture until it rests.
  function panBy(x: number, y: number) {
    if (timer) {
      clearTimeout(timer)
      timer = null
      view.fastZoom = false
    }
    const ratio = view.pixelRatio
    const by = {
      x: Math.round((x + rest.x) * ratio) / ratio,
      y: Math.round((y + rest.y) * ratio) / ratio
    }
    rest = { x: x + rest.x - by.x, y: y + rest.y - by.y }
    view.translate(-by.x / view.zoom, -by.y / view.zoom)
    update()
  }

  function isOnView({ target }: Event) {
    return container.contains(target as Node)
  }

  // The point of the view that a gesture zooms around: where it happens on
  // the view, and none for one elsewhere in the window, which zooms around
  // the middle.
  function getPoint(event: MouseEvent): PointLike | undefined {
    if (isOnView(event)) {
      const { left, top } = element.getBoundingClientRect()
      return [event.clientX - left, event.clientY - top]
    }
  }

  view.on('resize', update)

  // The wheel pans, and zooms with Cmd or Ctrl, which is also how browsers
  // report a pinch on a trackpad. It zooms from anywhere in the window, in
  // place of the page, and pans on the view.
  useEventListener(
    window,
    'wheel',
    (event: WheelEvent) => {
      if (event.ctrlKey || event.metaKey) {
        event.preventDefault()
        zoomFast(getWheelZoom(view.zoom, event.deltaY), getPoint(event))
      } else if (isOnView(event)) {
        event.preventDefault()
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
  useEventListener(window, 'gesturestart', (event: Event) => {
    event.preventDefault()
    gestureZoom = view.zoom
  })
  useEventListener(window, 'gesturechange', (event: Event) => {
    event.preventDefault()
    const gesture = event as GestureEvent
    zoomFast(gestureZoom * gesture.scale ** cameraSpeed, getPoint(gesture))
  })

  // Dragging pans with the space bar held, or with the middle button.
  let isSpaceDown = false
  let isPointerDown = false
  let last: { x: number; y: number } | null = null

  function showCursor() {
    element.style.cursor = last ? 'grabbing' : isSpaceDown ? 'grab' : ''
  }

  function release() {
    isSpaceDown = false
    isPointerDown = false
    last = null
    showCursor()
  }

  useEventListener(document, 'keydown', (event: KeyboardEvent) => {
    // In a field, or while a tool drags, space isn't ours:
    if (
      event.key === ' ' &&
      !event.defaultPrevented &&
      !isPointerDown &&
      !isEditing(event.target)
    ) {
      event.preventDefault()
      isSpaceDown = true
      showCursor()
    }
  })

  useEventListener(document, 'keyup', (event: KeyboardEvent) => {
    if (event.key === ' ') {
      isSpaceDown = false
      last = null
      showCursor()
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
      } else if (event.button === 0) {
        isPointerDown = true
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

  useEventListener(window, ['pointerup', 'pointercancel'], () => {
    isPointerDown = false
    last = null
    showCursor()
  })

  return { zoom, matrix, zoomTo, step, fit }
}

// The levels that the zoom steps through: the powers of two, and between
// them half as much again, as 50%, 75%, 100%, 150%, 200%:
function getLevel(index: number) {
  return 2 ** Math.floor(index / 2) * (index % 2 ? 1.5 : 1)
}

// Where one wheel event takes the zoom. The small deltas of a trackpad's
// pinch zoom as the fingers move, by the factor that browsers mean them to
// be. log1p dampens the large deltas of mice.
function getWheelZoom(zoom: number, deltaY: number) {
  const delta = Math.abs(deltaY)
  const steps = Math.min(delta / 100 / Math.LN2, Math.log1p(delta) * 0.05)
  return zoom * 2 ** (-Math.sign(deltaY) * steps * cameraSpeed)
}
