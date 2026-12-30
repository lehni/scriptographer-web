import { projectsDirectory as directory } from '../storage/Storage.ts'

// The address of a project in the app: '#project=' and its name. What comes
// after the hash never reaches a server.
export function createProjectHash(url: string) {
  return `#project=${encodeURIComponent(url.slice(directory.length))}`
}

// The URL of the project that `hash` leads to, or null:
export function readProjectHash(hash: string) {
  const [, name] = hash.match(/^#project=(.+)$/) ?? []
  if (name) {
    try {
      return createProjectURL(decodeURIComponent(name))
    } catch {
      // An address that broke on its way:
    }
  }
  return null
}

// Throws an error for a name that can't be one:
export function createProjectURL(name: string) {
  if (!name) {
    throw new Error('Projects need a name.')
  } else if (name.includes('/')) {
    throw new Error("The names of projects can't contain slashes.")
  } else {
    return `${directory}${name}`
  }
}
