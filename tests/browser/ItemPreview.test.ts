import { afterEach, describe, expect, it } from 'vitest'
import { createApp, h, ref } from 'vue'
import type { App } from 'vue'
import { Path } from 'paper/hosted'
import { Project } from '../../src/project/Project.ts'
import { scope } from '../../src/scope.ts'
import ItemPreview from '../../src/ui/ItemPreview.vue'

const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))

describe('ItemPreview', () => {
  let app: App
  const root = document.body.appendChild(document.createElement('div'))

  function getPixel() {
    const canvas = root.querySelector('canvas')!
    const { width, height } = canvas
    return [
      ...canvas
        .getContext('2d')!
        .getImageData(width >> 1, height >> 1, 1, 1).data
    ]
  }

  afterEach(() => app.unmount())

  it('draws the item once things settle, and again after a change', async () => {
    scope.activate()
    const project = new Project(document.createElement('canvas'))
    const item = Path.rectangle({
      point: [0, 0],
      size: [100, 50],
      fillColor: 'red',
      strokeColor: null
    })
    project.commit('Draw')
    const version = ref(0)
    app = createApp(() =>
      h(ItemPreview, { item, version: version.value }, () => 'fallback')
    )
    app.mount(root)
    expect(root.textContent).toBe('fallback')
    await wait(500)
    expect(root.textContent).toBe('')
    expect(getPixel()).toEqual([255, 0, 0, 255])
    // The picture keeps off the edges, so that strokes there show whole:
    const canvas = root.querySelector('canvas')!
    expect([
      ...canvas
        .getContext('2d')!
        .getImageData(1, canvas.height >> 1, 1, 1).data
    ]).toEqual([0, 0, 0, 0])
    item.fillColor = 'blue'
    expect(project.commit('Fill')).toBe(true)
    version.value++
    await wait(500)
    expect(getPixel()).toEqual([0, 0, 255, 255])
    // Drawing the picture changed nothing in the project:
    expect(project.commit('None')).toBe(false)
  })

  it('shows the fallback for an item too thin for a picture', async () => {
    scope.activate()
    const project = new Project(document.createElement('canvas'))
    const item = Path.line({
      from: [0, 0],
      to: [200, 0],
      strokeColor: 'black',
      strokeWidth: 1
    })
    project.commit('Draw')
    const errors: unknown[] = []
    const onError = (event: ErrorEvent) => {
      errors.push(event.error)
      event.preventDefault()
    }
    window.addEventListener('error', onError)
    app = createApp(() =>
      h(ItemPreview, { item, version: 0 }, () => 'fallback')
    )
    app.mount(root)
    await wait(500)
    window.removeEventListener('error', onError)
    expect(errors).toEqual([])
    expect(root.textContent).toBe('fallback')
  })

  it('draws the other previews when one fails', async () => {
    scope.activate()
    new Project(document.createElement('canvas'))
    const [failing, item] = [0, 1].map(() =>
      Path.rectangle({ point: [0, 0], size: [100, 50], fillColor: 'red' })
    )
    // Stubbed, as no item should fail to draw:
    failing.rasterize = () => {
      throw new Error('No picture')
    }
    const errors: string[] = []
    const onError = (event: ErrorEvent) => {
      errors.push(event.error.message)
      event.preventDefault()
    }
    window.addEventListener('error', onError)
    app = createApp(() =>
      [failing, item].map(item =>
        h(ItemPreview, { item, version: 0 }, () => 'fallback')
      )
    )
    app.mount(root)
    await wait(500)
    window.removeEventListener('error', onError)
    expect(errors).toEqual(['No picture'])
    expect(
      [...root.querySelectorAll('.item-preview')].map(preview =>
        preview.classList.contains('drawn')
      )
    ).toEqual([false, true])
  })

  it('draws nothing while changes keep coming', async () => {
    scope.activate()
    new Project(document.createElement('canvas'))
    const item = Path.rectangle({
      point: [0, 0],
      size: [100, 50],
      fillColor: 'red'
    })
    const version = ref(0)
    app = createApp(() =>
      h(ItemPreview, { item, version: version.value }, () => 'fallback')
    )
    app.mount(root)
    for (let i = 0; i < 8; i++) {
      await wait(100)
      version.value++
    }
    expect(root.textContent).toBe('fallback')
    await wait(500)
    expect(root.textContent).toBe('')
  })
})
