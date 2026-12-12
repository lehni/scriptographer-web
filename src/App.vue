<template>
  <header>
    <button @click="input?.click()">Import SVG…</button>
    <input
      ref="input"
      type="file"
      accept=".svg,image/svg+xml"
      hidden
      @change="onPickFile"
    />
  </header>
  <ProjectView
    v-if="isLoaded"
    ref="view"
    :root="root"
    :url="url"
    :storage="storage"
  />
</template>

<script setup lang="ts">
import { ref, shallowRef, useTemplateRef } from 'vue'
import { parseRoot } from './project/records.ts'
import type { Root } from './project/records.ts'
import { BrowserStorage } from './storage/BrowserStorage.ts'
import ProjectView from './ui/ProjectView.vue'

// One project, until the shell lists them:
const url = 'scriptographer://local/projects/Untitled'
const storage = new BrowserStorage()
const root = shallowRef<Root>()
const isLoaded = ref(false)
const view = useTemplateRef('view')
const input = useTemplateRef('input')

storage.read(url).then(bytes => {
  root.value = bytes ? parseRoot(bytes) : undefined
  isLoaded.value = true
})

function onPickFile() {
  const [file] = input.value!.files!
  if (file) {
    view.value!.importSVG(file)
    input.value!.value = ''
  }
}
</script>

<style scoped>
header {
  display: flex;
  gap: 8px;
  padding: 6px 8px;
  border-bottom: 1px solid var(--border);
  background: var(--surface);
}

.project-view {
  flex: 1;
}
</style>
