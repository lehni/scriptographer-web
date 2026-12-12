<template>
  <section class="scripts-panel">
    <header>
      <span>Scripts</span>
      <button title="New script" @click="onCreate">+</button>
    </header>
    <ul>
      <li
        v-for="url in scripts.urls.value"
        :key="url"
        :class="{ selected: url === selected, running: url === running }"
        @click="emit('select', url)"
        @dblclick="startRename(url)"
      >
        <input
          v-if="url === renaming"
          ref="nameInput"
          :value="getName(url)"
          @keydown.enter="finishRename"
          @keydown.escape="renaming = null"
          @blur="finishRename"
        />
        <template v-else>
          <span class="name">{{ getName(url) }}</span>
          <button
            class="run"
            :title="url === running ? 'Stop' : 'Run'"
            @click.stop="url === running ? emit('stop') : emit('run', url)"
          >
            {{ url === running ? '■' : '▶' }}
          </button>
        </template>
      </li>
    </ul>
    <footer v-if="selected">
      <button @click="startRename(selected)">Rename</button>
      <button @click="onRemove(selected)">Delete</button>
    </footer>
  </section>
</template>

<script setup lang="ts">
import { nextTick, ref, useTemplateRef } from 'vue'
import type { Scripts } from '../scripts/useScripts.ts'

const { scripts, selected, running } = defineProps<{
  scripts: Scripts
  selected: string | null
  running: string | null
}>()

const emit = defineEmits<{
  select: [url: string]
  run: [url: string]
  stop: []
}>()

const renaming = ref<string | null>(null)
const nameInput = useTemplateRef<HTMLInputElement[]>('nameInput')

function getName(url: string) {
  return decodeURIComponent(url.split('/').at(-1)!)
}

function onCreate() {
  const url = scripts.create()
  emit('select', url)
  startRename(url)
}

async function startRename(url: string) {
  renaming.value = url
  await nextTick()
  const [input] = nameInput.value!
  input.focus()
  // Select the name without its extension:
  input.setSelectionRange(0, input.value.replace(/\.[^.]+$/, '').length)
}

function finishRename(event: Event) {
  const url = renaming.value
  if (url) {
    renaming.value = null
    const name = (event.target as HTMLInputElement).value.trim()
    if (name && name !== getName(url)) {
      try {
        emit('select', scripts.rename(url, name))
      } catch (error) {
        alert((error as Error).message)
      }
    }
  }
}

function onRemove(url: string) {
  if (confirm(`Delete '${getName(url)}'? This can't be undone.`)) {
    scripts.remove(url)
  }
}
</script>

<style scoped>
.scripts-panel {
  display: flex;
  flex-direction: column;
  min-height: 0;
}

header,
footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 4px;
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
  padding: 2px 8px;
  cursor: default;
}

li.selected {
  background: var(--selection);
}

li.running .name {
  font-weight: 600;
}

.name {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

input {
  flex: 1;
  min-width: 0;
  font: inherit;
}

button {
  padding: 0 6px;
}

.run {
  border: none;
  background: none;
  font-size: 10px;
  visibility: hidden;
}

li:hover .run,
li.running .run {
  visibility: visible;
}
</style>
