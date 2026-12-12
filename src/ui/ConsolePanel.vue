<template>
  <section class="console-panel" :class="{ open }">
    <div class="section-title">
      <button
        class="icon"
        :title="open ? 'Hide Console' : 'Show Console'"
        @click="open = !open"
      >
        <Icon name="chevron" :size="14" :class="{ open }" />
      </button>
      Console
      <span v-if="!open && last" class="last" :class="last.kind">
        {{ last.text }}
      </span>
      <span class="spacer" />
      <button :disabled="!output.lines.value.length" @click="output.clear()">
        Clear
      </button>
    </div>
    <pre v-show="open" ref="text" @scroll="onScroll"><span
      v-for="(line, index) in output.lines.value"
      :key="index"
      :class="line.kind"
    >{{ line.text }}
</span></pre>
    <label v-show="open" class="entry">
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
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue'
import type { Console } from '../scripts/Console.ts'
import Icon from './Icon.vue'

// Not `console`, which templates read as the global:
const { output } = defineProps<{ output: Console }>()

const emit = defineEmits<{ evaluate: [code: string] }>()

// Closed, the console is its head, showing the last line:
const open = defineModel<boolean>('open', { required: true })
const last = computed(() => output.lines.value.at(-1))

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

watch([output.lines, open], async () => {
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
  background: var(--panel);
}

/* As tall as what it holds, up to a limit: */
.console-panel.open {
  max-height: 200px;
}

.section-title {
  justify-content: flex-start;
  gap: 4px;
  flex: none;
  height: 28px;
  padding-left: 4px;
}

.icon svg.open {
  transform: rotate(90deg);
}

.last {
  min-width: 0;
  margin-left: 6px;
  overflow: hidden;
  color: var(--faint);
  font: 11px var(--mono);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.spacer {
  flex: 1;
}

pre {
  margin: 0;
  padding: 2px 10px 6px;
  overflow: auto;
  font: 11px/1.65 var(--mono);
  white-space: pre-wrap;
}

pre:empty {
  display: none;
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
  align-items: center;
  gap: 6px;
  margin: 0 8px 8px;
  padding: 0 8px;
  border: 1px solid var(--edge);
  border-radius: var(--radius);
  background: var(--sunken);
  font: 11px/1.5 var(--mono);
}

label.entry input {
  flex: 1;
  height: 24px;
  border: 0;
  outline: 0;
  background: none;
  color: var(--text);
  font: inherit;
}
</style>
