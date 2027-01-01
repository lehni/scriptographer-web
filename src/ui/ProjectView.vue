<template>
  <div
    ref="container"
    class="project-view"
    :style="{ '--cursor': getCursor(cursor) }"
    @drop="onDrop"
  >
    <!-- The artboards are the shell's, not items of the project. A single one
    needs neither a name nor a mark: -->
    <div
      v-for="{ id, left, top, width, height } in artboards"
      :key="id"
      class="artboard"
      :class="{ active: artboards.length > 1 && id === sheets.active.id }"
      :style="{
        left: `${left}px`,
        top: `${top}px`,
        width: `${width}px`,
        height: `${height}px`
      }"
    />
    <canvas
      ref="canvas"
      @dblclick="onDoubleClick"
      @contextmenu.prevent="openMenu"
    />
    <template v-if="artboards.length > 1">
      <span
        v-for="{ id, name, left, top, width } in artboards"
        :key="id"
        :data-id="id"
        class="artboard-name"
        :class="{ active: id === sheets.active.id }"
        :style="{
          left: `${left}px`,
          top: `${top}px`,
          maxWidth: `${width}px`
        }"
      >
        {{ name }}
      </span>
    </template>
    <TransformBox
      v-if="selectsItems && selectionBox && zoomPan && !isCanvasPressed"
      :project="project"
      :key="selectionKey"
      :box="selectionBox"
      :matrix="zoomPan.matrix.value"
      @contextmenu.prevent="openMenu"
    />
    <FocusBar
      v-if="focusedPath.length"
      :project="project"
      :path="focusedPath"
    />
    <nav
      v-if="taskBarStyle"
      ref="taskBar"
      class="task-bar card"
      :style="taskBarStyle"
    >
      <button title="Duplicate (⌘D)" @click="duplicate(project)">
        <Icon name="duplicate" :size="13" /> Duplicate
      </button>
      <button
        v-if="canGroup(selection)"
        title="Group (⌘G)"
        @click="group(project)"
      >
        <Icon name="group" :size="13" /> Group
      </button>
      <button v-else title="Ungroup (⇧⌘G)" @click="ungroup(project)">
        <Icon name="ungroup" :size="13" /> Ungroup
      </button>
      <button
        class="icon"
        title="Bring to Front (⇧⌘])"
        @click="arrange(project, 'front')"
      >
        <Icon name="front" :size="15" />
      </button>
      <button class="icon" title="Lock" @click="lock(project)">
        <Icon name="lock" :size="15" />
      </button>
    </nav>
    <ContextMenu v-if="menu" :x="menu.x" :y="menu.y" @close="menu = null">
      <CommandGroups :groups="menuGroups" @choose="menu = null" />
    </ContextMenu>
  </div>
</template>

<script setup lang="ts">
import {
  computed,
  onBeforeUnmount,
  onMounted,
  ref,
  shallowRef,
  useTemplateRef,
  watch
} from 'vue'
import {
  useElementSize,
  useEventListener,
  useResizeObserver
} from '@vueuse/core'
import { Group, Matrix, Rectangle } from 'paper/hosted'
import type { Item } from 'paper/hosted'
import { Artboards, maxSide } from '../project/artboards.ts'
import { addDefaultSwatches } from '../project/swatches.ts'
import { placeSymbol, symbolType } from '../project/symbols.ts'
import {
  clipboardType,
  copyItems,
  pasteItems
} from '../project/clipboard.ts'
import {
  canEnter,
  checkFocus,
  enter,
  getFocusedPath,
  leave
} from '../project/focus.ts'
import {
  arrange,
  canGroup,
  copy,
  deleteSelection,
  duplicate,
  getBox,
  getSelection,
  getTarget,
  group,
  hasHidden,
  hasLocked,
  hide,
  lock,
  nudge,
  paste,
  resetBox,
  selectAll,
  selectAt,
  showAll,
  ungroup,
  unlockAll
} from '../project/edit.ts'
import { loadProject, serializeProject } from '../project/file.ts'
import { Project } from '../project/Project.ts'
import type { Storage } from '../storage/Storage.ts'
import { scope } from '../scope.ts'
import { getFileName } from '../scripts/useScripts.ts'
import FocusBar from './FocusBar.vue'
import CommandGroups from './CommandGroups.vue'
import { isEnabled, isPressed } from './CommandPalette.vue'
import type { Command } from './CommandPalette.vue'
import ContextMenu from './ContextMenu.vue'
import { downloadFile, isEditing, isMenuPress } from './dom.ts'
import { getCursor } from './cursors.ts'
import Icon from './Icon.vue'
import TransformBox from './TransformBox.vue'
import { useZoomPan } from './useZoomPan.ts'

const {
  file,
  url,
  storage,
  cursor = null,
  selectsItems = false,
  selectsPoints = false
} = defineProps<{
  // The project's file, if it has one yet:
  file?: Uint8Array
  url: string
  storage: Storage
  // The cursor that the picked tool asks for:
  cursor?: string | null
  // Whether the picked tool works on whole items, whose selection then shows
  // its box, to scale and rotate it, and which a double-click goes into:
  selectsItems?: boolean
  // Whether the picked tool works on points, for Select All to select them:
  selectsPoints?: boolean
}>()

const emit = defineEmits<{ load: [project: Project] }>()

const container = useTemplateRef('container')
const canvas = useTemplateRef('canvas')
const zoomPan = shallowRef<ReturnType<typeof useZoomPan>>()
let project: Project

// The project's, once it is there:
const sheets = shallowRef(new Artboards())
const artboard = computed(() => new Rectangle(sheets.value.active.bounds))

// The artboards where zoom and pan have taken them:
const artboards = computed(() => {
  const [scale, , , , x, y] = zoomPan.value?.matrix.value ?? [1, 0, 0, 1, 0, 0]
  return sheets.value.list.map(({ id, name, bounds }) => ({
    id,
    name,
    left: bounds.x * scale + x,
    top: bounds.y * scale + y,
    width: bounds.width * scale,
    height: bounds.height * scale
  }))
})

// Counts the project's changes, for the task bar to follow the selection:
const version = shallowRef(0)
// While the pointer is down in the view, the task bar is out of the way,
// and while a tool works on the canvas, so is the box of the selection:
const pressed = shallowRef<EventTarget | null>(null)
const isCanvasPressed = computed(() => pressed.value === canvas.value)

// Presses that open the context menu are not for the tools or the box:
useEventListener(
  container,
  'pointerdown',
  (event: PointerEvent) => {
    if (isMenuPress(event)) {
      event.stopPropagation()
    }
  },
  { capture: true }
)

useEventListener(container, 'pointerdown', ({ target }: PointerEvent) => {
  // The task bar stays for its own buttons:
  if (!(target as Element).closest('.task-bar')) {
    pressed.value = target
  }
})
useEventListener(
  window,
  ['pointerup', 'pointercancel'],
  () => (pressed.value = null)
)

const selection = computed(() => {
  version.value
  return project ? getSelection(project) : []
})

// The group or symbol being edited, after those around it:
const focusedPath = computed(() => {
  version.value
  return project ? getFocusedPath(project) : []
})

// The box of the selection, which keeps how it was rotated:
const selectionBox = computed(() => getBox(selection.value))

// Another selection gets a box of its own, with its reference point back in
// the middle:
const selectionKey = computed(() => selection.value.map(({ id }) => id).join())

// Where the task bar shows, below the box of the selection, however it is
// turned, but within the view. It follows where zoom and pan have taken the
// view, which a slow project draws a little later.
const { width: viewWidth } = useElementSize(container)
const { width: taskBarWidth } = useElementSize(
  useTemplateRef('taskBar'),
  undefined,
  { box: 'border-box' }
)
const taskBarStyle = computed(() => {
  const box = selectionBox.value
  const matrix = zoomPan.value?.matrix.value
  if (box && matrix && !pressed.value) {
    const { center, topLeft, topRight, bottomLeft, bottomRight } = box.bounds
    const [{ x }, ...corners] = [
      center,
      topLeft,
      topRight,
      bottomLeft,
      bottomRight
    ].map(point => new Matrix(matrix).rotate(box.angle).transform(point))
    const bottom = Math.max(...corners.map(({ y }) => y))
    const half = taskBarWidth.value / 2 + 8
    const left = Math.min(Math.max(x, half), viewWidth.value - half)
    return { left: `${left}px`, top: `${bottom + 12}px` }
  }
  return null
})

onMounted(() => {
  const { clientWidth, clientHeight } = container.value!
  canvas.value!.width = clientWidth
  canvas.value!.height = clientHeight
  scope.activate()
  // Canvas where the browser has no WebGPU:
  project = new Project(canvas.value!, { renderer: 'webgpu, canvas' })
  if (file) {
    loadProject(project, file)
  } else {
    addDefaultSwatches(project)
    project.adopt()
  }
  sheets.value = project.sheets
  // Follows the file when that is renamed:
  watch(
    () => getFileName(url),
    name => (project.name = name),
    { immediate: true }
  )
  project.on('commit', saveLater)
  project.on('commit', () => {
    version.value++
    checkFocus(project)
  })
  zoomPan.value = useZoomPan(project.view!, canvas.value!)
  // Before the tools get the press, and after the pan, which claims its own:
  useEventListener(
    canvas,
    'pointerdown',
    (event: PointerEvent) => {
      if (event.isPrimary && event.button === 0 && !event.defaultPrevented) {
        // A field being edited applies to what was active and selected when
        // that was typed, but only loses its focus after this event:
        const { activeElement } = document
        if (isEditing(activeElement)) {
          ;(activeElement as HTMLElement).blur()
        }
        activateAt(event)
      }
    },
    { capture: true }
  )
  // For what shows of the project as it opens, such as its selection:
  version.value++
  fitAll()
  emit('load', project)
})

useResizeObserver(container, ([{ contentRect }]) => {
  project.view!.viewSize = [contentRect.width, contentRect.height]
})

// The commands of the view, for the command palette, with the keys that run
// them, see isPressed():
// Most commands need a selection to work on:
const hasSelection = () => getSelection(project).length > 0

// The group or placed symbol that is selected alone, if it can be entered:
function getEnterable() {
  const [item, ...others] = getSelection(project)
  return item && !others.length && canEnter(item) ? item : null
}

// The tool has selected what was clicked, or nothing outside of all items:
function onDoubleClick({ shiftKey }: MouseEvent) {
  if (selectsItems && !shiftKey) {
    const item = getEnterable()
    if (item || project.focusedGroup && !getSelection(project).length) {
      enter(project, item)
    }
  }
}

const menus = {
  edit: [
    [
      {
        label: 'Undo',
        icon: 'undo',
        keys: '⌘Z',
        isHistory: true,
        isEnabled: () => !!project.history.undoLabel,
        run: () => project.undo()
      },
      {
        label: 'Redo',
        icon: 'redo',
        keys: '⇧⌘Z',
        isHistory: true,
        isEnabled: () => !!project.history.redoLabel,
        run: () => project.redo()
      }
    ],
    [
      {
        label: 'Select All',
        icon: 'selectAll',
        keys: '⌘A',
        run: () => selectAll(project, { points: selectsPoints })
      },
      {
        label: 'Deselect',
        icon: 'close',
        keys: '⎋',
        isEnabled: () => project.selectedItems.length > 0,
        run: () => {
          project.deselectAll()
          project.commit('Deselect')
        }
      }
    ],
    [
      {
        label: 'Delete',
        icon: 'delete',
        keys: '⌫',
        isEnabled: hasSelection,
        run: () => deleteSelection(project)
      },
      {
        label: 'Duplicate',
        icon: 'duplicate',
        keys: '⌘D',
        isEnabled: hasSelection,
        run: () => duplicate(project)
      }
    ]
  ],
  object: [
    [
      {
        label: 'Group',
        icon: 'group',
        keys: '⌘G',
        isEnabled: () => canGroup(getSelection(project)),
        run: () => group(project)
      },
      {
        label: 'Ungroup',
        icon: 'ungroup',
        keys: '⇧⌘G',
        isEnabled: () =>
          getSelection(project).some(item => item instanceof Group),
        run: () => ungroup(project)
      },
      {
        label: 'Edit Contents',
        icon: 'pen',
        isEnabled: () => !!getEnterable(),
        run: () => enter(project, getEnterable())
      },
      {
        label: 'Stop Editing Contents',
        icon: 'close',
        keys: '⎋',
        isEnabled: () => !!project.focusedGroup,
        run: () => leave(project)
      }
    ],
    [
      {
        label: 'Bring Forward',
        icon: 'forward',
        keys: '⌘]',
        isEnabled: hasSelection,
        run: () => arrange(project, 'forward')
      },
      {
        label: 'Bring to Front',
        icon: 'front',
        keys: '⇧⌘]',
        isEnabled: hasSelection,
        run: () => arrange(project, 'front')
      },
      {
        label: 'Send Backward',
        icon: 'backward',
        keys: '⌘[',
        isEnabled: hasSelection,
        run: () => arrange(project, 'backward')
      },
      {
        label: 'Send to Back',
        icon: 'back',
        keys: '⇧⌘[',
        isEnabled: hasSelection,
        run: () => arrange(project, 'back')
      }
    ],
    [
      {
        label: 'Lock',
        icon: 'lock',
        keys: '⌘2',
        isEnabled: hasSelection,
        run: () => lock(project)
      },
      {
        label: 'Unlock All',
        icon: 'unlock',
        keys: '⌥⌘2',
        isEnabled: () => hasLocked(project),
        run: () => unlockAll(project)
      },
      {
        label: 'Hide',
        icon: 'hidden',
        isEnabled: hasSelection,
        run: () => hide(project)
      },
      {
        label: 'Show All',
        icon: 'eye',
        isEnabled: () => hasHidden(project),
        run: () => showAll(project)
      },
      {
        label: 'Reset Bounding Box',
        icon: 'shape',
        isEnabled: () =>
          getSelection(project).some(({ data }) => data.boxRotation),
        run: () => resetBox(project)
      }
    ]
  ],
  view: [
    [
      { label: 'Zoom to Fit', icon: 'zoom', keys: '⇧1', run: fit },
      { label: 'Fit All', icon: 'zoom', keys: '⌥⌘0', run: fitAll },
      {
        label: 'Actual Size',
        icon: 'zoom',
        keys: '⇧0',
        run: () => zoomPan.value!.zoomTo(1)
      }
    ]
  ]
} satisfies Record<string, Command[][]>

const commands: Command[] = Object.values(menus).flat(2)

// The context menu, at a point of the window:
const menu = shallowRef<{ x: number; y: number } | null>(null)

// What can be done with the selection, or with the view without one. Unlike
// the app's menus, it leaves out what doesn't apply:
const menuGroups = computed(() => {
  version.value
  const { edit, object, view } = menus
  const [history, selection, items] = edit
  const groups: Command[][] = hasSelection()
    ? [history, items, ...object]
    : [history, selection, ...object, ...view]
  return groups
    .map(commands => commands.filter(isEnabled))
    .filter(commands => commands.length > 0)
})

function openMenu({ clientX, clientY }: MouseEvent) {
  // Not in the middle of a drag:
  if (!pressed.value) {
    const { left, top } = canvas.value!.getBoundingClientRect()
    selectAt(
      project,
      project.view!.viewToProject([clientX - left, clientY - top])
    )
    menu.value = { x: clientX, y: clientY }
  }
}

// On the window, after the tool: a key that its handler claims, with
// preventDefault(), is not the shell's.
useEventListener(window, 'keydown', (event: KeyboardEvent) => {
  // Fields keep their own keys:
  if (!event.defaultPrevented && !isEditing(event.target)) {
    const isCommand = event.metaKey || event.ctrlKey
    const step = event.shiftKey ? 10 : 1
    const arrows: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step]
    }
    // Not all commands have keys. Escape has two: inside a group it leaves
    // that, which also deselects.
    const pressed = commands.filter(
      ({ keys }) => keys && isPressed(keys, event)
    )
    const command = (
      pressed.findLast(({ isEnabled }) => isEnabled?.()) ??
      pressed[0]
    )
    if (command) {
      event.preventDefault()
      command.run()
    } else if (event.key in arrows && !isCommand) {
      event.preventDefault()
      nudge(project, arrows[event.key])
    } else if (
      isCommand &&
      !event.shiftKey &&
      !event.altKey &&
      event.code === 'Digit0'
    ) {
      event.preventDefault()
      fit()
    } else if (!event.altKey && (event.key === '+' || event.key === '=')) {
      if (isCommand) {
        event.preventDefault()
      }
      zoomStep(1)
    } else if (!event.altKey && event.key === '-') {
      if (isCommand) {
        event.preventDefault()
      }
      zoomStep(-1)
    }
  }
})

// Places a symbol that is dragged here from its panel:
function onDrop({ dataTransfer, clientX, clientY }: DragEvent) {
  const key = dataTransfer!.getData(symbolType)
  const symbol = project.definitions.symbols.find(it => it.key === key)
  if (symbol) {
    const { left, top } = canvas.value!.getBoundingClientRect()
    placeSymbol(
      project,
      symbol,
      project.view!.viewToProject([clientX - left, clientY - top])
    )
  }
}

// The clipboard holds the selection as it is, and as SVG for other apps:
useEventListener(document, 'copy', (event: ClipboardEvent) => onCopy(event))
useEventListener(document, 'cut', (event: ClipboardEvent) => {
  if (onCopy(event)) {
    deleteSelection(project)
  }
})
useEventListener(document, 'paste', (event: ClipboardEvent) => {
  const items = event.clipboardData!.getData(clipboardType)
  const text = event.clipboardData!.getData('text/plain')
  const isSVG = /^\s*<svg[\s>]/.test(text)
  if (!isEditing(event.target) && (items || isSVG)) {
    event.preventDefault()
    try {
      pasteItems(project, items)
    } catch {
      // From another app, or a tab with a newer version of this one:
      if (isSVG) {
        paste(project, text)
      }
    }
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
    event.clipboardData!.setData(clipboardType, copyItems(project))
  }
  return !!svg
}

// Saves at most every 500 ms:
let saveTimer: ReturnType<typeof setTimeout> | null = null
let hasChanged = false
let saving = Promise.resolve()
// Whether the last save failed, and what changed is only here:
const isUnsaved = ref(false)

function saveLater() {
  hasChanged = true
  saveTimer ??= setTimeout(
    // The shell shows that it failed. The next change tries again:
    () => save().catch(error => console.error(error)),
    500
  )
}

function save() {
  discard()
  saving = storage.write(url, serializeProject(project)).then(
    () => {
      isUnsaved.value = false
    },
    error => {
      hasChanged = isUnsaved.value = true
      throw error
    }
  )
  return saving
}

// Before the project closes or goes, so nothing waits:
function flush() {
  return hasChanged ? save() : saving
}

// Drops the save that waits, if any:
function discard() {
  clearTimeout(saveTimer!)
  saveTimer = null
  hasChanged = false
}

onBeforeUnmount(discard)

// Activates the artboard whose name is pressed, the upper one where they
// overlap, or else the one at the point. The names leave the press to the
// canvas, to draw and pan across them.
function activateAt({ clientX, clientY, offsetX, offsetY }: PointerEvent) {
  const names = container.value!.querySelectorAll<HTMLElement>('.artboard-name')
  const name = [...names].findLast(element => {
    const { left, top, right, bottom } = element.getBoundingClientRect()
    return (
      clientX >= left &&
      clientX <= right &&
      clientY >= top &&
      clientY <= bottom
    )
  })
  if (name) {
    sheets.value.activate(+name.dataset.id!)
  } else {
    sheets.value.activateAt(project.view!.viewToProject([offsetX, offsetY]))
  }
}

function fit() {
  zoomPan.value!.fit(artboard.value)
}

function fitAll() {
  const [first, ...others] = project.sheets.list.map(
    ({ bounds }) => new Rectangle(bounds)
  )
  zoomPan.value!.fit(others.reduce((all, bounds) => all.unite(bounds), first))
}

function zoomStep(direction: 1 | -1) {
  zoomPan.value!.step(direction)
}

async function importSVG(file: File) {
  scope.activate()
  getTarget(project).addChild(
    project.importSvg(await file.text(), { insert: false }) as Item
  )
  project.commit('Import SVG')
}

// Both show the active artboard, unless another part of the project is asked
// for:
function getSVG(bounds = artboard.value) {
  return project.exportDocument({ asString: true, bounds }) as string
}

// With several artboards, files are named after the one that they show, too:
function getExportName(extension: string) {
  const { list, active } = project.sheets
  const names = [getFileName(url), ...(list.length > 1 ? [active.name] : [])]
  return `${names.join(' – ')}.${extension}`
}

function exportSVG() {
  downloadFile(
    new Blob([getSVG()], { type: 'image/svg+xml' }),
    getExportName('svg')
  )
}

// At the given scale, or the largest one below that browsers can do.
async function getPNG(scale: number, bounds = artboard.value) {
  const { width, height } = bounds
  const factor = Math.min(scale, maxSide / Math.max(width, height))
  const image = new Image()
  image.src = URL.createObjectURL(
    new Blob([getSVG(bounds)], { type: 'image/svg+xml' })
  )
  await image.decode()
  URL.revokeObjectURL(image.src)
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(width * factor, 1)
  canvas.height = Math.max(height * factor, 1)
  const context = canvas.getContext('2d')!
  context.fillStyle = 'white'
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.drawImage(image, 0, 0, canvas.width, canvas.height)
  return new Promise<Blob>(resolve =>
    canvas.toBlob(blob => resolve(blob!), 'image/png')
  )
}

// At twice the size, for screens that have twice the pixels:
async function exportPNG() {
  downloadFile(await getPNG(2), getExportName('png'))
}

const zoom = computed(() => zoomPan.value?.zoom.value ?? 1)

defineExpose({
  artboard,
  menus,
  commands,
  importSVG,
  getSVG,
  exportSVG,
  getPNG,
  exportPNG,
  fit,
  zoom,
  zoomStep,
  isUnsaved,
  save,
  flush,
  discard
})
</script>

<style scoped>
.project-view {
  position: relative;
  overflow: hidden;
  background: var(--canvas);
}

.artboard {
  position: absolute;
  background: white;
  box-shadow: 0 0 0 1px rgb(0 0 0 / 0.12);
}

.artboard.active {
  box-shadow: 0 0 0 1px var(--muted);
}

/* Above the top left corner, at the same size for each zoom: */
.artboard-name {
  position: absolute;
  padding-right: 4px;
  transform: translateY(-100%);
  overflow: hidden;
  color: var(--label);
  font-size: 11px;
  line-height: 20px;
  text-overflow: ellipsis;
  white-space: nowrap;
  pointer-events: none;
  user-select: none;
}

.artboard-name.active {
  color: var(--text);
}

.task-bar {
  position: absolute;
  display: flex;
  gap: 4px;
  padding: 4px;
  transform: translateX(-50%);
}

.task-bar button {
  height: 26px;
}

.task-bar button:not(.icon) {
  border: 1px solid var(--divider);
}

.task-bar .icon {
  color: var(--muted);
}

canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  /* Under the cursors that the tools and the view set on it themselves: */
  cursor: var(--cursor);
  touch-action: none;
}
</style>
