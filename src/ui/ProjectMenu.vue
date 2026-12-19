<template>
  <div class="project-menu">
    <input
      v-if="isRenaming"
      ref="nameInput"
      class="rename"
      :value="name"
      @keydown.enter="finishRename"
      @keydown.escape="isRenaming = false"
      @blur="finishRename"
    />
    <button
      v-else
      class="name"
      title="Projects"
      @click="toggle"
      @dblclick="startRename"
    >
      <strong>{{ name }}</strong>
      <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
        <path d="M2.5 4l2.5 2.5L7.5 4" fill="none" stroke="currentColor" />
      </svg>
    </button>
    <div v-if="isOpen" class="backdrop" @pointerdown="isOpen = false" />
    <div v-if="isOpen" class="menu card">
      <ul>
        <li
          v-for="entry in projects"
          :key="entry"
          :class="{ current: entry === url }"
          @click="choose(entry)"
        >
          {{ getName(entry) }}
        </li>
      </ul>
      <hr />
      <button @click="create">
        <Icon name="plus" :size="14" />
        New project
      </button>
      <button @click="startRename">Rename…</button>
      <button class="danger" @click="remove">Delete…</button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useEventListener } from '@vueuse/core'
import { computed, nextTick, ref, useTemplateRef } from 'vue'
import {
  getFreeURL,
  projectsDirectory as directory
} from '../storage/Storage.ts'
import type { Storage } from '../storage/Storage.ts'
import Icon from './Icon.vue'

const { storage, url } = defineProps<{ storage: Storage; url: string }>()

const emit = defineEmits<{
  open: [url: string]
  rename: [to: string]
  remove: []
}>()

const isOpen = ref(false)
const isRenaming = ref(false)
const projects = ref<string[]>([])
const nameInput = useTemplateRef('nameInput')
const name = computed(() => getName(url))

// Before the app's own keys, of which Escape deselects:
useEventListener(
  window,
  'keydown',
  (event: KeyboardEvent) => {
    if (isOpen.value && event.key === 'Escape') {
      event.preventDefault()
      isOpen.value = false
    }
  },
  { capture: true }
)

async function toggle() {
  if (!isOpen.value) {
    const entries = await storage.list('project', directory)
    // The open one, also before its first save:
    projects.value = [
      ...new Set([url, ...entries.map(entry => entry.url)])
    ].sort()
  }
  isOpen.value = !isOpen.value
}

function choose(entry: string) {
  isOpen.value = false
  if (entry !== url) {
    emit('open', entry)
  }
}

function create() {
  isOpen.value = false
  const taken = new Set(projects.value)
  emit(
    'open',
    getFreeURL(directory, 'Untitled', url => taken.has(url))
  )
}

async function startRename() {
  isOpen.value = false
  isRenaming.value = true
  await nextTick()
  nameInput.value!.select()
}

async function finishRename(event: Event) {
  if (isRenaming.value) {
    isRenaming.value = false
    const to = (event.target as HTMLInputElement).value.trim()
    if (to && to !== name.value) {
      if (await storage.read(`${directory}${to}`)) {
        alert(`Unable to rename: '${to}' exists.`)
      } else {
        emit('rename', `${directory}${to}`)
      }
    }
  }
}

function remove() {
  isOpen.value = false
  if (confirm(`Delete '${name.value}'? This can't be undone.`)) {
    emit('remove')
  }
}

function getName(url: string) {
  return decodeURIComponent(url.slice(directory.length))
}
</script>

<style scoped>
.project-menu {
  position: relative;
}

.name {
  gap: 6px;
  height: 22px;
  margin-left: -6px;
  padding: 0 6px;
}

.rename {
  width: 150px;
  height: 22px;
}

.backdrop {
  position: fixed;
  inset: 0;
  z-index: 40;
}

.menu {
  position: absolute;
  top: 26px;
  left: -6px;
  z-index: 41;
  display: flex;
  flex-direction: column;
  width: 200px;
  padding: 4px;
  box-shadow: var(--shadow-raised);
}

ul {
  max-height: 240px;
  margin: 0;
  padding: 0;
  overflow: auto;
  list-style: none;
}

li {
  padding: 5px 8px;
  border-radius: var(--radius);
  cursor: default;
}

li:hover,
.menu button:hover {
  background: var(--selected);
}

li.current {
  font-weight: 600;
}

hr {
  width: 100%;
  margin: 4px 0;
  border: none;
  border-top: 1px solid var(--divider);
}

.menu button {
  justify-content: flex-start;
}

.danger {
  color: var(--bad);
}
</style>
