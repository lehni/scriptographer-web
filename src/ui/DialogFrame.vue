<template>
  <div class="backdrop" @keydown.escape="emit('cancel')">
    <form
      ref="form"
      class="dialog"
      :style="{ translate: `${offset.x}px ${offset.y}px` }"
      @submit.prevent="emit('submit')"
    >
      <!-- Moves the dialog, to see what lies below it: -->
      <header @pointerdown="drag">{{ title }}</header>
      <slot />
      <footer>
        <button type="button" @click="emit('cancel')">Cancel</button>
        <button ref="ok" type="submit">{{ okLabel }}</button>
      </footer>
    </form>
  </div>
</template>

<script setup lang="ts">
import { onMounted, reactive, useTemplateRef } from 'vue'

// The frame of the dialogs, around the fields that each has.
const { title, okLabel = 'OK' } = defineProps<{
  title: string
  okLabel?: string
}>()

const emit = defineEmits<{ submit: []; cancel: [] }>()

// `autofocus` works only once in a page, so for the keys to reach the form,
// in its first field where it has one:
const form = useTemplateRef('form')
const ok = useTemplateRef('ok')
onMounted(() => {
  const field = form.value!.querySelector<HTMLElement>(
    'input, select, textarea'
  )
  ;(field ?? ok.value!).focus()
})

const offset = reactive({ x: 0, y: 0 })

function drag(down: PointerEvent) {
  const { x, y } = offset
  const move = (event: PointerEvent) => {
    offset.x = x + event.clientX - down.clientX
    offset.y = y + event.clientY - down.clientY
  }
  window.addEventListener('pointermove', move)
  window.addEventListener(
    'pointerup',
    () => window.removeEventListener('pointermove', move),
    { once: true }
  )
}
</script>

<style scoped>
.backdrop {
  position: fixed;
  inset: 0;
  z-index: 20;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgb(0 0 0 / 0.2);
}

.dialog {
  width: 280px;
  border-radius: var(--radius-surface);
  background: var(--panel);
  box-shadow: var(--shadow-raised);
}

header {
  padding: 8px;
  touch-action: none;
  user-select: none;
  border-bottom: 1px solid var(--divider);
  font-weight: 600;
}

footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  padding: 8px;
}
</style>
