import { PaperScope, use } from 'paper/hosted'
import type { Project } from 'paper/hosted'
import 'paper/paperscript'
import { webGpuRenderer } from 'paper/renderers/webgpu'

use(webGpuRenderer)

// The shell's own scope, which holds its projects and their views. Each
// script runs in a scope of its own, see createScriptScope().
export const scope = new PaperScope()

// How close to an item a click still hits it, in pixels of the view:
const hitTolerance = 4

// A scope for one script, with tools and settings of its own, on a project
// of the shell.
export function createScriptScope(project: Project): PaperScope {
  // New scopes activate themselves:
  const scriptScope = new PaperScope()
  scriptScope.project = project
  // Tools pick what lies this close to the pointer, at any zoom:
  scriptScope.settings.hitTolerance = hitTolerance
  scope.activate()
  return scriptScope
}
