import { reactive, shallowRef } from 'vue'
import type { Storage } from '../storage/Storage.ts'

const directory = 'scriptographer://local/scripts/'
const saveDelay = 500

// The person's scripts, kept in memory, as Core's bundle reads the modules
// that scripts import synchronously, and saved to the storage as they change.
export function useScripts(storage: Storage) {
  // Reactive, so that what is derived from the sources follows edits:
  const sources = reactive(new Map<string, string>())
  const urls = shallowRef<string[]>([])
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

  function getFreeURL(name: string) {
    const [, base, extension] = name.match(/^(.*?)(\.[^.]*)?$/)!
    let url = `${directory}${name}`
    for (let i = 2; sources.has(url); i++) {
      url = `${directory}${base} ${i}${extension ?? ''}`
    }
    return url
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

  return {
    urls,
    add,

    // Loads the scripts of the storage, or adds the given ones, by name,
    // when it has none yet.
    async load(defaults: Record<string, string> = {}) {
      const entries = await storage.list('script', directory)
      if (entries.length) {
        for (const { url } of entries) {
          sources.set(url, decoder.decode((await storage.read(url))!))
        }
        update()
      } else {
        add(defaults)
      }
    },

    read(url: string) {
      return sources.get(url) ?? null
    },

    write(url: string, source: string) {
      sources.set(url, source)
      scheduleSave(url)
    },

    create(name = 'Untitled.js') {
      const url = getFreeURL(name)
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

// A script that handles the mouse is a tool, and shows in the toolbar:
export function isTool(source: string) {
  return /\bfunction\s+onMouse(Down|Drag|Up|Move)\b/.test(source)
}

// The file name of a script's URL, as people see it:
export function getFileName(url: string) {
  return decodeURIComponent(url.split('/').at(-1)!)
}

// 'scriptographer://local/scripts/tools/Wobble.js' is 'Wobble':
export function getScriptName(url: string) {
  return getFileName(url).replace(/\.[^.]+$/, '')
}
