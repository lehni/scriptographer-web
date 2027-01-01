<template>
  <div
    class="backdrop"
    @pointerdown="emit('close')"
    @contextmenu.prevent="emit('close')"
  />
  <div
    ref="menu"
    class="menu card"
    :style="{ left: `${left}px`, top: `${top}px` }"
    @click="emit('close')"
  >
    <slot />
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref, useTemplateRef } from 'vue'
import { useEventListener } from '@vueuse/core'

// A menu at a point of the window, with buttons and lines to divide them.
const { x, y } = defineProps<{ x: number; y: number }>()

// Each click in it or next to it closes it:
const emit = defineEmits<{ close: [] }>()

const margin = 8
const menu = useTemplateRef('menu')
const left = ref(x)
const top = ref(y)

// Before the project takes the key to deselect:
useEventListener(
  window,
  'keydown',
  (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      emit('close')
    }
  },
  { capture: true }
)

// Keep it within the window:
onMounted(() => {
  const { offsetWidth, offsetHeight } = menu.value!
  left.value = Math.min(x, innerWidth - offsetWidth - margin)
  top.value = Math.min(y, innerHeight - offsetHeight - margin)
})
</script>

<style scoped>
.backdrop {
  position: fixed;
  inset: 0;
  z-index: 40;
}

.menu {
  position: fixed;
  z-index: 41;
  display: flex;
  flex-direction: column;
  min-width: 180px;
  padding: 4px;
  box-shadow: var(--shadow-raised);
}

.menu :slotted(button) {
  justify-content: flex-start;
  gap: 4px;
}

.menu :slotted(button:hover:not(:disabled)) {
  background: var(--selected);
}

.menu :slotted(.danger) {
  color: var(--bad);
}

.menu :slotted(hr) {
  width: 100%;
  margin: 4px 0;
  border: none;
  border-top: 1px solid var(--divider);
}
</style>
