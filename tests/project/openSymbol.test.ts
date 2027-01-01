import { beforeEach, describe, expect, it } from 'vitest'
import {
  Color,
  Gradient,
  Group,
  Path,
  Point,
  SymbolDefinition,
  SymbolItem
} from 'paper/hosted'
import type { Item, Rectangle } from 'paper/hosted'
import {
  checkFocus,
  enter,
  enterSymbol,
  getFocusedPath,
  leave
} from '../../src/project/focus.ts'
import { getSelection, selectAll } from '../../src/project/edit.ts'
import { loadProject, serializeProject } from '../../src/project/file.ts'
import { Project } from '../../src/project/Project.ts'
import {
  canRedefine,
  createSymbol,
  deleteSymbols,
  placeSymbol
} from '../../src/project/symbols.ts'
import { scope } from '../../src/scope.ts'

describe('the open symbol', () => {
  let project: Project
  let symbol: SymbolDefinition
  let placed: SymbolItem, other: SymbolItem, above: Path

  const circle = (x: number, fillColor = '#ff0000') => {
    const path = Path.circle([x, 0], 10)
    path.fillColor = new Color(fillColor)
    path.strokeColor = new Color('black')
    path.strokeWidth = 2
    return path
  }

  // A symbol of two circles, placed twice, once twice as large and turned,
  // with a circle above that:
  beforeEach(() => {
    scope.activate()
    project = new Project()
    // As the view does:
    project.on('commit', () => checkFocus(project))
    circle(0).selected = circle(30).selected = true
    project.commit('Draw')
    createSymbol(project)
    placed = getSelection(project)[0] as SymbolItem
    symbol = placed.definition
    placed.scale(2)
    placed.rotate(90)
    project.commit('Transform')
    placeSymbol(project, symbol, new Point(200, 200))
    other = getSelection(project)[0] as SymbolItem
    placed.insertAbove(other)
    above = circle(0)
    project.deselectAll()
    project.commit('Draw')
  })

  const getGroup = () => project.openSymbol!.group
  const expectBounds = (actual: Rectangle, expected: Rectangle) => {
    for (const key of ['x', 'y', 'width', 'height'] as const) {
      expect(actual[key]).toBeCloseTo(expected[key], 3)
    }
  }

  it('shows its art where and as it is placed', () => {
    enter(project, placed)
    const group = getGroup()
    expect(project.focusedGroup).toBe(group)
    expect(group.children!.length).toBe(2)
    expect(project.activeLayer.children).toEqual([other, placed, group, above])
    expectBounds(group.strokeBounds, placed.strokeBounds)
    expect(getFocusedPath(project)).toEqual([group])
  })

  it('makes no step, and saves nothing of it', () => {
    const bytes = serializeProject(project)
    const svg = project.exportSvg({ asString: true })
    const { undoLabel } = project.history
    placed.selected = true
    project.commit('Select')
    enter(project, placed)
    selectAll(project)
    project.commit('Select')
    expect(project.exportDocument({ asString: true })).toBe(svg)
    expect(project.focusedGroup).toBe(getGroup())
    expect(getSelection(project)).toEqual(getGroup().children)
    expect(project.history.undoLabel).toBe(undoLabel)
    expect(serializeProject(project)).toEqual(bytes)
    leave(project)
    expect(project.openSymbol).toBe(null)
    expect(project.activeLayer.children).toEqual([other, placed, above])
    expect(getSelection(project)).toEqual([placed])
    project.deselectAll()
    project.commit('Deselect')
    expect(serializeProject(project)).toEqual(bytes)
  })

  it('changes all that is placed, as steps of the symbol', () => {
    const { bounds } = other
    enter(project, placed)
    // Turned by 90° and twice as large:
    getGroup().children![1].translate([0, 40])
    project.commit('Move')
    expect(project.history.undoLabel).toBe('Move')
    expectBounds(getGroup().strokeBounds, placed.strokeBounds)
    expect(other.bounds.width).toBeCloseTo(bounds.width + 20, 3)
    const moved = other.bounds
    project.undo()
    expectBounds(other.bounds, bounds)
    expectBounds(getGroup().strokeBounds, placed.strokeBounds)
    expect(project.focusedGroup).toBe(getGroup())
    project.redo()
    expectBounds(other.bounds, moved)
    expectBounds(getGroup().strokeBounds, placed.strokeBounds)
    const copy = new Project()
    loadProject(copy, serializeProject(project))
    expect(copy.activeLayer.children!.length).toBe(3)
    expectBounds(copy.activeLayer.children![0].bounds, moved)
    scope.activate()
  })

  it('takes new items, and loses deleted ones', () => {
    enter(project, placed)
    const path = circle(100)
    expect(path.parent).toBe(getGroup())
    project.commit('Draw')
    expect(symbol.item.children!.length).toBe(3)
    // Half as large, with its stroke:
    expect(symbol.item.lastChild!.bounds.width).toBeCloseTo(10, 3)
    expect((symbol.item.lastChild as Path).strokeWidth).toBeCloseTo(1, 5)
    path.remove()
    getGroup().firstChild!.remove()
    project.commit('Delete')
    expect(symbol.item).toBeInstanceOf(Path)
    expect(project.activeLayer.children!.length).toBe(4)
  })

  it('opens the group that it was made of, once', () => {
    const group = new Group([circle(0), circle(30)])
    group.name = 'Tree'
    project.deselectAll()
    group.selected = true
    createSymbol(project)
    const [item] = getSelection(project) as SymbolItem[]
    expect(item.definition.name).toBe('Tree')
    enter(project, item)
    expect(getGroup().children!.map(({ className }) => className)).toEqual([
      'Path',
      'Path'
    ])
  })

  it('keeps the names of what it holds', () => {
    symbol.item.firstChild!.name = 'Leaf'
    above.name = 'Leaf'
    project.commit('Rename')
    enter(project, placed)
    const getNames = (item: Item) => item.children!.map(({ name }) => name)
    expect(getNames(getGroup())).toEqual(['Leaf', null])
    getGroup().firstChild!.translate([10, 0])
    project.commit('Move')
    expect(getNames(symbol.item)).toEqual(['Leaf', null])
    getGroup().firstChild!.name = 'Blossom'
    project.commit('Rename')
    getGroup().addChild(above)
    project.commit('Arrange')
    expect(getNames(symbol.item)).toEqual(['Blossom', null, 'Leaf'])
    project.undo()
    expect(getNames(getGroup())).toEqual(['Blossom', null])
    expect(above.name).toBe('Leaf')
  })

  it('stays in a group of it after an undo', () => {
    enter(project, placed)
    const [a, b] = getGroup().children!
    const inner = new Group([a, b])
    project.commit('Group')
    enter(project, inner)
    a.translate([10, 0])
    project.commit('Move')
    project.undo()
    expect(getFocusedPath(project).length).toBe(2)
    expect(project.focusedGroup!.children!.length).toBe(2)
    leave(project)
    expect(project.focusedGroup).toBe(getGroup())
  })

  it('moves items into the document and back, with undo', () => {
    enter(project, placed)
    const [item] = getGroup().children!
    project.activeLayer.addChild(item)
    project.commit('Arrange')
    expect(project.activeLayer.lastChild).toBe(item)
    expect(symbol.item).toBeInstanceOf(Path)
    project.undo()
    expect(project.activeLayer.lastChild).toBe(above)
    expect(getGroup().children!.length).toBe(2)
    getGroup().addChild(above)
    project.commit('Arrange')
    const { x } = above.position
    getGroup().lastChild!.translate([50, 0])
    project.commit('Move')
    project.undo()
    project.undo()
    expect(project.activeLayer.lastChild).toBe(above)
    expect(above.position.x).toBe(x)
    expect(symbol.item.children!.length).toBe(2)
  })

  it('never holds itself', () => {
    enter(project, placed)
    placeSymbol(project, symbol, new Point(0, 0))
    expect(getGroup().children!.length).toBe(2)
    circle(50)
    project.commit('Draw')
    expect(canRedefine(project, symbol)).toBe(false)
    expect(symbol.item.getItems({ class: SymbolItem })).toEqual([])
  })

  it('shows inherited colors, and only takes edited ones', () => {
    const art = Path.circle({ center: [0, 0], radius: 10, insert: false })
    art.fillColor = art.strokeColor = undefined!
    const inheriting = new SymbolDefinition(art)
    const item = new SymbolItem(inheriting, [300, 0])
    item.fillColor = new Color('#00ff00')
    item.strokeColor = null
    item.scale(3)
    project.commit('Place')
    enter(project, item)
    const [path] = getGroup().children! as Path[]
    expect(path.fillColor!.toCss(true)).toBe('#00ff00')
    path.translate([3, 0])
    project.commit('Move')
    expect(inheriting.item.fillColor).toBe(null)
    path.fillColor = new Color('#0000ff')
    project.commit('Color')
    expect(inheriting.item.fillColor!.toCss(true)).toBe('#0000ff')
  })

  it('shows inherited strokes, and art without any as it is', () => {
    const inherits = circle(0)
    const bare = circle(30)
    inherits.strokeColor = inherits.strokeWidth = undefined!
    bare.strokeColor = null
    const art = new Group([inherits, bare])
    const inheriting = new SymbolDefinition(art)
    const item = new SymbolItem(inheriting, [300, 0])
    item.strokeColor = new Color('#00ff00')
    item.strokeWidth = 2
    item.scale(3)
    project.commit('Place')
    const { bounds } = item
    const getContent = () => project.library.getContent(inheriting.key!)
    const content = getContent()
    enter(project, item)
    const [first, second] = getGroup().children! as Path[]
    expect(getGroup().strokeBounds.width).toBeCloseTo(bounds.width, 3)
    expect(first.strokeWidth).toBeCloseTo(6, 3)
    expect(second.strokeColor).toBe(null)
    first.selected = true
    project.commit('Select')
    expect(getContent()).toBe(content)
    second.translate([3, 0])
    project.commit('Move')
    second.translate([-3, 0])
    project.commit('Move')
    expect(getContent()).toBe(content)
    first.strokeColor = null
    expect(project.commit('No Stroke')).toBe(true)
    expect(item.bounds.width).toBeCloseTo(bounds.width - 3, 3)
  })

  it('keeps gradients, without steps for looking at them', () => {
    const path = circle(0)
    path.fillColor = new Color(
      new Gradient(['red', 'blue']),
      [-10, 0],
      [10, 0]
    )
    project.deselectAll()
    path.selected = true
    createSymbol(project)
    const item = getSelection(project)[0] as SymbolItem
    item.scale(2)
    project.commit('Scale')
    enter(project, item)
    const [art] = getGroup().children! as Path[]
    expect(art.fillColor!.destination!.x).toBeCloseTo(20, 3)
    art.selected = true
    project.commit('Select')
    expect(project.history.undoLabel).toBe('Scale')
    art.translate([10, 0])
    project.commit('Move')
    const { fillColor } = item.definition.item as Path
    expect(fillColor!.destination!.x).toBeCloseTo(15, 3)
  })

  it('closes when it, the placed one or what holds it goes', () => {
    enter(project, placed)
    above.selected = true
    project.commit('Select')
    expect(project.openSymbol).toBe(null)
    enter(project, placed)
    project.activeLayer.locked = true
    project.commit('Lock')
    expect(project.openSymbol).toBe(null)
    project.activeLayer.locked = false
    enter(project, placed)
    deleteSymbols(project, [symbol])
    expect(project.openSymbol).toBe(null)
    expect(project.focusedGroup).toBe(null)
    expect(project.activeLayer.children!.length).toBe(3)
  })

  it('opens without being placed, and where the placed one is selected', () => {
    const view = { center: placed.position.add(500), update: () => {} }
    // The project has no view on Node:
    Object.defineProperty(project, 'view', { value: view })
    other.remove()
    placed.remove()
    project.commit('Delete')
    enterSymbol(project, symbol)
    expectBounds(getGroup().bounds, getGroup().bounds)
    expect(getGroup().position.x).toBeCloseTo(view.center.x, 3)
    getGroup().firstChild!.remove()
    project.commit('Delete')
    expect(symbol.item).toBeInstanceOf(Path)
    enter(project, null)
    expect(project.activeLayer.children).toEqual([above] as Item[])
  })
})
