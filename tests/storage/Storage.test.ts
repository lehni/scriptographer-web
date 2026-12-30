import { describe, expect, it } from 'vitest'
import { getFreeURL } from '../../src/storage/Storage.ts'

describe('getFreeURL()', () => {
  const taken = new Set([
    'a/Untitled',
    'a/Untitled 2',
    'a/Untitled.js',
    'a/Poster 1.5'
  ])
  const isTaken = (url: string) => taken.has(url)

  it('numbers a taken name, before its extension', () => {
    expect(getFreeURL('a/', 'Untitled', isTaken)).toBe('a/Untitled 3')
    expect(getFreeURL('a/', 'Untitled.js', isTaken)).toBe('a/Untitled 2.js')
    expect(getFreeURL('a/', 'Other.js', isTaken)).toBe('a/Other.js')
    expect(getFreeURL('a/', 'Poster 1.5', isTaken)).toBe('a/Poster 1.5 2')
  })
})
