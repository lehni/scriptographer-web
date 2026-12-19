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
      url: `${projectsDirectory}Untitled`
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
