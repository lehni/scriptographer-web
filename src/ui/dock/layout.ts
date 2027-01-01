// Where the shell's panels sit: in stacks along the sides of the stage, or
// floating over it. Panels are known by their ids only, and the layout keeps
// those it doesn't show: hidden ones, and those of scripts that don't run.

export type Side = 'left' | 'right' | 'bottom'

// Panels that share a place as tabs, with its share of the side's length.
// Collapsed, it shows its tabs only.
export type Stack = {
  panels: string[]
  active: string
  size: number
  isCollapsed?: boolean
}

export type Layout = {
  // The sides' widths, or height at the bottom, and their stacks in order:
  sides: Record<Side, { size: number; stacks: Stack[] }>
  floating: (Stack & { x: number; y: number })[]
  hidden: string[]
}

// Where a panel or stack goes: into a stack as tabs, to a side as a stack of
// its own, each before another or at the end, or floating at a point.
export type Place =
  | { stack: Stack; before?: string }
  | { side: Side; before?: Stack }
  | { x: number; y: number }

export const sides: Side[] = ['left', 'right', 'bottom']

export function createLayout(
  panels: Record<Side, string[][]>,
  sizes: Record<Side, number>
): Layout {
  const layout: Layout = {
    sides: {
      left: { size: sizes.left, stacks: [] },
      right: { size: sizes.right, stacks: [] },
      bottom: { size: sizes.bottom, stacks: [] }
    },
    floating: [],
    hidden: []
  }
  for (const side of sides) {
    for (const [first, ...others] of panels[side]) {
      movePanel(layout, first, { side })
      const stack = findStack(layout, first)!
      for (const panel of others) {
        movePanel(layout, panel, { stack })
      }
      stack.active = first
    }
  }
  return layout
}

export function getStacks(layout: Layout): Stack[] {
  return [
    ...sides.flatMap(side => layout.sides[side].stacks),
    ...layout.floating
  ]
}

export function findStack(layout: Layout, panel: string) {
  return getStacks(layout).find(stack => stack.panels.includes(panel)) ?? null
}

// Moves a panel to a place, or adds it there, and shows it in front.
export function movePanel(layout: Layout, panel: string, place: Place) {
  // Take it from where it is. The stacks this leaves empty stay until it has
  // its new place, which may be in or before one of them.
  for (const stack of getStacks(layout)) {
    if (stack.panels.includes(panel)) {
      stack.panels = stack.panels.filter(id => id !== panel)
      stack.active =
        stack.active === panel ? (stack.panels[0] ?? '') : stack.active
    }
  }
  moveStack(layout, { panels: [panel], active: panel, size: 1 }, place)
  for (const stack of getStacks(layout)) {
    if (!stack.panels.length) {
      removeStack(layout, stack)
    }
  }
  showInFront(findStack(layout, panel)!, panel)
}

// Moves a stack with all its panels, or adds it. It stays folded, unless its
// panels join another one.
export function moveStack(layout: Layout, stack: Stack, place: Place) {
  const insert = <T>(list: T[], before: T | undefined, ...items: T[]) => {
    const index = before ? list.indexOf(before) : -1
    list.splice(index < 0 ? list.length : index, 0, ...items)
  }
  if ('stack' in place) {
    if (place.stack !== stack) {
      removeStack(layout, stack)
      insert(place.stack.panels, place.before, ...stack.panels)
      showInFront(place.stack, stack.active)
    }
  } else if ('side' in place) {
    if (place.before !== stack) {
      removeStack(layout, stack)
      insert(layout.sides[place.side].stacks, place.before, stack)
    }
  } else {
    removeStack(layout, stack)
    layout.floating.push(Object.assign(stack, place))
  }
}

function removeStack(layout: Layout, stack: Stack) {
  for (const stacks of [
    ...sides.map(side => layout.sides[side].stacks),
    layout.floating as Stack[]
  ]) {
    const index = stacks.indexOf(stack)
    if (index >= 0) {
      stacks.splice(index, 1)
    }
  }
}

// Shows a panel of a stack, which opens a collapsed one:
export function showInFront(stack: Stack, panel: string) {
  stack.active = panel
  stack.isCollapsed = false
}

export function setHidden(layout: Layout, panel: string, isHidden: boolean) {
  layout.hidden = layout.hidden.filter(id => id !== panel)
  if (isHidden) {
    layout.hidden.push(panel)
  } else {
    const stack = findStack(layout, panel)
    if (stack) {
      showInFront(stack, panel)
    }
  }
}

// The panel that a stack shows, of those there are to show: its active one,
// or else its first.
export function getShown(stack: Stack, panels: string[]) {
  const shown = stack.panels.filter(panel => panels.includes(panel))
  return {
    panels: shown,
    active: shown.includes(stack.active) ? stack.active : (shown[0] ?? null)
  }
}
