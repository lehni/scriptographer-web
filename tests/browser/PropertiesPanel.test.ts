import { afterEach, describe, expect, it } from 'vitest'
import { createApp, h } from 'vue'
import type { App } from 'vue'
import { Group, Path } from 'paper/hosted'
import { selectAll } from '../../src/project/edit.ts'
import { Project } from '../../src/project/Project.ts'
import { scope } from '../../src/scope.ts'
import PropertiesPanel from '../../src/ui/PropertiesPanel.vue'

describe('PropertiesPanel', () => {
  let app: App
  const root = document.body.appendChild(document.createElement('div'))

  afterEach(() => app.unmount())

  it('moves a group once when what it holds is selected too', () => {
    scope.activate()
    const project = new Project(document.createElement('canvas'))
    const group = new Group([
      Path.rectangle([10, 0], [10, 10]),
      Path.rectangle([30, 0], [10, 10])
    ])
    selectAll(project, { points: true })
    app = createApp(() => h(PropertiesPanel, { project }))
    app.mount(root)
    expect(root.querySelector('.section-title')!.textContent.trim()).toBe(
      'Group'
    )
    const field = root.querySelector('input')!
    field.value = '50'
    field.dispatchEvent(new Event('change'))
    expect(group.bounds.x).toBe(50)
    expect(group.children!.map(child => child.bounds.x)).toEqual([50, 70])
  })
})
