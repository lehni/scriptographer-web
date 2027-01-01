<template>
  <section class="swatches-panel" @contextmenu.prevent="openMenu($event)">
    <div class="tiles">
      <button
        class="tile none"
        :class="{ active: current === null }"
        title="None"
        @click="apply(null, $event)"
      />
      <button
        v-for="{ paint, key, title, background } in paints"
        :key="key"
        class="tile"
        :class="{ active: paint === linked, shown: key === shown }"
        :style="{ background }"
        :title="title"
        @click="apply(paint, $event)"
        @contextmenu.prevent.stop="openMenu($event, key)"
      >
        <ItemPreview
          v-if="paint instanceof PatternDefinition"
          :item="paint.item"
          :version="version"
        />
      </button>
    </div>
    <!-- The swatch clicked last, whose changes show in all that uses it: -->
    <div v-if="shownPaint" class="row">
      <input
        v-if="shownPaint.color"
        :key="shownPaint.key"
        type="color"
        title="Color"
        :value="shownPaint.color"
        @input="setColor(getText($event))"
        @change="project.commit('Edit Swatch')"
      />
      <input
        class="name"
        title="Name"
        :value="shownPaint.name"
        :placeholder="shownPaint.title"
        @change="rename"
      />
      <input
        v-if="shownPaint.color"
        class="hex"
        title="Color code"
        :value="shownPaint.code"
        @change="setHex"
      />
    </div>
    <ContextMenu v-if="menu" :x="menu.x" :y="menu.y" @close="menu = null">
      <button
        v-if="menu.hasPaint"
        class="danger"
        :disabled="!canDelete"
        @click="remove"
      >
        Delete
      </button>
      <button :disabled="!unused.length" @click="deletePaints(project, unused)">
        Delete Unused
      </button>
    </ContextMenu>
  </section>
</template>

<script setup lang="ts">
import { computed, shallowRef } from 'vue'
import { PatternDefinition, SwatchDefinition } from 'paper/hosted'
import type { Color } from 'paper/hosted'
import type { Project } from '../project/Project.ts'
import { getStyle } from '../project/style.ts'
import {
  applyPaint,
  canApply,
  canCreateSwatch,
  canDeletePaint,
  createSwatch,
  deletePaints,
  getLinkedPaint,
  getPaintName,
  getPaints,
  getUnusedPaints
} from '../project/swatches.ts'
import type { Paint } from '../project/swatches.ts'
import ContextMenu from './ContextMenu.vue'
import { getText } from './dom.ts'
import ItemPreview from './ItemPreview.vue'
import { getBackground, parseHex } from './paints.ts'
import { useProjectState } from './useProjectState.ts'

const { project } = defineProps<{ project: Project }>()

const version = useProjectState(project)
// The swatch or pattern that the row at the bottom shows, by its key:
const shown = shallowRef<string | null>(null)
const menu = shallowRef<{ hasPaint: boolean; x: number; y: number } | null>(
  null
)

const paints = computed(() => {
  version.value
  return getPaints(project).map(paint => {
    const swatch = paint instanceof SwatchDefinition ? paint : null
    const color = swatch?.color?.toCss(true) ?? null
    const source = swatch?.color ?? swatch?.gradient
    return {
      paint,
      key: paint.key!,
      name: paint.name ?? '',
      title: getPaintName(paint),
      color,
      code: color?.slice(1).toUpperCase(),
      background: source ? getBackground(source) : undefined
    }
  })
})
const shownPaint = computed(() =>
  paints.value.find(({ key }) => key === shown.value)
)

// What the selection or new items have of the paint in front:
const current = computed(() => {
  version.value
  return getStyle(project, project.paintKey.value)
})
const linked = computed(() => getLinkedPaint(current.value))

const canCreate = computed(() => {
  version.value
  return canCreateSwatch(project, project.paintKey.value)
})
const canDelete = computed(
  () => !!shownPaint.value && canDeletePaint(project, shownPaint.value.paint)
)
const unused = computed(() => {
  version.value
  return getUnusedPaints(project)
})

function add() {
  shown.value = createSwatch(project, project.paintKey.value).key!
}

function remove() {
  deletePaints(project, [shownPaint.value!.paint])
}

defineExpose({ canCreate, canDelete, add, remove })

// Applies it to the paint in front, or with Alt to the other one:
function apply(paint: Paint | null, { altKey }: MouseEvent) {
  const isFill = project.paintKey.value === 'fillColor'
  shown.value = paint?.key ?? null
  if (!paint || canApply(project, paint)) {
    applyPaint(project, isFill === altKey ? 'strokeColor' : 'fillColor', paint)
  }
}

// Shows it without applying it:
function openMenu({ clientX: x, clientY: y }: MouseEvent, key?: string) {
  shown.value = key ?? shown.value
  menu.value = { hasPaint: !!key, x, y }
}

function setColor(color: string) {
  const swatch = shownPaint.value!.paint as SwatchDefinition
  swatch.color = color as unknown as Color
}

function setHex(event: Event) {
  const color = parseHex(getText(event))
  if (color) {
    setColor(color)
    project.commit('Edit Swatch')
  }
  ;(event.target as HTMLInputElement).value = shownPaint.value!.code!
}

function rename(event: Event) {
  project.library.rename(shown.value!, getText(event).trim())
  project.commit('Rename Swatch')
}
</script>

<style scoped>
.swatches-panel {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
}

.tiles {
  display: grid;
  flex: 1;
  grid-template-columns: repeat(auto-fill, 22px);
  align-content: start;
  gap: 4px;
  min-height: 0;
  padding: 6px 14px 10px;
  overflow: auto;
}

.tile {
  width: 22px;
  height: 22px;
  padding: 0;
  outline: 1px solid var(--edge);
  outline-offset: -1px;
}

.tile.shown {
  outline: 2px solid var(--muted);
}

/* The one that the selection or new items use: */
.tile.active {
  outline: 2px solid var(--accent);
}

.tile.none {
  background: linear-gradient(
      -45deg,
      transparent calc(50% - 0.75px),
      var(--bad) calc(50% - 0.75px),
      var(--bad) calc(50% + 0.75px),
      transparent calc(50% + 0.75px)
    )
    var(--field);
}

.row {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 14px;
  border-top: 1px solid var(--divider);
}

.name {
  flex: 1;
  min-width: 0;
}

.hex {
  width: 68px;
  font-family: var(--mono);
  font-size: 11px;
}
</style>
