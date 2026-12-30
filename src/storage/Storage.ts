export type Kind = 'script' | 'project'

export type Entry = { url: string; owner: string; modified: number }

export const scriptsDirectory = 'scriptographer://local/scripts/'
// The scripts that come with the app, which aren't stored:
export const builtInDirectory = 'scriptographer://app/scripts/'
export const projectsDirectory = 'scriptographer://local/projects/'

// What a person owns, wherever it is kept: scripts and projects by URL, and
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
  // Calls `listener` with the URL or the name of the setting that changed in
  // another tab, once that is stored:
  onChange(listener: (key: string) => void): void
}

// 'Untitled.js' in `directory`, or 'Untitled 2.js' and on where it is taken.
// What follows the dot in 'Poster 1.5' is no extension:
export function getFreeURL(
  directory: string,
  name: string,
  isTaken: (url: string) => boolean
) {
  const [, base, extension = ''] = name.match(/^(.*?)(\.[a-z]\w*)?$/i)!
  let url = `${directory}${name}`
  for (let i = 2; isTaken(url); i++) {
    url = `${directory}${base} ${i}${extension}`
  }
  return url
}
