import { beforeEach, describe, expect, it } from 'vitest'
import { CompoundPath, Group, Layer, PaperScope, Path } from 'paper/hosted'
import type { Color } from 'paper/hosted'
import { getSelectionColor } from '../../src/project/edit.ts'
import { Project } from '../../src/project/Project.ts'

describe('Project', () => {
  let project: Project
  let layer: Layer

  // A path as the next step of the project's history:
  function createPath(x = 0) {
    const path = new Path({
      segments: [[x, 0], [x + 100, 0], [x + 100, 50]],
      closed: true,
      fillColor: 'black',
      strokeColor: null
    })
    project.commit('Draw')
    return path
  }

  function getFill(path: Path) {
    return path.fillColor!.toCss(true)
  }

  beforeEach(() => {
    new PaperScope().activate()
    project = new Project()
    layer = project.activeLayer
  })

  it('starts with one empty layer and nothing to undo', () => {
    expect(project.layers.length).toBe(1)
    expect(project.commit('Nothing')).toBe(false)
    expect(project.undo()).toBe(false)
    expect(project.redo()).toBe(false)
  })

  it('makes no step of a unit of work that changes nothing', () => {
    const path = createPath()
    expect(project.commit('Nothing')).toBe(false)
    path.position.x += 10
    path.position.x -= 10
    expect(project.commit('Back and forth')).toBe(false)
    expect(project.history.undoLabel).toBe('Draw')
  })

  it('makes one step of all that changes while it is held', () => {
    const path = createPath()
    project.isHeld = true
    path.translate([10, 0])
    expect(project.commit('Frame')).toBe(false)
    path.translate([10, 0])
    expect(project.commit('Frame')).toBe(false)
    expect(project.history.undoLabel).toBe('Draw')
    project.isHeld = false
    expect(project.commit('Move')).toBe(true)
    expect(project.history.undoLabel).toBe('Move')
    project.undo()
    expect(path.bounds.x).toBe(0)
    expect(project.history.undoLabel).toBe('Draw')
  })

  it('undoes and redoes a change in the same item', () => {
    const path = createPath()
    path.position.x += 10
    path.fillColor = 'red'
    project.commit('Move')
    expect(project.undo()).toBe(true)
    expect(layer.firstChild).toBe(path)
    expect(path.position.x).toBe(50)
    expect(getFill(path)).toBe('#000000')
    expect(project.redo()).toBe(true)
    expect(layer.firstChild).toBe(path)
    expect(path.position.x).toBe(60)
    expect(getFill(path)).toBe('#ff0000')
    // Undoing is no change of its own:
    expect(project.commit('Nothing')).toBe(false)
  })

  it('undoes and redoes a new item', () => {
    const path = createPath()
    expect(project.undo()).toBe(true)
    expect(layer.children).toEqual([])
    expect(path.isInserted()).toBe(false)
    expect(project.redo()).toBe(true)
    expect(layer.children).toEqual([path])
    expect(path.segments.length).toBe(3)
  })

  it('brings a removed item back as the same item', () => {
    const path = createPath()
    path.remove()
    expect(project.commit('Remove')).toBe(true)
    expect(project.undo()).toBe(true)
    expect(layer.children).toEqual([path])
    expect(path.segments.length).toBe(3)
    expect(project.redo()).toBe(true)
    expect(layer.children).toEqual([])
  })

  it('undoes data changed in place', () => {
    const path = createPath()
    path.data.count = 1
    expect(project.commit('Count')).toBe(true)
    path.data.count = 2
    expect(project.commit('Count')).toBe(true)
    project.undo()
    expect(path.data.count).toBe(1)
  })

  it('undoes a new order of children', () => {
    const first = createPath()
    const second = createPath(200)
    second.sendToBack()
    expect(project.commit('Send to Back')).toBe(true)
    project.undo()
    expect(layer.children).toEqual([first, second])
    project.redo()
    expect(layer.children).toEqual([second, first])
  })

  it('undoes and redoes a new layer', () => {
    const added = new Layer()
    expect(project.commit('New Layer')).toBe(true)
    project.undo()
    expect(project.layers).toEqual([layer])
    project.redo()
    expect(project.layers).toEqual([layer, added])
  })

  it('gives each new layer a color of its own', () => {
    const getColor = getSelectionColor
    const own = new Layer()
    own.selectedColor = 'black'
    const added = [new Layer(), new Layer()]
    project.commit('New Layers')
    expect(getColor(own)).toBe('#000000')
    const colors = added.map(getColor)
    expect(new Set([undefined, '#009dec', ...colors]).size).toBe(4)
    // One that is free again goes to the next layer:
    added[0].remove()
    project.commit('Remove')
    const next = new Layer()
    project.commit('New Layer')
    expect(getColor(next)).toBe(colors[0])
    // The color is part of the step that adds the layer:
    project.undo()
    expect(next.isInserted()).toBe(false)
    project.redo()
    expect(getColor(next)).toBe(colors[0])
    expect(project.commit('Nothing')).toBe(false)
  })

  it('undoes and redoes grouping', () => {
    const a = createPath()
    const b = createPath(200)
    const group = new Group({ insert: false })
    group.insertAbove(b)
    group.addChildren([a, b])
    expect(project.commit('Group')).toBe(true)
    project.undo()
    expect(layer.children).toEqual([a, b])
    expect(group.isInserted()).toBe(false)
    project.redo()
    expect(layer.children).toEqual([group])
    expect(group.children).toEqual([a, b])
  })

  it('undoes and redoes ungrouping', () => {
    const group = new Group([
      Path.line([0, 0], [10, 10]),
      Path.line([20, 0], [30, 10])
    ])
    project.commit('Group')
    const [a, b] = group.children!
    layer.insertChildren(group.index!, group.removeChildren()!)
    group.remove()
    expect(project.commit('Ungroup')).toBe(true)
    project.undo()
    expect(layer.children).toEqual([group])
    expect(group.children).toEqual([a, b])
    project.redo()
    expect(layer.children).toEqual([a, b])
    expect(group.isInserted()).toBe(false)
    // And all the way back, to before the group:
    project.undo()
    project.undo()
    expect(layer.children).toEqual([])
    project.redo()
    expect(layer.children).toEqual([group])
    expect(group.children).toEqual([a, b])
  })

  it('undoes an item changed and removed in one unit', () => {
    const path = createPath()
    path.fillColor = 'red'
    path.remove()
    expect(project.commit('Remove')).toBe(true)
    project.undo()
    expect(layer.children).toEqual([path])
    expect(getFill(path)).toBe('#000000')
    project.redo()
    expect(layer.children).toEqual([])
  })

  it('undoes an item changed and moved between groups in one unit', () => {
    const path = createPath()
    const from = new Group([path])
    const to = new Group()
    project.commit('Group')
    path.fillColor = 'red'
    to.addChild(path)
    expect(project.commit('Move')).toBe(true)
    project.undo()
    expect(from.children).toEqual([path])
    expect(to.children).toEqual([])
    expect(getFill(path)).toBe('#000000')
    project.redo()
    expect(from.children).toEqual([])
    expect(to.children).toEqual([path])
    expect(getFill(path)).toBe('#ff0000')
  })

  it('undoes hiding a layer without touching its children', () => {
    const path = createPath()
    layer.visible = false
    expect(project.commit('Visibility')).toBe(true)
    project.undo()
    expect(layer.visible).toBe(true)
    expect(layer.children).toEqual([path])
    project.redo()
    expect(layer.visible).toBe(false)
    expect(layer.children).toEqual([path])
  })

  it('undoes a change inside a compound path', () => {
    const compound = new CompoundPath({
      children: [
        Path.rectangle([0, 0], [100, 100]),
        Path.rectangle([25, 25], [50, 50])
      ],
      fillColor: 'black'
    })
    project.commit('Draw')
    const inner = compound.lastChild!
    inner.position.x += 10
    expect(project.commit('Move')).toBe(true)
    inner.remove()
    expect(project.commit('Remove')).toBe(true)
    project.undo()
    // The paths are the compound path's content, which undo loads again:
    expect(layer.children).toEqual([compound])
    expect(compound.children!.length).toBe(2)
    expect(compound.lastChild!.position.x).toBe(60)
    project.undo()
    expect(compound.lastChild!.position.x).toBe(50)
  })

  it('undoes a changed gradient stop', () => {
    const path = createPath()
    path.fillColor = {
      gradient: { stops: ['yellow', 'red'] },
      origin: [0, 0],
      destination: [100, 0]
    } as unknown as Color
    project.commit('Fill')
    const getStop = () => path.fillColor!.gradient!.stops[1].color.toCss(true)
    path.fillColor!.gradient!.stops[1].color = 'blue' as unknown as Color
    expect(project.commit('Stop')).toBe(true)
    project.undo()
    expect(getStop()).toBe('#ff0000')
    // The gradient that undo imports is the committed one:
    expect(project.commit('Nothing')).toBe(false)
    project.redo()
    expect(getStop()).toBe('#0000ff')
    project.undo()
    project.undo()
    expect(getFill(path)).toBe('#000000')
  })

  it('takes back an item that a script removed and added again', () => {
    const path = createPath()
    path.remove()
    project.commit('Remove')
    path.fillColor = 'red'
    layer.addChild(path)
    expect(project.commit('Add')).toBe(true)
    project.undo()
    expect(layer.children).toEqual([])
    project.undo()
    expect(layer.children).toEqual([path])
    expect(getFill(path)).toBe('#000000')
  })

  it('takes in a kept item that returns changed inside a new group', () => {
    const path = createPath()
    path.remove()
    project.commit('Remove')
    path.fillColor = 'red'
    const group = new Group([path])
    expect(project.commit('Group')).toBe(true)
    project.undo()
    project.undo()
    expect(layer.children).toEqual([path])
    expect(getFill(path)).toBe('#000000')
    project.redo()
    project.redo()
    expect(layer.children).toEqual([group])
    expect(group.children).toEqual([path])
    expect(getFill(path)).toBe('#ff0000')
  })

  it('undoes and redoes groups that swap their nesting', () => {
    const inner = new Group()
    const outer = new Group([inner])
    project.commit('Group')
    layer.addChild(inner)
    inner.addChild(outer)
    expect(project.commit('Swap')).toBe(true)
    project.undo()
    expect(layer.children).toEqual([outer])
    expect(outer.children).toEqual([inner])
    expect(inner.children).toEqual([])
    project.redo()
    expect(layer.children).toEqual([inner])
    expect(inner.children).toEqual([outer])
    expect(outer.children).toEqual([])
  })

  it('keeps what a unit changed so far when a step is undone', () => {
    const path = createPath()
    path.fillColor = 'red'
    project.commit('Fill')
    const added = Path.line([0, 0], [10, 10])
    project.undo()
    expect(getFill(path)).toBe('#000000')
    expect(layer.children).toEqual([path, added])
    expect(project.commit('Draw')).toBe(true)
    expect(project.getContent(added)).not.toBeNull()
    project.undo()
    expect(layer.children).toEqual([path])
  })

  it('keeps a new item when the step before it in its layer is undone', () => {
    const path = createPath()
    const added = Path.line([0, 0], [10, 10])
    project.undo()
    expect(layer.children).toEqual([added])
    expect(project.commit('Draw')).toBe(true)
    expect(project.getChildren(layer)).toEqual([added])
    expect(project.getContent(added)).not.toBeNull()
    expect(path.isInserted()).toBe(false)
  })

  it('makes no step of changes in an item that undo takes away', () => {
    const path = createPath()
    path.fillColor = 'red'
    project.undo()
    expect(layer.children).toEqual([])
    expect(project.commit('Nothing')).toBe(false)
    // Nor of what changes in it later:
    path.fillColor = 'blue'
    expect(project.commit('Nothing')).toBe(false)
    expect(project.history.canRedo).toBe(true)
    project.redo()
    expect(layer.children).toEqual([path])
  })

  it('makes no step of a selection, but restores it with a step', () => {
    const path = createPath()
    path.selected = true
    expect(project.commit('Select')).toBe(false)
    path.position.x += 10
    project.commit('Move')
    path.selected = false
    expect(project.commit('Deselect')).toBe(false)
    project.undo()
    expect(path.position.x).toBe(50)
    expect(path.selected).toBe(true)
  })

  it('does not deselect an item when a new path is undone', () => {
    const a = createPath()
    a.selected = true
    project.commit('Select')
    createPath(200)
    project.undo()
    expect(a.selected).toBe(true)
    expect(layer.children).toEqual([a])
  })

  it('restores the selection made after a step with it', () => {
    const a = createPath()
    const b = createPath(200)
    a.position.x += 10
    project.commit('Move')
    b.selected = true
    expect(project.commit('Select')).toBe(false)
    project.undo()
    expect(b.selected).toBe(false)
    project.redo()
    expect(b.selected).toBe(true)
    expect(a.position.x).toBe(60)
  })

  it('makes a step of a selection with a lock', () => {
    const path = createPath()
    path.selected = true
    path.locked = true
    expect(project.commit('Lock')).toBe(true)
    project.undo()
    expect(path.locked).toBe(false)
    expect(path.selected).toBe(false)
  })

  it('tells when it committed', () => {
    let count = 0
    project.on('commit', () => count++)
    const path = createPath()
    project.undo()
    project.redo()
    project.commit('Nothing')
    expect(count).toBe(3)
    path.selected = true
    project.commit('Select')
    expect(count).toBe(4)
  })

  it('gives new items a visible style to start with', () => {
    const path = new Path([[0, 0], [10, 10]])
    expect(getFill(path)).toBe('#ffffff')
    expect(path.strokeColor!.toCss(true)).toBe('#000000')
    expect(path.strokeWidth).toBe(1)
  })

  it('gives new items the style of the selection', () => {
    const path = createPath()
    path.strokeColor = 'red'
    path.strokeWidth = 4
    path.strokeCap = 'round'
    path.strokeJoin = 'bevel'
    path.miterLimit = 6
    path.strokeAlignment = 'inside'
    path.selected = true
    project.commit('Select')
    const added = new Path([[0, 0], [10, 10]])
    expect(getFill(added)).toBe('#000000')
    expect(added.strokeColor!.toCss(true)).toBe('#ff0000')
    expect(added.strokeWidth).toBe(4)
    expect(added.strokeCap).toBe('round')
    expect(added.strokeJoin).toBe('bevel')
    expect(added.miterLimit).toBe(6)
    expect(added.strokeAlignment).toBe('inside')
  })

  it('does not overwrite currentStyle with undefined from a mixed group', () => {
    const a = createPath(0)
    a.fillColor = 'red' as unknown as Color
    a.strokeColor = 'blue' as unknown as Color
    const b = createPath(100)
    b.fillColor = 'green' as unknown as Color
    b.strokeColor = 'yellow' as unknown as Color
    const group = new Group([a, b])
    project.commit('Group')
    project.currentStyle.fillColor = 'purple' as unknown as Color
    project.currentStyle.strokeColor = 'orange' as unknown as Color
    group.selected = true
    project.commit('Select')
    expect(project.currentStyle.fillColor!.toCss(true)).toBe('#800080')
    expect(project.currentStyle.strokeColor!.toCss(true)).toBe('#ffa500')
  })

  it('drops the oldest steps by the weight of what they hold', () => {
    const paths = [0, 200, 400].map(x => createPath(x))
    // Room for one path that a step keeps alive, but not for two:
    project.history.byteBudget = project.getContent(paths[0])!.length * 1.5
    project.history.minSteps = 1
    for (const path of paths) {
      path.remove()
      project.commit('Remove')
    }
    expect(project.undo()).toBe(true)
    expect(project.undo()).toBe(false)
  })

  it('commits in the same time into a small and a large layer', () => {
    const large = layer
    for (let i = 0; i < 2000; i++) {
      Path.rectangle([i, 0], [10, 10])
    }
    const small = new Layer()
    Path.rectangle([0, 0], [10, 10])
    project.commit('Draw')

    function measure(target: Layer) {
      const times = []
      for (let i = 0; i < 40; i++) {
        target.addChild(Path.rectangle([i, 20], [10, 10]))
        const start = performance.now()
        project.commit('Draw')
        times.push(performance.now() - start)
      }
      return times.sort((a, b) => a - b)[times.length >> 1]
    }

    // Warm up both first:
    measure(small)
    measure(large)
    expect(measure(large)).toBeLessThan(measure(small) * 5)
  })
})
