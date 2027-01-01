import { beforeEach, describe, expect, it } from 'vitest'
import { Color, Group, Layer, Path } from 'paper/hosted'
import type { Item } from 'paper/hosted'
import {
  canEnter,
  checkFocus,
  enter,
  getFocusedPath,
  leave
} from '../../src/project/focus.ts'
import { copyItems, pasteItems } from '../../src/project/clipboard.ts'
import {
  deleteSelection,
  getSelection,
  hasLocked,
  selectAll,
  selectAt,
  unlockAll
} from '../../src/project/edit.ts'
import { serializeProject } from '../../src/project/file.ts'
import { Project } from '../../src/project/Project.ts'
import { createSymbol, placeSymbol } from '../../src/project/symbols.ts'
import { scope } from '../../src/scope.ts'

describe('the focused group', () => {
  let project: Project
  let outside: Path, a: Path, b: Path, inner: Group, outer: Group

  const rectangle = (x: number) => {
    const path = Path.rectangle([x, 0], [10, 10])
    path.fillColor = new Color('red')
    return path
  }

  // A path, next to a group of a path and of a group of another one:
  beforeEach(() => {
    scope.activate()
    project = new Project()
    // As the view does:
    project.on('commit', () => checkFocus(project))
    outside = rectangle(0)
    a = rectangle(20)
    b = rectangle(40)
    inner = new Group([b])
    outer = new Group([a, inner])
    project.commit('Draw')
  })

  it('goes in, and out to what it came from', () => {
    outer.selected = true
    enter(project, outer)
    expect(project.focusedGroup).toBe(outer)
    expect(getSelection(project)).toEqual([])
    enter(project, inner)
    expect(getFocusedPath(project)).toEqual([outer, inner])
    leave(project)
    expect(project.focusedGroup).toBe(outer)
    expect(getSelection(project)).toEqual([inner])
    enter(project, inner)
    enter(project, null)
    expect(project.focusedGroup).toBe(null)
    expect(getSelection(project)).toEqual([outer])
  })

  it('makes no step, and saves nothing of it', () => {
    const bytes = serializeProject(project)
    outer.selected = true
    project.commit('Select')
    enter(project, outer)
    expect(project.history.undoLabel).toBe('Draw')
    expect(serializeProject(project)).toEqual(bytes)
  })

  it('tells what can be entered', () => {
    expect([outside, outer, inner].map(canEnter)).toEqual([false, true, true])
    expect(canEnter(project.activeLayer)).toBe(false)
    // Groups apply their matrix to what they hold:
    outer.scale(2)
    expect(canEnter(inner)).toBe(true)
    outer.applyMatrix = false
    outer.rotate(30)
    expect([outer, inner].map(canEnter)).toEqual([false, false])
    outer.applyMatrix = true
    outer.locked = true
    expect(canEnter(inner)).toBe(false)
  })

  it('keeps commands inside', () => {
    outside.locked = true
    enter(project, outer)
    expect(hasLocked(project)).toBe(false)
    a.locked = true
    unlockAll(project)
    expect([outside.locked, a.locked]).toEqual([true, false])
    outside.locked = false
    selectAll(project)
    expect(getSelection(project)).toEqual([a, inner])
    deleteSelection(project)
    expect(project.activeLayer.children).toEqual([outside, outer])
    expect(project.focusedGroup).toBe(outer)
    project.undo()
    expect(outer.children).toEqual([a, inner])
    expect(project.focusedGroup).toBe(outer)
  })

  it('keeps clicks inside', () => {
    enter(project, outer)
    selectAt(project, b.position)
    expect(getSelection(project)).toEqual([inner])
    selectAt(project, outside.position)
    expect(getSelection(project)).toEqual([inner])
  })

  it('takes what is pasted and placed', () => {
    outside.selected = true
    createSymbol(project)
    const copied = copyItems(project)
    enter(project, outer)
    pasteItems(project, copied)
    placeSymbol(project, project.definitions.symbols[0], a.position)
    expect(outer.children!.length).toBe(4)
    expect(project.focusedGroup).toBe(outer)
  })

  it('is left when it is locked, goes, or something outside is selected', () => {
    const isLeftAfter = (change: () => void) => {
      enter(project, outer)
      expect(project.focusedGroup).toBe(outer)
      change()
      project.commit('Change')
      return project.focusedGroup === null
    }
    expect(isLeftAfter(() => (outside.selected = true))).toBe(true)
    expect(isLeftAfter(() => (project.activeLayer.locked = true))).toBe(true)
    project.activeLayer.locked = false
    expect(isLeftAfter(() => outer.remove())).toBe(true)
  })

  it('is left when an undo takes it away', () => {
    const group = new Group([rectangle(60)])
    project.commit('Group')
    enter(project, group)
    project.undo()
    expect(project.focusedGroup).toBe(null)
  })

  it('stays when it moves to another layer', () => {
    const layer = new Layer()
    project.commit('New Layer')
    enter(project, outer)
    layer.addChild(outer as Item)
    project.commit('Arrange')
    expect(project.focusedGroup).toBe(outer)
  })
})
