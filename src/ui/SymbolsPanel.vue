<template>
  <section class="symbols-panel" @contextmenu.prevent="openMenu($event)">
    <ul v-if="symbols.length">
      <li
        v-for="{ symbol, key, name, count } in symbols"
        :key="key"
        :class="{ picked: key === picked }"
        :draggable="renaming !== key"
        @click="picked = key"
        @contextmenu.prevent.stop="openMenu($event, symbol)"
        @dragstart="onDragStart(key, $event)"
      >
        <ItemPreview :item="symbol.item" :version="version">
          <Icon name="symbol" class="kind" />
        </ItemPreview>
        <input
          v-if="renaming === key"
          class="name"
          :value="name"
          @vue:mounted="({ el }: { el: HTMLInputElement }) => el.select()"
          @click.stop
          @keydown.enter="($event.target as HTMLInputElement).blur()"
          @keydown.escape="renaming = null"
          @blur="rename(key, $event)"
        />
        <span
          v-else
          class="name"
          :class="{ given: name }"
          @dblclick.stop="renaming = key"
        >
          {{ name || 'Symbol' }}
        </span>
        <span class="count" title="How often it is placed">{{ count }}</span>
      </li>
    </ul>
    <p v-else class="empty">Select art and press + to make a symbol of it.</p>
    <ContextMenu v-if="menu" :x="menu.x" :y="menu.y" @close="menu = null">
      <template v-if="menu.symbol">
        <button @click="enterSymbol(project, menu.symbol)">Edit Symbol</button>
        <button @click="place(menu.symbol)">Place</button>
        <button
          title="Replace its content with the selection"
          :disabled="!canRedefine(project, menu.symbol)"
          @click="redefineSymbol(project, menu.symbol)"
        >
          Redefine
        </button>
        <button @click="renaming = menu.symbol.key!">Rename</button>
        <hr />
        <button class="danger" @click="deleteSymbols(project, [menu.symbol])">
          Delete
        </button>
      </template>
      <button
        :disabled="!project.library.getUnused('SymbolDefinition').length"
        @click="deleteUnusedSymbols(project)"
      >
        Delete Unused
      </button>
    </ContextMenu>
  </section>
</template>

<script setup lang="ts">
import { computed, shallowRef } from 'vue'
import type { SymbolDefinition } from 'paper/hosted'
import { enterSymbol } from '../project/focus.ts'
import type { Project } from '../project/Project.ts'
import {
  canRedefine,
  countPlacements,
  createSymbol,
  deleteSymbols,
  deleteUnusedSymbols,
  placeSymbol,
  redefineSymbol,
  symbolType
} from '../project/symbols.ts'
import { getSelection } from '../project/edit.ts'
import ContextMenu from './ContextMenu.vue'
import Icon from './Icon.vue'
import ItemPreview from './ItemPreview.vue'
import { useProjectState } from './useProjectState.ts'

const { project } = defineProps<{ project: Project }>()

const version = useProjectState(project)
// The one that the panel's button deletes, by its key:
const picked = shallowRef<string | null>(null)
const renaming = shallowRef<string | null>(null)
const menu = shallowRef<{
  symbol?: SymbolDefinition
  x: number
  y: number
} | null>(null)

const symbols = computed(() => {
  version.value
  const counts = countPlacements(project)
  return project.definitions.symbols.map(symbol => ({
    symbol,
    key: symbol.key!,
    name: symbol.name ?? '',
    count: counts.get(symbol) ?? 0
  }))
})

const canCreate = computed(() => {
  version.value
  return getSelection(project).length > 0
})
const pickedSymbol = computed(() =>
  symbols.value.find(({ key }) => key === picked.value)
)
const canDelete = computed(() => !!pickedSymbol.value)

function add() {
  createSymbol(project)
  picked.value = symbols.value.at(-1)!.key
}

function remove() {
  deleteSymbols(project, [pickedSymbol.value!.symbol])
}

defineExpose({ canCreate, canDelete, add, remove })

// In the middle of the view:
function place(symbol: SymbolDefinition) {
  placeSymbol(project, symbol, project.view!.center)
}

function rename(key: string, event: Event) {
  if (renaming.value === key) {
    renaming.value = null
    const { value } = event.target as HTMLInputElement
    project.library.rename(key, value.trim())
    project.commit('Rename Symbol')
  }
}

function openMenu(
  { clientX: x, clientY: y }: MouseEvent,
  symbol?: SymbolDefinition
) {
  picked.value = symbol?.key ?? picked.value
  menu.value = { symbol, x, y }
}

// The view places it where it drops:
function onDragStart(key: string, { dataTransfer }: DragEvent) {
  dataTransfer!.setData(symbolType, key)
  dataTransfer!.effectAllowed = 'copy'
}
</script>

<style scoped>
.symbols-panel {
  display: flex;
  flex: 1;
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

li.picked {
  background: var(--selected);
}

.kind {
  color: var(--muted);
}

.name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  color: var(--muted);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.name.given {
  color: inherit;
}

input.name {
  height: 22px;
  margin-left: -4px;
  padding: 0 4px;
  border-radius: 4px;
  background: var(--sunken);
  color: inherit;
  font: inherit;
}

.count {
  color: var(--faint);
  font-variant-numeric: tabular-nums;
}

.empty {
  margin: 0;
  padding: 4px 14px 12px;
  color: var(--muted);
}
</style>
