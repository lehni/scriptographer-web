import { readFileSync } from 'node:fs'
import { beforeEach, describe, expect, it } from 'vitest'
import { CompoundPath, Group, Layer, PaperScope, Path } from 'paper/hosted'
import type { Color, Item, PointText, SymbolItem } from 'paper/hosted'
import { checkFile } from '../../src/project/checkFile.ts'
import { getSelectionColor } from '../../src/project/edit.ts'
import { loadProject, serializeProject } from '../../src/project/file.ts'
import { Project } from '../../src/project/Project.ts'

describe('file', () => {
  let project: Project

  function createProject() {
    new PaperScope().activate()
    return new Project()
  }

  // Loads the project's file into a new project.
  function reload() {
    const bytes = serializeProject(project)
    const loaded = createProject()
    loadProject(loaded, bytes)
    return loaded
  }

  function createGradientPath() {
    return new Path({
      segments: [[0, 0], [100, 0], [100, 50]],
      fillColor: {
        gradient: { stops: ['yellow', 'red'] },
        origin: [0, 0],
        destination: [100, 0]
      }
    })
  }

  beforeEach(() => {
    project = createProject()
  })

  it('saves and loads a tree with the same items in order', () => {
    const group = new Group([
      Path.line([0, 0], [10, 10]),
      Path.line([20, 0], [30, 10])
    ])
    group.name = 'pair'
    new CompoundPath({
      children: [
        Path.rectangle([0, 0], [100, 100]),
        Path.rectangle([25, 25], [50, 50])
      ],
      fillColor: 'black'
    })
    createGradientPath().selected = true
    const hidden = new Layer()
    hidden.visible = false
    Path.circle([50, 50], 20)
    project.commit('Draw')
    const loaded = reload()
    expect(loaded.layers.length).toBe(2)
    expect(loaded.layers[0].children!.map(item => item.className)).toEqual([
      'Group', 'CompoundPath', 'Path'
    ])
    expect(loaded.exportJson()).toBe(project.exportJson())
  })

  it('keeps empty layers, and what the layers after them hold', () => {
    new Layer()
    Path.line([0, 0], [10, 10])
    new Layer()
    new Layer()
    project.commit('Draw')
    const loaded = reload()
    expect(loaded.layers.map(layer => layer.children!.length)).toEqual([
      0, 1, 0, 0
    ])
  })

  it('gives the layers of files without colors their own', () => {
    const layer = '[["Layer",{"applyMatrix":true}],[]]'
    const loaded = createProject()
    loadProject(
      loaded,
      new TextEncoder().encode(`{"version":2,"layers":[${layer},${layer}]}`)
    )
    const getColors = (project: Project) =>
      project.layers.map(getSelectionColor)
    const [first, second] = getColors(loaded)
    expect(first).toBe('#009dec')
    expect(second).toBeDefined()
    expect(second).not.toBe(first)
    // That is no step, and stays when it is saved:
    expect(loaded.commit('Nothing')).toBe(false)
    expect(loaded.undo()).toBe(false)
    project = loaded
    expect(getColors(reload())).toEqual([first, second])
  })

  it('keeps the colors of layers that hold items', () => {
    const [first] = project.layers
    const second = new Layer()
    project.commit('New Layer')
    const path = Path.rectangle([0, 0], [10, 10])
    project.commit('Draw')
    const colors = [first, second].map(getSelectionColor)
    // The items have none of their own, to take that of the layer they are in:
    expect(path.selectedColor).toBeFalsy()
    // Also not when they come with their layer:
    const third = new Layer()
    const other = Path.rectangle([0, 0], [10, 10])
    project.commit('Both')
    expect(other.selectedColor).toBeFalsy()
    first.bringToFront()
    project.commit('Arrange')
    expect(reload().layers.map(getSelectionColor)).toEqual([
      colors[1],
      getSelectionColor(third),
      colors[0]
    ])
  })

  it('saves the committed state, not what changed since', () => {
    const path = Path.line([0, 0], [10, 10])
    project.commit('Draw')
    path.strokeColor = 'red' as unknown as Color
    Path.line([20, 0], [30, 10])
    const [layer] = reload().layers
    expect(layer.children!.length).toBe(1)
    expect(layer.firstChild!.strokeColor!.toCss(true)).toBe('#000000')
  })

  it('loads with nothing to undo, and no step of a selection', () => {
    Path.line([0, 0], [10, 10])
    project.commit('Draw')
    const loaded = reload()
    expect(loaded.history.canUndo).toBe(false)
    expect(loaded.commit('Nothing')).toBe(false)
    loaded.layers[0].firstChild!.selected = true
    expect(loaded.commit('Select')).toBe(false)
    expect(loaded.history.canUndo).toBe(false)
  })

  it('makes no step for an unchanged gradient after loading', () => {
    createGradientPath()
    project.commit('Draw')
    const loaded = reload()
    const path = loaded.layers[0].firstChild!
    path.position.x += 10
    path.position.x -= 10
    expect(loaded.commit('Back and forth')).toBe(false)
    path.position.x += 10
    expect(loaded.commit('Move')).toBe(true)
    loaded.undo()
    expect(path.position.x).toBe(50)
    expect(path.fillColor!.gradient!.stops.length).toBe(2)
  })

  it('saves the same file again after loading', () => {
    new Group([createGradientPath(), Path.line([20, 0], [30, 10])])
    project.commit('Draw')
    expect(serializeProject(reload())).toEqual(serializeProject(project))
  })

  it('loads a file of before, and saves it as one of now', () => {
    // With all kinds of definitions, written with Paper.js 1.0.0-rc.10:
    const bytes = readFileSync('tests/project/files/version-3.json')
    checkFile(bytes)
    project = createProject()
    loadProject(project, bytes)
    const { symbols, swatches, patterns } = project.definitions
    const getNames = (definitions: readonly { name: string | null }[]) =>
      definitions.map(({ name }) => name)
    expect(getNames(symbols)).toEqual(['Sun', 'Tree'])
    expect(getNames(swatches)).toEqual(['Ink', 'Sun'])
    const [tree, dotted, shining, art, line, text] = project.activeLayer
      .children as Path[]
    expect((tree as Item as SymbolItem).definition).toBe(symbols[1])
    expect(tree.bounds.width).toBe(52)
    const [sun, leaf] = symbols[1].item.children!
    expect((sun as SymbolItem).definition).toBe(symbols[0])
    expect(leaf.fillColor!.swatch).toBe(swatches[0])
    expect(leaf.fillColor!.tint).toBe(0.5)
    expect(dotted.fillColor!.pattern).toBe(patterns[0])
    expect(patterns[0].size!.width).toBe(30)
    expect(shining.fillColor!.swatch).toBe(swatches[1])
    expect(art.fillColor!.gradient!.stops.length).toBe(2)
    expect(art.data).toEqual({
      list: ['#ff0000'],
      note: '["@symbol/1"]',
      $price: 5
    })
    expect(line.dashArray).toEqual([6, 3])
    expect((text as Item as PointText).content).toBe('Say "hi"')
    // Nothing of it changed, and changes don't take more with them:
    expect(project.commit('Nothing')).toBe(false)
    const file = serializeProject(project)
    for (const item of [tree, dotted, shining, art, line, text]) {
      item.position.x += 10
    }
    expect(project.commit('Move')).toBe(true)
    expect(project.library.list.length).toBe(5)
    project.undo()
    expect(serializeProject(project)).toEqual(file)
    expect(serializeProject(reload())).toEqual(file)
  })

  it('loads a file of records', () => {
    const path = '["Path",{"applyMatrix":true,"segments":[[0,0],[10,10]]}]'
    const record = { flags: 10, name: null, matrix: null, box: null }
    const bytes = new TextEncoder().encode(
      JSON.stringify({
        nodes: [
          {
            ...record,
            key: 1,
            type: 'Layer',
            content: '["Layer",{}]',
            children: [2]
          },
          {
            ...record,
            key: 2,
            type: 'Group',
            content: '["Group",{"name":"pair"}]',
            children: [4, 3]
          },
          { ...record, key: 3, type: 'Path', content: path, children: [] },
          { ...record, key: 4, type: 'Path', content: path, children: [] }
        ],
        layers: [1],
        definitions: [],
        nextKey: 5
      })
    )
    loadProject(project, bytes)
    expect(project.layers.length).toBe(1)
    const group = project.layers[0].firstChild!
    expect(group.name).toBe('pair')
    expect(group.children!.map(item => item.className)).toEqual([
      'Path', 'Path'
    ])
    expect(project.history.canUndo).toBe(false)
    expect(project.commit('Nothing')).toBe(false)
    // The records hold other texts than the items export:
    group.position.x += 10
    group.firstChild!.position.x -= 10
    group.lastChild!.position.x -= 10
    expect(project.commit('Back and forth')).toBe(false)
  })
})
