<template>
  <section class="palette" :style="{ left: `${x}px`, top: `${y}px` }">
    <header @pointerdown="startMove">
      <span>{{ palette.title }}</span>
      <button title="Close" @pointerdown.stop @click="emit('event', 'close')">
        ×
      </button>
    </header>
    <div class="components">
      <template v-for="component in visibleComponents" :key="component.name">
        <hr v-if="component.type === 'ruler'" />
        <p v-else-if="component.type === 'text'" class="text">
          {{ component.value ?? component.label }}
        </p>
        <button
          v-else-if="component.type === 'button'"
          :disabled="component.enabled === false"
          :title="component.toolTip"
          @click="emit('event', 'click', component.name)"
        >
          {{ component.value ?? component.label ?? component.name }}
        </button>
        <label
          v-else-if="
            component.type === 'boolean' || component.type === 'checkbox'
          "
          class="row checkbox"
          :title="component.toolTip"
        >
          <input
            type="checkbox"
            :checked="!!component.value"
            :disabled="component.enabled === false"
            @change="onChange(component, getChecked($event))"
          />
          {{ component.label ?? component.name }}
        </label>
        <label
          v-else-if="!isMenu(component)"
          class="row"
          :title="component.toolTip"
        >
          <span class="label">{{ component.label ?? component.name }}</span>
          <select
            v-if="component.type === 'list'"
            :value="getOptionIndex(component)"
            :disabled="component.enabled === false"
            @change="onChange(component, getOption(component, $event))"
          >
            <option
              v-for="(option, index) in component.options"
              :key="index"
              :value="index"
            >
              {{ getOptionText(option) }}
            </option>
          </select>
          <input
            v-else-if="component.type === 'color'"
            type="color"
            :value="component.value"
            :disabled="component.enabled === false"
            @input="onChange(component, getText($event))"
          />
          <template
            v-else-if="
              component.type === 'slider' || component.type === 'range'
            "
          >
            <input
              type="range"
              :min="getRange(component)[0]"
              :max="getRange(component)[1]"
              :step="getStep(component)"
              :value="component.value"
              :disabled="component.enabled === false"
              @input="onChange(component, getNumber($event))"
            />
            <span class="value">{{ format(component) }}</span>
          </template>
          <input
            v-else-if="component.type === 'number'"
            type="number"
            :min="getRange(component)[0]"
            :max="getRange(component)[1]"
            :step="getStep(component)"
            :value="component.value"
            :disabled="component.enabled === false"
            @change="onChange(component, getNumber($event))"
          />
          <textarea
            v-else-if="component.multiline"
            :rows="component.rows ?? 3"
            :value="component.value"
            :disabled="component.enabled === false"
            @change="onChange(component, getText($event))"
          />
          <input
            v-else
            type="text"
            :value="component.value"
            :disabled="component.enabled === false"
            @change="onChange(component, getText($event))"
          />
        </label>
      </template>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'

export type Component = {
  name: string
  type: string
  value?: any
  label?: string
  visible?: boolean
  enabled?: boolean
  toolTip?: string
  min?: number
  max?: number
  range?: [number, number]
  increment?: number
  fractionDigits?: number
  options?: unknown[]
  multiline?: boolean
  rows?: number
}

export type Palette = { id: number; title: string; components: Component[] }

const { palette, position } = defineProps<{
  palette: Palette
  position: { x: number; y: number }
}>()

const emit = defineEmits<{
  event: [type: 'change' | 'click' | 'close', name?: string, value?: unknown]
}>()

const x = ref(position.x)
const y = ref(position.y)

const visibleComponents = computed(() =>
  palette.components.filter(component => component.visible !== false)
)

function isMenu(component: Component) {
  return component.type.startsWith('menu-')
}

function onChange(component: Component, value: unknown) {
  emit('event', 'change', component.name, value)
}

function getRange(component: Component) {
  return component.range ?? [component.min, component.max]
}

function getStep(component: Component) {
  return (
    component.increment ??
    (component.fractionDigits ? 10 ** -component.fractionDigits : 1)
  )
}

function format(component: Component) {
  return Number(component.value).toFixed(component.fractionDigits ?? 0)
}

function getOptionText(option: unknown) {
  return typeof option === 'object' && option
    ? ((option as { name?: string }).name ?? JSON.stringify(option))
    : String(option)
}

function getOptionIndex(component: Component) {
  return component.options!.findIndex(
    option => JSON.stringify(option) === JSON.stringify(component.value)
  )
}

function getOption(component: Component, event: Event) {
  return component.options![+(event.target as HTMLSelectElement).value]
}

function getText(event: Event) {
  return (event.target as HTMLInputElement).value
}

function getNumber(event: Event) {
  return +(event.target as HTMLInputElement).value
}

function getChecked(event: Event) {
  return (event.target as HTMLInputElement).checked
}

function startMove(event: PointerEvent) {
  const header = event.currentTarget as HTMLElement
  const from = { x: event.clientX - x.value, y: event.clientY - y.value }
  header.setPointerCapture(event.pointerId)
  const move = (event: PointerEvent) => {
    x.value = event.clientX - from.x
    y.value = event.clientY - from.y
  }
  header.addEventListener('pointermove', move)
  header.addEventListener(
    'pointerup',
    () => header.removeEventListener('pointermove', move),
    { once: true }
  )
}
</script>

<style scoped>
.palette {
  position: absolute;
  z-index: 10;
  width: 220px;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--surface);
  box-shadow: 0 4px 16px rgb(0 0 0 / 0.15);
}

header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 4px 4px 4px 8px;
  border-bottom: 1px solid var(--border);
  font-weight: 600;
  cursor: move;
  user-select: none;
}

header button {
  padding: 0 6px;
  border: none;
  background: none;
}

.components {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 8px;
}

.row {
  display: flex;
  align-items: center;
  gap: 6px;
}

.label {
  flex: 0 0 64px;
  color: var(--text-muted);
}

.row input:not([type='checkbox']),
.row select,
.row textarea {
  flex: 1;
  min-width: 0;
  font: inherit;
}

.value {
  flex: 0 0 28px;
  text-align: right;
  font-variant-numeric: tabular-nums;
}

.text {
  margin: 0;
}

hr {
  width: 100%;
  margin: 0;
  border: none;
  border-top: 1px solid var(--border);
}
</style>
