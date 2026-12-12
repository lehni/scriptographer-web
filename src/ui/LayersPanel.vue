<template>
  <section class="layers-panel">
    <header>Layers</header>
    <ul>
      <template v-for="layer in layers" :key="layer.id">
        <li class="layer" :class="{ active: layer === project.activeLayer }">
          <button
            class="toggle"
            :title="layer.visible ? 'Hide' : 'Show'"
            @click="toggle(layer, 'visible')"
          >
            {{ layer.visible ? '●' : '○' }}
          </button>
          <span class="name" @click="activate(layer)">{{
            getName(layer)
          }}</span>
          <button
            class="toggle"
            :title="layer.locked ? 'Unlock' : 'Lock'"
            @click="toggle(layer, 'locked')"
          >
            {{ layer.locked ? '🔒' : '·' }}
          </button>
        </li>
        <li
          v-for="item in getChildren(layer)"
          :key="item.id"
          class="item"
          :class="{ selected: item.selected || item.fullySelected }"
          @click="select(item, $event)"
        >
          <button
            class="toggle"
            :title="item.visible ? 'Hide' : 'Show'"
            @click.stop="toggle(item, 'visible')"
          >
            {{ item.visible ? '●' : '○' }}
          </button>
          <span class="name">{{ getName(item) }}</span>
        </li>
        <li v-if="layer.children!.length > maxItems" class="more">
          {{ layer.children!.length - maxItems }} more
        </li>
      </template>
    </ul>
    <footer>
      <button @click="addLayer">New Layer</button>
    </footer>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { Layer } from 'paper/hosted'
import type { Item } from 'paper/hosted'
import type { Project } from '../project/Project.ts'
import { scope } from '../scope.ts'
import { useProjectState } from './useProjectState.ts'

const { project } = defineProps<{ project: Project }>()

// Long layers show their first items:
const maxItems = 200
const version = useProjectState(project)

const layers = computed(() => {
  version.value
  return [...project.layers].reverse()
})

function getChildren(layer: Layer) {
  version.value
  return [...layer.children!].reverse().slice(0, maxItems)
}

function getName(item: Item) {
  return item.name || `<${item.className}>`
}

function toggle(item: Item, key: 'visible' | 'locked') {
  item[key] = !item[key]
  project.commit(key === 'visible' ? 'Visibility' : 'Lock')
}

function activate(layer: Layer) {
  layer.activate()
  version.value++
}

function select(item: Item, event: MouseEvent) {
  if (!event.shiftKey) {
    project.deselectAll()
  }
  item.selected = !item.selected || !event.shiftKey
  project.commit('Select')
  version.value++
}

function addLayer() {
  scope.activate()
  new Layer()
  project.commit('New Layer')
}
</script>

<style scoped>
.layers-panel {
  display: flex;
  flex-direction: column;
  min-height: 0;
  border-top: 1px solid var(--border);
}

header,
footer {
  padding: 4px 8px;
  color: var(--text-muted);
}

ul {
  flex: 1;
  margin: 0;
  padding: 0;
  overflow: auto;
  list-style: none;
}

li {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 1px 8px;
  cursor: default;
}

.layer {
  font-weight: 600;
}

.layer.active {
  background: var(--selection);
}

.item {
  padding-left: 20px;
}

.item.selected .name {
  color: #3584e4;
}

.more {
  padding-left: 32px;
  color: var(--text-muted);
}

.name {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.toggle {
  width: 18px;
  padding: 0;
  border: none;
  background: none;
  font-size: 9px;
}
</style>
