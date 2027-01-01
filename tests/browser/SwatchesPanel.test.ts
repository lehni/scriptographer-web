import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createApp, h, nextTick, shallowRef } from 'vue'
import type { App } from 'vue'
import { Path, PatternDefinition } from 'paper/hosted'
import type { Color } from 'paper/hosted'
import { Project } from '../../src/project/Project.ts'
import { scope } from '../../src/scope.ts'
import PropertiesPanel from '../../src/ui/PropertiesPanel.vue'
import StyleChips from '../../src/ui/StyleChips.vue'
import SwatchesPanel from '../../src/ui/SwatchesPanel.vue'

describe('SwatchesPanel', () => {
  let app: App
  let project: Project
  let path: Path
  const panel = shallowRef<InstanceType<typeof SwatchesPanel>>()
  const root = document.body.appendChild(document.createElement('div'))

  // Selects a path and mounts the panels:
  beforeEach(async () => {
    scope.activate()
    project = new Project(document.createElement('canvas'))
    path = Path.rectangle({
      point: [0, 0],
      size: [10, 10],
      fillColor: '#ff0000' as unknown as Color,
      strokeColor: '#00ff00' as unknown as Color
    })
    path.selected = true
    project.commit('Draw')
    app = createApp(() => [
      h(SwatchesPanel, { ref: panel, project }),
      h(StyleChips, { project }),
      h(PropertiesPanel, { project })
    ])
    app.mount(root)
    await nextTick()
  })

  afterEach(() => app.unmount())

  const query = <T extends Element = HTMLInputElement>(selector: string) =>
    root.querySelector<T>(selector)!
  const getTiles = () => [
    ...root.querySelectorAll<HTMLElement>('.tile:not(.none)')
  ]
  const getTitles = () => getTiles().map(({ title }) => title)

  async function add() {
    panel.value!.add()
    await nextTick()
  }

  async function change(selector: string, value: string, type = 'change') {
    const field = query(selector)
    field.value = value
    field.dispatchEvent(new Event(type))
    await nextTick()
  }

  async function click(element: HTMLElement, init?: MouseEventInit) {
    element.dispatchEvent(new MouseEvent('click', { bubbles: true, ...init }))
    await nextTick()
  }

  it('makes swatches of the paint in front, which X switches', async () => {
    await add()
    document.body.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'x', bubbles: true })
    )
    await add()
    expect(getTitles()).toEqual(['FF0000', '00FF00'])
    const [fill, stroke] = project.definitions.swatches
    expect(path.fillColor!.swatch).toBe(fill)
    expect(path.strokeColor!.swatch).toBe(stroke)
    expect(getTiles()[1].className).toContain('active')
  })

  it('applies with a click, with Alt to the other paint', async () => {
    await add()
    const [swatch] = project.definitions.swatches
    const [tile] = getTiles()
    await click(tile, { altKey: true })
    expect(path.strokeColor!.swatch).toBe(swatch)
    await click(query('.none'))
    expect(path.fillColor).toBe(null)
    expect(query('.none').className).toContain('active')
    await click(tile)
    expect(path.fillColor!.swatch).toBe(swatch)
  })

  it('edits and renames the swatch that it shows', async () => {
    await add()
    await change('.row input[type="color"]', '#0000ff', 'input')
    // Live, and one step at the end:
    expect(path.fillColor!.toCss(true)).toBe('#0000ff')
    await change('.row input[type="color"]', '#0000ff')
    expect(project.history.undoLabel).toBe('Edit Swatch')
    await change('input[title="Color code"]', 'nonsense')
    expect(query('input[title="Color code"]').value).toBe('0000FF')
    await change('input[title="Color code"]', '#abc')
    expect(path.fillColor!.toCss(true)).toBe('#aabbcc')
    await change('input[title="Name"]', ' Ink ')
    expect(getTitles()).toEqual(['Ink'])
    expect(project.history.undoLabel).toBe('Rename Swatch')
    // Properties shows the name, and not the code:
    expect(query('input[title="Fill color"]').value).toBe('Ink')
    project.undo()
    await nextTick()
    expect(getTitles()).toEqual(['AABBCC'])
  })

  it('tints and unlinks in Properties', async () => {
    await add()
    await change('input[title="Tint"]', '50')
    expect(path.fillColor!.tint).toBe(0.5)
    expect(path.fillColor!.toCss(true)).toBe('#ff8080')
    await click(query<HTMLElement>('.unlink'))
    expect(path.fillColor!.swatch).toBe(null)
    expect(path.fillColor!.toCss(true)).toBe('#ff8080')
    expect(query('.unlink')).toBe(null)
    await click(getTiles()[0])
    await change('input[title="Fill color"]', '00f')
    expect(path.fillColor!.swatch).toBe(null)
    expect(path.fillColor!.toCss(true)).toBe('#0000ff')
  })

  it('shows patterns, and deletes', async () => {
    await add()
    const pattern = new PatternDefinition(Path.circle([0, 0], 3))
    path.strokeColor = { pattern } as unknown as Color
    project.commit('Draw')
    await nextTick()
    expect(getTitles()).toEqual(['FF0000', 'Pattern'])
    expect(query('input[title="Stroke color"]').value).toBe('Pattern')
    panel.value!.remove()
    await nextTick()
    expect(getTitles()).toEqual(['Pattern'])
    expect(path.fillColor!.toCss(true)).toBe('#ff0000')
    // A right-click shows it without applying it:
    getTiles()[0].dispatchEvent(
      new MouseEvent('contextmenu', { bubbles: true, cancelable: true })
    )
    await nextTick()
    expect(path.fillColor!.pattern).toBeFalsy()
    expect(query<HTMLButtonElement>('.menu .danger').disabled).toBe(true)
  })
})
