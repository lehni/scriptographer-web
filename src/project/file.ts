import { Layer } from 'paper/hosted'
import type { Item } from 'paper/hosted'
import { Artboards } from './artboards.ts'
import type { Entry } from './library.ts'
import type { Project } from './Project.ts'

// An item's own content and its children, down the tree:
export type Node = [content: unknown[], children: Node[]]

// Writes the project's committed state as a file, from the content that the
// project keeps of each item and definition: `{ "version": 3, "artboards":
// Artboard[], "definitions": [key, content][], "layers": Node[] }`.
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
    `{"version":3,"artboards":${artboards},${definitions},"layers":[${layers}]}`
  )
}

export function serializeEntries(entries: readonly Entry[]) {
  const definitions = entries.map(
    ({ key, content }) => `[${JSON.stringify(key)},${content}]`
  )
  return `"definitions":[${definitions.join(',')}]`
}

// Loads a file into the project as its committed state, in place of what it
// holds. Also reads the files of before, which held the items as records.
export function loadProject(project: Project, bytes: Uint8Array) {
  const file = JSON.parse(new TextDecoder().decode(bytes))
  // The records hold other texts than the items export:
  const isRecords = !!file.nodes
  const layers: Node[] = isRecords ? getRecordNodes(file) : file.layers
  const contents = new Map<Item, string>()
  const load = (children: Node[], parent: Item) =>
    loadNodes(project, children, parent, (item, content) => {
      // Gradients, in a dictionary before the item, import as new ones, which
      // export with other ids:
      if (!isRecords && !Array.isArray(content[0])) {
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

// The definitions of a file. Files of before have none:
export function getEntries({
  definitions = []
}: {
  definitions?: [key: string, content: unknown][]
}): Entry[] {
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
  onLoad?: (item: Item, content: unknown[]) => void
): Item[] {
  return nodes.map(([content, children]) => {
    const item = parent.addChild(project.importJson(content) as Item)!
    onLoad?.(item, content)
    loadNodes(project, children, item, onLoad)
    return item
  })
}

type RecordsFile = {
  nodes: { key: number; content: string; children: number[] }[]
  layers: number[]
}

function getRecordNodes({ nodes, layers }: RecordsFile): Node[] {
  const records = new Map(nodes.map(node => [node.key, node]))
  const getNode = (key: number): Node => {
    const { content, children } = records.get(key)!
    return [JSON.parse(content), children.map(getNode)]
  }
  return layers.map(getNode)
}
