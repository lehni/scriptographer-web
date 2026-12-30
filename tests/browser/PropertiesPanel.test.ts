import { afterEach, describe, expect, it } from 'vitest'
import { createApp, h, nextTick } from 'vue'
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

  it('edits stroke cap, join, miter limit and alignment', async () => {
    scope.activate()
    const project = new Project(document.createElement('canvas'))
    const path = Path.rectangle({
      point: [0, 0],
      size: [20, 20],
      strokeColor: 'black',
      strokeWidth: 4
    })
    path.selected = true
    project.commit('Draw')
    app = createApp(() => h(PropertiesPanel, { project }))
    app.mount(root)
    const setControl = async (selector: string, value: string) => {
      const control = root.querySelector<HTMLInputElement | HTMLSelectElement>(
        selector
      )!
      control.value = value
      control.dispatchEvent(new Event('change'))
      await nextTick()
    }
    await setControl('select[title="Stroke cap"]', 'round')
    await setControl('select[title="Stroke alignment"]', 'inside')
    await setControl('input[title="Miter limit"]', '4')
    expect(path.strokeCap).toBe('round')
    expect(path.strokeAlignment).toBe('inside')
    expect(path.miterLimit).toBe(4)
    expect(
      root.querySelector<HTMLInputElement>('input[title="Miter limit"]')!
        .disabled
    ).toBe(false)
    await setControl('select[title="Stroke join"]', 'bevel')
    expect(path.strokeJoin).toBe('bevel')
    expect(
      root.querySelector<HTMLInputElement>('input[title="Miter limit"]')!
        .disabled
    ).toBe(true)
    // New items inherit the full stroke style:
    const added = Path.rectangle([40, 0], [10, 10])
    expect(added.strokeCap).toBe('round')
    expect(added.strokeJoin).toBe('bevel')
    expect(added.miterLimit).toBe(4)
    expect(added.strokeAlignment).toBe('inside')
  })

  it('resizes a horizontal line without producing NaN', async () => {
    scope.activate()
    const project = new Project(document.createElement('canvas'))
    const line = Path.line([10, 20], [110, 20])
    line.selected = true
    project.commit('Draw')
    app = createApp(() => h(PropertiesPanel, { project }))
    app.mount(root)
    const [, , width, height] = root.querySelectorAll<HTMLInputElement>(
      '.fields input[type="number"]'
    )
    expect(height.disabled).toBe(true)
    width.value = '200'
    width.dispatchEvent(new Event('change'))
    await nextTick()
    expect(line.bounds.x).toBe(10)
    expect(line.bounds.y).toBe(20)
    expect(line.bounds.width).toBe(200)
    expect(line.bounds.height).toBe(0)
  })

  it('accepts pasted hex colors with # and ignores invalid hex', async () => {
    scope.activate()
    const project = new Project(document.createElement('canvas'))
    const path = Path.rectangle({
      point: [0, 0],
      size: [20, 20],
      fillColor: '#112233'
    })
    path.selected = true
    project.commit('Draw')
    app = createApp(() => h(PropertiesPanel, { project }))
    app.mount(root)
    const hex = root.querySelector<HTMLInputElement>('input.hex')!
    hex.value = '#ff00aa'
    hex.dispatchEvent(new Event('change'))
    await nextTick()
    expect(path.fillColor!.toCss(true)).toBe('#ff00aa')
    expect(hex.value).toBe('FF00AA')
    hex.value = '0f0'
    hex.dispatchEvent(new Event('change'))
    await nextTick()
    expect(path.fillColor!.toCss(true)).toBe('#00ff00')
    expect(hex.value).toBe('00FF00')
    hex.value = 'not-hex'
    hex.dispatchEvent(new Event('change'))
    await nextTick()
    expect(path.fillColor!.toCss(true)).toBe('#00ff00')
    expect(hex.value).toBe('00FF00')
  })

  it('ignores empty numeric fields and restores their values', async () => {
    scope.activate()
    const project = new Project(document.createElement('canvas'))
    const path = Path.rectangle({
      point: [15, 25],
      size: [40, 30],
      opacity: 0.8,
      strokeColor: 'black',
      strokeWidth: 3,
      miterLimit: 8
    })
    path.selected = true
    project.commit('Draw')
    app = createApp(() => h(PropertiesPanel, { project }))
    app.mount(root)
    const inputs = [
      ...root.querySelectorAll<HTMLInputElement>('input[type="number"]')
    ]
    for (const input of inputs) {
      input.value = ''
      input.dispatchEvent(new Event('change'))
    }
    await nextTick()
    expect(path.bounds.x).toBe(15)
    expect(path.bounds.y).toBe(25)
    expect(path.bounds.width).toBe(40)
    expect(path.bounds.height).toBe(30)
    expect(path.opacity).toBe(0.8)
    expect(path.strokeWidth).toBe(3)
    expect(path.miterLimit).toBe(8)
    expect(project.history.undoLabel).toBe('Draw')
    expect(inputs.map(input => input.value)).toEqual([
      '15',
      '25',
      '40',
      '30',
      '80',
      '3',
      '8'
    ])
  })

  it('shows mixed fill and stroke for a group with differing items', () => {
    scope.activate()
    const project = new Project(document.createElement('canvas'))
    const group = new Group([
      Path.rectangle({
        point: [0, 0],
        size: [10, 10],
        fillColor: 'red',
        strokeColor: 'blue'
      }),
      Path.rectangle({
        point: [20, 0],
        size: [10, 10],
        fillColor: 'green',
        strokeColor: 'yellow'
      })
    ])
    group.selected = true
    project.commit('Group')
    app = createApp(() => h(PropertiesPanel, { project }))
    app.mount(root)
    expect(root.querySelectorAll('.swatch.mixed').length).toBe(2)
  })

  it('edits the active artboard while nothing is selected', async () => {
    scope.activate()
    const project = new Project(document.createElement('canvas'))
    const { sheets } = project
    app = createApp(() => h(PropertiesPanel, { project }))
    app.mount(root)
    const getField = (selector: string) =>
      root.querySelector<HTMLInputElement>(selector)!
    const set = async (field: HTMLInputElement, value: string) => {
      field.value = value
      field.dispatchEvent(new Event('change'))
      await nextTick()
    }
    const getSize = () => {
      const { x, y, width, height } = sheets.active.bounds
      return [x, y, width, height].join(' ')
    }
    const preset = getField('[title="Artboard preset"]')
    expect(preset.value).toBe('')
    await set(preset, 'A4')
    expect(getSize()).toBe('0 0 595 842')
    getField('[title="Swap width and height"]').click()
    await nextTick()
    expect(getSize()).toBe('0 0 842 595')
    expect(preset.value).toBe('A4')
    const [x, , width] = root.querySelectorAll<HTMLInputElement>(
      '.field input[type="number"]'
    )
    await set(x, '-20')
    await set(width, '20000')
    expect(getSize()).toBe('-20 0 16384 595')
    // Shows what came of it, also when that is what it was before:
    await set(width, '30000')
    expect(width.value).toBe('16384')
    await set(width, '')
    expect(width.value).toBe('16384')
    const name = getField('[title="Artboard name"]')
    await set(name, ' Poster ')
    expect(sheets.active.name).toBe('Poster')
    expect(name.value).toBe('Poster')
    expect(project.history.undoLabel).toBe('Rename Artboard')
    await set(name, '')
    await set(name, '')
    expect(name.value).toBe('Artboard 1')
    project.undo()
    await nextTick()
    expect(name.value).toBe('Poster')
    // The fields are those of what is selected again:
    Path.rectangle({ point: [5, 6], size: [10, 10] }).selected = true
    project.commit('Draw')
    await nextTick()
    expect(root.querySelector('[title="Artboard name"]')).toBe(null)
    expect(root.querySelector<HTMLInputElement>('.field input')!.value).toBe(
      '5'
    )
  })
})
