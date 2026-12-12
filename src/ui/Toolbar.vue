<template>
  <nav class="toolbar card">
    <button
      v-for="(url, index) in tools"
      :key="url"
      :class="{ active: url === tool, running: running.includes(url) }"
      :title="
        index < 9 ? `${getFileName(url)} (${index + 1})` : getFileName(url)
      "
      @click="choose(url)"
    >
      <Icon name="tool" :size="14" />
      {{ getScriptName(url) }}
    </button>
    <span v-if="!tools.length" class="hint">
      Scripts with mouse handlers show here as tools
    </span>
    <template v-for="url in others" :key="url">
      <span class="divider" />
      <span class="chip">
        <span class="pulse" />
        {{ getScriptName(url) }}
        <button
          class="icon stop"
          :title="`Stop ${getFileName(url)}`"
          @click="emit('stop', url)"
        >
          <Icon name="stop" :size="12" />
        </button>
      </span>
    </template>
  </nav>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { onKeyStroke } from '@vueuse/core'
import { getFileName, getScriptName, isTool } from '../scripts/useScripts.ts'
import type { Scripts } from '../scripts/useScripts.ts'
import { isEditing } from './dom.ts'
import Icon from './Icon.vue'

const { scripts, running, tool } = defineProps<{
  scripts: Scripts
  running: string[]
  tool: string | null
}>()

const emit = defineEmits<{
  run: [url: string]
  pick: [url: string]
  stop: [url: string]
}>()

const tools = computed(() =>
  scripts.urls.value.filter(url => isTool(scripts.read(url) ?? ''))
)

// The running scripts that aren't tools, each with its stop button:
const others = computed(() => running.filter(url => !tools.value.includes(url)))

// A running tool is picked again, without running it anew:
function choose(url: string) {
  if (running.includes(url)) {
    emit('pick', url)
  } else {
    emit('run', url)
  }
}

// The number keys pick the tools, outside of fields:
onKeyStroke(
  event => (
    /^[1-9]$/.test(event.key) &&
    !event.metaKey &&
    !event.ctrlKey &&
    !event.shiftKey &&
    !isEditing(event.target)
  ),
  event => {
    const url = tools.value[+event.key - 1]
    if (url) {
      event.preventDefault()
      choose(url)
    }
  }
)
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

button.running {
  position: relative;
}

/* A running tool that isn't picked keeps a dot: */
button.running:not(.active)::after {
  content: '';
  position: absolute;
  bottom: 4px;
  left: 50%;
  width: 4px;
  height: 4px;
  margin-left: -2px;
  border-radius: 50%;
  background: var(--accent);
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

.chip {
  display: flex;
  align-items: center;
  gap: 6px;
  padding-left: 6px;
  font-weight: 500;
}

.stop {
  width: 26px;
  height: 26px;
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
