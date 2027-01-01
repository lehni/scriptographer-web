import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { Path } from 'paper/hosted'
import { Project } from '../../src/project/Project.ts'
import { createScriptScope, scope } from '../../src/scope.ts'
import { loadCore } from '../../src/scripts/core.ts'
import type { Core } from '../../src/scripts/core.ts'
import { createNatives } from '../../src/scripts/natives.ts'

const directory = 'scriptographer://local/scripts/'

describe('Scriptographer Core in the page', () => {
  let core: Core
  let project: Project
  const printed: string[] = []
  const asked: string[] = []
  const modules: Record<string, string> = {
    [`${directory}lib.js`]: 'export const size = 50'
  }

  function run(source: string, scriptScope = createScriptScope(project)) {
    core.setScript(scriptScope, null, null, null)
    return core.executeScript(scriptScope, source, `${directory}test.js`)
  }

  beforeAll(async () => {
    core = await loadCore(
      createNatives({
        print: text => printed.push(text),
        // Fails on what isn't there, as the app's does:
        readModule(url) {
          if (url in modules) {
            return modules[url]
          }
          throw new Error(`Unable to read '${url}'.`)
        },
        // Answers each prompt with the values doubled:
        async prompt(title, components) {
          asked.push(title)
          return Object.fromEntries(
            components.map(({ name, value }) => [name, value * 2])
          )
        }
      })
    )
  })

  beforeEach(() => {
    printed.length = 0
    scope.activate()
    project = new Project(document.createElement('canvas'))
  })

  it('gives a prompt to the shell, and its answer to the script', async () => {
    await run(
      `var values = await Dialog.prompt('Size', {
        width: { type: 'number', value: 10 }
      })
      print(values.width)`
    )
    expect(asked).toEqual(['Size'])
    expect(printed).toEqual(['20'])
  })

  it('runs a script on the project, with the Paper.js of the shell', async () => {
    await run('Path.circle([100, 100], 50)')
    const path = project.activeLayer.firstChild!
    expect(path).toBeInstanceOf(Path)
    expect(project.commit('Run')).toBe(true)
    expect(project.undo()).toBe(true)
    expect(path.isInserted()).toBe(false)
  })

  it('gives each script a tool of its own, on the same project', async () => {
    const first = createScriptScope(project)
    const second = createScriptScope(project)
    await run('function onMouseDown() {}; Path.circle([100, 100], 50)', first)
    await run(
      'function onMouseDown() {}; project.activeLayer.firstChild.selected = true',
      second
    )
    expect(first.project).toBe(project)
    expect(second.project).toBe(project)
    expect(project.selectedItems.length).toBe(1)
    expect(first.tool).not.toBe(second.tool)
    expect(first.tools.length).toBe(1)
    expect(second.tools.length).toBe(1)
  })

  it('prints through the natives, with PaperScript operators', async () => {
    await run('print(new Point(1, 2) + new Point(3, 4))')
    expect(printed).toEqual(['{ x: 4, y: 6 }'])
  })

  it('runs scripts with regular expressions, which import nothing', async () => {
    await run("var digits = /\\d+/g\nprint('a1b22'.replace(digits, '#'))")
    expect(printed).toEqual(['a#b#'])
  })

  it('calls the handlers a script exports', async () => {
    const scriptScope = createScriptScope(project)
    await run("function onStop() { print('stopped') }", scriptScope)
    expect(core.callHandler(scriptScope, 'onStop')).toBe(true)
    expect(printed).toEqual(['stopped'])
  })

  it('names the place of an error in the script', async () => {
    const error = await run("var a = 1\nthrow new Error('Oops')").catch(
      error => error
    )
    const text = core.formatError(error)
    expect(text).toContain('Oops')
    expect(text).toContain(`${directory}test.js:2:`)
  })

  it('names the script also for errors of handlers called later', async () => {
    const scriptScope = createScriptScope(project)
    await run("function onStop() {\n  throw new Error('Late')\n}", scriptScope)
    let error
    try {
      core.callHandler(scriptScope, 'onStop')
    } catch (thrown) {
      error = thrown
    }
    expect(core.formatError(error)).toContain(`${directory}test.js:2:`)
  })

  it('reads imported scripts through the natives', async () => {
    await run("import { size } from './lib.js'\nprint(size)")
    expect(printed).toEqual(['50'])
  })

  it('gives scripts the artboards of the project they run on', async () => {
    const other = new Project(document.createElement('canvas'))
    project.name = other.name = 'Untitled'
    await run(
      `var artboard = project.addArtboard({ bounds: [820, 0, 595, 842] })
      print(artboard.name, artboard.index, artboard.locked)
      artboard.name = 'Poster'
      artboard.bounds = [820, 0, 600, 842]
      project.activeArtboard = artboard
      print(project.activeArtboard.name, artboard.bounds.width)
      project.artboards[0].remove()
      print(project.artboards.length)`
    )
    expect(printed).toEqual(['Artboard 2 1 false', 'Poster 600', '1'])
    expect(project.sheets.list).toEqual([
      {
        id: 2,
        name: 'Poster',
        bounds: { x: 820, y: 0, width: 600, height: 842 }
      }
    ])
    expect(other.sheets.list.length).toBe(1)
    expect(project.commit('Run')).toBe(true)
    project.undo()
    expect(project.sheets.list).toEqual(other.sheets.list)
  })

  it('tells scripts of artboards that the project can not take', async () => {
    project.name = 'Untitled'
    await expect(
      run('project.addArtboard({ bounds: [0, 0, 20000, 10] })')
    ).rejects.toThrow('Invalid artboard bounds')
    await expect(run('project.artboards[0].remove()')).rejects.toThrow(
      'keeps one artboard'
    )
    // Projects that a script makes for itself have none:
    await run('print(new Project([10, 10]).artboards.length)')
    expect(printed).toEqual(['0'])
  })

  it('gives scripts the swatches of the project', async () => {
    project.name = 'Untitled'
    await run(
      `var ink = project.addSwatch(
        new SwatchDefinition({ name: 'Ink', color: '#ff0000' })
      )
      print(project.swatches.length, ink.name, ink.group)
      new Path.Circle({ center: [0, 0], radius: 5, fillColor: { swatch: ink } })`
    )
    expect(printed).toEqual(['1 Ink null'])
    project.commit('Run')
    const [swatch] = project.definitions.swatches
    const circle = project.activeLayer.lastChild!
    expect(circle.fillColor!.swatch).toBe(swatch)
    await run('project.swatches[0].remove(); print(project.swatches.length)')
    expect(printed.at(-1)).toBe('0')
    project.commit('Run')
    expect(circle.fillColor!.swatch).toBe(null)
    expect(circle.fillColor!.toCss(true)).toBe('#ff0000')
    project.undo()
    expect(circle.fillColor!.swatch).toBe(swatch)
    expect(project.library.list.length).toBe(1)
  })

  it('tells scripts of swatches that the project can not take', async () => {
    project.name = 'Untitled'
    await expect(
      run(
        `project.addSwatch(
          new SwatchDefinition({ color: '#ff0000' }), { group: 'Inks' }
        )`
      )
    ).rejects.toThrow('Groups of swatches are not supported')
    await expect(
      run(
        `var pattern = project.addSwatch(
          new PatternDefinition(new Path.Circle([0, 0], 3))
        )
        new Path.Circle({ center: [0, 0], radius: 50, fillColor: { pattern } })
        pattern.remove()`
      )
    ).rejects.toThrow('it is in use')
  })
})
