import { reactive, shallowRef } from 'vue'
import {
  getFreeURL,
  scriptsDirectory as directory
} from '../storage/Storage.ts'
import type { Storage } from '../storage/Storage.ts'

const saveDelay = 500

// The person's scripts, kept in memory, as Core's bundle reads the modules
// that scripts import synchronously, and saved to the storage as they change.
export function useScripts(storage: Storage) {
  // Reactive, so that what is derived from the sources follows edits:
  const sources = reactive(new Map<string, string>())
  const urls = shallowRef<string[]>([])
  // The scripts that run when the app starts, in their order:
  const startup = shallowRef<string[]>([])
  // What waits to be saved, by URL: the timer, and the work once it runs.
  const timers = new Map<string, ReturnType<typeof setTimeout>>()
  const pending = new Set<Promise<void>>()
  const encoder = new TextEncoder()
  const decoder = new TextDecoder()

  function update() {
    urls.value = [...sources.keys()].sort()
  }

  function track(promise: Promise<void>) {
    pending.add(promise)
    promise.finally(() => pending.delete(promise))
  }

  function save(url: string) {
    clearTimeout(timers.get(url))
    timers.delete(url)
    track(storage.write(url, encoder.encode(sources.get(url))))
  }

  function scheduleSave(url: string) {
    clearTimeout(timers.get(url))
    timers.set(
      url,
      setTimeout(() => save(url), saveDelay)
    )
  }

  // Adds the given scripts by name, the ones it doesn't have yet:
  function add(scripts: Record<string, string>) {
    const added = Object.entries(scripts)
      .map(([name, source]) => [`${directory}${name}`, source])
      .filter(([url]) => !sources.has(url))
    for (const [url, source] of added) {
      sources.set(url, source)
      save(url)
    }
    update()
    return added.map(([url]) => url)
  }

  function setStartupURLs(urls: string[]) {
    startup.value = urls
    track(storage.setSetting('startup', urls))
  }

  return {
    urls,
    startup,
    add,

    // Loads the scripts of the storage, or adds the given ones, by name,
    // when it has none yet. The scripts named in `startupNames` run at
    // startup until the person marks others.
    async load(
      defaults: Record<string, string> = {},
      startupNames: string[] = []
    ) {
      const entries = await storage.list('script', directory)
      if (entries.length) {
        for (const { url } of entries) {
          sources.set(url, decoder.decode((await storage.read(url))!))
        }
        update()
      } else {
        add(defaults)
      }
      const marked = (await storage.getSetting('startup')) as
        string[] | undefined
      startup.value = (
        marked ?? startupNames.map(name => `${directory}${name}`)
      ).filter(url => sources.has(url))
    },

    setStartup(url: string, isStartup: boolean) {
      const others = startup.value.filter(entry => entry !== url)
      setStartupURLs(isStartup ? [...others, url] : others)
    },

    read(url: string) {
      return sources.get(url) ?? null
    },

    write(url: string, source: string) {
      sources.set(url, source)
      scheduleSave(url)
    },

    create(name = 'Untitled.js') {
      const url = getFreeURL(directory, name, url => sources.has(url))
      sources.set(url, '')
      save(url)
      update()
      return url
    },

    rename(url: string, name: string) {
      const to = `${directory}${/\.[^.]+$/.test(name) ? name : `${name}.js`}`
      if (to === url) {
        return url
      } else if (sources.has(to)) {
        throw new Error(
          `Unable to rename: '${to.slice(directory.length)}' exists.`
        )
      } else {
        const source = sources.get(url)!
        clearTimeout(timers.get(url))
        timers.delete(url)
        sources.delete(url)
        sources.set(to, source)
        if (startup.value.includes(url)) {
          setStartupURLs(
            startup.value.map(entry => (entry === url ? to : entry))
          )
        }
        track(
          storage
            .write(url, encoder.encode(source))
            .then(() => storage.rename(url, to))
        )
        update()
        return to
      }
    },

    remove(url: string) {
      clearTimeout(timers.get(url))
      timers.delete(url)
      sources.delete(url)
      track(storage.remove(url))
      if (startup.value.includes(url)) {
        setStartupURLs(startup.value.filter(entry => entry !== url))
      }
      update()
    },

    // Saves what waits to be saved, now.
    async flush() {
      for (const url of [...timers.keys()]) {
        save(url)
      }
      await Promise.all(pending)
    }
  }
}

export type Scripts = ReturnType<typeof useScripts>

// The file name of a script's URL, as people see it:
export function getFileName(url: string) {
  return decodeURIComponent(url.split('/').at(-1)!)
}

// 'scriptographer://local/scripts/tools/Wobble.js' is 'Wobble':
export function getScriptName(url: string) {
  return getFileName(url).replace(/\.[^.]+$/, '')
}
