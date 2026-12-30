import { beforeEach, describe, expect, it } from 'vitest'
import { Group, Path } from 'paper/hosted'
import { Project } from '../../src/project/Project.ts'
import { getStyle, mixed } from '../../src/project/style.ts'
import { scope } from '../../src/scope.ts'

describe('style', () => {
  let project: Project
  let a: Path, b: Path

  beforeEach(() => {
    scope.activate()
    project = new Project(document.createElement('canvas'))
    a = Path.rectangle({ point: [0, 0], size: [10, 10], fillColor: 'red' })
    b = Path.rectangle({ point: [20, 0], size: [10, 10], fillColor: 'red' })
    b.strokeWidth = 3
  })

  it('gives the style of new items without a selection', () => {
    expect(getStyle(project, 'fillColor')!.toString()).toBe(
      project.currentStyle.fillColor!.toString()
    )
  })

  it('gives what the selected items share, or that they differ', () => {
    a.selected = b.selected = true
    expect((getStyle(project, 'fillColor') as any).toCss(true)).toBe('#ff0000')
    expect(getStyle(project, 'strokeWidth')).toBe(mixed)
    b.fillColor = null
    expect(getStyle(project, 'fillColor')).toBe(mixed)
    a.fillColor = null
    expect(getStyle(project, 'fillColor')).toBe(null)
  })

  it('reports mixed when a selected group has items with differing styles', () => {
    a.fillColor = 'red' as any
    a.strokeColor = 'blue' as any
    b.fillColor = 'green' as any
    b.strokeColor = 'yellow' as any
    const group = new Group([a, b])
    group.selected = true
    expect(getStyle(project, 'fillColor')).toBe(mixed)
    expect(getStyle(project, 'strokeColor')).toBe(mixed)
    expect(getStyle(project, 'strokeWidth')).toBe(mixed)
  })
})
