<template>
  <section class="console-panel">
    <header>
      <span>Console</span>
      <button @click="console.clear()">Clear</button>
    </header>
    <pre ref="output" @scroll="onScroll"><span
      v-for="(line, index) in console.lines.value"
      :key="index"
      :class="line.kind"
    >{{ line.text }}
</span></pre>
  </section>
</template>

<script setup lang="ts">
import { nextTick, useTemplateRef, watch } from 'vue'
import type { Console } from '../scripts/Console.ts'

const { console } = defineProps<{ console: Console }>()

const output = useTemplateRef('output')
// Follow new lines, unless the person scrolled up to read older ones:
let isFollowing = true

function onScroll() {
  const { scrollTop, scrollHeight, clientHeight } = output.value!
  isFollowing = scrollHeight - scrollTop - clientHeight < 4
}

watch(console.lines, async () => {
  if (isFollowing) {
    await nextTick()
    output.value!.scrollTop = output.value!.scrollHeight
  }
})
</script>

<style scoped>
.console-panel {
  display: flex;
  flex-direction: column;
  min-height: 0;
  border-top: 1px solid var(--border);
  background: var(--surface);
}

header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 4px 8px;
  color: var(--text-muted);
}

pre {
  flex: 1;
  margin: 0;
  padding: 4px 8px;
  overflow: auto;
  font:
    11px/1.5 ui-monospace,
    monospace;
  white-space: pre-wrap;
}

.error {
  color: var(--error);
}
</style>
