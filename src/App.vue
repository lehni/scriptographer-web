<template>
  <div v-if="isLoaded" class="shell" :class="{ coding: rightTab === 'code' }">
    <aside class="left card">
      <header class="brand">
        <span class="mark">S</span>
        <div class="titles">
          <ProjectMenu
            :storage="storage"
            :url="projectURL"
            @open="openProject"
            @rename="renameProject"
            @remove="removeProject"
          />
          <span>Scriptographer</span>
        </div>
      </header>
      <button class="search" @click="isCommandPaletteOpen = true">
        <Icon name="search" :size="14" />
        <span>Search and run</span>
        <kbd>⌘K</kbd>
      </button>
      <nav class="tabs">
        <button
          :class="{ active: leftTab === 'layers' }"
          @click="leftTab = 'layers'"
        >
          Layers
        </button>
        <button
          :class="{ active: leftTab === 'scripts' }"
          @click="leftTab = 'scripts'"
        >
          Scripts
        </button>
        <span class="spacer" />
        <button
          v-if="leftTab === 'layers'"
          class="icon"
          title="New layer"
          @click="addLayer"
        >
          <Icon name="plus" />
        </button>
        <button v-else class="icon" title="New script" @click="create">
          <Icon name="plus" />
        </button>
      </nav>
      <LayersPanel v-if="leftTab === 'layers' && project" :project="project" />
      <ScriptsPanel
        v-else-if="leftTab === 'scripts'"
        ref="scriptsPanel"
        :scripts="scripts"
        :selected="selected"
        :running="running"
        @select="edit"
        @run="run"
        @stop="stop"
        @remove="removeScript"
      />
    </aside>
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
        Pick a tool below and draw, or press <kbd>⌘K</kbd> to run a script.
        <br />
        Drop SVG files here to bring them in.
      </p>
      <Toolbar
        :scripts="scripts"
        :running="running"
        :tool="tool"
        @run="run"
        @pick="url => runner!.pick(url) || run(url)"
        @stop="stop"
      />
      <PaletteView
        v-for="([key, { palette }], index) in palettes"
        :key="key"
        :palette="palette"
        :position="{ x: 12, y: 12 + index * 40 }"
        @event="(type, name, value) => onPaletteEvent(key, type, name, value)"
      />
    </main>
    <aside class="right card">
      <header class="actions">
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
        <span class="spacer" />
        <button class="icon" title="Import SVG…" @click="input?.click()">
          <Icon name="import" />
        </button>
        <button class="primary" :disabled="!project" @click="view?.exportSVG()">
          <Icon name="export" :size="14" /> Export
        </button>
        <input
          ref="input"
          type="file"
          accept=".svg,image/svg+xml"
          hidden
          @change="onPickFile"
        />
      </header>
      <nav class="tabs">
        <button
          :class="{ active: rightTab === 'design' }"
          @click="rightTab = 'design'"
        >
          Design
        </button>
        <button :class="{ active: rightTab === 'code' }" @click="showCode">
          Code
          <span v-if="hasUnseenError" class="badge" />
        </button>
      </nav>
      <PropertiesPanel
        v-if="rightTab === 'design' && project"
        :project="project"
      />
      <template v-else-if="rightTab === 'code'">
        <ScriptEditor
          v-if="selected"
          :key="selected"
          :url="selected"
          :source="scripts.read(selected) ?? ''"
          :is-running="running.includes(selected)"
          @change="scripts.write(selected, $event)"
          @run="run(selected)"
          @stop="stop(selected)"
          @download="download(selected)"
          @share="share(selected)"
        />
        <ConsolePanel :output="output" @evaluate="evaluate" />
      </template>
    </aside>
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
import {
  arrange,
  deleteSelection,
  duplicate,
  group,
  selectAll,
  ungroup
} from './project/edit.ts'
import type { Project } from './project/Project.ts'
import { parseRoot } from './project/records.ts'
import type { Root } from './project/records.ts'
import { Console } from './scripts/Console.ts'
import { createShareHash, readShareHash } from './scripts/share.ts'
import { loadCore } from './scripts/core.ts'
import type { Core, Palette } from './scripts/core.ts'
import { createNatives } from './scripts/natives.ts'
import { ScriptRunner } from './scripts/ScriptRunner.ts'
import { getFileName, isTool, useScripts } from './scripts/useScripts.ts'
import { scope } from './scope.ts'
import { downloadFile } from './ui/dom.ts'
import { BrowserStorage } from './storage/BrowserStorage.ts'
import { projectsDirectory } from './storage/Storage.ts'
import CommandPalette from './ui/CommandPalette.vue'
import type { Command } from './ui/CommandPalette.vue'
import ConsolePanel from './ui/ConsolePanel.vue'
import Icon from './ui/Icon.vue'
import LayersPanel from './ui/LayersPanel.vue'
import PaletteView from './ui/PaletteView.vue'
import PromptDialog from './ui/PromptDialog.vue'
import type { Component } from './ui/ComponentsForm.vue'
import ProjectMenu from './ui/ProjectMenu.vue'
import ProjectView from './ui/ProjectView.vue'
import PropertiesPanel from './ui/PropertiesPanel.vue'
import ScriptEditor from './ui/ScriptEditor.vue'
import ScriptsPanel from './ui/ScriptsPanel.vue'
import Toolbar from './ui/Toolbar.vue'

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

const root = shallowRef<Root>()
const projectURL = ref(`${projectsDirectory}Untitled`)
// Changes when another project opens, for a new view:
const projectKey = ref(0)
const isLoaded = ref(false)
const selected = ref<string | null>(null)
const project = shallowRef<Project>()
const runner = shallowRef<ScriptRunner>()
const running = computed(() => runner.value?.running.value ?? [])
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
const leftTab = ref<'layers' | 'scripts'>('layers')
const rightTab = ref<'design' | 'code'>('design')
// Errors that came while the console wasn't shown:
const hasUnseenError = ref(false)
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
  scripts.load(exampleScripts)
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
  // The tool used last comes back with the project:
  const tool = (await storage.getSetting('tool')) as string | undefined
  if (tool && isTool(scripts.read(tool) ?? '')) {
    run(tool)
  }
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
  runner.value?.run(url, scripts.read(url) ?? '')
}

function edit(url: string) {
  selected.value = url
  leftTab.value = 'scripts'
  showCode()
}

function showCode() {
  rightTab.value = 'code'
  hasUnseenError.value = false
}

function report(error: unknown) {
  output.report(core.formatError(error))
  hasUnseenError.value = rightTab.value !== 'code'
}

async function create() {
  const url = scripts.create()
  edit(url)
  await nextTick()
  scriptsPanel.value!.startRename(url)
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
  { label: 'New script', icon: 'plus', run: create },
  {
    label: 'Add missing example scripts',
    icon: 'script',
    run: () => scripts.add(exampleScripts)
  },
  { label: 'Import SVG…', icon: 'import', run: () => input.value!.click() },
  { label: 'Export SVG', icon: 'export', run: () => view.value!.exportSVG() },
  { label: 'Export PNG', icon: 'export', run: () => view.value!.exportPNG() },
  { label: 'Undo', icon: 'undo', keys: '⌘Z', run: () => project.value?.undo() },
  {
    label: 'Redo',
    icon: 'redo',
    keys: '⇧⌘Z',
    run: () => project.value?.redo()
  },
  ...(
    project.value
      ? editCommands(project.value)
      : []
  ),
  {
    label: 'Zoom to fit',
    icon: 'zoom',
    keys: '⇧1',
    run: () => view.value!.fit()
  },
  {
    label: 'Stop Running Scripts',
    icon: 'stop',
    run: () => runner.value?.stopAll()
  },
  { label: 'Clear console', icon: 'close', run: () => output.clear() }
])

function editCommands(project: Project): Command[] {
  return [
    {
      label: 'Select All',
      icon: 'selectAll',
      keys: '⌘A',
      run: () => selectAll(project)
    },
    {
      label: 'Delete',
      icon: 'delete',
      keys: '⌫',
      run: () => deleteSelection(project)
    },
    {
      label: 'Duplicate',
      icon: 'duplicate',
      keys: '⌘D',
      run: () => duplicate(project)
    },
    { label: 'Group', icon: 'group', keys: '⌘G', run: () => group(project) },
    {
      label: 'Ungroup',
      icon: 'ungroup',
      keys: '⇧⌘G',
      run: () => ungroup(project)
    },
    {
      label: 'Bring Forward',
      icon: 'forward',
      keys: '⌘]',
      run: () => arrange(project, 'forward')
    },
    {
      label: 'Bring to Front',
      icon: 'front',
      keys: '⇧⌘]',
      run: () => arrange(project, 'front')
    },
    {
      label: 'Send Backward',
      icon: 'backward',
      keys: '⌘[',
      run: () => arrange(project, 'backward')
    },
    {
      label: 'Send to Back',
      icon: 'back',
      keys: '⇧⌘[',
      run: () => arrange(project, 'back')
    }
  ]
}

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
  type: 'change' | 'click' | 'close',
  name?: string,
  value?: unknown
) {
  const { url, palette } = palettes.get(key)!
  runner.value!.handlePaletteEvent(url, palette.id, type, name, value)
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
.shell.coding {
  grid-template-columns: 240px 1fr 440px;
}

.shell {
  display: grid;
  grid-template-columns: 240px 1fr 264px;
  transition: grid-template-columns 0.2s ease;
  gap: 8px;
  height: 100%;
  padding: 8px;
  box-sizing: border-box;
}

aside {
  display: flex;
  flex-direction: column;
  min-height: 0;
}

.brand {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 12px 8px;
}

.mark {
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  border-radius: 8px;
  background: var(--accent);
  color: var(--accent-text);
  font-weight: 700;
  font-size: 14px;
}

.titles {
  display: flex;
  flex-direction: column;
}

.titles span {
  color: var(--text-muted);
  font-size: 11px;
}

.search {
  justify-content: flex-start;
  gap: 8px;
  height: 30px;
  margin: 4px 8px 8px;
  padding: 0 8px;
  background: var(--field);
  color: var(--text-muted);
}

.search span {
  flex: 1;
  text-align: left;
}

.tabs {
  display: flex;
  align-items: center;
  padding: 0 6px;
  border-bottom: 1px solid var(--border);
}

.tabs button {
  position: relative;
  height: 34px;
}

.tabs button.active::after {
  content: '';
  position: absolute;
  right: 8px;
  bottom: -1px;
  left: 8px;
  height: 2px;
  border-radius: 1px;
  background: var(--text);
}

.badge {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--error);
}

.left > :last-child,
.right > .console-panel {
  flex: 1;
}

.right > .script-editor {
  flex: 3;
}

.right > .console-panel {
  flex: 2;
}

.actions {
  display: flex;
  align-items: center;
  gap: 2px;
  padding: 8px;
}

.spacer {
  flex: 1;
}

.stage {
  position: relative;
  display: flex;
  min-width: 0;
  overflow: hidden;
  border-radius: var(--radius-card);
}

.empty-hint {
  position: absolute;
  top: 50%;
  left: 50%;
  margin: 0;
  transform: translate(-50%, -50%);
  color: var(--text-muted);
  font-size: 13px;
  line-height: 1.7;
  text-align: center;
  pointer-events: none;
}

.stage > .project-view {
  flex: 1;
}
</style>
