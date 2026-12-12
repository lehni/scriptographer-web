import { onScopeDispose, shallowRef } from 'vue'
import type { Project } from '../project/Project.ts'

// A counter that grows with each change of the project's records, for views
// that read the project: they read it to update with it.
export function useProjectState(project: Project) {
  const version = shallowRef(0)
  const update = () => version.value++
  project.on('change', update)
  onScopeDispose(() => project.off('change', update))
  return version
}
