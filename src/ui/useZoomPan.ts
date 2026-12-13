// The wheel's feel, the pinch and the pan's keys and cursors are those of a
// document view in a design app, here on a Paper.js view.
import { shallowRef } from 'vue'
import { useEventListener } from '@vueuse/core'
import { Matrix } from 'paper/hosted'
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

// A redraw of the whole project that takes this long is too slow to follow
// a gesture, in milliseconds. About as long again goes by until its picture
// shows.
const slowRedrawTime = 5
// How long a gesture rests before a slow project is drawn again:
const settleDelay = 80
// While a gesture goes on, a slow project is drawn again after this many
// times its redraw's time, and this many milliseconds at least, so that the
// picture gets sharp and its edges fill in without holding up the gesture:
const redrawPause = 6
const minRedrawPause = 50

export function useZoomPan(
  view: View,
  element: HTMLElement,
  { slowRedraw = slowRedrawTime } = {}
) {
  const document = element.ownerDocument
  const window = document.defaultView!
  // Where the gestures are taken from and measured in: what holds the
  // view's element, which itself moves and scales with slow projects.
  const surface = element.parentElement ?? element
  // Where the gestures have taken the view. The view itself follows at
  // once if it draws fast. If not, the picture that it drew last is moved
  // and scaled to there, and the view draws again every now and then, and
  // when the gesture rests.
  let target = view.matrix.clone()
  let isSlow = false
  // When the view drew last, and how long that took:
  let drawnAt = 0
  let drawTime = 0
  let timer: ReturnType<typeof setTimeout> | null = null
  const zoom = shallowRef(view.zoom)
  const matrix = shallowRef(view.matrix.values)

  function getCenter(): PointLike {
    const { width, height } = view.viewSize
    return [width / 2, height / 2]
  }

  // Moves the view to the given matrix, or by the given one, in the view's
  // pixels:
  function show(to: Matrix, isRelative = false) {
    target = isRelative ? to.append(target) : to
    zoom.value = target.scaling.x
    matrix.value = target.values
    clearTimeout(timer ?? undefined)
    if (
      isSlow &&
      performance.now() - drawnAt <
      Math.max(drawTime * redrawPause, minRedrawPause)
    ) {
      element.style.transformOrigin = '0 0'
      element.style.transform = `matrix(${
        target
          .appended(view.matrix.inverted())
          .values.join(',')
      })`
      timer = setTimeout(settle, settleDelay)
    } else {
      settle()
    }
  }

  // Draws the view where the gestures have taken it:
  function settle() {
    clearTimeout(timer ?? undefined)
    timer = null
    if (!view.matrix.equals(target)) {
      view.matrix = target.clone()
      const start = performance.now()
      view.update()
      drawnAt = performance.now()
      drawTime = drawnAt - start
      // Once slow, a project counts as fast again only when it draws in
      // half the time, so that it doesn't go back and forth:
      isSlow = drawTime >= (isSlow ? slowRedraw / 2 : slowRedraw)
    }
    element.style.transform = ''
  }

  // Zooms around the given point of the view, or its middle.
  function zoomTo(value: number, center = getCenter()) {
    show(
      new Matrix().scale(
        Math.min(Math.max(value, minZoom), maxZoom) / target.scaling.x,
        center
      ),
      true
    )
  }

  function fit(bounds: Rectangle) {
    const { width, height } = view.viewSize
    show(
      new Matrix()
        .translate(getCenter())
        .scale(
          Math.min(
            Math.max(
              Math.min(
                (width - fitMargin * 2) / bounds.width,
                (height - fitMargin * 2) / bounds.height
              ),
              minZoom
            ),
            maxZoom
          )
        )
        .translate(bounds.center.negate())
    )
  }

  function panBy(x: number, y: number) {
    show(new Matrix().translate(-x, -y), true)
  }

  function getPoint(event: MouseEvent): PointLike {
    const { left, top } = surface.getBoundingClientRect()
    return [event.clientX - left, event.clientY - top]
  }

  view.on('resize', () => show(view.matrix.clone()))

  // The wheel pans, and zooms with Cmd or Ctrl, which is also how browsers
  // report a pinch on a trackpad.
  useEventListener(
    surface,
    'wheel',
    (event: WheelEvent) => {
      event.preventDefault()
      if (event.ctrlKey || event.metaKey) {
        zoomTo(getWheelZoom(zoom.value, event.deltaY), getPoint(event))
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
  useEventListener(surface, 'gesturestart', (event: Event) => {
    event.preventDefault()
    gestureZoom = zoom.value
  })
  useEventListener(surface, 'gesturechange', (event: Event) => {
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
    surface,
    'pointerdown',
    (event: PointerEvent) => {
      // Tools find their points in the view as it is drawn:
      settle()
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

// Where one wheel event takes the zoom. The small deltas of a trackpad's
// pinch zoom as the fingers move, by the factor that browsers mean them to
// be. log1p dampens the large deltas of mice.
function getWheelZoom(zoom: number, deltaY: number) {
  const delta = Math.abs(deltaY)
  const steps = Math.min(delta / 100 / Math.LN2, Math.log1p(delta) * 0.05)
  return zoom * 2 ** (-Math.sign(deltaY) * steps * cameraSpeed)
}
