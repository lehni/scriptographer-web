<template>
  <section class="script-editor">
    <header>
      <span>{{ name }}</span>
      <button title="Run (⌘↩)" @click="emit('run')">Run</button>
    </header>
    <textarea
      :value="source"
      spellcheck="false"
      autocapitalize="off"
      autocomplete="off"
      @input="onInput"
      @keydown="onKeyDown"
    />
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'

const { url, source } = defineProps<{ url: string; source: string }>()

const emit = defineEmits<{
  change: [source: string]
  run: []
}>()

const name = computed(() => decodeURIComponent(url.split('/').at(-1)!))

function onInput(event: Event) {
  emit('change', (event.target as HTMLTextAreaElement).value)
}

function onKeyDown(event: KeyboardEvent) {
  const textarea = event.target as HTMLTextAreaElement
  if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
    event.preventDefault()
    emit('run')
  } else if (event.key === 'Tab' && !event.metaKey && !event.ctrlKey) {
    event.preventDefault()
    // As typed, so that the textarea's own undo keeps it:
    document.execCommand('insertText', false, '  ')
    emit('change', textarea.value)
  }
}
</script>

<style scoped>
.script-editor {
  display: flex;
  flex-direction: column;
  min-height: 0;
}

header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 4px 8px;
  color: var(--text-muted);
}

textarea {
  flex: 1;
  resize: none;
  margin: 0;
  padding: 8px;
  border: none;
  border-top: 1px solid var(--border);
  outline: none;
  background: var(--surface);
  color: var(--text);
  font:
    12px/1.5 ui-monospace,
    monospace;
  tab-size: 2;
}
</style>
