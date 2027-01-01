import { Group, Layer, Matrix, SymbolItem } from 'paper/hosted'
import type { Item, SymbolDefinition } from 'paper/hosted'
import { getSelection, isEditable } from './edit.ts'
import { OpenSymbol } from './OpenSymbol.ts'
import type { Project } from './Project.ts'

// Editing inside groups and symbols: while Project#focusedGroup is set, Paper.js
// dims all else, hits only what is inside, and adds new items there. In a
// symbol, that is the group of its open art, or one in it.

// Groups with a matrix of their own have coordinates of their own, in which
// tools would be wrong, and what effects hold is drawn as a whole. Symbols open
// next to where they are placed, and one at a time.
export function canEnter(item: Item): item is Group | SymbolItem {
  const hasEffects = ({ parent }: Item): boolean => (
    !!parent && (parent.effects.length > 0 || hasEffects(parent))
  )
  const isSymbol = item instanceof SymbolItem
  const { openSymbol } = item.project as Project
  return (
    (item instanceof Group && !(item instanceof Layer) || isSymbol) &&
    isEditable(item) &&
    (isSymbol ? item.parent! : item).globalMatrix.isIdentity() &&
    item.matrix.isInvertible() &&
    !hasEffects(item) &&
    !(isSymbol && openSymbol?.holds(item))
  )
}

// The groups around the focused one and itself, from the outside in.
export function getFocusedPath(project: Project) {
  const path: Group[] = []
  for (
    let item: Item | null = project.focusedGroup;
    item && !(item instanceof Layer);
    item = item.parent
  ) {
    path.unshift(item as Group)
  }
  return path
}

// Goes into the group or placed symbol, or out to the group or with null to the
// layers, which selects what we come out of.
export function enter(project: Project, item: Group | SymbolItem | null) {
  const { openSymbol } = project
  const path = getFocusedPath(project)
  const index = path.indexOf(item as Group)
  const left = item && index < 0 ? null : path[index + 1]
  if (item instanceof SymbolItem) {
    const open = new OpenSymbol(project, item.definition, item)
    activate(project, open.group, open)
  } else {
    activate(
      project,
      item,
      item && openSymbol?.holds(item) ? openSymbol : null,
      left && left === openSymbol?.group ? openSymbol.placed : left
    )
  }
}

// Opens the symbol where it is placed and selected, or else in the middle of
// the view.
export function enterSymbol(project: Project, symbol: SymbolDefinition) {
  const placed = getSelection(project).find(
    item => (
      item instanceof SymbolItem &&
      item.definition === symbol &&
      canEnter(item)
    )
  )
  if (placed) {
    enter(project, placed as SymbolItem)
  } else if (project.layers.some(isEditable)) {
    const offset = project.view!.center.subtract(symbol.item.position)
    const matrix = new Matrix().translate(offset)
    const open = new OpenSymbol(project, symbol, null, matrix)
    activate(project, open.group, open)
  }
}

function activate(
  project: Project,
  group: Group | null,
  openSymbol: OpenSymbol | null,
  selected?: Item | null
) {
  project.enterGroup(group, openSymbol)
  project.deselectAll()
  if (selected) {
    selected.selected = true
  }
  project.commit('Select')
  // Also without a change of the selection, for the views to follow:
  project.emit('commit')
}

// Goes out to the group around the focused one, or to the layers:
export function leave(project: Project) {
  enter(project, getFocusedPath(project).at(-2) ?? null)
}

// Leaves the focused group once it can't be entered any more, as when it is
// locked, and when something outside of it is selected, as Layers can do. The
// open symbol closes along with it, and when it or the placed one goes.
export function checkFocus(project: Project) {
  const { focusedGroup, openSymbol } = project
  const isLeft = (
    !!focusedGroup && (
      !canEnter(focusedGroup) ||
      getSelection(project).some(item => !item.isDescendant(focusedGroup))
    )
  )
  const isClosed = (
    !!openSymbol && (
      isLeft ||
      !focusedGroup ||
      !openSymbol.holds(focusedGroup) ||
      !openSymbol.isValid
    )
  )
  if (isLeft || isClosed) {
    project.enterGroup(null)
    project.emit('commit')
  }
}
