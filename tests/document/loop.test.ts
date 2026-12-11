import { beforeEach, describe, expect, it } from 'vitest'
import { ChangeFlag, Path, PaperScope, Project } from 'paper/hosted'
import type { Host, HostColumns } from 'paper/hosted'

// The loop the document is built on, against Paper.js itself: a project loads
// its items from a host's records, tells what a unit of work changed, and
// takes records back into the same items.

type Node = {
  type: string
  content: unknown[]
  children: number[]
  // bounds, strokeBounds and handleBounds, in the item's coordinates:
  box: number[]
}

const layerKey = 1
const pathKey = 2
const visible = 2
const strokeScaling = 8
const contentChanged = 16

describe('the host loop', () => {
  let nodes: Map<number, Node>
  let calls: [string, number | null][]
  let project: Project

  function getColumns(keys: number[], flags = visible | strokeScaling) {
    const typeNames: string[] = []
    const types = keys.map(key => {
      const { type } = nodes.get(key)!
      const index = typeNames.indexOf(type)
      return index === -1 ? typeNames.push(type) - 1 : index
    })
    const columns: HostColumns = {
      keys,
      types,
      typeNames,
      flags: keys.map(() => flags),
      boxes: keys.flatMap(key => nodes.get(key)!.box)
    }
    return columns
  }

  const host: Host = {
    getChildren(key) {
      calls.push(['getChildren', key])
      return getColumns(key === null ? [layerKey] : nodes.get(key)!.children)
    },

    getContent(key) {
      calls.push(['getContent', key])
      return nodes.get(key)!.content
    },

    getAncestorKeys(key) {
      return key === pathKey ? [layerKey] : []
    },

    getDefinition() {
      return null
    },

    getDefinitionKeys() {
      return []
    }
  }

  // An item's own content as getContent() gives it: its JSON without what the
  // records hold, the selection and the children.
  function getContent(item: Path) {
    const json = item.exportJSON({ asString: false }) as [string, any]
    delete json[1].selected
    delete json[1].children
    return json
  }

  beforeEach(() => {
    const box = [0, 0, 100, 50, 0, 0, 100, 50, 0, 0, 100, 50]
    nodes = new Map<number, Node>([
      [
        layerKey,
        { type: 'Layer', content: ['Layer', {}], children: [pathKey], box }
      ],
      [
        pathKey,
        {
          type: 'Path',
          content: [
            'Path',
            {
              segments: [[0, 0], [100, 0], [100, 50]],
              closed: true,
              fillColor: [0, 0, 0]
            }
          ],
          children: [],
          box
        }
      ]
    ])
    calls = []
    new PaperScope().activate()
    project = new Project()
    project.host = host
    project.trackChanges = true
  })

  function getPath() {
    return project.activeLayer.firstChild as Path
  }

  it('loads items from the host records', () => {
    const path = getPath()
    expect(path).toBeInstanceOf(Path)
    expect(path.key).toBe(pathKey)
    expect(calls).not.toContainEqual(['getContent', pathKey])
    expect(path.segments.map(({ point }) => [point.x, point.y])).toEqual([
      [0, 0],
      [100, 0],
      [100, 50]
    ])
    expect(calls).toContainEqual(['getContent', pathKey])
  })

  it('lists a changed item once', () => {
    const path = getPath()
    path.position.x += 10
    path.fillColor = 'red'
    const changes = project.takeChanges()!
    expect(changes.map(({ item }) => item)).toEqual([path])
    expect(changes[0].flags & ChangeFlag.GEOMETRY).toBeTruthy()
    expect(changes[0].flags & ChangeFlag.STYLE).toBeTruthy()
    expect(project.takeChanges()).toEqual([])
  })

  it('gives the content of a changed item', () => {
    const path = getPath()
    path.position.x += 10
    const [type, content] = getContent(path)
    expect(type).toBe('Path')
    expect(content.segments).toEqual([[10, 0], [110, 0], [110, 50]])
    expect(content.closed).toBe(true)
    expect(content.children).toBeUndefined()
  })

  it('takes a new item key', () => {
    const path = Path.circle({ center: [50, 50], radius: 10 })
    const [change] = project.takeChanges()!
    expect(change.item).toBe(path)
    expect(change.flags & ChangeFlag.INSERTION).toBeTruthy()
    expect(path.key).toBeNull()
    path.key = 3
    expect(project.getItemByKey(3)).toBe(path)
    path.fillColor = 'red'
    expect(project.takeChanges()!.map(({ item }) => item!.key)).toEqual([3])
  })

  it('reads bounds from the host boxes', () => {
    const { bounds } = getPath()
    expect([bounds.x, bounds.y, bounds.width, bounds.height]).toEqual([
      0, 0, 100, 50
    ])
    expect(calls).not.toContainEqual(['getContent', pathKey])
  })

  it('restores an item in place', () => {
    const path = getPath()
    const before = getContent(path)
    path.position.x += 10
    path.fillColor = 'red'
    project.takeChanges()
    nodes.get(pathKey)!.content = before
    project.invalidate(
      getColumns([pathKey], visible | strokeScaling | contentChanged)
    )
    expect(getPath()).toBe(path)
    expect(path.position.x).toBe(50)
    expect(path.fillColor!.toCSS(true)).toBe('#000000')
    // Loading the host's content is no change of the script's:
    expect(project.takeChanges()).toEqual([])
  })
})
