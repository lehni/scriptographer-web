<template>
  <section class="properties-panel">
    <template v-if="items.length">
      <div class="section-title">
        {{ items.length === 1 ? getName(first) : `${items.length} items` }}
      </div>
      <div class="group">
        <div class="label">Position</div>
        <div class="fields">
          <label class="field">
            <span>X</span>
            <input
              type="number"
              :value="round(bounds.x)"
              @change="move('x', getNumber($event))"
            />
          </label>
          <label class="field">
            <span>Y</span>
            <input
              type="number"
              :value="round(bounds.y)"
              @change="move('y', getNumber($event))"
            />
          </label>
          <label class="field">
            <span>W</span>
            <input
              type="number"
              min="0.01"
              :value="round(bounds.width)"
              @change="resize('width', getNumber($event))"
            />
          </label>
          <label class="field">
            <span>H</span>
            <input
              type="number"
              min="0.01"
              :value="round(bounds.height)"
              @change="resize('height', getNumber($event))"
            />
          </label>
        </div>
      </div>
      <div class="group">
        <div class="label">Opacity</div>
        <label class="row">
          <input
            type="range"
            min="0"
            max="1"
            step="0.01"
            :value="opacity === mixed ? 1 : opacity"
            @input="apply('opacity', getNumber($event))"
            @change="project.commit('Opacity')"
          />
          <span class="value">
            {{ opacity === mixed ? '—' : `${Math.round(opacity * 100)}%` }}
          </span>
        </label>
      </div>
    </template>
    <template v-else>
      <div class="section-title">Artboard</div>
      <p class="empty">
        Select items on the canvas or in the layers to change them here. The
        style below is the one of new items.
      </p>
    </template>
    <div v-for="paint in paints" :key="paint.key" class="group">
      <div class="label">
        {{ paint.label }}
        <button
          class="icon"
          :title="
            style[paint.key] ? `Remove ${paint.label}` : `Add ${paint.label}`
          "
          @click="
            set(paint.key, style[paint.key] ? null : '#000000', paint.label)
          "
        >
          <Icon :name="style[paint.key] ? 'close' : 'plus'" :size="14" />
        </button>
      </div>
      <!-- Where the selected items differ, the fields show no value, and
      setting one gives it to all: -->
      <div v-if="style[paint.key]" class="row">
        <label class="swatch" :class="{ mixed: style[paint.key] === mixed }">
          <input
            type="color"
            :value="toHex(style[paint.key])"
            @input="apply(paint.key, getText($event))"
            @change="commit(paint.label)"
          />
          <span v-if="style[paint.key] === mixed">?</span>
        </label>
        <input
          class="hex"
          :value="
            style[paint.key] === mixed
              ? ''
              : toHex(style[paint.key]).slice(1).toUpperCase()
          "
          :placeholder="style[paint.key] === mixed ? '—' : ''"
          @change="set(paint.key, `#${getText($event)}`, paint.label)"
        />
        <template v-if="paint.key === 'strokeColor'">
          <input
            class="width"
            type="number"
            min="0"
            step="0.5"
            title="Stroke width"
            :value="style.strokeWidth === mixed ? '' : style.strokeWidth"
            :placeholder="style.strokeWidth === mixed ? '—' : ''"
            @change="set('strokeWidth', getNumber($event), 'Stroke Width')"
          />
        </template>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { Rectangle } from 'paper/hosted'
import type { Color, Item } from 'paper/hosted'
import type { Project } from '../project/Project.ts'
import {
  getShared,
  getStyle,
  getStyleTargets,
  mixed
} from '../project/style.ts'
import Icon from './Icon.vue'
import { useProjectState } from './useProjectState.ts'

const { project } = defineProps<{ project: Project }>()

const paints = [
  { key: 'fillColor', label: 'Fill' },
  { key: 'strokeColor', label: 'Stroke' }
] as const

const version = useProjectState(project)

const items = computed(() => {
  version.value
  return project.selectedItems.filter(item => item.className !== 'Layer')
})

const first = computed(() => items.value[0])
// What the paints show: the selection's, or the style of new items.
const style = computed(() => {
  version.value
  return {
    fillColor: getStyle(project, 'fillColor'),
    strokeColor: getStyle(project, 'strokeColor'),
    strokeWidth: getStyle(project, 'strokeWidth')
  }
})
const opacity = computed(() => getShared(items.value.map(item => item.opacity)))

const bounds = computed(() =>
  items.value.reduce(
    (bounds, item) => bounds.unite(item.bounds),
    items.value[0].bounds.clone()
  )
)

function getName(item: Item) {
  return item.name || item.className
}

function round(value: number) {
  return Math.round(value * 100) / 100
}

// Vue's templates widen `mixed` to any symbol:
function toHex(color: Color | null | symbol) {
  return color && typeof color !== 'symbol' ? color.toCSS(true) : '#000000'
}

function move(key: 'x' | 'y', value: number) {
  const delta = value - bounds.value[key]
  for (const item of items.value) {
    item.position = item.position.add(key === 'x' ? [delta, 0] : [0, delta])
  }
  project.commit('Move')
}

function resize(key: 'width' | 'height', value: number) {
  const from = bounds.value
  const to = new Rectangle(from)
  to[key] = value
  for (const item of items.value) {
    item.scale(to.width / from.width, to.height / from.height, from.topLeft)
  }
  project.commit('Resize')
}

// While a color or a slider is dragged, its changes wait for one step:
function apply(key: keyof Item, value: unknown) {
  for (const target of getStyleTargets(project)) {
    ;(target as any)[key] = value
  }
}

// The style of new items is no record, so we tell of its change ourselves:
function commit(label: string) {
  project.commit(label)
  project.emit('change')
}

function set(key: keyof Item, value: unknown, label: string) {
  apply(key, value)
  commit(label)
}

function getText(event: Event) {
  return (event.target as HTMLInputElement).value
}

function getNumber(event: Event) {
  return +(event.target as HTMLInputElement).value
}
</script>

<style scoped>
.group {
  padding: 4px 12px 10px;
  border-bottom: 1px solid var(--divider);
}

.group:last-child {
  border-bottom: none;
}

.label {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 26px;
  color: var(--muted);
  font-weight: 500;
}

.fields {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 6px;
}

.field {
  position: relative;
}

.field span {
  position: absolute;
  top: 0;
  left: 8px;
  line-height: 26px;
  color: var(--muted);
  pointer-events: none;
}

.field input {
  width: 100%;
  padding-left: 22px;
}

.row {
  display: flex;
  align-items: center;
  gap: 6px;
}

.row input[type='range'] {
  flex: 1;
}

.swatch {
  position: relative;
  display: flex;
}

.swatch.mixed input {
  opacity: 0;
}

.swatch.mixed {
  border: 1px solid var(--edge);
  border-radius: var(--radius);
}

.swatch span {
  position: absolute;
  inset: 0;
  color: var(--muted);
  font-weight: 600;
  line-height: 24px;
  text-align: center;
  pointer-events: none;
}

.hex {
  flex: 1;
  min-width: 0;
  font-family: var(--mono);
  font-size: 11px;
}

.width {
  width: 56px;
}

.value {
  width: 36px;
  text-align: right;
  font-variant-numeric: tabular-nums;
}

.empty {
  margin: 0;
  padding: 0 12px 12px;
  color: var(--muted);
}

input[type='number']::-webkit-inner-spin-button {
  display: none;
}
</style>
