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
// The editor in the colors of Sketch's:
const theme = EditorView.theme({
  '&': {
    height: '100%',
    background: 'var(--code-background)',
    color: 'var(--code-text)',
    fontSize: '12px'
  },
  '&.cm-focused': { outline: 'none' },
  '.cm-scroller': { fontFamily: 'var(--mono)', lineHeight: '1.6' },
  '.cm-gutters': {
    background: 'var(--code-background)',
    color: 'var(--code-gutter)',
    borderRight: '1px solid var(--code-edge)'
  },
  '.cm-activeLine': { background: 'var(--code-active)' },
  '.cm-activeLineGutter': {
    background: 'var(--code-active)',
    color: 'var(--text)'
  },
  '.cm-selectionBackground, &.cm-focused .cm-selectionBackground, ::selection':
    { background: 'var(--selected) !important' },
  '.cm-cursor': { borderLeft: '2px solid #7c7c7c' },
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
  '&.cm-focused .cm-matchingBracket': {
    background: 'transparent',
    outline: '1px solid #b6b6b6'
  }
})

// The colors of the Lehni Syntax Light theme for VS Code, as in Sketch:
const highlightStyle = HighlightStyle.define([
  { tag: tags.keyword, color: '#fa8d3e' },
  { tag: tags.operator, color: '#ed9366' },
  { tag: [tags.number, tags.bool, tags.null, tags.atom], color: '#ff9940' },
  { tag: tags.string, color: '#86b300' },
  { tag: [tags.regexp, tags.escape], color: '#4cbf99' },
  { tag: tags.comment, color: '#abb0b6', fontStyle: 'italic' },
  { tag: tags.derefOperator, color: '#ed9366' },
  { tag: tags.local(tags.variableName), color: '#a37acc' },
  {
    tag: [
      tags.function(tags.variableName),
      tags.function(tags.propertyName),
      tags.function(tags.definition(tags.variableName)),
      tags.className
    ],
    color: '#f2ae49'
  },
  { tag: tags.typeName, color: '#399ee6' },
  { tag: tags.self, color: '#55b4d4', fontStyle: 'italic' },
  { tag: tags.separator, color: '#6c7680b3' },
  { tag: tags.invalid, color: '#f51818' }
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
