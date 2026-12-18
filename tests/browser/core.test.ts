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
        readModule: url => modules[url],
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

  it('runs a script on the project, with the Paper.js of the shell', () => {
    run('Path.circle([100, 100], 50)')
    const path = project.activeLayer.firstChild!
    expect(path).toBeInstanceOf(Path)
    expect(project.commit('Run')).toBe(true)
    expect(project.undo()).toBe(true)
    expect(path.isInserted()).toBe(false)
  })

  it('gives each script a tool of its own, on the same project', () => {
    const first = createScriptScope(project)
    const second = createScriptScope(project)
    run('function onMouseDown() {}; Path.circle([100, 100], 50)', first)
    run(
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

  it('prints through the natives, with PaperScript operators', () => {
    run('print(new Point(1, 2) + new Point(3, 4))')
    expect(printed).toEqual(['{ x: 4, y: 6 }'])
  })

  it('calls the handlers a script exports', () => {
    const scriptScope = createScriptScope(project)
    run("function onStop() { print('stopped') }", scriptScope)
    expect(core.callHandler(scriptScope, 'onStop')).toBe(true)
    expect(printed).toEqual(['stopped'])
  })

  // Not in Safari, whose stacks leave out the code of scripts: there Core
  // would have to read the error's own `sourceURL` and `line`.
  it.skipIf(navigator.vendor.startsWith('Apple'))(
    'names the script and line of an error',
    () => {
      let error
      try {
        run("var a = 1\nthrow new Error('Oops')")
      } catch (thrown) {
        error = thrown
      }
      expect(error).toBeInstanceOf(Error)
      const text = core.formatError(error)
      expect(text).toContain('Oops')
      expect(text).toContain('test.js:2')
    }
  )

  it('reads imported scripts through the natives', () => {
    run("import { size } from './lib.js'\nprint(size)")
    expect(printed).toEqual(['50'])
  })
})
