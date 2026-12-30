import { afterEach, describe, expect, it, vi } from 'vitest'
import { createApp, h, nextTick, reactive } from 'vue'
import type { App } from 'vue'
import ScriptEditor from '../../src/ui/ScriptEditor.vue'

describe('ScriptEditor', () => {
  let app: App
  const root = document.body.appendChild(document.createElement('div'))

  afterEach(() => app.unmount())

  function mount(props: InstanceType<typeof ScriptEditor>['$props']) {
    app = createApp(() => h(ScriptEditor, props))
    app.mount(root)
    return root.querySelector<HTMLElement>('.cm-content')!
  }

  // Types the text at the end of the code, as the user would:
  function type(content: HTMLElement, text: string) {
    content.focus()
    const selection = getSelection()!
    selection.selectAllChildren(content)
    selection.collapseToEnd()
    document.execCommand('insertText', false, text)
  }

  it('shows the script and reports its changes', async () => {
    const onChange = vi.fn()
    const content = mount({ url: 'a', source: 'var a = 1', onChange })
    expect(content.textContent).toBe('var a = 1')
    type(content, '0')
    await vi.waitFor(() => expect(onChange).toHaveBeenCalledWith('var a = 10'))
  })

  it('opens another script without telling a change or keeping undo', async () => {
    const onChange = vi.fn()
    const props = reactive({ url: 'a', source: 'var a', onChange })
    const content = mount(props)
    type(content, '1')
    await vi.waitFor(() => expect(onChange).toHaveBeenCalledWith('var a1'))
    onChange.mockClear()
    Object.assign(props, { url: 'b', source: 'var b', isBuiltIn: true })
    await nextTick()
    expect(content.textContent).toBe('var b')
    expect(content.getAttribute('aria-readonly')).toBe('true')
    expect(onChange).not.toHaveBeenCalled()
    Object.assign(props, { url: 'c', source: 'var c', isBuiltIn: false })
    await nextTick()
    document.execCommand('undo')
    content.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'z',
        metaKey: true,
        ctrlKey: true,
        bubbles: true
      })
    )
    expect(content.textContent).toBe('var c')
  })

  it('shows what others make of the script, and keeps what is typed', async () => {
    const props = reactive({
      url: 'a',
      source: 'var a',
      onChange(source: string) {
        props.source = source
      }
    })
    const content = mount(props)
    type(content, '1')
    await vi.waitFor(() => expect(props.source).toBe('var a1'))
    // The cursor stays where it is, for what is typed next:
    await nextTick()
    document.execCommand('insertText', false, '2')
    await vi.waitFor(() => expect(props.source).toBe('var a12'))
    props.source = 'var b'
    await nextTick()
    expect(content.textContent).toBe('var b')
    type(content, '3')
    await vi.waitFor(() => expect(props.source).toBe('var b3'))
  })

  it('lets built-in scripts only be read', () => {
    const content = mount({ url: 'a', source: 'var a = 1', isBuiltIn: true })
    expect(content.getAttribute('aria-readonly')).toBe('true')
  })

  it('completes with the members of Paper.js', async () => {
    const content = mount({ url: 'a', source: 'var path = new Path()\npath' })
    type(content, '.')
    const press = (key: string, ctrlKey = false) =>
      content.dispatchEvent(
        new KeyboardEvent('keydown', { key, ctrlKey, bubbles: true })
      )
    // The declarations load after the editor, so ask until they are there:
    await vi.waitFor(
      async () => {
        press('Escape')
        press(' ', true)
        await new Promise(resolve => setTimeout(resolve, 500))
        const options = root.querySelectorAll('.cm-tooltip-autocomplete li')
        expect([...options].map(option => option.textContent)).toContain(
          'addSegment'
        )
      },
      { timeout: 20000, interval: 500 }
    )
  }, 25000)
})
