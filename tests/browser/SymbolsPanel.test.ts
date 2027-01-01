import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createApp, h, nextTick, shallowRef } from 'vue'
import type { App } from 'vue'
import { Path } from 'paper/hosted'
import { getSelection } from '../../src/project/edit.ts'
import { Project } from '../../src/project/Project.ts'
import { getSelectedSymbols, symbolType } from '../../src/project/symbols.ts'
import { scope } from '../../src/scope.ts'
import PropertiesPanel from '../../src/ui/PropertiesPanel.vue'
import SymbolsPanel from '../../src/ui/SymbolsPanel.vue'

describe('SymbolsPanel', () => {
  let app: App
  let project: Project
  const panel = shallowRef<InstanceType<typeof SymbolsPanel>>()
  const root = document.body.appendChild(document.createElement('div'))

  beforeEach(() => {
    scope.activate()
    project = new Project(document.createElement('canvas'))
    app = createApp(() => [
      h(SymbolsPanel, { ref: panel, project }),
      h(PropertiesPanel, { project })
    ])
    app.mount(root)
  })

  afterEach(() => app.unmount())

  const getRows = () => [...root.querySelectorAll('li')]
  const getTexts = () =>
    getRows().map(row =>
      [...row.querySelectorAll('.name, .count')]
        .map(({ textContent }) => textContent.trim())
        .join(' ')
    )

  function select(path: Path) {
    project.deselectAll()
    path.selected = true
    project.commit('Select')
  }

  async function add(size: number) {
    select(Path.rectangle([0, 0], [size, size]))
    panel.value!.add()
    await nextTick()
  }

  async function choose(row: number, label: string) {
    getRows()[row].dispatchEvent(
      new MouseEvent('contextmenu', { bubbles: true, cancelable: true })
    )
    // Vue passes a click on only to what was there in the millisecond before:
    await new Promise(requestAnimationFrame)
    const button = [...root.querySelectorAll('.menu button')].find(
      ({ textContent }) => textContent.trim() === label
    ) as HTMLButtonElement
    const { disabled } = button
    button.click()
    await nextTick()
    // The menu is gone with each choice:
    if (!disabled) {
      expect(root.querySelector('.menu')).toBe(null)
    }
    return !disabled
  }

  it('makes, places and deletes symbols', async () => {
    expect(panel.value!.canCreate).toBe(false)
    await add(10)
    expect(getTexts()).toEqual(['Symbol 1'])
    await choose(0, 'Place')
    expect(getTexts()).toEqual(['Symbol 2'])
    expect(getSelection(project)[0].position).toEqual(project.view!.center)
    // The one that was made is picked:
    panel.value!.remove()
    await nextTick()
    expect(getTexts()).toEqual([])
    expect(panel.value!.canDelete).toBe(false)
    expect(
      project.activeLayer.children!.map(({ className }) => className)
    ).toEqual(['Path', 'Path'])
    project.undo()
    await nextTick()
    expect(getTexts()).toEqual(['Symbol 2'])
  })

  it('renames, redefines and deletes unused ones from the menu', async () => {
    await add(10)
    const [placed] = getSelectedSymbols(project)
    // It can't hold itself:
    expect(await choose(0, 'Redefine')).toBe(false)
    root
      .querySelector('.backdrop')!
      .dispatchEvent(new PointerEvent('pointerdown'))
    await nextTick()
    await choose(0, 'Rename')
    const input = getRows()[0].querySelector('input')!
    input.value = ' Box '
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }))
    await nextTick()
    expect(getTexts()).toEqual(['Box 1'])
    expect(project.history.undoLabel).toBe('Rename Symbol')
    select(Path.rectangle([0, 0], [30, 30]))
    await nextTick()
    expect(await choose(0, 'Redefine')).toBe(true)
    expect(placed.bounds.width).toBe(31)
    expect(getTexts()).toEqual(['Box 2'])
    await add(20)
    getSelection(project)[0].remove()
    project.commit('Remove')
    await nextTick()
    expect(getTexts()).toEqual(['Box 2', 'Symbol 0'])
    await choose(0, 'Delete Unused')
    expect(getTexts()).toEqual(['Box 2'])
  })

  it('closes its menu with Escape, and keeps the selection', async () => {
    await add(10)
    getRows()[0].dispatchEvent(new MouseEvent('contextmenu'))
    await nextTick()
    let hasPassed = false
    const listen = () => (hasPassed = true)
    window.addEventListener('keydown', listen)
    document.body.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })
    )
    window.removeEventListener('keydown', listen)
    await nextTick()
    expect(root.querySelector('.menu')).toBe(null)
    expect(hasPassed).toBe(false)
  })

  it('drags the key of a symbol', async () => {
    await add(10)
    const dataTransfer = new DataTransfer()
    getRows()[0].dispatchEvent(new DragEvent('dragstart', { dataTransfer }))
    expect(dataTransfer.getData(symbolType)).toBe(
      project.definitions.symbols[0].key
    )
  })

  it('swaps and breaks the link of what is selected', async () => {
    await add(10)
    const [placed] = getSelectedSymbols(project)
    await add(40)
    const [, large] = project.definitions.symbols
    project.deselectAll()
    placed.selected = true
    project.commit('Select')
    await nextTick()
    expect(root.querySelector('.section-title')!.textContent.trim()).toBe(
      'Symbol'
    )
    // What it holds has its own style:
    expect(root.querySelector('.hex')).toBe(null)
    const field = root.querySelector<HTMLSelectElement>(
      'select[title="Symbol"]'
    )!
    expect(field.value).toBe(placed.definition.key)
    field.value = large.key!
    field.dispatchEvent(new Event('change'))
    await nextTick()
    expect(placed.definition).toBe(large)
    // With its stroke:
    expect(placed.bounds.width).toBeCloseTo(11)
    root.querySelector<HTMLButtonElement>('.break-link')!.click()
    await nextTick()
    expect(getSelection(project)[0]).toBeInstanceOf(Path)
    expect(root.querySelector('.hex')).not.toBe(null)
  })
})
