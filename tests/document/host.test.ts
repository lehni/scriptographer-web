import { beforeEach, describe, expect, it } from 'vitest'
import { Group, Layer, PaperScope, Path, Project } from 'paper/hosted'
import type { Host } from 'paper/hosted'
import { createHost } from '../../src/document/host.ts'
import { applyChanges, createRoot } from '../../src/document/records.ts'
import type { NodeRecord, Root } from '../../src/document/records.ts'

const visible = 2
const locked = 4
const strokeScaling = 8

function createPath(key: number, x: number, record?: Partial<NodeRecord>) {
  return {
    key,
    type: 'Path',
    flags: visible | strokeScaling,
    name: null,
    matrix: null,
    box: [x, 0, 10, 10, x, 0, 10, 10, x, 0, 10, 10],
    content: JSON.stringify([
      'Path',
      { segments: [[x, 0], [x + 10, 0], [x + 10, 10]], closed: true }
    ]),
    children: [],
    ...record
  }
}

// A layer (1) holding a group (2) of two paths (3, 4), and a path (5):
function createTree(): Root {
  const root = createRoot()
  return applyChanges(root, [
    { kind: 'set', record: { ...root.nodes.get(1)!, children: [2, 5] } },
    {
      kind: 'set',
      record: {
        key: 2,
        type: 'Group',
        flags: visible | strokeScaling,
        name: null,
        matrix: [1, 0, 0, 1, 10, 20],
        box: [0, 0, 30, 10, 0, 0, 30, 10, 0, 0, 30, 10],
        content: '["Group",{"applyMatrix":false}]',
        children: [3, 4]
      }
    },
    { kind: 'set', record: createPath(3, 0) },
    { kind: 'set', record: createPath(4, 20) },
    {
      kind: 'set',
      record: createPath(5, 100, {
        name: 'star',
        flags: visible | locked | strokeScaling
      })
    }
  ])
}

describe('createHost()', () => {
  let root: Root
  let host: Host
  let project: Project

  beforeEach(() => {
    root = createTree()
    host = createHost(() => root)
    new PaperScope().activate()
    project = new Project()
    project.host = host
  })

  it('gives the layers and their children in order', () => {
    expect(project.layers.length).toBe(1)
    const [layer] = project.layers
    expect(layer).toBeInstanceOf(Layer)
    expect(layer.children!.map(({ key }) => key)).toEqual([2, 5])
    const [group, path] = layer.children!
    expect(group).toBeInstanceOf(Group)
    expect(group.children!.map(({ key }) => key)).toEqual([3, 4])
    expect(path).toBeInstanceOf(Path)
  })

  it('loads the content of an item on first access', () => {
    const loaded: number[] = []
    const { getContent } = host
    host.getContent = key => {
      loaded.push(key)
      return getContent(key)
    }
    const path = project.layers[0].children![1] as Path
    expect(loaded).not.toContain(5)
    expect(path.segments.length).toBe(3)
    expect(loaded).toContain(5)
  })

  it('gives bounds before the content loads', () => {
    const loaded: number[] = []
    const { getContent } = host
    host.getContent = key => {
      loaded.push(key)
      return getContent(key)
    }
    const { bounds } = project.layers[0].children![1]
    expect([bounds.x, bounds.y, bounds.width, bounds.height]).toEqual([
      100, 0, 10, 10
    ])
    expect(loaded).not.toContain(5)
  })

  it('gives names, flags and matrices', () => {
    const [group, path] = project.layers[0].children!
    expect(path.name).toBe('star')
    expect(path.locked).toBe(true)
    expect(path.visible).toBe(true)
    expect(group.name).toBeNull()
    expect(group.locked).toBe(false)
    expect(group.matrix.values).toEqual([1, 0, 0, 1, 10, 20])
  })

  it('finds an item by its key through its ancestors', () => {
    expect(host.getAncestorKeys(4)).toEqual([1, 2])
    expect(host.getAncestorKeys(1)).toEqual([])
    const path = project.getItemByKey(4)!
    expect(path.parent!.key).toBe(2)
    expect(project.getItemByKey(9)).toBeNull()
  })

  it('follows the current root', () => {
    root = applyChanges(root, [
      { kind: 'set', record: { ...root.nodes.get(1)!, children: [5] } },
      { kind: 'remove', key: 2 }
    ])
    expect(host.getChildren(1).keys).toEqual([5])
  })

  it('gives the definitions by key and by type', () => {
    const content = '["SymbolDefinition",["Group",{}]]'
    root = applyChanges(root, [
      { kind: 'definition', key: 'symbol/Star', content },
      {
        kind: 'definition',
        key: 'pattern/Dots',
        content: '["PatternDefinition",["Group",{}],{}]'
      }
    ])
    expect(host.getDefinition('symbol/Star')).toBe(content)
    expect(host.getDefinitionKeys('SymbolDefinition')).toEqual(['symbol/Star'])
    expect(host.getDefinitionKeys('PatternDefinition')).toEqual([
      'pattern/Dots'
    ])
  })
})
