import { checkBounds } from './artboards.ts'
import { fileVersion, loadProject, parseFile } from './file.ts'
import type { File } from './file.ts'
import { getDefinition, getReferences, getType } from './library.ts'
import { withScratchProject } from './scratch.ts'

const itemTypes = [
  'Group',
  'Path',
  'CompoundPath',
  'Shape',
  'Raster',
  'SymbolItem',
  'PointText',
  'AreaText',
  'PathText'
]

// What Paper.js would also make of a file, wherever it is in it, and which
// would take over the app:
const appTypePattern = /"\$(PaperScope|Project|View|CanvasView|Tool|Tween)":/

// Throws an error for a file that isn't one of a project or can't be loaded,
// as files from elsewhere may be, by loading it into a project that nobody
// sees.
export function checkFile(bytes: Uint8Array) {
  const { layers, definitions = [] } = parse(bytes)
  if (
    !layers.length ||
    !layers.every(node => isNode(node, ['Layer'])) ||
    appTypePattern.test(JSON.stringify([layers, definitions]))
  ) {
    throw new Error("It isn't a Scriptographer project.")
  }
  try {
    checkDefinitions(definitions)
    const { list } = withScratchProject(project => {
      loadProject(project, bytes)
      // Reading them loads them all, also what nothing uses:
      const { symbols, swatches, patterns } = project.definitions
      if (
        symbols.length + swatches.length + patterns.length !==
        project.library.list.length
      ) {
        throw new Error('Invalid definitions.')
      }
      return project.sheets
    })
    const ids = new Set(list.map(({ id }) => id))
    if (
      ids.size < list.length ||
      !list.every(
        ({ id, name }) => Number.isInteger(id) && typeof name === 'string'
      )
    ) {
      throw new Error('Invalid artboards.')
    }
    list.forEach(({ bounds }) => checkBounds(bounds))
  } catch (error) {
    throw new Error('It is damaged.', { cause: error })
  }
}

// Each definition has a key of its own that tells its type, and refers only to
// others that are there and that don't refer back to it, which would never
// end to load.
function checkDefinitions(definitions: NonNullable<File['definitions']>) {
  const references = new Map<unknown, string[]>()
  for (const [key, content] of definitions) {
    const [type, value] = getTyped(getDefinition(content))
    if (
      typeof key !== 'string' ||
      references.has(key) ||
      type !== getType(key) ||
      type !== 'SwatchDefinition' && !isItem((value as unknown[])[0])
    ) {
      throw new Error(`Invalid definition: '${key}'.`)
    }
    references.set(key, getReferences(JSON.stringify(content)))
  }
  const checked = new Set<string>()
  const check = (key: string, users: string[]) => {
    if (!references.has(key) || users.includes(key)) {
      throw new Error(`Invalid reference: '${key}'.`)
    }
    if (!checked.has(key)) {
      for (const reference of references.get(key)!) {
        check(reference, [...users, key])
      }
      checked.add(key)
    }
  }
  for (const key of references.keys()) {
    check(key as string, [])
  }
}

function parse(bytes: Uint8Array): File {
  const json = new TextDecoder().decode(bytes)
  const { version, layers } = attempt(() => Object(JSON.parse(json)))
  if (version > fileVersion) {
    throw new Error('It comes from a newer version of Scriptographer.')
  }
  return attempt(() => {
    if (!(version >= 2) || !Array.isArray(layers)) {
      throw new Error(`Invalid version: '${version}'.`)
    }
    return parseFile(json)
  })
}

function attempt<T>(read: () => T): T {
  try {
    return read()
  } catch (error) {
    throw new Error("It isn't a Scriptographer project.", { cause: error })
  }
}

// Whether a node of the file, `[content, children]`, is an item of one of the
// given types, down the tree.
function isNode(node: unknown, types: string[]): boolean {
  const [content, children] = Array.isArray(node) ? node : []
  const [type] = getTyped(content?.$root ?? content)
  return (
    types.includes(type) &&
    Array.isArray(children) &&
    children.every(child => isNode(child, itemTypes))
  )
}

// Whether the JSON is one of an item with all that it holds, as definitions
// have it.
function isItem(json: unknown): boolean {
  const [type, props] = getTyped(json)
  const { children = [] } = Object(props)
  return (
    itemTypes.includes(type) &&
    Array.isArray(children) &&
    children.every(isItem)
  )
}

// The type of an object in Paper.js's JSON, `{ "$Type": value }`, and its value.
function getTyped(json: unknown): [type: string, value?: unknown] {
  const [[key, value] = [''], ...others] = Object.entries(Object(json))
  return key.startsWith('$') && !others.length ? [key.slice(1), value] : ['']
}
