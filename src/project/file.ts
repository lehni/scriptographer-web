import { Layer } from 'paper/hosted'
import type { Item } from 'paper/hosted'
import { Artboards } from './artboards.ts'
import type { Artboard } from './artboards.ts'
import { convertFile } from './convertFile.ts'
import type { DefinitionJson, Entry } from './library.ts'
import type { Project } from './Project.ts'

// An item's own content and its children, down the tree:
export type Node = [content: object, children: Node[]]

export type File = {
  version?: number
  artboards?: Artboard[]
  definitions?: [key: string, content: DefinitionJson][]
  layers: Node[]
}

export const fileVersion = 4

// Writes the project's committed state as a file, from the content that the
// project keeps of each item and definition.
export function serializeProject(project: Project): Uint8Array {
  const serialize = (item: Item): string =>
    `[${project.getContent(item)},[${getChildren(item)}]]`
  const getChildren = (owner: Item | Project) => (
    project.getChildren(owner)?.map(serialize).join(',') ?? ''
  )
  const artboards = JSON.stringify(project.getArtboards())
  const definitions = serializeEntries(project.getDefinitions())
  const layers = getChildren(project)
  return new TextEncoder().encode(
    `{"version":${fileVersion},"artboards":${artboards},${
      definitions
    },"layers":[${layers}]}`
  )
}

export function serializeEntries(entries: readonly Entry[]) {
  const definitions = entries.map(
    ({ key, content }) => `[${JSON.stringify(key)},${content}]`
  )
  return `"definitions":[${definitions.join(',')}]`
}

// Loads a file into the project as its committed state, in place of what it
// holds. Also reads the files of before.
export function loadProject(project: Project, bytes: Uint8Array) {
  const file = parseFile(new TextDecoder().decode(bytes))
  const { version, layers } = file
  const contents = new Map<Item, string>()
  const load = (children: Node[], parent: Item) =>
    loadNodes(project, children, parent, (item, content) => {
      if (version === fileVersion) {
        contents.set(item, JSON.stringify(content))
      }
    })
  project.activate()
  project.clear()
  project.library.load(getEntries(file))
  // Layers import into themselves, as Project#importJson() would import them
  // into the active layer while that is empty:
  const items = layers.map(([content]) =>
    project.addLayer(new Layer({ insert: false }))!.importJson(content)!
  )
  // Before they hold items, and once all are there to tell which colors they
  // use. Files of before have none:
  project.colorLayers()
  layers.forEach(([, children], index) => load(children, items[index]))
  // Files of before have no artboards, and get the one that they had:
  project.sheets = new Artboards(file.artboards)
  // In files of before, each item holds copies of the definitions that it uses:
  const isUnited = project.library.take(project.takeChanges()!, {
    isUniting: true
  })
  // Definitions load once something asks for them. The ones that no item uses
  // need to be there too, as they use swatches that may be deleted:
  void project.definitions.symbols
  void project.definitions.patterns
  project.adopt(contents)
  if (isUnited) {
    loadProject(project, serializeProject(project))
  }
}

// Returns the file with the JSON that Paper.js imports, also of one of before.
export function parseFile(json: string): File {
  const file = JSON.parse(json)
  return file.version === fileVersion ? file : convertFile(file)
}

// The definitions of a file. Files of before have none:
export function getEntries({ definitions = [] }: File): Entry[] {
  return definitions.map(([key, content]) => ({
    key,
    content: JSON.stringify(content)
  }))
}

// Adds the items of the nodes to the parent, and returns them. Calls `onLoad`
// with each item, down the tree, and the content that it comes from.
export function loadNodes(
  project: Project,
  nodes: Node[],
  parent: Item,
  onLoad?: (item: Item, content: object) => void
): Item[] {
  return nodes.map(([content, children]) => {
    const item = parent.addChild(project.importJson(content) as Item)!
    onLoad?.(item, content)
    loadNodes(project, children, item, onLoad)
    return item
  })
}
