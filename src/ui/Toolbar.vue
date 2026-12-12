<template>
  <nav class="toolbar card">
    <button
      v-for="(url, index) in tools"
      :key="url"
      :class="{ active: url === running }"
      :title="
        index < 9 ? `${getFileName(url)} (${index + 1})` : getFileName(url)
      "
      @click="url === running ? emit('stop') : emit('run', url)"
    >
      <Icon name="tool" :size="14" />
      {{ getName(url) }}
    </button>
    <template v-if="running && !tools.includes(running)">
      <span class="divider" />
      <span class="running">
        <span class="pulse" />
        {{ getName(running) }}
      </span>
      <button class="icon" title="Stop" @click="emit('stop')">
        <Icon name="stop" :size="14" />
      </button>
    </template>
    <span v-if="!tools.length && !running" class="hint">
      Scripts with mouse handlers show here as tools
    </span>
  </nav>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { onKeyStroke } from '@vueuse/core'
import { getFileName, isTool } from '../scripts/useScripts.ts'
import type { Scripts } from '../scripts/useScripts.ts'
import Icon from './Icon.vue'

const { scripts, running } = defineProps<{
  scripts: Scripts
  running: string | null
}>()

const emit = defineEmits<{ run: [url: string]; stop: [] }>()

const tools = computed(() =>
  scripts.urls.value.filter(url => isTool(scripts.read(url) ?? ''))
)

// The number keys pick the tools, outside of fields:
onKeyStroke(
  event => (
    /^[1-9]$/.test(event.key) &&
    !event.metaKey &&
    !event.ctrlKey &&
    !event.shiftKey &&
    !(event.target as Element).closest('input, textarea, [contenteditable]')
  ),
  event => {
    const url = tools.value[+event.key - 1]
    if (url) {
      event.preventDefault()
      emit('run', url)
    }
  }
)

function getName(url: string) {
  return getFileName(url).replace(/\.js$/, '')
}
</script>

<style scoped>
.toolbar {
  position: absolute;
  bottom: 12px;
  left: 50%;
  z-index: 5;
  display: flex;
  align-items: center;
  gap: 2px;
  padding: 4px;
  transform: translateX(-50%);
  box-shadow: var(--shadow-raised);
}

button {
  height: 32px;
  padding: 0 10px;
}

button.icon {
  width: 32px;
}

button.active {
  background: var(--accent);
  color: var(--accent-text);
}

.divider {
  width: 1px;
  height: 20px;
  margin: 0 4px;
  background: var(--border);
}

.running {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 0 4px 0 6px;
  font-weight: 500;
}

.pulse {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--accent);
  animation: pulse 1.2s ease-in-out infinite;
}

@keyframes pulse {
  50% {
    opacity: 0.3;
  }
}

.hint {
  padding: 0 10px;
  line-height: 32px;
  color: var(--text-muted);
}
</style>
