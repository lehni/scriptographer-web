<template>
  <span ref="element" class="item-preview" :class="{ drawn: isDrawn }">
    <canvas v-show="isDrawn" ref="canvas" />
    <!-- What shows until there is a picture, and for empty items: -->
    <slot v-if="!isDrawn" />
  </span>
</template>

<script lang="ts">
// The previews that wait to be drawn, one after the other while the browser
// is idle, so that they never hold up the work on the project:
const waiting = new Set<() => void>()
let timer: ReturnType<typeof setTimeout> | null = null

function drawNext() {
  timer = null
  const [draw] = waiting
  if (draw) {
    waiting.delete(draw)
    // Before drawing, so that one that fails doesn't keep back the others:
    timer = setTimeout(drawNext)
    draw()
  }
}

// Each change puts the drawing off again, so that nothing is drawn while
// something is dragged or animates: drawing a layer's picture takes as long
// as drawing the layer.
function schedule(draw: () => void) {
  waiting.add(draw)
  clearTimeout(timer ?? undefined)
  timer = setTimeout(drawNext, settleDelay)
}

const settleDelay = 300
const size = 20
// The room around the picture, for strokes at its edges to show whole:
const margin = 2
</script>

<script setup lang="ts">
import { onBeforeUnmount, ref, useTemplateRef, watch } from 'vue'
import type { Item } from 'paper/hosted'
import { useElementVisibility } from '@vueuse/core'

// A small picture of an item, drawn when it is in view and again after the
// project changed.
const { item, version } = defineProps<{
  item: Item
  // Counts the project's changes:
  version: number
}>()

const element = useTemplateRef('element')
const canvas = useTemplateRef('canvas')
const isVisible = useElementVisibility(element)
const isDrawn = ref(false)

function draw() {
  const target = canvas.value
  const bounds = item.strokeBounds
  const length = Math.max(bounds.width, bounds.height)
  let hasPicture = false
  if (target && length > 0) {
    const pixels = size * devicePixelRatio
    // Not inserted, so it is no change of the project:
    const raster = item.rasterize({
      resolution: 72 * (pixels - 2 * margin * devicePixelRatio) / length,
      insert: false
    })
    const source = raster.canvas!
    const { width, height } = source
    // What is thinner than a pixel at this size has no picture:
    hasPicture = width > 0 && height > 0
    if (hasPicture) {
      target.width = target.height = pixels
      target
        .getContext('2d')!
        .drawImage(source, (pixels - width) / 2, (pixels - height) / 2)
    }
    raster.remove()
  }
  isDrawn.value = hasPicture
}

watch(
  [isVisible, () => version],
  () => {
    waiting.delete(draw)
    if (isVisible.value) {
      schedule(draw)
    }
  },
  { immediate: true }
)

onBeforeUnmount(() => waiting.delete(draw))
</script>

<style scoped>
.item-preview {
  display: flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
}

.drawn {
  border-radius: 3px;
  background: var(--sunken);
  outline: 1px solid var(--divider);
}

canvas {
  width: 100%;
  height: 100%;
}
</style>
