import { afterEach, describe, expect, it } from 'vitest'
import { createApp, h, nextTick } from 'vue'
import type { App } from 'vue'
import AppMenu from '../../src/ui/AppMenu.vue'
import type { Menu } from '../../src/ui/AppMenu.vue'

describe('AppMenu', () => {
  let app: App
  const root = document.body.appendChild(document.createElement('div'))
  const ran: string[] = []
  const menus: Menu[] = [
    {
      title: 'Edit',
      groups: [
        [
          {
            label: 'Undo',
            icon: 'undo',
            keys: '⌘Z',
            run: () => ran.push('Undo')
          }
        ],
        [{ label: 'Delete', icon: 'delete', run: () => ran.push('Delete') }]
      ]
    },
    {
      title: 'Object',
      groups: [
        [{ label: 'Group', icon: 'group', run: () => ran.push('Group') }]
      ]
    }
  ]

  const getTexts = (selector: string) =>
    [...root.querySelectorAll(selector)].map(element =>
      element.textContent!.trim()
    )

  async function hover(title: string) {
    const row = [...root.querySelectorAll('.menu > .row')].find(
      row => row.textContent!.trim() === title
    )!
    row.dispatchEvent(new PointerEvent('pointerenter'))
    await nextTick()
  }

  afterEach(() => app.unmount())

  it('shows its menus, and the commands of the one that is pointed at', async () => {
    app = createApp(() => h(AppMenu, { menus }))
    app.mount(root)
    expect(root.querySelector('.menu')).toBe(null)
    root.querySelector<HTMLElement>('.app')!.click()
    await nextTick()
    expect(getTexts('.menu > .row')).toEqual(['Edit', 'Object'])
    expect(root.querySelector('.commands')).toBe(null)
    await hover('Edit')
    expect(getTexts('.commands button span')).toEqual(['Undo', 'Delete'])
    expect(getTexts('.commands kbd')).toEqual(['⌘Z'])
    expect(root.querySelectorAll('.commands hr').length).toBe(1)
    await hover('Object')
    expect(getTexts('.commands button span')).toEqual(['Group'])
    root.querySelector<HTMLElement>('.commands button')!.click()
    await nextTick()
    expect(ran).toEqual(['Group'])
    expect(root.querySelector('.menu')).toBe(null)
  })
})
