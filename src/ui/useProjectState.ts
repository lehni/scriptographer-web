import { onScopeDispose, shallowRef } from 'vue'
import type { Project } from '../project/Project.ts'

// A counter that grows with each commit of the project, for views that read
// the project: they read it to update with it.
export function useProjectState(project: Project) {
  const version = shallowRef(0)
  const update = () => version.value++
  project.on('commit', update)
  onScopeDispose(() => project.off('commit', update))
  return version
}
