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

  // As the shell tells the runner of a press, before and after the tool:
  function press(point: [number, number]) {
    runner.beginWork(true)
    project.view!.dispatchMouseEvent('mousedown', point)
  }

  function release(point: [number, number]) {
    project.view!.dispatchMouseEvent('mouseup', point)
    runner.endWork()
  }

  beforeEach(() => {
    printed.length = 0
    errors.length = 0
    scope.activate()
    project = new Project(document.createElement('canvas'))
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

  // A frame of the view, with the runner's work at its end:
  function frame() {
    project.view!.emit('frame', {})
    runner.endFrame()
  }

  // Draws a circle and runs a script that moves it by 10 on each frame.
  async function animate(frames: number) {
    await runner.run(`${directory}Draw.js`, circle)
    await runner.run(
      `${directory}Move.js`,
      `var path = project.activeLayer.firstChild
      function onFrame() {
        path.position.x += 10
      }`
    )
    for (let i = 0; i < frames; i++) {
      frame()
    }
    return project.activeLayer.firstChild!
  }

  it('makes a step of what an animation did to artboards', async () => {
    project.name = 'Untitled'
    await runner.run(
      `${directory}Slide.js`,
      `function onFrame() {
        var artboard = project.artboards[0]
        var bounds = artboard.bounds
        bounds.x += 10
        artboard.bounds = bounds
      }`
    )
    const getX = () => project.sheets.active.bounds.x
    frame()
    frame()
    expect(getX()).toBe(20)
    expect(project.history.canUndo).toBe(false)
    runner.beginWork()
    expect(project.history.undoLabel).toBe('Animation')
    project.undo()
    expect(getX()).toBe(0)
  })

  it('makes no step while a script animates', async () => {
    let commits = 0
    project.on('commit', () => commits++)
    const path = await animate(5)
    expect(path.position.x).toBe(150)
    expect(project.history.undoLabel).toBe('Draw')
    // Only the circle was committed:
    expect(commits).toBe(1)
  })

  it('makes one step of an animation when its script stops', async () => {
    const path = await animate(3)
    runner.stop(`${directory}Move.js`)
    expect(project.history.undoLabel).toBe('Move')
    expect(project.undo()).toBe(true)
    expect(path.position.x).toBe(100)
    expect(project.history.undoLabel).toBe('Draw')
  })

  it('makes a step of an animation so far where other work begins', async () => {
    const path = await animate(3)
    await runner.run(`${directory}Other.js`, circle)
    expect(project.history.undoLabel).toBe('Other')
    expect(project.activeLayer.children!.length).toBe(2)
    // The other work alone, and then the animation before it:
    expect(project.undo()).toBe(true)
    expect(project.activeLayer.children).toEqual([path])
    expect(path.position.x).toBe(130)
    expect(project.history.undoLabel).toBe('Animation')
    expect(project.undo()).toBe(true)
    expect(path.position.x).toBe(100)
    expect(project.history.undoLabel).toBe('Draw')
  })

  it('makes a step of an animation where the person begins to work', async () => {
    const path = await animate(3)
    // As the shell tells it of a press or a key:
    runner.beginWork()
    expect(project.history.undoLabel).toBe('Animation')
    path.strokeWidth = 5
    project.commit('Stroke')
    expect(project.undo()).toBe(true)
    expect(path.position.x).toBe(130)
    expect(path.strokeWidth).not.toBe(5)
  })

  it('makes no step where work begins without an animation', async () => {
    await runner.run(`${directory}Draw.js`, circle)
    project.activeLayer.firstChild!.position.x += 10
    runner.beginWork()
    expect(project.history.undoLabel).toBe('Draw')
  })

  it('makes a second step of what a script does later, in a timer', async () => {
    await runner.run(
      `${directory}Later.js`,
      `${circle}
      function onMouseDown() {}
      setTimeout(() => ${circle}, 10)`
    )
    const { children } = project.activeLayer
    expect(children!.length).toBe(1)
    await new Promise(resolve => setTimeout(resolve, 50))
    runner.endFrame()
    expect(children!.length).toBe(2)
    expect(project.undo()).toBe(true)
    expect(children!.length).toBe(1)
    expect(project.undo()).toBe(true)
    expect(children!.length).toBe(0)
  })

  it('holds back what a timer changes while a script animates', async () => {
    await animate(1)
    await runner.run(
      `${directory}Later.js`,
      `function onMouseDown() {}
      setTimeout(() => ${circle}, 10)`
    )
    await new Promise(resolve => setTimeout(resolve, 50))
    frame()
    const layer = project.activeLayer
    expect(layer.children!.length).toBe(2)
    expect(project.getChildren(layer)!.length).toBe(1)
    runner.stop(`${directory}Move.js`)
    expect(project.getChildren(layer)!.length).toBe(2)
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
    frame()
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
    press([50, 50])
    release([50, 50])
    frame()
    expect(project.activeLayer.firstChild!.position.equals([50, 50])).toBe(
      true
    )
    expect(project.history.undoLabel).toBe('Click')
  })

  it('names the step of a tool that keeps its other handlers from an event', async () => {
    await runner.run(`${directory}Other.js`, 'function onFrame() {}')
    await runner.run(
      `${directory}Claim.js`,
      `function onMouseDown(event) {
        Path.circle(event.point, 10)
        return false
      }
      function onMouseUp() {
        return false
      }`
    )
    press([50, 50])
    release([50, 50])
    expect(project.history.undoLabel).toBe('Claim')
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
    press([10, 10])
    for (let x = 20; x <= 60; x += 10) {
      view.dispatchMouseEvent('mousemove', [x, 10])
      frame()
    }
    expect(project.history.canUndo).toBe(false)
    release([60, 10])
    frame()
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
    press([50, 50])
    expect(project.activeLayer.children).toEqual([])
  })

  it('leaves a script that was stopped while it waited', async () => {
    const running = runner.run(
      `${directory}Wait.js`,
      `await new Promise(resolve => { globalThis.resume = resolve })
      Path.circle([0, 0], 5)`
    )
    // Until the script waits, which takes a cold Safari longer:
    await expect.poll(() => (globalThis as any).resume).toBeTypeOf('function')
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
      `setTimeout(() => {
        print('later')
        ${circle}
      })`
    )
    expect(runner.running.value).toEqual([`${directory}Later.js`])
    await new Promise(resolve => setTimeout(resolve, 50))
    expect(printed).toEqual(['later'])
    // The host learns of the timer's work with the next frame, and makes a
    // step of it as the script ends:
    frame()
    expect(runner.running.value).toEqual([])
    expect(project.history.undoLabel).toBe('Later')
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
    const click = () => {
      press([100, 100])
      release([100, 100])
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
    frame()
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

  it('lends the view to another tool, without telling either', async () => {
    const tool = (name: string) =>
      `function onMouseDown() { print('${name} down') }
      function onMouseUp() { print('${name} up') }
      function onActivate() { tool.cursor = '${name}' }
      function onDeactivate() { print('${name} off') }`
    await runner.run(`${directory}Arrow.js`, tool('arrow'))
    await runner.run(`${directory}Pen.js`, tool('pen'))
    printed.length = 0
    runner.lend(`${directory}Arrow.js`)
    expect(runner.tool.value).toBe(`${directory}Pen.js`)
    expect(runner.cursor.value).toBe('arrow')
    press([10, 10])
    // The tool that a drag began with also ends it:
    runner.lend(null)
    release([10, 10])
    expect(runner.cursor.value).toBe('pen')
    press([10, 10])
    release([10, 10])
    expect(printed).toEqual(['arrow down', 'arrow up', 'pen down', 'pen up'])
  })

  it('animates scripts side by side, as one step when one stops', async () => {
    const animation = (x: number) =>
      `var path = Path.circle([${x}, 0], 5)
      function onFrame() { path.position.y += 1 }`
    await runner.run(`${directory}One.js`, animation(0))
    await runner.run(`${directory}Two.js`, animation(100))
    frame()
    const [one, two] = project.activeLayer.children!
    expect([one.position.y, two.position.y]).toEqual([1, 1])
    runner.stop(`${directory}Two.js`)
    frame()
    expect([one.position.y, two.position.y]).toEqual([2, 1])
    expect(project.undo()).toBe(true)
    expect([one.position.y, two.position.y]).toEqual([0, 0])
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
