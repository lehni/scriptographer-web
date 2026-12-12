export type Key = number

export type NodeRecord = Readonly<{
  key: Key
  // The item's class name: 'Layer', 'Group', 'Path', …
  type: string
  // As Paper.js's hosts give them: selected 1, visible 2, locked 4, …
  flags: number
  name: string | null
  matrix: readonly number[] | null
  // bounds, strokeBounds and handleBounds in the item's coordinates, 12
  // numbers, or null for an empty item:
  box: readonly number[] | null
  // The item's own content, as JSON in the form of Item#importJSON():
  content: string
  children: readonly Key[]
}>

// A project's records at one moment. Roots and their records never change: a change
// makes a new root, which shares the records it didn't touch.
export type Root = Readonly<{
  nodes: ReadonlyMap<Key, NodeRecord>
  layers: readonly Key[]
  definitions: ReadonlyMap<string, string>
  nextKey: Key
}>

export type Change =
  | { kind: 'set'; record: NodeRecord }
  | { kind: 'remove'; key: Key }
  | { kind: 'layers'; layers: readonly Key[] }
  | { kind: 'definition'; key: string; content: string | null }

const visible = 2
const strokeScaling = 8

export function createRoot(): Root {
  const layer: NodeRecord = {
    key: 1,
    type: 'Layer',
    flags: visible | strokeScaling,
    name: null,
    matrix: null,
    box: null,
    content: '["Layer",{}]',
    children: []
  }
  return {
    nodes: new Map([[layer.key, layer]]),
    layers: [layer.key],
    definitions: new Map(),
    nextKey: layer.key + 1
  }
}

// A removed node takes its descendants along. Its parent's list of children
// comes as that record's own change.
export function applyChanges(root: Root, changes: Change[]): Root {
  if (changes.length) {
    const nodes = new Map(root.nodes)
    const definitions = new Map(root.definitions)
    let { layers, nextKey } = root
    const remove = (key: Key) => {
      const node = nodes.get(key)
      if (node) {
        nodes.delete(key)
        node.children.forEach(remove)
      }
    }
    for (const change of changes) {
      if (change.kind === 'set') {
        const { record } = change
        nodes.set(record.key, record)
        nextKey = Math.max(nextKey, record.key + 1)
      } else if (change.kind === 'remove') {
        remove(change.key)
      } else if (change.kind === 'layers') {
        layers = change.layers
      } else if (change.content === null) {
        definitions.delete(change.key)
      } else {
        definitions.set(change.key, change.content)
      }
    }
    return { nodes, layers, definitions, nextKey }
  } else {
    return root
  }
}

export function getParentKey(root: Root, key: Key): Key | null {
  for (const node of root.nodes.values()) {
    if (node.children.includes(key)) {
      return node.key
    }
  }
  return null
}

export function serializeRoot(root: Root): Uint8Array {
  return new TextEncoder().encode(
    JSON.stringify({
      nodes: [...root.nodes.values()],
      layers: root.layers,
      definitions: [...root.definitions],
      nextKey: root.nextKey
    })
  )
}

export function parseRoot(bytes: Uint8Array): Root {
  const { nodes, layers, definitions, nextKey } = JSON.parse(
    new TextDecoder().decode(bytes)
  )
  return {
    nodes: new Map(nodes.map((node: NodeRecord) => [node.key, node])),
    layers,
    definitions: new Map(definitions),
    nextKey
  }
}
