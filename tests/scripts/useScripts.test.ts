// IndexedDB is the browser's: Node has none, so the tests run on an
// implementation of it in memory.
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { isBuiltIn, useScripts } from '../../src/scripts/useScripts.ts'
import { BrowserStorage } from '../../src/storage/BrowserStorage.ts'

const directory = 'scriptographer://local/scripts/'
const builtInDirectory = 'scriptographer://app/scripts/'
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

  it('runs the scripts marked for it at startup', async () => {
    const scripts = useScripts(storage)
    await scripts.load({ 'a.js': '', 'b.js': '', 'c.js': '' })
    expect(scripts.startup.value).toEqual([])
    scripts.setStartup(`${directory}b.js`, true)
    scripts.setStartup(`${directory}c.js`, true)
    scripts.setStartup(`${directory}b.js`, false)
    await scripts.flush()
    const again = useScripts(storage)
    await again.load()
    expect(again.startup.value).toEqual([`${directory}c.js`])
  })

  it('keeps the startup mark of renamed scripts, and drops removed ones', async () => {
    const scripts = useScripts(storage)
    await scripts.load({ 'a.js': '', 'b.js': '' })
    scripts.setStartup(`${directory}a.js`, true)
    scripts.setStartup(`${directory}b.js`, true)
    const renamed = scripts.rename(`${directory}a.js`, 'Wobble')
    scripts.remove(`${directory}b.js`)
    expect(scripts.startup.value).toEqual([renamed])
  })

  it('adds the examples, and new ones later', async () => {
    const scripts = useScripts(storage)
    await scripts.load({ 'Circles.js': 'one' })
    expect(scripts.read(`${directory}Circles.js`)).toBe('one')
    await scripts.flush()
    const again = useScripts(storage)
    await again.load({ 'Circles.js': 'one', 'Other.js': 'two' })
    expect(again.urls.value).toEqual([
      `${directory}Circles.js`,
      `${directory}Other.js`
    ])
  })

  it('updates the examples that the person did not change', async () => {
    const scripts = useScripts(storage)
    await scripts.load({ 'a.js': 'a1', 'b.js': 'b1', 'c.js': 'c1' })
    scripts.write(`${directory}b.js`, 'mine')
    scripts.remove(`${directory}c.js`)
    await scripts.flush()
    const again = useScripts(storage)
    await again.load({ 'a.js': 'a2', 'b.js': 'b2', 'c.js': 'c2' })
    expect(again.read(`${directory}a.js`)).toBe('a2')
    expect(again.read(`${directory}b.js`)).toBe('mine')
    expect(again.read(`${directory}c.js`)).toBeNull()
    await again.flush()
    expect(await readStored(`${directory}a.js`)).toBe('a2')
    // And again from there:
    const third = useScripts(storage)
    await third.load({ 'a.js': 'a3', 'b.js': 'b3', 'c.js': 'c3' })
    expect(third.read(`${directory}a.js`)).toBe('a3')
    expect(third.urls.value).toEqual([`${directory}a.js`, `${directory}b.js`])
  })

  it('reads built-in scripts without storing or listing them', async () => {
    const scripts = useScripts(storage, { 'Select.js': 'select' })
    await scripts.load()
    expect(scripts.builtIn).toEqual([`${builtInDirectory}Select.js`])
    expect(scripts.read(`${builtInDirectory}Select.js`)).toBe('select')
    expect(scripts.urls.value).toEqual([])
    expect(isBuiltIn(scripts.builtIn[0])).toBe(true)
    await scripts.flush()
    expect(await storage.list('script')).toEqual([])
  })

  it('duplicates a built-in script as one of the person, once', async () => {
    const scripts = useScripts(storage, { 'Select.js': 'select' })
    await scripts.load()
    const url = scripts.duplicate(scripts.builtIn[0])
    expect(url).toBe(`${directory}Select.js`)
    expect(scripts.read(url)).toBe('select')
    scripts.write(url, 'mine')
    expect(scripts.duplicate(scripts.builtIn[0])).toBe(url)
    expect(scripts.read(url)).toBe('mine')
  })

  it('leaves the scripts of an older storage, but not at startup where built in', async () => {
    const encoder = new TextEncoder()
    await storage.write(`${directory}Select.js`, encoder.encode('old'))
    await storage.write(`${directory}Wave.js`, encoder.encode('old wave'))
    await storage.write(`${directory}Mine.js`, encoder.encode('mine'))
    await storage.setSetting('startup', [
      `${directory}Select.js`,
      `${directory}Mine.js`
    ])
    const scripts = useScripts(storage, { 'Select.js': 'select' })
    await scripts.load({ 'Wave.js': 'wave', 'Tree.js': 'tree' })
    expect(scripts.read(`${directory}Select.js`)).toBe('old')
    expect(scripts.read(`${directory}Wave.js`)).toBe('old wave')
    expect(scripts.read(`${directory}Tree.js`)).toBeNull()
    expect(scripts.startup.value).toEqual([`${directory}Mine.js`])
  })

  it('keeps what happens here while it reads what another tab did', async () => {
    const name = `test-${Math.random()}`
    storage = new BrowserStorage(name)
    const scripts = useScripts(storage)
    await scripts.load()
    const url = scripts.create()
    scripts.write(url, 'before')
    await scripts.flush()
    // Saved here while the other tab's change is read:
    let finishRead = () => {}
    const { read } = storage
    storage.read = async url => {
      const bytes = await read.call(storage, url)
      await new Promise<void>(resolve => (finishRead = () => resolve()))
      return bytes
    }
    const other = new BrowserStorage(name)
    await other.write(url, new TextEncoder().encode('there'))
    await wait(50)
    scripts.write(url, 'here')
    await scripts.flush()
    finishRead()
    await wait(0)
    expect(scripts.read(url)).toBe('here')
    // Deleted here meanwhile, it doesn't come back:
    await other.write(url, new TextEncoder().encode('there'))
    await wait(50)
    scripts.remove(url)
    finishRead()
    await wait(0)
    expect(scripts.urls.value).toEqual([])
  })

  it('follows what other tabs do with scripts', async () => {
    const name = `test-${Math.random()}`
    storage = new BrowserStorage(name)
    const here = useScripts(storage)
    await here.load()
    const there = useScripts(new BrowserStorage(name))
    await there.load()
    const url = there.create()
    await expect.poll(() => here.urls.value).toEqual([url])
    there.write(url, 'print(1)')
    await there.flush()
    await expect.poll(() => here.read(url)).toBe('print(1)')
    there.setStartup(url, true)
    await expect.poll(() => here.startup.value).toEqual([url])
    // Both find free names:
    expect(here.create()).toBe(`${directory}Untitled 2.js`)
    // What is typed here isn't lost to what is saved there:
    here.write(url, 'here')
    there.write(url, 'there')
    await there.flush()
    await wait(100)
    expect(here.read(url)).toBe('here')
    await here.flush()
    await expect.poll(() => there.read(url)).toBe('here')
    const renamed = there.rename(url, 'Wobble')
    await expect
      .poll(() => here.urls.value)
      .toEqual([`${directory}Untitled 2.js`, renamed])
    await expect.poll(() => here.startup.value).toEqual([renamed])
    there.remove(renamed)
    await expect
      .poll(() => here.urls.value)
      .toEqual([`${directory}Untitled 2.js`])
  })
})
