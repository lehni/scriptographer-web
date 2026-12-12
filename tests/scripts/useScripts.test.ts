// IndexedDB is the browser's: Node has none, so the tests run on an
// implementation of it in memory.
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { useScripts } from '../../src/scripts/useScripts.ts'
import { BrowserStorage } from '../../src/storage/BrowserStorage.ts'

const directory = 'scriptographer://local/scripts/'
const decoder = new TextDecoder()
const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))

describe('useScripts', () => {
  let storage: BrowserStorage

  async function readStored(url: string) {
    const bytes = await storage.read(url)
    return bytes && decoder.decode(bytes)
  }

  beforeEach(() => {
    storage = new BrowserStorage(`test-${Math.random()}`)
  })

  it('loads the scripts of the storage', async () => {
    await storage.write(`${directory}b.js`, new TextEncoder().encode('b'))
    await storage.write(`${directory}a.js`, new TextEncoder().encode('a'))
    const scripts = useScripts(storage)
    await scripts.load()
    expect(scripts.urls.value).toEqual([`${directory}a.js`, `${directory}b.js`])
    expect(scripts.read(`${directory}b.js`)).toBe('b')
  })

  it('creates scripts with free names', async () => {
    const scripts = useScripts(storage)
    await scripts.load()
    expect(scripts.create()).toBe(`${directory}Untitled.js`)
    expect(scripts.create()).toBe(`${directory}Untitled 2.js`)
    expect(scripts.urls.value.length).toBe(2)
  })

  it('reads what was written at once, and saves it 500 ms later', async () => {
    const scripts = useScripts(storage)
    await scripts.load()
    const url = scripts.create()
    scripts.write(url, 'print(1)')
    expect(scripts.read(url)).toBe('print(1)')
    await wait(300)
    scripts.write(url, 'print(2)')
    await wait(300)
    expect(await readStored(url)).toBe('')
    await wait(300)
    expect(await readStored(url)).toBe('print(2)')
  })

  it('renames a script, and refuses a taken name', async () => {
    const scripts = useScripts(storage)
    await scripts.load()
    const url = scripts.create()
    scripts.write(url, 'print(1)')
    const other = scripts.create()
    const renamed = scripts.rename(url, 'Wobble')
    expect(renamed).toBe(`${directory}Wobble.js`)
    expect(scripts.read(renamed)).toBe('print(1)')
    expect(scripts.urls.value).not.toContain(url)
    expect(() => scripts.rename(other, 'Wobble.js')).toThrow(
      "Unable to rename: 'Wobble.js' exists."
    )
    await scripts.flush()
    expect(await readStored(renamed)).toBe('print(1)')
    expect(await readStored(url)).toBeNull()
  })

  it('removes a script', async () => {
    const scripts = useScripts(storage)
    await scripts.load()
    const url = scripts.create()
    await scripts.flush()
    scripts.remove(url)
    expect(scripts.urls.value).toEqual([])
    await scripts.flush()
    expect(await readStored(url)).toBeNull()
  })

  it('adds the given scripts that are missing', async () => {
    await storage.write(`${directory}a.js`, new TextEncoder().encode('mine'))
    const scripts = useScripts(storage)
    await scripts.load()
    expect(scripts.add({ 'a.js': 'theirs', 'b.js': 'b' })).toEqual([
      `${directory}b.js`
    ])
    expect(scripts.read(`${directory}a.js`)).toBe('mine')
    await scripts.flush()
    expect(await readStored(`${directory}b.js`)).toBe('b')
  })

  it('runs the given scripts at startup until marked otherwise', async () => {
    const scripts = useScripts(storage)
    await scripts.load({ 'a.js': '', 'b.js': '', 'c.js': '' }, ['b.js', 'a.js'])
    expect(scripts.startup.value).toEqual([
      `${directory}b.js`,
      `${directory}a.js`
    ])
    scripts.setStartup(`${directory}b.js`, false)
    scripts.setStartup(`${directory}c.js`, true)
    await scripts.flush()
    const again = useScripts(storage)
    await again.load({}, ['b.js'])
    expect(again.startup.value).toEqual([
      `${directory}a.js`,
      `${directory}c.js`
    ])
  })

  it('keeps the startup mark of renamed scripts, and drops removed ones', async () => {
    const scripts = useScripts(storage)
    await scripts.load({ 'a.js': '', 'b.js': '' }, ['a.js', 'b.js'])
    const renamed = scripts.rename(`${directory}a.js`, 'Wobble')
    scripts.remove(`${directory}b.js`)
    expect(scripts.startup.value).toEqual([renamed])
  })

  it('adds the given scripts when the storage has none', async () => {
    const scripts = useScripts(storage)
    await scripts.load({ 'Circles.js': 'Path.circle([0, 0], 10)' })
    expect(scripts.read(`${directory}Circles.js`)).toBe(
      'Path.circle([0, 0], 10)'
    )
    await scripts.flush()
    const again = useScripts(storage)
    await again.load({ 'Other.js': '' })
    expect(again.urls.value).toEqual([`${directory}Circles.js`])
  })
})
