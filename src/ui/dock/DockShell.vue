<template>
  <div
    ref="shell"
    class="dock-shell"
    :class="{ resizing: isResizing }"
    :style="{ gridTemplate }"
  >
    <div class="center">
      <slot />
    </div>
    <template v-for="side in sides" :key="side">
      <div
        v-if="shown[side].length"
        class="side"
        :class="side"
        :style="{ gridArea: side }"
      >
        <div class="resizer" @pointerdown="resizeSide(side, $event)" />
        <!-- Panels that show or hide grow from and shrink to their header. The
             splitters stay, so that the stacks keep their keys: -->
        <TransitionGroup name="stack">
          <template v-for="(entry, index) in shown[side]" :key="entry.key">
            <div
              v-show="index && !isFixed(shown[side], index)"
              class="splitter"
              @pointerdown="resizeStacks(shown[side], index, $event)"
            />
            <DockStack
              v-bind="getStackProps(entry)"
              :style="{ '--share': getShare(shown[side], entry) }"
              @select="showInFront(entry.stack, $event)"
              @collapse="entry.stack.isCollapsed = $event"
              @close="emit('close', $event)"
              @grab="(id, event) => grab(entry.stack, id, event)"
            >
              <template #actions="{ id }">
                <slot name="actions" :id="id" />
              </template>
              <template #panel="{ id }">
                <slot name="panel" :id="id" />
              </template>
            </DockStack>
          </template>
        </TransitionGroup>
      </div>
      <!-- A side without panels takes them at its edge: -->
      <div
        v-else-if="dragged"
        class="edge"
        :class="[side, { target: drop?.side === side }]"
        :data-side="side"
      />
    </template>
    <DockStack
      v-for="entry in shown.floating"
      :key="entry.key"
      v-bind="getStackProps(entry)"
      class="floating"
      :style="{ left: `${entry.stack.x}px`, top: `${entry.stack.y}px` }"
      @select="showInFront(entry.stack, $event)"
      @collapse="entry.stack.isCollapsed = $event"
      @close="emit('close', $event)"
      @grab="(id, event) => grab(entry.stack, id, event)"
    >
      <template #actions="{ id }">
        <slot name="actions" :id="id" />
      </template>
      <template #panel="{ id }">
        <slot name="panel" :id="id" />
      </template>
    </DockStack>
    <div
      v-if="dragged"
      class="ghost"
      :style="{ left: `${dragged.x}px`, top: `${dragged.y}px` }"
    >
      {{ dragged.title }}
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, shallowRef, toRaw, useTemplateRef } from 'vue'
import DockStack from './DockStack.vue'
import {
  getShown,
  movePanel,
  moveStack,
  showInFront,
  sides
} from './layout.ts'
import type { Layout, Place, Side, Stack } from './layout.ts'

// The stage with the panels docked along its sides and floating over it.
// Panels move by their tabs, and whole stacks by the rest of their header:
// among the tabs of a stack to join it there, onto its body to sit before or
// after it, to the edge of an empty side, or anywhere else to float.

// Panels collapse, and those that can be closed also end that way:
type Panel = { id: string; title: string; canClose?: boolean }
// A stack with the panels it has to show:
type Entry<T extends Stack = Stack> = {
  key: string
  stack: T
  panels: Panel[]
  active: string
}
// Where the dragged panel would go, and what shows it:
type Drop = {
  place: Place
  side?: Side
  stack?: Stack
  at?: string
  mark?: string | null
}

const { layout, panels } = defineProps<{
  // Changed in place as panels move and resize:
  layout: Layout
  // The panels there are, of which the hidden ones don't show:
  panels: Panel[]
}>()

const emit = defineEmits<{ close: [id: string] }>()

const minSize = 160
const shell = useTemplateRef('shell')
const dragged = shallowRef<{ title: string; x: number; y: number } | null>(
  null
)
const drop = shallowRef<Drop | null>(null)
// Stacks follow the pointer that resizes them, without their transition:
const isResizing = shallowRef(false)

// Stacks keep their keys as their panels come, go and change their order:
const keys = new WeakMap<Stack, string>()
let count = 0

const byId = computed(() =>
  Object.fromEntries(panels.map(panel => [panel.id, panel]))
)

const shown = computed(() => {
  const ids = panels
    .map(panel => panel.id)
    .filter(id => !layout.hidden.includes(id))
  const show = <T extends Stack>(stacks: T[]) =>
    stacks.flatMap((stack): Entry<T>[] => {
      const { panels, active } = getShown(stack, ids)
      return active
        ? [
            {
              key: getKey(stack),
              stack,
              panels: panels.map(id => byId.value[id]),
              active
            }
          ]
        : []
    })
  return {
    left: show(layout.sides.left.stacks),
    right: show(layout.sides.right.stacks),
    bottom: show(layout.sides.bottom.stacks),
    floating: show(layout.floating)
  }
})

// The grid's areas, without the sides that show nothing:
const gridTemplate = computed(() => {
  const { left, right, bottom } = shown.value
  const row = (middle: string) =>
    `"${
      [left.length && 'left', middle, right.length && 'right']
        .filter(Boolean)
        .join(' ')
    }"`
  // A side is never narrower than the headers of its panels, and has whole
  // pixels, as the pointer that resizes it may not, for sharp lines beside it:
  const size = (side: Side) =>
    shown.value[side].length
      ? `minmax(min-content, ${Math.round(layout.sides[side].size)}px)`
      : ''
  const fill = 'minmax(0, 1fr)'
  return [
    `${row('center')} ${fill}`,
    bottom.length ? `${row('bottom')} ${size('bottom')}` : '',
    `/ ${size('left')} ${fill} ${size('right')}`
  ].join(' ')
})

function getKey(stack: Stack) {
  const raw = toRaw(stack)
  const key = keys.get(raw) ?? `stack-${count++}`
  keys.set(raw, key)
  return key
}

function getStackProps({ stack, panels, active }: Entry) {
  return {
    panels,
    active,
    'isCollapsed': stack.isCollapsed,
    'canClose': byId.value[active].canClose,
    'class': drop.value?.stack === stack ? drop.value.at : undefined,
    'mark': drop.value?.stack === stack ? drop.value.mark : undefined,
    'data-stack': getStacks().indexOf(stack)
  }
}

function getStacks(): Stack[] {
  return [
    ...sides.flatMap(side => shown.value[side]),
    ...shown.value.floating
  ].map(entry => entry.stack)
}

// A stack's share of its side's room, of the stacks that are open: these
// fill the side also when their sizes are small numbers.
function getShare(entries: Entry[], { stack }: Entry) {
  const total = entries.reduce(
    (total, { stack }) => total + (stack.isCollapsed ? 0 : stack.size),
    0
  )
  return stack.size / total
}

// Whether the line between two stacks can't move, as one is collapsed:
function isFixed(entries: Entry[], index: number) {
  return (
    entries[index - 1].stack.isCollapsed ||
    entries[index].stack.isCollapsed
  )
}

// Follows the pointer from `event` on until its button is up.
function track(
  event: PointerEvent,
  onMove: (event: PointerEvent) => void,
  onUp?: (event: PointerEvent) => void
) {
  const target = event.currentTarget as HTMLElement
  target.setPointerCapture(event.pointerId)
  target.addEventListener('pointermove', onMove)
  target.addEventListener(
    'pointerup',
    event => {
      target.removeEventListener('pointermove', onMove)
      onUp?.(event)
    },
    { once: true }
  )
}

function resizeSide(side: Side, down: PointerEvent) {
  const { size } = layout.sides[side]
  const { width, height } = shell.value!.getBoundingClientRect()
  track(down, event => {
    const delta =
      side === 'left'
        ? event.clientX - down.clientX
        : side === 'right'
          ? down.clientX - event.clientX
          : down.clientY - event.clientY
    const max = (side === 'bottom' ? height : width) - minSize
    layout.sides[side].size = Math.max(minSize, Math.min(size + delta, max))
  })
}

// Moves the line between two stacks of a side, which share its length by
// their sizes.
function resizeStacks(entries: Entry[], index: number, down: PointerEvent) {
  const splitter = down.currentTarget as HTMLElement
  const isRow = (
    getComputedStyle(splitter.parentElement!).flexDirection === 'row'
  )
  const getLength = (element: Element | null) => {
    const { width, height } = element!.getBoundingClientRect()
    return isRow ? width : height
  }
  const [before, after] = [entries[index - 1].stack, entries[index].stack]
  const length = getLength(splitter.previousElementSibling)
  const total = length + getLength(splitter.nextElementSibling)
  const size = before.size + after.size
  isResizing.value = true
  track(
    down,
    event => {
      const delta = isRow
        ? event.clientX - down.clientX
        : event.clientY - down.clientY
      const min = Math.min(60, total / 2)
      const share = Math.max(min, Math.min(length + delta, total - min)) / total
      before.size = size * share
      after.size = size * (1 - share)
    },
    () => {
      isResizing.value = false
    }
  )
}

// Moves a panel of the stack, or all of it, once the pointer has left its
// place.
function grab(stack: Stack, id: string | null, down: PointerEvent) {
  const panel = stack.panels.length > 1 ? id : null
  const title = (panel ? [panel] : stack.panels)
    .flatMap(id => byId.value[id]?.title ?? [])
    .join(', ')
  const element = (down.currentTarget as HTMLElement).closest('.dock-stack')!
  const { left, top } = element.getBoundingClientRect()
  const offset = { x: down.clientX - left, y: down.clientY - top }
  track(
    down,
    event => {
      const { clientX: x, clientY: y } = event
      if (dragged.value || Math.hypot(x - down.clientX, y - down.clientY) > 4) {
        const bounds = shell.value!.getBoundingClientRect()
        dragged.value = { title, x: x - bounds.left, y: y - bounds.top }
        drop.value = getDrop(stack, panel, x, y, {
          x: Math.max(0, x - bounds.left - offset.x),
          y: Math.max(0, y - bounds.top - offset.y)
        })
      }
    },
    () => {
      if (drop.value) {
        if (panel) {
          movePanel(layout, panel, drop.value.place)
        } else {
          moveStack(layout, stack, drop.value.place)
        }
      }
      dragged.value = drop.value = null
    }
  )
}

// Where the panel of the stack, or all of it, would go if dropped at a point of
// the window, or to `floating` over the stage.
function getDrop(
  dragged: Stack,
  panel: string | null,
  x: number,
  y: number,
  floating: { x: number; y: number }
): Drop {
  const element = document.elementFromPoint(x, y)
  const edge = element?.closest<HTMLElement>('[data-side]')
  const target = element?.closest<HTMLElement>('[data-stack]')
  const stack = target && getStacks()[+target.dataset.stack!]
  if (edge) {
    const side = edge.dataset.side as Side
    return { place: { side }, side }
  } else if (stack && target) {
    const side = sides.find(side => layout.sides[side].stacks.includes(stack))
    const isOwn = stack === dragged
    if (isOwn && !panel) {
      // Floating ones can move by less than their size, docked ones stay:
      return { place: side ? { stack } : floating }
    } else if (!side || element!.closest('header')) {
      // Floating stacks take panels as tabs only:
      const before = [...target.querySelectorAll<HTMLElement>('.tab')].find(
        tab => {
          const { left, width } = tab.getBoundingClientRect()
          return tab.dataset.panel !== panel && x < left + width / 2
        }
      )?.dataset.panel
      return {
        place: { stack, before },
        stack,
        at: isOwn ? undefined : 'tab',
        mark: before ?? null
      }
    } else {
      const { left, top, width, height } = target.getBoundingClientRect()
      const isBefore =
        side === 'bottom' ? x < left + width / 2 : y < top + height / 2
      const { stacks } = layout.sides[side]
      const before = isBefore ? stack : stacks[stacks.indexOf(stack) + 1]
      return {
        place: { side, before },
        stack,
        at: isBefore ? 'before' : 'after'
      }
    }
  } else {
    return { place: floating }
  }
}
</script>

<style scoped>
/* The lines between the parts are the shell's ground showing through: */
.dock-shell {
  position: relative;
  display: grid;
  gap: 1px;
  min-width: 0;
  min-height: 0;
  background: var(--border);
  /* How panels fold, show and hide: */
  --fold: 0.25s cubic-bezier(0.2, 0, 0, 1);
}

.center {
  grid-area: center;
  display: flex;
  min-width: 0;
  min-height: 0;
}

.center > :deep(*) {
  flex: 1;
}

.side {
  position: relative;
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
  /* What folded stacks leave of it: */
  background: var(--background);
}

.side.bottom {
  flex-direction: row;
}

/* Stacks share their side by their sizes, and folded ones keep only their
   header, as what they hold doesn't count: */
.side > .dock-stack {
  flex: var(--share) 1 0;
  min-width: auto;
  min-height: auto;
  background-clip: padding-box;
  transition: flex-grow var(--fold);
}

.side > .dock-stack :deep(.body) {
  contain: size;
}

.side > .dock-stack.collapsed,
.side > .stack-enter-from,
.side > .stack-leave-to {
  flex-grow: 0;
}

.resizing .dock-stack {
  transition: none;
}

@media (prefers-reduced-motion: reduce) {
  .dock-shell {
    --fold: 0s;
  }
}

/* The lines between them: */
.side > .dock-stack ~ .dock-stack {
  border-top: 1px solid var(--border);
}

.side.bottom > .dock-stack ~ .dock-stack {
  border-top: none;
  border-left: 1px solid var(--border);
}

/* Only where all are folded is there room below the last: */
.side:not(.bottom, :has(> .dock-stack:not(.collapsed)))
  > .dock-stack:last-child {
  border-bottom: 1px solid var(--border);
}

/* The lines that resize lie over the lines, wider than those: */
.resizer,
.splitter {
  position: absolute;
  z-index: 1;
  touch-action: none;
}

.resizer {
  top: 0;
  bottom: 0;
  width: 7px;
  cursor: col-resize;
}

.left > .resizer {
  right: -4px;
}

.right > .resizer {
  left: -4px;
}

.bottom > .resizer {
  top: -4px;
  right: 0;
  bottom: auto;
  left: 0;
  width: auto;
  height: 7px;
  cursor: row-resize;
}

.splitter {
  position: relative;
  flex: none;
  height: 7px;
  margin: -3px 0 -4px;
  cursor: row-resize;
}

.bottom > .splitter {
  width: 7px;
  height: auto;
  margin: 0 -4px 0 -3px;
  cursor: col-resize;
}

.floating {
  position: absolute;
  z-index: 2;
  width: 260px;
  max-height: 70%;
  border: 1px solid var(--edge);
  border-radius: var(--radius-surface);
  overflow: hidden;
  box-shadow: var(--shadow-raised);
}

/* Where the dragged panel would go, over all that the stack shows: */
.dock-stack:is(.tab, .before, .after)::after {
  content: '';
  position: absolute;
  inset: 0;
  z-index: 1;
  pointer-events: none;
}

.dock-stack.tab::after {
  box-shadow: inset 0 0 0 2px var(--accent);
}

.dock-stack.before::after {
  box-shadow: inset 0 3px 0 var(--accent);
}

.dock-stack.after::after {
  box-shadow: inset 0 -3px 0 var(--accent);
}

.bottom > .dock-stack.before::after {
  box-shadow: inset 3px 0 0 var(--accent);
}

.bottom > .dock-stack.after::after {
  box-shadow: inset -3px 0 0 var(--accent);
}

.edge {
  position: absolute;
  z-index: 3;
  background: var(--accent);
  opacity: 0.15;
}

.edge.target {
  opacity: 0.5;
}

.edge.left,
.edge.right {
  top: 0;
  bottom: 0;
  width: 48px;
}

.edge.left {
  left: 0;
}

.edge.right {
  right: 0;
}

.edge.bottom {
  right: 0;
  bottom: 0;
  left: 0;
  height: 48px;
}

.ghost {
  position: absolute;
  z-index: 4;
  padding: 3px 10px;
  border: 1px solid var(--edge);
  border-radius: var(--radius);
  transform: translate(8px, 8px);
  background: var(--panel);
  box-shadow: var(--shadow-raised);
  font-weight: 600;
  pointer-events: none;
}
</style>
