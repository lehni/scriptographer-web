<template>
  <canvas
    ref="canvas"
    class="canvas-component"
    :style="{ height: `${component.height ?? 100}px` }"
    @pointerdown="onPointer('down', $event)"
    @pointermove="onPointer('move', $event)"
    @pointerup="onPointer('up', $event)"
  />
</template>

<script setup lang="ts">
import { inject, useTemplateRef, watch } from 'vue'
import { useResizeObserver } from '@vueuse/core'
import type { Component } from './ComponentsForm.vue'

const { component } = defineProps<{ component: Component }>()

const emit = defineEmits<{
  event: [type: 'resize' | 'pointer', value: unknown, isDragging?: boolean]
}>()

// What the script draws in the component of the given name, from the
// palette that shows it:
const takeCanvas = inject<(name: string) => ImageData | null>('takeCanvas')!
const canvas = useTemplateRef('canvas')

function draw() {
  const pixels = takeCanvas(component.name)
  if (pixels) {
    canvas.value!.width = pixels.width
    canvas.value!.height = pixels.height
    canvas.value!.getContext('2d')!.putImageData(pixels, 0, 0)
  }
}

// The script draws at the size it's told, again when it asks to:
useResizeObserver(canvas, ([{ contentRect }]) => {
  const { width, height } = contentRect
  emit('event', 'resize', {
    width,
    height,
    pixelRatio: window.devicePixelRatio
  })
  draw()
})

watch(() => component.revision, draw)

let isPressed = false

function onPointer(type: 'down' | 'move' | 'up', event: PointerEvent) {
  // A drag goes on outside of the canvas:
  if (type === 'down') {
    canvas.value!.setPointerCapture(event.pointerId)
  }
  isPressed = type === 'down' || (type === 'move' && isPressed)
  const { left, top } = canvas.value!.getBoundingClientRect()
  emit(
    'event',
    'pointer',
    {
      type,
      x: event.clientX - left,
      y: event.clientY - top,
      modifiers: {
        shift: event.shiftKey,
        control: event.ctrlKey,
        alt: event.altKey,
        meta: event.metaKey
      },
      count: event.detail
    },
    // What a drag changes is one step, made when it ends:
    isPressed
  )
}
</script>

<style scoped>
.canvas-component {
  width: 100%;
  touch-action: none;
}
</style>
