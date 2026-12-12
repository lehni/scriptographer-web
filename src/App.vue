<template>
  <header class="toolbar">
    <strong>Scriptographer</strong>
    <button @click="input?.click()">Import SVG…</button>
    <button :disabled="!project" @click="view?.exportSVG()">Export SVG</button>
    <span class="spacer" />
    <button :disabled="!project" @click="project?.undo()">Undo</button>
    <button :disabled="!project" @click="project?.redo()">Redo</button>
    <input
      ref="input"
      type="file"
      accept=".svg,image/svg+xml"
      hidden
      @change="onPickFile"
    />
  </header>
  <main v-if="isLoaded">
    <aside class="left">
      <ScriptsPanel
        :scripts="scripts"
        :selected="selected"
        :running="running"
        @select="selected = $event"
        @run="run"
        @stop="runner?.stop()"
      />
      <LayersPanel v-if="project" :project="project" />
    </aside>
    <div class="center">
      <ProjectView
        ref="view"
        :root="root"
        :url="projectURL"
        :storage="storage"
        @load="onLoadProject"
      />
      <PaletteView
        v-for="(palette, index) in palettes.values()"
        :key="palette.id"
        :palette="palette"
        :position="{ x: 16, y: 16 + index * 40 }"
        @event="
          (type, name, value) => onPaletteEvent(palette, type, name, value)
        "
      />
    </div>
    <aside class="right">
      <PropertiesPanel v-if="project" :project="project" />
      <ScriptEditor
        v-if="selected"
        :key="selected"
        :url="selected"
        :source="scripts.read(selected) ?? ''"
        @change="scripts.write(selected, $event)"
        @run="run(selected)"
      />
      <p v-else class="empty">Select a script, or make one with +.</p>
      <ConsolePanel :output="output" />
    </aside>
  </main>
  <PromptDialog
    v-if="question"
    :title="question.title"
    :components="question.components"
    @answer="answer"
  />
</template>

<script setup lang="ts">
import { computed, reactive, ref, shallowRef, useTemplateRef } from 'vue'
import { useEventListener, useRafFn } from '@vueuse/core'
import type { Project } from './project/Project.ts'
import { parseRoot } from './project/records.ts'
import type { Root } from './project/records.ts'
import { Console } from './scripts/Console.ts'
import { loadCore } from './scripts/core.ts'
import type { Core } from './scripts/core.ts'
import { createNatives } from './scripts/natives.ts'
import { ScriptRunner } from './scripts/ScriptRunner.ts'
import { useScripts } from './scripts/useScripts.ts'
import { BrowserStorage } from './storage/BrowserStorage.ts'
import ConsolePanel from './ui/ConsolePanel.vue'
import LayersPanel from './ui/LayersPanel.vue'
import PaletteView from './ui/PaletteView.vue'
import PromptDialog from './ui/PromptDialog.vue'
import type { Component } from './ui/ComponentsForm.vue'
import type { Palette } from './ui/PaletteView.vue'
import ProjectView from './ui/ProjectView.vue'
import PropertiesPanel from './ui/PropertiesPanel.vue'
import ScriptEditor from './ui/ScriptEditor.vue'
import ScriptsPanel from './ui/ScriptsPanel.vue'

// One project, until the shell lists them:
const projectURL = 'scriptographer://local/projects/Untitled'
const storage = new BrowserStorage()
const output = new Console()
const scripts = useScripts(storage)
const examples = import.meta.glob<string>('./scripts/examples/*.js', {
  query: '?raw',
  import: 'default',
  eager: true
})

const root = shallowRef<Root>()
const isLoaded = ref(false)
const selected = ref<string | null>(null)
const project = shallowRef<Project>()
const runner = shallowRef<ScriptRunner>()
const running = computed(() => runner.value?.running.value ?? null)
const palettes = reactive(new Map<number, Palette>())
// The prompt a script waits on, one at a time:
const question = shallowRef<{
  title: string
  components: Component[]
  resolve(values: Record<string, unknown> | null): void
}>()
const view = useTemplateRef('view')
const input = useTemplateRef('input')
let core: Core

Promise.all([
  storage.read(projectURL),
  scripts.load(
    Object.fromEntries(
      Object.entries(examples).map(([path, source]) => [
        path.split('/').at(-1)!,
        source
      ])
    )
  )
]).then(([bytes]) => {
  root.value = bytes ? parseRoot(bytes) : undefined
  selected.value = scripts.urls.value[0] ?? null
  isLoaded.value = true
})

async function onLoadProject(loaded: Project) {
  core = await loadCore(
    createNatives({
      print: output.print,
      readModule(url) {
        const source = scripts.read(url)
        if (source === null) {
          throw new Error(`Unable to read '${url}'.`)
        }
        return source
      },
      prompt(title, components) {
        return new Promise(resolve => {
          question.value = { title, components, resolve }
        })
      }
    })
  )
  project.value = loaded
  runner.value = new ScriptRunner({
    core,
    project: loaded,
    storage,
    onError: error => output.report(core.formatError(error)),
    onStop: closePalettes
  })
}

function answer(values: Record<string, unknown> | null) {
  question.value!.resolve(values)
  question.value = undefined
}

function run(url: string) {
  runner.value?.run(url, scripts.read(url) ?? '')
}

// What the scripts' handlers throw later, in frames and tools:
useEventListener(window, 'error', (event: ErrorEvent) => {
  if (core) {
    output.report(core.formatError(event.error ?? event.message))
  }
})

// The palettes that scripts open or change show in the next frame:
useRafFn(() => {
  if (core) {
    for (const palette of core.takePalettes() as Palette[]) {
      palettes.set(palette.id, palette)
    }
  }
})

function onPaletteEvent(
  palette: Palette,
  type: 'change' | 'click' | 'close',
  name?: string,
  value?: unknown
) {
  core.handlePaletteEvent(palette.id, type, name, value)
  if (type === 'close') {
    palettes.delete(palette.id)
  }
}

function closePalettes() {
  for (const id of palettes.keys()) {
    core.handlePaletteEvent(id, 'close')
  }
  palettes.clear()
}

function onPickFile() {
  const [file] = input.value!.files!
  if (file) {
    view.value!.importSVG(file)
    input.value!.value = ''
  }
}
</script>

<style scoped>
.toolbar {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 8px;
  border-bottom: 1px solid var(--border);
  background: var(--surface);
}

.spacer {
  flex: 1;
}

main {
  flex: 1;
  display: flex;
  min-height: 0;
}

aside {
  display: flex;
  flex-direction: column;
  min-height: 0;
  background: var(--surface);
}

.left > .scripts-panel {
  flex: 1;
}

.left > .layers-panel {
  flex: 1;
}

.left {
  flex: 0 0 200px;
  border-right: 1px solid var(--border);
}

.right {
  flex: 0 0 380px;
  border-left: 1px solid var(--border);
}

.right > .script-editor,
.right > .empty {
  flex: 3;
}

.right > .console-panel {
  flex: 2;
}

.center {
  position: relative;
  flex: 1;
  display: flex;
  min-width: 0;
}

.center > .project-view {
  flex: 1;
}

.empty {
  padding: 8px;
  color: var(--text-muted);
}
</style>
