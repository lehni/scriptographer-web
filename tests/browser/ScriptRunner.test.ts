import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { Path } from 'paper/hosted'
import { Project } from '../../src/project/Project.ts'
import { scope } from '../../src/scope.ts'
import { loadCore } from '../../src/scripts/core.ts'
import type { Core } from '../../src/scripts/core.ts'
import { createNatives } from '../../src/scripts/natives.ts'
import { ScriptRunner } from '../../src/scripts/ScriptRunner.ts'
import { BrowserStorage } from '../../src/storage/BrowserStorage.ts'

const directory = 'scriptographer://local/scripts/'
const circle = 'Path.circle([100, 100], 50)'

describe('ScriptRunner', () => {
  let core: Core
  let project: Project
  let runner: ScriptRunner
  const printed: string[] = []
  const errors: { error: unknown; url: string }[] = []

  beforeAll(async () => {
    core = await loadCore(
      createNatives({
        print: text => printed.push(text),
        readModule: () => '',
        // No script here prompts:
        prompt: async () => null
      })
    )
  })

  beforeEach(() => {
    printed.length = 0
    errors.length = 0
    scope.activate()
    project = new Project(undefined, document.createElement('canvas'))
    runner = new ScriptRunner({
      core,
      project,
      storage: new BrowserStorage(`test-${Math.random()}`),
      onError: (error, url) => errors.push({ error, url })
    })
  })

  it('makes one step of a run, named after the script', async () => {
    await runner.run(`${directory}Wobble.js`, circle)
    expect(runner.running.value).toBe(`${directory}Wobble.js`)
    expect(project.activeLayer.children!.length).toBe(1)
    expect(project.history.undoLabel).toBe('Wobble')
    expect(project.undo()).toBe(true)
    expect(project.activeLayer.children).toEqual([])
    expect(project.undo()).toBe(false)
  })

  it('makes no step of a run that changes nothing', async () => {
    await runner.run(`${directory}Read.js`, 'print(project.layers.length)')
    expect(printed).toEqual(['1'])
    expect(project.history.canUndo).toBe(false)
  })

  it('reports a failing script, and keeps what it changed as a step', async () => {
    const url = `${directory}Fail.js`
    await runner.run(url, `${circle}\nthrow new Error('Oops')`)
    expect(errors.length).toBe(1)
    expect(errors[0].url).toBe(url)
    expect((errors[0].error as Error).message).toBe('Oops')
    expect(project.activeLayer.children!.length).toBe(1)
    expect(project.undo()).toBe(true)
    expect(project.activeLayer.children).toEqual([])
  })

  it('makes the step of a script that awaits once it is done', async () => {
    await runner.run(
      `${directory}Wait.js`,
      `${circle}
      await new Promise(resolve => setTimeout(resolve, 20))
      Path.circle([200, 100], 50)`
    )
    expect(project.activeLayer.children!.length).toBe(2)
    expect(project.undo()).toBe(true)
    expect(project.activeLayer.children).toEqual([])
  })

  it('makes a step of each frame that changes the project', async () => {
    await runner.run(
      `${directory}Move.js`,
      `var path = ${circle}
      var frames = 0
      function onFrame() {
        if (frames++ < 2) {
          path.position.x += 10
        }
      }`
    )
    const path = project.activeLayer.firstChild!
    for (let i = 0; i < 4; i++) {
      project.view!.emit('frame', {})
    }
    expect(path.position.x).toBe(120)
    // The run, and the two frames that moved the path:
    expect(project.undo()).toBe(true)
    expect(path.position.x).toBe(110)
    expect(project.undo()).toBe(true)
    expect(path.position.x).toBe(100)
    expect(project.undo()).toBe(true)
    expect(project.undo()).toBe(false)
  })

  it('stops a script: its onStop, its frame handler and its tool', async () => {
    await runner.run(
      `${directory}Tool.js`,
      `var path = ${circle}
      function onMouseDown() {}
      function onFrame() {
        path.position.x += 10
      }
      function onStop() {
        print('stopped')
      }`
    )
    const tools = scope.tools.length
    runner.stop()
    expect(printed).toEqual(['stopped'])
    expect(runner.running.value).toBeNull()
    project.view!.emit('frame', {})
    expect(project.activeLayer.firstChild!.position.x).toBe(100)
    expect(scope.tools.length).toBe(tools)
  })

  it("sends the view's mouse events to the script's tool", async () => {
    await runner.run(
      `${directory}Click.js`,
      `function onMouseDown(event) {
        Path.circle(event.point, 10)
      }`
    )
    const view = project.view!
    view.dispatchMouseEvent('mousedown', [50, 50])
    view.dispatchMouseEvent('mouseup', [50, 50])
    view.emit('frame', {})
    expect(project.activeLayer.firstChild!.position.equals([50, 50])).toBe(
      true
    )
    expect(project.history.undoLabel).toBe('Click')
  })

  it('makes one step of a drag', async () => {
    await runner.run(
      `${directory}Drag.js`,
      `var path
      function onMouseDown(event) {
        path = new Path({ segments: [event.point], strokeColor: 'black' })
      }
      function onMouseDrag(event) {
        path.add(event.point)
      }`
    )
    const view = project.view!
    view.dispatchMouseEvent('mousedown', [10, 10])
    for (let x = 20; x <= 60; x += 10) {
      view.dispatchMouseEvent('mousemove', [x, 10])
      view.emit('frame', {})
    }
    expect(project.history.canUndo).toBe(false)
    view.dispatchMouseEvent('mouseup', [60, 10])
    view.emit('frame', {})
    expect((project.activeLayer.firstChild as Path).segments.length).toBe(6)
    expect(project.undo()).toBe(true)
    expect(project.activeLayer.children).toEqual([])
    expect(project.undo()).toBe(false)
  })

  it('sends no mouse events to a stopped script', async () => {
    await runner.run(
      `${directory}Click.js`,
      'function onMouseDown(event) { Path.circle(event.point, 10) }'
    )
    runner.stop()
    project.view!.dispatchMouseEvent('mousedown', [50, 50])
    expect(project.activeLayer.children).toEqual([])
  })

  it('leaves a script that was stopped while it waited', async () => {
    const running = runner.run(
      `${directory}Wait.js`,
      `await new Promise(resolve => { globalThis.resume = resolve })
      Path.circle([0, 0], 5)`
    )
    await new Promise(resolve => setTimeout(resolve, 10))
    runner.stop()
    ;(globalThis as any).resume()
    await running
    expect(runner.running.value).toBeNull()
    expect(project.history.canUndo).toBe(false)
  })

  it('stops the script before when another one runs', async () => {
    await runner.run(`${directory}One.js`, "function onStop() { print('one') }")
    await runner.run(`${directory}Two.js`, "print('two')")
    expect(printed).toEqual(['one', 'two'])
    expect(runner.running.value).toBe(`${directory}Two.js`)
  })

  // Core keeps the exported handlers of all scripts that ran in the page in
  // one table, until it keeps them per script:
  it.fails('calls onStop only for the script that exported it', async () => {
    await runner.run(`${directory}One.js`, "function onStop() { print('one') }")
    await runner.run(`${directory}Two.js`, "print('two')")
    runner.stop()
    expect(printed).toEqual(['one', 'two'])
  })

  it('keeps the preferences of a script between its runs', async () => {
    const url = `${directory}Count.js`
    // With an onStop of their own, see above:
    const source = `script.preferences.count = (script.preferences.count || 0) + 1
      print(script.preferences.count)
      function onStop() {}`
    await runner.run(url, source)
    await runner.run(url, source)
    await runner.run(
      `${directory}Other.js`,
      'print(script.preferences.count); function onStop() {}'
    )
    expect(printed).toEqual(['1', '2', 'undefined'])
  })
})
