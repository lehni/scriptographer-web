<template>
  <section class="artboards-panel">
    <ul
      @dragover.prevent="onDragOver"
      @dragleave="onDragLeave"
      @drop.prevent="onDrop"
    >
      <li
        v-for="({ id, name, bounds }, index) in sheets.list"
        :key="id"
        :class="{
          'active': id === sheets.active.id,
          'drop-above': index === dropIndex,
          'drop-below': index + 1 === dropIndex && !sheets.list[index + 1]
        }"
        :draggable="renaming !== id"
        @click="sheets.activate(id)"
        @dblclick="emit('fit')"
        @dragstart="dragged = id"
        @dragend="stopDrag"
      >
        <span class="index">{{ index + 1 }}</span>
        <input
          v-if="renaming === id"
          class="name"
          :value="name"
          @vue:mounted="({ el }: { el: HTMLInputElement }) => el.select()"
          @click.stop
          @dblclick.stop
          @keydown.enter="($event.target as HTMLInputElement).blur()"
          @keydown.escape="renaming = null"
          @blur="rename(id, $event)"
        />
        <span v-else class="name" @dblclick.stop="renaming = id">
          {{ name }}
        </span>
        <span class="size">
          {{ Math.round(bounds.width) }} × {{ Math.round(bounds.height) }}
        </span>
      </li>
    </ul>
  </section>
</template>

<script setup lang="ts">
import { computed, shallowRef } from 'vue'
import type { Project } from '../project/Project.ts'

const { project } = defineProps<{ project: Project }>()

// Asks the view to show the active artboard:
const emit = defineEmits<{ fit: [] }>()

// The room between a new artboard and the rightmost one, in points:
const gap = 20
const sheets = computed(() => project.sheets)
const renaming = shallowRef<number | null>(null)
const dragged = shallowRef<number | null>(null)
// The place in the list before which the dragged artboard drops:
const dropIndex = shallowRef<number | null>(null)

const canDelete = computed(() => sheets.value.list.length > 1)

// Adds one of the size of the active one, where it overlaps with none:
function add() {
  const { list, active } = sheets.value
  const right = Math.max(...list.map(({ bounds }) => bounds.x + bounds.width))
  const { id } = sheets.value.add({
    name: '',
    bounds: { ...active.bounds, x: right + gap }
  })
  sheets.value.activate(id)
  project.commit('Add Artboard')
}

function remove() {
  sheets.value.remove(sheets.value.active.id)
  project.commit('Delete Artboard')
}

defineExpose({ canDelete, add, remove })

function rename(id: number, event: Event) {
  if (renaming.value === id) {
    renaming.value = null
    const name = (event.target as HTMLInputElement).value.trim()
    sheets.value.set(id, { name })
    project.commit('Rename Artboard')
  }
}

// Below the last row, artboards drop at the end:
function onDragOver({ currentTarget, clientY }: DragEvent) {
  const { list } = sheets.value
  const from = list.findIndex(({ id }) => id === dragged.value)
  if (from >= 0) {
    const row = [...(currentTarget as Element).children].findIndex(child => {
      const { top, height } = child.getBoundingClientRect()
      return clientY < top + height / 2
    })
    const index = row < 0 ? list.length : row
    // Around itself, it stays where it is:
    dropIndex.value = index === from || index === from + 1 ? null : index
  }
}

function onDragLeave({ currentTarget, relatedTarget }: DragEvent) {
  if (!(currentTarget as Element).contains(relatedTarget as Node | null)) {
    dropIndex.value = null
  }
}

function onDrop() {
  if (dragged.value !== null && dropIndex.value !== null) {
    sheets.value.move(dragged.value, dropIndex.value)
    project.commit('Reorder Artboards')
  }
  stopDrag()
}

function stopDrag() {
  dragged.value = null
  dropIndex.value = null
}
</script>

<style scoped>
.artboards-panel {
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
  padding: 0 8px 0 10px;
  border-radius: var(--radius);
  cursor: default;
  user-select: none;
}

li:hover {
  background: var(--control);
}

li.active {
  background: var(--selected);
}

li.drop-above {
  box-shadow: inset 0 2px var(--accent);
}

li.drop-below {
  box-shadow: inset 0 -2px var(--accent);
}

.index,
.size {
  color: var(--faint);
  font-variant-numeric: tabular-nums;
}

.index {
  min-width: 14px;
}

.name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

input.name {
  height: 22px;
  margin-left: -4px;
  padding: 0 4px;
  border-radius: 4px;
  background: var(--sunken);
  font: inherit;
}
</style>
