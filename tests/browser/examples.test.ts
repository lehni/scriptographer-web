import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { Color, Matrix, Path } from 'paper/hosted'
import { Project } from '../../src/project/Project.ts'
import { scope } from '../../src/scope.ts'
import { loadCore } from '../../src/scripts/core.ts'
import type { Core } from '../../src/scripts/core.ts'
import tree from '../../src/scripts/examples/Tree.js?raw'
import select from '../../src/scripts/tools/Select.js?raw'
import { createNatives } from '../../src/scripts/natives.ts'
import { ScriptRunner } from '../../src/scripts/ScriptRunner.ts'
import { BrowserStorage } from '../../src/storage/BrowserStorage.ts'

let core: Core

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

function run(project: Project, name: string, source: string) {
  const runner = new ScriptRunner({
    core,
    project,
    storage: new BrowserStorage(`test-${Math.random()}`),
    onError: error => {
      throw error
    }
  })
  return runner.run(`scriptographer://local/scripts/${name}`, source)
}

describe('Tree.js', () => {
  it('draws leaves that composite directly, without a stroke', async () => {
    scope.activate()
    const project = new Project(document.createElement('canvas'))
    await run(project, 'Tree.js', tree)
    const leaves = project.activeLayer.children!.filter(
      item => item.opacity < 1
    )
    expect(leaves.length).toBeGreaterThan(100)
    expect(leaves.every(leaf => !leaf.hasStroke())).toBe(true)
  })
})

describe('Select.js', () => {
  let project: Project
  let a: Path, b: Path

  beforeEach(async () => {
    scope.activate()
    project = new Project(document.createElement('canvas'))
    a = Path.rectangle([10, 10], [20, 20])
    b = Path.rectangle([30, 10], [40, 20])
    await run(project, 'Select.js', select)
  })

  it('selects with a rectangle that has no fill', () => {
    const view = project.view!
    view.dispatchMouseEvent('mousedown', [5, 5])
    view.dispatchMouseEvent('mousemove', [25, 25])
    const marquee = project.activeLayer.lastChild as Path
    expect(marquee.guide).toBe(true)
    expect(marquee.fillColor).toBe(null)
    // Its stroke is as wide at any zoom:
    expect(marquee.strokeScaling).toBe(false)
    expect(marquee.strokeWidth).toBe(1)
    view.dispatchMouseEvent('mouseup', [25, 25])
    expect(project.selectedItems).toEqual([a])
  })

  it('picks items a few pixels from the pointer, at any zoom', () => {
    const view = project.view!
    a.fillColor = new Color('red')
    view.matrix = new Matrix(4, 0, 0, 4, 0, 0)

    function click(x: number, y: number) {
      // The view's dispatch takes points of the project:
      const point = view.viewToProject([x, y])
      view.dispatchMouseEvent('mousedown', point)
      view.dispatchMouseEvent('mouseup', point)
    }

    // The item's left edge is at 40 in the view then:
    click(30, 60)
    expect(project.selectedItems).toEqual([])
    click(37, 60)
    expect(project.selectedItems).toEqual([a])
  })

  it('leaves locked and hidden items out of the rectangle', () => {
    a.locked = true
    b.visible = false
    const view = project.view!
    view.dispatchMouseEvent('mousedown', [5, 5])
    view.dispatchMouseEvent('mousemove', [45, 25])
    view.dispatchMouseEvent('mouseup', [45, 25])
    expect(project.selectedItems).toEqual([])
  })
})
