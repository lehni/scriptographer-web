<template>
  <section class="script-editor">
    <div class="section-title">
      <span class="name">{{ getFileName(url) }}</span>
      <span class="spacer" />
      <button class="icon" title="Download, to share" @click="emit('download')">
        <Icon name="export" :size="14" />
      </button>
      <button v-if="isRunning" title="Stop" @click="emit('stop')">
        <Icon name="stop" :size="14" /> Stop
      </button>
      <button v-else class="primary" title="Run (⌘↩)" @click="emit('run')">
        <Icon name="play" :size="14" /> Run
      </button>
    </div>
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
import { getFileName } from '../scripts/useScripts.ts'
import Icon from './Icon.vue'

const { url, source, isRunning } = defineProps<{
  url: string
  source: string
  isRunning: boolean
}>()

const emit = defineEmits<{
  change: [source: string]
  run: []
  stop: []
  download: []
}>()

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

.spacer {
  flex: 1;
}

.name {
  overflow: hidden;
  text-overflow: ellipsis;
}

textarea {
  flex: 1;
  resize: none;
  margin: 0 6px;
  padding: 8px 10px;
  border: 1px solid transparent;
  background: var(--field);
  font: 12px/1.55 var(--mono);
  tab-size: 2;
  white-space: pre;
}
</style>
