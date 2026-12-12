<template>
  <nav class="toolbar card">
    <button
      v-for="(url, index) in tools"
      :key="url"
      :class="{ active: url === tool }"
      :title="
        index < 9 ? `${getFileName(url)} (${index + 1})` : getFileName(url)
      "
      @click="emit('pick', url)"
    >
      {{ getScriptName(url) }}
    </button>
    <span v-if="!tools.length" class="hint">
      Run a script with a tool, and it shows here
    </span>
  </nav>
</template>

<script setup lang="ts">
import { onKeyStroke } from '@vueuse/core'
import { getFileName, getScriptName } from '../scripts/useScripts.ts'
import { isEditing } from './dom.ts'

// The tools that running scripts installed, the picked one marked:
const { tools, tool } = defineProps<{
  tools: string[]
  tool: string | null
}>()

const emit = defineEmits<{ pick: [url: string] }>()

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
    const url = tools[+event.key - 1]
    if (url) {
      event.preventDefault()
      emit('pick', url)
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

button.active {
  background: var(--accent);
  color: var(--accent-text);
}

.hint {
  padding: 0 10px;
  line-height: 32px;
  color: var(--text-muted);
}
</style>
