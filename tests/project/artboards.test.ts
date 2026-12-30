import { beforeEach, describe, expect, it } from 'vitest'
import { PaperScope, Path } from 'paper/hosted'
import { loadProject, serializeProject } from '../../src/project/file.ts'
import { Project } from '../../src/project/Project.ts'

const bounds = { x: 820, y: 0, width: 595, height: 842 }

describe('Artboards', () => {
  let project: Project

  function createProject() {
    new PaperScope().activate()
    return new Project()
  }

  // Loads the project's file, or the given one, into a new project.
  function reload(bytes = serializeProject(project)) {
    const loaded = createProject()
    loadProject(loaded, bytes)
    return loaded
  }

  function getNames({ sheets } = project) {
    return sheets.list.map(({ name }) => name)
  }

  beforeEach(() => {
    project = createProject()
  })

  it('starts with one, which is active and no step', () => {
    const { sheets } = project
    expect(sheets.list).toEqual([
      {
        id: 1,
        name: 'Artboard 1',
        bounds: { x: 0, y: 0, width: 800, height: 600 }
      }
    ])
    expect(sheets.active).toBe(sheets.list[0])
    expect(project.commit('Nothing')).toBe(false)
  })

  it('undoes and redoes adding, changing and removing', () => {
    const { sheets } = project
    const { id } = sheets.add({ name: 'Poster', bounds })
    expect(project.commit('Add')).toBe(true)
    sheets.set(id, { bounds: { ...bounds, width: 600 } })
    sheets.set(1, { name: 'Card' })
    expect(project.commit('Change')).toBe(true)
    sheets.remove(1)
    expect(project.commit('Remove')).toBe(true)
    expect(getNames()).toEqual(['Poster'])
    project.undo()
    expect(getNames()).toEqual(['Card', 'Poster'])
    project.undo()
    expect(getNames()).toEqual(['Artboard 1', 'Poster'])
    expect(sheets.get(id).bounds).toEqual(bounds)
    project.undo()
    expect(getNames()).toEqual(['Artboard 1'])
    expect(project.undo()).toBe(false)
    project.redo()
    project.redo()
    project.redo()
    expect(getNames()).toEqual(['Poster'])
    expect(sheets.get(id).bounds.width).toBe(600)
  })

  it('makes one step together with items, and none of there and back', () => {
    const { sheets } = project
    const path = Path.line([0, 0], [10, 10])
    sheets.add({ name: '', bounds })
    project.commit('Both')
    project.undo()
    expect(path.isInserted()).toBe(false)
    expect(getNames()).toEqual(['Artboard 1'])
    const before = sheets.get(1).bounds
    sheets.set(1, { bounds })
    sheets.set(1, { bounds: { ...before } })
    expect(project.commit('Back and forth')).toBe(false)
    expect(project.history.canRedo).toBe(true)
  })

  it('names artboards without a name by their position', () => {
    const { sheets } = project
    const { id } = sheets.add({ name: '', bounds })
    expect(getNames()).toEqual(['Artboard 1', 'Artboard 2'])
    sheets.set(id, { name: 'Poster' })
    sheets.set(id, { name: '' })
    expect(sheets.get(id).name).toBe('Artboard 2')
  })

  it('refuses sizes and places that it can not take', () => {
    const { sheets } = project
    for (const change of [
      { width: 0 },
      { height: -10 },
      { width: 16385 },
      { height: NaN },
      { x: Infinity }
    ]) {
      const wrong = { ...bounds, ...change }
      expect(() => sheets.add({ name: '', bounds: wrong })).toThrow('Invalid')
      expect(() => sheets.set(1, { bounds: wrong })).toThrow('Invalid')
    }
    expect(project.commit('Nothing')).toBe(false)
  })

  it('makes the one before active when the active one goes', () => {
    const { sheets } = project
    const second = sheets.add({ name: '', bounds })
    const third = sheets.add({ name: '', bounds })
    project.commit('Add')
    sheets.activate(third.id)
    // That is no step, and undoing one takes both away:
    expect(project.commit('Activate')).toBe(false)
    project.undo()
    expect(sheets.active.id).toBe(1)
    project.redo()
    sheets.activate(third.id)
    sheets.remove(third.id)
    expect(sheets.active.id).toBe(second.id)
    sheets.activate(1)
    sheets.remove(1)
    expect(sheets.active.id).toBe(second.id)
  })

  it('activates the upper one at a point, or keeps the active one', () => {
    const { sheets } = project
    const second = sheets.add({ name: '', bounds: { ...bounds, x: 400 } })
    const third = sheets.add({ name: '', bounds: { ...bounds, x: 600 } })
    // Where all three lie, the active one stays active:
    sheets.activateAt({ x: 700, y: 10 })
    expect(sheets.active.id).toBe(1)
    sheets.activateAt({ x: 900, y: 10 })
    expect(sheets.active.id).toBe(third.id)
    sheets.activateAt({ x: 500, y: 10 })
    expect(sheets.active.id).toBe(second.id)
    sheets.activateAt({ x: -10, y: 10 })
    expect(sheets.active.id).toBe(second.id)
  })

  it('moves artboards in the list, as a step', () => {
    const { sheets } = project
    sheets.add({ name: 'B', bounds })
    const { id } = sheets.add({ name: 'C', bounds })
    project.commit('Add')
    sheets.activate(id)
    sheets.move(id, 0)
    expect(getNames()).toEqual(['C', 'Artboard 1', 'B'])
    sheets.move(id, 2)
    expect(getNames()).toEqual(['Artboard 1', 'C', 'B'])
    sheets.move(id, 3)
    // Back at the end, where it was:
    expect(project.commit('Nothing')).toBe(false)
    sheets.move(1, 2)
    expect(getNames()).toEqual(['B', 'Artboard 1', 'C'])
    expect(sheets.active.id).toBe(id)
    expect(project.commit('Reorder')).toBe(true)
    project.undo()
    expect(getNames()).toEqual(['Artboard 1', 'B', 'C'])
  })

  it('keeps what changed since on undoing a step without artboards', () => {
    const path = Path.line([0, 0], [10, 10])
    project.commit('Draw')
    project.sheets.set(1, { name: 'Card' })
    project.undo()
    expect(path.isInserted()).toBe(false)
    expect(getNames()).toEqual(['Card'])
    expect(project.commit('Rename')).toBe(true)
    project.undo()
    expect(getNames()).toEqual(['Artboard 1'])
  })

  it('replaces what changed since on undoing a step of artboards', () => {
    const { sheets } = project
    sheets.set(1, { name: 'Card' })
    project.commit('Rename')
    sheets.add({ name: 'Poster', bounds })
    project.undo()
    expect(getNames()).toEqual(['Artboard 1'])
    expect(project.commit('Nothing')).toBe(false)
    project.redo()
    expect(getNames()).toEqual(['Card'])
  })

  it('saves the committed ones, and loads them with nothing to undo', () => {
    project.sheets.add({ name: 'Poster', bounds })
    project.commit('Add')
    const { list } = project.sheets
    project.sheets.set(1, { name: 'Card' })
    const loaded = reload()
    expect(loaded.sheets.list).toEqual(list)
    expect(loaded.sheets.active.id).toBe(1)
    expect(loaded.commit('Nothing')).toBe(false)
    expect(loaded.undo()).toBe(false)
    // New ones don't take the ids of those that were loaded:
    expect(loaded.sheets.add({ name: '', bounds }).id).toBe(3)
  })

  it('gives files of before the one they had', () => {
    const file = '{"version":2,"layers":[[["Layer",{}],[]]]}'
    const loaded = reload(new TextEncoder().encode(file))
    expect(loaded.sheets.list).toEqual(project.sheets.list)
    expect(loaded.commit('Nothing')).toBe(false)
  })
})
