import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { Group, Layer, Path, Point } from 'paper/hosted'
import { Project } from '../../src/project/Project.ts'
import { scope } from '../../src/scope.ts'
import { loadCore } from '../../src/scripts/core.ts'
import type { Core } from '../../src/scripts/core.ts'
import { createNatives } from '../../src/scripts/natives.ts'
import { ScriptRunner } from '../../src/scripts/ScriptRunner.ts'
import directSelect from '../../src/scripts/tools/Direct Select.js?raw'
import ellipse from '../../src/scripts/tools/Ellipse.js?raw'
import line from '../../src/scripts/tools/Line.js?raw'
import pen from '../../src/scripts/tools/Pen.js?raw'
import rectangle from '../../src/scripts/tools/Rectangle.js?raw'
import select from '../../src/scripts/tools/Select.js?raw'
import text from '../../src/scripts/tools/Text.js?raw'
import { BrowserStorage } from '../../src/storage/BrowserStorage.ts'

type Modifiers = { shift?: boolean; alt?: boolean }

let core: Core
let project: Project
let runner: ScriptRunner

type PointLike = Point | [number, number]

beforeAll(async () => {
  core = await loadCore(
    createNatives({
      print: () => {},
      readModule: () => '',
      // These scripts don't prompt:
      prompt: async () => null
    })
  )
})

beforeEach(() => {
  scope.activate()
  project = new Project(document.createElement('canvas'))
})

function run(name: string, source: string) {
  runner = new ScriptRunner({
    core,
    project,
    storage: new BrowserStorage(`test-${Math.random()}`),
    onError: error => {
      throw error
    }
  })
  return runner.run(`scriptographer://local/scripts/tools/${name}`, source)
}

// The modifiers stay as the last event had them, so each event says all:
const getOptions = (modifiers?: Modifiers) => ({
  modifiers: { shift: false, alt: false, ...modifiers }
})

function move(point: PointLike, modifiers?: Modifiers) {
  project.view!.dispatchMouseEvent('mousemove', point, getOptions(modifiers))
}

function click(point: PointLike, modifiers?: Modifiers) {
  drag(point, point, modifiers)
}

function drag(from: PointLike, to: PointLike, modifiers?: Modifiers) {
  const view = project.view!
  const options = getOptions(modifiers)
  // As the shell tells the runner of the press, before and after the tool:
  runner.beginWork(true)
  view.dispatchMouseEvent('mousedown', from, options)
  view.dispatchMouseEvent('mousemove', to, options)
  view.dispatchMouseEvent('mouseup', to, options)
  runner.endWork()
}

function press(key: string, modifiers?: Modifiers) {
  const options = getOptions(modifiers)
  // Returns whether the tool claimed the key, which is then not the app's:
  runner.beginWork()
  const isClaimed = project.view!.dispatchKeyEvent('keydown', key, options)
  runner.endWork()
  project.view!.dispatchKeyEvent('keyup', key, options)
  return isClaimed
}

// The points of a path, with the handles that they have:
const describePath = (path: Path) =>
  path.segments
    .map(({ point, handleIn, handleOut }) =>
      [point, handleIn, handleOut]
        .filter((value, index) => !index || !value.isZero())
        .map(({ x, y }) => `${Math.round(x)},${Math.round(y)}`)
        .join(' ')
    )
    .join(' | ')

// The points that are selected, which those of a selected curve aren't:
const getSelected = (path: Path) =>
  path.segments.flatMap(({ point }, index) => (point.selected ? [index] : []))

const getPath = () => project.activeLayer.lastChild as Path

describe('Select.js', () => {
  let a: Path, b: Path

  beforeEach(async () => {
    a = Path.rectangle([0, 0], [20, 20])
    b = Path.rectangle([40, 0], [20, 20])
    await run('Select.js', select)
  })

  it('collapses a multi-selection when clicking one of its items', () => {
    a.selected = b.selected = true
    click([10, 10])
    expect(project.selectedItems).toEqual([a])
  })

  it('moves the selection in line with Shift', () => {
    drag([10, 10], [60, 15], { shift: true })
    expect(a.selected).toBe(true)
    expect(a.position.toString()).toBe('{ x: 60, y: 10 }')
    expect(project.history.undoLabel).toBe('Select')
  })

  it('moves a copy with Alt, which is then the selection', () => {
    drag([10, 10], [10, 60], { alt: true })
    const [copy] = project.selectedItems
    expect(project.activeLayer.children!.length).toBe(3)
    expect([a, b]).not.toContain(copy)
    expect(copy.position.toString()).toBe('{ x: 10, y: 60 }')
    expect(a.position.toString()).toBe('{ x: 10, y: 10 }')
    expect(project.selectedItems).toEqual([copy])
  })

  it('toggles Alt copy mid-drag in either direction', () => {
    const view = project.view!
    // Press Alt after the drag has begun (via keydown, then keyup):
    runner.beginWork(true)
    view.dispatchMouseEvent('mousedown', [10, 10], getOptions())
    view.dispatchMouseEvent('mousemove', [10, 40], getOptions())
    view.dispatchKeyEvent('keydown', 'alt', getOptions({ alt: true }))
    expect(project.activeLayer.children!.length).toBe(3)
    view.dispatchKeyEvent('keyup', 'alt', getOptions())
    expect(project.activeLayer.children!.length).toBe(2)
    view.dispatchMouseEvent('mousemove', [10, 60], getOptions({ alt: true }))
    view.dispatchMouseEvent('mouseup', [10, 60], getOptions({ alt: true }))
    runner.endWork()
    const [copy] = project.selectedItems
    expect(project.activeLayer.children!.length).toBe(3)
    expect(a.position.toString()).toBe('{ x: 10, y: 10 }')
    expect(copy.position.toString()).toBe('{ x: 10, y: 60 }')
    // Start with Alt, then release it before mouseup:
    runner.beginWork(true)
    view.dispatchMouseEvent('mousedown', [50, 10], getOptions({ alt: true }))
    view.dispatchMouseEvent('mousemove', [50, 40], getOptions({ alt: true }))
    view.dispatchMouseEvent('mousemove', [50, 60], getOptions())
    view.dispatchMouseEvent('mouseup', [50, 60], getOptions())
    runner.endWork()
    expect(project.activeLayer.children!.length).toBe(3)
    expect(b.position.toString()).toBe('{ x: 50, y: 60 }')
    expect(project.selectedItems).toEqual([b])
  })

  it('selects with a rectangle, in every layer that is not locked', () => {
    const first = project.activeLayer
    const second = new Layer()
    const c = Path.rectangle([0, 40], [20, 20])
    new Layer({ locked: true })
    const d = Path.rectangle([0, 80], [20, 20])
    first.activate()
    project.commit('Draw')
    drag([-5, -5], [30, 110])
    expect([a, b, c, d].map(item => item.selected)).toEqual([
      true,
      false,
      true,
      false
    ])
    // The rectangle itself is gone:
    expect(first.children!.length + second.children!.length).toBe(3)
  })

  it('picks, moves and frames only what is in the focused group', () => {
    const inner = new Group([b])
    const group = new Group([a, inner])
    const outside = Path.rectangle([80, 0], [20, 20])
    project.focusedGroup = group
    click([50, 10])
    expect(project.selectedItems).toEqual([inner])
    click([90, 10])
    expect(project.selectedItems).toEqual([])
    drag([10, 10], [10, 60])
    expect([a, inner, outside].map(({ position }) => position.y)).toEqual([
      60, 10, 10
    ])
    drag([-5, -5], [120, 90])
    expect(project.selectedItems).toEqual([a, inner])
    expect(group.children).toEqual([a, inner])
  })

  it('marquee checks actual item geometry rather than bounding boxes', () => {
    const diagonal = Path.line([0, 100], [100, 200])
    const grouped = new Group([
      Path.circle([0, 250], 5),
      Path.circle([100, 350], 5)
    ])
    // Corner of diagonal's bounding box, nowhere near the line:
    drag([0, 180], [20, 200])
    expect(diagonal.selected).toBe(false)
    // Middle of the group's bounding box, nowhere near either circle:
    drag([40, 290], [60, 310])
    expect(grouped.selected).toBe(false)
    // Crossing the diagonal selects it:
    drag([40, 140], [60, 160])
    expect(diagonal.selected).toBe(true)
    // Touching one child of the group selects the group:
    drag([95, 345], [105, 355])
    expect(grouped.selected).toBe(true)
    // A marquee wholly inside an unfilled frame does not select it:
    const frame = Path.rectangle({
      point: [200, 0],
      size: [100, 100],
      fillColor: null,
      strokeColor: 'black'
    })
    drag([220, 20], [280, 80])
    expect(frame.selected).toBe(false)
    // Crossing its outline or enclosing it selects it:
    drag([280, 20], [320, 80])
    expect(frame.selected).toBe(true)
    drag([190, -10], [310, 110])
    expect(frame.selected).toBe(true)
    // A marquee wholly inside a filled item selects it:
    const filled = Path.rectangle({
      point: [400, 0],
      size: [100, 100],
      fillColor: 'red',
      strokeColor: null
    })
    drag([420, 20], [480, 80])
    expect(filled.selected).toBe(true)
  })

  it('toggles selection when dragging a marquee with Shift', () => {
    a.selected = true
    drag([-5, -5], [65, 25], { shift: true })
    expect(a.selected).toBe(false)
    expect(b.selected).toBe(true)
  })
})

describe('Direct Select.js', () => {
  let path: Path

  beforeEach(async () => {
    path = new Path({
      segments: [[0, 0], [[100, 0], [-30, 0], [30, 0]], [200, 0], [200, 100]],
      fillColor: null,
      strokeColor: 'black'
    })
    project.commit('Draw')
    await run('Direct Select.js', directSelect)
  })

  it('asks for the white arrow', () => {
    expect(runner.cursor.value).toBe('direct-select')
  })

  it('selects points: one, more with Shift, all of a path with Alt', () => {
    click([200, 0])
    expect(getSelected(path)).toEqual([2])
    click([200, 100], { shift: true })
    expect(getSelected(path)).toEqual([2, 3])
    click([200, 0])
    expect(getSelected(path)).toEqual([2])
    click([200, 100], { shift: true })
    expect(getSelected(path)).toEqual([2, 3])
    click([200, 100], { shift: true })
    expect(getSelected(path)).toEqual([2])
    click([0, 0], { alt: true })
    expect(getSelected(path)).toEqual([0, 1, 2, 3])
    click([300, 300])
    expect(project.selectedItems).toEqual([])
  })

  it('moves the selected points, in line with Shift, as one step', () => {
    click([200, 0])
    click([200, 100], { shift: true })
    drag([200, 100], [260, 110])
    expect(describePath(path)).toBe('0,0 | 100,0 -30,0 30,0 | 260,10 | 260,110')
    expect(project.history.undoLabel).toBe('Direct Select')
    project.undo()
    expect(describePath(path)).toBe('0,0 | 100,0 -30,0 30,0 | 200,0 | 200,100')
    // Shift on a selected point would take it out of the selection, so it
    // is only held once the drag is under way:
    const view = project.view!
    runner.beginWork(true)
    view.dispatchMouseEvent('mousedown', [200, 100], getOptions())
    view.dispatchMouseEvent(
      'mousemove',
      [260, 110],
      getOptions({ shift: true })
    )
    view.dispatchMouseEvent('mouseup', [260, 110], getOptions({ shift: true }))
    runner.endWork()
    expect(describePath(path)).toBe('0,0 | 100,0 -30,0 30,0 | 260,0 | 260,100')
  })

  it('moves a handle with the one across, and alone with Alt', () => {
    click([100, 0])
    drag([130, 0], [130, 30])
    const [, { handleIn, handleOut }] = path.segments
    expect(handleOut.toString()).toBe('{ x: 30, y: 30 }')
    expect(Math.round(handleIn.length)).toBe(30)
    expect(handleIn.isCollinear(handleOut)).toBe(true)
    const before = path.segments[1].handleIn.clone()
    drag([130, 30], [130, -20], { alt: true })
    expect(path.segments[1].handleOut.toString()).toBe('{ x: 30, y: -20 }')
    expect(path.segments[1].handleIn.equals(before)).toBe(true)
  })

  it('takes no handle of a point that has none', () => {
    click([200, 0])
    drag([200, 0], [220, 0])
    expect(describePath(path)).toBe('0,0 | 100,0 -30,0 30,0 | 220,0 | 200,100')
  })

  it('moves a straight line with both its points', () => {
    drag([200, 50], [220, 50])
    expect(describePath(path)).toBe('0,0 | 100,0 -30,0 30,0 | 220,0 | 220,100')
    expect(getSelected(path)).toEqual([])
    expect(path.selected).toBe(true)
  })

  it('bends a curve where it is grabbed', () => {
    const point = path.curves[0].getPointAtTime(0.5)!
    drag(point, point.add([0, 20]))
    expect(
      path.curves[0].getPointAtTime(0.5)!.isClose(point.add([0, 20]), 1e-6)
    )
      .toBe(true)
    expect(path.segments[0].point.toString()).toBe('{ x: 0, y: 0 }')
    expect(path.segments[1].point.toString()).toBe('{ x: 100, y: 0 }')
  })

  it('shows the handles of a curve that is clicked, to drag them', () => {
    const [, second] = path.segments
    click(path.curves[0].getPointAtTime(0.5)!)
    // The points stay as they were, hollow:
    expect(getSelected(path)).toEqual([])
    expect(second.handleIn.selected).toBe(true)
    expect(second.handleOut.selected).toBe(false)
    drag([70, 0], [70, 30])
    expect(second.handleIn.toString()).toBe('{ x: -30, y: 30 }')
    expect(second.point.toString()).toBe('{ x: 100, y: 0 }')
  })

  it('selects and moves a line by any part of a thick stroke', () => {
    path.strokeWidth = 20
    click([200, 50])
    project.deselectAll()
    // Off the middle of the line, but on its stroke:
    click([208, 50])
    expect(path.selected).toBe(true)
    drag([208, 50], [228, 50])
    expect(describePath(path)).toBe('0,0 | 100,0 -30,0 30,0 | 220,0 | 220,100')
  })

  it('selects the points inside a rectangle', () => {
    drag([150, -50], [250, 150])
    expect(getSelected(path)).toEqual([2, 3])
    expect(project.activeLayer.children!.length).toBe(1)
    drag([150, -50], [250, 50], { alt: true })
    expect(getSelected(path)).toEqual([3])
  })
})

describe('Pen.js', () => {
  beforeEach(() => run('Pen.js', pen))

  it('adds corners with clicks and curves with drags', () => {
    click([0, 0])
    drag([100, 0], [130, 20])
    click([200, 0])
    expect(describePath(getPath())).toBe(
      '0,0 | 100,0 -30,-20 30,20 | 200,0'
    )
    expect(getSelected(getPath())).toEqual([2])
  })

  it('goes on from the last point after others were selected', () => {
    click([0, 0])
    click([100, 0])
    getPath().firstSegment!.selected = true
    click([200, 0])
    expect(getSelected(getPath())).toEqual([2])
  })

  it('pulls one handle alone with Alt, and in line with Shift', () => {
    click([0, 0])
    drag([100, 0], [130, 20], { alt: true })
    expect(describePath(getPath())).toBe('0,0 | 100,0 30,20')
    drag([200, 0], [230, 5], { shift: true })
    expect(describePath(getPath())).toBe(
      '0,0 | 100,0 30,20 | 200,0 -30,0 30,0'
    )
  })

  it('places a point in line with the last with Shift', () => {
    click([0, 0])
    click([100, 8], { shift: true })
    expect(Math.round(getPath().lastSegment!.point.y)).toBe(0)
  })

  it('closes the path at its first point, and starts another', () => {
    click([0, 0])
    click([100, 0])
    click([100, 100])
    move([1, 1])
    expect(runner.cursor.value).toBe('pen-close')
    click([1, 1])
    const path = getPath()
    expect(path.closed).toBe(true)
    expect(path.segments.length).toBe(3)
    expect(path.selected).toBe(false)
    click([300, 300])
    expect(getPath()).not.toBe(path)
  })

  it('takes back the handle of the last point', () => {
    click([0, 0])
    drag([100, 0], [130, 20])
    click([100, 0])
    expect(describePath(getPath())).toBe('0,0 | 100,0 -30,-20')
  })

  it('adds a point on a curve and removes a point', () => {
    click([0, 0])
    click([100, 0])
    click([200, 0])
    click([200, 100])
    move([50, 0])
    expect(runner.cursor.value).toBe('pen-add')
    click([50, 0])
    expect(describePath(getPath())).toBe('0,0 | 50,0 | 100,0 | 200,0 | 200,100')
    move([100, 0])
    expect(runner.cursor.value).toBe('pen-remove')
    click([100, 0])
    expect(describePath(getPath())).toBe('0,0 | 50,0 | 200,0 | 200,100')
  })

  it('ends the path with Enter, and takes back points with Backspace', () => {
    click([0, 0])
    click([100, 0])
    click([200, 0])
    press('backspace')
    expect(describePath(getPath())).toBe('0,0 | 100,0')
    press('enter')
    const path = getPath()
    expect(path.selected).toBe(false)
    click([300, 300])
    expect(getPath()).not.toBe(path)
    // One point alone is no path:
    press('escape')
    expect(getPath()).toBe(path)
  })

  it('makes a step of its own of a point that Backspace takes back', () => {
    click([0, 0])
    click([100, 0])
    click([200, 0])
    press('backspace')
    project.undo()
    expect(describePath(getPath())).toBe('0,0 | 100,0 | 200,0')
    project.undo()
    expect(describePath(getPath())).toBe('0,0 | 100,0')
  })

  it('nudges the handles of the current point with Alt and the arrows', () => {
    click([0, 0])
    drag([100, 0], [130, 0])
    expect(press('right', { alt: true })).toBe(true)
    // The handle before stays in line with it, at its length:
    expect(describePath(getPath())).toBe('0,0 | 100,0 -30,0 31,0')
    press('down', { alt: true, shift: true })
    const { handleIn, handleOut } = getPath().lastSegment!
    expect(handleOut.toString()).toBe('{ x: 31, y: 10 }')
    expect(handleIn.isCollinear(handleOut)).toBe(true)
    expect(handleIn.length).toBeCloseTo(30, 9)
    expect(project.history.undoLabel).toBe('Pen')
    // A handle on one side alone stays as it is:
    click([200, 0])
    getPath().lastSegment!.handleIn = [-20, 0]
    press('down', { alt: true })
    expect(describePath(getPath()).split(' | ')[2]).toBe('200,0 -20,0 0,1')
    // The arrows alone are the app's, which nudges the point:
    expect(press('right')).toBe(false)
  })

  it('steps through the points with Page Up and Page Down', () => {
    click([0, 0])
    click([100, 0])
    click([200, 0])
    expect(press('page-up')).toBe(true)
    expect(getSelected(getPath())).toEqual([1])
    press('page-up')
    press('page-up')
    expect(getSelected(getPath())).toEqual([0])
    press('page-down')
    expect(getSelected(getPath())).toEqual([1])
    // Its handle is the one that Alt and the arrows pull out:
    press('up', { alt: true })
    expect(describePath(getPath())).toBe('0,0 | 100,0 0,-1 | 200,0')
    // The path goes on from its end:
    click([300, 0])
    expect(getSelected(getPath())).toEqual([3])
  })

  it('goes on with an open path from its end', () => {
    click([0, 0])
    click([100, 0])
    press('enter')
    const path = getPath()
    move([0, 0])
    expect(runner.cursor.value).toBe('pen-continue')
    click([0, 0])
    click([0, 100])
    expect(getPath()).toBe(path)
    expect(describePath(path)).toBe('100,0 | 0,0 | 0,100')
  })

  it('turns a point into a corner or a curve with Alt', () => {
    click([0, 0])
    drag([100, 0], [130, 20])
    click([200, 0])
    press('enter')
    click([100, 0], { alt: true })
    expect(describePath(getPath())).toBe('0,0 | 100,0 | 200,0')
    drag([100, 0], [120, 0], { alt: true })
    expect(describePath(getPath())).toBe('0,0 | 100,0 -20,0 20,0 | 200,0')
  })

  it('goes on after undo took the path away', () => {
    click([0, 0])
    project.undo()
    expect(project.activeLayer.children).toEqual([])
    click([50, 50])
    click([100, 50])
    expect(describePath(getPath())).toBe('50,50 | 100,50')
  })
})

describe('Shape and Text tools', () => {
  it('sets crosshair cursor on shape tools and text cursor on Text', async () => {
    await run('Rectangle.js', rectangle)
    expect(runner.cursor.value).toBe('crosshair')
    await run('Ellipse.js', ellipse)
    expect(runner.cursor.value).toBe('crosshair')
    await run('Line.js', line)
    expect(runner.cursor.value).toBe('crosshair')
    await run('Text.js', text)
    expect(runner.cursor.value).toBe('text')
  })

  it('selects newly drawn shapes and supports Alt from center on Line', async () => {
    const prior = Path.rectangle([0, 0], [10, 10])
    prior.selected = true
    await run('Rectangle.js', rectangle)
    drag([20, 20], [60, 50])
    expect(prior.selected).toBe(false)
    expect(project.selectedItems).toEqual([getPath()])
    await run('Ellipse.js', ellipse)
    drag([80, 20], [120, 60])
    expect(project.selectedItems).toEqual([getPath()])
    await run('Line.js', line)
    drag([100, 100], [130, 100], { alt: true })
    const drawn = getPath()
    expect(project.selectedItems).toEqual([drawn])
    expect(describePath(drawn)).toBe('70,100 | 130,100')
  })
})
