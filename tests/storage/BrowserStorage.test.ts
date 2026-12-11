// IndexedDB is the browser's: Node has none, so the tests run on an
// implementation of it in memory.
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { PaperScope, Path } from 'paper/hosted'
import { Project } from '../../src/document/Project.ts'
import { parseRoot, serializeRoot } from '../../src/document/records.ts'
import { BrowserStorage } from '../../src/storage/BrowserStorage.ts'

const encoder = new TextEncoder()
const decoder = new TextDecoder()
const directory = 'scriptographer://local/scripts/'

describe('BrowserStorage', () => {
  let storage: BrowserStorage

  beforeEach(async () => {
    storage = new BrowserStorage(`test-${Math.random()}`)
  })

  it('writes, reads and removes an entry', async () => {
    const url = `${directory}Wobble.js`
    expect(await storage.read(url)).toBeNull()
    await storage.write(url, encoder.encode('print(1)'))
    expect(decoder.decode((await storage.read(url))!)).toBe('print(1)')
    await storage.write(url, encoder.encode('print(2)'))
    expect(decoder.decode((await storage.read(url))!)).toBe('print(2)')
    await storage.remove(url)
    expect(await storage.read(url)).toBeNull()
  })

  it('lists the entries of a kind, in a directory', async () => {
    const before = Date.now()
    await storage.write(`${directory}b.js`, encoder.encode(''))
    await storage.write(`${directory}a.js`, encoder.encode(''))
    await storage.write(`${directory}tools/c.js`, encoder.encode(''))
    await storage.write(
      'scriptographer://local/documents/Untitled',
      encoder.encode('')
    )
    const scripts = await storage.list('script')
    expect(scripts.map(({ url }) => url)).toEqual([
      `${directory}a.js`,
      `${directory}b.js`,
      `${directory}tools/c.js`
    ])
    expect(scripts[0].owner).toBe('local')
    expect(scripts[0].modified).toBeGreaterThanOrEqual(before)
    expect(
      (await storage.list('script', `${directory}tools/`)).map(({ url }) => url)
    ).toEqual([`${directory}tools/c.js`])
    expect((await storage.list('document')).length).toBe(1)
  })

  it('renames an entry', async () => {
    await storage.write(`${directory}a.js`, encoder.encode('print(1)'))
    await storage.rename(`${directory}a.js`, `${directory}b.js`)
    expect(await storage.read(`${directory}a.js`)).toBeNull()
    expect(decoder.decode((await storage.read(`${directory}b.js`))!)).toBe(
      'print(1)'
    )
  })

  it('refuses a URL that is neither a script nor a document', async () => {
    await expect(
      storage.write('scriptographer://local/other/a', encoder.encode(''))
    ).rejects.toThrow("Invalid URL: 'scriptographer://local/other/a'.")
  })

  it('keeps settings', async () => {
    expect(await storage.getSetting('startup')).toBeUndefined()
    await storage.setSetting('startup', [`${directory}a.js`])
    expect(await storage.getSetting('startup')).toEqual([`${directory}a.js`])
  })

  it('keeps a document as its root', async () => {
    new PaperScope().activate()
    const project = new Project()
    const path = new Path({
      segments: [[0, 0], [100, 0], [100, 50]],
      name: 'triangle',
      fillColor: 'red'
    })
    project.commit('Draw')
    const { root } = project
    expect(parseRoot(serializeRoot(root))).toEqual(root)
    const url = 'scriptographer://local/documents/Untitled'
    await storage.write(url, serializeRoot(root))
    new PaperScope().activate()
    const loaded = new Project(parseRoot((await storage.read(url))!))
    const copy = loaded.activeLayer.firstChild as Path
    expect(copy.key).toBe(path.key)
    expect(copy.name).toBe('triangle')
    expect(copy.fillColor!.toCSS(true)).toBe('#ff0000')
    expect(copy.segments.length).toBe(3)
  })
})
