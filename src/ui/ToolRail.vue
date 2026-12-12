<template>
  <nav class="tool-rail">
    <button
      v-for="(url, index) in tools"
      :key="url"
      :class="{ active: url === tool }"
      :title="
        index < 9 ? `${getScriptName(url)} (${index + 1})` : getScriptName(url)
      "
      @click="emit('pick', url)"
    >
      <Icon
        v-if="icons[getScriptName(url)]"
        :name="icons[getScriptName(url)]"
        :size="18"
      />
      <template v-else>{{ getScriptName(url).slice(0, 2) }}</template>
    </button>
    <slot />
  </nav>
</template>

<script setup lang="ts">
import { onKeyStroke } from '@vueuse/core'
import { getScriptName } from '../scripts/useScripts.ts'
import { isEditing } from './dom.ts'
import Icon from './Icon.vue'
import type { Name } from './Icon.vue'

// The tools that running scripts installed, the picked one marked:
const { tools, tool } = defineProps<{
  tools: string[]
  tool: string | null
}>()

const emit = defineEmits<{ pick: [url: string] }>()

// The icons of the basic tools, by their scripts' names. Other tools show
// the start of theirs, until scripts can give their tools an icon:
const icons: Record<string, Name> = {
  Select: 'pointer',
  Rectangle: 'shape',
  Ellipse: 'ellipse',
  Line: 'line',
  Pen: 'pen',
  Text: 'text'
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
    const url = tools[+event.key - 1]
    if (url) {
      event.preventDefault()
      emit('pick', url)
    }
  }
)
</script>

<style scoped>
.tool-rail {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  padding: 6px 0;
  background: var(--panel);
}

button {
  width: 30px;
  height: 28px;
  padding: 0;
  font-size: 11px;
  font-weight: 600;
}

button.active {
  background: var(--pressed);
}
</style>
