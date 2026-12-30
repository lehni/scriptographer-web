<template>
  <DialogFrame
    title="New Project"
    ok-label="Create"
    @submit="emit('answer', values)"
    @cancel="emit('answer', null)"
  >
    <div class="rows">
      <label for="project-name">Name</label>
      <input id="project-name" v-model.trim="values.name" required />
      <label for="project-preset">Preset</label>
      <select
        id="project-preset"
        :value="getPreset(values)"
        @change="setPreset"
      >
        <option v-if="!getPreset(values)" value="" disabled>Custom</option>
        <option v-for="(size, name) in presets" :key="name" :value="name">
          {{ name }}
        </option>
      </select>
      <label for="project-width">Size</label>
      <div class="size">
        <input
          id="project-width"
          v-model.number="values.width"
          type="number"
          title="Width"
          min="1"
          :max="maxSide"
          step="any"
          required
        />
        ×
        <input
          v-model.number="values.height"
          type="number"
          title="Height"
          min="1"
          :max="maxSide"
          step="any"
          required
        />
        <button
          type="button"
          class="icon"
          title="Swap width and height"
          @click="swapSides"
        >
          <Icon name="swap" :size="14" />
        </button>
      </div>
    </div>
  </DialogFrame>
</template>

<script lang="ts">
export type NewProject = { name: string; width: number; height: number }
</script>

<script setup lang="ts">
import { onMounted, reactive } from 'vue'
import { getPreset, maxSide, presets } from '../project/artboards.ts'
import DialogFrame from './DialogFrame.vue'
import Icon from './Icon.vue'

const { suggestion } = defineProps<{ suggestion: NewProject }>()

const emit = defineEmits<{ answer: [values: NewProject | null] }>()

const values = reactive({ ...suggestion })

// The suggested name is there to type over:
onMounted(() =>
  document.querySelector<HTMLInputElement>('#project-name')!.select()
)

function setPreset(event: Event) {
  const [width, height] = presets[(event.target as HTMLSelectElement).value]
  Object.assign(values, { width, height })
}

function swapSides() {
  const { width, height } = values
  Object.assign(values, { width: height, height: width })
}
</script>

<style scoped>
.rows {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  align-items: center;
  gap: 8px 12px;
  padding: 12px 8px 4px;
}

label {
  color: var(--label);
}

.size {
  display: flex;
  align-items: center;
  gap: 6px;
}

.size input {
  flex: 1;
  min-width: 0;
}
</style>
