import { PaperScope } from 'paper/hosted'
import { scope } from '../scope.ts'
import { checkBounds } from './artboards.ts'
import { loadProject } from './file.ts'
import { Project } from './Project.ts'

const itemTypes = [
  'Group',
  'Path',
  'CompoundPath',
  'Shape',
  'Raster',
  'SymbolItem',
  'PointText'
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
  // Scopes activate themselves:
  const checking = new PaperScope()
  try {
    const project = new Project()
    loadProject(project, bytes)
    const { list } = project.sheets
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
  } finally {
    checking.remove()
    scope.activate()
  }
}

type File = { version?: unknown; layers?: unknown[] }

function parse(bytes: Uint8Array): File & { version: number } {
  try {
    return Object(JSON.parse(new TextDecoder().decode(bytes)))
  } catch {
    throw new Error("It isn't a Scriptographer project.")
  }
}

// Whether a node of the file, `[content, children]`, is an item of one of the
// given types, down the tree: Paper.js would also make tools and views of it.
function isNode(node: unknown, types: string[]): boolean {
  const [content, children] = Array.isArray(node) ? node : []
  // Definitions come in a dictionary before the item:
  const [type] = (Array.isArray(content?.[0]) ? content[1] : content) ?? []
  return (
    types.includes(type) &&
    Array.isArray(children) &&
    children.every(child => isNode(child, itemTypes))
  )
}
