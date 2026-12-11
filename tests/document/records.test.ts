import { describe, expect, it } from 'vitest'
import {
  applyChanges,
  createRoot,
  getParentKey
} from '../../src/document/records.ts'
import type { NodeRecord, Root } from '../../src/document/records.ts'

function createRecord(key: number, children: number[] = []): NodeRecord {
  return {
    key,
    type: children.length ? 'Group' : 'Path',
    flags: 10,
    name: null,
    matrix: null,
    box: null,
    content: `["Path",{"segments":[[${key},0]]}]`,
    children
  }
}

// A layer (1) holding a group (2) of two paths (3, 4), and a path (5):
function createTree(): Root {
  const root = createRoot()
  const [layerKey] = root.layers
  return applyChanges(root, [
    { kind: 'set', record: { ...root.nodes.get(layerKey)!, children: [2, 5] } },
    { kind: 'set', record: createRecord(2, [3, 4]) },
    { kind: 'set', record: createRecord(3) },
    { kind: 'set', record: createRecord(4) },
    { kind: 'set', record: createRecord(5) }
  ])
}

describe('records', () => {
  it('creates a root with one empty layer', () => {
    const root = createRoot()
    expect(root.layers).toEqual([1])
    expect(root.nodes.get(1)).toMatchObject({ type: 'Layer', children: [] })
    expect(root.nextKey).toBe(2)
  })

  it('returns the same root without changes', () => {
    const root = createTree()
    expect(applyChanges(root, [])).toBe(root)
  })

  it('replaces one record and shares the others', () => {
    let root = createRoot()
    const [layerKey] = root.layers
    const keys = Array.from({ length: 10000 }, (_, index) => index + 2)
    root = applyChanges(root, [
      { kind: 'set', record: { ...root.nodes.get(layerKey)!, children: keys } },
      ...keys.map(key => ({ kind: 'set' as const, record: createRecord(key) }))
    ])
    const record = { ...root.nodes.get(5000)!, name: 'changed' }
    const changed = applyChanges(root, [{ kind: 'set', record }])
    expect(changed).not.toBe(root)
    expect(changed.nodes.get(5000)).toBe(record)
    expect(root.nodes.get(5000)!.name).toBeNull()
    let shared = 0
    for (const [key, node] of changed.nodes) {
      if (node === root.nodes.get(key)) {
        shared++
      }
    }
    expect(shared).toBe(10000)
    expect(changed.layers).toBe(root.layers)
  })

  it('removes a node with its descendants', () => {
    const root = createTree()
    const changed = applyChanges(root, [{ kind: 'remove', key: 2 }])
    expect([...changed.nodes.keys()]).toEqual([1, 5])
    expect([...root.nodes.keys()]).toEqual([1, 2, 3, 4, 5])
  })

  it('reorders the layers', () => {
    const root = applyChanges(createRoot(), [
      { kind: 'set', record: { ...createRecord(2), type: 'Layer' } },
      { kind: 'layers', layers: [2, 1] }
    ])
    expect(root.layers).toEqual([2, 1])
  })

  it('sets and removes definitions', () => {
    const root = applyChanges(createRoot(), [
      {
        kind: 'definition',
        key: 'symbol/Star',
        content: '["SymbolDefinition"]'
      }
    ])
    expect(root.definitions.get('symbol/Star')).toBe('["SymbolDefinition"]')
    const changed = applyChanges(root, [
      { kind: 'definition', key: 'symbol/Star', content: null }
    ])
    expect(changed.definitions.has('symbol/Star')).toBe(false)
  })

  it('only raises the next key', () => {
    const root = createTree()
    expect(root.nextKey).toBe(6)
    const changed = applyChanges(root, [{ kind: 'remove', key: 5 }])
    expect(changed.nextKey).toBe(6)
  })

  it('finds the parent of a node', () => {
    const root = createTree()
    expect(getParentKey(root, 4)).toBe(2)
    expect(getParentKey(root, 2)).toBe(1)
    expect(getParentKey(root, 1)).toBeNull()
  })
})
