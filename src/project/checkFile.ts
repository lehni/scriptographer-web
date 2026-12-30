import { checkBounds } from './artboards.ts'
import { loadProject } from './file.ts'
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
const appTypes = [
  'PaperScope', 'Project', 'View', 'CanvasView', 'Tool', 'Tween'
]

// Throws an error for a file that isn't one of a project or can't be loaded,
// as files from elsewhere may be, by loading it into a project that nobody
// sees.
export function checkFile(bytes: Uint8Array) {
  const { version, layers } = parse(bytes)
  if (version > 2) {
    throw new Error('It comes from a newer version of Scriptographer.')
  }
  if (
    version !== 2 ||
    !Array.isArray(layers) ||
    !layers.length ||
    !layers.every(node => isNode(node, ['Layer']))
  ) {
    throw new Error("It isn't a Scriptographer project.")
  }
  try {
    const { list } = withScratchProject(project => {
      loadProject(project, bytes)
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

type File = { version?: unknown; layers?: unknown[] }

function parse(bytes: Uint8Array): File & { version: number } {
  try {
    return Object(
      JSON.parse(new TextDecoder().decode(bytes), (key, value) => {
        if (Array.isArray(value) && appTypes.includes(value[0])) {
          throw new Error(`Invalid type: '${value[0]}'.`)
        }
        return value
      })
    )
  } catch {
    throw new Error("It isn't a Scriptographer project.")
  }
}

// Whether a node of the file, `[content, children]`, is an item of one of the
// given types, down the tree.
function isNode(node: unknown, types: string[]): boolean {
  const [content, children] = Array.isArray(node) ? node : []
  // Definitions come in a dictionary before the item:
  const item = Array.isArray(content?.[0]) ? content[1] : content
  return (
    Array.isArray(item) &&
    types.includes(item[0]) &&
    Array.isArray(children) &&
    children.every(child => isNode(child, itemTypes))
  )
}
