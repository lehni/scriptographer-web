import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { effectScope } from 'vue'
import type { EffectScope } from 'vue'
import { useProjects } from '../../src/project/useProjects.ts'
import { BrowserStorage } from '../../src/storage/BrowserStorage.ts'
import { projectsDirectory as directory } from '../../src/storage/Storage.ts'

// Locks don't tell the tabs of a browser from several users in one page, so
// each tab is one here.

type Projects = ReturnType<typeof useProjects>

let storage: BrowserStorage
let tabs: EffectScope[]

const encoder = new TextEncoder()
const store = (name: string, content = name) =>
  storage.write(`${directory}${name}`, encoder.encode(content))
// The browser takes a moment to let a lock go:
const retry = (work: () => Promise<void>) => vi.waitFor(work)
const getStored = async () =>
  (await storage.list('project')).map(({ url }) => url.slice(directory.length))

beforeEach(() => {
  storage = new BrowserStorage(`test-${Math.random()}`)
  tabs = []
})

afterEach(() => {
  tabs.forEach(tab => tab.stop())
  history.replaceState(null, '', location.pathname + location.search)
})

function createTab({ close = async () => {} } = {}) {
  const tab = effectScope()
  tabs.push(tab)
  const projects: Projects = tab.run(() =>
    useProjects({
      storage,
      save: () => storage.write(projects.url.value, encoder.encode('saved')),
      close,
      discard() {}
    })
  )!
  return {
    ...projects,
    leave: () => tab.stop(),
    getName: () => projects.url.value.slice(directory.length),
    getContent: () => new TextDecoder().decode(projects.file.value)
  }
}

async function load(hash = '', options?: Parameters<typeof createTab>[0]) {
  history.replaceState(null, '', location.pathname + location.search + hash)
  const tab = createTab(options)
  await tab.load()
  return tab
}

it('opens the last project, or a new one where that is open', async () => {
  await store('Poster')
  await storage.setSetting('project', `${directory}Poster`)
  const first = await load()
  expect(first.getName()).toBe('Poster')
  expect(first.getContent()).toBe('Poster')
  expect(location.hash).toBe('#project=Poster')
  expect((await load()).getName()).toBe('Untitled')
  // Neither is stored yet, but both are open:
  expect((await load()).getName()).toBe('Untitled 2')
  expect(await getStored()).toEqual(['Poster'])
})

it('opens the project of the address, with any name', async () => {
  await store('100% of 2', 'content')
  const tab = await load('#project=100%25%20of%202')
  expect(tab.getName()).toBe('100% of 2')
  expect(tab.getContent()).toBe('content')
  expect(location.hash).toBe('#project=100%25%20of%202')
  // Addresses that lead nowhere open what opens without one:
  expect((await load('#project=100%')).getName()).toBe('Untitled')
})

it('waits for a project that another tab has', async () => {
  await store('Poster', 'before')
  const first = await load('#project=Poster')
  history.replaceState(null, '', '#project=Poster')
  const second = createTab()
  const loaded = second.load()
  await vi.waitFor(() =>
    expect(second.waiting.value).toBe(`${directory}Poster`)
  )
  await store('Poster', 'after')
  expect(second.file.value).toBe(undefined)
  first.leave()
  await loaded
  expect(second.waiting.value).toBe(null)
  expect(second.getContent()).toBe('after')
})

it('stays where the other project is open', async () => {
  await store('Poster')
  await store('Card')
  const first = await load('#project=Poster')
  const second = await load('#project=Card')
  await expect(second.open(`${directory}Poster`)).rejects.toThrow(
    "'Poster' is open in another tab."
  )
  expect(second.getName()).toBe('Card')
  // Once the first tab opens another one, it is free:
  await first.add(await first.suggestName(), encoder.encode('new'))
  expect(first.getName()).toBe('Untitled')
  await retry(() => second.open(`${directory}Poster`))
  expect(second.getContent()).toBe('Poster')
  await retry(() => first.open(`${directory}Card`))
  expect(first.getContent()).toBe('Card')
})

it('stays when the open project cannot be saved', async () => {
  await store('Poster')
  await store('Card')
  let isFull = true
  const tab = await load('#project=Poster', {
    async close() {
      if (isFull) {
        throw new Error('Full')
      }
    }
  })
  await expect(tab.open(`${directory}Card`)).rejects.toThrow('Full')
  expect(tab.getName()).toBe('Poster')
  expect(location.hash).toBe('#project=Poster')
  // The other one isn't kept from anyone:
  isFull = false
  await retry(() => tab.open(`${directory}Card`))
  expect(tab.getName()).toBe('Card')
})

it('renames, except to a name that is taken', async () => {
  await store('Poster')
  await store('Card')
  const tab = await load('#project=Poster')
  const other = await load()
  await expect(tab.rename('Card')).rejects.toThrow("'Card' exists.")
  await expect(tab.rename('Untitled')).rejects.toThrow('in another tab')
  await expect(tab.rename('a/b')).rejects.toThrow('slashes')
  expect(tab.getName()).toBe('Poster')
  await tab.rename('Flyer')
  expect(tab.getName()).toBe('Flyer')
  expect(location.hash).toBe('#project=Flyer')
  expect(await getStored()).toEqual(['Card', 'Flyer'])
  // The old name is free, the new one isn't:
  await retry(() => other.rename('Poster'))
  await expect(other.rename('Flyer')).rejects.toThrow('in another tab')
})

it('adds a project under a free name', async () => {
  await store('Poster')
  const tab = await load('#project=Poster')
  await tab.add('Poster', encoder.encode('added'))
  expect(tab.getName()).toBe('Poster 2')
  expect(tab.getContent()).toBe('added')
  await expect(tab.add('a/b', encoder.encode(''))).rejects.toThrow('slashes')
  await expect(tab.add('', encoder.encode(''))).rejects.toThrow('a name')
  await tab.add('Poster', encoder.encode('again'))
  expect(tab.getName()).toBe('Poster 3')
  expect(await getStored()).toEqual(['Poster', 'Poster 2', 'Poster 3'])
})

it('leaves nothing behind where it stays', async () => {
  await store('Card')
  const tab = await load('#project=Poster', {
    close: () => Promise.reject(new Error('Full'))
  })
  await expect(tab.add('New', encoder.encode('new'))).rejects.toThrow('Full')
  expect(tab.getName()).toBe('Poster')
  expect(await getStored()).toEqual(['Card'])
})

it('keeps what another tab stored under a name that seemed free', async () => {
  const tab = await load('#project=Poster')
  const list = storage.list.bind(storage)
  // Stored right after the tab looked:
  vi.spyOn(storage, 'list').mockImplementationOnce(async (...args) => {
    const entries = await list(...args)
    await store('Card', 'theirs')
    return entries
  })
  await tab.add('Card', encoder.encode('ours'))
  expect(tab.getName()).toBe('Card 2')
  expect(await getStored()).toEqual(['Card', 'Card 2'])
})

it('lets go of a project that it can not read', async () => {
  await store('Card')
  const first = await load('#project=Poster')
  vi.spyOn(storage, 'read').mockRejectedValueOnce(new Error('Broken'))
  // Deleting opens the next one:
  await expect(first.remove()).rejects.toThrow('Broken')
  const second = await load('#project=Other')
  await retry(() => second.open(`${directory}Card`))
  expect(second.getName()).toBe('Card')
})

it('deletes, and opens one that is free', async () => {
  await store('A')
  await store('B')
  await store('C')
  const first = await load('#project=A')
  const second = await load('#project=B')
  await second.remove()
  expect(second.getName()).toBe('C')
  await second.remove()
  // Not the one of the first tab:
  expect(second.getName()).toBe('Untitled')
  expect(await getStored()).toEqual(['A'])
  await first.remove()
  expect(first.getName()).toBe('Untitled 2')
})
