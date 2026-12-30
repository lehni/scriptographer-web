import type { Entry, Kind, Storage } from './Storage.ts'

type StoredEntry = Entry & { kind: Kind; bytes: Uint8Array }

// Storage in the browser's IndexedDB, for one person without an account:
// URLs are scriptographer://local/scripts/… and …/projects/…
export class BrowserStorage implements Storage {
  #database: Promise<IDBDatabase>
  #isPersistent = false
  // To the other tabs, which never hear their own messages:
  #channel: BroadcastChannel

  constructor(name = 'scriptographer') {
    this.#channel = new BroadcastChannel(name)
    const request = indexedDB.open(name, 1)
    request.onupgradeneeded = () => {
      const database = request.result
      database
        .createObjectStore('entries', { keyPath: 'url' })
        .createIndex('kind', 'kind')
      database.createObjectStore('settings')
    }
    this.#database = toPromise(request)
  }

  async list(kind: Kind, directory = ''): Promise<Entry[]> {
    const entries: StoredEntry[] = await toPromise(
      (await this.#getStore('entries')).index('kind').getAll(kind)
    )
    // The entries of an index come sorted by their key, the URL:
    return entries
      .filter(({ url }) => url.startsWith(directory))
      .map(({ url, owner, modified }) => ({ url, owner, modified }))
  }

  async read(url: string): Promise<Uint8Array | null> {
    const entry: StoredEntry | undefined = await toPromise(
      (await this.#getStore('entries')).get(url)
    )
    return entry?.bytes ?? null
  }

  async write(url: string, bytes: Uint8Array): Promise<void> {
    const entry = createEntry(url, bytes)
    // Browsers may clear what they keep, unless they are asked not to. Some
    // ask the person, so not before there is a project to keep:
    if (entry.kind === 'project' && !this.#isPersistent) {
      this.#isPersistent = true
      navigator.storage?.persist().catch(() => {})
    }
    await toPromise((await this.#getStore('entries', true)).put(entry))
    this.#channel.postMessage(url)
  }

  async remove(url: string): Promise<void> {
    await toPromise((await this.#getStore('entries', true)).delete(url))
    this.#channel.postMessage(url)
  }

  // In one transaction, so the entry is never there twice or not at all:
  async rename(url: string, to: string): Promise<void> {
    const store = await this.#getStore('entries', true)
    const entry: StoredEntry = await toPromise(store.get(url))
    store.put(createEntry(to, entry.bytes))
    await toPromise(store.delete(url))
    this.#channel.postMessage(url)
    this.#channel.postMessage(to)
  }

  async getSetting(name: string): Promise<unknown> {
    return toPromise((await this.#getStore('settings')).get(name))
  }

  async setSetting(name: string, value: unknown): Promise<void> {
    await toPromise((await this.#getStore('settings', true)).put(value, name))
    this.#channel.postMessage(name)
  }

  onChange(listener: (key: string) => void) {
    this.#channel.addEventListener('message', ({ data }) => listener(data))
  }

  async #getStore(name: string, isWriting = false) {
    return (await this.#database)
      .transaction(name, isWriting ? 'readwrite' : 'readonly')
      .objectStore(name)
  }
}

function createEntry(url: string, bytes: Uint8Array): StoredEntry {
  const [, kind] = (
    url.match(/^scriptographer:\/\/local\/(script|project)s\//) ?? []
  )
  if (kind) {
    return {
      url,
      kind: kind as Kind,
      owner: 'local',
      modified: Date.now(),
      bytes
    }
  } else {
    throw new Error(`Invalid URL: '${url}'.`)
  }
}

function toPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}
