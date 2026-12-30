import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createApp, h, nextTick, shallowRef } from 'vue'
import type { App } from 'vue'
import { Project } from '../../src/project/Project.ts'
import { scope } from '../../src/scope.ts'
import ArtboardsPanel from '../../src/ui/ArtboardsPanel.vue'

describe('ArtboardsPanel', () => {
  let app: App
  let project: Project
  let fitted: number[]
  const panel = shallowRef<InstanceType<typeof ArtboardsPanel>>()
  const root = document.body.appendChild(document.createElement('div'))

  beforeEach(() => {
    scope.activate()
    project = new Project(document.createElement('canvas'))
    fitted = []
    app = createApp(() =>
      h(ArtboardsPanel, {
        ref: panel,
        project,
        onFit: () => fitted.push(project.sheets.active.id)
      })
    )
    app.mount(root)
  })

  afterEach(() => app.unmount())

  const getRows = () => [...root.querySelectorAll('li')]

  // The rows as text, with a star at the active one:
  const getTexts = () =>
    getRows().map(
      ({ children, className }) => (
        [...children].map(({ textContent }) => textContent.trim()).join(' ') +
        (/\bactive\b/.test(className) ? '*' : '')
      )
    )

  it('adds next to the others, and deletes all but the last', async () => {
    const { sheets } = project
    sheets.set(1, { bounds: { x: 10, y: 30, width: 200, height: 100 } })
    // The rightmost one, which isn't the last:
    sheets.add({ name: 'Far', bounds: { x: 900, y: 0, width: 50, height: 50 } })
    sheets.move(2, 0)
    project.commit('Set up')
    panel.value!.add()
    await nextTick()
    expect(getTexts()).toEqual([
      '1 Far 50 × 50',
      '2 Artboard 1 200 × 100',
      '3 Artboard 3 200 × 100*'
    ])
    expect(sheets.active.bounds).toEqual({
      x: 970,
      y: 30,
      width: 200,
      height: 100
    })
    expect(project.history.undoLabel).toBe('Add Artboard')
    panel.value!.remove()
    panel.value!.remove()
    await nextTick()
    expect(getTexts()).toEqual(['1 Far 50 × 50*'])
    expect(panel.value!.canDelete).toBe(false)
    project.undo()
    await nextTick()
    expect(getTexts()).toEqual(['1 Far 50 × 50*', '2 Artboard 1 200 × 100'])
  })

  it('activates on click, fits on double-click and renames', async () => {
    panel.value!.add()
    await nextTick()
    const [first] = getRows()
    first.click()
    first.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))
    expect(fitted).toEqual([1])
    const rename = async (value: string, key: string) => {
      first
        .querySelector('.name')!
        .dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))
      await nextTick()
      const input = first.querySelector('input')!
      expect(document.activeElement).toBe(input)
      input.value = value
      input.dispatchEvent(new KeyboardEvent('keydown', { key }))
      await nextTick()
    }
    await rename(' Poster ', 'Enter')
    await rename('Not this', 'Escape')
    expect(getTexts()).toEqual([
      '1 Poster 800 × 600*', '2 Artboard 2 800 × 600'
    ])
    expect(project.history.undoLabel).toBe('Rename Artboard')
    // Renaming is not a double-click on the row:
    expect(fitted).toEqual([1])
  })

  it('drags rows to another place', async () => {
    panel.value!.add()
    panel.value!.add()
    await nextTick()
    const list = root.querySelector('ul')!
    list.style.paddingBottom = '40px'
    const fire = (
      target: Element,
      type: string,
      init?: { clientY?: number; relatedTarget?: Element }
    ) =>
      target.dispatchEvent(
        new DragEvent(type, { bubbles: true, cancelable: true, ...init })
      )
    // Where the line shows, as the row and its side:
    const getLine = async () => {
      await nextTick()
      const index = getRows().findIndex(({ className }) =>
        /drop-/.test(className)
      )
      const [side] = getRows()[index]?.className.match(/drop-\w+/) ?? []
      return side ? `${index} ${side}` : null
    }
    // Drags a row to where another has its upper or lower half, and tells
    // where the line was and what the order is then:
    const drag = async (from: number, to: number, at: number) => {
      const rows = getRows()
      const { top, height } = rows[to].getBoundingClientRect()
      const clientY = top + height * at
      // Below the last row, that is the list itself:
      const target = at > 1 ? list : rows[to]
      fire(rows[from], 'dragstart')
      fire(target, 'dragover', { clientY })
      const line = await getLine()
      fire(target, 'drop', { clientY })
      fire(rows[from], 'dragend')
      expect(await getLine()).toBe(null)
      return [line, project.sheets.list.map(({ id }) => id).join('')]
    }
    expect(await drag(0, 1, 0.75)).toEqual(['2 drop-above', '213'])
    expect(await drag(0, 2, 0.75)).toEqual(['2 drop-below', '132'])
    expect(await drag(2, 0, 0.25)).toEqual(['0 drop-above', '213'])
    expect(await drag(0, 2, 2)).toEqual(['2 drop-below', '132'])
    expect(project.history.undoLabel).toBe('Reorder Artboards')
    project.undo()
    await nextTick()
    // Around itself, it stays where it is, which is no step:
    expect(await drag(1, 0, 0.75)).toEqual([null, '213'])
    expect(await drag(1, 1, 0.75)).toEqual([null, '213'])
    expect(project.history.canRedo).toBe(true)
    // The line goes with the pointer, but not for what is in the list:
    const [first, , last] = getRows()
    const { bottom } = last.getBoundingClientRect()
    fire(first, 'dragstart')
    fire(last, 'dragover', { clientY: bottom - 1 })
    fire(last, 'dragleave', { relatedTarget: last.firstElementChild! })
    expect(await getLine()).toBe('2 drop-below')
    fire(last, 'dragleave', { relatedTarget: document.body })
    expect(await getLine()).toBe(null)
    fire(first, 'dragend')
  })
})
