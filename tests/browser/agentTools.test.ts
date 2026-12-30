import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { Color, Group, Path, Rectangle } from 'paper/hosted'
import { agentURL, createTools } from '../../src/agent/tools.ts'
import type { Content, Tool } from '../../src/agent/tools.ts'
import { Project } from '../../src/project/Project.ts'
import { scope } from '../../src/scope.ts'
import { Console } from '../../src/scripts/Console.ts'
import { loadCore } from '../../src/scripts/core.ts'
import type { Core } from '../../src/scripts/core.ts'
import { createNatives } from '../../src/scripts/natives.ts'
import { ScriptRunner } from '../../src/scripts/ScriptRunner.ts'
import { useScripts } from '../../src/scripts/useScripts.ts'
import { BrowserStorage } from '../../src/storage/BrowserStorage.ts'

describe('the tools of an agent', () => {
  let core: Core
  let project: Project
  let tools: Tool[]
  let ran: string[]
  const pictures: string[] = []
  const output = new Console()

  async function call(name: string, input = {}) {
    const [content] = await tools.find(tool => tool.name === name)!.run(input)
    return content as Extract<Content, { type: 'text' }>
  }

  beforeAll(async () => {
    core = await loadCore(
      createNatives({
        print: output.print,
        readModule: () => '',
        // No script here prompts:
        prompt: async () => null
      })
    )
  })

  beforeEach(() => {
    output.clear()
    ran = []
    scope.activate()
    project = new Project(document.createElement('canvas'))
    const storage = new BrowserStorage(`test-${Math.random()}`)
    const scripts = useScripts(storage)
    const runner = new ScriptRunner({
      core,
      project,
      storage,
      onError: error => output.report(core.formatError(error))
    })
    tools = createTools({
      getProject: () => project,
      getLines: () => output.lines.value,
      evaluate(code) {
        output.echo(code)
        return runner.evaluate(code, agentURL)
      },
      // In the app, the view makes both of its artboard:
      getSVG: () => project.exportSvg({ asString: true }) as string,
      getPNG: (scale, bounds) => {
        pictures.push(`${scale} ${bounds ?? 'artboard'}`)
        return new Promise<Blob>(resolve =>
          document.createElement('canvas').toBlob(blob => resolve(blob!))
        )
      },
      getScripts: () => scripts.urls.value,
      readScript: scripts.read,
      writeScript: scripts.write,
      createScript: scripts.create,
      getCommands: () => [
        { label: 'Undo', icon: 'undo', run: () => ran.push('Undo') },
        {
          label: 'Export SVG',
          icon: 'export',
          isPersonal: true,
          run: () => ran.push('Export SVG')
        },
        {
          label: 'Redo',
          icon: 'redo',
          isEnabled: () => false,
          run: () => ran.push('Redo')
        }
      ]
    })
  })

  it('runs code as one step, and returns what it printed', async () => {
    const { text } = await call('run_script', {
      code: 'Path.circle([50, 50], 20)\nprint(project.activeLayer.children.length)'
    })
    expect(text).toBe('1')
    expect(project.history.undoLabel).toBe('Agent')
    project.undo()
    expect(project.activeLayer.children).toEqual([])
    expect((await call('run_script', { code: 'var a = 1' })).text).toBe(
      'Done.'
    )
  })

  it('throws the error of code that fails, after what it printed', async () => {
    await expect(
      call('run_script', { code: "print('before')\nnone()" })
    ).rejects.toThrow(/^before\nReferenceError: .*none/)
  })

  it('tells where in the code it failed, without the rest of the stack', async () => {
    const error: Error = await call('run_script', {
      code: 'Path.circle([0, 0], 10)\n  none()'
    }).catch(error => error)
    // The browsers word the message and count the column differently:
    const [message, ...frames] = error.message.split('\n')
    expect(message).toMatch(/^ReferenceError: .*none/)
    expect(frames).toHaveLength(1)
    expect(frames[0]).toMatch(/scripts\/Agent:2:\d+\)?$/)
    // What it changed before is a step, to undo:
    expect(project.history.undoLabel).toBe('Agent')
    project.undo()
    expect(project.activeLayer.children).toEqual([])
  })

  it('outlines the document, or what is selected in it', async () => {
    const path = Path.rectangle({ point: [10, 20], size: [100, 50] })
    path.name = 'Box'
    path.fillColor = new Color('red')
    path.strokeColor = new Color('black')
    path.strokeWidth = 2
    const group = new Group([Path.line([0, 0], [10, 0])])
    group.locked = true
    path.selected = true
    project.sheets.add({
      name: 'Poster',
      bounds: { x: 820, y: 0, width: 595, height: 842 }
    })
    project.commit('Draw')
    expect((await call('get_document')).text).toBe(
      [
        'Artboard "Artboard 1", at 0 0 800 600, active',
        'Artboard "Poster", at 820 0 595 842',
        `Layer #${project.activeLayer.id}, at 0 0 110 70`,
        `  Path #${
          path.id
        }, "Box", 4 segments, at 10 20 100 50, fill #ff0000, stroke #000000 2, selected`,
        `  Group #${group.id}, at 0 0 10 0, locked`,
        // With the style that new items have:
        `    Path #${
          group.firstChild!.id
        }, 2 segments, at 0 0 10 0, fill #ffffff, stroke #000000 1`
      ].join('\n')
    )
    expect((await call('get_document', { selected: true })).text).toBe(
      `Path #${
        path.id
      }, "Box", 4 segments, at 10 20 100 50, fill #ff0000, stroke #000000 2, selected`
    )
    const { text } = await call('get_document', {
      format: 'svg',
      selected: true
    })
    expect(text).toBe(path.exportSvg({ asString: true }))
    expect(text).toMatch(/^<path /)
    expect(
      JSON.parse((await call('get_document', { format: 'json' })).text)
    ).toEqual(JSON.parse(project.exportJson()))
    await expect(call('get_document', { format: 'pdf' })).rejects.toThrow(
      "Unknown format: 'pdf'."
    )
  })

  it('shows a picture as PNG', async () => {
    const [content] = await tools
      .find(tool => tool.name === 'get_picture')!
      .run({})
    expect(content).toMatchObject({ type: 'image', mimeType: 'image/png' })
    // The signature of a PNG file:
    expect(atob((content as { data: string }).data).slice(1, 4)).toBe('PNG')
  })

  it('shows the view or the selection instead of the artboard', async () => {
    const picture = tools.find(tool => tool.name === 'get_picture')!
    pictures.length = 0
    await picture.run({})
    await picture.run({ of: 'view', scale: 2 })
    await expect(picture.run({ of: 'selection' })).rejects.toThrow(
      'Nothing is selected.'
    )
    await call('run_script', {
      code: `new Path.Rectangle({ point: [10, 20], size: [30, 40], strokeColor: 'black', strokeWidth: 2 }).selected = true
        new Path.Circle({ center: [200, 200], radius: 10, fillColor: 'red', strokeColor: null }).selected = true
        Path.circle([500, 500], 10)`
    })
    await picture.run({ of: 'selection' })
    expect(pictures).toEqual([
      '1 artboard',
      `2 ${project.view!.bounds}`,
      // With the strokes, and some room around:
      '1 { x: 1, y: 11, width: 217, height: 207 }'
    ])
  })

  it('writes scripts that the person keeps, and reads them', async () => {
    expect((await call('list_scripts')).text).toBe('')
    expect(
      (await call('write_script', { name: 'Dots.js', source: 'var a' })).text
    ).toBe('Wrote Dots.js.')
    await call('write_script', { name: 'Dots.js', source: 'var b' })
    expect((await call('list_scripts')).text).toBe('Dots.js')
    expect((await call('read_script', { name: 'Dots.js' })).text).toBe('var b')
    await expect(call('read_script', { name: 'None.js' })).rejects.toThrow(
      "Unknown script: 'None.js'."
    )
    await expect(
      call('write_script', { name: '../Dots.js', source: '' })
    ).rejects.toThrow("Invalid script name: '../Dots.js'.")
  })

  it("lists and runs the app's commands", async () => {
    expect((await call('list_commands')).text).toBe('Undo')
    await call('run_command', { label: 'Undo' })
    expect(ran).toEqual(['Undo'])
    await expect(call('run_command', { label: 'None' })).rejects.toThrow(
      "Unknown command: 'None'."
    )
    // Not those for the person alone:
    await expect(
      call('run_command', { label: 'Export SVG' })
    ).rejects.toThrow("Unknown command: 'Export SVG'.")
    // Only those that apply now:
    await expect(call('run_command', { label: 'Redo' })).rejects.toThrow(
      "Nothing for the command 'Redo' to do now."
    )
    expect(ran).toEqual(['Undo'])
  })
})
