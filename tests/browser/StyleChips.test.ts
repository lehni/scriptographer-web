import { afterEach, describe, expect, it } from 'vitest'
import { createApp, h, nextTick } from 'vue'
import type { App } from 'vue'
import { Color, Group, Path } from 'paper/hosted'
import { Project } from '../../src/project/Project.ts'
import { scope } from '../../src/scope.ts'
import StyleChips from '../../src/ui/StyleChips.vue'
import '../../src/theme/theme.css'
import '../../src/theme/wireframe.css'

describe('StyleChips', () => {
  let app: App
  const root = document.body.appendChild(document.createElement('div'))
  root.id = 'app'

  afterEach(() => app.unmount())

  function mount(project: Project) {
    app = createApp(() => h(StyleChips, { project }))
    app.mount(root)
  }

  function press(key: string, options: KeyboardEventInit = {}) {
    window.dispatchEvent(
      new KeyboardEvent('keydown', {
        key,
        bubbles: true,
        cancelable: true,
        ...options
      })
    )
  }

  it('shows a mark for none and a tooltip that fits the selection', async () => {
    scope.activate()
    const project = new Project(document.createElement('canvas'))
    const path = Path.rectangle({
      point: [0, 0],
      size: [10, 10],
      fillColor: null,
      strokeColor: 'red'
    })
    project.commit('Draw')
    mount(project)
    const button = root.querySelector<HTMLButtonElement>('.style-chips')!
    const fill = root.querySelector<HTMLElement>('.fill')!
    const stroke = root.querySelector<HTMLElement>('.stroke')!
    expect(button.title).toBe('The style of new items')
    expect(fill.classList.contains('none')).toBe(false)
    expect(stroke.classList.contains('none')).toBe(false)
    path.selected = true
    project.commit('Select')
    await nextTick()
    expect(button.title).toBe('The style of the selection')
    expect(fill.classList.contains('none')).toBe(true)
    expect(stroke.classList.contains('none')).toBe(false)
    expect(getComputedStyle(fill, '::after').backgroundImage).toContain(
      'linear-gradient'
    )
  })

  it('handles X, Shift+X, D and / shortcuts on selection and new-item style', async () => {
    scope.activate()
    const project = new Project(document.createElement('canvas'))
    const path = Path.rectangle({
      point: [0, 0],
      size: [10, 10],
      fillColor: 'red',
      strokeColor: 'blue',
      strokeWidth: 4
    })
    path.selected = true
    project.commit('Draw')
    mount(project)
    const fill = root.querySelector<HTMLElement>('.fill')!
    const stroke = root.querySelector<HTMLElement>('.stroke')!
    expect(fill.classList.contains('active')).toBe(true)
    // Shift+X swaps fill and stroke in one undo step:
    press('X', { shiftKey: true })
    await nextTick()
    expect(path.fillColor!.toCss(true)).toBe('#0000ff')
    expect(path.strokeColor!.toCss(true)).toBe('#ff0000')
    project.undo()
    await nextTick()
    expect(path.fillColor!.toCss(true)).toBe('#ff0000')
    expect(path.strokeColor!.toCss(true)).toBe('#0000ff')
    // X switches to stroke, / clears the active paint (stroke):
    press('x')
    await nextTick()
    expect(stroke.classList.contains('active')).toBe(true)
    press('/')
    await nextTick()
    expect(path.strokeColor).toBe(null)
    expect(stroke.classList.contains('none')).toBe(true)
    // D restores default white fill, black 1pt stroke:
    press('d')
    await nextTick()
    expect(path.fillColor!.toCss(true)).toBe('#ffffff')
    expect(path.strokeColor!.toCss(true)).toBe('#000000')
    expect(path.strokeWidth).toBe(1)
    // Works on new-item style too when nothing is selected:
    path.selected = false
    project.commit('Deselect')
    await nextTick()
    press('x')
    press('/')
    await nextTick()
    expect(project.currentStyle.fillColor).toBe(null)
    expect(fill.classList.contains('none')).toBe(true)
  })

  it('shows alpha and gradients on fill and stroke chips', async () => {
    scope.activate()
    const project = new Project(document.createElement('canvas'))
    const path = Path.rectangle({
      point: [0, 0],
      size: [10, 10],
      fillColor: new Color(1, 0, 0, 0.5),
      strokeColor: {
        gradient: { stops: ['yellow', 'blue'] },
        origin: [0, 0],
        destination: [10, 0]
      } as unknown as Color
    })
    path.selected = true
    project.commit('Draw')
    mount(project)
    const fill = root.querySelector<HTMLElement>('.fill')!
    const stroke = root.querySelector<HTMLElement>('.stroke')!
    expect(getComputedStyle(fill).backgroundImage).toContain(
      'rgba(255, 0, 0, 0.5)'
    )
    expect(getComputedStyle(fill).backgroundImage).toContain(
      'repeating-conic-gradient'
    )
    expect(getComputedStyle(stroke).backgroundImage).toContain(
      'linear-gradient'
    )
    path.strokeColor = {
      gradient: { stops: [['red', 0], ['blue', 1]], radial: true },
      origin: [5, 5],
      destination: [10, 5]
    } as unknown as Color
    project.commit('Radial')
    await nextTick()
    expect(getComputedStyle(stroke).backgroundImage).toContain(
      'radial-gradient'
    )
  })

  it('swaps each item in a mixed group on its own and ignores prevented keys', async () => {
    scope.activate()
    const project = new Project(document.createElement('canvas'))
    const a = Path.rectangle({
      point: [0, 0],
      size: [10, 10],
      fillColor: 'red',
      strokeColor: 'blue'
    })
    const b = Path.rectangle({
      point: [20, 0],
      size: [10, 10],
      fillColor: 'green',
      strokeColor: 'yellow'
    })
    const group = new Group([a, b])
    group.selected = true
    project.commit('Group')
    mount(project)
    const fill = root.querySelector<HTMLElement>('.fill')!
    const stroke = root.querySelector<HTMLElement>('.stroke')!
    expect(fill.classList.contains('mixed')).toBe(true)
    expect(stroke.classList.contains('mixed')).toBe(true)
    expect(fill.classList.contains('none')).toBe(false)
    expect(stroke.classList.contains('none')).toBe(false)
    // Shift+X swaps each child individually:
    press('X', { shiftKey: true })
    await nextTick()
    expect(a.fillColor!.toCss(true)).toBe('#0000ff')
    expect(a.strokeColor!.toCss(true)).toBe('#ff0000')
    expect(b.fillColor!.toCss(true)).toBe('#ffff00')
    expect(b.strokeColor!.toCss(true)).toBe('#008000')
    project.undo()
    await nextTick()
    expect(a.fillColor!.toCss(true)).toBe('#ff0000')
    expect(b.fillColor!.toCss(true)).toBe('#008000')
    // A key already claimed by a tool handler is ignored:
    const claimed = new KeyboardEvent('keydown', {
      key: 'd',
      bubbles: true,
      cancelable: true
    })
    claimed.preventDefault()
    window.dispatchEvent(claimed)
    await nextTick()
    expect(a.fillColor!.toCss(true)).toBe('#ff0000')
    expect(b.fillColor!.toCss(true)).toBe('#008000')
  })
})
