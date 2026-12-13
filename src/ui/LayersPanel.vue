<template>
  <section class="layers-panel">
    <ul>
      <template
        v-for="row in rows"
        :key="`${row.item.id}${row.more ? '+' : ''}`"
      >
        <li
          v-if="row.more"
          class="item more"
          :style="{ paddingLeft: `${8 + row.depth * 16}px` }"
        >
          {{ row.more }} more
        </li>
        <li
          v-else
          :class="[
            row.item instanceof Layer ? 'layer' : 'item',
            {
              active: row.item === project.activeLayer,
              selected: !(row.item instanceof Layer) && row.item.selected,
              [`drop-${dropAt}`]: row.item === dropTarget
            }
          ]"
          :style="{ paddingLeft: `${8 + row.depth * 16}px` }"
          :draggable="!(row.item instanceof Layer) && renaming !== row.item"
          @click="onClick(row.item, $event)"
          @dragstart="dragged = [row.item]"
          @dragover.prevent="onDragOver(row.item, $event)"
          @dragleave="dropTarget = null"
          @drop.prevent="onDrop"
          @dragend="stopDrag"
        >
          <button
            v-if="row.canOpen"
            class="disclosure"
            :class="{ open: row.isOpen }"
            :title="row.isOpen ? 'Collapse' : 'Expand'"
            @click.stop="open.set(row.item.id, !row.isOpen)"
          >
            <Icon name="chevron" :size="12" />
          </button>
          <span v-else class="disclosure" />
          <ItemPreview :item="row.item" :version="version">
            <Icon :name="getIcon(row.item)" class="kind" />
          </ItemPreview>
          <input
            v-if="renaming === row.item"
            class="name"
            :value="getName(row.item)"
            @vue:mounted="({ el }: { el: HTMLInputElement }) => el.select()"
            @click.stop
            @keydown.enter="($event.target as HTMLInputElement).blur()"
            @keydown.escape="renaming = null"
            @blur="rename(row.item, $event)"
          />
          <span v-else class="name" @dblclick.stop="renaming = row.item">
            {{ getName(row.item) }}
          </span>
          <!-- Marks layers and groups with selected items, which it moves
          when dragged to another: -->
          <span
            v-if="row.canOpen && getSelectionIn(project, row.item).length"
            class="selection"
            title="Drag to move the selected items"
            draggable="true"
            @dragstart.stop="dragged = getSelectionIn(project, row.item)"
          />
          <ItemToggles :item="row.item" @toggle="toggle" />
        </li>
      </template>
    </ul>
  </section>
</template>

<script setup lang="ts">
import { computed, defineComponent, h, reactive, shallowRef } from 'vue'
import { Group, Layer } from 'paper/hosted'
import type { Item } from 'paper/hosted'
import { getSelectionIn, moveItems, toggleLock } from '../project/edit.ts'
import type { Project } from '../project/Project.ts'
import Icon from './Icon.vue'
import ItemPreview from './ItemPreview.vue'
import type { Name } from './Icon.vue'
import { useProjectState } from './useProjectState.ts'

const { project } = defineProps<{ project: Project }>()

// What people call the kinds of items:
const names: Record<string, string> = {
  PointText: 'Text',
  CompoundPath: 'Compound Path',
  Raster: 'Image',
  SymbolItem: 'Symbol'
}

// A row of an item, or of how many more items its container holds:
type Row = {
  item: Item
  depth: number
  canOpen?: boolean
  isOpen?: boolean
  more?: number
}

// Long layers and groups show their first items:
const maxItems = 200
const version = useProjectState(project)
// Which layers and groups show their items, by id: layers do by default.
const open = reactive(new Map<number, boolean>())
const renaming = shallowRef<Item | null>(null)
const dragged = shallowRef<Item[]>([])
const dropTarget = shallowRef<Item | null>(null)
const dropAt = shallowRef<'above' | 'below' | 'into'>('above')

// The layers and their items as rows, from the top down:
const rows = computed(() => {
  version.value
  const rows: Row[] = []
  const add = (item: Item, depth: number) => {
    // Layers and groups open, unless they are empty:
    const canOpen = (
      (item instanceof Layer || item instanceof Group) &&
      item.children!.length > 0
    )
    const isOpen = canOpen && (open.get(item.id) ?? item instanceof Layer)
    rows.push({ item, depth, canOpen, isOpen })
    if (isOpen) {
      const { children } = item
      for (const child of [...children!].reverse().slice(0, maxItems)) {
        add(child, depth + 1)
      }
      if (children!.length > maxItems) {
        rows.push({ item, depth: depth + 1, more: children!.length - maxItems })
      }
    }
  }
  for (const layer of [...project.layers].reverse()) {
    add(layer, 0)
  }
  return rows
})

// The eye and the lock, shown on hover and while they're set:
const ItemToggles = defineComponent({
  props: { item: { type: Object, required: true } },
  emits: ['toggle'],
  setup(props, { emit }) {
    return () => {
      const item = props.item as Item
      return h('span', { class: 'toggles' }, [
        h(
          'button',
          {
            class: ['icon', 'toggle', { set: item.locked }],
            title: item.locked ? 'Unlock' : 'Lock',
            onClick: (event: Event) => {
              event.stopPropagation()
              emit('toggle', item, 'locked')
            }
          },
          h(Icon, { name: item.locked ? 'lock' : 'unlock', size: 14 })
        ),
        h(
          'button',
          {
            class: ['icon', 'toggle', { set: !item.visible }],
            title: item.visible ? 'Hide' : 'Show',
            onClick: (event: Event) => {
              event.stopPropagation()
              emit('toggle', item, 'visible')
            }
          },
          h(Icon, { name: item.visible ? 'eye' : 'hidden', size: 14 })
        )
      ])
    }
  }
})

function getName(item: Item) {
  return item.name || names[item.className] || item.className
}

function getIcon(item: Item): Name {
  return (
    (
      {
        Layer: 'layer',
        Group: 'group',
        CompoundPath: 'path',
        Path: 'path',
        Shape: 'shape',
        PointText: 'text',
        Raster: 'image'
      } as Record<string, Name>
    )[item.className] ?? 'shape'
  )
}

function toggle(item: Item, key: 'visible' | 'locked') {
  if (key === 'locked') {
    toggleLock(project, item)
  } else {
    item.visible = !item.visible
    project.commit('Visibility')
  }
}

function onClick(item: Item, event: MouseEvent) {
  if (item instanceof Layer) {
    item.activate()
    version.value++
  } else if (!isLocked(item)) {
    if (!event.shiftKey) {
      project.deselectAll()
    }
    item.selected = !item.selected || !event.shiftKey
    project.commit('Select')
    version.value++
  }
}

// Items are locked by their layers and groups as well:
function isLocked(item: Item): boolean {
  return item.locked || !!item.parent && isLocked(item.parent)
}

function rename(item: Item, event: Event) {
  if (renaming.value === item) {
    renaming.value = null
    const name = (event.target as HTMLInputElement).value.trim()
    if (name !== getName(item)) {
      item.name = name || null
      project.commit('Rename')
    }
  }
}

// Items drop above or below others, and into layers and groups, at their
// top:
function onDragOver(target: Item, event: DragEvent) {
  const items = dragged.value
  if (
    items.length &&
    items.every(item => target !== item && !target.isDescendant(item))
  ) {
    const { top, height } = (
      event.currentTarget as Element
    ).getBoundingClientRect()
    const y = (event.clientY - top) / height
    // Into layers, and into open groups from their lower half, since below
    // their row come their items:
    const at =
      (
        target instanceof Layer ||
        target instanceof Group && open.get(target.id) && y > 0.5
      )
        ? 'into'
        : y < 0.5
          ? 'above'
          : 'below'
    // Nothing goes into what is locked:
    const container = at === 'into' ? target : target.parent!
    if (!container.locked) {
      dropAt.value = at
      dropTarget.value = target
    }
  }
}

function onDrop() {
  const target = dropTarget.value
  if (dragged.value.length && target) {
    moveItems(project, dragged.value, target, dropAt.value)
  }
  stopDrag()
}

function stopDrag() {
  dragged.value = []
  dropTarget.value = null
}
</script>

<style scoped>
.layers-panel {
  display: flex;
  flex-direction: column;
  min-height: 0;
}

ul {
  flex: 1;
  margin: 0;
  padding: 2px 8px 8px;
  overflow: auto;
  list-style: none;
}

li {
  display: flex;
  align-items: center;
  gap: 6px;
  height: 30px;
  padding: 0 4px 0 10px;
  border-radius: var(--radius);
  cursor: default;
}

li:hover {
  background: var(--control);
}

.layer {
  font-weight: 600;
}

.layer.active .kind {
  color: var(--accent);
}

.item.selected {
  background: var(--selected);
}

.disclosure {
  flex: none;
  width: 14px;
  height: 20px;
  margin-left: -6px;
  padding: 0;
  color: var(--muted);
  transition: transform 0.1s;
}

.disclosure.open {
  transform: rotate(90deg);
}

input.name {
  min-width: 0;
  height: 22px;
  margin-left: -4px;
  padding: 0 4px;
  border-radius: 4px;
  background: var(--sunken);
  font: inherit;
}

li.drop-above {
  box-shadow: inset 0 2px var(--accent);
}

li.drop-below {
  box-shadow: inset 0 -2px var(--accent);
}

li.drop-into {
  box-shadow: inset 0 0 0 2px var(--accent);
}

.kind {
  color: var(--muted);
}

.selection {
  flex: none;
  width: 8px;
  height: 8px;
  margin: 0 4px;
  border-radius: 2px;
  background: var(--accent);
  cursor: grab;
}

.name {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

:deep(.toggles) {
  display: flex;
}

:deep(.toggle) {
  width: 22px;
  height: 22px;
  color: var(--muted);
  visibility: hidden;
}

li:hover :deep(.toggle),
:deep(.toggle.set) {
  visibility: visible;
}
</style>
