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

  it("merges an animation's frames into its step", async () => {
    await runner.run(`${directory}Draw.js`, circle)
    await runner.run(
      `${directory}Move.js`,
      `var path = project.activeLayer.firstChild
      function onFrame() {
        path.position.x += 10
      }`
    )
    const path = project.activeLayer.firstChild!
    for (let i = 0; i < 3; i++) {
      project.view!.emit('frame', {})
    }
    expect(path.position.x).toBe(130)
    expect(project.history.undoLabel).toBe('Move')
    expect(project.undo()).toBe(true)
    expect(path.position.x).toBe(100)
    expect(project.history.undoLabel).toBe('Draw')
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
    runner.stop(`${directory}Tool.js`)
    expect(printed).toEqual(['stopped'])
    expect(runner.running.value).toEqual([])
    expect(runner.tool.value).toBeNull()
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

  it("makes one step of a palette value's drag, named as told", async () => {
    await runner.run(
      `${directory}Circle.js`,
      `var path = ${circle}
      new Palette('Size', {
        width: {
          type: 'slider',
          range: [10, 200],
          value: 100,
          onChange: function (value) {
            path.bounds.width = value
          }
        }
      })`
    )
    const [{ url, palette }] = runner.takePalettes()
    const [path] = project.activeLayer.children!
    const change = (value: number, isDragging: boolean) =>
      runner.handlePaletteEvent(url, palette.id, 'change', 'width', value, {
        label: 'Size',
        isDragging
      })
    change(120, true)
    change(140, true)
    expect(path.bounds.width).toBe(140)
    expect(project.history.undoLabel).toBe('Circle')
    change(160, false)
    expect(project.history.undoLabel).toBe('Size')
    project.undo()
    expect(project.activeLayer.children![0].bounds.width).toBe(100)
    expect(project.history.undoLabel).toBe('Circle')
  })

  it('sends no mouse events to a stopped script', async () => {
    await runner.run(
      `${directory}Click.js`,
      'function onMouseDown(event) { Path.circle(event.point, 10) }'
    )
    runner.stop(`${directory}Click.js`)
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
    expect(runner.asking).toBe(`${directory}Wait.js`)
    runner.stop(`${directory}Wait.js`)
    ;(globalThis as any).resume()
    await running
    expect(runner.running.value).toEqual([])
    expect(project.history.canUndo).toBe(false)
  })

  it('runs scripts side by side, and stops each on its own', async () => {
    // Scripts with a frame handler, which keeps them running:
    const source = (name: string) =>
      `function onFrame() {}; function onStop() { print('${name}') }`
    await runner.run(`${directory}One.js`, source('one'))
    await runner.run(`${directory}Two.js`, source('two'))
    expect(runner.running.value).toEqual([
      `${directory}One.js`,
      `${directory}Two.js`
    ])
    runner.stop(`${directory}Two.js`)
    expect(printed).toEqual(['two'])
    runner.stopAll()
    expect(printed).toEqual(['two', 'one'])
    expect(runner.running.value).toEqual([])
  })

  it('runs a script anew when it runs already', async () => {
    const source =
      "print('run'); function onFrame() {}; function onStop() { print('stop') }"
    await runner.run(`${directory}One.js`, source)
    await runner.run(`${directory}One.js`, source)
    expect(printed).toEqual(['run', 'stop', 'run'])
    expect(runner.running.value).toEqual([`${directory}One.js`])
  })

  it('ends a script once it has nothing left to do', async () => {
    await runner.run(`${directory}Once.js`, circle)
    expect(runner.running.value).toEqual([])
    await runner.run(
      `${directory}Later.js`,
      "setTimeout(() => print('later'))"
    )
    expect(runner.running.value).toEqual([`${directory}Later.js`])
    await new Promise(resolve => setTimeout(resolve, 50))
    expect(printed).toEqual(['later'])
    // The host learns of the timer's work with the next frame:
    project.view!.emit('frame', {})
    expect(runner.running.value).toEqual([])
  })

  it('runs a script once when run twice at the same time', async () => {
    const source =
      "print('run'); function onFrame() {}; function onStop() { print('stop') }"
    await Promise.all([
      runner.run(`${directory}One.js`, source),
      runner.run(`${directory}One.js`, source)
    ])
    expect(printed).toEqual(['run'])
    runner.stopAll()
    expect(printed).toEqual(['run', 'stop'])
  })

  it('gives prompts to the picked tool once its script has loaded', async () => {
    await runner.run(`${directory}Tool.js`, 'function onMouseDown() {}')
    expect(runner.asking).toBe(`${directory}Tool.js`)
  })

  it('picks no tool of a script that has none', async () => {
    await runner.run(`${directory}Tool.js`, 'function onMouseDown() {}')
    await runner.run(`${directory}Still.js`, circle)
    expect(runner.pick(`${directory}Still.js`)).toBe(false)
    expect(runner.tool.value).toBe(`${directory}Tool.js`)
  })

  it('uses the tool picked last, and keeps the others running', async () => {
    const tool = (radius: number) =>
      `function onMouseDown(event) { Path.circle(event.point, ${radius}) }`
    await runner.run(`${directory}Small.js`, tool(5))
    await runner.run(`${directory}Large.js`, tool(50))
    const view = project.view!
    const click = () => {
      view.dispatchMouseEvent('mousedown', [100, 100])
      view.dispatchMouseEvent('mouseup', [100, 100])
      return project.activeLayer.lastChild!.bounds.width
    }
    expect(runner.tool.value).toBe(`${directory}Large.js`)
    expect(click()).toBe(100)
    expect(project.history.undoLabel).toBe('Large')
    runner.pick(`${directory}Small.js`)
    expect(click()).toBe(10)
    expect(project.history.undoLabel).toBe('Small')
    runner.stop(`${directory}Small.js`)
    expect(runner.tool.value).toBeNull()
    expect(runner.running.value).toEqual([`${directory}Large.js`])
  })

  it('lists the tools of running scripts, until they stop', async () => {
    await runner.run(`${directory}Still.js`, 'function onFrame() {}')
    await runner.run(`${directory}One.js`, 'function onMouseDown() {}')
    await runner.run(`${directory}Two.js`, 'function onMouseDown() {}')
    expect(runner.tools.value).toEqual([
      `${directory}One.js`,
      `${directory}Two.js`
    ])
    runner.stop(`${directory}One.js`)
    expect(runner.tools.value).toEqual([`${directory}Two.js`])
  })

  it('lists a tool that a script makes later', async () => {
    const url = `${directory}Later.js`
    await runner.run(
      url,
      'var made\nfunction onFrame() { made ??= new Tool() }'
    )
    expect(runner.tools.value).toEqual([])
    project.view!.emit('frame', {})
    expect(runner.tools.value).toEqual([url])
  })

  it('deactivates the tool picked before, and activates the new one', async () => {
    const tool = (name: string) =>
      `function onMouseDown() {}
      function onActivate() { print('${name} on') }
      function onDeactivate() { print('${name} off') }`
    await runner.run(`${directory}One.js`, tool('one'))
    await runner.run(`${directory}Two.js`, tool('two'))
    runner.pick(`${directory}One.js`)
    expect(printed).toEqual([
      'one on', 'one off', 'two on', 'two off', 'one on'
    ])
  })

  it('animates scripts side by side, their frames one step', async () => {
    const animation = (x: number) =>
      `var path = Path.circle([${x}, 0], 5)
      function onFrame() { path.position.y += 1 }`
    await runner.run(`${directory}One.js`, animation(0))
    await runner.run(`${directory}Two.js`, animation(100))
    project.view!.emit('frame', {})
    const [one, two] = project.activeLayer.children!
    expect([one.position.y, two.position.y]).toEqual([1, 1])
    runner.stop(`${directory}Two.js`)
    project.view!.emit('frame', {})
    expect([one.position.y, two.position.y]).toEqual([2, 1])
    expect(project.undo()).toBe(true)
    expect(project.history.undoLabel).toBe('Two')
  })

  it('evaluates code as a step of its own, without keeping it running', async () => {
    await runner.evaluate("print('hi'); Path.circle([0, 0], 5)")
    expect(printed).toEqual(['hi'])
    expect(runner.running.value).toEqual([])
    expect(project.history.undoLabel).toBe('Console')
  })

  it('keeps the preferences of a script between its runs', async () => {
    const url = `${directory}Count.js`
    const source = `script.preferences.count = (script.preferences.count || 0) + 1
      print(script.preferences.count)`
    await runner.run(url, source)
    await runner.run(url, source)
    await runner.run(
      `${directory}Other.js`,
      'print(script.preferences.count)'
    )
    expect(printed).toEqual(['1', '2', 'undefined'])
  })
})
