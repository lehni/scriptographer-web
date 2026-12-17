import { describe, expect, it } from 'vitest'
import { getCursor } from '../../src/ui/cursors.ts'

describe('getCursor', () => {
  it("gives the shell's own cursors as pictures with a fallback", () => {
    expect(getCursor('direct-select')).toMatch(
      /^url\("data:image\/svg.*, default$/
    )
    expect(getCursor('pen-add')).not.toBe(getCursor('pen'))
    expect(CSS.supports('cursor', getCursor('pen-close'))).toBe(true)
  })

  it('gives the black arrow for none and for names it does not know', () => {
    expect(getCursor(null)).toBe(getCursor('default'))
    expect(getCursor('eyedropper')).toBe(getCursor('default'))
    expect(getCursor('default')).not.toBe(getCursor('direct-select'))
  })

  it('passes on the cursors that CSS knows', () => {
    expect(getCursor('crosshair')).toBe('crosshair')
  })
})
