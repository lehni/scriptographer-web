import { CompoundPath, Group, SymbolDefinition, SymbolItem } from 'paper/hosted'
import type { Item, Point } from 'paper/hosted'
import { scope } from '../scope.ts'
import { getSelection, getTarget } from './edit.ts'
import type { Project } from './Project.ts'
import { styleKeys } from './style.ts'

// What the shell does with symbols. Each is a step of its own.

// How a drag carries the key of a symbol, to place it where it drops:
export const symbolType = 'application/x-scriptographer-symbol'

// How often each symbol is placed, also in other symbols and in patterns.
export function countPlacements(project: Project) {
  const counts = new Map<SymbolDefinition, number>()
  for (const { definition } of getPlacements(project)) {
    counts.set(definition, (counts.get(definition) ?? 0) + 1)
  }
  return counts
}

// Makes a symbol of the selection, which is its first placed one from then on,
// around the middle of its bounds.
export function createSymbol(project: Project) {
  if (getArt(project).length) {
    replaceSelection(project, art => {
      art.position = [0, 0] as unknown as Point
      return new SymbolDefinition(art, { name: art.name })
    })
    project.commit('Create Symbol')
  }
}

// Whether the selection can become the content of the symbol, which can't
// hold itself, also not through others, nor be replaced while it is edited.
export function canRedefine(project: Project, { key }: SymbolDefinition) {
  const items = getArt(project)
  const isOpen = project.openSymbol?.symbol.key === key
  const used = project.library.getUsed(
    items.map(item => item.exportJson()).join()
  )
  return items.length > 0 && !isOpen && !used.some(entry => entry.key === key)
}

// Gives the symbol the selection as its content, in the middle of what it held
// before, so that all placed ones stay where they are. The selection becomes
// one of them.
export function redefineSymbol(project: Project, symbol: SymbolDefinition) {
  if (canRedefine(project, symbol)) {
    replaceSelection(project, art => {
      art.position = symbol.item.position
      symbol.item = art
      return symbol
    })
    project.commit('Redefine Symbol')
  }
}

// Places the symbol with its middle at the point, selected.
export function placeSymbol(
  project: Project,
  symbol: SymbolDefinition,
  point: Point
) {
  scope.activate()
  const item = createPlacement(symbol, point)
  getTarget(project).addChild(item)
  project.deselectAll()
  item.selected = true
  project.commit('Place Symbol')
}

// The selected symbol items, if nothing else is selected:
export function getSelectedSymbols(project: Project) {
  const items = getSelection(project)
  return items.every(item => item instanceof SymbolItem) ? items : []
}

// Shows another symbol in place of the one that each item places, as large and
// turned as that.
export function swapSymbols(
  project: Project,
  items: SymbolItem[],
  symbol: SymbolDefinition
) {
  // As with the bounds of symbol items, with the strokes:
  const getSize = ({ item: { strokeBounds: bounds } }: SymbolDefinition) =>
    Math.max(bounds.width, bounds.height)
  for (const item of items) {
    const { position } = item
    const scale = getSize(item.definition) / getSize(symbol)
    item.definition = symbol
    // Art without a size, as empty groups, stays at its own:
    if (scale > 0 && Number.isFinite(scale)) {
      item.matrix = item.matrix.clone().scale(scale)
    }
    item.position = position
  }
  project.commit('Swap Symbol')
}

// Turns the placed symbols into art of their own.
export function breakLinks(project: Project, items: SymbolItem[]) {
  items.forEach(embed)
  project.commit('Break Link')
}

// Deletes the symbols. What is placed of them stays as art of its own.
export function deleteSymbols(project: Project, symbols: SymbolDefinition[]) {
  // The deleted ones keep what they hold, and what is embedded can place
  // others of them again:
  const holders = getHolders(project).filter(
    holder => !symbols.includes(holder as SymbolDefinition)
  )
  let items
  do {
    items = getPlacements(project, holders).filter(({ definition }) =>
      symbols.includes(definition)
    )
    items.forEach(embed)
  } while (items.length)
  project.library.remove(symbols.map(({ key }) => key!))
  project.commit(symbols.length > 1 ? 'Delete Symbols' : 'Delete Symbol')
}

export function deleteUnusedSymbols(project: Project) {
  const unused = project.library.getUnused('SymbolDefinition')
  if (unused.length) {
    deleteSymbols(
      project,
      project.definitions.symbols.filter(({ key }) => unused.includes(key!))
    )
  }
}

// The definitions whose items can place symbols:
function getHolders({ definitions }: Project) {
  return [...definitions.symbols, ...definitions.patterns]
}

function getPlacements(project: Project, holders = getHolders(project)) {
  return [
    ...project.getItems({ class: SymbolItem }),
    ...holders.flatMap(({ item }) => [
      ...(item instanceof SymbolItem ? [item] : []),
      ...item.getItems({ class: SymbolItem })
    ])
  ] as SymbolItem[]
}

// The selected items that can become a symbol: compound paths hold no symbols,
// so a path in one stands for the whole.
function getArt(project: Project) {
  return [
    ...new Set(
      getSelection(project).map(item =>
        item.parent instanceof CompoundPath ? item.parent : item
      )
    )
  ]
}

// Puts a placed symbol where the selection is, which `define` makes its
// content, as a group if it is more than one item. That is a copy, for an undo
// to bring the items back as they were.
function replaceSelection(
  project: Project,
  define: (art: Item) => SymbolDefinition
) {
  scope.activate()
  const items = getArt(project)
  const top = items.at(-1)!
  const parent = top.parent!
  const index = (
    top.index! - items.filter(
      item => item !== top && item.parent === parent && item.index! < top.index!
    ).length
  )
  // Before they are copied, as names stay unique next to each other:
  items.forEach(item => item.remove())
  const copies = items.map(item => item.clone(false))
  const art =
    items.length > 1
      ? new Group({ children: copies, insert: false })
      : copies[0]
  const position = art.position.clone()
  const placed = createPlacement(define(art), position)
  parent.insertChild(index, placed)
  placed.selected = true
}

// With the middle of its content at the position, where its bounds have another
// one with uneven strokes. Without the style that new items have, which the
// content would take where it has none of its own.
function createPlacement(symbol: SymbolDefinition, position: Point) {
  const item = new SymbolItem({ definition: symbol, insert: false })
  for (const key of styleKeys) {
    item[key] = undefined!
  }
  item.translate(position.subtract(symbol.item.position))
  return item
}

function embed(item: SymbolItem) {
  const holder = getHolder(item)
  if (holder) {
    // The whole content of another definition has no parent to replace it in:
    const group = new Group({ children: [item.clone(false)], insert: false })
    holder.item = (group.firstChild as SymbolItem).embed()!
  } else {
    item.embed()
  }
}

function getHolder(item: Item) {
  return getHolders(item.project as Project).find(
    holder => holder.item === item
  )
}
