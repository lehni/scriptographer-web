import { Layer } from 'paper/hosted'
import type { Item } from 'paper/hosted'
import { Artboards } from './artboards.ts'
import type { Project } from './Project.ts'

// An item's own content and its children, down the tree:
type Node = [content: unknown[], children: Node[]]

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
  const definitions = project
    .getDefinitions()
    .map(({ key, content }) => `[${JSON.stringify(key)},${content}]`)
    .join(',')
  return new TextEncoder().encode(
    `{"version":3,"artboards":${artboards},"definitions":[${
      definitions
    }],"layers":[${getChildren(project)}]}`
  )
}

// Loads a file into the project as its committed state, in place of what it
// holds. Also reads the files of before, which held the items as records.
export function loadProject(project: Project, bytes: Uint8Array) {
  const file = JSON.parse(new TextDecoder().decode(bytes))
  // The records hold other texts than the items export:
  const isRecords = !!file.nodes
  const layers: Node[] = isRecords ? getRecordNodes(file) : file.layers
  const contents = new Map<Item, string>()
  const load = ([content, children]: Node, parent: Item) => {
    const item = parent.addChild(project.importJson(content) as Item)!
    // Gradients, in a dictionary before the item, import as new ones, which
    // export with other ids:
    if (!isRecords && !Array.isArray(content[0])) {
      contents.set(item, JSON.stringify(content))
    }
    loadChildren(children, item)
  }
  const loadChildren = (children: Node[], parent: Item) => {
    for (const child of children) {
      load(child, parent)
    }
  }
  project.activate()
  project.clear()
  project.library.load(
    (file.definitions ?? []).map(
      ([key, content]: [string, unknown]) => ({
        key,
        content: JSON.stringify(content)
      })
    )
  )
  // Layers import into themselves, as Project#importJson() would import them
  // into the active layer while that is empty:
  const items = layers.map(([content]) =>
    project.addLayer(new Layer({ insert: false }))!.importJson(content)!
  )
  // Before they hold items, and once all are there to tell which colors they
  // use. Files of before have none:
  project.colorLayers()
  layers.forEach(([, children], index) => loadChildren(children, items[index]))
  // Files of before have no artboards, and get the one that they had:
  project.sheets = new Artboards(file.artboards)
  // In files of before, each item holds copies of the definitions that it uses:
  const isUnited = project.library.take(project.takeChanges()!, {
    isUniting: true
  })
  project.adopt(contents)
  if (isUnited) {
    loadProject(project, serializeProject(project))
  }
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
