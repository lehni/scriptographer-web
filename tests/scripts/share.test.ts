import { describe, expect, it } from 'vitest'
import { createShareHash, readShareHash } from '../../src/scripts/share.ts'

describe('share', () => {
  it('carries a script through a link', async () => {
    const source = "// Ünïcode ✓\nPath.circle([50, 50], 20).fillColor = 'red'\n"
    const hash = await createShareHash('Red Dot.js', source)
    expect(hash).toMatch(/^#script=[\w-]+$/)
    expect(await readShareHash(hash)).toEqual({ name: 'Red Dot.js', source })
  })

  it('reads nothing from other hashes', async () => {
    expect(await readShareHash('')).toBeNull()
    expect(await readShareHash('#other')).toBeNull()
  })

  it('takes only plain file names', async () => {
    for (const name of ['../projects/Untitled', '..', 'x?.js', 'a#b.js']) {
      const hash = await createShareHash(name, '')
      expect(await readShareHash(hash)).toBeNull()
    }
  })

  it('reads nothing from a broken link', async () => {
    expect(await readShareHash('#script=broken')).toBeNull()
  })
})
