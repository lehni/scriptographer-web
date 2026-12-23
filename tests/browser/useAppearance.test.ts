import { afterEach, describe, expect, it } from 'vitest'
import { BrowserStorage } from '../../src/storage/BrowserStorage.ts'
import { useAppearance } from '../../src/ui/useAppearance.ts'
import '../../src/theme/theme.css'
import '../../src/theme/wireframe.css'

describe('useAppearance', () => {
  const element = document.body.appendChild(document.createElement('div'))
  element.style.background = 'var(--panel)'
  const getPanel = () => getComputedStyle(element).backgroundColor

  afterEach(() => {
    document.documentElement.style.colorScheme = ''
  })

  it('gives the panels the colour of the chosen appearance', async () => {
    const { setAppearance } = useAppearance(new BrowserStorage())
    await setAppearance('dark')
    expect(getPanel()).toBe('rgb(43, 43, 43)')
    await setAppearance('light')
    expect(getPanel()).toBe('rgb(240, 240, 240)')
  })

  it('keeps the choice for the next visit', async () => {
    await useAppearance(new BrowserStorage()).setAppearance('dark')
    document.documentElement.style.colorScheme = ''
    const { appearance, loaded } = useAppearance(new BrowserStorage())
    await loaded
    expect(appearance.value).toBe('dark')
    expect(getPanel()).toBe('rgb(43, 43, 43)')
  })
})
