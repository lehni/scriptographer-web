import type { Host, HostColumns } from 'paper/hosted'
import { getParentKey } from './records.ts'
import type { Key, Root } from './records.ts'

// The document as Paper.js's host, see Project#host. It reads the root that
// is current at each call, so a project follows the document through its
// changes.
export function createHost(getRoot: () => Root): Host {
  return {
    getChildren(key) {
      const root = getRoot()
      return getColumns(
        root,
        key === null ? root.layers : root.nodes.get(key)!.children
      )
    },

    getContent(key) {
      return getRoot().nodes.get(key)!.content
    },

    getAncestorKeys(key) {
      const root = getRoot()
      const keys = []
      let parentKey = getParentKey(root, key)
      while (parentKey !== null) {
        keys.unshift(parentKey)
        parentKey = getParentKey(root, parentKey)
      }
      return keys
    },

    getDefinition(key) {
      return getRoot().definitions.get(key) ?? null
    },

    getDefinitionKeys(type) {
      const keys = []
      for (const [key, content] of getRoot().definitions) {
        if (content.startsWith(`["${type}"`)) {
          keys.push(key)
        }
      }
      return keys
    }
  }
}

// The records of the given nodes in the columns that Paper.js reads them in.
// `flags` holds what Project#invalidate() takes on top of a record's own, by
// key.
export function getColumns(
  root: Root,
  keys: readonly Key[],
  flags?: ReadonlyMap<Key, number>
): HostColumns {
  const typeNames: string[] = []
  const columns = {
    keys: [...keys],
    types: [] as number[],
    typeNames,
    flags: [] as number[],
    boxes: [] as number[],
    names: {} as Record<number, string>,
    matrices: {} as Record<number, number[]>
  }
  keys.forEach((key, index) => {
    const node = root.nodes.get(key)!
    const type = typeNames.indexOf(node.type)
    columns.types.push(type === -1 ? typeNames.push(node.type) - 1 : type)
    columns.flags.push(node.flags | (flags?.get(key) ?? 0))
    columns.boxes.push(...(node.box ?? emptyBox))
    if (node.name !== null) {
      columns.names[index] = node.name
    }
    if (node.matrix) {
      columns.matrices[index] = [...node.matrix]
    }
  })
  return columns
}

const emptyBox = new Array<number>(12).fill(0)
