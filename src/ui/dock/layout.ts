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

// Where a panel goes: into a stack as a tab, to a side as a stack of its
// own, before another or at the end, or floating at a point.
export type Place =
  | { stack: Stack }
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
  const isMoving = !('stack' in place && place.stack.panels.includes(panel))
  if (isMoving) {
    // Take it from where it is. The stacks this leaves empty stay until it
    // has its new place, which may be before one of them.
    for (const stack of getStacks(layout)) {
      if (stack.panels.includes(panel)) {
        stack.panels = stack.panels.filter(id => id !== panel)
        stack.active =
          stack.active === panel ? (stack.panels[0] ?? '') : stack.active
      }
    }
    const stack = { panels: [panel], active: panel, size: 1 }
    if ('stack' in place) {
      place.stack.panels.push(panel)
    } else if ('side' in place) {
      const { stacks } = layout.sides[place.side]
      const index = place.before ? stacks.indexOf(place.before) : -1
      stacks.splice(index < 0 ? stacks.length : index, 0, stack)
    } else {
      layout.floating.push({ ...stack, ...place })
    }
    const hasPanels = (stack: Stack) => stack.panels.length > 0
    for (const side of sides) {
      layout.sides[side].stacks = layout.sides[side].stacks.filter(hasPanels)
    }
    layout.floating = layout.floating.filter(hasPanels)
  }
  showInFront(findStack(layout, panel)!, panel)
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
