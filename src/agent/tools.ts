import type { Item, Rectangle } from 'paper/hosted'
import type { Bounds } from '../project/artboards.ts'
import type { Project } from '../project/Project.ts'
import { getSelection } from '../project/edit.ts'
import type { Line } from '../scripts/Console.ts'
import { getFileName } from '../scripts/useScripts.ts'
import { scriptsDirectory } from '../storage/Storage.ts'
import { isEnabled } from '../ui/CommandPalette.vue'
import type { Command } from '../ui/CommandPalette.vue'

export type Content =
  | { type: 'text'; text: string }
  | { type: 'image'; data: string; mimeType: string }

// A tool as the Model Context Protocol describes it. Running it returns
// what it found, and throws what went wrong.
export type Tool = {
  name: string
  description: string
  inputSchema: {
    type: 'object'
    properties: Record<string, unknown>
    required?: string[]
  }
  run(input: Record<string, any>): Content[] | Promise<Content[]>
}

// What the tools work on, as the app has it at the time of a call:
export type AgentHost = {
  getProject(): Project
  getLines(): readonly Line[]
  evaluate(code: string): Promise<void>
  // Of the active artboard, and the picture also of other bounds:
  getSVG(): string
  getPNG(scale: number, bounds?: Rectangle): Promise<Blob>
  getScripts(): string[]
  readScript(url: string): string | null
  writeScript(url: string, source: string): void
  createScript(name: string): string
  getCommands(): Command[]
}

// The URL under which the code of an agent runs, which names its steps:
export const agentURL = `${scriptsDirectory}Agent`

// The room around the selection in a picture of it, in points:
const margin = 8

// The items that an outline lists before it says how many more there are:
const maxOutline = 200

// What an agent can do in the app.
export function createTools(host: AgentHost): Tool[] {
  function findScript(name: string) {
    return host.getScripts().find(url => getFileName(url) === name)
  }

  // The commands that agents can run:
  function getCommands() {
    return host.getCommands().filter(({ isPersonal }) => !isPersonal)
  }

  function findCommand(label: string) {
    return getCommands().find(command => command.label === label)
  }

  return [
    {
      name: 'run_script',
      description: (
        'Runs PaperScript (JavaScript with the Paper.js 1.0 API in scope, ' +
        'e.g. Path, Point, project) in the open document, whose artboards ' +
        'are project.artboards, with project.activeArtboard and ' +
        'project.addArtboard({ name, bounds }). What it changes ' +
        'is one undo step, also if it fails halfway. New items have the ' +
        "person's current fill and stroke unless the code sets them. " +
        'Returns what it printed with print() or console.log().'
      ),
      inputSchema: {
        type: 'object',
        properties: { code: { type: 'string' } },
        required: ['code']
      },
      async run({ code }) {
        const last = host.getLines().at(-1)
        await host.evaluate(code)
        const lines = host.getLines()
        // Without the code itself, which the console shows as typed:
        const added = lines
          .slice(last ? lines.indexOf(last) + 1 : 0)
          .filter(({ kind }) => kind !== 'input')
        const output = added.map(({ text }) => text).join('\n')
        if (added.some(({ kind }) => kind === 'error')) {
          throw new Error(output)
        } else {
          return [createText(output || 'Done.')]
        }
      }
    },
    {
      name: 'get_document',
      description: (
        'Reads the open document: an outline of its artboards, and of its ' +
        'layers and items with ids, bounds (x y width height), colors and ' +
        'the selection, or its active artboard as SVG, or all of it as ' +
        "Paper.js's JSON. With `selected`, only what is selected."
      ),
      inputSchema: {
        type: 'object',
        properties: {
          format: { enum: ['outline', 'svg', 'json'], default: 'outline' },
          selected: { type: 'boolean', default: false }
        }
      },
      run({ format = 'outline', selected = false }) {
        const project = host.getProject()
        const items = getSelection(project)
        const texts = {
          outline: () => {
            const outline = getOutline(
              selected ? items : project.layers,
              // Groups and layers tell so of their children's too:
              new Set(project.selectedItems)
            )
            return selected
              ? outline
              : `${getArtboards(project)}\n${outline}`
          },
          svg: () =>
            selected
              ? items
                  .map(item => item.exportSvg({ asString: true }) as string)
                  .join('\n')
              : host.getSVG(),
          json: () =>
            selected
              ? `[${items.map(item => item.exportJson()).join(',')}]`
              : project.exportJson()
        }
        if (format in texts) {
          return [createText(texts[format as keyof typeof texts]())]
        } else {
          throw new Error(`Unknown format: '${format}'.`)
        }
      }
    },
    {
      name: 'get_picture',
      description: (
        'Shows the open document as an image, at its size in points times ' +
        '`scale`: its active artboard, the part that the person sees in the ' +
        'view, or the part where the selected items are, with all that ' +
        'is there.'
      ),
      inputSchema: {
        type: 'object',
        properties: {
          of: {
            type: 'string',
            enum: ['artboard', 'view', 'selection'],
            default: 'artboard'
          },
          scale: { type: 'number', default: 1 }
        }
      },
      async run({ of = 'artboard', scale = 1 }) {
        const project = host.getProject()
        let bounds
        if (of === 'view') {
          bounds = project.view!.bounds
        } else if (of === 'selection') {
          const items = getSelection(project)
          if (!items.length) {
            throw new Error('Nothing is selected.')
          }
          bounds = items
            .reduce<Rectangle>(
              (bounds, item) => bounds.unite(item.strokeBounds),
              items[0].strokeBounds
            )
            .expand(margin * 2)
        }
        const blob = await host.getPNG(scale, bounds)
        return [
          {
            type: 'image',
            data: new Uint8Array(await blob.arrayBuffer()).toBase64(),
            mimeType: blob.type
          }
        ]
      }
    },
    {
      name: 'list_scripts',
      description: (
        "Lists the person's scripts by name. Those that define a tool are " +
        'in the tool bar while they run.'
      ),
      inputSchema: { type: 'object', properties: {} },
      run: () => [createText(host.getScripts().map(getFileName).join('\n'))]
    },
    {
      name: 'read_script',
      description: "Reads one of the person's scripts.",
      inputSchema: {
        type: 'object',
        properties: { name: { type: 'string' } },
        required: ['name']
      },
      run({ name }) {
        const url = findScript(name)
        if (url) {
          return [createText(host.readScript(url)!)]
        } else {
          throw new Error(`Unknown script: '${name}'.`)
        }
      }
    },
    {
      name: 'write_script',
      description: (
        "Writes one of the person's scripts, or a new one, which they keep. " +
        'Run it with the command "Run <name>".'
      ),
      inputSchema: {
        type: 'object',
        properties: {
          name: { type: 'string', description: 'With .js at its end' },
          source: { type: 'string' }
        },
        required: ['name', 'source']
      },
      run({ name, source }) {
        if (name.includes('/')) {
          throw new Error(`Invalid script name: '${name}'.`)
        } else {
          const url = findScript(name) ?? host.createScript(name)
          host.writeScript(url, source)
          return [createText(`Wrote ${getFileName(url)}.`)]
        }
      }
    },
    {
      name: 'list_commands',
      description: (
        "Lists the app's commands that apply now, as its command palette " +
        'offers them.'
      ),
      inputSchema: { type: 'object', properties: {} },
      run: () => [
        createText(
          getCommands()
            .filter(isEnabled)
            .map(({ label }) => label)
            .join('\n')
        )
      ]
    },
    {
      name: 'run_command',
      description: "Runs one of the app's commands, e.g. Undo or Group.",
      inputSchema: {
        type: 'object',
        properties: { label: { type: 'string' } },
        required: ['label']
      },
      async run({ label }) {
        const command = findCommand(label)
        if (!command) {
          throw new Error(`Unknown command: '${label}'.`)
        } else if (isEnabled(command)) {
          await command.run()
          return [createText('Done.')]
        } else {
          throw new Error(`Nothing for the command '${label}' to do now.`)
        }
      }
    }
  ]
}

function createText(text: string): Content {
  return { type: 'text', text }
}

function getArtboards({ sheets: { list, active } }: Project) {
  return list
    .map(artboard =>
      [
        `Artboard "${artboard.name}"`,
        `at ${getBounds(artboard.bounds)}`,
        ...(artboard === active ? ['active'] : [])
      ].join(', ')
    )
    .join('\n')
}

// The given items and what they hold, one per line.
function getOutline(items: Item[], selected: Set<Item>) {
  const lines: string[] = []
  let count = 0

  function add(item: Item, indent: string) {
    if (count++ < maxOutline) {
      const { fillColor, strokeColor } = item
      const segments = 'segments' in item ? (item.segments as unknown[]) : null
      lines.push(
        [
          `${indent}${item.className} #${item.id}`,
          item.name && `"${item.name}"`,
          segments && `${segments.length} segments`,
          `at ${getBounds(item.bounds)}`,
          // Of the items themselves, not of what groups hold:
          !item.children && fillColor && `fill ${fillColor.toCss(true)}`,
          !item.children &&
          strokeColor &&
          `stroke ${strokeColor.toCss(true)} ${item.strokeWidth}`,
          selected.has(item) && 'selected',
          item.locked && 'locked',
          !item.visible && 'hidden'
        ]
          .filter(Boolean)
          .join(', ')
      )
    }
    for (const child of item.children ?? []) {
      add(child, `${indent}  `)
    }
  }

  for (const item of items) {
    add(item, '')
  }
  if (count > maxOutline) {
    lines.push(`… and ${count - maxOutline} more`)
  }
  return lines.join('\n') || 'Nothing.'
}

function getBounds({ x, y, width, height }: Bounds) {
  return [x, y, width, height].map(Math.round).join(' ')
}
