<template>
  <div ref="container" class="project-view">
    <!-- The artboard is the shell's, not an item of the project: -->
    <div class="artboard" :style="artboardStyle" />
    <canvas ref="canvas" />
    <div v-if="zoomPan" class="zoom card">
      <button class="icon" title="Zoom out (−)" @click="zoomBy(0.5)">−</button>
      <button title="Zoom to fit (⇧1)" @click="fit">
        {{ Math.round(zoomPan.zoom.value * 100) }}%
      </button>
      <button class="icon" title="Zoom in (+)" @click="zoomBy(2)">+</button>
    </div>
  </div>
</template>

<script setup lang="ts">
import {
  computed,
  onBeforeUnmount,
  onMounted,
  shallowRef,
  useTemplateRef
} from 'vue'
import {
  useEventListener,
  useResizeObserver
} from '@vueuse/core'
import { Rectangle } from 'paper/hosted'
import {
  arrange,
  copy,
  deleteSelection,
  duplicate,
  group,
  nudge,
  paste,
  selectAll,
  ungroup
} from '../project/edit.ts'
import { Project } from '../project/Project.ts'
import { serializeRoot } from '../project/records.ts'
import type { Root } from '../project/records.ts'
import type { Storage } from '../storage/Storage.ts'
import { scope } from '../scope.ts'
import { getFileName } from '../scripts/useScripts.ts'
import type { Command } from './CommandPalette.vue'
import { downloadFile, isEditing } from './dom.ts'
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
  project.on('change', saveLater)
  zoomPan.value = useZoomPan(project.view!, canvas.value!)
  fit()
  emit('load', project)
})

useResizeObserver(container, ([{ contentRect }]) => {
  project.view!.viewSize = [contentRect.width, contentRect.height]
})

// The commands of the view, for the command palette, with the keys that run
// them, see isPressed():
const commands: Command[] = [
  { label: 'Undo', icon: 'undo', keys: '⌘Z', run: () => project.undo() },
  { label: 'Redo', icon: 'redo', keys: '⇧⌘Z', run: () => project.redo() },
  {
    label: 'Select All',
    icon: 'selectAll',
    keys: '⌘A',
    run: () => selectAll(project)
  },
  {
    label: 'Deselect',
    icon: 'close',
    keys: '⎋',
    run: () => {
      project.deselectAll()
      project.commit('Deselect')
    }
  },
  {
    label: 'Delete',
    icon: 'delete',
    keys: '⌫',
    run: () => deleteSelection(project)
  },
  {
    label: 'Duplicate',
    icon: 'duplicate',
    keys: '⌘D',
    run: () => duplicate(project)
  },
  { label: 'Group', icon: 'group', keys: '⌘G', run: () => group(project) },
  {
    label: 'Ungroup',
    icon: 'ungroup',
    keys: '⇧⌘G',
    run: () => ungroup(project)
  },
  {
    label: 'Bring Forward',
    icon: 'forward',
    keys: '⌘]',
    run: () => arrange(project, 'forward')
  },
  {
    label: 'Bring to Front',
    icon: 'front',
    keys: '⇧⌘]',
    run: () => arrange(project, 'front')
  },
  {
    label: 'Send Backward',
    icon: 'backward',
    keys: '⌘[',
    run: () => arrange(project, 'backward')
  },
  {
    label: 'Send to Back',
    icon: 'back',
    keys: '⇧⌘[',
    run: () => arrange(project, 'back')
  },
  { label: 'Zoom to Fit', icon: 'zoom', keys: '⇧1', run: fit },
  {
    label: 'Actual Size',
    icon: 'zoom',
    keys: '⇧0',
    run: () => zoomPan.value!.zoomTo(1)
  }
]

useEventListener(document, 'keydown', (event: KeyboardEvent) => {
  // Fields keep their own keys:
  if (!isEditing(event.target)) {
    const isCommand = event.metaKey || event.ctrlKey
    const step = event.shiftKey ? 10 : 1
    const arrows: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step]
    }
    const command = commands.find(({ keys }) => isPressed(keys!, event))
    if (command) {
      event.preventDefault()
      command.run()
    } else if (event.key in arrows && !isCommand) {
      event.preventDefault()
      nudge(project, arrows[event.key])
    } else if (!isCommand && (event.key === '+' || event.key === '=')) {
      zoomBy(2)
    } else if (!isCommand && event.key === '-') {
      zoomBy(0.5)
    }
  }
})

// The clipboard holds the selection as SVG, also for other apps:
useEventListener(document, 'copy', (event: ClipboardEvent) => onCopy(event))
useEventListener(document, 'cut', (event: ClipboardEvent) => {
  if (onCopy(event)) {
    deleteSelection(project)
  }
})
useEventListener(document, 'paste', (event: ClipboardEvent) => {
  const text = event.clipboardData!.getData('text/plain')
  if (!isEditing(event.target) && /^\s*<svg[\s>]/.test(text)) {
    event.preventDefault()
    paste(project, text)
  }
})

// Text that is selected, as in the console, is copied as text:
function onCopy(event: ClipboardEvent) {
  const isText = (
    isEditing(event.target) ||
    !document.getSelection()!.isCollapsed
  )
  const svg = isText ? null : copy(project)
  if (svg) {
    event.preventDefault()
    event.clipboardData!.setData('text/plain', svg)
    event.clipboardData!.setData('image/svg+xml', svg)
  }
  return !!svg
}

// Saves at most every 500 ms, also while an animation changes the project:
let saveTimer: ReturnType<typeof setTimeout> | null = null

function saveLater() {
  saveTimer ??= setTimeout(save, 500)
}

// Also before the project closes, moves or goes, so nothing waits:
function save() {
  clearTimeout(saveTimer!)
  saveTimer = null
  return storage.write(url, serializeRoot(project.root))
}

onBeforeUnmount(() => clearTimeout(saveTimer!))

function fit() {
  zoomPan.value!.fit(artboard)
}

function zoomBy(factor: number) {
  zoomPan.value!.zoomTo(zoomPan.value!.zoom.value * factor)
}

async function importSVG(file: File) {
  scope.activate()
  project.importSVG(await file.text())
  project.commit('Import SVG')
}

// Both export the artboard, as it shows:
function getSVG() {
  return project.exportSVG({ asString: true, bounds: artboard }) as string
}

function exportSVG() {
  downloadFile(
    new Blob([getSVG()], { type: 'image/svg+xml' }),
    `${getFileName(url)}.svg`
  )
}

// At twice the size, for screens that have twice the pixels:
async function exportPNG(scale = 2) {
  const image = new Image()
  image.src = URL.createObjectURL(
    new Blob([getSVG()], { type: 'image/svg+xml' })
  )
  await image.decode()
  URL.revokeObjectURL(image.src)
  const canvas = document.createElement('canvas')
  canvas.width = artboard.width * scale
  canvas.height = artboard.height * scale
  const context = canvas.getContext('2d')!
  context.fillStyle = 'white'
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.drawImage(image, 0, 0, canvas.width, canvas.height)
  const blob = await new Promise<Blob>(resolve =>
    canvas.toBlob(blob => resolve(blob!), 'image/png')
  )
  downloadFile(blob, `${getFileName(url)}.png`)
}

defineExpose({ commands, importSVG, exportSVG, exportPNG, fit, save })

// Whether the keys of a command, as the palette shows them, are pressed.
// Digits go by their place, since shift changes what they type:
function isPressed(keys: string, event: KeyboardEvent) {
  const key = keys.replace(/[⇧⌘]/g, '')
  return (
    keys.includes('⇧') === event.shiftKey &&
    keys.includes('⌘') === (event.metaKey || event.ctrlKey) && (
      /\d/.test(key)
        ? event.code === `Digit${key}`
        : (keyNames[key] ?? [key.toLowerCase()]).includes(
            event.key.toLowerCase()
          )
    )
  )
}

const keyNames: Record<string, string[]> = {
  '⌫': ['backspace', 'delete'],
  '⎋': ['escape']
}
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
  box-shadow:
    0 1px 3px rgb(0 0 0 / 0.08),
    0 8px 30px rgb(0 0 0 / 0.06);
}

.zoom {
  position: absolute;
  right: 12px;
  bottom: 12px;
  display: flex;
  padding: 3px;
  font-variant-numeric: tabular-nums;
}

.zoom button {
  height: 28px;
}

.zoom button:not(.icon) {
  min-width: 52px;
}

.zoom .icon {
  width: 28px;
  font-size: 15px;
}

canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  touch-action: none;
}
</style>
