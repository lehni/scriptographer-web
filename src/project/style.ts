import { Color, Layer, SymbolItem } from 'paper/hosted'
import type { Project } from './Project.ts'

// What stands for the values of several items that differ:
export const mixed: unique symbol = Symbol('mixed')

export const styleKeys = [
  'fillColor',
  'strokeColor',
  'strokeWidth',
  'strokeCap',
  'strokeJoin',
  'miterLimit',
  'strokeAlignment'
] as const

export type StyleKey = (typeof styleKeys)[number]
export type PaintKey = 'fillColor' | 'strokeColor'

// The value that all the given ones share, or `mixed`:
export function getShared<T>(values: T[]): T | typeof mixed {
  const [first, ...others] = values
  return (
    first !== undefined &&
    others.every(value =>
      value instanceof Color
        ? value.equals(first as Color | null)
        : value === first
    )
  )
    ? first
    : mixed
}

// The selected items whose style shows and changes, or else the style of
// new items. What symbols hold has its own:
export function getStyleTargets(project: Project) {
  const items = project.selectedItems.filter(
    item => !(item instanceof Layer || item instanceof SymbolItem)
  )
  return items.length ? items : [project.currentStyle]
}

export function getStyle<K extends StyleKey>(project: Project, key: K) {
  return getShared(getStyleTargets(project).map(target => target[key]))
}

// The style of new items makes no history step, so we tell of its change:
export function commitStyle(project: Project, label: string) {
  if (!project.commit(label)) {
    project.emit('commit')
  }
}
