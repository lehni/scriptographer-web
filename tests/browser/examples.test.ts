import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { Path } from 'paper/hosted'
import { Project } from '../../src/project/Project.ts'
import { scope } from '../../src/scope.ts'
import { loadCore } from '../../src/scripts/core.ts'
import type { Core } from '../../src/scripts/core.ts'
import select from '../../src/scripts/examples/Select.js?raw'
import { createNatives } from '../../src/scripts/natives.ts'
import { ScriptRunner } from '../../src/scripts/ScriptRunner.ts'
import { BrowserStorage } from '../../src/storage/BrowserStorage.ts'

describe('Select.js', () => {
  let core: Core
  let project: Project
  let a: Path, b: Path

  beforeAll(async () => {
    core = await loadCore(
      createNatives({
        print: () => {},
        readModule: () => '',
        // The script doesn't prompt:
        prompt: async () => null
      })
    )
  })

  beforeEach(async () => {
    scope.activate()
    project = new Project(undefined, document.createElement('canvas'))
    a = Path.rectangle([10, 10], [20, 20])
    b = Path.rectangle([30, 10], [40, 20])
    const runner = new ScriptRunner({
      core,
      project,
      storage: new BrowserStorage(`test-${Math.random()}`),
      onError: error => {
        throw error
      }
    })
    await runner.run('scriptographer://local/scripts/Select.js', select)
  })

  it('selects with a rectangle that has no fill', () => {
    const view = project.view!
    view.dispatchMouseEvent('mousedown', [5, 5])
    view.dispatchMouseEvent('mousemove', [25, 25])
    const marquee = project.activeLayer.lastChild as Path
    expect(marquee.guide).toBe(true)
    expect(marquee.fillColor).toBe(null)
    view.dispatchMouseEvent('mouseup', [25, 25])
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
