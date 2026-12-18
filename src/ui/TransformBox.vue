<template>
  <div ref="element" class="transform-box" :style="style">
    <!-- Outside the corners, under the handles: -->
    <template v-for="handle in handles" :key="handle.name">
      <span
        v-if="handle.x !== 0.5 && handle.y !== 0.5"
        class="rotate"
        :style="{
          left: `${handle.x * 100}%`,
          top: `${handle.y * 100}%`,
          translate: `${handle.x * 100 - 100}% ${handle.y * 100 - 100}%`,
          cursor: handle.rotateCursor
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
        cursor: handle.cursor
      }"
      @pointerdown.prevent="start($event, handle, 'scale')"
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
  cursor: string
  // At a corner, the cursor for turning the box by it:
  rotateCursor: string
}

const handles: Handle[] = names.flatMap((row, j) =>
  row.flatMap((name, i) =>
    name
      ? [
          {
            name,
            opposite: names[2 - j][2 - i]!,
            x: i / 2,
            y: j / 2,
            cursor:
              i === 1
                ? 'ns-resize'
                : j === 1
                  ? 'ew-resize'
                  : i === j
                    ? 'nwse-resize'
                    : 'nesw-resize',
            rotateCursor: getCursor(`rotate-${'n s'[j]}${'w e'[i]}`)
          }
        ]
      : []
  )
)

// How far a press moves before it is a drag, in pixels of the screen:
const slop = 3
// The smallest factor, for what is scaled to keep its shape:
const minFactor = 1e-3
</script>

<script setup lang="ts">
import { computed, shallowRef, useTemplateRef } from 'vue'
import { useEventListener } from '@vueuse/core'
import { Matrix, Rectangle } from 'paper/hosted'
import type { Item, Point } from 'paper/hosted'
import { getSelection } from '../project/edit.ts'
import type { Project } from '../project/Project.ts'
// The box around the selection, with handles that scale it and, from outside
// its corners, rotate it: Shift keeps the proportions and turns in steps of
// 45°, Alt scales about the centre, Escape ends a drag with all as it was.
const { project, bounds, matrix } = defineProps<{
  project: Project
  // Of the selection, in the project:
  bounds: Rectangle
  // The values of the matrix of the view:
  matrix: number[]
}>()

// A drag of a handle, which the box and the items follow, and what it
// comes to so far:
type Drag = {
  mode: 'scale' | 'rotate'
  handle: Handle
  items: Item[]
  down: Point
  transform: Matrix
  angle: number
  isMoved: boolean
}

const element = useTemplateRef('element')
const drag = shallowRef<Drag | null>(null)

const style = computed(() => {
  const current = drag.value
  // While it is scaled, the box is where the drag has taken its corners.
  // While it is rotated, it turns as it is:
  const box =
    current?.mode === 'scale'
      ? new Rectangle(
          current.transform.transform(bounds.topLeft),
          current.transform.transform(bounds.bottomRight)
        )
      : bounds
  const { x, y } = new Matrix(matrix).transform(box.topLeft)
  const [zoom] = matrix
  return {
    left: `${x}px`,
    top: `${y}px`,
    width: `${box.width * zoom}px`,
    height: `${box.height * zoom}px`,
    rotate: `${current?.angle ?? 0}deg`
  }
})

function getPoint(event: PointerEvent) {
  const { left, top } = element.value!.parentElement!.getBoundingClientRect()
  return new Matrix(matrix).inverseTransform([
    event.clientX - left,
    event.clientY - top
  ])!
}

function start(event: PointerEvent, handle: Handle, mode: Drag['mode']) {
  drag.value = {
    mode,
    handle,
    items: getSelection(project),
    down: getPoint(event),
    transform: new Matrix(),
    angle: 0,
    isMoved: false
  }
}

useEventListener(window, 'pointermove', (event: PointerEvent) => {
  const current = drag.value
  if (current) {
    const { handle, down } = current
    const point = getPoint(event)
    const isMoved = (
      current.isMoved ||
      point.subtract(down).length * matrix[0] > slop
    )
    if (isMoved) {
      const transform = new Matrix()
      let angle = 0
      if (current.mode === 'rotate') {
        const { center } = bounds
        angle = point.subtract(center).angle - down.subtract(center).angle
        if (event.shiftKey) {
          angle = Math.round(angle / 45) * 45
        }
        transform.rotate(angle, center)
      } else {
        const pivot = event.altKey
          ? bounds.center
          : bounds[handle.opposite]
        const from = bounds[handle.name].subtract(pivot)
        const to = from.add(point.subtract(down))
        // A side scales its own axis, and a box without a width or a height
        // has none to scale there:
        const getFactor = (from: number, to: number, at: number) => {
          const factor = at !== 0.5 && from ? to / from : 1
          return Math.abs(factor) < minFactor ? minFactor : factor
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
        transform.scale(x, y, pivot)
      }
      // The whole drag is one step, whatever else ends its work meanwhile:
      project.isHeld = true
      // From where the last move left the items to where this one takes them:
      const step = transform.appended(current.transform.inverted())
      for (const item of current.items) {
        item.transform(step)
      }
      drag.value = { ...current, transform, angle, isMoved }
    }
  }
})

useEventListener(window, 'pointerup', () => {
  const current = drag.value
  if (current) {
    drag.value = null
    if (current.isMoved) {
      project.isHeld = false
      project.commit(current.mode === 'scale' ? 'Scale' : 'Rotate')
    }
  }
})

function cancel() {
  const current = drag.value
  if (current) {
    drag.value = null
    if (current.isMoved) {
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
  /* The colour in which Paper.js draws what is selected: */
  --selection: #009dec;

  position: absolute;
  outline: 1px solid var(--selection);
  /* Presses inside the box are the tool's: */
  pointer-events: none;
}

.handle,
.rotate {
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
</style>
