import { beforeEach, describe, expect, it } from 'vitest'
import {
  Color,
  Group,
  Path,
  PatternDefinition,
  SwatchDefinition,
  SymbolDefinition
} from 'paper/hosted'
import type { Item } from 'paper/hosted'
import { checkFile } from '../../src/project/checkFile.ts'
import { loadProject, serializeProject } from '../../src/project/file.ts'
import { Project } from '../../src/project/Project.ts'
import {
  addDefaultSwatches,
  applyPaint,
  canApply,
  canCreateSwatch,
  canDeletePaint,
  createSwatch,
  deletePaints,
  getPaintName,
  getPaints,
  getUnusedPaints,
  unlinkPaint
} from '../../src/project/swatches.ts'
import { scope } from '../../src/scope.ts'

describe('swatches', () => {
  let project: Project

  const rectangle = (x: number, fillColor: unknown = '#ff0000') =>
    Path.rectangle({
      point: [x, 0],
      size: [10, 10],
      fillColor: fillColor as Color
    })

  const getFills = (items: Item[]) =>
    items.map(({ fillColor }) => fillColor!.toCss(true))

  function select(...items: Item[]) {
    project.deselectAll()
    items.forEach(item => (item.selected = true))
    project.commit('Select')
  }

  // A swatch of a color or gradient, as a step:
  function create(props: object) {
    const swatch = new SwatchDefinition(props)
    project.library.create(swatch)
    project.commit('Create')
    return swatch
  }

  beforeEach(() => {
    scope.activate()
    project = new Project()
  })

  it('makes a swatch that the selection follows, as one step', () => {
    const items = [rectangle(0), rectangle(20)]
    select(...items)
    expect(canCreateSwatch(project, 'fillColor')).toBe(true)
    const swatch = createSwatch(project, 'fillColor')
    expect(getPaints(project)).toEqual([swatch])
    expect(getPaintName(swatch)).toBe('FF0000')
    swatch.color = '#0000ff' as unknown as Color
    project.commit('Edit')
    expect(getFills(items)).toEqual(['#0000ff', '#0000ff'])
    project.undo()
    project.undo()
    expect(getPaints(project)).toEqual([])
    expect(getFills(items)).toEqual(['#ff0000', '#ff0000'])
    expect(items[0].fillColor!.swatch).toBe(null)
    select(items[0], rectangle(40, '#00ff00'))
    expect(canCreateSwatch(project, 'fillColor')).toBe(false)
  })

  it('makes a swatch for new items', () => {
    project.currentStyle.fillColor = '#00ff00' as unknown as Color
    const swatch = createSwatch(project, 'fillColor')
    expect(project.library.list.length).toBe(1)
    expect(new Path().fillColor!.swatch).toBe(swatch)
    expect(project.history.undoLabel).toBe('Create Swatch')
  })

  it('applies swatches, patterns and none, also in groups', () => {
    const swatch = create({ color: '#0000ff' })
    const items = [rectangle(0), rectangle(20)]
    select(new Group(items))
    applyPaint(project, 'fillColor', swatch)
    expect(items.map(({ fillColor }) => fillColor!.swatch)).toEqual([
      swatch,
      swatch
    ])
    applyPaint(project, 'strokeColor', null)
    expect(items.map(({ strokeColor }) => strokeColor)).toEqual([null, null])
    const pattern = new PatternDefinition(rectangle(0))
    project.library.create(pattern)
    applyPaint(project, 'fillColor', pattern)
    expect(items.map(({ fillColor }) => fillColor!.pattern)).toEqual([
      pattern,
      pattern
    ])
    project.undo()
    expect(items.map(({ fillColor }) => fillColor!.swatch)).toEqual([
      swatch,
      swatch
    ])
  })

  it('runs gradients across each item, and not through new ones', () => {
    const gradient = { stops: ['#ff0000', '#0000ff'] }
    const swatch = create({ gradient })
    project.deselectAll()
    expect(canApply(project, swatch)).toBe(false)
    const items = [rectangle(0), rectangle(20)]
    select(...items)
    expect(canApply(project, swatch)).toBe(true)
    applyPaint(project, 'fillColor', swatch)
    expect(items.map(({ fillColor }) => fillColor!.origin!.x)).toEqual([0, 20])
    unlinkPaint(project, 'fillColor')
    expect(items.map(({ fillColor }) => fillColor!.swatch)).toEqual([
      null,
      null
    ])
    expect(items.map(({ fillColor }) => fillColor!.origin!.x)).toEqual([0, 20])
    // And as a swatch again:
    select(items[1])
    const other = createSwatch(project, 'fillColor')
    expect(other.gradient!.stops.length).toBe(2)
    expect(items[1].fillColor!.swatch).toBe(other)
    expect(items[1].fillColor!.origin!.x).toBe(20)
  })

  it('deletes swatches and leaves their colors, also in symbols', () => {
    const swatch = create({ color: '#ff0000' })
    const tinted = rectangle(0, { swatch, tint: 0.5 })
    const definition = new SymbolDefinition(rectangle(0, { swatch }))
    definition.place([50, 50])
    project.currentStyle.fillColor = { swatch } as unknown as Color
    project.commit('Draw')
    deletePaints(project, [swatch])
    expect(getPaints(project)).toEqual([])
    const getItems = () => [tinted, definition.item]
    expect(getFills(getItems())).toEqual(['#ff8080', '#ff0000'])
    expect(getItems().map(({ fillColor }) => fillColor!.swatch)).toEqual([
      null,
      null
    ])
    // New items don't bring it back:
    new Path([0, 0], [10, 10])
    project.commit('Draw')
    expect(getPaints(project)).toEqual([])
    project.undo()
    project.undo()
    expect(getPaints(project)).toEqual([swatch])
    swatch.color = '#0000ff' as unknown as Color
    expect(getFills(getItems())).toEqual(['#8080ff', '#0000ff'])
  })

  it('deletes what nothing uses, but no patterns that are used', () => {
    const used = create({ color: '#ff0000' })
    create({ color: '#00ff00' })
    const pattern = new PatternDefinition(
      new Group([rectangle(0, { swatch: used })])
    )
    const item = rectangle(0, { pattern })
    project.commit('Draw')
    expect(canDeletePaint(project, used)).toBe(true)
    expect(canDeletePaint(project, pattern)).toBe(false)
    deletePaints(project, getUnusedPaints(project))
    expect(getPaints(project)).toEqual([used, pattern])
    item.remove()
    project.commit('Remove')
    expect(getUnusedPaints(project)).toEqual([used, pattern])
    deletePaints(project, [pattern])
    expect(getPaints(project)).toEqual([used])
  })

  it('keeps what unused symbols use, also in files', () => {
    const swatch = create({ color: '#ff0000' })
    const pattern = new PatternDefinition(new Group([rectangle(0)]))
    const symbol = new SymbolDefinition(
      new Group([rectangle(0, { swatch }), rectangle(0, { pattern })])
    )
    const placed = symbol.place([0, 0])
    project.commit('Draw')
    placed.remove()
    project.commit('Remove')
    expect(canDeletePaint(project, pattern)).toBe(false)
    expect(getUnusedPaints(project)).toEqual([])
    const other = new Project()
    loadProject(other, serializeProject(project))
    deletePaints(other, [other.definitions.swatches[0]])
    const bytes = serializeProject(other)
    expect(() => checkFile(bytes)).not.toThrow()
    expect(new TextDecoder().decode(bytes)).not.toContain('@swatch')
  })

  it('gives new items no swatch whose making was undone', () => {
    project.currentStyle.fillColor = '#ff0000' as unknown as Color
    createSwatch(project, 'fillColor')
    project.undo()
    expect(getPaints(project)).toEqual([])
    new Path([0, 0], [10, 10])
    project.commit('Draw')
    expect(getPaints(project)).toEqual([])
  })

  it('gives new items no pattern that was deleted', () => {
    const pattern = new PatternDefinition(new Group([rectangle(0)]))
    project.library.create(pattern)
    applyPaint(project, 'fillColor', pattern)
    deletePaints(project, [pattern])
    expect(project.currentStyle.fillColor).toBe(null)
  })

  it('leaves the symbols in groups as they are', () => {
    const swatch = create({ color: '#00ff00' })
    const placed = new SymbolDefinition(rectangle(0)).place([0, 0])
    const item = rectangle(20)
    select(new Group([item, placed]))
    applyPaint(project, 'fillColor', swatch)
    expect(item.fillColor!.swatch).toBe(swatch)
    expect(placed.fillColor?.swatch ?? null).toBe(null)
  })

  it('renames swatches', () => {
    const swatch = create({ color: '#ff0000' })
    project.library.rename(swatch.key!, 'Ink')
    project.commit('Rename')
    expect(getPaintName(swatch)).toBe('Ink')
    expect(swatch.color!.toCss(true)).toBe('#ff0000')
    project.undo()
    expect(getPaintName(swatch)).toBe('FF0000')
  })

  it('starts new projects with swatches that nothing uses', () => {
    addDefaultSwatches(project)
    expect(getPaints(project).map(getPaintName)).toEqual([
      'White', 'Black', 'Gray', 'Red', 'Orange', 'Yellow', 'Green', 'Blue'
    ])
    expect(getUnusedPaints(project).length).toBe(8)
  })
})
