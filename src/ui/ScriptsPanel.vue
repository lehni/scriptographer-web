<template>
  <section class="scripts-panel">
    <ul>
      <li
        v-for="url in scripts.urls.value"
        :key="url"
        :class="{ selected: url === selected, running: running.includes(url) }"
        @click="emit('select', url)"
        @dblclick="startRename(url)"
        @contextmenu.prevent="
          menu = { url, x: $event.clientX, y: $event.clientY }
        "
      >
        <Icon :name="tools.includes(url) ? 'tool' : 'script'" class="kind" />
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
          <span
            v-if="scripts.startup.value.includes(url)"
            class="startup"
            title="Runs at startup"
          >
            <Icon name="startup" :size="12" />
          </span>
          <button
            class="icon action"
            title="Delete"
            @click.stop="emit('remove', url)"
          >
            <Icon name="close" :size="12" />
          </button>
          <button
            class="icon action run"
            :title="running.includes(url) ? 'Stop' : 'Run'"
            @click.stop="
              running.includes(url) ? emit('stop', url) : emit('run', url)
            "
          >
            <Icon :name="running.includes(url) ? 'stop' : 'play'" :size="14" />
          </button>
        </template>
      </li>
      <!-- The scripts that come with the app, to read and to duplicate: -->
      <li class="group" @click="isBuiltInOpen = !isBuiltInOpen">
        <Icon name="chevron" :size="12" :class="{ open: isBuiltInOpen }" />
        Built-in
      </li>
      <template v-if="isBuiltInOpen">
        <li
          v-for="url in scripts.builtIn"
          :key="url"
          class="built-in"
          :class="{ selected: url === selected }"
          @click="emit('select', url)"
        >
          <Icon name="tool" class="kind" />
          <span class="name">{{ getFileName(url) }}</span>
        </li>
      </template>
    </ul>
    <ContextMenu v-if="menu" :x="menu.x" :y="menu.y" @close="menu = null">
      <button v-if="running.includes(menu.url)" @click="emit('stop', menu.url)">
        Stop
      </button>
      <button v-else @click="emit('run', menu.url)">Run</button>
      <button @click="emit('select', menu.url)">Edit</button>
      <button @click="startRename(menu.url)">Rename</button>
      <hr />
      <button
        @click="
          scripts.setStartup(
            menu.url,
            !scripts.startup.value.includes(menu.url)
          )
        "
      >
        <span class="check">
          <Icon
            v-if="scripts.startup.value.includes(menu.url)"
            name="check"
            :size="14"
          />
        </span>
        Run at Startup
      </button>
      <hr />
      <button class="danger" @click="emit('remove', menu.url)">Delete</button>
    </ContextMenu>
  </section>
</template>

<script setup lang="ts">
import { nextTick, ref, useTemplateRef } from 'vue'
import { getFileName } from '../scripts/useScripts.ts'
import type { Scripts } from '../scripts/useScripts.ts'
import ContextMenu from './ContextMenu.vue'
import Icon from './Icon.vue'

const { scripts, selected, running, tools } = defineProps<{
  scripts: Scripts
  selected: string | null
  running: string[]
  // The running scripts that installed a tool:
  tools: string[]
}>()

const emit = defineEmits<{
  select: [url: string]
  run: [url: string]
  stop: [url: string]
  remove: [url: string]
}>()

const renaming = ref<string | null>(null)
const isBuiltInOpen = ref(false)
// The context menu of a script, where it opened:
const menu = ref<{ url: string; x: number; y: number } | null>(null)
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
</script>

<style scoped>
li.group {
  gap: 4px;
  margin-top: 4px;
  color: var(--faint);
}

li.group svg.open {
  transform: rotate(90deg);
}

li.built-in {
  padding-left: 22px;
  color: var(--muted);
}

.scripts-panel {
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
  padding: 0 4px 0 10px;
  border-radius: var(--radius);
  cursor: default;
}

li:hover {
  background: var(--control);
}

li.selected {
  background: var(--selected);
}

.kind {
  color: var(--muted);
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
  color: var(--muted);
  visibility: hidden;
}

li:hover .action,
li.running .run {
  visibility: visible;
}

.startup {
  display: flex;
  color: var(--muted);
}

.check {
  display: flex;
  width: 14px;
}
</style>
