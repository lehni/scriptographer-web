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
          :class="{ [`drop-${dropAt}`]: row === dropRow }"
          :style="{
            '--selection': getSelectionColor(row.item),
            'paddingLeft': `${82 + row.depth * indent}px`
          }"
          @dragover.prevent="onDragOver(row.item, $event, true)"
          @dragleave="dropTarget = null"
          @drop.prevent="onDrop"
        >
          {{ row.more }} more
        </li>
        <li
          v-else
          :class="[
            row.item instanceof Layer ? 'layer' : 'item',
            {
              active: row.item === project.activeLayer,
              picked: picked.has(row.item),
              hidden: isHidden(row.item),
              locked: isLocked(row.item),
              outside: isOutside(row.item),
              [`drop-${dropAt}`]: row === dropRow
            }
          ]"
          :style="{ '--selection': getSelectionColor(row.item) }"
          :draggable="renaming !== row.item"
          @click="onClick(row.item, $event)"
          @dragstart="dragged = getDragged(row.item)"
          @dragover.prevent="onDragOver(row.item, $event)"
          @dragleave="dropTarget = null"
          @drop.prevent="onDrop"
          @dragend="stopDrag"
        >
          <!-- The eye, and the lock, shown on hover and while it's set: -->
          <span
            class="toggles"
            :style="{ marginRight: `${row.depth * indent}px` }"
          >
            <button
              class="icon toggle"
              :title="row.item.visible ? 'Hide' : 'Show'"
              @click.stop="toggle(row.item, 'visible')"
            >
              <Icon :name="row.item.visible ? 'eye' : 'hidden'" :size="14" />
            </button>
            <button
              class="icon toggle lock"
              :class="{ set: row.item.locked }"
              :title="row.item.locked ? 'Unlock' : 'Lock'"
              @click.stop="toggle(row.item, 'locked')"
            >
              <Icon :name="row.item.locked ? 'lock' : 'unlock'" :size="14" />
            </button>
          </span>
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
            :value="getItemName(row.item)"
            @vue:mounted="({ el }: { el: HTMLInputElement }) => el.select()"
            @click.stop
            @keydown.enter="($event.target as HTMLInputElement).blur()"
            @keydown.escape="renaming = null"
            @blur="rename(row.item, $event)"
          />
          <span
            v-else
            class="name"
            :class="{ given: row.item.name }"
            @dblclick.stop="renaming = row.item"
          >
            {{ getItemName(row.item) }}
          </span>
          <!-- What is selected on the artboard, in its layer's color. A click
          selects there, and dragged to another layer, it moves the item
          there, or what is selected in the layer or group: -->
          <button
            class="icon selection"
            :class="{ set: hasSelection(row) }"
            :disabled="
              row.item instanceof Layer
                ? !hasSelection(row) && !getSelectable(row.item).length
                : isLocked(row.item)
            "
            title="Select"
            :draggable="!(row.item instanceof Layer) || hasSelection(row)"
            @click.stop="select(row.item, $event)"
            @dragstart.stop="onDragSelection(row.item, $event)"
          />
        </li>
      </template>
    </ul>
  </section>
</template>

<script setup lang="ts">
import { computed, reactive, shallowRef } from 'vue'
import { Group, Layer } from 'paper/hosted'
import type { Item } from 'paper/hosted'
import {
  getSelectionColor,
  getSelectionIn,
  moveItems,
  toggleLock
} from '../project/edit.ts'
import type { Project } from '../project/Project.ts'
import Icon from './Icon.vue'
import ItemPreview from './ItemPreview.vue'
import type { Name } from './Icon.vue'
import { getItemName } from './itemNames.ts'
import { useProjectState } from './useProjectState.ts'

const { project } = defineProps<{ project: Project }>()

// A row of an item, or of how many more items its container holds:
type Row = {
  item: Item
  depth: number
  canOpen?: boolean
  isOpen?: boolean
  more?: number
}

// How far each level is moved in, in pixels:
const indent = 20
// Long layers and groups show their first items:
const maxItems = 200
const version = useProjectState(project)
// Which layers and groups show their items, by id: layers do by default.
const open = reactive(new Map<number, boolean>())
// The rows picked here, which is apart from what is selected on the artboard:
const picked = shallowRef(new Set<Item>())
// Where a range of rows picked with Shift starts:
let anchor: Item | null = null
const renaming = shallowRef<Item | null>(null)
const dragged = shallowRef<Item[]>([])
// Whether they are dragged by the mark of their selection, which only takes
// them to other layers, and not to another place in the tree:
let isSelectionDragged = false
// A transparent pixel, loaded before a drag needs it:
const noImage = new Image()
noImage.src =
  'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'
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
    // The group being edited shows its items too, as do those around it:
    const isOpen = (
      canOpen &&
      (open.get(item.id) ?? (item instanceof Layer || isAroundActive(item)))
    )
    rows.push({ item, depth, canOpen, isOpen })
    if (isOpen) {
      // The art of the open symbol shows in place of that:
      const children = item.children!.filter(
        child => child !== project.openSymbol?.placed
      )
      for (const child of children.toReversed().slice(0, maxItems)) {
        add(child, depth + 1)
      }
      if (children.length > maxItems) {
        rows.push({ item, depth: depth + 1, more: children.length - maxItems })
      }
    }
  }
  for (const layer of [...project.layers].reverse()) {
    add(layer, 0)
  }
  return rows
})

// The row where the drop line shows: for dropping a layer below an open
// layer, that is the layer's last shown row, where it will land.
const dropRow = computed(() => {
  const target = dropTarget.value
  if (target) {
    return dragged.value[0] instanceof Layer && dropAt.value === 'below'
      ? (rows.value.findLast(
          row => (
            (row.item instanceof Layer ? row.item : row.item.layer) === target
          )
        ) ?? null)
      : (rows.value.find(row => !row.more && row.item === target) ?? null)
  } else {
    return null
  }
})

// The shown picked rows, without those that go along with their group:
const pickedItems = computed(() => {
  const items = rows.value
    .filter(row => !row.more && picked.value.has(row.item))
    .map(row => row.item)
  return items.filter(item => !items.some(other => item.isDescendant(other)))
})

const canDelete = computed(() => {
  version.value
  return pickedItems.value.length > 0 || project.layers.length > 1
})

// Removes the shown picked rows, or else the active layer unless it is the
// last:
function remove() {
  if (pickedItems.value.length) {
    for (const item of pickedItems.value) {
      item.remove()
    }
    picked.value = new Set()
    project.commit('Delete')
  } else if (project.layers.length > 1) {
    project.activeLayer.remove()
    project.commit('Delete Layer')
  }
}

defineExpose({ canDelete, remove })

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
        Raster: 'image',
        SymbolItem: 'symbol'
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

// Picks the row, with Shift all up to it, and with Cmd or Ctrl one more or
// less. Layers become the active one instead.
function onClick(item: Item, event: MouseEvent) {
  if (item instanceof Layer) {
    item.activate()
    picked.value = new Set()
    version.value++
  } else {
    const items = rows.value
      .filter(row => !row.more && !(row.item instanceof Layer))
      .map(row => row.item)
    const start = anchor ? items.indexOf(anchor) : -1
    if (event.shiftKey && start >= 0) {
      const end = items.indexOf(item)
      picked.value = new Set(
        items.slice(Math.min(start, end), Math.max(start, end) + 1)
      )
    } else {
      const isAdding = event.metaKey || event.ctrlKey
      const isRemoving = isAdding && picked.value.has(item)
      const next = new Set(isAdding ? picked.value : [])
      if (isRemoving) {
        next.delete(item)
      } else {
        next.add(item)
      }
      picked.value = next
      anchor = item
    }
  }
}

// The items on a layer that can be selected on the artboard:
function getSelectable(layer: Layer) {
  return layer.visible && !layer.locked
    ? layer.children!.filter(child => child.visible && !child.locked)
    : []
}

// Selects the item or the layer's items on the artboard, with Shift adding
// or removing them:
function select(item: Item, event: MouseEvent) {
  const items = item instanceof Layer ? getSelectable(item) : [item]
  if (items.length) {
    if (!event.shiftKey) {
      project.deselectAll()
    }
    if (event.shiftKey && items.every(it => it.selected)) {
      for (const it of items) {
        it.fullySelected = false
      }
    } else {
      for (const it of items) {
        it.selected = true
      }
    }
    project.commit('Select')
  }
}

function hasSelection({ item, canOpen }: Row) {
  return (
    !(item instanceof Layer) && item.selected ||
    !!canOpen && getSelectionIn(project, item).length > 0
  )
}

// A picked row drags all the shown picked ones, from bottom to top and without
// those that move along with their group:
function getDragged(item: Item) {
  return picked.value.has(item) ? pickedItems.value.toReversed() : [item]
}

function onDragSelection(item: Item, event: DragEvent) {
  // The mark stays where it is, and only the layer to drop into shows:
  event.dataTransfer!.setDragImage(noImage, 0, 0)
  const items = getSelectionIn(project, item)
  dragged.value = items.length ? items : [item]
  isSelectionDragged = true
}

function isAroundActive(item: Item) {
  const { focusedGroup } = project
  return (
    !!focusedGroup && (
      item === focusedGroup ||
      focusedGroup.isDescendant(item)
    )
  )
}

// What can't be edited while a group is, which the artboard dims as well:
function isOutside(item: Item) {
  const { focusedGroup } = project
  return (
    !!focusedGroup &&
    !isAroundActive(item) &&
    !item.isDescendant(focusedGroup)
  )
}

// Items are hidden or locked by their layers and groups as well:
function isHidden(item: Item): boolean {
  return !item.visible || !!item.parent && isHidden(item.parent)
}

function isLocked(item: Item): boolean {
  return item.locked || !!item.parent && isLocked(item.parent)
}

function rename(item: Item, event: Event) {
  if (renaming.value === item) {
    renaming.value = null
    const name = (event.target as HTMLInputElement).value.trim()
    if (name !== getItemName(item)) {
      const { openSymbol, library } = project
      if (openSymbol?.group === item) {
        library.rename(openSymbol.symbol.key!, name)
      } else {
        item.name = name || null
      }
      project.commit('Rename')
    }
  }
}

// Items drop above or below others, and into layers and groups, at their
// top. Layers drop above or below other layers, with child rows standing for
// their layer:
function onDragOver(target: Item, event: DragEvent, isMore = false) {
  const items = dragged.value
  if (isSelectionDragged) {
    const layer = target instanceof Layer ? target : target.layer!
    const isOther = items.some(item => item.layer !== layer)
    dropAt.value = 'into'
    dropTarget.value = isOther && !layer.locked ? layer : null
  } else if (
    items.length &&
    items.every(item => target !== item && !target.isDescendant(item))
  ) {
    const { top, height } = (
      event.currentTarget as Element
    ).getBoundingClientRect()
    const y = (event.clientY - top) / height
    if (items[0] instanceof Layer) {
      dropAt.value =
        !isMore && target instanceof Layer && y < 0.5
          ? 'above'
          : 'below'
      dropTarget.value = target instanceof Layer ? target : target.layer!
    } else if (!isMore) {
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
      dropAt.value = at
      dropTarget.value = container.locked ? null : target
    } else {
      dropTarget.value = null
    }
  } else {
    dropTarget.value = null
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
  isSelectionDragged = false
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
  position: relative;
  display: flex;
  align-items: center;
  gap: 6px;
  height: 30px;
  padding: 0 4px 0 10px;
  border-radius: var(--radius);
  cursor: default;
  user-select: none;
}

/* The color of the layer, along all its rows: */
li::before {
  position: absolute;
  inset: 0 auto 0 0;
  width: 3px;
  background: var(--selection);
  content: '';
}

li:hover {
  background: var(--control);
}

.layer {
  font-weight: 600;
}

/* Where new items go, in the layer's own color: */
.layer.active {
  background: color-mix(in srgb, var(--selection) 22%, transparent);
}

.layer.active .name {
  color: var(--text);
}

.picked {
  background: var(--selected);
}

/* Picked rows in a row are one block: */
.picked + .picked {
  border-top-left-radius: 0;
  border-top-right-radius: 0;
}

.picked:has(+ .picked) {
  border-bottom-left-radius: 0;
  border-bottom-right-radius: 0;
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
  opacity: 0;
}

.selection::before {
  width: 8px;
  height: 8px;
  border: 1px solid var(--muted);
  border-radius: 2px;
  content: '';
}

.selection.set::before {
  border-color: var(--selection);
  background: var(--selection);
}

li:hover .selection:not(:disabled),
.selection:focus-visible,
.selection.set {
  opacity: 1;
}

.name {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

li:is(.hidden, .locked, .outside) > :is(.item-preview, .name) {
  opacity: 0.5;
}

/* The name of its kind, until it is given one: */
span.name:not(.given) {
  color: var(--faint);
}

.toggles {
  display: flex;
}

.toggle {
  width: 22px;
  height: 22px;
  color: var(--muted);
}

/* Unseen but there, for a tap that nothing hovered before: */
.lock {
  opacity: 0;
}

li:hover .lock,
.lock:focus-visible,
.lock.set {
  opacity: 1;
}
</style>
