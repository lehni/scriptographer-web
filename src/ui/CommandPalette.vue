<template>
  <div class="backdrop" @pointerdown.self="emit('close')">
    <div class="command-palette card">
      <label class="search">
        <Icon name="search" />
        <input
          ref="input"
          v-model="query"
          placeholder="Run a script, or a command…"
          :data-history="matches[index]?.isHistory || undefined"
          @keydown.down.prevent="move(1)"
          @keydown.up.prevent="move(-1)"
          @keydown.enter.prevent="choose(matches[index])"
          @keydown.escape="emit('close')"
        />
      </label>
      <ul>
        <li
          v-for="(command, i) in matches"
          :key="command.label"
          :class="{ active: i === index, disabled: !isEnabled(command) }"
          :data-history="command.isHistory || undefined"
          @pointermove="index = i"
          @click="choose(command)"
        >
          <Icon :name="command.icon" class="kind" />
          <span class="label">{{ command.label }}</span>
          <kbd v-if="command.keys">{{ command.keys }}</kbd>
        </li>
        <li v-if="!matches.length" class="none">Nothing matches</li>
      </ul>
    </div>
  </div>
</template>

<script lang="ts">
import type { Name } from './Icon.vue'

export type Command = {
  label: string
  icon: Name
  keys?: string
  // Whether it goes back or forth in the history, which is no new work:
  isHistory?: boolean
  // Whether it is for the person alone, as it asks them or hands them a
  // file, and not for agents:
  isPersonal?: boolean
  // Whether it applies to things as they are, where that can change:
  isEnabled?(): boolean
  run(): void
}

// Commands that don't apply show greyed out, and don't run:
export const isEnabled = (command: Command) => command.isEnabled?.() ?? true

// Whether the keys of a command, as the palette shows them, are pressed.
// Digits go by their place, since shift and option change what they type;
// non-digit keys ignore option, as layouts like Swiss German type [ and ]
// with it:
export function isPressed(keys: string, event: KeyboardEvent) {
  const key = keys.replace(/[⌥⇧⌘]/g, '')
  const isDigit = /\d/.test(key)
  return (
    (!isDigit || keys.includes('⌥') === event.altKey) &&
    keys.includes('⇧') === event.shiftKey &&
    keys.includes('⌘') === (event.metaKey || event.ctrlKey) && (
      isDigit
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

<script setup lang="ts">
import { computed, onMounted, ref, useTemplateRef, watch } from 'vue'
import Icon from './Icon.vue'

const { commands } = defineProps<{ commands: Command[] }>()

const emit = defineEmits<{ close: [] }>()

const query = ref('')
const index = ref(0)
const input = useTemplateRef('input')

// The letters of the query in order, as in 'rtr' for 'Run Tree':
const matches = computed(() => {
  const letters = query.value.toLowerCase().replace(/\s+/g, '')
  return commands.filter(({ label }) => {
    let position = 0
    for (const letter of letters) {
      position = label.toLowerCase().indexOf(letter, position) + 1
      if (!position) return false
    }
    return true
  })
})

watch(query, () => (index.value = 0))

onMounted(() => input.value!.focus())

function move(step: number) {
  const { length } = matches.value
  index.value = (index.value + step + length) % length
}

function choose(command?: Command) {
  if (command && isEnabled(command)) {
    emit('close')
    command.run()
  }
}
</script>

<style scoped>
.backdrop {
  position: fixed;
  inset: 0;
  z-index: 30;
  display: flex;
  justify-content: center;
  align-items: flex-start;
  padding-top: 14vh;
  background: rgb(0 0 0 / 0.12);
}

.command-palette {
  width: 480px;
  overflow: hidden;
  box-shadow: var(--shadow-raised);
}

.search {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 0 14px;
  border-bottom: 1px solid var(--divider);
  color: var(--muted);
}

.search input {
  flex: 1;
  height: 44px;
  padding: 0;
  border: none;
  background: none;
  font-size: 14px;
}

ul {
  max-height: 320px;
  margin: 0;
  padding: 6px;
  overflow: auto;
  list-style: none;
}

li {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 32px;
  padding: 0 8px;
  border-radius: var(--radius);
  cursor: default;
}

li.active {
  background: var(--selected);
}

.kind {
  color: var(--muted);
}

.disabled {
  opacity: 0.4;
}

.label {
  flex: 1;
}

.none {
  color: var(--muted);
}
</style>
