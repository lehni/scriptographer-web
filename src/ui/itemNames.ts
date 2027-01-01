import type { Item } from 'paper/hosted'
import type { Project } from '../project/Project.ts'

// What people call the kinds of items:
const names: Record<string, string> = {
  PointText: 'Text',
  CompoundPath: 'Compound Path',
  Raster: 'Image',
  SymbolItem: 'Symbol'
}

export function getItemName(item: Item) {
  const { openSymbol } = item.project as Project
  return openSymbol?.group === item
    ? openSymbol.symbol.name || 'Symbol'
    : item.name || names[item.className] || item.className
}
