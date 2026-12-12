<template>
  <section class="palette">
    <div class="section-title">
      {{ palette.title }}
      <button class="icon" title="Close" @click="emit('event', 'close')">
        <Icon name="close" :size="14" />
      </button>
    </div>
    <ComponentsForm
      :components="palette.components"
      :title="palette.title"
      @event="
        (type, name, value, step) => emit('event', type, name, value, step)
      "
    />
  </section>
</template>

<script setup lang="ts">
import { provide } from 'vue'
import type { Palette, PaletteEventType } from '../scripts/core.ts'
import ComponentsForm from './ComponentsForm.vue'
import type { Step } from './ComponentsForm.vue'
import Icon from './Icon.vue'

const { palette, takeCanvas } = defineProps<{
  palette: Palette
  takeCanvas(name: string): ImageData | null
}>()

// For the palette's canvas components, however deep in its groups:
provide('takeCanvas', takeCanvas)

const emit = defineEmits<{
  event: [
    type: PaletteEventType,
    name?: string,
    value?: unknown,
    step?: Step
  ]
}>()
</script>

<style scoped>
.palette {
  border-top: 1px solid var(--divider);
}
</style>
