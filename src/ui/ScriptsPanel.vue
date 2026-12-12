<template>
  <section class="scripts-panel">
    <ul>
      <li
        v-for="url in scripts.urls.value"
        :key="url"
        :class="{ selected: url === selected, running: url === running }"
        @click="emit('select', url)"
        @dblclick="startRename(url)"
      >
        <Icon
          :name="isTool(scripts.read(url) ?? '') ? 'tool' : 'script'"
          class="kind"
        />
        <input
          v-if="url === renaming"
          ref="nameInput"
          :value="getFileName(url)"
          @click.stop
          @keydown.enter="finishRename"
          @keydown.escape="renaming = null"
          @blur="finishRename"
        />
        <template v-else>
          <span class="name">{{ getFileName(url) }}</span>
          <button
            class="icon action"
            title="Delete"
            @click.stop="onRemove(url)"
          >
            <Icon name="close" :size="12" />
          </button>
          <button
            class="icon action run"
            :title="url === running ? 'Stop' : 'Run'"
            @click.stop="url === running ? emit('stop') : emit('run', url)"
          >
            <Icon :name="url === running ? 'stop' : 'play'" :size="14" />
          </button>
        </template>
      </li>
    </ul>
  </section>
</template>

<script setup lang="ts">
import { nextTick, ref, useTemplateRef } from 'vue'
import { getFileName, isTool } from '../scripts/useScripts.ts'
import type { Scripts } from '../scripts/useScripts.ts'
import Icon from './Icon.vue'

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

// The app creates scripts, and has their names edited here:
defineExpose({ startRename })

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
    if (name && name !== getFileName(url)) {
      try {
        emit('select', scripts.rename(url, name))
      } catch (error) {
        alert((error as Error).message)
      }
    }
  }
}

function onRemove(url: string) {
  if (confirm(`Delete '${getFileName(url)}'? This can't be undone.`)) {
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

li.selected {
  background: var(--selection);
}

.kind {
  color: var(--text-muted);
}

li.running .kind,
li.running .run {
  color: var(--accent);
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
  height: 22px;
}

.action {
  width: 22px;
  height: 22px;
  color: var(--text-muted);
  visibility: hidden;
}

li:hover .action,
li.running .run {
  visibility: visible;
}
</style>
