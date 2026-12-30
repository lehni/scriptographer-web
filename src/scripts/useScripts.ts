import { reactive, shallowRef } from 'vue'
import {
  builtInDirectory,
  getFreeURL,
  scriptsDirectory as directory
} from '../storage/Storage.ts'
import type { Storage } from '../storage/Storage.ts'

const saveDelay = 500

// The person's scripts, kept in memory, as Core's bundle reads the modules
// that scripts import synchronously, and saved to the storage as they change.
// The scripts in `builtIn`, by name, come with the app: they can be read and
// run, but not changed, and aren't stored.
export function useScripts(
  storage: Storage,
  builtIn: Record<string, string> = {}
) {
  // Reactive, so that what is derived from the sources follows edits:
  const sources = reactive(new Map<string, string>())
  const builtInSources = new Map(
    Object.entries(builtIn).map(([name, source]) => [
      `${builtInDirectory}${name}`,
      source
    ])
  )
  const urls = shallowRef<string[]>([])
  // The examples that were added, by URL, as they were then, to tell the
  // ones the person changed since. Null for those of older storages, of
  // which this isn't known.
  let examples: Record<string, string | null> = {}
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

  // Takes over what is stored of a script or the ones that run at startup, as
  // other tabs change them. What happens here meanwhile wins:
  async function follow(key: string) {
    if (key.startsWith(directory)) {
      const source = sources.get(key)
      const bytes = await storage.read(key)
      if (!timers.has(key) && sources.get(key) === source) {
        if (bytes) {
          sources.set(key, decoder.decode(bytes))
        } else {
          sources.delete(key)
        }
        update()
      }
    } else if (key === 'startup') {
      startup.value = (await storage.getSetting('startup')) as string[]
    }
  }

  // Adds the given examples by name, the ones it doesn't have yet:
  function add(scripts: Record<string, string>) {
    const added = Object.entries(scripts)
      .map(([name, source]) => [`${directory}${name}`, source])
      .filter(([url]) => !sources.has(url))
    for (const [url, source] of added) {
      sources.set(url, source)
      examples[url] = source
      save(url)
    }
    track(storage.setSetting('examples', examples))
    update()
    return added.map(([url]) => url)
  }

  function setStartupURLs(urls: string[]) {
    startup.value = urls
    track(storage.setSetting('startup', urls))
  }

  return {
    urls,
    builtIn: [...builtInSources.keys()].sort(),
    startup,
    add,

    // Loads the scripts of the storage and brings the given examples, by
    // name, up to date: new ones are added, and those that the person didn't
    // change follow the app's. Removed ones stay removed.
    async load(current: Record<string, string> = {}) {
      storage.onChange(follow)
      for (const { url } of await storage.list('script', directory)) {
        await follow(url)
      }
      const stored = (await storage.getSetting('examples')) as
        typeof examples | undefined
      const marked = ((await storage.getSetting('startup')) ?? []) as string[]
      // A storage with scripts but no record of the examples is from before
      // there was one:
      const isOld = !stored && sources.size > 0
      examples = stored ?? {}
      for (const [name, source] of Object.entries(current)) {
        const url = `${directory}${name}`
        if (isOld) {
          examples[url] = sources.get(url) === source ? source : null
        } else if (
          url in examples
            ? sources.get(url) === examples[url]
            : !sources.has(url)
        ) {
          sources.set(url, source)
          examples[url] = source
          save(url)
        }
      }
      track(storage.setSetting('examples', examples))
      update()
      // Older storages hold copies of what is built in now, which ran at
      // startup: the built-in ones do so in their place.
      startup.value = marked.filter(
        url => sources.has(url) && !(isOld && getFileName(url) in builtIn)
      )
    },

    setStartup(url: string, isStartup: boolean) {
      const others = startup.value.filter(entry => entry !== url)
      setStartupURLs(isStartup ? [...others, url] : others)
    },

    read(url: string) {
      return sources.get(url) ?? builtInSources.get(url) ?? null
    },

    // The person's own copy of a built-in script, by the same name, made
    // when there is none yet:
    duplicate(url: string) {
      const to = `${directory}${getFileName(url)}`
      if (!sources.has(to)) {
        sources.set(to, builtInSources.get(url)!)
        save(to)
        update()
      }
      return to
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

export function isBuiltIn(url: string) {
  return url.startsWith(builtInDirectory)
}

// The file name of a script's URL, or the name of a project:
export function getFileName(url: string) {
  return url.split('/').at(-1)!
}

// 'scriptographer://local/scripts/tools/Wobble.js' is 'Wobble':
export function getScriptName(url: string) {
  return getFileName(url).replace(/\.[^.]+$/, '')
}
