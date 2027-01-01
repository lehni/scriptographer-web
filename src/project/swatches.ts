import {
  Color,
  Group,
  PatternDefinition,
  SwatchDefinition,
  SymbolItem
} from 'paper/hosted'
import type { Item, Style } from 'paper/hosted'
import { scope } from '../scope.ts'
import type { Project } from './Project.ts'
import { commitStyle, getStyle, getStyleTargets, mixed } from './style.ts'
import type { PaintKey } from './style.ts'

// What the shell does with swatches, with the patterns among them, as both
// are paints that the project keeps by name. Each is a step of its own.

export type Paint = SwatchDefinition | PatternDefinition

// What new projects start with:
const defaultSwatches = {
  White: '#ffffff',
  Black: '#000000',
  Gray: '#808080',
  Red: '#e5372b',
  Orange: '#f28c1e',
  Yellow: '#ffd21f',
  Green: '#2fa84f',
  Blue: '#1f6fe5'
}

export function addDefaultSwatches(project: Project) {
  for (const [name, color] of Object.entries(defaultSwatches)) {
    project.library.create(new SwatchDefinition({ name, color }))
  }
}

export function getPaints({ definitions }: Project): Paint[] {
  return [...definitions.swatches, ...definitions.patterns]
}

// The color code stands for a name:
export function getPaintName(paint: Paint) {
  return (
    paint.name || (
      paint instanceof PatternDefinition
        ? 'Pattern'
        : (paint.color?.toCss(true).slice(1).toUpperCase() ?? 'Gradient')
    )
  )
}

export function getLinkedPaint(color: Color | null | symbol) {
  return color instanceof Color ? (color.swatch ?? color.pattern) : null
}

// Gradients run across the art that they paint, so new items can't have them:
export function canApply(project: Project, paint: Paint) {
  return (
    paint instanceof PatternDefinition ||
    !paint.gradient ||
    getPaintTargets(project).every(target => target !== project.currentStyle)
  )
}

// Paints the selection, or new items, with the swatch or pattern, or with
// nothing. They follow its changes from then on.
export function applyPaint(
  project: Project,
  key: PaintKey,
  paint: Paint | null
) {
  scope.activate()
  for (const target of getPaintTargets(project)) {
    target[key] = paint && createColor(paint, target)
  }
  commitStyle(project, key === 'fillColor' ? 'Fill' : 'Stroke')
}

// Whether the selection or new items have one paint that a swatch can hold.
export function canCreateSwatch(project: Project, key: PaintKey) {
  const color = getStyle(project, key)
  return !!color && color !== mixed && !/^(pattern|freeform)$/.test(color.type)
}

// Makes a swatch of the paint, which the selection or new items use then.
export function createSwatch(project: Project, key: PaintKey) {
  scope.activate()
  const color = getStyle(project, key) as Color
  const swatch = new SwatchDefinition(
    color.gradient ? { gradient: color.gradient.clone() } : { color }
  )
  project.library.create(swatch)
  for (const target of getPaintTargets(project)) {
    const { origin, destination, highlight, aspect } = target[key]!
    target[key] = new Color(
      color.gradient
        ? { swatch, origin, destination, highlight, aspect }
        : { swatch }
    )
  }
  project.commit('Create Swatch')
  return swatch
}

// Gives the selection or new items colors of their own that look the same.
export function unlinkPaint(project: Project, key: PaintKey) {
  for (const target of getPaintTargets(project)) {
    const color = target[key]!.clone()
    color.swatch = null
    target[key] = color
  }
  commitStyle(project, 'Unlink Swatch')
}

// The used patterns can't be deleted: unlike colors, what they paint has no
// pattern of its own without them.
export function canDeletePaint(project: Project, paint: Paint) {
  return (
    paint instanceof SwatchDefinition ||
    !project.library.isUsed(paint.key!)
  )
}

// Deletes swatches, whose colors stay as they are, and patterns.
export function deletePaints(project: Project, paints: Paint[]) {
  for (const paint of paints) {
    if (paint instanceof SwatchDefinition) {
      // Paper.js gives all that refer to it colors of their own:
      paint.global = false
    }
  }
  project.library.remove(paints.map(({ key }) => key!))
  project.commit(paints.length > 1 ? 'Delete Swatches' : 'Delete Swatch')
}

export function getUnusedPaints(project: Project) {
  const unused = project.library.getUnused(
    'SwatchDefinition',
    'PatternDefinition'
  )
  return getPaints(project).filter(({ key }) => unused.includes(key!))
}

// What is painted: groups pass their paints on to what they hold, except for
// symbols.
function getPaintTargets(project: Project) {
  const targets = new Set<Item | Style>()
  const add = (target: Item | Style) => {
    if (target instanceof Group) {
      target.children!.forEach(add)
    } else if (!(target instanceof SymbolItem)) {
      targets.add(target)
    }
  }
  getStyleTargets(project).forEach(add)
  return [...targets]
}

function createColor(paint: Paint, target: Item | Style) {
  if (paint instanceof PatternDefinition) {
    return new Color({ pattern: paint })
  } else if (paint.gradient) {
    const { leftCenter, center, rightCenter } = (target as Item).bounds
    return new Color({
      swatch: paint,
      origin: paint.gradient.radial ? center : leftCenter,
      destination: rightCenter
    })
  } else {
    return new Color({ swatch: paint })
  }
}
