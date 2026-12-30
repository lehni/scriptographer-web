<template>
  <button
    class="style-chips"
    :title="
      hasSelection ? 'The style of the selection' : 'The style of new items'
    "
  >
    <span
      class="fill"
      :class="{
        active: active === 'fillColor',
        none: colors.fill.isNone,
        mixed: colors.fill.isMixed
      }"
      :style="{ background: colors.fill.background }"
      @click="active = 'fillColor'"
    >
      {{ colors.fill.text }}
    </span>
    <span
      class="stroke"
      :class="{
        active: active === 'strokeColor',
        none: colors.stroke.isNone,
        mixed: colors.stroke.isMixed
      }"
      :style="{ background: colors.stroke.background }"
      @click="active = 'strokeColor'"
    >
      {{ colors.stroke.text }}
    </span>
  </button>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { onKeyStroke } from '@vueuse/core'
import { Color, Group } from 'paper/hosted'
import type { Item, Style } from 'paper/hosted'
import { getSelection } from '../project/edit.ts'
import type { Project } from '../project/Project.ts'
import {
  commitStyle,
  getStyle,
  getStyleTargets,
  mixed
} from '../project/style.ts'
import { isEditing } from './dom.ts'
import { useProjectState } from './useProjectState.ts'

const { project } = defineProps<{ project: Project }>()

const checkerboard =
  'repeating-conic-gradient(var(--control) 0 25%, white 0 50%) 0 0 / 6px 6px'

const version = useProjectState(project)
const active = ref<'fillColor' | 'strokeColor'>('fillColor')

const hasSelection = computed(() => {
  version.value
  return getSelection(project).length > 0
})

// The paints of the selection, or of new items. Where the selected items
// differ, a question mark stands for them.
const colors = computed(() => {
  version.value
  return {
    fill: show(getStyle(project, 'fillColor')),
    stroke: show(getStyle(project, 'strokeColor'))
  }
})

onKeyStroke(
  event => (
    !event.defaultPrevented &&
    !event.metaKey &&
    !event.ctrlKey &&
    !event.altKey &&
    !isEditing(event.target)
  ),
  event => {
    const key = event.key.toLowerCase()
    if (key === 'x') {
      event.preventDefault()
      if (event.shiftKey) {
        swap()
      } else {
        active.value =
          active.value === 'fillColor' ? 'strokeColor' : 'fillColor'
      }
    } else if (key === 'd' && !event.shiftKey) {
      event.preventDefault()
      reset()
    } else if (event.key === '/') {
      event.preventDefault()
      clearActive()
    }
  }
)

function swapTarget(target: Item | Style) {
  if (target instanceof Group) {
    target.children!.forEach(swapTarget)
  } else {
    const fill = target.fillColor?.clone() ?? null
    const stroke = target.strokeColor?.clone() ?? null
    target.fillColor = stroke
    target.strokeColor = fill
  }
}

function swap() {
  const items = getSelection(project)
  const targets = items.length ? items : [project.currentStyle]
  targets.forEach(swapTarget)
  commitStyle(project, 'Swap Fill and Stroke')
}

function reset() {
  for (const target of getStyleTargets(project)) {
    target.fillColor = new Color('white')
    target.strokeColor = new Color('black')
    target.strokeWidth = 1
  }
  commitStyle(project, 'Default Style')
}

function clearActive() {
  const key = active.value
  for (const target of getStyleTargets(project)) {
    target[key] = null
  }
  commitStyle(project, key === 'fillColor' ? 'Remove Fill' : 'Remove Stroke')
}

function show(color: Color | null | typeof mixed) {
  if (color === mixed) {
    return { isMixed: true, isNone: false, background: '', text: '?' }
  } else if (!color) {
    return { isMixed: false, isNone: true, background: '', text: '' }
  } else {
    const { gradient } = color
    let paint: string
    if (gradient) {
      const list = gradient.stops
        .map(stop =>
          stop.offset != null
            ? `${stop.color.toCss()} ${Math.round(stop.offset * 100)}%`
            : stop.color.toCss()
        )
        .join(', ')
      paint = gradient.radial
        ? `radial-gradient(circle, ${list})`
        : `linear-gradient(90deg, ${list})`
    } else {
      const css = color.toCss()
      paint = `linear-gradient(${css}, ${css})`
    }
    return {
      isMixed: false,
      isNone: false,
      background: `${paint}, ${checkerboard}`,
      text: ''
    }
  }
}
</script>

<style scoped>
.style-chips {
  position: relative;
  width: 30px;
  flex: none;
  height: 30px;
  padding: 0;
}

span {
  position: absolute;
  box-sizing: border-box;
  width: 17px;
  height: 17px;
  outline: 1px solid var(--edge);
  color: var(--muted);
  font-size: 11px;
  font-weight: 600;
  line-height: 16px;
}

.active {
  z-index: 1;
}

.fill {
  top: 1px;
  left: 1px;
}

.stroke {
  right: 1px;
  bottom: 1px;
}

/* Cut out the center of the stroke chip so gradients and alpha paint the
frame itself: */
.stroke:not(.mixed)::before {
  position: absolute;
  inset: 4px;
  background: var(--panel);
  outline: 1px solid var(--edge);
  content: '';
}

.stroke.mixed {
  border: 4px solid var(--control);
  background: var(--panel);
  line-height: 9px;
}

.none {
  background: var(--field);
}

.none::after {
  position: absolute;
  inset: 0;
  background: linear-gradient(
    -45deg,
    transparent calc(50% - 0.75px),
    var(--bad) calc(50% - 0.75px),
    var(--bad) calc(50% + 0.75px),
    transparent calc(50% + 0.75px)
  );
  content: '';
}
</style>
