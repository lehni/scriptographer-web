import { beforeEach, describe, expect, it } from 'vitest'
import {
  Color,
  Group,
  PaperScope,
  Path,
  PatternDefinition,
  SwatchDefinition,
  SymbolDefinition
} from 'paper/hosted'
import type { SymbolItem } from 'paper/hosted'
import { checkFile } from '../../src/project/checkFile.ts'
import { loadProject, serializeProject } from '../../src/project/file.ts'
import { Project } from '../../src/project/Project.ts'

describe('Library', () => {
  let project: Project

  const createCircle = (fillColor: unknown = '#ff0000') =>
    Path.circle({
      center: [0, 0],
      radius: 10,
      fillColor: fillColor as Color,
      strokeColor: null
    })

  const getFill = ({ fillColor }: { fillColor: Color | null }) =>
    fillColor!.toCss(true)

  // Two placed symbols of one definition, as a step:
  function createSymbols(item = createCircle() as Path | Group) {
    const definition = new SymbolDefinition(item, { name: 'Dot' })
    const first = definition.place([20, 20])
    const second = definition.place([60, 20])
    project.commit('Place')
    return { definition, first, second }
  }

  // Two circles in one swatch, as a step:
  function createSwatched() {
    const swatch = new SwatchDefinition({ color: '#ff0000', name: 'Ink' })
    const first = createCircle({ swatch })
    const second = createCircle({ swatch, tint: 0.5 })
    project.commit('Draw')
    return { swatch, first, second }
  }

  function reload(bytes = serializeProject(project)) {
    checkFile(bytes)
    new PaperScope().activate()
    const loaded = new Project()
    loadProject(loaded, bytes)
    return loaded
  }

  beforeEach(() => {
    new PaperScope().activate()
    project = new Project()
    // Symbols lose a null in their content to the style of the symbol item:
    project.currentStyle = { strokeColor: null }
  })

  it('takes the definitions that items use', () => {
    const { definition } = createSymbols()
    const { swatch } = createSwatched()
    const pattern = new PatternDefinition(createCircle(), { size: [30, 30] })
    createCircle({ pattern })
    project.commit('Draw')
    expect(project.library.list.map(({ key }) => key)).toEqual([
      definition.key,
      swatch.key,
      pattern.key
    ])
    expect(definition.key).toMatch(/^symbol\//)
    expect(swatch.key).toMatch(/^swatch\//)
    expect(pattern.key).toMatch(/^pattern\//)
  })

  it('takes inner definitions first', () => {
    const inner = new SymbolDefinition(createCircle())
    const { definition } = createSymbols(new Group([inner.place([5, 5])]))
    const [first, second] = project.library.list
    expect(first.key).toBe(inner.key)
    expect(second.key).toBe(definition.key)
    expect(second.content).toContain(`["@${inner.key}"]`)
  })

  it('keeps symbols together through undo and redo', () => {
    const { definition, first, second } = createSymbols()
    first.position.x += 10
    project.commit('Move')
    project.undo()
    expect(first.definition).toBe(definition)
    expect(second.definition).toBe(definition)
    project.undo()
    expect(project.library.list).toEqual([])
    project.redo()
    expect(project.library.list.length).toBe(1)
    expect(first.definition).toBe(definition)
    expect(getFill(definition.item)).toBe('#ff0000')
  })

  it('undoes and redoes a change of a definition', () => {
    const { definition, second } = createSymbols()
    definition.item.fillColor = '#0000ff' as unknown as Color
    definition.item.scale(2)
    expect(project.commit('Edit')).toBe(true)
    expect(second.bounds.width).toBe(40)
    project.undo()
    expect(second.bounds.width).toBe(20)
    expect(getFill(definition.item)).toBe('#ff0000')
    project.redo()
    expect(second.bounds.width).toBe(40)
    expect(getFill(definition.item)).toBe('#0000ff')
    expect(project.commit('Nothing')).toBe(false)
  })

  it('undoes and redoes a change of a swatch, with its tints', () => {
    const { swatch, first, second } = createSwatched()
    const tinted = getFill(second)
    swatch.color = '#0000ff' as unknown as Color
    expect(project.commit('Edit')).toBe(true)
    expect(getFill(first)).toBe('#0000ff')
    project.undo()
    expect(getFill(first)).toBe('#ff0000')
    expect(getFill(second)).toBe(tinted)
    expect(second.fillColor!.swatch).toBe(swatch)
    project.redo()
    expect(getFill(first)).toBe('#0000ff')
  })

  it('leaves what changed since to the next step', () => {
    const { definition, first } = createSymbols()
    first.position.x += 10
    project.commit('Move')
    definition.item.scale(2)
    project.undo()
    expect(first.bounds.width).toBe(40)
    expect(project.commit('Edit')).toBe(true)
    project.undo()
    expect(first.bounds.width).toBe(20)
  })

  it('brings back what a script goes on with after an undo', () => {
    const inner = new SymbolDefinition(createCircle())
    const { definition } = createSymbols(new Group([inner.place([5, 5])]))
    project.undo()
    expect(project.library.list).toEqual([])
    definition.place([100, 100])
    project.commit('Place')
    expect(project.library.list.map(({ key }) => key)).toEqual([
      inner.key,
      definition.key
    ])
    checkFile(serializeProject(project))
  })

  it('leaves the list as it is when art that was a symbol changes', () => {
    const item = createCircle()
    project.commit('Draw')
    createSymbols(item)
    project.undo()
    expect(project.activeLayer.children).toEqual([item])
    item.scale(2)
    project.commit('Scale')
    expect(project.library.list).toEqual([])
  })

  it('undoes the making of a symbol that changed since', () => {
    const { definition } = createSymbols()
    definition.item.scale(2)
    project.undo()
    Path.line([0, 0], [10, 0])
    project.commit('Line')
    expect(project.library.list).toEqual([])
  })

  it('redoes the making of a symbol as it was', () => {
    const { definition } = createSymbols()
    const { width } = definition.item.bounds
    definition.item.scale(2)
    project.undo()
    project.redo()
    expect(definition.item.bounds.width).toBe(width)
  })

  it('saves definitions once, and those that nothing uses', () => {
    const { first, second } = createSymbols()
    createSwatched()
    first.remove()
    second.remove()
    project.commit('Remove')
    const loaded = reload()
    expect(loaded.library.list).toEqual(project.library.list)
    expect(loaded.definitions.symbols.map(({ name }) => name)).toEqual(['Dot'])
    const [a, b] = loaded.layers[0].children!
    expect(a.fillColor!.swatch).toBe(b.fillColor!.swatch)
    expect(b.fillColor!.tint).toBe(0.5)
    expect(loaded.commit('Nothing')).toBe(false)
  })

  it('saves definitions with gradients', () => {
    const swatch = new SwatchDefinition({
      gradient: { stops: ['yellow', 'red'] },
      name: 'Sun'
    })
    createSymbols(
      createCircle({
        gradient: { stops: ['yellow', 'red'] },
        origin: [-10, 0],
        destination: [10, 0]
      })
    )
    createCircle({ swatch })
    project.commit('Draw')
    const loaded = reload()
    const [symbol] = loaded.definitions.symbols
    expect(symbol.item.fillColor!.gradient!.stops.length).toBe(2)
    expect(loaded.definitions.swatches[0].gradient!.stops.length).toBe(2)
    expect(loaded.layers[0].lastChild!.fillColor!.swatch!.name).toBe('Sun')
  })

  // As the app saved them before it kept definitions: whole with each item.
  function createOldFile() {
    const circle = [
      'Path',
      {
        applyMatrix: true,
        segments: [[0, 0], [10, 0], [10, 10]],
        closed: true,
        fillColor: [1, 0, 0]
      }
    ]
    const symbol = (id: string, x: number, name: string) => [
      [
        ['dictionary', { [id]: ['SymbolDefinition', circle, { name }] }],
        ['SymbolItem', { matrix: [1, 0, 0, 1, x, 0], definition: [id] }]
      ],
      []
    ]
    return new TextEncoder().encode(
      JSON.stringify({
        version: 2,
        layers: [
          [
            ['Layer', {}],
            [
              symbol('#1', 0, 'Dot'),
              symbol('#2', 50, 'Dot'),
              symbol('#3', 100, 'Other')
            ]
          ]
        ]
      })
    )
  }

  it('unites equal definitions of files of before', () => {
    const loaded = reload(createOldFile())
    const items = loaded.layers[0].children as SymbolItem[]
    const [a, b, c] = items.map(({ definition }) => definition)
    expect(a).toBe(b)
    expect(c).not.toBe(a)
    expect(loaded.library.list.length).toBe(2)
    expect(items.map(({ bounds }) => bounds.x)).toEqual([0, 50, 100])
    expect(loaded.commit('Nothing')).toBe(false)
    expect(loaded.history.canUndo).toBe(false)
    a.item.scale(2)
    loaded.commit('Edit')
    expect(items.map(({ bounds }) => bounds.width)).toEqual([20, 20, 10])
  })

  it('unites equal definitions also within others', () => {
    // In an item, and in a symbol that is placed next to it:
    const fillColor = {
      swatch: new SwatchDefinition({ color: '#ff0000', name: 'Ink' })
    }
    const symbol = new SymbolDefinition(createCircle(fillColor))
    const items = [symbol.place([50, 50]), createCircle(fillColor)]
    const file = {
      version: 2,
      layers: [
        [
          ['Layer', {}],
          items.map(item => [item.exportJson({ asString: false }), []])
        ]
      ]
    }
    const loaded = reload(new TextEncoder().encode(JSON.stringify(file)))
    const [placed, circle] = loaded.layers[0].children as [SymbolItem, Path]
    const [swatch, ...others] = loaded.definitions.swatches
    expect(others).toEqual([])
    swatch.color = '#0000ff' as unknown as Color
    expect(getFill(circle)).toBe('#0000ff')
    expect(getFill(placed.definition.item)).toBe('#0000ff')
  })

  it('keeps no copies of a symbol that changes', () => {
    const inner = new SymbolDefinition(createCircle())
    const { definition } = createSymbols(new Group([inner.place([5, 5])]))
    for (let i = 0; i < 3; i++) {
      definition.item.scale(2)
      project.commit('Edit')
    }
    // Only Paper.js knows, and would hold them forever:
    const { _placements } = inner as unknown as { _placements: Set<unknown> }
    expect(_placements.size).toBe(1)
  })

  it('tells damaged definitions of files', () => {
    createSymbols()
    const file = JSON.parse(new TextDecoder().decode(serializeProject(project)))
    const [[key, content]] = file.definitions
    const [type, item] = content
    const place = (key: string) => ['SymbolItem', { definition: [`@${key}`] }]
    const swatch = ['SwatchDefinition', { color: [1, 0, 0] }]
    for (const definitions of [
      null,
      {},
      [],
      [null],
      [[key, null]],
      [[1, content]],
      [[key, content], [key, content]],
      [[key, swatch]],
      [[key, content], ['other/1', swatch]],
      [[key, content], ['swatch/a"b', swatch]],
      [[key, content], ['swatch/1', content]],
      [[key, [type, ['Layer', {}]]]],
      [[key, [type, ['Group', { children: [['Color', 1, 0, 0]] }]]]],
      [[key, [type, place(key)]]],
      [[key, [type, place('symbol/a')]], ['symbol/a', [type, place(key)]]],
      [[key, [type, place('symbol/unknown')]]]
    ]) {
      expect(
        () =>
          checkFile(
            new TextEncoder().encode(JSON.stringify({ ...file, definitions }))
          ),
        JSON.stringify(definitions)
      ).toThrow('It is damaged.')
    }
    expect(item[0]).toBe('Path')
  })
})
