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
        >
          <!-- The browser opens links in another tab, with its own keys: -->
          <a :href="createProjectHash(entry)" @click="choose(entry, $event)">
            {{ getFileName(entry) }}
          </a>
        </li>
      </ul>
      <template v-for="(group, index) in commands" :key="index">
        <hr />
        <button
          v-for="command in group"
          :key="command.label"
          @click="run(command)"
        >
          <Icon :name="command.icon" :size="14" />
          <span>{{ command.label }}</span>
          <kbd v-if="command.keys">{{ command.keys }}</kbd>
        </button>
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useEventListener } from '@vueuse/core'
import { computed, nextTick, ref, useTemplateRef } from 'vue'
import { createProjectHash } from '../project/address.ts'
import { getFileName } from '../scripts/useScripts.ts'
import { projectsDirectory } from '../storage/Storage.ts'
import type { Storage } from '../storage/Storage.ts'
import type { Command } from './CommandPalette.vue'
import Icon from './Icon.vue'

const { storage, url } = defineProps<{
  storage: Storage
  url: string
  // What there is to do with projects, in groups:
  commands: Command[][]
}>()

const emit = defineEmits<{
  open: [url: string]
  rename: [name: string]
}>()

const isOpen = ref(false)
const isRenaming = ref(false)
const projects = ref<string[]>([])
const nameInput = useTemplateRef('nameInput')
const name = computed(() => getFileName(url))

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
    const entries = await storage.list('project', projectsDirectory)
    const urls = entries
      .sort((a, b) => b.modified - a.modified)
      .map(entry => entry.url)
    // The open one, also before its first save:
    projects.value = urls.includes(url) ? urls : [url, ...urls]
  }
  isOpen.value = !isOpen.value
}

function choose(entry: string, event: MouseEvent) {
  isOpen.value = false
  if (!event.metaKey && !event.ctrlKey && !event.shiftKey) {
    event.preventDefault()
    emit('open', entry)
  }
}

function run(command: Command) {
  isOpen.value = false
  command.run()
}

async function startRename() {
  isRenaming.value = true
  await nextTick()
  nameInput.value!.select()
}

function finishRename(event: Event) {
  if (isRenaming.value) {
    isRenaming.value = false
    const to = (event.target as HTMLInputElement).value.trim()
    if (to && to !== name.value) {
      emit('rename', to)
    }
  }
}

defineExpose({ startRename })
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
  width: 230px;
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

li a {
  display: block;
  padding: 5px 8px;
  border-radius: var(--radius);
  color: inherit;
  text-decoration: none;
  cursor: default;
}

li a:hover,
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

.menu button span {
  flex: 1;
  text-align: left;
}
</style>
