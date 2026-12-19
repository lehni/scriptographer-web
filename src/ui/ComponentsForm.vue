<template>
  <div class="components" :class="direction">
    <template v-for="component in visibleComponents" :key="component.name">
      <section v-if="component.type === 'group'" class="group">
        <button v-if="component.title" class="title" @click="toggle(component)">
          <Icon
            name="chevron"
            :size="12"
            :class="{ open: !component.collapsed }"
          />
          {{ component.title }}
        </button>
        <ComponentsForm
          v-if="!(component.title && component.collapsed)"
          :components="component.content!"
          :direction="component.direction"
          :title="component.title ?? title"
          @event="
            (type, name, value, step) => emit('event', type, name, value, step)
          "
        />
      </section>
      <CanvasComponent
        v-else-if="component.type === 'canvas'"
        :component="component"
        @event="
          (type, value, isDragging) => send(type, component, value, isDragging)
        "
      />
      <hr v-else-if="component.type === 'ruler'" />
      <p v-else-if="component.type === 'text'" class="text">
        {{ component.value ?? component.label }}
      </p>
      <button
        v-else-if="component.type === 'button'"
        :disabled="component.enabled === false"
        :title="component.toolTip"
        @click="send('click', component)"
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
          :indeterminate="component.mixed"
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
          <option v-if="component.mixed" :value="-1" disabled>—</option>
          <option
            v-for="(option, index) in component.options"
            :key="index"
            :value="index"
          >
            {{ getOptionText(option) }}
          </option>
        </select>
        <template v-else-if="component.type === 'color'">
          <input
            type="color"
            :value="component.value"
            :disabled="component.enabled === false"
            @input="onChange(component, getText($event), true)"
            @change="onChange(component, getText($event))"
          />
          <span v-if="component.mixed">—</span>
        </template>
        <template
          v-else-if="component.type === 'slider' || component.type === 'range'"
        >
          <input
            type="range"
            :min="getRange(component)[0]"
            :max="getRange(component)[1]"
            :step="getStep(component)"
            :value="component.value"
            :disabled="component.enabled === false"
            @input="onChange(component, getNumber($event), true)"
            @change="onChange(component, getNumber($event))"
          />
          <span class="value">
            {{ component.mixed ? '—' : format(component) }}
          </span>
        </template>
        <input
          v-else-if="component.type === 'number'"
          type="number"
          :min="getRange(component)[0]"
          :max="getRange(component)[1]"
          :step="getStep(component)"
          v-shown="component.mixed ? '' : component.value"
          :placeholder="component.mixed ? '—' : undefined"
          :disabled="component.enabled === false"
          @change="onChange(component, getNumber($event))"
        />
        <textarea
          v-else-if="component.multiline"
          :rows="component.rows ?? 3"
          v-shown="component.mixed ? '' : component.value"
          :placeholder="component.mixed ? '—' : undefined"
          :disabled="component.enabled === false"
          @change="onChange(component, getText($event))"
        />
        <input
          v-else
          type="text"
          v-shown="component.mixed ? '' : component.value"
          :placeholder="component.mixed ? '—' : undefined"
          :disabled="component.enabled === false"
          @change="onChange(component, getText($event))"
        />
      </label>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { Directive } from 'vue'
import CanvasComponent from './CanvasComponent.vue'
import Icon from './Icon.vue'

// Scriptographer's components, as Core describes them for palettes and
// prompts:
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
  // The values it stands for differ:
  mixed?: boolean
  // A group's components, in a row or a column, with a title a section that
  // folds:
  content?: Component[]
  direction?: 'row' | 'column'
  title?: string
  collapsed?: boolean
  // A canvas component's height, and the count of what it drew:
  height?: number
  revision?: number
}

// What the person does with a component, as Core takes it:
export type ComponentEventType =
  | 'change'
  | 'click'
  | 'collapse'
  | 'resize'
  | 'pointer'

// How the host makes steps of what the person does: named after the titled
// group of the component, or else the palette, and one for all changes of a
// value while it's dragged.
export type Step = { label?: string; isDragging: boolean }

const {
  components,
  direction = 'column',
  title
} = defineProps<{
  components: Component[]
  direction?: 'row' | 'column'
  // The title of the nearest group around the components, or of what shows
  // them:
  title?: string
}>()

const emit = defineEmits<{
  event: [
    type: ComponentEventType,
    name: string,
    value?: unknown,
    step?: Step
  ]
}>()

type Field = HTMLInputElement | HTMLTextAreaElement

// The fields the person is typing in, and the values their components have
// meanwhile:
const typing = new WeakSet<Field>()
const values = new WeakMap<Field, unknown>()

function show(field: Field) {
  field.value = String(values.get(field) ?? '')
}

// Shows a component's value in a field, which keeps what the person types
// until they leave it or press Return, whatever the script sets meanwhile.
const vShown: Directive<Field, unknown> = {
  mounted(field, { value }) {
    values.set(field, value)
    show(field)
    field.addEventListener('input', () => typing.add(field))
    field.addEventListener('change', () => typing.delete(field))
    field.addEventListener('blur', () => {
      typing.delete(field)
      show(field)
    })
  },

  updated(field, { value }) {
    values.set(field, value)
    if (!typing.has(field)) {
      show(field)
    }
  }
}

const visibleComponents = computed(() =>
  components.filter(component => component.visible !== false)
)

function isMenu(component: Component) {
  return component.type.startsWith('menu-')
}

function send(
  type: ComponentEventType,
  component: Component,
  value?: unknown,
  isDragging = false
) {
  emit('event', type, component.name, value, { label: title, isDragging })
}

// A fold is the panel's own state, as a field's text is: Core hears of it,
// but doesn't report it back.
function toggle(group: Component) {
  group.collapsed = !group.collapsed
  send('collapse', group, group.collapsed)
}

// The person's value shows as it is, and is the same for all that a mixed one
// stood for: Core doesn't report these back either.
function onChange(component: Component, value: unknown, isDragging = false) {
  component.value = value
  component.mixed = false
  send('change', component, value, isDragging)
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
  return component.mixed
    ? -1
    : component.options!.findIndex(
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
</script>

<style scoped>
.components {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 8px;
}

.components.row {
  flex-direction: row;
}

.components.row > * {
  flex: 1;
  min-width: 0;
}

.components.row > .row > .label {
  flex: none;
}

.group > .components {
  padding: 0;
}

.group > .title {
  justify-content: flex-start;
  width: 100%;
  margin-bottom: 4px;
  padding: 0;
  background: none;
  font-weight: 600;
}

.title svg.open {
  transform: rotate(90deg);
}

.row {
  display: flex;
  align-items: center;
  gap: 6px;
}

.label {
  flex: 0 0 64px;
  color: var(--muted);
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

/* A script's buttons, framed as the fields beside them: */
.components > button {
  border-color: var(--line);
  background: var(--field);
}

.text {
  margin: 0;
}

hr {
  width: 100%;
  margin: 0;
  border: none;
  border-top: 1px solid var(--divider);
}
</style>
