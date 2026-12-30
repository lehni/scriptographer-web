import { beforeEach, describe, expect, it } from 'vitest'
import { Color, Group, Layer, Path } from 'paper/hosted'
import type { Item } from 'paper/hosted'
import {
  arrange,
  copy,
  deleteSelection,
  duplicate,
  getBox,
  getSelectionIn,
  group,
  hasHidden,
  hasLocked,
  hide,
  lock,
  moveItems,
  nudge,
  paste,
  resetBox,
  selectAll,
  showAll,
  turnBox,
  toggleLock,
  ungroup,
  unlockAll
} from '../../src/project/edit.ts'
import { Project } from '../../src/project/Project.ts'
import { scope } from '../../src/scope.ts'

describe('edit', () => {
  let project: Project
  let a: Path, b: Path, c: Path

  beforeEach(() => {
    scope.activate()
    project = new Project(document.createElement('canvas'))
    a = Path.rectangle([0, 0], [10, 10])
    b = Path.rectangle([20, 0], [10, 10])
    c = Path.rectangle([40, 0], [10, 10])
    project.commit('Draw')
  })

  const names = (items: Item[]) =>
    items.map(item => [a, b, c].indexOf(item as Path))

  it('selects all, and deletes the selection as one step', () => {
    selectAll(project)
    expect(project.selectedItems.length).toBe(3)
    deleteSelection(project)
    expect(project.activeLayer.children).toEqual([])
    expect(project.history.undoLabel).toBe('Delete')
    project.undo()
    expect(project.activeLayer.children!.length).toBe(3)
  })

  it('leaves a group on its own as it is', () => {
    b.selected = c.selected = true
    group(project)
    group(project)
    const [, grouped] = project.activeLayer.children!
    expect(names(grouped.children!)).toEqual([1, 2])
    expect(project.history.undoLabel).toBe('Group')
    project.undo()
    expect(project.activeLayer.children!.length).toBe(3)
  })

  it('locks and unlocks an item, which leaves the selection', () => {
    a.selected = b.selected = true
    toggleLock(project, a)
    expect(a.locked).toBe(true)
    expect(names(project.selectedItems)).toEqual([1])
    expect(project.history.undoLabel).toBe('Lock')
    toggleLock(project, a)
    expect(a.locked).toBe(false)
    expect(project.history.undoLabel).toBe('Unlock')
  })

  it('leaves hidden and locked items out of select all', () => {
    b.visible = false
    c.locked = true
    selectAll(project)
    expect(names(project.selectedItems)).toEqual([0])
  })

  it('selects all points, also in groups, which stay whole', () => {
    b.selected = c.selected = true
    group(project)
    c.locked = true
    selectAll(project)
    expect(a.segments.some(({ point }) => point.selected)).toBe(false)
    selectAll(project, { points: true })
    expect([a, b, c].map(path => path.fullySelected)).toEqual([
      true,
      true,
      false
    ])
    // The originals leave the selection with all their points:
    duplicate(project)
    expect([a, b].some(path => path.selected)).toBe(false)
    deleteSelection(project)
    expect(names(project.activeLayer.children!)).toEqual([0, -1])
  })

  it('duplicates the selection, offset and selected', () => {
    a.selected = true
    duplicate(project)
    const [, copied] = project.activeLayer.children!
    expect(copied.selected).toBe(true)
    expect(a.selected).toBe(false)
    expect(copied.bounds.topLeft.equals([10, 10])).toBe(true)
    expect(project.history.undoLabel).toBe('Duplicate')
  })

  it('groups and ungroups the selection in place', () => {
    b.selected = c.selected = true
    group(project)
    const [first, grouped] = project.activeLayer.children!
    expect(first).toBe(a)
    expect(grouped).toBeInstanceOf(Group)
    expect(grouped.children).toEqual([b, c])
    expect(grouped.selected).toBe(true)
    ungroup(project)
    expect(project.activeLayer.children).toEqual([a, b, c])
    expect(b.selected && c.selected).toBe(true)
  })

  it('releases the mask of a clip group it ungroups', () => {
    b.selected = c.selected = true
    group(project)
    b.clipMask = true
    ungroup(project)
    expect(project.activeLayer.children).toEqual([a, b, c])
    expect(b.clipMask).toBe(false)
  })

  it('arranges the selection among its siblings', () => {
    a.selected = true
    arrange(project, 'forward')
    expect(names(project.activeLayer.children!)).toEqual([1, 0, 2])
    arrange(project, 'front')
    expect(names(project.activeLayer.children!)).toEqual([1, 2, 0])
    arrange(project, 'back')
    expect(names(project.activeLayer.children!)).toEqual([0, 1, 2])
    expect(project.history.undoLabel).toBe('Arrange')
  })

  it('sends items to the back of each of their layers', () => {
    const layer = new Layer()
    const d = Path.rectangle([0, 0], [5, 5])
    const e = Path.rectangle([0, 0], [5, 5])
    c.selected = e.selected = true
    arrange(project, 'back')
    expect(names(project.layers[0].children!)).toEqual([2, 0, 1])
    expect(layer.children).toEqual([e, d])
  })

  it('locks the selection, which deselects it', () => {
    a.selected = true
    lock(project)
    expect(a.locked).toBe(true)
    expect(project.selectedItems).toEqual([])
    expect(project.history.undoLabel).toBe('Lock')
    project.undo()
    expect(project.activeLayer.children![0].locked).toBe(false)
  })

  it('deselects what is in a group that it locks', () => {
    const child = Path.circle([10, 10], 5)
    const group = new Group([child])
    child.selected = true
    toggleLock(project, group)
    expect(project.selectedItems).toEqual([])

    toggleLock(project, group)
    group.selected = child.selected = true
    lock(project)
    expect(group.locked).toBe(true)
    expect(project.selectedItems).toEqual([])
  })

  it('hides the selection and shows all hidden items, selecting them', () => {
    expect(hasHidden(project)).toBe(false)
    a.selected = b.selected = true
    hide(project)
    expect([a.visible, b.visible, c.visible]).toEqual([false, false, true])
    expect(project.selectedItems).toEqual([])
    expect(hasHidden(project)).toBe(true)
    expect(project.history.undoLabel).toBe('Hide')
    c.selected = true
    showAll(project)
    expect([a.visible, b.visible, c.visible]).toEqual([true, true, true])
    expect(names(project.selectedItems)).toEqual([0, 1])
    expect(hasHidden(project)).toBe(false)
    expect(project.history.undoLabel).toBe('Show All')
    project.undo()
    expect([a.visible, b.visible]).toEqual([false, false])
  })

  it('unlocks all locked items and selects them, without unlocking layers', () => {
    const layer = new Layer({ locked: true })
    a.selected = true
    lock(project)
    expect(hasLocked(project)).toBe(true)
    c.selected = true
    unlockAll(project)
    expect(a.locked).toBe(false)
    expect(layer.locked).toBe(true)
    expect(names(project.selectedItems)).toEqual([0])
    expect(hasLocked(project)).toBe(false)
    expect(project.history.undoLabel).toBe('Unlock All')
  })

  it('keeps the box of items along the axes that they were rotated to', () => {
    expect(getBox([])).toBe(null)
    expect(getBox([a, b])!.bounds.toString()).toBe(
      '{ x: 0, y: 0, width: 30, height: 10 }'
    )
    a.rotate(30)
    turnBox([a], 30)
    const { bounds, angle } = getBox([a])!
    expect(angle).toBe(30)
    expect(bounds.width).toBeCloseTo(10, 9)
    expect(bounds.height).toBeCloseTo(10, 9)
    // Of items that were rotated differently, the box is upright:
    expect(getBox([a, b])!.angle).toBe(0)
    b.rotate(30)
    turnBox([b], 30)
    expect(getBox([a, b])!.angle).toBe(30)
    // A full turn leaves no angle:
    turnBox([a], 330)
    expect(a.data).toEqual({})
  })

  it('resets the box of the selection, as a step', () => {
    a.rotate(30)
    turnBox([a], 30)
    a.selected = true
    project.commit('Rotate')
    resetBox(project)
    expect(getBox([a])!.angle).toBe(0)
    expect(project.history.undoLabel).toBe('Reset Bounding Box')
    project.undo()
    expect(getBox([a])!.angle).toBe(30)
  })

  it('nudges the selection', () => {
    a.selected = true
    nudge(project, [10, 0])
    expect(a.bounds.x).toBe(10)
    expect(project.history.undoLabel).toBe('Move')
  })

  it('nudges the selected points of a path alone', () => {
    const [first, second] = a.segments
    const from = first.point.clone()
    const other = second.point.clone()
    first.selected = true
    project.commit('Select')
    nudge(project, [10, 5])
    expect(first.point.equals(from.add([10, 5]))).toBe(true)
    expect(second.point.equals(other)).toBe(true)
    project.undo()
    expect(a.firstSegment!.point.equals(from)).toBe(true)
    expect(a.firstSegment!.selected).toBe(true)
  })

  it('nudges a selected curve alone, with both its points', () => {
    const [curve] = a.curves
    const [first, second, third] = a.segments
    const from = third.point.clone()
    // As the white arrow selects a curve: by its handles.
    curve.handle1.selected = curve.handle2.selected = true
    project.commit('Select')
    nudge(project, [0, -5])
    expect(first.point.y).toBe(curve.point1.y)
    expect(first.point.y).toBe(second.point.y)
    expect(third.point.equals(from)).toBe(true)
    expect(a.bounds.height).toBe(15)
  })

  it('nudges the selected points of a path inside a group', () => {
    const grouped = new Group([a, b])
    const [first, second] = a.segments
    const from = first.point.clone()
    first.selected = true
    project.commit('Select')
    nudge(project, [10, 5])
    expect(first.point.equals(from.add([10, 5]))).toBe(true)
    expect(second.point.x).toBe(10)
    expect(b.bounds.x).toBe(20)
    // The group as a whole still moves once, with all that it holds:
    project.deselectAll()
    grouped.selected = true
    nudge(project, [10, 0])
    expect(b.bounds.x).toBe(30)
  })

  it('deletes the selected points of a path, and the path with all', () => {
    const count = a.segments.length
    a.firstSegment!.selected = true
    deleteSelection(project)
    expect(a.segments.length).toBe(count - 1)
    expect(a.isInserted()).toBe(true)
    a.fullySelected = true
    deleteSelection(project)
    expect(a.isInserted()).toBe(false)
  })

  it('deletes a selected curve alone, which opens its path', () => {
    const [curve] = a.curves
    const { point1, point2 } = curve
    curve.handle1.selected = curve.handle2.selected = true
    project.commit('Select')
    deleteSelection(project)
    expect(a.closed).toBe(false)
    expect(a.segments.length).toBe(4)
    expect(a.firstSegment!.point.equals(point2)).toBe(true)
    expect(a.lastSegment!.point.equals(point1)).toBe(true)
    expect(project.history.undoLabel).toBe('Delete')
    project.undo()
    expect(a.closed).toBe(true)
  })

  it('splits an open path at a selected curve that it deletes', () => {
    const line = new Path([[0, 50], [10, 50], [20, 50], [30, 50]])
    const select = (path: Path, index: number) => {
      project.deselectAll()
      const curve = path.curves[index]
      curve.handle1.selected = curve.handle2.selected = true
    }
    const getX = (path: Path) => path.segments.map(({ point }) => point.x)
    select(line, 1)
    deleteSelection(project)
    const other = project.activeLayer.lastChild as Path
    expect(getX(line)).toEqual([0, 10])
    expect(other).not.toBe(line)
    expect(getX(other)).toEqual([20, 30])
    // At an end, the path gets shorter, and a single curve goes with its path:
    const short = new Path([[0, 60], [10, 60], [20, 60]])
    select(short, 0)
    deleteSelection(project)
    expect(getX(short)).toEqual([10, 20])
    select(short, 0)
    deleteSelection(project)
    expect(short.parent).toBe(null)
  })

  it('pastes what it copied as SVG, selected', () => {
    b.selected = true
    const svg = copy(project)!
    expect(svg).toMatch(/^<svg/)
    project.deselectAll()
    paste(project, svg)
    const pasted = project.activeLayer.lastChild!
    expect(pasted.selected).toBe(true)
    expect(pasted.bounds.equals(b.bounds)).toBe(true)
    expect(project.history.undoLabel).toBe('Paste')
  })

  it('pastes several items with their own gradients', () => {
    a.fillColor = new Color({
      gradient: { stops: ['red', 'blue'] },
      origin: [0, 0],
      destination: [10, 0]
    })
    b.fillColor = new Color({
      gradient: { stops: ['lime', 'yellow'] },
      origin: [20, 0],
      destination: [30, 0]
    })
    a.selected = b.selected = true
    paste(project, copy(project)!)
    const colors = project.selectedItems.map(
      item => item.fillColor!.gradient!.stops[0].color.toCss(true)
    )
    expect(colors).toEqual(['#ff0000', '#00ff00'])
  })

  it('copies nothing without a selection', () => {
    expect(copy(project)).toBeNull()
  })

  it('moves the selected items of a layer to another, in their order', () => {
    const from = project.activeLayer
    const to = new Layer()
    from.activate()
    a.selected = c.selected = true
    expect(getSelectionIn(project, from)).toEqual([a, c])
    expect(getSelectionIn(project, to)).toEqual([])
    moveItems(project, getSelectionIn(project, from), to, 'into')
    expect(to.children).toEqual([a, c])
    expect(from.children).toEqual([b])
    expect(getSelectionIn(project, to)).toEqual([a, c])
    moveItems(project, [a, c], b, 'above')
    expect(from.children).toEqual([b, a, c])
    moveItems(project, [a, c], b, 'below')
    expect(from.children).toEqual([a, c, b])
    project.undo()
    expect(from.children!.map(item => item.id)).toEqual([b.id, a.id, c.id])
  })
})
