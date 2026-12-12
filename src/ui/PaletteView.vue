<template>
  <section class="palette" :style="{ left: `${x}px`, top: `${y}px` }">
    <header @pointerdown="startMove">
      <span>{{ palette.title }}</span>
      <button title="Close" @pointerdown.stop @click="emit('event', 'close')">
        ×
      </button>
    </header>
    <ComponentsForm
      :components="palette.components"
      @change="(name, value) => emit('event', 'change', name, value)"
      @click="name => emit('event', 'click', name)"
    />
  </section>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import ComponentsForm from './ComponentsForm.vue'
import type { Component } from './ComponentsForm.vue'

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
</style>
