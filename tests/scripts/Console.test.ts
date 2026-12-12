import { describe, expect, it } from 'vitest'
import { Console } from '../../src/scripts/Console.ts'

describe('Console', () => {
  it('keeps what is printed and reported, in order', () => {
    const console = new Console()
    console.print('one')
    console.report('Error: Oops\n  at test.js:2')
    expect(console.lines.value).toEqual([
      { kind: 'print', text: 'one' },
      { kind: 'error', text: 'Error: Oops\n  at test.js:2' }
    ])
  })

  it('drops the oldest lines past 1000', () => {
    const console = new Console()
    for (let i = 0; i <= 1000; i++) {
      console.print(`${i}`)
    }
    expect(console.lines.value.length).toBe(1000)
    expect(console.lines.value[0].text).toBe('1')
    expect(console.lines.value.at(-1)!.text).toBe('1000')
  })

  it('clears', () => {
    const console = new Console()
    console.print('one')
    console.clear()
    expect(console.lines.value).toEqual([])
  })
})
