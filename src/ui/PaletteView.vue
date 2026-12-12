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
      @change="(name, value) => emit('event', 'change', name, value)"
      @click="name => emit('event', 'click', name)"
    />
  </section>
</template>

<script setup lang="ts">
import type { Palette } from '../scripts/core.ts'
import ComponentsForm from './ComponentsForm.vue'
import Icon from './Icon.vue'

const { palette } = defineProps<{ palette: Palette }>()

const emit = defineEmits<{
  event: [type: 'change' | 'click' | 'close', name?: string, value?: unknown]
}>()
</script>

<style scoped>
.palette {
  border-top: 1px solid var(--divider);
}
</style>
