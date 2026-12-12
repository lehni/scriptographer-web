<template>
  <div ref="container" class="project-view">
    <!-- The artboard is the shell's, not an item of the project: -->
    <div class="artboard" :style="artboardStyle" />
    <canvas ref="canvas" />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, shallowRef, useTemplateRef } from 'vue'
import {
  useDebounceFn,
  useEventListener,
  useResizeObserver
} from '@vueuse/core'
import { Rectangle } from 'paper/hosted'
import { Project } from '../project/Project.ts'
import { serializeRoot } from '../project/records.ts'
import type { Root } from '../project/records.ts'
import type { Storage } from '../storage/Storage.ts'
import { scope } from '../scope.ts'
import { useZoomPan } from './useZoomPan.ts'

const { root, url, storage } = defineProps<{
  root?: Root
  url: string
  storage: Storage
}>()

const emit = defineEmits<{ load: [project: Project] }>()

// One artboard of a fixed size, until projects hold their own:
const artboard = new Rectangle(0, 0, 800, 600)

const container = useTemplateRef('container')
const canvas = useTemplateRef('canvas')
const zoomPan = shallowRef<ReturnType<typeof useZoomPan>>()
let project: Project

const artboardStyle = computed(() => ({
  width: `${artboard.width}px`,
  height: `${artboard.height}px`,
  transform: `matrix(${zoomPan.value?.matrix.value.join(',')})`
}))

onMounted(() => {
  const { clientWidth, clientHeight } = container.value!
  canvas.value!.width = clientWidth
  canvas.value!.height = clientHeight
  scope.activate()
  project = new Project(root, canvas.value!)
  project.on(
    'change',
    useDebounceFn(
      () => storage.write(url, serializeRoot(project.root)),
      500
    )
  )
  zoomPan.value = useZoomPan(project.view!, canvas.value!)
  zoomPan.value.fit(artboard)
  emit('load', project)
})

useResizeObserver(container, ([{ contentRect }]) => {
  project.view!.viewSize = [contentRect.width, contentRect.height]
})

useEventListener(document, 'keydown', (event: KeyboardEvent) => {
  // Fields undo their own text:
  const target = event.target as Element
  if (
    (event.metaKey || event.ctrlKey) &&
    event.key.toLowerCase() === 'z' &&
    !target.closest('input, textarea, [contenteditable]')
  ) {
    event.preventDefault()
    if (event.shiftKey) {
      project.redo()
    } else {
      project.undo()
    }
  }
})

async function importSVG(file: File) {
  scope.activate()
  project.importSVG(await file.text())
  project.commit('Import SVG')
}

function exportSVG() {
  const svg = project.exportSVG({ asString: true }) as string
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }))
  link.download = 'Untitled.svg'
  link.click()
  URL.revokeObjectURL(link.href)
}

defineExpose({ importSVG, exportSVG })
</script>

<style scoped>
.project-view {
  position: relative;
  overflow: hidden;
}

.artboard {
  position: absolute;
  transform-origin: 0 0;
  background: white;
  box-shadow: 0 0 0 1px var(--border);
}

canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  touch-action: none;
}
</style>
