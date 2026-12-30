import { PaperScope } from 'paper/hosted'
import { scope } from '../scope.ts'
import { Project } from './Project.ts'

// Calls `work` with a new project that nobody sees, and which is gone after
// it, and returns what it does. The open project stays the one that new
// items go to.
export function withScratchProject<T>(work: (project: Project) => T): T {
  // Scopes activate themselves:
  const scratch = new PaperScope()
  try {
    return work(new Project())
  } finally {
    scratch.remove()
    scope.activate()
  }
}
