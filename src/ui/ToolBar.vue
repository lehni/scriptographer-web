<template>
  <!-- The tools, floating over the canvas at its bottom: -->
  <nav class="tool-bar card">
    <template v-for="(entry, index) in entries" :key="entry.url">
      <!-- The person's tools come after the basic ones: -->
      <hr v-if="index && !entry.basic && entries[index - 1].basic" />
      <button
        :class="{ active: entry.url === tool }"
        :title="
          entry.basic
            ? `${entry.name} (${entry.basic.key.toUpperCase()})`
            : entry.name
        "
        @click="emit('pick', entry.url)"
      >
        <Icon v-if="entry.basic" :name="entry.basic.icon" :size="18" />
        <template v-else>{{ entry.name.slice(0, 2) }}</template>
      </button>
    </template>
    <hr />
    <slot />
  </nav>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { onKeyStroke, useEventListener } from '@vueuse/core'
import { getScriptName } from '../scripts/useScripts.ts'
import { isEditing } from './dom.ts'
import Icon from './Icon.vue'
import type { Name } from './Icon.vue'

// The tools that running scripts installed, the picked one marked:
const { tools, tool } = defineProps<{
  tools: string[]
  tool: string | null
}>()

const emit = defineEmits<{
  pick: [url: string]
  // For as long as a key is held, and `null` when it no longer is:
  lend: [url: string | null]
}>()

// The icons and keys of the basic tools, by their scripts' names and in
// their order. Other tools show the start of their name and have no key,
// until scripts can give their tools those.
const basics: Record<string, { icon: Name; key: string }> = {
  'Select': { icon: 'select', key: 'v' },
  'Direct Select': { icon: 'directSelect', key: 'a' },
  'Rectangle': { icon: 'shape', key: 'r' },
  'Ellipse': { icon: 'ellipse', key: 'e' },
  'Line': { icon: 'line', key: 'l' },
  'Pen': { icon: 'pen', key: 'p' },
  'Text': { icon: 'text', key: 't' }
}
const names = Object.keys(basics)

// The basic tools first, then the others as they were installed:
const entries = computed(() =>
  tools
    .map(url => {
      const name = getScriptName(url)
      return {
        url,
        name,
        basic: basics[name] as (typeof basics)[string] | undefined
      }
    })
    .sort((a, b) => getOrder(a.name) - getOrder(b.name))
)

function getOrder(name: string) {
  const index = names.indexOf(name)
  return index < 0 ? names.length : index
}

// Their keys pick the basic tools, outside of fields:
onKeyStroke(
  event => (
    !event.defaultPrevented &&
    !event.metaKey &&
    !event.ctrlKey &&
    !event.altKey &&
    !isEditing(event.target)
  ),
  event => {
    const entry = entries.value.find(
      ({ basic }) => basic?.key === event.key.toLowerCase()
    )
    if (entry) {
      event.preventDefault()
      emit('pick', entry.url)
    }
  }
)

// The command key gives the white arrow to the other tools for as long as it
// is held, as in other drawing apps. The black arrow keeps its own.
const arrows = ['Select', 'Direct Select']

useEventListener(window, ['keydown', 'keyup', 'blur'], (event: Event) => {
  const isCommand = (
    event instanceof KeyboardEvent &&
    ['Meta', 'Control'].includes(event.key)
  )
  if (isCommand && event.type === 'keydown') {
    const entry = entries.value.find(({ name }) => name === arrows[1])
    const isArrow = arrows.includes(tool ? getScriptName(tool) : '')
    if (
      entry &&
      !isArrow &&
      !event.defaultPrevented &&
      !isEditing(event.target)
    ) {
      emit('lend', entry.url)
    }
  } else if (isCommand || event.type === 'blur') {
    emit('lend', null)
  }
})
</script>

<style scoped>
hr {
  align-self: stretch;
  margin: 4px 3px;
  border: 0;
  border-left: 1px solid var(--divider);
}

.tool-bar {
  position: absolute;
  bottom: 14px;
  left: 50%;
  display: flex;
  align-items: center;
  gap: 2px;
  max-width: calc(100% - 28px);
  padding: 5px;
  border-color: var(--divider);
  border-radius: 10px;
  overflow-x: auto;
  transform: translateX(-50%);
}

button {
  flex: none;
  width: 32px;
  height: 30px;
  border-radius: 6px;
  padding: 0;
  font-size: 11px;
  font-weight: 600;
}

button.active {
  background: var(--accent);
  color: var(--accent-text);
}
</style>
