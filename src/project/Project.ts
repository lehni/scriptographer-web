import { CompoundPath, Layer, Project as PaperProject } from 'paper/hosted'
import type { Item } from 'paper/hosted'
import { History } from './history.ts'
import { createHost, getColumns } from './host.ts'
import { applyChanges, createRoot } from './records.ts'
import type { Change, Key, NodeRecord, Root } from './records.ts'

// A project of the shell: a Paper.js project that holds its items as
// records, loads them from there, and takes what a unit of work changed back
// into them with commit(), as a step of its history.
export class Project extends PaperProject {
  root: Root
  history = new History()

  constructor(
    root = createRoot(),
    ...args: ConstructorParameters<typeof PaperProject>
  ) {
    super(...args)
    this.root = root
    this.host = createHost(() => this.root)
    this.trackChanges = true
    // New items take the current style, as in drawing apps:
    this.currentStyle = { fillColor: 'white', strokeColor: 'black' }
  }

  // Ends a unit of work: records what it changed, as one step to undo, or as
  // part of the last one with `merge`, see History#push().
  // Returns whether it made a step, which a selection alone doesn't.
  commit(label: string, options?: { merge?: boolean }): boolean {
    const { root } = this
    let { nextKey } = root
    const changes: Change[] = []
    let bytes = 0
    let isStep = false
    const record = (item: Item) => {
      const isNew = item.key === null
      if (isNew) {
        item.key = nextKey++
      }
      const children = hasChildNodes(item) ? item.children! : []
      // New items come with all they hold, which the changes don't list:
      for (const child of children) {
        if (isNew || child.key === null) {
          record(child)
        }
      }
      const node = createRecord(item, children)
      const previous = root.nodes.get(node.key)
      if (!previous || !isSameRecord(node, previous, 0)) {
        changes.push({ kind: 'set', record: node })
        if (!previous || !isSameRecord(node, previous, selected)) {
          isStep = true
          bytes += previous?.content.length ?? 0
        }
      }
    }
    for (const { item } of this.takeChanges() ?? []) {
      // The symbol and pattern definitions that scripts create stay with the
      // items that use them, which carry them whole.
      if (item) {
        if (item.isInserted()) {
          record(item)
        } else if (item.key !== null && root.nodes.has(item.key)) {
          changes.push({ kind: 'remove', key: item.key })
          bytes += root.nodes.get(item.key)!.content.length
          isStep = true
        }
      }
    }
    const layers = this.layers.map(layer => layer.key!)
    if (!isSameList(layers, root.layers)) {
      changes.push({ kind: 'layers', layers })
      isStep = true
    }
    if (changes.length) {
      // The selection's style becomes the one of new items:
      const [selected] = this.selectedItems
      if (selected && !(selected instanceof Layer)) {
        const { fillColor, strokeColor, strokeWidth } = selected
        this.currentStyle = { fillColor, strokeColor, strokeWidth }
      }
      if (isStep) {
        this.history.push({ label, root, bytes }, options)
      }
      this.root = applyChanges(root, changes)
      this.emit('change')
    }
    return isStep
  }

  undo(): boolean {
    return this.#goTo(this.history.undo(this.root)?.root)
  }

  redo(): boolean {
    return this.#goTo(this.history.redo(this.root)?.root)
  }

  // Loads the records that differ in the given root into the items that the
  // project holds of them.
  #goTo(root: Root | undefined): boolean {
    if (root) {
      const previous = this.root
      const flags = new Map<Key, number>()
      for (const [key, node] of root.nodes) {
        const other = previous.nodes.get(key)
        if (other && other !== node) {
          flags.set(
            key,
            (node.content === other.content ? 0 : contentChanged) |
            (isSameList(node.children, other.children) ? 0 : childrenChanged)
          )
        }
      }
      this.root = root
      this.invalidate({
        ...getColumns(root, [...flags.keys()], flags),
        layers: !isSameList(root.layers, previous.layers)
      })
      this.emit('change')
    }
    return !!root
  }
}

// A record's flags, as Paper.js's hosts give them:
const selected = 1
const visible = 2
const locked = 4
const strokeScaling = 8
const clipMask = 64
const guide = 128
const empty = 256
// What Project#invalidate() takes on top:
const contentChanged = 16
const childrenChanged = 32

// The paths of a compound path are part of its content.
function hasChildNodes(item: Item) {
  return !!item.children && !(item instanceof CompoundPath)
}

function createRecord(item: Item, children: Item[]): NodeRecord {
  const isEmpty = item.isEmpty(true)
  // A container's own selection, not its children's:
  const isSelected = item.selected && !children.length
  const json = item.exportJSON({ asString: false }) as any[]
  // Items that use definitions come with a dictionary of them first:
  const [, props] = json[0][0] === 'dictionary' ? json[1] : json
  // The selection is a flag, and the children are records of their own:
  delete props.selected
  if (hasChildNodes(item)) {
    delete props.children
  }
  return {
    key: item.key!,
    type: item.className,
    flags: (
      (isSelected ? selected : 0) |
      (item.visible ? visible : 0) |
      (item.locked ? locked : 0) |
      (item.strokeScaling ? strokeScaling : 0) |
      (item.clipMask ? clipMask : 0) |
      (item.guide ? guide : 0) |
      (isEmpty ? empty : 0)
    ),
    name: item.name,
    matrix: item.matrix.isIdentity() ? null : item.matrix.values,
    box: isEmpty
      ? null
      : [{}, { stroke: true }, { stroke: true, handle: true }].flatMap(
          options => {
            const bounds = item.getBounds({ internal: true, ...options })
            return [bounds.x, bounds.y, bounds.width, bounds.height]
          }
        ),
    content: JSON.stringify(json),
    children: children.map(child => child.key!)
  }
}

// Whether two records of a node say the same, leaving out the given flags.
function isSameRecord(a: NodeRecord, b: NodeRecord, flags: number) {
  return (
    a.content === b.content &&
    (a.flags | flags) === (b.flags | flags) &&
    a.name === b.name &&
    isSameList(a.children, b.children) &&
    isSameList(a.matrix ?? [], b.matrix ?? []) &&
    isSameList(a.box ?? [], b.box ?? [])
  )
}

function isSameList(a: readonly number[], b: readonly number[]) {
  return a.length === b.length && a.every((value, index) => value === b[index])
}
