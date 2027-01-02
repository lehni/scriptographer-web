import { beforeEach, describe, expect, it } from 'vitest'
import {
  Color,
  CompoundPath,
  Group,
  Path,
  PatternDefinition,
  Point,
  SymbolDefinition,
  SymbolItem
} from 'paper/hosted'
import type { Item } from 'paper/hosted'
import { getSelection } from '../../src/project/edit.ts'
import { Project } from '../../src/project/Project.ts'
import {
  breakLinks,
  canRedefine,
  countPlacements,
  createSymbol,
  deleteSymbols,
  deleteUnusedSymbols,
  getSelectedSymbols,
  placeSymbol,
  redefineSymbol,
  swapSymbols
} from '../../src/project/symbols.ts'
import { scope } from '../../src/scope.ts'

describe('symbols', () => {
  let project: Project

  const rectangle = (x: number, size = 10, fillColor = '#ff0000') =>
    Path.rectangle({
      point: [x, 0],
      size: [size, size],
      fillColor: fillColor as unknown as Color,
      strokeColor: null
    })

  function select(...items: Item[]) {
    project.deselectAll()
    items.forEach(item => (item.selected = true))
    project.commit('Select')
  }

  // A symbol of a rectangle, placed there:
  function createSquare(x = 0, size = 10) {
    select(rectangle(x, size))
    createSymbol(project)
    const [placed] = getSelectedSymbols(project)
    return { placed, symbol: placed.definition }
  }

  const getX = (items: Item[]) => items.map(({ bounds }) => bounds.x)

  beforeEach(() => {
    scope.activate()
    project = new Project()
  })

  it('makes a symbol of an item, in its place', () => {
    const below = rectangle(0)
    const item = rectangle(20)
    item.name = 'Square'
    const above = rectangle(40)
    select(item)
    createSymbol(project)
    const [placed] = getSelectedSymbols(project)
    expect([...project.activeLayer.children!]).toEqual([below, placed, above])
    expect(placed.bounds.toString()).toBe(
      '{ x: 20, y: 0, width: 10, height: 10 }'
    )
    expect(placed.definition.name).toBe('Square')
    expect(placed.definition.item.position.toString()).toBe('{ x: 0, y: 0 }')
    project.undo()
    expect([...project.activeLayer.children!]).toEqual([below, item, above])
    expect(project.library.list).toEqual([])
    expect(item.bounds.x).toBe(20)
  })

  it('makes a symbol of several items, where the top one is', () => {
    const [first, between, second, above] = [0, 20, 40, 60].map(x =>
      rectangle(x)
    )
    select(first, second)
    createSymbol(project)
    const [placed] = getSelectedSymbols(project)
    expect([...project.activeLayer.children!]).toEqual([between, placed, above])
    expect(placed.bounds.width).toBe(50)
    project.undo()
    expect([...project.activeLayer.children!]).toEqual([
      first,
      between,
      second,
      above
    ])
    expect(getX([first, second])).toEqual([0, 40])
  })

  it('keeps art in place whose strokes reach out unevenly', () => {
    const item = Path.line([0, 0], [10, 0])
    item.add([0, 2])
    item.strokeColor = '#000000' as unknown as Color
    item.strokeWidth = 4
    const bounds = item.strokeBounds.toString()
    select(item)
    createSymbol(project)
    const [placed] = getSelectedSymbols(project)
    expect(placed.strokeBounds.toString()).toBe(bounds)
  })

  it('deletes a symbol that is placed', () => {
    const { placed, symbol } = createSquare()
    deleteSymbols(project, [symbol])
    expect(project.library.list).toEqual([])
    expect(placed.isInserted()).toBe(false)
    project.undo()
    expect(getSelectedSymbols(project)).toEqual([placed])
    expect(project.library.list.length).toBe(1)
  })

  it('leaves the style of new items, and takes none of it', () => {
    project.currentStyle = { fillColor: '#00ff00', strokeColor: '#0000ff' }
    const { placed } = createSquare()
    // Undo and files load it again:
    placed.position.x += 10
    project.commit('Move')
    project.undo()
    expect(placed.bounds.width).toBe(10)
    expect(placed.fillColor).toBeFalsy()
    const added = new Path()
    expect(added.fillColor!.toCss(true)).toBe('#ff0000')
  })

  it('places, counts and swaps symbols', () => {
    const { placed, symbol } = createSquare()
    placeSymbol(project, symbol, new Point(105, 55))
    const [second] = getSelectedSymbols(project)
    expect(second.bounds.toString()).toBe(
      '{ x: 100, y: 50, width: 10, height: 10 }'
    )
    expect(countPlacements(project).get(symbol)).toBe(2)
    const { symbol: large } = createSquare(0, 40)
    placed.rotate(45)
    placed.scale(2)
    const { bounds } = placed
    swapSymbols(project, [placed], large)
    expect(placed.definition).toBe(large)
    expect(placed.bounds.width).toBeCloseTo(bounds.width)
    expect(placed.bounds.x).toBeCloseTo(bounds.x)
    expect(placed.rotation).toBeCloseTo(45)
    expect(countPlacements(project).get(large)).toBe(2)
    project.undo()
    expect(placed.definition).toBe(symbol)
  })

  it('breaks links', () => {
    const { placed, symbol } = createSquare()
    placed.scale(2)
    breakLinks(project, [placed])
    const [art] = getSelection(project)
    expect(art).toBeInstanceOf(Path)
    expect(art.bounds.width).toBe(20)
    expect(countPlacements(project).get(symbol)).toBeUndefined()
    expect(project.library.list.length).toBe(1)
    project.undo()
    expect(getSelectedSymbols(project)).toEqual([placed])
  })

  it('redefines a symbol, which placed ones follow in their places', () => {
    const { placed, symbol } = createSquare()
    placeSymbol(project, symbol, new Point(105, 5))
    const [second] = getSelectedSymbols(project)
    select(placed)
    breakLinks(project, [placed])
    const [art] = getSelection(project)
    art.scale(2)
    project.commit('Scale')
    redefineSymbol(project, symbol)
    const [third] = getSelectedSymbols(project)
    expect(third.definition).toBe(symbol)
    expect(getX([second, third])).toEqual([95, -5])
    expect(second.bounds.width).toBe(20)
    project.undo()
    expect(second.bounds.width).toBe(10)
    expect(getSelection(project)).toEqual([art])
    project.redo()
    expect(second.bounds.width).toBe(20)
  })

  it('redefines symbols whose origin is elsewhere', () => {
    const symbol = new SymbolDefinition(rectangle(50))
    const placed = symbol.place([100, 0])
    project.commit('Place')
    const { x } = placed.bounds
    select(rectangle(0))
    redefineSymbol(project, symbol)
    expect(placed.bounds.x).toBeCloseTo(x)
  })

  it("doesn't let a symbol hold itself", () => {
    const { placed, symbol } = createSquare()
    expect(canRedefine(project, symbol)).toBe(false)
    select(new Group([placed]))
    createSymbol(project)
    expect(canRedefine(project, symbol)).toBe(false)
    const before = project.library.list
    redefineSymbol(project, symbol)
    expect(project.library.list).toBe(before)
    project.deselectAll()
    expect(canRedefine(project, symbol)).toBe(false)
    select(rectangle(0))
    expect(canRedefine(project, symbol)).toBe(true)
  })

  it('deletes a symbol and leaves what shows, also in other ones', () => {
    const { placed, symbol } = createSquare()
    // One that is nothing but the symbol, and a pattern that holds it:
    select(placed)
    createSymbol(project)
    const [outer] = getSelectedSymbols(project)
    const pattern = new PatternDefinition(new Group([symbol.place([5, 5])]))
    rectangle(100).fillColor = { pattern } as never
    project.commit('Draw')
    expect(countPlacements(project).get(symbol)).toBe(2)
    const bounds = outer.bounds.toString()
    deleteSymbols(project, [symbol])
    expect(project.library.getUsed(`{"$":"${symbol.key}"}`)).toEqual([])
    expect(outer.bounds.toString()).toBe(bounds)
    expect(outer.definition.item).toBeInstanceOf(Path)
    expect(pattern.item.firstChild).toBeInstanceOf(Path)
    project.undo()
    expect(countPlacements(project).get(symbol)).toBe(2)
    expect(outer.definition.item).toBeInstanceOf(SymbolItem)
    expect(outer.bounds.toString()).toBe(bounds)
  })

  it('deletes all symbols that nothing uses, in one step', () => {
    const { symbol: used } = createSquare()
    const { placed } = createSquare()
    select(placed)
    createSymbol(project)
    getSelectedSymbols(project)[0].remove()
    project.commit('Remove')
    expect(project.library.list.length).toBe(3)
    deleteUnusedSymbols(project)
    expect(project.library.list.map(({ key }) => key)).toEqual([used.key])
    project.undo()
    expect(project.library.list.length).toBe(3)
  })

  it('deletes unused symbols that hold each other, in any order', () => {
    const [outer, inner, leaf] = [0, 20, 40].map(x => createSquare(x).symbol)
    const hold = (holder: SymbolDefinition, held: SymbolDefinition) => {
      placeSymbol(project, held, new Point(0, 0))
      redefineSymbol(project, holder)
    }
    hold(inner, leaf)
    hold(outer, inner)
    project.activeLayer.removeChildren()
    project.commit('Remove')
    deleteUnusedSymbols(project)
    expect(project.library.list).toEqual([])
    project.undo()
    expect(project.library.list.length).toBe(3)
  })

  it('deletes placed symbols that hold each other at once', () => {
    const { placed, symbol: inner } = createSquare()
    select(placed)
    createSymbol(project)
    const [{ definition: outer }] = getSelectedSymbols(project)
    deleteSymbols(project, [outer, inner])
    expect(project.library.list).toEqual([])
    expect(project.activeLayer.firstChild).toBeInstanceOf(Path)
  })

  it('takes the whole compound path of a selected path', () => {
    const compound = new CompoundPath([rectangle(0, 30), rectangle(10)])
    select(compound.lastChild!)
    createSymbol(project)
    const [placed] = getSelectedSymbols(project)
    expect(placed.isInserted()).toBe(true)
    expect(placed.definition.item.children!.length).toBe(2)
  })

  it('keeps the names of several items', () => {
    const items = [rectangle(0), rectangle(20)]
    items.forEach((item, index) => (item.name = 'AB'[index]))
    select(...items)
    createSymbol(project)
    const [{ definition }] = getSelectedSymbols(project)
    expect(definition.item.children!.map(({ name }) => name)).toEqual([
      'A', 'B'
    ])
  })

  it('renames symbols, also back to none', () => {
    const { symbol } = createSquare()
    const { key, item } = symbol
    project.library.rename(key!, '')
    expect(project.commit('Rename')).toBe(false)
    project.library.rename(key!, 'Box')
    expect(project.commit('Rename')).toBe(true)
    expect(symbol.name).toBe('Box')
    project.library.rename(key!, '')
    project.commit('Rename')
    expect(symbol.name).toBe(null)
    project.undo()
    expect(symbol.name).toBe('Box')
    expect(symbol.item.bounds.toString()).toBe(item.bounds.toString())
  })
})
