<template>
  <div v-if="isLoaded" class="shell" :class="{ coding: isCoding }">
    <header class="top">
      <AppMenu :groups="appCommands" />
      <ProjectMenu
        :storage="storage"
        :url="projectURL"
        @open="openProject"
        @rename="renameProject"
        @remove="removeProject"
      />
      <button class="search" @click="isCommandPaletteOpen = true">
        <Icon name="search" :size="13" />
        <span>Run a script or a command</span>
        <kbd>⌘K</kbd>
      </button>
      <span class="spacer" />
      <button
        class="icon"
        :title="undoLabel ? `Undo ${undoLabel} (⌘Z)` : 'Undo (⌘Z)'"
        :disabled="!undoLabel"
        @click="project?.undo()"
      >
        <Icon name="undo" />
      </button>
      <button
        class="icon"
        :title="redoLabel ? `Redo ${redoLabel} (⇧⌘Z)` : 'Redo (⇧⌘Z)'"
        :disabled="!redoLabel"
        @click="project?.redo()"
      >
        <Icon name="redo" />
      </button>
      <button class="primary" :disabled="!project" @click="view?.exportSVG()">
        <Icon name="export" :size="13" /> Export
      </button>
      <input
        ref="input"
        type="file"
        accept=".svg,image/svg+xml"
        hidden
        @change="onPickFile"
      />
    </header>
    <ToolRail :tools="tools" :tool="tool" @pick="url => runner!.pick(url)">
      <StyleChips v-if="project" :project="project" @click="showProperties" />
    </ToolRail>
    <div class="center">
      <main class="stage">
        <ProjectView
          :key="projectKey"
          ref="view"
          :root="root"
          :url="projectURL"
          :storage="storage"
          @load="onLoadProject"
        />
        <p v-if="isEmpty" class="empty-hint">
          Pick a tool on the left and draw, or press <kbd>⌘K</kbd> to run a
          script.
          <br />
          Drop SVG files here to bring them in.
        </p>
      </main>
      <ConsolePanel
        v-model:open="isConsoleOpen"
        :output="output"
        @evaluate="evaluate"
      />
    </div>
    <aside class="dock">
      <!-- The code takes the panels' place, and Design brings them back: -->
      <ScriptEditor
        v-if="isCoding && selected"
        :key="selected"
        :url="selected"
        :source="scripts.read(selected) ?? ''"
        :is-running="running.includes(selected)"
        @change="scripts.write(selected, $event)"
        @run="run(selected)"
        @stop="stop(selected)"
        @download="download(selected)"
        @share="share(selected)"
        @close="isCoding = false"
      />
      <template v-else>
        <nav class="tabs">
          <button
            v-for="(label, name) in dockTabs"
            :key="name"
            :class="{ active: dockTab === name }"
            @click="dockTab = name"
          >
            {{ label }}
          </button>
          <span class="spacer" />
          <button
            v-if="dockTab === 'layers'"
            class="icon"
            title="New layer"
            @click="addLayer"
          >
            <Icon name="plus" />
          </button>
          <button
            v-else-if="dockTab === 'scripts'"
            class="icon"
            title="New script"
            @click="create"
          >
            <Icon name="plus" />
          </button>
        </nav>
        <!-- The style, then the palettes of scripts in the order they
        opened: -->
        <div v-if="dockTab === 'properties'" class="properties">
          <PropertiesPanel v-if="project" :project="project" />
          <PaletteView
            v-for="[key, { url, palette }] in palettes"
            :key="key"
            :palette="palette"
            :take-canvas="name => runner!.takeCanvas(url, palette.id, name)"
            @event="
              (type, name, value, step) =>
                onPaletteEvent(key, type, name, value, step)
            "
          />
        </div>
        <LayersPanel
          v-else-if="dockTab === 'layers' && project"
          :project="project"
        />
        <ScriptsPanel
          v-else-if="dockTab === 'scripts'"
          ref="scriptsPanel"
          :scripts="scripts"
          :selected="selected"
          :running="running"
          :tools="tools"
          @select="edit"
          @run="run"
          @stop="stop"
          @remove="removeScript"
        />
      </template>
    </aside>
    <footer class="status">
      <button class="icon" title="Zoom out (−)" @click="view?.zoomBy(0.5)">
        −
      </button>
      <button class="zoom" title="Zoom to fit (⇧1)" @click="view?.fit()">
        {{ Math.round((view?.zoom ?? 1) * 100) }}%
      </button>
      <button class="icon" title="Zoom in (+)" @click="view?.zoomBy(2)">
        +
      </button>
      <span class="spacer" />
      <span v-if="tool">{{ getScriptName(tool) }}</span>
    </footer>
  </div>
  <PromptDialog
    v-if="question"
    :title="question.title"
    :components="question.components"
    @answer="answer"
  />
  <CommandPalette
    v-if="isCommandPaletteOpen"
    :commands="commands"
    @close="isCommandPaletteOpen = false"
  />
</template>

<script setup lang="ts">
import {
  computed,
  nextTick,
  reactive,
  ref,
  shallowRef,
  useTemplateRef,
  watch
} from 'vue'
import { Layer } from 'paper/hosted'
import { onKeyStroke, useEventListener, useRafFn } from '@vueuse/core'
import type { Project } from './project/Project.ts'
import { parseRoot } from './project/records.ts'
import type { Root } from './project/records.ts'
import { Console } from './scripts/Console.ts'
import { createShareHash, readShareHash } from './scripts/share.ts'
import { loadCore } from './scripts/core.ts'
import type { Core, Palette, PaletteEventType } from './scripts/core.ts'
import { createNatives } from './scripts/natives.ts'
import { ScriptRunner } from './scripts/ScriptRunner.ts'
import {
  getFileName,
  getScriptName,
  useScripts
} from './scripts/useScripts.ts'
import { scope } from './scope.ts'
import { downloadFile } from './ui/dom.ts'
import { BrowserStorage } from './storage/BrowserStorage.ts'
import { projectsDirectory } from './storage/Storage.ts'
import AppMenu from './ui/AppMenu.vue'
import CommandPalette from './ui/CommandPalette.vue'
import type { Command } from './ui/CommandPalette.vue'
import ConsolePanel from './ui/ConsolePanel.vue'
import Icon from './ui/Icon.vue'
import LayersPanel from './ui/LayersPanel.vue'
import PaletteView from './ui/PaletteView.vue'
import PromptDialog from './ui/PromptDialog.vue'
import type { Component, Step } from './ui/ComponentsForm.vue'
import ProjectMenu from './ui/ProjectMenu.vue'
import ProjectView from './ui/ProjectView.vue'
import PropertiesPanel from './ui/PropertiesPanel.vue'
import ScriptEditor from './ui/ScriptEditor.vue'
import ScriptsPanel from './ui/ScriptsPanel.vue'
import StyleChips from './ui/StyleChips.vue'
import ToolRail from './ui/ToolRail.vue'

const storage = new BrowserStorage()
const output = new Console()
const scripts = useScripts(storage)
const examples = import.meta.glob<string>('./scripts/examples/*.js', {
  query: '?raw',
  import: 'default',
  eager: true
})
// The examples by file name, for a start and to add back:
const exampleScripts = Object.fromEntries(
  Object.entries(examples).map(([path, source]) => [
    path.split('/').at(-1)!,
    source
  ])
)
// The examples that make the basic tools, running at startup until the
// person marks others:
const startupScripts = [
  'Select.js',
  'Rectangle.js',
  'Ellipse.js',
  'Line.js',
  'Pen.js',
  'Text.js'
]

const root = shallowRef<Root>()
const projectURL = ref(`${projectsDirectory}Untitled`)
// Changes when another project opens, for a new view:
const projectKey = ref(0)
const isLoaded = ref(false)
const selected = ref<string | null>(null)
const project = shallowRef<Project>()
const runner = shallowRef<ScriptRunner>()
const running = computed(() => runner.value?.running.value ?? [])
const tools = computed(() => runner.value?.tools.value ?? [])
const tool = computed(() => runner.value?.tool.value ?? null)
// The scripts' palettes, by their script's URL and their number:
const palettes = reactive(new Map<string, { url: string; palette: Palette }>())
// The prompt a script waits on, one at a time:
const question = shallowRef<{
  url?: string
  title: string
  components: Component[]
  resolve(values: Record<string, unknown> | null): void
}>()
const dockTabs = {
  properties: 'Properties',
  layers: 'Layers',
  scripts: 'Scripts'
}
const dockTab = ref<keyof typeof dockTabs>('properties')
// Whether the selected script's code shows in the dock:
const isCoding = ref(false)
const isConsoleOpen = ref(false)
const isCommandPaletteOpen = ref(false)
// Counts the project's changes, for what reads its history:
const projectVersion = ref(0)
// These read the project's version to update with its changes:
const isEmpty = computed(() => {
  projectVersion.value
  return !!project.value?.layers.every(layer => !layer.children!.length)
})
const undoLabel = computed(() => {
  projectVersion.value
  return project.value?.history.undoLabel ?? null
})
const redoLabel = computed(() => {
  projectVersion.value
  return project.value?.history.redoLabel ?? null
})
const view = useTemplateRef('view')
const scriptsPanel = useTemplateRef('scriptsPanel')
const input = useTemplateRef('input')
let core: Core

Promise.all([
  storage.getSetting('project'),
  scripts.load(exampleScripts, startupScripts)
]).then(async ([url]) => {
  await openProject((url as string | undefined) ?? projectURL.value)
  selected.value = scripts.urls.value[0] ?? null
  isLoaded.value = true
  receive()
})

// A link to a shared script adds it, also when it opens in this tab:
useEventListener(window, 'hashchange', receive)

async function receive() {
  const shared = await readShareHash(location.hash)
  if (shared) {
    history.replaceState(null, '', location.pathname + location.search)
    const { name, source } = shared
    // The same script twice is only opened:
    const url = (
      scripts.urls.value.find(url => scripts.read(url) === source) ??
      scripts.create(name)
    )
    scripts.write(url, source)
    edit(url)
    output.print(`Added '${getFileName(url)}' from a shared link.`)
  }
}

async function share(url: string) {
  const hash = await createShareHash(getFileName(url), scripts.read(url)!)
  await navigator.clipboard.writeText(
    `${location.origin}${location.pathname}${hash}`
  )
  output.print(`Copied a link to '${getFileName(url)}'.`)
}

async function openProject(url: string, shouldSave = true) {
  runner.value?.stopAll()
  if (shouldSave) {
    await view.value?.save()
  }
  const bytes = await storage.read(url)
  root.value = bytes ? parseRoot(bytes) : undefined
  projectURL.value = url
  projectKey.value++
  storage.setSetting('project', url)
}

async function renameProject(to: string) {
  await view.value!.save()
  await storage.rename(projectURL.value, to)
  projectURL.value = to
  storage.setSetting('project', to)
}

async function removeProject() {
  const url = projectURL.value
  runner.value?.stopAll()
  const entries = await storage.list('project', projectsDirectory)
  const next = entries.find(entry => entry.url !== url)
  // What waits to be saved goes first, so it can't bring the project back:
  await view.value!.save()
  await storage.remove(url)
  await openProject(next?.url ?? `${projectsDirectory}Untitled`, false)
}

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
          const url = runner.value?.asking ?? undefined
          question.value = { url, title, components, resolve }
        })
      }
    })
  )
  project.value = loaded
  loaded.on('change', () => projectVersion.value++)
  runner.value = new ScriptRunner({
    core,
    project: loaded,
    storage,
    onError: report,
    onStop(url) {
      // Core closes the script's palettes itself:
      for (const [key, entry] of palettes) {
        if (entry.url === url) {
          palettes.delete(key)
        }
      }
      // A prompt of a stopped script has no one to answer to:
      if (question.value?.url === url) {
        answer(null)
      }
    }
  })
  // The scripts marked to run at startup install their tools, of which the
  // one used last is picked again:
  const tool = (await storage.getSetting('tool')) as string | undefined
  await Promise.all(scripts.startup.value.map(run))
  const { tools } = runner.value
  runner.value.pick(
    tool && tools.value.includes(tool) ? tool : (tools.value[0] ?? '')
  )
}

watch(tool, url => {
  if (url) {
    storage.setSetting('tool', url)
  }
})

function answer(values: Record<string, unknown> | null) {
  const { url, resolve } = question.value!
  resolve(values)
  question.value = undefined
  // What a handler does with the answer is a step of its script, once the
  // script went on after its await:
  if (url) {
    setTimeout(() => runner.value?.commit(url))
  }
}

function run(url: string) {
  return runner.value?.run(url, scripts.read(url) ?? '')
}

function edit(url: string) {
  selected.value = url
  isCoding.value = true
}

function showProperties() {
  dockTab.value = 'properties'
  isCoding.value = false
}

// Errors open the console:
function report(error: unknown) {
  output.report(core.formatError(error))
  isConsoleOpen.value = true
}

// A new script gets its name in the list, and opens once it's named:
async function create() {
  selected.value = scripts.create()
  dockTab.value = 'scripts'
  isCoding.value = false
  await nextTick()
  scriptsPanel.value!.startRename(selected.value)
}

// Shares a script as a file, for others to drop into theirs:
function download(url: string) {
  downloadFile(
    new Blob([scripts.read(url)!], { type: 'text/javascript' }),
    getFileName(url)
  )
}

// Nothing that waits to be saved is lost when the page goes:
useEventListener(window, 'pagehide', () => {
  scripts.flush()
  view.value?.save()
})

// Dropped SVG files go into the project, and scripts into the scripts:
useEventListener(window, 'dragover', event => event.preventDefault())
useEventListener(window, 'drop', async (event: DragEvent) => {
  event.preventDefault()
  for (const file of event.dataTransfer!.files) {
    if (/\.svg$/i.test(file.name)) {
      view.value!.importSVG(file)
    } else if (/\.js$/i.test(file.name)) {
      const url = scripts.create(file.name)
      scripts.write(url, await file.text())
      edit(url)
    }
  }
})

function removeScript(url: string) {
  if (confirm(`Delete '${getFileName(url)}'? This can't be undone.`)) {
    stop(url)
    scripts.remove(url)
    if (url === selected.value) {
      selected.value = scripts.urls.value[0] ?? null
    }
  }
}

function addLayer() {
  scope.activate()
  new Layer()
  project.value!.commit('New Layer')
}

// The app's own commands, as its menu groups them:
const appCommands = computed<Command[][]>(() => [
  [
    { label: 'New script', icon: 'plus', run: create },
    { label: 'Import SVG…', icon: 'import', run: () => input.value!.click() },
    { label: 'Export SVG', icon: 'export', run: () => view.value!.exportSVG() },
    { label: 'Export PNG', icon: 'export', run: () => view.value!.exportPNG() }
  ],
  [
    {
      label: isConsoleOpen.value ? 'Hide Console' : 'Show Console',
      icon: 'console',
      run: () => (isConsoleOpen.value = !isConsoleOpen.value)
    },
    { label: 'Clear console', icon: 'close', run: () => output.clear() },
    {
      label: 'Stop Running Scripts',
      icon: 'stop',
      run: () => runner.value?.stopAll()
    },
    {
      label: 'Add missing example scripts',
      icon: 'script',
      run: () => scripts.add(exampleScripts)
    }
  ]
])

const commands = computed<Command[]>(() => [
  ...scripts.urls.value.map(url => ({
    label: `Run ${getFileName(url)}`,
    icon: 'play' as const,
    run: () => run(url)
  })),
  ...scripts.urls.value.map(url => ({
    label: `Edit ${getFileName(url)}`,
    icon: 'code' as const,
    run: () => edit(url)
  })),
  ...running.value.map(url => ({
    label: `Stop ${getFileName(url)}`,
    icon: 'stop' as const,
    run: () => stop(url)
  })),
  ...appCommands.value.flat(),
  ...(view.value?.commands ?? [])
])

function evaluate(code: string) {
  output.echo(code)
  runner.value?.evaluate(code)
}

function stop(url: string) {
  runner.value?.stop(url)
}

onKeyStroke(
  event => (event.metaKey || event.ctrlKey) && event.key === 'k',
  event => {
    event.preventDefault()
    isCommandPaletteOpen.value = !isCommandPaletteOpen.value
  }
)

// What the scripts' handlers throw later, in frames and tools:
useEventListener(window, 'error', (event: ErrorEvent) => {
  if (core) {
    report(event.error ?? event.message)
  }
})

// The palettes that scripts open or change show in the next frame:
useRafFn(() => {
  for (const entry of runner.value?.takePalettes() ?? []) {
    palettes.set(`${entry.url}#${entry.palette.id}`, entry)
  }
})

function onPaletteEvent(
  key: string,
  type: PaletteEventType,
  name?: string,
  value?: unknown,
  step?: Step
) {
  const { url, palette } = palettes.get(key)!
  runner.value!.handlePaletteEvent(url, palette.id, type, name, value, step)
  if (type === 'close') {
    palettes.delete(key)
  }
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
/* The lines between the shell's parts are its ground showing through: */
.shell {
  display: grid;
  grid-template: 32px 1fr 24px / 38px 1fr 310px;
  gap: 1px;
  height: 100%;
  background: var(--border);
}

.shell.coding {
  grid-template-columns: 38px 1fr 560px;
}

.top,
.status {
  grid-column: 1 / -1;
  display: flex;
  align-items: center;
}

.top {
  position: relative;
  gap: 4px;
  padding: 0 6px 0 8px;
  background: var(--background);
}

.top .primary {
  margin-left: 6px;
}

.search {
  position: absolute;
  left: 50%;
  justify-content: flex-start;
  gap: 6px;
  width: 300px;
  border: 1px solid var(--divider);
  border-radius: var(--radius);
  transform: translateX(-50%);
  background: var(--panel);
  color: var(--faint);
}

.search span {
  flex: 1;
  text-align: left;
}

.spacer {
  flex: 1;
}

.center {
  display: flex;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
  min-height: 0;
}

.stage {
  position: relative;
  display: flex;
  flex: 1;
  min-height: 0;
}

.stage > .project-view {
  flex: 1;
}

.empty-hint {
  position: absolute;
  top: 50%;
  left: 50%;
  margin: 0;
  transform: translate(-50%, -50%);
  color: var(--muted);
  font-size: 13px;
  line-height: 1.7;
  text-align: center;
  pointer-events: none;
}

.dock {
  display: flex;
  flex-direction: column;
  min-height: 0;
  background: var(--panel);
}

.dock > :last-child {
  flex: 1;
  min-height: 0;
}

.properties {
  overflow: auto;
}

.status {
  padding: 0 10px 0 4px;
  background: var(--panel);
  color: var(--muted);
  font-size: 11.5px;
}

.status button {
  height: 20px;
}

.status .zoom {
  min-width: 44px;
  color: var(--text);
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}
</style>
