import { beforeEach, describe, expect, it } from 'vitest'
import {
  Color,
  Group,
  Path,
  SwatchDefinition,
  SymbolDefinition
} from 'paper/hosted'
import type { SymbolItem } from 'paper/hosted'
import { copyItems, pasteItems } from '../../src/project/clipboard.ts'
import { getSelection } from '../../src/project/edit.ts'
import { Project } from '../../src/project/Project.ts'
import { scope } from '../../src/scope.ts'

describe('clipboard', () => {
  let project: Project

  function createProject() {
    scope.activate()
    return new Project()
  }

  // A group of a symbol and a circle in a swatch, selected, and a second
  // symbol that isn't:
  function draw() {
    const swatch = new SwatchDefinition({ color: '#ff0000', name: 'Ink' })
    const fillColor = { swatch } as unknown as Color
    const inner = new SymbolDefinition(
      Path.circle({ center: [0, 0], radius: 5, fillColor })
    )
    const definition = new SymbolDefinition(
      new Group([inner.place([0, 0])]),
      { name: 'Dot' }
    )
    const other = new SymbolDefinition(Path.circle([0, 0], 20))
    other.place([200, 200])
    const group = new Group([
      definition.place([20, 20]),
      Path.circle({ center: [60, 20], radius: 5, fillColor })
    ])
    project.commit('Draw')
    group.selected = true
    project.commit('Select')
    return { swatch, definition, group }
  }

  beforeEach(() => {
    project = createProject()
  })

  it('pastes items that share their definitions with the copied ones', () => {
    const { definition, swatch, group } = draw()
    const before = project.library.list
    pasteItems(project, copyItems(project))
    expect(project.history.undoLabel).toBe('Paste')
    const [pasted, ...others] = getSelection(project)
    expect(others).toEqual([])
    expect(pasted).not.toBe(group)
    const [symbol, circle] = pasted.children!
    expect((symbol as SymbolItem).definition).toBe(definition)
    expect(circle.fillColor!.swatch).toBe(swatch)
    expect(project.library.list).toBe(before)
    project.undo()
    expect(pasted.isInserted()).toBe(false)
  })

  it('takes only the definitions that are used to another project', () => {
    const { definition, swatch } = draw()
    const copied = copyItems(project)
    const other = createProject()
    pasteItems(other, copied)
    // Also those inside of others:
    expect(other.library.list).toEqual(project.library.getUsed(copied))
    expect(other.library.list.length).toBe(3)
    const [pasted] = getSelection(other)
    const symbol = pasted.firstChild as SymbolItem
    expect(symbol.definition.key).toBe(definition.key)
    expect(symbol.definition).not.toBe(definition)
    expect(symbol.definition.name).toBe('Dot')
    expect(pasted.lastChild!.fillColor!.swatch!.key).toBe(swatch.key)
    // All of it is one step:
    other.undo()
    expect(other.library.list).toEqual([])
    other.redo()
    expect(pasted.isInserted()).toBe(true)
    expect(other.library.list.length).toBe(3)
  })

  it("keeps the project's own version of a definition", () => {
    const { swatch } = draw()
    const copied = copyItems(project)
    swatch.color = '#0000ff' as unknown as Color
    project.commit('Edit')
    pasteItems(project, copied)
    const [pasted] = getSelection(project)
    expect(pasted.lastChild!.fillColor!.toCss(true)).toBe('#0000ff')
  })

  it('selects what it pastes as a whole', () => {
    const path = Path.rectangle([0, 0], [10, 10])
    project.commit('Draw')
    path.segments[0].selected = true
    pasteItems(project, copyItems(project))
    const pasted = project.activeLayer.lastChild as Path
    expect(pasted).not.toBe(path)
    expect(getSelection(project)).toEqual([pasted])
    expect(path.selected).toBe(false)
  })

  it('throws for what is not from a project, and leaves that as it is', () => {
    draw()
    const before = project.exportJson()
    for (const json of ['', '{}', '{"version":3,"layers":[[["Tool"],[]]]}']) {
      expect(() => pasteItems(project, json)).toThrow()
    }
    expect(project.exportJson()).toBe(before)
  })
})
