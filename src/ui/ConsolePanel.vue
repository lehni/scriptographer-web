<template>
  <section class="console-panel">
    <div class="section-title">
      Console
      <button :disabled="!output.lines.value.length" @click="output.clear()">
        Clear
      </button>
    </div>
    <pre ref="text" @scroll="onScroll"><span
      v-for="(line, index) in output.lines.value"
      :key="index"
      :class="line.kind"
    >{{ line.text }}
</span></pre>
    <label class="entry">
      <span>›</span>
      <input
        v-model="code"
        spellcheck="false"
        placeholder="Type code to run, ↑ for earlier"
        @keydown.enter="evaluate"
        @keydown.up.prevent="recall(-1)"
        @keydown.down.prevent="recall(1)"
      />
    </label>
  </section>
</template>

<script setup lang="ts">
import { nextTick, ref, useTemplateRef, watch } from 'vue'
import type { Console } from '../scripts/Console.ts'

// Not `console`, which templates read as the global:
const { output } = defineProps<{ output: Console }>()

const emit = defineEmits<{ evaluate: [code: string] }>()

const code = ref('')
// What was typed before, to recall with the arrow keys:
const typed: string[] = []
let recalled = 0

function evaluate() {
  if (code.value.trim()) {
    typed.push(code.value)
    recalled = typed.length
    isFollowing = true
    emit('evaluate', code.value)
    code.value = ''
  }
}

function recall(step: number) {
  recalled = Math.min(Math.max(recalled + step, 0), typed.length)
  code.value = typed[recalled] ?? ''
}

const text = useTemplateRef('text')
// Follow new lines, unless the person scrolled up to read older ones:
let isFollowing = true

function onScroll() {
  const { scrollTop, scrollHeight, clientHeight } = text.value!
  isFollowing = scrollHeight - scrollTop - clientHeight < 4
}

watch(output.lines, async () => {
  if (isFollowing) {
    await nextTick()
    text.value!.scrollTop = text.value!.scrollHeight
  }
})
</script>

<style scoped>
.console-panel {
  display: flex;
  flex-direction: column;
  min-height: 0;
}

pre {
  flex: 1;
  margin: 0 6px 6px;
  padding: 6px 10px;
  overflow: auto;
  border-radius: var(--radius);
  background: var(--field);
  font: 11px/1.5 var(--mono);
  white-space: pre-wrap;
}

.error {
  color: var(--error);
}

.input {
  color: var(--text-muted);
}

.input::before {
  content: '› ';
}

label.entry {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 0 6px 6px;
  padding: 0 10px;
  border-radius: var(--radius);
  background: var(--field);
  font: 11px/1.5 var(--mono);
}

label.entry input {
  flex: 1;
  height: 28px;
  border: 0;
  outline: 0;
  background: none;
  color: var(--text);
  font: inherit;
}
</style>
