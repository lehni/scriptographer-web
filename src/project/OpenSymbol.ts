import { Group, SymbolItem } from 'paper/hosted'
import type {
  DrawEvent,
  Item,
  Matrix,
  SymbolDefinition
} from 'paper/hosted'
import { isEditable } from './edit.ts'
import type { Project } from './Project.ts'
import { exportSymbolItem, getDefinition } from './library.ts'
import { styleKeys } from './style.ts'

const inheritedKeys = [...styleKeys, 'dashArray', 'dashOffset'] as const

type InheritedKey = (typeof inheritedKeys)[number]

// An item in Paper.js's JSON, as `{ "$Path": { … } }`:
type ItemJson = Record<string, { children?: ItemJson[] }>

// A symbol that is being edited in place. A group next to the placed one, which
// doesn't draw meanwhile, holds a copy of its art as it shows there, so that all
// in it is in the coordinates of the project. The group isn't part of the
// document: commits write its art back to the symbol.
export class OpenSymbol {
  readonly group = new Group({ insert: false })
  readonly symbol: SymbolDefinition
  readonly placed: SymbolItem | null
  #project: Project
  #matrix: Matrix
  // The styles that art without its own takes from the placed symbol, which it
  // shows but which aren't the symbol's:
  #inherited = new WeakMap<Item, Map<InheritedKey, string>>()
  // What the symbol holds, as the group's art writes it:
  #json = ''

  // Without a placed symbol, `matrix` tells where its art shows.
  constructor(
    project: Project,
    symbol: SymbolDefinition,
    placed: SymbolItem | null,
    matrix: Matrix = placed!.globalMatrix
  ) {
    this.#project = project
    this.symbol = symbol
    this.placed = placed
    this.#matrix = matrix.clone()
    if (placed) {
      this.group.opacity = placed.opacity
      this.group.blendMode = placed.blendMode
    }
  }

  // Whether both the symbol and the placed one are still there.
  get isValid() {
    return (
      this.#project.library.has(this.symbol.key!) &&
      (!this.placed || this.placed.isInserted())
    )
  }

  holds(item: Item) {
    return item === this.group || item.isDescendant(this.group)
  }

  open() {
    this.placed?.on('draw', hide)
    this.read()
    this.show()
  }

  // Above the placed symbol, or on top of all that can be edited.
  show() {
    if (this.placed) {
      this.group.insertAbove(this.placed)
    } else {
      this.#project.layers.findLast(isEditable)?.addChild(this.group)
    }
    this.#redraw()
  }

  close() {
    this.group.remove()
    this.placed?.off('draw', hide)
    this.#redraw()
  }

  // Shows what the symbol holds.
  read() {
    const art = this.symbol.item.clone(false)
    const json = getDefinition(JSON.parse(exportSymbolItem(art)))
    const [[artJson]] = Object.values(json) as [ItemJson][]
    const inherited = this.#inherit(art, artJson)
    const items = this.#isPlainGroup(art) ? art.removeChildren()! : [art]
    for (const item of items) {
      transform(item, this.#matrix)
    }
    // As they are by now, with strokes and gradients transformed:
    for (const [leaf, keys] of inherited) {
      this.#inherited.set(
        leaf,
        new Map(keys.map(key => [key, String(leaf[key])]))
      )
    }
    this.group.removeChildren()
    this.group.addChildren(items)
    this.#json = exportSymbolItem(this.#getArt())
  }

  // Gives the symbol the art of the group, if that changed.
  write() {
    this.#cleanGroup()
    const art = this.#getArt()
    const json = exportSymbolItem(art)
    if (json !== this.#json) {
      this.#json = json
      this.symbol.item = art
    }
  }

  #getArt() {
    const inverse = this.#matrix.inverted()!
    const copy = this.group.clone(false)
    copy.fullySelected = false
    const items = copy.removeChildren()!
    items.forEach((item, index) => {
      transform(item, inverse)
      this.#dropInherited(this.group.children![index], item)
    })
    // Groups that only hold the art together leave when it is read:
    return items.length === 1 && !this.#isPlainGroup(items[0])
      ? items[0]
      : new Group({ children: items, insert: false })
  }

  #cleanGroup() {
    const { library } = this.#project
    const { key } = this.symbol
    // Symbols can't hold themselves, also not through others:
    const placements = this.group.getItems({
      class: SymbolItem
    }) as SymbolItem[]
    for (const item of placements) {
      const { definition } = item
      const content = library.getContent(definition.key ?? '') ?? ''
      if (
        definition === this.symbol ||
        library.getUsed(content).some(entry => entry.key === key)
      ) {
        item.remove()
      }
    }
    // The history brings back the items that came from the document as they
    // were, so edit copies of them:
    const isCommitted = (item: Item) => this.#project.getContent(item) !== null
    const items = this.group.getItems({
      match: (item: Item) => isCommitted(item) && !isCommitted(item.parent!)
    })
    for (const item of items) {
      const copy = item.clone(false)
      copy.selected = item.selected
      // Copies get another name, to stay unique next to the original:
      copy.name = item.name
      item.replaceWith(copy)
    }
  }

  // Whether the group only holds the art together, as those that symbols of
  // several items get, or a group that gave the symbol its name.
  #isPlainGroup(item: Item): item is Group {
    return (
      item instanceof Group &&
      !item.clipped &&
      (!item.name || item.name === this.symbol.name) &&
      item.opacity === 1 &&
      item.blendMode === 'normal' &&
      item.effects.length === 0 &&
      item.matrix.isIdentity() &&
      Object.keys(item.data).length === 0
    )
  }

  // Gives art the styles of the placed symbol that it has none of its own for,
  // and returns which.
  #inherit(item: Item, json: ItemJson): [Item, InheritedKey[]][] {
    const [props] = Object.values(json)
    if (item instanceof Group) {
      return item.children!.flatMap((child, index) =>
        this.#inherit(child, props.children![index])
      )
    } else {
      const keys = inheritedKeys.filter(key => !(key in props))
      if (this.placed) {
        item.set(Object.fromEntries(keys.map(key => [key, this.placed![key]])))
      }
      return [[item, keys]]
    }
  }

  // Only what was edited since is the symbol's.
  #dropInherited(item: Item, copy: Item) {
    if (item instanceof Group) {
      item.children!.forEach((child, index) =>
        this.#dropInherited(child, copy.children![index])
      )
    } else {
      for (const [key, value] of this.#inherited.get(item) ?? []) {
        if (String(item[key]) === value) {
          copy[key] = undefined!
        }
      }
    }
  }

  // Draw handlers don't tell the view that what it draws changed.
  #redraw() {
    this.#project.view?.update(true)
  }
}

// Exports still draw it, as they have no view.
function hide(event: DrawEvent) {
  if (event.view) {
    event.preventDefault()
  }
}

// With the strokes, as placed symbols show them.
function transform(item: Item, matrix: Matrix) {
  item.transform(matrix)
  const { x, y } = matrix.scaling
  scaleStrokes(item, Math.sqrt(Math.abs(x * y)))
}

function scaleStrokes(item: Item, scale: number) {
  // Items that keep a matrix scale their strokes by it:
  if (item.applyMatrix) {
    if (item instanceof Group) {
      item.children!.forEach(child => scaleStrokes(child, scale))
    } else if (item.strokeScaling !== false && item.strokeWidth) {
      item.strokeWidth *= scale
      if (item.dashArray?.length) {
        item.dashArray = item.dashArray.map(length => length * scale)
        item.dashOffset = (item.dashOffset ?? 0) * scale
      }
    }
  }
}
