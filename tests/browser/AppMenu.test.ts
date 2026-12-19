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
        [
          { label: 'Group', icon: 'group', run: () => ran.push('Group') },
          {
            label: 'Ungroup',
            icon: 'ungroup',
            isEnabled: () => false,
            run: () => ran.push('Ungroup')
          }
        ]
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
    expect(getTexts('.commands button span')).toEqual(['Group', 'Ungroup'])
    // A command that doesn't apply is greyed out, and doesn't run:
    const [group, ungroup] =
      root.querySelectorAll<HTMLButtonElement>('.commands button')
    expect([group.disabled, ungroup.disabled]).toEqual([false, true])
    ungroup.click()
    expect(ran).toEqual([])
    expect(root.querySelector('.menu')).not.toBe(null)
    group.click()
    await nextTick()
    expect(ran).toEqual(['Group'])
    expect(root.querySelector('.menu')).toBe(null)
  })

  it('goes through its menus and commands with the keys', async () => {
    app = createApp(() => h(AppMenu, { menus }))
    app.mount(root)
    root.querySelector<HTMLElement>('.app')!.click()
    await nextTick()
    const press = async (key: string) => {
      const event = new KeyboardEvent('keydown', {
        key,
        bubbles: true,
        cancelable: true
      })
      document.activeElement!.dispatchEvent(event)
      await nextTick()
      await nextTick()
      return event.defaultPrevented
    }
    // The label of a menu or command, without the commands of a menu:
    const getFocused = () =>
      document.activeElement!.querySelector('span')!.textContent
    // Down from nowhere goes to the first menu, and on around:
    expect(await press('ArrowDown')).toBe(true)
    expect(getFocused()).toBe('Edit')
    await press('ArrowDown')
    await press('ArrowDown')
    expect(getFocused()).toBe('Edit')
    await press('ArrowUp')
    expect(getFocused()).toBe('Object')
    expect(getTexts('.commands button span')).toEqual(['Group', 'Ungroup'])
    // Into the commands, past those that don't apply:
    await press('ArrowRight')
    expect(getFocused()).toBe('Group')
    await press('ArrowDown')
    expect(getFocused()).toBe('Group')
    await press('ArrowLeft')
    expect(getFocused()).toBe('Object')
    await press('ArrowUp')
    await press('Enter')
    expect(getFocused()).toBe('Undo')
    // The menu leaves Enter to the focused command's button, which runs it:
    expect(await press('Enter')).toBe(false)
  })

  it('closes on Escape, which goes no further', async () => {
    app = createApp(() => h(AppMenu, { menus }))
    app.mount(root)
    root.querySelector<HTMLElement>('.app')!.click()
    await nextTick()
    const event = new KeyboardEvent('keydown', {
      key: 'Escape',
      bubbles: true,
      cancelable: true
    })
    document.body.dispatchEvent(event)
    await nextTick()
    expect(root.querySelector('.menu')).toBe(null)
    // The app's Escape deselects, unless it is taken:
    expect(event.defaultPrevented).toBe(true)
  })
})
