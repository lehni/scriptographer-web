import { PaperScope } from 'paper/hosted'
import type { Project } from 'paper/hosted'
import 'paper/paperscript'

// The shell's own scope, which holds its projects and their views. Each
// script runs in a scope of its own, see createScriptScope().
export const scope = new PaperScope()

// A scope for one script, with tools and settings of its own, on a project
// of the shell.
export function createScriptScope(project: Project): PaperScope {
  // New scopes activate themselves:
  const scriptScope = new PaperScope()
  scriptScope.project = project
  scope.activate()
  return scriptScope
}
