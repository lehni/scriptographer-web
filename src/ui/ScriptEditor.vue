<template>
  <section class="script-editor">
    <div ref="container" class="code" />
  </section>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, useTemplateRef, watch } from 'vue'
import { createEditor } from 'paperscript-editor'

const { url, source, isBuiltIn } = defineProps<{
  url: string
  source: string
  // Built-in scripts can be read, but not changed:
  isBuiltIn?: boolean
}>()

const emit = defineEmits<{
  change: [source: string]
  run: []
}>()

const container = useTemplateRef('container')

onMounted(async () => {
  let current = source
  const editor = createEditor(container.value!, {
    code: source,
    readOnly: isBuiltIn,
    keys: { 'Mod-Enter': () => emit('run') },
    onChange(code) {
      current = code
      // Opening another script changes the code too, but not the script:
      if (code !== source) {
        emit('change', code)
      }
    }
  })
  // Another script opens in the same editor, with a history of its own, and
  // so does what an agent or another tab made of this one:
  const unwatch = watch(
    () => [url, source],
    ([url], [previous]) => {
      if (url !== previous || source !== current) {
        editor.setCode(source)
        editor.setReadOnly(isBuiltIn)
      }
    },
    { flush: 'post' }
  )
  let isMounted = true
  onBeforeUnmount(() => {
    isMounted = false
    unwatch()
    editor.destroy()
  })
  // The declarations are large, so they load apart from the app:
  const { declarations } = await import('./declarations.ts')
  if (isMounted) {
    editor.setDeclarations(declarations)
  }
})
</script>

<style scoped>
.script-editor {
  display: flex;
  flex-direction: column;
  min-height: 0;
}

.code {
  flex: 1;
  min-height: 0;
  margin: 0 6px;
  overflow: hidden;
  border-radius: var(--radius);
  font-family: var(--mono);
  font-size: 12px;
  line-height: 1.6;

  /* The editor in the colors of the app, where they differ from its own: */
  --editor-background: var(--code-background);
  --editor-text: var(--code-text);
  --editor-selection: var(--selected);
  --editor-active-line: var(--code-active);
  --editor-gutter-background: var(--code-background);
  --editor-gutter-text: var(--code-gutter);
  --editor-gutter-active-text: var(--text);
  --editor-gutter-border: var(--code-edge);
  --editor-tooltip-background: var(--panel);
  --editor-tooltip-text: var(--text);
  --editor-tooltip-border: var(--divider);
}
</style>
