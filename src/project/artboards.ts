// Where an artboard lies, in points of the project:
export type Bounds = { x: number; y: number; width: number; height: number }

export type Artboard = {
  readonly id: number
  readonly name: string
  readonly bounds: Readonly<Bounds>
}

const maxSide = 16384

// The artboards of a project, in order, one of which is active. They never
// change in place: each change makes a new list, which steps of the history
// keep. Ids are not used again.
export class Artboards {
  #list: readonly Artboard[]
  #active: number
  #nextId: number

  constructor(
    list: readonly Artboard[] = [
      {
        id: 1,
        name: getDefaultName(0),
        bounds: { x: 0, y: 0, width: 800, height: 600 }
      }
    ]
  ) {
    this.#list = list
    this.#active = list[0].id
    this.#nextId = Math.max(...list.map(({ id }) => id)) + 1
  }

  get list() {
    return this.#list
  }

  // When the active artboard goes, the closest one before it becomes active,
  // or else the first:
  set list(list) {
    const ids = new Set(list.map(({ id }) => id))
    const index = this.#list.indexOf(this.active)
    const active = this.#list
      .slice(0, index + 1)
      .findLast(({ id }) => ids.has(id))
    this.#active = (active ?? list[0]).id
    this.#list = list
  }

  get active() {
    return this.get(this.#active)
  }

  activate(id: number) {
    this.#active = this.get(id).id
  }

  get(id: number) {
    const artboard = this.#list.find(artboard => artboard.id === id)
    if (artboard) {
      return artboard
    } else {
      throw new Error(`Unknown artboard: '${id}'.`)
    }
  }

  // Adds an artboard at the end. Without a name, its position names it.
  add({ name, bounds }: Omit<Artboard, 'id'>) {
    checkBounds(bounds)
    const artboard = {
      id: this.#nextId++,
      name: name || getDefaultName(this.#list.length),
      bounds
    }
    this.list = [...this.#list, artboard]
    return artboard
  }

  set(id: number, { name, bounds }: Partial<Omit<Artboard, 'id'>>) {
    const artboard = this.get(id)
    if (bounds) {
      checkBounds(bounds)
    }
    this.list = this.#list.map((entry, index) =>
      entry === artboard
        ? {
            id,
            name:
              name === undefined
                ? entry.name
                : name || getDefaultName(index),
            bounds: bounds ?? entry.bounds
          }
        : entry
    )
  }

  remove(id: number) {
    const artboard = this.get(id)
    if (this.#list.length > 1) {
      this.list = this.#list.filter(entry => entry !== artboard)
    } else {
      throw new Error(`Unable to remove '${artboard.name}': it is the last.`)
    }
  }
}

export function isSameArtboards(
  a: readonly Artboard[],
  b: readonly Artboard[]
) {
  return a === b || JSON.stringify(a) === JSON.stringify(b)
}

function getDefaultName(index: number) {
  return `Artboard ${index + 1}`
}

function checkBounds({ x, y, width, height }: Bounds) {
  const isSide = (side: number) => side >= 1 && side <= maxSide
  if (
    !Number.isFinite(x) ||
    !Number.isFinite(y) ||
    !isSide(width) ||
    !isSide(height)
  ) {
    throw new Error(
      `Invalid artboard bounds: '${[x, y, width, height].join(', ')}'.`
    )
  }
}
