import { ref, watchSyncEffect } from 'vue'
import type { Storage } from '../storage/Storage.ts'

export type Appearance = 'system' | 'light' | 'dark'

// The appearance the person chose, kept with the settings. The stylesheets
// give each colour as a pair, and the root's color-scheme picks one of them,
// or leaves the choice to the system.
export function useAppearance(storage: Storage) {
  const appearance = ref<Appearance>('system')
  const loaded = storage.getSetting('appearance').then(value => {
    appearance.value = (value as Appearance | undefined) ?? appearance.value
  })
  watchSyncEffect(() => {
    document.documentElement.style.colorScheme =
      appearance.value === 'system' ? '' : appearance.value
  })
  return {
    appearance,
    loaded,
    setAppearance(value: Appearance) {
      appearance.value = value
      return storage.setSetting('appearance', value)
    }
  }
}
