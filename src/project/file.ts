import { Layer } from 'paper/hosted'
import type { Item } from 'paper/hosted'
import type { Project } from './Project.ts'

// An item's own content and its children, down the tree:
type Node = [content: unknown[], children: Node[]]

// Writes the project's committed state as a file, from the content that the
// project keeps of each item: `{ "version": 2, "layers": Node[] }`.
export function serializeProject(project: Project): Uint8Array {
  const serialize = (item: Item): string =>
    `[${project.getContent(item)},[${getChildren(item)}]]`
  const getChildren = (owner: Item | Project) => (
    project.getChildren(owner)?.map(serialize).join(',') ?? ''
  )
  return new TextEncoder().encode(
    `{"version":2,"layers":[${getChildren(project)}]}`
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
  const load = ([content, children]: Node, parent?: Item) => {
    // Layers import into themselves, as Project#importJSON() would import
    // them into the active layer while that is empty:
    const item = parent
      ? parent.addChild(project.importJSON(content) as Item)!
      : project.addLayer(new Layer({ insert: false }))!.importJSON(content)!
    // Definitions, in a dictionary before the item, import as new ones,
    // which export with other ids:
    if (!isRecords && !Array.isArray(content[0])) {
      contents.set(item, JSON.stringify(content))
    }
    for (const child of children) {
      load(child, item)
    }
  }
  project.activate()
  project.clear()
  for (const layer of layers) {
    load(layer)
  }
  project.adopt(contents)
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
