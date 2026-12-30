<template>
  <div
    ref="element"
    class="transform-box"
    :style="[style, { '--selection': box.color }]"
  >
    <!-- Outside the corners, under the handles: -->
    <template v-for="handle in handles" :key="handle.name">
      <span
        v-if="handle.x !== 0.5 && handle.y !== 0.5"
        class="rotate"
        :style="{
          left: `${handle.x * 100}%`,
          top: `${handle.y * 100}%`,
          translate: `${handle.x * 100 - 100}% ${handle.y * 100 - 100}%`,
          cursor: getCursor(`rotate-${pick(corners, handle, 90, Math.floor)}`)
        }"
        @pointerdown.prevent="start($event, handle, 'rotate')"
      />
    </template>
    <span
      v-for="handle in handles"
      :key="handle.name"
      class="handle"
      :style="{
        left: `${handle.x * 100}%`,
        top: `${handle.y * 100}%`,
        cursor: `${pick(directions, handle, 45, Math.round)}-resize`
      }"
      @pointerdown.prevent="start($event, handle, 'scale')"
    />
    <span
      v-if="hasReference"
      class="reference"
      title="Reference point: drag to move, double-click to reset"
      :style="{
        left: `${reference.x * 100}%`,
        top: `${reference.y * 100}%`
      }"
      @pointerdown.prevent="start($event, null, 'reference')"
      @dblclick="reference = center"
    />
  </div>
</template>

<script lang="ts">
import { getCursor } from './cursors.ts'

// The handles of the box by where they sit on it, named as the points of a
// rectangle are:
const names = [
  ['topLeft', 'topCenter', 'topRight'],
  ['leftCenter', null, 'rightCenter'],
  ['bottomLeft', 'bottomCenter', 'bottomRight']
] as const

type Name = NonNullable<(typeof names)[number][number]>

type Handle = {
  name: Name
  // The handle across the box, which stays in place:
  opposite: Name
  x: number
  y: number
}

const handles: Handle[] = names.flatMap((row, j) =>
  row.flatMap((name, i) =>
    name
      ? [
          {
            name,
            opposite: names[2 - j][2 - i]!,
            x: i / 2,
            y: j / 2
          }
        ]
      : []
  )
)

// The cursors by where a handle points, clockwise from the right, for those
// that scale and for those at the corners that turn:
const directions = ['ew', 'nwse', 'ns', 'nesw']
const corners = ['se', 'sw', 'nw', 'ne']

// The middle of the box, where its reference point starts:
const center = { x: 0.5, y: 0.5 }

// How far a press moves before it is a drag, in pixels of the screen:
const slop = 3
// How close to a handle or the middle the reference point takes its place:
const snap = 6
// The sides from which a box shows its reference point, in pixels of the
// screen: in a smaller one, it would be in the way of dragging the items.
const minSide = 48
// The smallest factor, for what is scaled to keep its shape:
const minFactor = 1e-3
</script>

<script setup lang="ts">
import { computed, shallowRef, useTemplateRef } from 'vue'
import { useEventListener } from '@vueuse/core'
import { Matrix, Rectangle } from 'paper/hosted'
import type { Item, Point } from 'paper/hosted'
import { getSelection, turnBox } from '../project/edit.ts'
import type { Project } from '../project/Project.ts'
// The box around the selection, with handles that scale it and, from outside
// its corners, rotate it: Shift keeps the proportions and turns in steps of
// 45°, Escape ends a drag with all as it was. It turns about its reference
// point, and with Alt scales about it: the middle, until it is dragged away.
const { project, box, matrix } = defineProps<{
  project: Project
  // The bounds of the selection along its own axes, their angle, and the
  // color of the selection, see getBox():
  box: { bounds: Rectangle; angle: number; color?: string }
  // The values of the matrix of the view:
  matrix: number[]
}>()

// A drag of a handle, which the box and the items follow, and what it
// comes to so far: for the box along its axes, and for the items.
type Drag = {
  mode: 'scale' | 'rotate' | 'reference'
  // None for the reference point:
  handle: Handle | null
  items: Item[]
  down: Point
  local: Matrix
  transform: Matrix
  angle: number
  isMoved: boolean
}

const element = useTemplateRef('element')
const drag = shallowRef<Drag | null>(null)
// Where the reference point lies on the box, as parts of its sides, so that
// it stays there when the box changes:
const reference = shallowRef(center)

// From the axes of the box to the project:
const axes = computed(() => new Matrix().rotate(box.angle))

// In the middle of a small box it doesn't show, but where it was dragged to
// it stays:
const hasReference = computed(() => {
  const { width, height } = box.bounds
  return (
    reference.value !== center ||
    Math.min(width, height) * matrix[0] >= minSide
  )
})

const style = computed(() => {
  const current = drag.value
  const { bounds } = box
  // While it is scaled, the box is where the drag has taken its corners.
  // While it is rotated, it turns as it is, around where the drag has taken
  // its middle:
  const local = current?.local ?? new Matrix()
  const shown =
    current?.mode === 'scale'
      ? new Rectangle(
          local.transform(bounds.topLeft),
          local.transform(bounds.bottomRight)
        )
      : bounds
  const { x, y } = new Matrix(matrix).transform(
    axes.value.transform(
      current?.mode === 'rotate' ? local.transform(bounds.center) : shown.center
    )
  )
  const [zoom] = matrix
  const width = shown.width * zoom
  const height = shown.height * zoom
  return {
    left: `${x - width / 2}px`,
    top: `${y - height / 2}px`,
    width: `${width}px`,
    height: `${height}px`,
    rotate: `${box.angle + (current?.angle ?? 0)}deg`
  }
})

// The cursor from the list for where the handle points, as the box is
// turned: each stands for a step of the angle, around it or from it on.
function pick(
  cursors: string[],
  { x, y }: Handle,
  step: number,
  round: (value: number) => number
) {
  const angle = Math.atan2(y - 0.5, x - 0.5) * 180 / Math.PI + box.angle
  const { length } = cursors
  return cursors[(round(angle / step) % length + length) % length]
}

// The point of the event along the axes of the box:
function getPoint(event: PointerEvent) {
  const { left, top } = element.value!.parentElement!.getBoundingClientRect()
  return axes.value.inverseTransform(
    new Matrix(matrix).inverseTransform([
      event.clientX - left,
      event.clientY - top
    ])!
  )!
}

function start(
  event: PointerEvent,
  handle: Handle | null,
  mode: Drag['mode']
) {
  drag.value = {
    mode,
    handle,
    items: getSelection(project),
    down: getPoint(event),
    local: new Matrix(),
    transform: new Matrix(),
    angle: 0,
    isMoved: false
  }
}

useEventListener(window, 'pointermove', (event: PointerEvent) => {
  const current = drag.value
  if (current) {
    const { handle, down } = current
    const { bounds } = box
    const point = getPoint(event)
    const isMoved = (
      current.isMoved ||
      point.subtract(down).length * matrix[0] > slop
    )
    // The reference point along the axes of the box:
    const pivot = bounds.topLeft.add(
      bounds.size.multiply([reference.value.x, reference.value.y])
    )
    if (!handle) {
      if (isMoved) {
        // The parts of the sides where the pointer is, or those of a handle
        // or the middle close to it:
        const getPart = (offset: number, length: number) => {
          const part = length ? offset / length : 0.5
          const near = Math.round(part * 2) / 2
          return Math.abs(part - near) * length * matrix[0] < snap
            ? near
            : part
        }
        const { x, y } = point.subtract(bounds.topLeft)
        reference.value = {
          x: getPart(x, bounds.width),
          y: getPart(y, bounds.height)
        }
        drag.value = { ...current, isMoved }
      }
    } else if (isMoved) {
      const local = new Matrix()
      let angle = 0
      if (current.mode === 'rotate') {
        angle = point.subtract(pivot).angle - down.subtract(pivot).angle
        if (event.shiftKey) {
          angle = Math.round(angle / 45) * 45
        }
        local.rotate(angle, pivot)
      } else {
        const fixed = event.altKey ? pivot : bounds[handle.opposite]
        const from = bounds[handle.name].subtract(fixed)
        const to = from.add(point.subtract(down))
        // A side scales its own axis, and a box without a width or a height
        // has none to scale there:
        const getFactor = (from: number, to: number, at: number) => {
          const factor = at !== 0.5 && from ? to / from : 1
          return Math.abs(factor) < minFactor
            ? factor < 0
              ? -minFactor
              : minFactor
            : factor
        }
        let x = getFactor(from.x, to.x, handle.x)
        let y = getFactor(from.y, to.y, handle.y)
        if (event.shiftKey) {
          // The larger of the two, or the one that there is:
          const factor =
            handle.x === 0.5 || !from.x
              ? Math.abs(y)
              : handle.y === 0.5 || !from.y
                ? Math.abs(x)
                : Math.max(Math.abs(x), Math.abs(y))
          x = x < 0 ? -factor : factor
          y = y < 0 ? -factor : factor
        }
        local.scale(x, y, fixed)
      }
      // The whole drag is one step, whatever else ends its work meanwhile:
      project.isHeld = true
      const transform = axes.value
        .appended(local)
        .appended(axes.value.inverted())
      // From where the last move left the items to where this one takes them:
      const step = transform.appended(current.transform.inverted())
      for (const item of current.items) {
        item.transform(step)
      }
      drag.value = { ...current, local, transform, angle, isMoved }
    }
  }
})

useEventListener(window, 'pointerup', () => {
  const current = drag.value
  if (current) {
    drag.value = null
    if (current.isMoved && current.handle) {
      project.isHeld = false
      if (current.mode === 'rotate') {
        turnBox(current.items, current.angle)
      }
      project.commit(current.mode === 'scale' ? 'Scale' : 'Rotate')
    }
  }
})

function cancel() {
  const current = drag.value
  if (current) {
    drag.value = null
    if (current.isMoved && current.handle) {
      // What was applied can be undone, as no factor of it is zero:
      const inverse = current.transform.inverted()!
      for (const item of current.items) {
        item.transform(inverse)
      }
      project.isHeld = false
    }
  }
}

useEventListener(window, 'pointercancel', cancel)
// Before the app's own keys, of which Escape deselects:
useEventListener(
  window,
  'keydown',
  (event: KeyboardEvent) => {
    if (drag.value && event.key === 'Escape') {
      event.preventDefault()
      cancel()
    }
  },
  { capture: true }
)
</script>

<style scoped>
.transform-box {
  position: absolute;
  outline: 1px solid var(--selection);
  /* Presses inside the box are the tool's: */
  pointer-events: none;
}

.handle,
.rotate,
.reference {
  position: absolute;
  pointer-events: auto;
  touch-action: none;
}

/* Larger than it shows, to be easy to hit: */
.handle {
  width: 14px;
  height: 14px;
  translate: -50% -50%;
}

.handle::after {
  position: absolute;
  inset: 4px;
  border: 1px solid var(--selection);
  background: white;
  content: '';
}

.rotate {
  width: 22px;
  height: 22px;
}

/* A small ring with a dot, which leaves the rest of the box to the tool: */
.reference {
  width: 11px;
  height: 11px;
  translate: -50% -50%;
  border: 1px solid var(--selection);
  border-radius: 50%;
  background: radial-gradient(var(--selection) 1.5px, white 2px);
  cursor: move;
}
</style>
