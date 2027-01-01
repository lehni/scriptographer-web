import { Group } from 'paper/hosted'
import type { Item } from 'paper/hosted'
import { scope } from '../scope.ts'
import { checkFile } from './checkFile.ts'
import { getSelection, getTarget } from './edit.ts'
import {
  fileVersion,
  getEntries,
  loadNodes,
  parseFile,
  serializeEntries
} from './file.ts'
import type { Project } from './Project.ts'

// How the clipboard holds items between projects, next to the SVG for other
// apps, which has neither symbols nor swatches to go on with.
export const clipboardType = 'application/x-scriptographer'

// The selection as the file of a project that has nothing else, with the
// definitions that it uses.
export function copyItems(project: Project) {
  const serialize = (item: Item): string => {
    const children = item instanceof Group ? item.children!.map(serialize) : []
    return `[${project.exportContent(item)},[${children.join(',')}]]`
  }
  const nodes = getSelection(project).map(serialize).join(',')
  const definitions = serializeEntries(project.library.getUsed(nodes))
  return `{"version":${fileVersion},${definitions},"layers":[[{"$Layer":{}},[${
    nodes
  }]]]}`
}

// Adds the items to the focused group or layer, selected, and the definitions that the
// project doesn't have yet. Throws an error for what isn't from a project, as
// other pages can write to the clipboard too.
export function pasteItems(project: Project, json: string) {
  checkFile(new TextEncoder().encode(json))
  scope.activate()
  const file = parseFile(json)
  project.library.add(getEntries(file))
  project.deselectAll()
  const [[, nodes]] = file.layers
  for (const item of loadNodes(project, nodes, getTarget(project))) {
    // What was selected inside of it was copied too:
    item.fullySelected = false
    item.selected = true
  }
  project.commit('Paste')
}
