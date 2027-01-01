import { Group, Layer, Matrix, Path } from 'paper/hosted'
import type { Curve, Item, Point, Rectangle, Segment } from 'paper/hosted'
import { scope } from '../scope.ts'
import type { Project } from './Project.ts'

// The editing commands of the shell, as a drawing app's host gives them to
// all tools: each works on the selection and is a step of its own.

// Where new items go, unless they have a place:
export function getTarget({ focusedGroup, activeLayer }: Project) {
  return focusedGroup ?? activeLayer
}

// Selects all items, with `points` also the points and handles of all paths,
// inside groups too, as the white arrow works on them.
export function selectAll(project: Project, { points = false } = {}) {
  const { focusedGroup } = project
  const select = (item: Item) => {
    if (item.visible && !item.locked) {
      const isContainer = item instanceof Layer || item === focusedGroup
      if (points && item instanceof Path) {
        item.fullySelected = true
      } else if (!isContainer) {
        // Groups stay selected as a whole, for the commands to keep them:
        item.selected = true
      }
      if (isContainer || points) {
        item.children?.forEach(select)
      }
    }
  }
  const containers = focusedGroup ? [focusedGroup] : project.layers
  containers.forEach(select)
  project.commit('Select All')
}

export function deleteSelection(project: Project) {
  for (const item of getSelection(project)) {
    const curve = getSelectedCurve(item)
    const segments = getSelectedSegments(item)
    if (curve) {
      removeCurve(curve)
    } else if (segments) {
      // From the end, as those after a removed one move up:
      segments.reverse().forEach(segment => segment.remove())
    } else {
      item.remove()
    }
  }
  project.commit('Delete')
}

export function duplicate(project: Project) {
  for (const item of getSelection(project)) {
    const copied = item.clone({ insert: false })
    copied.insertAbove(item)
    copied.translate([10, 10])
    item.fullySelected = false
    copied.selected = true
  }
  project.commit('Duplicate')
}

// A group on its own is grouped already:
export function canGroup(items: Item[]) {
  return items.length > 1 || items.length === 1 && !(items[0] instanceof Group)
}

export function group(project: Project) {
  const items = getSelection(project)
  if (canGroup(items)) {
    scope.activate()
    const grouped = new Group({ insert: false })
    grouped.insertAbove(items.at(-1)!)
    grouped.addChildren(items)
    grouped.selected = true
    project.commit('Group')
  }
}

export function ungroup(project: Project) {
  for (const item of getSelection(project)) {
    if (item instanceof Group) {
      const children = item.removeChildren()!
      item.parent!.insertChildren(item.index!, children)
      item.remove()
      // The mask of a clip group stays as a path, as in drawing apps:
      for (const child of children) {
        child.clipMask = false
        child.selected = true
      }
    }
  }
  project.commit('Ungroup')
}

export function arrange(
  project: Project,
  to: 'forward' | 'backward' | 'front' | 'back'
) {
  const items = getSelection(project)
  // How many items went to the back of each parent, to stack them in order:
  const sent = new Map<Item, number>()
  // Moving up, the top one goes first, so they keep their order:
  for (const item of to === 'forward' || to === 'front'
    ? items.reverse()
    : items) {
    const { parent } = item
    if (to === 'front') {
      parent!.addChild(item)
    } else if (to === 'back') {
      const index = sent.get(parent!) ?? 0
      parent!.insertChild(index, item)
      sent.set(parent!, index + 1)
    } else {
      const sibling = to === 'forward' ? item.nextSibling : item.previousSibling
      if (sibling && !sibling.selected) {
        if (to === 'forward') {
          item.insertAbove(sibling)
        } else {
          item.insertBelow(sibling)
        }
      }
    }
  }
  project.commit('Arrange')
}

// Locked items can't be selected, so they leave the selection, with all that
// they hold:
export function lock(project: Project) {
  for (const item of getSelection(project)) {
    item.locked = true
    item.fullySelected = false
  }
  project.commit('Lock')
}

export function hasLocked(project: Project) {
  return getItemsWith(project, 'locked').length > 0
}

export function unlockAll(project: Project) {
  const items = getItemsWith(project, 'locked')
  if (items.length) {
    for (const item of items) {
      item.locked = false
    }
    selectShown(project, items)
    project.commit('Unlock All')
  }
}

export function hide(project: Project) {
  for (const item of getSelection(project)) {
    item.visible = false
    item.fullySelected = false
  }
  project.commit('Hide')
}

export function hasHidden(project: Project) {
  return getItemsWith(project, 'hidden').length > 0
}

export function showAll(project: Project) {
  const items = getItemsWith(project, 'hidden')
  if (items.length) {
    for (const item of items) {
      item.visible = true
    }
    selectShown(project, items)
    project.commit('Show All')
  }
}

function getItemsWith(project: Project, state: 'hidden' | 'locked') {
  return (project.focusedGroup ?? project).getItems({
    match: (item: Item) => (
      !(item instanceof Layer) &&
      (state === 'locked' ? item.locked : !item.visible)
    )
  })
}

export function isEditable(item: Item): boolean {
  return (
    item.visible &&
    !item.locked &&
    (!item.parent || isEditable(item.parent))
  )
}

// Selects the item at the point, whole and below its layer or the active
// group, unless that or what it is in is selected already:
export function selectAt(project: Project, point: Point) {
  const hit = project.hitTest(point, { fill: true, stroke: true })?.item
  const isSelected = getSelection(project).some(
    item => item === hit || hit?.isDescendant(item)
  )
  if (hit && !isSelected) {
    let item = hit
    while (
      item.parent !== project.focusedGroup &&
      !(item.parent instanceof Layer)
    ) {
      item = item.parent!
    }
    project.deselectAll()
    item.selected = true
    project.commit('Select')
  }
}

function selectShown(project: Project, items: Item[]) {
  project.deselectAll()
  for (const item of items) {
    if (isEditable(item) && !items.some(other => item.isDescendant(other))) {
      item.selected = true
    }
  }
}

export function toggleLock(project: Project, item: Item) {
  item.locked = !item.locked
  if (item.locked) {
    item.fullySelected = false
  }
  project.commit(item.locked ? 'Lock' : 'Unlock')
}

export function nudge(project: Project, delta: [number, number]) {
  for (const item of getSelection(project)) {
    const segments = getSelectedSegments(item)
    if (segments) {
      for (const segment of segments) {
        segment.point = segment.point.add(delta)
      }
    } else {
      item.translate(delta)
    }
  }
  project.commit('Move')
}

// The selection as SVG, for the clipboard and other apps, or null. Items with
// definitions export as an <svg> holding them, which we unwrap, with ids of
// their own, so that the definitions of several items don't collide. Symbols
// link to theirs, which has a namespace of its own:
export function copy(project: Project) {
  const items = getSelection(project)
  const namespaces = (
    'xmlns="http://www.w3.org/2000/svg" ' +
    'xmlns:xlink="http://www.w3.org/1999/xlink"'
  )
  return items.length
    ? `<svg ${namespaces}>${
        items
          .map((item, index) => {
            const node = item.exportSvg({
              idPrefix: `item-${index}-`
            }) as SVGElement
            return node.localName === 'svg' ? node.innerHTML : node.outerHTML
          })
          .join('')
      }</svg>`
    : null
}

// Adds what SVG holds to the focused group or layer, selected:
export function paste(project: Project, svg: string) {
  scope.activate()
  // An <svg> comes as a group, whose children we take:
  const imported = project.importSvg(svg, { insert: false }) as Item
  const items =
    imported instanceof Group ? imported.removeChildren()! : [imported]
  project.deselectAll()
  getTarget(project).addChildren(items)
  for (const item of items) {
    item.selected = true
  }
  project.commit('Paste')
}

// The selected items whose parents aren't selected, from bottom to top:
export function getSelection(project: Project): Item[] {
  // A group also counts as selected when only something inside it is, but
  // it is in the project's selected items only when it is selected itself:
  const selected = new Set(project.selectedItems)
  const hasSelectedParent = (item: Item) => {
    for (let parent = item.parent; parent; parent = parent.parent) {
      if (selected.has(parent) && !(parent instanceof Layer)) {
        return true
      }
    }
    return false
  }
  return [...selected].filter(
    item => !(item instanceof Layer) && !hasSelectedParent(item)
  )
}

// The box of the items: their bounds along the axes that rotating them left
// them with, the angle of these axes, and the color of the first item's
// selection, or null without items. Items that were rotated differently have
// an upright box.
export function getBox(
  items: Item[]
): { bounds: Rectangle; angle: number; color?: string } | null {
  if (items.length) {
    const angles = new Set(items.map(item => item.data.boxRotation ?? 0))
    const [angle] = angles.size === 1 ? angles : [0]
    const axes = new Matrix().rotate(-angle)
    const [bounds, ...others] = items.map(item =>
      item.getBounds(axes.appended(item.matrix))
    )
    return {
      bounds: others.reduce((united, other) => united.unite(other), bounds),
      angle,
      color: getSelectionColor(items[0])
    }
  } else {
    return null
  }
}

// Turns the boxes of the items with them, after they were rotated by the
// angle. The items keep the angle in their data, with all else that is
// saved, copied and undone with them.
export function turnBox(items: Item[], angle: number) {
  for (const item of items) {
    const rotation = ((item.data.boxRotation ?? 0) + angle) % 360
    if (rotation) {
      item.data.boxRotation = rotation
    } else {
      delete item.data.boxRotation
    }
  }
}

// Gives the selection an upright box again:
export function resetBox(project: Project) {
  for (const item of getSelection(project)) {
    delete item.data.boxRotation
  }
  project.commit('Reset Bounding Box')
}

// The selected items inside the given layer or group:
export function getSelectionIn(project: Project, container: Item): Item[] {
  return getSelection(project).filter(item => item.isDescendant(container))
}

// Returns the color in which the item's layer shows its selection, see
// Project#colorLayers().
export function getSelectionColor(item: Item): string | undefined {
  const layer = item instanceof Layer ? item : item.layer
  return layer?.data.selectionColor
}

// Moves the items into the given layer or group, at its top, or above or
// below the given item, keeping their order:
export function moveItems(
  project: Project,
  items: Item[],
  target: Item,
  at: 'into' | 'above' | 'below'
) {
  if (at === 'into') {
    target.addChildren(items)
  } else if (at === 'above') {
    for (const item of items.toReversed()) {
      item.insertAbove(target)
    }
  } else {
    for (const item of items) {
      item.insertBelow(target)
    }
  }
  project.commit('Arrange')
}

// The curve of a path that is selected alone, as the white arrow selects it:
// by its two handles, with no point of the path.
function getSelectedCurve(item: Item): Curve | null {
  return (
    item instanceof Path &&
    item.segments.every(({ point }) => !point.selected)
  )
    ? (item.curves.find(
        ({ handle1, handle2 }) => handle1.selected && handle2.selected
      ) ?? null)
    : null
}

// Removes the curve and leaves its points: a closed path opens there, and
// an open one loses its end or falls in two.
function removeCurve(curve: Curve) {
  const path = curve.path!
  const isFirst = curve === path.firstCurve
  const isLast = curve === path.lastCurve
  if (path.closed || !isFirst && !isLast) {
    // The part from the curve on starts with a point of its own:
    path.splitAt(curve.getLocationAtTime(0)!)!.firstSegment!.remove()
  } else if (path.segments.length > 2) {
    const end = isLast ? path.lastSegment : path.firstSegment
    end!.remove()
  } else {
    path.remove()
  }
}

// The selected points of a path of which only some are, as the white arrow
// selects them, or null: the commands then work on these in place of the
// item.
function getSelectedSegments(item: Item): Segment[] | null {
  const segments =
    item instanceof Path ? item.segments.filter(({ selected }) => selected) : []
  return segments.length && segments.length < (item as Path).segments.length
    ? segments
    : null
}
