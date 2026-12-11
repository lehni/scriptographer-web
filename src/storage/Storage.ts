export type Kind = 'script' | 'document'

export type Entry = { url: string; owner: string; modified: number }

// What a person owns, wherever it is kept: scripts and documents by URL, and
// settings by name.
export interface Storage {
  // The entries of a kind whose URLs start with `directory`, sorted by URL:
  list(kind: Kind, directory?: string): Promise<Entry[]>
  read(url: string): Promise<Uint8Array | null>
  write(url: string, bytes: Uint8Array): Promise<void>
  remove(url: string): Promise<void>
  rename(url: string, to: string): Promise<void>
  getSetting(name: string): Promise<unknown>
  setSetting(name: string, value: unknown): Promise<void>
}
