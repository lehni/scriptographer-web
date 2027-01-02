import { beforeEach, describe, expect, it } from 'vitest'
import { AreaText, Path, PathText, PointText } from 'paper/hosted'
import { checkFile } from '../../src/project/checkFile.ts'
import { serializeProject } from '../../src/project/file.ts'
import { Project } from '../../src/project/Project.ts'
import { scope } from '../../src/scope.ts'

describe('checkFile()', () => {
  let project: Project

  beforeEach(() => {
    scope.activate()
    project = new Project()
    new Path({
      segments: [[0, 0], [100, 0], [100, 50]],
      fillColor: {
        gradient: { stops: ['yellow', 'red'] },
        origin: [0, 0],
        destination: [100, 0]
      }
    })
    project.sheets.add({
      name: 'Card',
      bounds: { x: 900, y: 0, width: 200, height: 100 }
    })
    project.commit('Draw')
  })

  const check = (file: unknown) =>
    checkFile(new TextEncoder().encode(JSON.stringify(file)))
  const parse = () =>
    JSON.parse(
      new TextDecoder().decode(
        serializeProject(project)
      )
    )

  it('takes the file of a project, and leaves the open one', () => {
    checkFile(serializeProject(project))
    const { artboards, ...old } = parse()
    check(old)
    expect(artboards.length).toBe(2)
    expect(scope.projects.at(-1)).toBe(project)
    expect(scope.project).toBe(project)
    // New items go into the open project:
    expect(new Path().project).toBe(project)
  })

  it('takes every kind of text', () => {
    new PointText({ point: [0, 0], content: 'Point' })
    new AreaText([0, 0, 100, 100]).content = 'Area'
    new PathText(new Path([[0, 0], [100, 0]])).content = 'Path'
    project.commit('Type')
    checkFile(serializeProject(project))
  })

  it('tells what is no project, or comes from a newer version', () => {
    const message = "It isn't a Scriptographer project."
    expect(() => checkFile(new Uint8Array([1, 2, 3]))).toThrow(message)
    for (const file of [
      null,
      1,
      {},
      [],
      { version: 2, layers: [] },
      { version: 2, layers: [[123, []]] },
      { version: 2, layers: [[{ 0: 'Layer' }, []]] },
      { version: 3, layers: [[['Path', {}], []]] },
      { version: 4, layers: [[['Layer', {}], []]] }
    ]) {
      expect(() => check(file)).toThrow(message)
    }
    expect(() => check({ ...parse(), version: 5 })).toThrow('newer version')
  })

  it('takes only items', () => {
    const { tool } = scope
    for (const type of ['Tool', 'Project', 'Layer', 'Unknown']) {
      const file = parse()
      file.layers[0][1].push([{ [`$${type}`]: {} }, []])
      expect(() => check(file)).toThrow("It isn't a Scriptographer project.")
    }
    // Paper.js makes instances of what is anywhere in the file:
    for (const type of ['Tool', 'Project', 'PaperScope']) {
      const file = parse()
      file.layers[0][0].$Layer.data = { deep: [{ [`$${type}`]: [] }] }
      expect(() => check(file)).toThrow("It isn't a Scriptographer project.")
      const old = [['Layer', { data: { deep: [[type]] } }], []]
      expect(() => check({ version: 3, layers: [old] })).toThrow(
        "It isn't a Scriptographer project."
      )
      // Data that only looks like it stays data:
      file.layers[0][0].$Layer.data = { [`$$${type}`]: `{"$${type}":[]}` }
      check(file)
    }
    expect(scope.tool).toBe(tool)
  })

  it('tells what is damaged', () => {
    const { artboards } = parse()
    const [artboard] = artboards
    const setSize = (width: unknown) => ({
      ...artboard,
      bounds: { ...artboard.bounds, width }
    })
    for (const artboards of [
      [],
      {},
      [artboard, artboard],
      [{ ...artboard, id: 'a' }],
      [{ id: 1, name: 'A' }],
      [{ ...artboard, name: 1 }],
      [setSize(-5)],
      [setSize(1e9)],
      [setSize('5')]
    ]) {
      expect(
        () => check({ ...parse(), artboards }),
        JSON.stringify(artboards)
      ).toThrow('It is damaged.')
    }
    expect(scope.project).toBe(project)
  })
})
