import { afterEach, expect, it } from 'vitest'
import { createApp, nextTick } from 'vue'
import type { App as VueApp } from 'vue'
import App from '../../src/App.vue'
import { BrowserStorage } from '../../src/storage/BrowserStorage.ts'
import '../../src/theme/theme.css'
import '../../src/theme/wireframe.css'

let app: VueApp | null = null

afterEach(() => {
  app?.unmount()
  app = null
  document.body.replaceChildren()
})

const waitFor = async (check: () => boolean) => {
  for (let i = 0; i < 200 && !check(); i++) {
    await new Promise(resolve => setTimeout(resolve, 25))
  }
  expect(check()).toBe(true)
}

const getInput = () =>
  document.querySelector<HTMLTextAreaElement>('.console-panel textarea')

// What the person types in the console runs as console code, as a step. How
// long it takes to load depends on the browser, so wait for what it does:
async function evaluate(code: string, isDone: () => boolean) {
  const input = getInput()!
  input.value = code
  input.dispatchEvent(new Event('input'))
  input.dispatchEvent(
    new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })
  )
  await waitFor(isDone)
}

const pressKey = (key: string) =>
  document.body.dispatchEvent(
    new KeyboardEvent('keydown', {
      key,
      code: `Key${key.toUpperCase()}`,
      metaKey: true,
      bubbles: true,
      cancelable: true
    })
  )

const getNames = () =>
  [...document.querySelectorAll('.layers-panel li.item .name')].map(name =>
    name.textContent!.trim()
  )

const getOutput = () =>
  document.querySelector('.console-panel pre')!.textContent!

const getProjectName = () =>
  document.querySelector('.project-menu .name')!.textContent!.trim()
const chooseInProjects = async (label: string) => {
  document.querySelector<HTMLElement>('.project-menu .name')!.click()
  const getButton = () =>
    [
      ...document.querySelectorAll<HTMLElement>('.project-menu .menu button')
    ].find(button => button.textContent!.includes(label))
  await waitFor(() => !!getButton())
  getButton()!.click()
}

async function mount() {
  const element = document.createElement('div')
  element.id = 'app'
  document.body.append(element)
  app = createApp(App)
  app.mount(element)
  // The tools are scripts, which run once the core is loaded:
  await waitFor(() => !!document.querySelector('button[title="Select (V)"]'))
}

it('undoes the last step while a script animates', async () => {
  await mount()
  // Run an animating script, through the command palette:
  pressKey('k')
  await waitFor(() => !!document.querySelector('.command-palette input'))
  const search = document.querySelector<HTMLInputElement>(
    '.command-palette input'
  )!
  search.value = 'Run Wave.js'
  search.dispatchEvent(new Event('input'))
  await nextTick()
  search.dispatchEvent(
    new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })
  )
  await new Promise(resolve => setTimeout(resolve, 500))
  await evaluate("new Path.Rectangle({ size: [20, 20], name: 'added' })", () =>
    getNames().includes('added')
  )
  // Undo needs no step of what the animation did since:
  pressKey('z')
  await evaluate('print(project.activeLayer.children.length)', () =>
    /\n\d+\n$/.test(getOutput())
  )
  expect(getOutput()).toMatch(/\n1\n$/)
})

it.each([
  ['a tab', []],
  ['hidden', ['layers']]
])('adds the artboards to stored panels as %s', async (_, hidden) => {
  const storage = new BrowserStorage()
  const stored = await storage.getSetting('layout')
  const createStack = (panel: string) => ({
    panels: [panel],
    active: panel,
    size: 1
  })
  await storage.setSetting('layout', {
    sides: {
      left: { size: 300, stacks: ['scripts', 'editor'].map(createStack) },
      right: { size: 264, stacks: ['layers', 'properties'].map(createStack) },
      bottom: { size: 200, stacks: [createStack('console')] }
    },
    floating: [],
    hidden
  })
  await mount()
  const getTab = (title: string) =>
    [...document.querySelectorAll<HTMLElement>('header.tabs button')].find(
      ({ textContent }) => textContent!.trim() === title
    )!
  if (hidden.length) {
    expect(getTab('Properties')).toBeTruthy()
    expect(getTab('Artboards')).toBe(undefined)
  } else {
    expect(getTab('Layers').parentElement).toBe(
      getTab('Artboards').parentElement
    )
    expect(getTab('Layers').className).toContain('active')
    getTab('Artboards').click()
    await waitFor(() => !!document.querySelector('.artboards-panel'))
    const getRows = () =>
      document.querySelectorAll('.artboards-panel li').length
    const count = getRows()
    document.querySelector<HTMLElement>('[title="New artboard"]')!.click()
    await waitFor(() => getRows() === count + 1)
    document
      .querySelector<HTMLElement>('[title="Delete the active artboard"]')!
      .click()
    await waitFor(() => getRows() === count)
  }
  app!.unmount()
  app = null
  // The app stores the layout a little after it changed:
  await new Promise(resolve => setTimeout(resolve, 400))
  await storage.setSetting('layout', stored)
})

it('saves the project as the page goes', async () => {
  await mount()
  await evaluate(
    "new Path.Rectangle({ size: [20, 20], name: 'leaving' })",
    () => getNames().includes('leaving')
  )
  // Before the save that waits after each step:
  window.dispatchEvent(new Event('beforeunload'))
  const storage = new BrowserStorage()
  const url = (await storage.getSetting('project')) as string
  const bytes = await storage.read(url)
  expect(new TextDecoder().decode(bytes!)).toContain('leaving')
})

it('tells when the project is saved, and when it could not be', async () => {
  await mount()
  expect(document.title).toMatch(/^Untitled.* – Scriptographer$/)
  expect(location.hash).toMatch(/^#project=Untitled/)
  pressKey('s')
  await waitFor(() => !!document.querySelector('.saved'))
  const { write } = BrowserStorage.prototype
  // The browser's storage can't be filled up in a test:
  BrowserStorage.prototype.write = async () => {
    throw new Error('Full')
  }
  const leave = () => {
    const event = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(event)
    return event.defaultPrevented
  }
  expect(leave()).toBe(false)
  try {
    pressKey('s')
    await waitFor(() => !!document.querySelector('.unsaved'))
    expect(leave()).toBe(true)
  } finally {
    BrowserStorage.prototype.write = write
  }
  document.querySelector<HTMLElement>('.unsaved')!.click()
  await waitFor(() => !!document.querySelector('.saved'))
  expect(leave()).toBe(false)
})

it('saves a project as a file, and opens it again', async () => {
  await mount()
  await evaluate("new Path.Rectangle({ size: [20, 20], name: 'kept' })", () =>
    getNames().includes('kept')
  )
  // What the browser would download:
  const name = getProjectName()
  const downloads: { name: string; blob: Promise<Blob> }[] = []
  const { click } = HTMLAnchorElement.prototype
  HTMLAnchorElement.prototype.click = function () {
    downloads.push({
      name: this.download,
      blob: fetch(this.href).then(response => response.blob())
    })
  }
  try {
    await chooseInProjects('Save as File')
  } finally {
    HTMLAnchorElement.prototype.click = click
  }
  expect(downloads.length).toBe(1)
  expect(downloads[0].name).toBe(`${name}.scriptographer`)
  const blob = await downloads[0].blob
  const drop = (blob: Blob, name: string) => {
    const dataTransfer = new DataTransfer()
    dataTransfer.items.add(new File([blob], name))
    window.dispatchEvent(new DragEvent('drop', { dataTransfer }))
  }
  drop(blob, 'Dropped.scriptographer')
  await waitFor(() => getProjectName().startsWith('Dropped'))
  await waitFor(() => getNames().includes('kept'))
  const dropped = getProjectName()
  await chooseInProjects('Duplicate Project')
  await waitFor(() => getProjectName().startsWith(`${dropped} copy`))
  await waitFor(() => getNames().includes('kept'))
  // One that is no project says so, and leaves what is open:
  const { alert } = window
  const messages: string[] = []
  window.alert = message => messages.push(message)
  try {
    drop(new Blob(['{}']), 'Broken.scriptographer')
    await waitFor(() => messages.length > 0)
  } finally {
    window.alert = alert
  }
  expect(messages).toEqual([
    "Unable to open 'Broken.scriptographer'. It isn't a Scriptographer project."
  ])
  expect(getProjectName()).toMatch(/copy/)
})

it('creates a project with a name and size', async () => {
  const press = (key: string) =>
    document.activeElement!.dispatchEvent(
      new KeyboardEvent('keydown', { key, metaKey: true, bubbles: true })
    )
  const create = async (fill: (form: HTMLFormElement) => void) => {
    await chooseInProjects('New Project')
    await waitFor(() => !!document.querySelector('form.dialog'))
    const form = document.querySelector<HTMLFormElement>('form.dialog')!
    fill(form)
    await nextTick()
    form.requestSubmit()
  }
  const set = (field: Element, value: string) => {
    ;(field as HTMLInputElement).value = value
    field.dispatchEvent(new Event('input'))
    field.dispatchEvent(new Event('change'))
  }
  const getSize = () =>
    ['W', 'H'].map(letter => {
      const label = [
        ...document.querySelectorAll('.properties-panel .field')
      ].find(field => field.textContent!.trim() === letter)
      return label?.querySelector('input')!.value
    })
  await mount()
  const name = `Card ${Math.random()}`
  await create(form => {
    const [nameField, width] = form.querySelectorAll('input')
    expect(document.activeElement).toBe(nameField)
    // The keys of the app leave the dialog alone:
    press('s')
    press('k')
    expect(document.activeElement).toBe(nameField)
    expect(nameField.value).toMatch(/^Untitled/)
    set(form.querySelector('select')!, 'A4')
    expect(form.checkValidity()).toBe(true)
    set(width, '0')
    expect(form.checkValidity()).toBe(false)
    set(form.querySelector('select')!, 'A5')
    set(nameField, name)
  })
  expect(document.querySelector('.command-palette')).toBe(null)
  await waitFor(() => getProjectName() === name)
  await waitFor(() => getSize().join() === '420,595')
  // It is there at once, with its size, also after the page loads again:
  app!.unmount()
  await mount()
  expect(getProjectName()).toBe(name)
  await waitFor(() => getSize().join() === '420,595')
  // The next one starts with that size:
  await create(form => {
    const [, width, height] = form.querySelectorAll('input')
    expect([width.value, height.value]).toEqual(['420', '595'])
    form.querySelector<HTMLElement>('[title^="Swap"]')!.click()
  })
  await waitFor(() => getSize().join() === '595,420')
})
