import { shallowRef } from 'vue'

export type Line = { kind: 'input' | 'print' | 'error'; text: string }

const maxLines = 1000
// Core's bundle replaces the page's console with one that prints here, so we
// keep the browser's, to write there as well:
const browserConsole = globalThis.console

// What scripts print, and the errors of their runs.
export class Console {
  lines = shallowRef<readonly Line[]>([])

  print = (text: string) => {
    browserConsole.log(text)
    this.#add({ kind: 'print', text })
  }

  // The code typed into the console, as it runs:
  echo(text: string) {
    this.#add({ kind: 'input', text })
  }

  report = (text: string) => {
    browserConsole.error(text)
    this.#add({ kind: 'error', text })
  }

  clear() {
    this.lines.value = []
  }

  #add(line: Line) {
    this.lines.value = [...this.lines.value, line].slice(-maxLines)
  }
}
