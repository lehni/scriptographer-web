<template>
  <section class="console-panel">
    <pre ref="text" @scroll="onScroll"><span
      v-for="(line, index) in output.lines.value"
      :key="index"
      :class="line.kind"
    >{{ line.text }}
</span></pre>
    <label class="entry">
      <span>›</span>
      <textarea
        v-model="code"
        :rows="Math.min(code.split('\n').length, 8)"
        spellcheck="false"
        placeholder="Type code to run: ⇧↩ for a new line, ↑ for earlier"
        @keydown.enter.exact.prevent="evaluate"
        @keydown.up="recall(-1, $event)"
        @keydown.down="recall(1, $event)"
      />
    </label>
  </section>
</template>

<script setup lang="ts">
import { ref, useTemplateRef, watch } from 'vue'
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

// The arrows recall from the first and the last line, and move the caret
// between the others:
function recall(step: number, event: KeyboardEvent) {
  const { value, selectionStart } = event.target as HTMLTextAreaElement
  const rest =
    step < 0 ? value.slice(0, selectionStart) : value.slice(selectionStart)
  if (!rest.includes('\n')) {
    event.preventDefault()
    recalled = Math.min(Math.max(recalled + step, 0), typed.length)
    code.value = typed[recalled] ?? ''
  }
}

const text = useTemplateRef('text')
// Follow new lines, unless the person scrolled up to read older ones:
let isFollowing = true

// The event can come when the panel is gone already, with its element:
function onScroll({ currentTarget }: Event) {
  const { scrollTop, scrollHeight, clientHeight } = currentTarget as Element
  isFollowing = scrollHeight - scrollTop - clientHeight < 4
}

watch(
  output.lines,
  () => {
    if (isFollowing) {
      text.value!.scrollTop = text.value!.scrollHeight
    }
  },
  { flush: 'post' }
)
</script>

<style scoped>
.console-panel {
  display: flex;
  flex-direction: column;
  min-height: 0;
  background: var(--panel);
}

pre {
  flex: 1;
  margin: 0;
  padding: 2px 10px 6px;
  overflow: auto;
  font: 11px/1.65 var(--mono);
  white-space: pre-wrap;
}

.error {
  color: var(--bad);
}

.input {
  color: var(--muted);
}

.input::before {
  content: '› ';
}

label.entry {
  display: flex;
  align-items: flex-start;
  gap: 6px;
  margin: 0 8px 8px;
  padding: 0 8px;
  border-radius: var(--radius);
  background: var(--field);
  font: 11px/1.5 var(--mono);
}

/* The whole entry is the field, so it shows the focus, not the text in it: */
label.entry:focus-within {
  box-shadow: inset 0 0 0 1px var(--accent);
}

label.entry span {
  line-height: 24px;
}

label.entry textarea {
  flex: 1;
  padding: 4px 0;
  border: 0;
  resize: none;
  outline: 0;
  background: none;
  box-shadow: none;
  color: var(--text);
  font: inherit;
}
</style>
