import { expect, it } from 'vitest'
import { createApp, h, nextTick } from 'vue'
import { Console } from '../../src/scripts/Console.ts'
import ConsolePanel from '../../src/ui/ConsolePanel.vue'

const root = document.body.appendChild(document.createElement('div'))

function mount() {
  const output = new Console()
  const app = createApp(() =>
    h(ConsolePanel, { output, style: 'height: 100px' })
  )
  app.mount(root)
  const text = root.querySelector('pre')!
  const print = async () => {
    output.echo('line\n'.repeat(20))
    await nextTick()
  }
  const isAtEnd = () => (
    text.scrollHeight - text.scrollTop - text.clientHeight < 4
  )
  return { app, text, print, isAtEnd }
}

it('follows new lines, unless it is scrolled up', async () => {
  const { app, text, print, isAtEnd } = mount()
  await print()
  expect(text.scrollTop).toBeGreaterThan(0)
  expect(isAtEnd()).toBe(true)
  text.scrollTop = 0
  text.dispatchEvent(new Event('scroll'))
  await print()
  expect(text.scrollTop).toBe(0)
  app.unmount()
})

it('takes a scroll that is told when it is gone', () => {
  const { app, text } = mount()
  const errors: unknown[] = []
  app.config.errorHandler = error => errors.push(error)
  app.unmount()
  text.dispatchEvent(new Event('scroll'))
  expect(errors).toEqual([])
})
