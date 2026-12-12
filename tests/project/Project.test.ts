import { beforeEach, describe, expect, it } from 'vitest'
import { Group, PaperScope, Path } from 'paper/hosted'
import { Project } from '../../src/project/Project.ts'
import type { Root } from '../../src/project/records.ts'

describe('Project', () => {
  let project: Project

  // A project with one path, as the first step of its history:
  function createPath() {
    const path = new Path({
      segments: [[0, 0], [100, 0], [100, 50]],
      closed: true,
      fillColor: 'black',
      strokeColor: null
    })
    project.commit('Draw')
    return path
  }

  beforeEach(() => {
    new PaperScope().activate()
    project = new Project()
  })

  it('starts with one empty layer and nothing to undo', () => {
    expect(project.layers.length).toBe(1)
    expect(project.commit('Nothing')).toBe(false)
    expect(project.undo()).toBe(false)
    expect(project.redo()).toBe(false)
  })

  it('records a new item with a key', () => {
    const { root } = project
    const path = createPath()
    expect(path.key).toBe(2)
    expect(project.root).not.toBe(root)
    expect(project.root.nodes.get(2)).toMatchObject({
      type: 'Path',
      box: [0, 0, 100, 50, 0, 0, 100, 50, 0, 0, 100, 50],
      children: []
    })
    expect(project.root.nodes.get(1)!.children).toEqual([2])
    // The old root is as it was:
    expect(root.nodes.get(1)!.children).toEqual([])
  })

  it('makes no step of a unit of work that changes nothing', () => {
    const path = createPath()
    const { root } = project
    expect(project.commit('Nothing')).toBe(false)
    expect(project.root).toBe(root)
    path.position.x += 10
    path.position.x -= 10
    expect(project.commit('Back and forth')).toBe(false)
    expect(project.root).toBe(root)
  })

  it('shares the records of items that did not change', () => {
    const path = createPath()
    const other = Path.line([0, 0], [10, 10])
    project.commit('Draw')
    const { root } = project
    path.position.x += 10
    expect(project.commit('Move')).toBe(true)
    expect(project.root.nodes.get(path.key!)).not.toBe(
      root.nodes.get(path.key!)
    )
    expect(project.root.nodes.get(other.key!)).toBe(root.nodes.get(other.key!))
  })

  it('undoes and redoes a change in the same item', () => {
    const path = createPath()
    path.position.x += 10
    path.fillColor = 'red'
    project.commit('Move')
    expect(project.undo()).toBe(true)
    expect(project.activeLayer.firstChild).toBe(path)
    expect(path.position.x).toBe(50)
    expect(path.fillColor!.toCSS(true)).toBe('#000000')
    expect(project.redo()).toBe(true)
    expect(project.activeLayer.firstChild).toBe(path)
    expect(path.position.x).toBe(60)
    expect(path.fillColor!.toCSS(true)).toBe('#ff0000')
    // Undoing is no change of its own:
    expect(project.commit('Nothing')).toBe(false)
  })

  it('undoes and redoes a new item', () => {
    createPath()
    const layer = project.activeLayer
    expect(project.undo()).toBe(true)
    expect(layer.children).toEqual([])
    expect(project.redo()).toBe(true)
    expect(layer.children!.map(({ key }) => key)).toEqual([2])
    expect((layer.firstChild as Path).segments.length).toBe(3)
  })

  it('brings a removed item back as the same item', () => {
    const path = createPath()
    path.remove()
    expect(project.commit('Remove')).toBe(true)
    expect(project.root.nodes.has(2)).toBe(false)
    expect(project.undo()).toBe(true)
    expect(project.activeLayer.children).toEqual([path])
    expect(path.key).toBe(2)
    expect(path.segments.length).toBe(3)
    expect(project.redo()).toBe(true)
    expect(project.activeLayer.children).toEqual([])
  })

  it('records the items of a new group', () => {
    const group = new Group([
      Path.line([0, 0], [10, 10]),
      Path.line([20, 0], [30, 10])
    ])
    project.commit('Group')
    const keys = group.children!.map(({ key }) => key!)
    expect(project.root.nodes.get(group.key!)!.children).toEqual(keys)
    expect(keys.every(key => project.root.nodes.has(key))).toBe(true)
    project.undo()
    expect(project.activeLayer.children).toEqual([])
    project.redo()
    const restored = project.activeLayer.firstChild as Group
    expect(restored.children!.map(({ key }) => key)).toEqual(keys)
  })

  it('undoes data changed in place', () => {
    const path = createPath()
    path.data.count = 1
    expect(project.commit('Count')).toBe(true)
    path.data.count = 2
    expect(project.commit('Count')).toBe(true)
    project.undo()
    expect(path.data.count).toBe(1)
  })

  it('undoes a new order of children', () => {
    const first = createPath()
    const second = Path.line([0, 0], [10, 10])
    project.commit('Draw')
    second.sendToBack()
    expect(project.commit('Send to Back')).toBe(true)
    const layer = project.activeLayer
    expect(project.root.nodes.get(1)!.children).toEqual([
      second.key,
      first.key
    ])
    project.undo()
    expect(layer.children).toEqual([first, second])
    project.redo()
    expect(layer.children).toEqual([second, first])
  })

  it('makes no step of a selection, but restores it with a step', () => {
    const path = createPath()
    path.selected = true
    expect(project.commit('Select')).toBe(false)
    expect(project.root.nodes.get(2)!.flags & 1).toBe(1)
    path.position.x += 10
    project.commit('Move')
    path.selected = false
    project.commit('Deselect')
    project.undo()
    expect(path.position.x).toBe(50)
    expect(path.selected).toBe(true)
  })

  it('tells when its records changed', () => {
    const roots: Root[] = []
    project.on('change', () => roots.push(project.root))
    createPath()
    project.undo()
    project.redo()
    project.commit('Nothing')
    expect(roots.length).toBe(3)
    expect(roots[2]).toBe(roots[0])
  })

  it('loads from a root', () => {
    const path = createPath()
    path.name = 'triangle'
    project.commit('Name')
    new PaperScope().activate()
    const copy = new Project(project.root)
    const loaded = copy.activeLayer.firstChild as Path
    expect(loaded.name).toBe('triangle')
    expect(loaded.key).toBe(path.key)
    expect(loaded.segments.length).toBe(3)
    const added = Path.line([0, 0], [10, 10])
    copy.commit('Draw')
    expect(added.key).toBe(3)
  })

  it('gives new items a visible style to start with', () => {
    const path = new Path([[0, 0], [10, 10]])
    expect(path.fillColor!.toCSS(true)).toBe('#ffffff')
    expect(path.strokeColor!.toCSS(true)).toBe('#000000')
    expect(path.strokeWidth).toBe(1)
  })

  it('gives new items the style of the selection', () => {
    const path = createPath()
    path.strokeColor = 'red'
    path.strokeWidth = 4
    path.selected = true
    project.commit('Select')
    const added = new Path([[0, 0], [10, 10]])
    expect(added.fillColor!.toCSS(true)).toBe('#000000')
    expect(added.strokeColor!.toCSS(true)).toBe('#ff0000')
    expect(added.strokeWidth).toBe(4)
  })
})
