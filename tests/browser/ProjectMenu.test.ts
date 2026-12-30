import { afterEach, expect, it } from 'vitest'
import { createApp, h, nextTick } from 'vue'
import type { App } from 'vue'
import { BrowserStorage } from '../../src/storage/BrowserStorage.ts'
import { projectsDirectory } from '../../src/storage/Storage.ts'
import ProjectMenu from '../../src/ui/ProjectMenu.vue'

let app: App
const root = document.body.appendChild(document.createElement('div'))

afterEach(() => app.unmount())

it('closes on Escape, which goes no further', async () => {
  app = createApp(() =>
    h(ProjectMenu, {
      storage: new BrowserStorage(`test-${Math.random()}`),
      url: `${projectsDirectory}Untitled`,
      commands: []
    })
  )
  app.mount(root)
  root.querySelector<HTMLElement>('.name')!.click()
  await new Promise(resolve => setTimeout(resolve, 50))
  expect(root.querySelector('.menu')).not.toBe(null)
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

it('opens projects here, and leaves other tabs to the browser', async () => {
  const opened: string[] = []
  app = createApp(() =>
    h(ProjectMenu, {
      storage: new BrowserStorage(`test-${Math.random()}`),
      url: `${projectsDirectory}Two Cards`,
      commands: [],
      onOpen: (url: string) => opened.push(url)
    })
  )
  app.mount(root)
  const click = async (init?: MouseEventInit) => {
    root.querySelector<HTMLElement>('.name')!.click()
    await expect.poll(() => root.querySelector('.menu a')).not.toBe(null)
    const link = root.querySelector('.menu a')!
    expect(link.getAttribute('href')).toBe('#project=Two%20Cards')
    let isLeft = false
    // What isn't claimed, the browser would follow:
    root.addEventListener(
      'click',
      event => {
        isLeft = !event.defaultPrevented
        event.preventDefault()
      },
      { once: true }
    )
    link.dispatchEvent(
      new MouseEvent('click', { bubbles: true, cancelable: true, ...init })
    )
    await nextTick()
    expect(root.querySelector('.menu')).toBe(null)
    return isLeft
  }
  expect(await click({ metaKey: true })).toBe(true)
  expect(opened).toEqual([])
  expect(await click()).toBe(false)
  expect(opened).toEqual([`${projectsDirectory}Two Cards`])
})

it('lists the projects by their last change', async () => {
  const storage = new BrowserStorage(`test-${Math.random()}`)
  const store = async (name: string) => {
    await storage.write(`${projectsDirectory}${name}`, new Uint8Array())
    // For another time of change:
    await new Promise(resolve => setTimeout(resolve, 5))
  }
  await store('B')
  await store('C')
  await store('A')
  await store('C')
  app = createApp(() =>
    h(ProjectMenu, {
      storage,
      url: `${projectsDirectory}New`,
      commands: []
    })
  )
  app.mount(root)
  root.querySelector<HTMLElement>('.name')!.click()
  await expect
    .poll(() =>
      [...root.querySelectorAll('.menu a')].map(link =>
        link.textContent!.trim()
      )
    )
    .toEqual(['New', 'C', 'A', 'B'])
})
