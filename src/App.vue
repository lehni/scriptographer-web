<template>
  <div v-if="isLoaded" class="shell">
    <header class="top">
      <AppMenu :menus="menus" />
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
        data-history
        @click="project?.undo()"
      >
        <Icon name="undo" />
      </button>
      <button
        class="icon"
        :title="redoLabel ? `Redo ${redoLabel} (⇧⌘Z)` : 'Redo (⇧⌘Z)'"
        :disabled="!redoLabel"
        data-history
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
    <DockShell
      :layout="layout"
      :panels="panels"
      @close="onPaletteEvent($event, 'close')"
    >
      <main class="stage">
        <ProjectView
          :key="projectKey"
          ref="view"
          :file="file"
          :url="projectURL"
          :storage="storage"
          :cursor="cursor"
          :has-transform-box="!!tool && getScriptName(tool) === 'Select'"
          :selects-points="!!tool && getScriptName(tool) === 'Direct Select'"
          @load="onLoadProject"
        />
        <p v-if="isEmpty" class="empty-hint">
          Pick a tool below and draw, or press <kbd>⌘K</kbd> to run a script.
          <br />
          Drop SVG files here to bring them in.
        </p>
        <ToolBar
          :tools="tools"
          :tool="tool"
          @pick="url => runner!.pick(url)"
          @lend="url => runner!.lend(url)"
        >
          <StyleChips
            v-if="project"
            :project="project"
            @click="showPanel('properties')"
          />
        </ToolBar>
      </main>
      <template #actions="{ id }">
        <template v-if="id === 'layers'">
          <button class="icon" title="New layer" @click="addLayer">
            <Icon name="plus" />
          </button>
          <button
            class="icon"
            title="Delete"
            :disabled="!layersPanel?.canDelete"
            @click="layersPanel?.remove()"
          >
            <Icon name="delete" :size="14" />
          </button>
        </template>
        <template v-else-if="id === 'artboards'">
          <button
            class="icon"
            title="New artboard"
            @click="artboardsPanel?.add()"
          >
            <Icon name="plus" />
          </button>
          <button
            class="icon"
            title="Delete the active artboard"
            :disabled="!artboardsPanel?.canDelete"
            @click="artboardsPanel?.remove()"
          >
            <Icon name="delete" :size="14" />
          </button>
        </template>
        <button
          v-else-if="id === 'scripts'"
          class="icon"
          title="New script"
          @click="create"
        >
          <Icon name="plus" />
        </button>
        <template v-else-if="id === 'editor' && selected">
          <button
            class="icon"
            title="Copy a link to share"
            @click="share(selected)"
          >
            <Icon name="link" :size="14" />
          </button>
          <button class="icon" title="Download" @click="download(selected)">
            <Icon name="download" :size="14" />
          </button>
          <button
            v-if="isBuiltIn(selected)"
            title="Make a copy of your own, which stands in for this one while it runs"
            @click="edit(scripts.duplicate(selected))"
          >
            Duplicate to Edit
          </button>
          <button
            v-else-if="running.includes(selected)"
            title="Stop"
            @click="stop(selected)"
          >
            <Icon name="stop" :size="14" /> Stop
          </button>
          <button
            v-else
            class="primary"
            title="Run (⌘↩)"
            @click="run(selected)"
          >
            <Icon name="play" :size="14" /> Run
          </button>
        </template>
        <button
          v-else-if="id === 'console'"
          :disabled="!output.lines.value.length"
          @click="output.clear()"
        >
          Clear
        </button>
      </template>
      <template #panel="{ id }">
        <ScriptsPanel
          v-if="id === 'scripts'"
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
        <template v-else-if="id === 'editor'">
          <ScriptEditor
            v-if="selected"
            :url="selected"
            :source="scripts.read(selected) ?? ''"
            :is-built-in="isBuiltIn(selected)"
            @change="scripts.write(selected, $event)"
            @run="run(selected)"
          />
          <p v-else class="hint">Pick a script to edit it here.</p>
        </template>
        <ConsolePanel
          v-else-if="id === 'console'"
          :output="output"
          @evaluate="evaluate"
        />
        <template v-else-if="project">
          <PropertiesPanel v-if="id === 'properties'" :project="project" />
          <LayersPanel
            v-else-if="id === 'layers'"
            ref="layersPanel"
            :project="project"
          />
          <ArtboardsPanel
            v-else-if="id === 'artboards'"
            ref="artboardsPanel"
            :project="project"
            @fit="view!.fit()"
          />
        </template>
        <PaletteView
          v-if="palettes.has(id)"
          :palette="palettes.get(id)!.palette"
          :take-canvas="
            name =>
              runner!.takeCanvas(
                palettes.get(id)!.url,
                palettes.get(id)!.palette.id,
                name
              )
          "
          @event="
            (type, name, value, step) =>
              onPaletteEvent(id, type, name, value, step)
          "
        />
      </template>
    </DockShell>
    <footer class="status">
      <button class="icon" title="Zoom out (−)" @click="view?.zoomStep(-1)">
        −
      </button>
      <button class="zoom" title="Zoom to fit (⇧1)" @click="view?.fit()">
        {{ Math.round((view?.zoom ?? 1) * 100) }}%
      </button>
      <button class="icon" title="Zoom in (+)" @click="view?.zoomStep(1)">
        +
      </button>
      <span class="spacer" />
      <button
        v-if="isAgentConnected"
        class="agent"
        title="An agent is connected. Click to disconnect it."
        @click="disconnectAgent"
      >
        Agent
      </button>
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
import { agentURL, createTools } from './agent/tools.ts'
import { useAgent } from './agent/useAgent.ts'
import {
  onKeyStroke,
  useEventListener,
  useRafFn,
  watchDebounced
} from '@vueuse/core'
import type { Project } from './project/Project.ts'
import { Console } from './scripts/Console.ts'
import { createShareHash, readShareHash } from './scripts/share.ts'
import { loadCore } from './scripts/core.ts'
import type { Core, Palette, PaletteEventType } from './scripts/core.ts'
import { createNatives } from './scripts/natives.ts'
import { ScriptRunner } from './scripts/ScriptRunner.ts'
import {
  getFileName,
  getScriptName,
  isBuiltIn,
  useScripts
} from './scripts/useScripts.ts'
import { scope } from './scope.ts'
import { downloadFile, isEditing } from './ui/dom.ts'
import { BrowserStorage } from './storage/BrowserStorage.ts'
import { builtInDirectory, projectsDirectory } from './storage/Storage.ts'
import AppMenu from './ui/AppMenu.vue'
import type { Menu } from './ui/AppMenu.vue'
import ArtboardsPanel from './ui/ArtboardsPanel.vue'
import CommandPalette from './ui/CommandPalette.vue'
import { isEnabled, isPressed } from './ui/CommandPalette.vue'
import type { Command } from './ui/CommandPalette.vue'
import ConsolePanel from './ui/ConsolePanel.vue'
import DockShell from './ui/dock/DockShell.vue'
import {
  createLayout,
  findStack,
  movePanel,
  setHidden
} from './ui/dock/layout.ts'
import type { Layout, Side } from './ui/dock/layout.ts'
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
import ToolBar from './ui/ToolBar.vue'
import { useAppearance } from './ui/useAppearance.ts'
import type { Appearance } from './ui/useAppearance.ts'

const storage = new BrowserStorage()
const { appearance, setAppearance } = useAppearance(storage)
const output = new Console()
// The scripts that come with the app, by file name: the basic tools, which
// are built in and always run, and the examples, which become the person's.
const byName = (sources: Record<string, string>) =>
  Object.fromEntries(
    Object.entries(sources).map(([path, source]) => [
      path.split('/').at(-1)!,
      source
    ])
  )
// Vite takes the options of each glob as a literal:
const exampleScripts = byName(
  import.meta.glob<string>('./scripts/examples/*.js', {
    query: '?raw',
    import: 'default',
    eager: true
  })
)
const scripts = useScripts(
  storage,
  byName(
    import.meta.glob<string>('./scripts/tools/*.js', {
      query: '?raw',
      import: 'default',
      eager: true
    })
  )
)

const file = shallowRef<Uint8Array>()
const projectURL = ref(`${projectsDirectory}Untitled`)
// Changes when another project opens, for a new view:
const projectKey = ref(0)
const isLoaded = ref(false)
const selected = ref<string | null>(null)
const project = shallowRef<Project>()
const runner = shallowRef<ScriptRunner>()
const running = computed(() => runner.value?.running.value ?? [])
// The built-in scripts always run:
const stoppable = computed(() => running.value.filter(url => !isBuiltIn(url)))
const tools = computed(() => runner.value?.tools.value ?? [])
const tool = computed(() => runner.value?.tool.value ?? null)
const cursor = computed(() => runner.value?.cursor.value ?? null)
// The scripts' palettes, by their script's URL and their title:
const palettes = reactive(new Map<string, { url: string; palette: Palette }>())
// The prompt a script waits on, one at a time:
const question = shallowRef<{
  url?: string
  title: string
  components: Component[]
  resolve(values: Record<string, unknown> | null): void
}>()
// The shell's own panels, and the sides they start on, or the panel that they
// start as a tab next to:
const shellPanels: Record<
  string,
  { title: string; side: Side; nextTo?: string }
> = {
  scripts: { title: 'Scripts', side: 'left' },
  editor: { title: 'Editor', side: 'left' },
  console: { title: 'Console', side: 'left' },
  properties: { title: 'Properties', side: 'right' },
  layers: { title: 'Layers', side: 'right' },
  artboards: { title: 'Artboards', side: 'right', nextTo: 'layers' }
}
const layout = reactive(createDefaultLayout())
// The shell's panels, then the palettes of scripts, known by their script
// and title so they open where they were:
const panels = computed(() => [
  ...Object.entries(shellPanels).map(([id, { title }]) => ({
    id,
    title:
      id === 'editor' && selected.value ? getFileName(selected.value) : title
  })),
  ...[...palettes].map(([id, { palette }]) => ({
    id,
    title: palette.title,
    canClose: true
  }))
])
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
const layersPanel = useTemplateRef('layersPanel')
const artboardsPanel = useTemplateRef('artboardsPanel')
const scriptsPanel = useTemplateRef('scriptsPanel')
const input = useTemplateRef('input')
let core: Core

Promise.all([
  storage.getSetting('project'),
  storage.getSetting('layout'),
  scripts.load(exampleScripts)
]).then(async ([url, stored]) => {
  if (stored) {
    Object.assign(layout, stored as Layout)
    // Panels that are new since the layout was stored:
    for (const [id, { side, nextTo }] of Object.entries(shellPanels)) {
      if (!findStack(layout, id)) {
        if (nextTo) {
          // Behind the panel in front, which stays there, or hidden with it:
          findStack(layout, nextTo)!.panels.push(id)
          if (layout.hidden.includes(nextTo)) {
            layout.hidden.push(id)
          }
        } else {
          movePanel(layout, id, { side })
        }
      }
    }
  }
  // Stored as plain data, without what makes it reactive:
  watchDebounced(
    layout,
    () => storage.setSetting('layout', JSON.parse(JSON.stringify(layout))),
    { deep: true, debounce: 300 }
  )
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
  file.value = (await storage.read(url)) ?? undefined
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
  loaded.on('commit', () => projectVersion.value++)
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
  await Promise.all(scripts.builtIn.map(run))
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

// The built-in script that one of the person's stands in for while it
// runs: the one of its name.
function getBuiltIn(url: string) {
  const builtIn = `${builtInDirectory}${getFileName(url)}`
  return !isBuiltIn(url) && scripts.builtIn.includes(builtIn) ? builtIn : null
}

function run(url: string) {
  const builtIn = getBuiltIn(url)
  if (builtIn) {
    runner.value?.stop(builtIn)
  }
  return runner.value?.run(url, scripts.read(url) ?? '')
}

function edit(url: string) {
  selected.value = url
  showPanel('editor')
}

function showPanel(id: string) {
  setHidden(layout, id, false)
}

function createDefaultLayout() {
  const layout = createLayout(
    {
      left: [['scripts'], ['editor'], ['console']],
      right: [['properties'], ['layers', 'artboards']],
      bottom: []
    },
    { left: 400, right: 264, bottom: 200 }
  )
  // The code gets most of its side:
  findStack(layout, 'editor')!.size = 3
  return layout
}

// Errors open the console:
function report(error: unknown) {
  output.report(core.formatError(error))
  showPanel('console')
}

// A new script gets its name in the list, and opens once it's named:
async function create() {
  selected.value = scripts.create()
  showPanel('scripts')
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

// Nothing that waits to be saved is lost when the page goes. Not on
// pagehide, where Safari never finishes the write and its lock keeps the
// next page from loading:
useEventListener(window, 'beforeunload', () => {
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

const appearances: [Appearance, string][] = [
  ['system', 'System'],
  ['light', 'Light'],
  ['dark', 'Dark']
]

// The app's menus, with the commands of the view in theirs:
const menus = computed<Menu[]>(() => {
  const { edit = [], object = [], view: zoom = [] } = view.value?.menus ?? {}
  return [
    {
      title: 'File',
      groups: [
        [{ label: 'New script', icon: 'plus', run: create }],
        [
          {
            label: 'Import SVG…',
            icon: 'import',
            isPersonal: true,
            run: () => input.value!.click()
          },
          {
            label: 'Export SVG',
            icon: 'export',
            isPersonal: true,
            run: () => view.value!.exportSVG()
          },
          {
            label: 'Export PNG',
            icon: 'export',
            isPersonal: true,
            run: () => view.value!.exportPNG()
          }
        ]
      ]
    },
    { title: 'Edit', groups: edit },
    { title: 'Object', groups: object },
    {
      title: 'View',
      groups: [
        ...zoom,
        Object.entries(shellPanels).map(([id, { title }]) => {
          const isHidden = layout.hidden.includes(id)
          return {
            label: `${isHidden ? 'Show' : 'Hide'} ${title}`,
            icon: 'panel' as const,
            run: () => setHidden(layout, id, !isHidden)
          }
        }),
        [
          {
            label: 'Reset Panels',
            icon: 'panel',
            run: () => Object.assign(layout, createDefaultLayout())
          }
        ],
        // The one that applies is checked:
        appearances.map(([value, label]) => ({
          label: `Appearance: ${label}`,
          icon: value === appearance.value ? ('check' as const) : value,
          run: () => setAppearance(value)
        }))
      ]
    },
    {
      title: 'Scripts',
      groups: [
        [
          {
            label: 'Stop Running Scripts',
            icon: 'stop',
            isEnabled: () => stoppable.value.length > 0,
            run: () => stoppable.value.forEach(stop)
          },
          { label: 'Clear console', icon: 'close', run: () => output.clear() },
          {
            label: 'Add missing example scripts',
            icon: 'script',
            run: () => scripts.add(exampleScripts)
          }
        ],
        [
          isAgentConnected.value
            ? {
                label: 'Disconnect Agent',
                icon: 'link',
                isPersonal: true,
                run: disconnectAgent
              }
            : {
                label: 'Connect Agent…',
                icon: 'link',
                isPersonal: true,
                run: connectAgent
              }
        ]
      ]
    }
  ]
})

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
  ...stoppable.value.map(url => ({
    label: `Stop ${getFileName(url)}`,
    icon: 'stop' as const,
    run: () => stop(url)
  })),
  ...menus.value.flatMap(({ groups }) => groups.flat())
])

function evaluate(code: string) {
  output.echo(code)
  runner.value?.evaluate(code)
}

// An agent that the person lets in works with what is open at the time. Its
// code shows in the console, like the person's own.
const {
  isConnected: isAgentConnected,
  connect,
  disconnect: disconnectAgent
} = useAgent(
  createTools({
    getProject: () => project.value!,
    getLines: () => output.lines.value,
    async evaluate(code) {
      output.echo(code)
      await runner.value!.evaluate(code, agentURL)
    },
    getSVG: () => view.value!.getSVG(),
    getPNG: (scale, bounds) => view.value!.getPNG(scale, bounds),
    getScripts: () => scripts.urls.value,
    readScript: scripts.read,
    writeScript: scripts.write,
    createScript: scripts.create,
    getCommands: () => commands.value
  })
)

// Asks for the code that the agent told the person:
async function connectAgent() {
  const values = await new Promise<Record<string, unknown> | null>(resolve => {
    question.value = {
      title: 'Connect Agent',
      components: [{ name: 'code', type: 'string', label: 'Code', value: '' }],
      resolve
    }
  })
  if (values) {
    connect(`${values.code}`).catch(report)
  }
}

function stop(url: string) {
  runner.value?.stop(url)
  const builtIn = getBuiltIn(url)
  if (builtIn) {
    run(builtIn)
  }
}

// A press or a key begins work of the person, before anything handles it,
// except where it goes back or forth in the history: an undo while a script
// animates would otherwise take back only what the animation did since.
// The keys for that are the shell's, before the tools', which would make a
// step of the animation with them:
useEventListener(
  window,
  ['pointerdown', 'keydown'],
  (event: PointerEvent | KeyboardEvent) => {
    const command =
      event instanceof KeyboardEvent && !isEditing(event.target)
        ? commands.value.find(
            ({ isHistory, keys }) => isHistory && keys && isPressed(keys, event)
          )
        : null
    if (command) {
      event.preventDefault()
      event.stopImmediatePropagation()
      if (isEnabled(command)) {
        command.run()
      }
    } else if (!(event.target as Element).closest?.('[data-history]')) {
      runner.value?.beginWork(event.type === 'pointerdown')
    }
  },
  { capture: true }
)

// The work ends once all else handled its event, on the way back up:
useEventListener(window, ['pointerup', 'pointercancel', 'keydown'], () =>
  runner.value?.endWork()
)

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
    const id = `${entry.url}#${entry.palette.title}`
    palettes.set(id, entry)
    // New palettes open below the properties:
    if (!findStack(layout, id)) {
      const before = findStack(layout, 'layers') ?? undefined
      movePanel(layout, id, { side: 'right', before })
    }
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
  grid-template: 32px minmax(0, 1fr) 24px / minmax(0, 1fr);
  gap: 1px;
  height: 100%;
  background: var(--border);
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

.hint {
  margin: 0;
  padding: 10px;
  color: var(--muted);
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

.status .agent {
  margin-right: 8px;
  padding: 0 6px;
  border-radius: 10px;
  background: var(--accent);
  color: var(--accent-text);
  font-weight: 600;
}

.status .zoom {
  min-width: 44px;
  color: var(--text);
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}
</style>
