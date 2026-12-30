import { onScopeDispose, ref, shallowRef } from 'vue'
import { getFileName } from '../scripts/useScripts.ts'
import { takeLock } from '../storage/locks.ts'
import { getFreeURL, projectsDirectory } from '../storage/Storage.ts'
import type { Storage } from '../storage/Storage.ts'
import {
  createProjectHash,
  createProjectURL,
  readProjectHash
} from './address.ts'

// The project that is open in this tab, one of those in the storage. Each is
// open in one tab at a time, as each tab saves the whole of it. Only a page
// that loads waits for another tab: all else takes what is free, and leaves
// everything as it is where it isn't.
export function useProjects({
  storage,
  save,
  close,
  discard
}: {
  storage: Storage
  // Saves the open project, also when it didn't change:
  save(): Promise<void>
  // Ends the work on the open project and saves what changed:
  close(): Promise<void>
  // Ends the work on it without saving:
  discard(): void
}) {
  const url = ref('')
  const file = shallowRef<Uint8Array>()
  // Changes when another project opens, for a new view:
  const key = ref(0)
  // The project that a loading page waits for:
  const waiting = ref<string | null>(null)
  // Lets the open project go:
  let release: () => void = () => {}
  let isBusy = false

  onScopeDispose(() => release())

  // One at a time, as each takes and lets go of locks:
  async function runAlone(work: () => Promise<void>) {
    if (!isBusy) {
      isBusy = true
      try {
        await work()
      } finally {
        isBusy = false
      }
    }
  }

  async function take(url: string) {
    const releaseNew = await takeLock(url)
    if (releaseNew) {
      return releaseNew
    } else {
      throw new Error(`'${getFileName(url)}' is open in another tab.`)
    }
  }

  // Takes a project that is neither stored nor open in another tab, named
  // `name` or 'name 2' and on:
  async function takeFree(name: string) {
    createProjectURL(name)
    const entries = await storage.list('project', projectsDirectory)
    const taken = new Set(entries.map(entry => entry.url))
    while (true) {
      const url = getFreeURL(projectsDirectory, name, url => taken.has(url))
      const releaseNew = await takeLock(url)
      // Another tab may have stored it since, and left it:
      if (releaseNew && !(await storage.read(url))) {
        return [url, releaseNew] as const
      }
      releaseNew?.()
      taken.add(url)
    }
  }

  function setURL(to: string) {
    url.value = to
    history.replaceState(null, '', createProjectHash(to))
    storage.setSetting('project', to)
  }

  // Shows a project whose lock is taken, in place of the open one:
  async function show(to: string, releaseNew: () => void) {
    try {
      file.value = (await storage.read(to)) ?? undefined
    } catch (error) {
      releaseNew()
      throw error
    }
    release = releaseNew
    setURL(to)
    key.value++
  }

  // Leaves the open project for one whose lock is taken, unless it can't be
  // saved. A new one is stored with `bytes` first:
  async function change(
    to: string,
    releaseNew: () => void,
    bytes?: Uint8Array
  ) {
    const releaseOld = release
    try {
      await close()
      if (bytes) {
        await storage.write(to, bytes)
      }
    } catch (error) {
      releaseNew()
      throw error
    }
    await show(to, releaseNew)
    releaseOld()
  }

  return {
    url,
    file,
    key,
    waiting,

    // Opens the first project of a page: the one of its address, or else the
    // one open last. Where another tab has that one, a new one opens.
    async load() {
      const addressed = readProjectHash(location.hash)
      if (addressed) {
        let releaseNew = await takeLock(addressed)
        if (!releaseNew) {
          waiting.value = addressed
          releaseNew = await takeLock(addressed, { shouldWait: true })
          waiting.value = null
        }
        await show(addressed, releaseNew!)
      } else {
        const last = (await storage.getSetting('project')) as string | undefined
        const releaseNew = last && (await takeLock(last))
        if (releaseNew) {
          await show(last, releaseNew)
        } else {
          await show(...(await takeFree('Untitled')))
        }
      }
    },

    // Leaves the project that the page waits for, for a new one:
    async stopWaiting() {
      // The lock goes with this page:
      const [url] = await takeFree('Untitled')
      history.replaceState(null, '', createProjectHash(url))
      location.reload()
    },

    open: (to: string) =>
      runAlone(async () => {
        if (to !== url.value) {
          await change(to, await take(to))
        }
      }),

    // A name for a new project that is free, for the person to change:
    async suggestName() {
      const [url, releaseNew] = await takeFree('Untitled')
      releaseNew()
      return getFileName(url)
    },

    // Stores a project under `name`, or the next free one, and opens it:
    add: (name: string, bytes: Uint8Array) =>
      runAlone(async () => {
        const [to, releaseNew] = await takeFree(name)
        await change(to, releaseNew, bytes)
      }),

    rename: (name: string) =>
      runAlone(async () => {
        const from = url.value
        const to = createProjectURL(name)
        const releaseNew = await take(to)
        try {
          if (await storage.read(to)) {
            throw new Error(`Unable to rename: '${name}' exists.`)
          }
          // Also what was never saved has something to rename then:
          await save()
          const renamed = storage.rename(from, to)
          // Before it's done, so that what changes meanwhile is saved by the
          // new name, and after it:
          setURL(to)
          await renamed
        } catch (error) {
          if (url.value === to) {
            setURL(from)
          }
          releaseNew()
          throw error
        }
        release()
        release = releaseNew
      }),

    // Deletes the open project, and opens the first one that is free:
    remove: () =>
      runAlone(async () => {
        const removed = url.value
        discard()
        await storage.remove(removed)
        release()
        for (const entry of await storage.list('project', projectsDirectory)) {
          const releaseNew = await takeLock(entry.url)
          if (releaseNew) {
            return show(entry.url, releaseNew)
          }
        }
        await show(...(await takeFree('Untitled')))
      })
  }
}
