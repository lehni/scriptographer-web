<template>
  <section class="layers-panel">
    <ul>
      <template v-for="layer in layers" :key="layer.id">
        <li
          class="layer"
          :class="{ active: layer === project.activeLayer }"
          @click="activate(layer)"
        >
          <Icon name="layer" class="kind" />
          <span class="name">{{ getName(layer) }}</span>
          <ItemToggles :item="layer" @toggle="toggle" />
        </li>
        <li
          v-for="item in getChildren(layer)"
          :key="item.id"
          class="item"
          :class="{ selected: item.selected || item.fullySelected }"
          @click="select(item, $event)"
        >
          <Icon :name="getIcon(item)" class="kind" />
          <span class="name">{{ getName(item) }}</span>
          <ItemToggles :item="item" @toggle="toggle" />
        </li>
        <li v-if="layer.children!.length > maxItems" class="item more">
          {{ layer.children!.length - maxItems }} more
        </li>
      </template>
    </ul>
  </section>
</template>

<script setup lang="ts">
import { computed, defineComponent, h } from 'vue'
import type { Item, Layer } from 'paper/hosted'
import type { Project } from '../project/Project.ts'
import Icon from './Icon.vue'
import type { Name } from './Icon.vue'
import { useProjectState } from './useProjectState.ts'

const { project } = defineProps<{ project: Project }>()

// Long layers show their first items:
const maxItems = 200
const version = useProjectState(project)

const layers = computed(() => {
  version.value
  return [...project.layers].reverse()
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

function getChildren(layer: Layer) {
  version.value
  return [...layer.children!].reverse().slice(0, maxItems)
}

function getName(item: Item) {
  return item.name || item.className
}

function getIcon(item: Item): Name {
  return (
    (
      {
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
  padding: 6px;
  overflow: auto;
  list-style: none;
}

li {
  display: flex;
  align-items: center;
  gap: 6px;
  height: 28px;
  padding: 0 2px 0 8px;
  border-radius: var(--radius);
  cursor: default;
}

li:hover {
  background: var(--hover);
}

.layer {
  font-weight: 600;
}

.layer.active .kind {
  color: var(--accent);
}

.item {
  padding-left: 26px;
}

.item.selected {
  background: var(--selection);
}

.more {
  color: var(--text-muted);
}

.kind {
  color: var(--text-muted);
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
  color: var(--text-muted);
  visibility: hidden;
}

li:hover :deep(.toggle),
:deep(.toggle.set) {
  visibility: visible;
}
</style>
