<template>
  <section class="script-editor">
    <div class="section-title">
      <span class="spacer" />
      <button class="icon" title="Copy a link to share" @click="emit('share')">
        <Icon name="link" :size="14" />
      </button>
      <button class="icon" title="Download" @click="emit('download')">
        <Icon name="download" :size="14" />
      </button>
      <button
        v-if="isBuiltIn"
        title="Make a copy of your own, which stands in for this one while it runs"
        @click="emit('duplicate')"
      >
        Duplicate to Edit
      </button>
      <button v-else-if="isRunning" title="Stop" @click="emit('stop')">
        <Icon name="stop" :size="14" /> Stop
      </button>
      <button v-else class="primary" title="Run (⌘↩)" @click="emit('run')">
        <Icon name="play" :size="14" /> Run
      </button>
    </div>
    <div ref="container" class="code" />
  </section>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, useTemplateRef } from 'vue'
import { indentWithTab } from '@codemirror/commands'
import { javascript } from '@codemirror/lang-javascript'
import {
  HighlightStyle,
  indentUnit,
  syntaxHighlighting
} from '@codemirror/language'
import { EditorState } from '@codemirror/state'
import { EditorView, keymap } from '@codemirror/view'
import { tags } from '@lezer/highlight'
import { basicSetup } from 'codemirror'
import Icon from './Icon.vue'

const { url, source, isRunning, isBuiltIn } = defineProps<{
  url: string
  source: string
  isRunning: boolean
  // Built-in scripts can be read, but not changed, run or stopped:
  isBuiltIn?: boolean
}>()

const emit = defineEmits<{
  change: [source: string]
  run: []
  duplicate: []
  stop: []
  download: []
  share: []
}>()

const container = useTemplateRef('container')

onMounted(() => {
  const view = new EditorView({
    parent: container.value!,
    state: EditorState.create({
      doc: source,
      extensions: [
        keymap.of([
          {
            key: 'Mod-Enter',
            run: () => {
              emit('run')
              return true
            }
          },
          indentWithTab
        ]),
        basicSetup,
        javascript(),
        syntaxHighlighting(highlightStyle),
        EditorState.readOnly.of(isBuiltIn),
        EditorState.tabSize.of(2),
        indentUnit.of('  '),
        EditorView.updateListener.of(update => {
          if (update.docChanged) {
            emit('change', update.state.doc.toString())
          }
        }),
        theme
      ]
    })
  })
  onBeforeUnmount(() => view.destroy())
})
</script>

<script lang="ts">
// The editor in the shell's colours, which follow light and dark:
const theme = EditorView.theme({
  '&': {
    height: '100%',
    background: 'var(--sunken)',
    color: 'var(--text)',
    fontSize: '12px'
  },
  '&.cm-focused': { outline: 'none' },
  '.cm-scroller': { fontFamily: 'var(--mono)', lineHeight: '1.6' },
  '.cm-content': { caretColor: 'var(--accent)' },
  '.cm-gutters': {
    background: 'var(--sunken)',
    color: 'var(--muted)',
    border: 'none'
  },
  '.cm-activeLine, .cm-activeLineGutter': { background: 'transparent' },
  '&.cm-focused .cm-activeLine': { background: 'var(--control)' },
  '.cm-selectionBackground, &.cm-focused .cm-selectionBackground, ::selection':
    { background: 'var(--selected) !important' },
  '.cm-cursor': { borderLeftColor: 'var(--accent)' },
  '.cm-tooltip': {
    border: 'none',
    borderRadius: 'var(--radius)',
    background: 'var(--panel)',
    boxShadow: 'var(--shadow-raised)'
  },
  '.cm-tooltip-autocomplete > ul > li[aria-selected]': {
    background: 'var(--selected)',
    color: 'var(--text)'
  },
  '.cm-matchingBracket': { background: 'var(--selected)' }
})

const highlightStyle = HighlightStyle.define([
  { tag: [tags.keyword, tags.operatorKeyword], color: 'var(--code-keyword)' },
  { tag: [tags.string, tags.regexp], color: 'var(--code-string)' },
  { tag: [tags.number, tags.bool, tags.null], color: 'var(--code-number)' },
  { tag: tags.comment, color: 'var(--muted)', fontStyle: 'italic' },
  {
    tag: [tags.function(tags.variableName), tags.function(tags.propertyName)],
    color: 'var(--code-function)'
  },
  { tag: tags.definition(tags.variableName), color: 'var(--code-definition)' }
])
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

.code {
  flex: 1;
  min-height: 0;
  margin: 0 6px;
  overflow: hidden;
  border-radius: var(--radius);
}
</style>
