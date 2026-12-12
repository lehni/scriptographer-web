<template>
  <section class="properties-panel">
    <header>
      Properties
      <span v-if="items.length" class="count">
        {{ items.length }} selected
      </span>
    </header>
    <div v-if="items.length" class="rows">
      <label class="row">
        <span class="label">Fill</span>
        <input
          type="checkbox"
          :checked="!!first.fillColor"
          @change="setColor('fillColor', getChecked($event) ? '#000000' : null)"
        />
        <input
          type="color"
          :value="toHex(first.fillColor)"
          :disabled="!first.fillColor"
          @input="apply('fillColor', getText($event))"
          @change="project.commit('Fill')"
        />
      </label>
      <label class="row">
        <span class="label">Stroke</span>
        <input
          type="checkbox"
          :checked="!!first.strokeColor"
          @change="
            setColor('strokeColor', getChecked($event) ? '#000000' : null)
          "
        />
        <input
          type="color"
          :value="toHex(first.strokeColor)"
          :disabled="!first.strokeColor"
          @input="apply('strokeColor', getText($event))"
          @change="project.commit('Stroke')"
        />
      </label>
      <label class="row">
        <span class="label">Width</span>
        <input
          type="number"
          min="0"
          step="0.5"
          :value="first.strokeWidth"
          @change="set('strokeWidth', +getText($event), 'Stroke Width')"
        />
      </label>
      <label class="row">
        <span class="label">Opacity</span>
        <input
          type="range"
          min="0"
          max="1"
          step="0.01"
          :value="first.opacity"
          @input="apply('opacity', +getText($event))"
          @change="project.commit('Opacity')"
        />
      </label>
    </div>
    <p v-else class="empty">Nothing selected</p>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { Color, Item } from 'paper/hosted'
import type { Project } from '../project/Project.ts'
import { useProjectState } from './useProjectState.ts'

const { project } = defineProps<{ project: Project }>()

const version = useProjectState(project)

const items = computed(() => {
  version.value
  return project.selectedItems.filter(item => item.className !== 'Layer')
})

const first = computed(() => items.value[0])

function toHex(color: Color | null) {
  return color ? color.toCSS(true) : '#000000'
}

function setColor(key: 'fillColor' | 'strokeColor', value: string | null) {
  set(key, value, key === 'fillColor' ? 'Fill' : 'Stroke')
}

// While a color or a slider is dragged, its changes wait for one step:
function apply(key: keyof Item, value: unknown) {
  for (const item of items.value) {
    ;(item as any)[key] = value
  }
}

function set(key: keyof Item, value: unknown, label: string) {
  apply(key, value)
  project.commit(label)
}

function getText(event: Event) {
  return (event.target as HTMLInputElement).value
}

function getChecked(event: Event) {
  return (event.target as HTMLInputElement).checked
}
</script>

<style scoped>
.properties-panel {
  border-bottom: 1px solid var(--border);
}

header {
  display: flex;
  justify-content: space-between;
  padding: 4px 8px;
  color: var(--text-muted);
}

.rows {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 4px 8px 8px;
}

.row {
  display: flex;
  align-items: center;
  gap: 6px;
}

.label {
  flex: 0 0 56px;
  color: var(--text-muted);
}

.row input[type='color'],
.row input[type='number'],
.row input[type='range'] {
  flex: 1;
  min-width: 0;
}

.empty {
  margin: 0;
  padding: 4px 8px 8px;
  color: var(--text-muted);
}
</style>
