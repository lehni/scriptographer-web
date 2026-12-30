import { shallowRef } from 'vue'

// Where an artboard lies, in points of the project:
export type Bounds = { x: number; y: number; width: number; height: number }

export type Artboard = {
  readonly id: number
  readonly name: string
  readonly bounds: Readonly<Bounds>
}

// The longest side of an artboard, and also of a picture in browsers:
export const maxSide = 16384

// The sizes that artboards usually have, in points:
export const presets: Record<string, [width: number, height: number]> = {
  'A5': [420, 595],
  'A4': [595, 842],
  'A3': [842, 1191],
  'Letter': [612, 792],
  'Square 1080': [1080, 1080],
  'HD 1920 × 1080': [1920, 1080]
}

// The name of the preset with the given size, also on its side, or '':
export function getPreset({ width, height }: Omit<Bounds, 'x' | 'y'>) {
  const isSize = (w: number, h: number) => w === width && h === height
  return (
    Object.keys(presets).find(name => {
      const [w, h] = presets[name]
      return isSize(w, h) || isSize(h, w)
    }) ?? ''
  )
}

// The artboards of a project, in order, one of which is active. They never
// change in place: each change makes a new list, which steps of the history
// keep. Ids are not used again. Views that read them update with each change,
// also before that is a step, as while a script animates.
export class Artboards {
  #list = shallowRef<readonly Artboard[]>([])
  #active = shallowRef(0)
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
    this.#list.value = list
    this.#active.value = list[0].id
    this.#nextId = Math.max(...list.map(({ id }) => id)) + 1
  }

  get list() {
    return this.#list.value
  }

  // When the active artboard goes, the closest one before it becomes active,
  // or else the first:
  set list(list) {
    const ids = new Set(list.map(({ id }) => id))
    const index = this.list.indexOf(this.active)
    const active = this.list
      .slice(0, index + 1)
      .findLast(({ id }) => ids.has(id))
    this.#active.value = (active ?? list[0]).id
    this.#list.value = list
  }

  get active() {
    return this.get(this.#active.value)
  }

  activate(id: number) {
    this.#active.value = this.get(id).id
  }

  // Where artboards overlap, the active one stays active, and otherwise the
  // upper one becomes it, which is the last in the list.
  activateAt(point: { x: number; y: number }) {
    const isAt = ({ bounds: { x, y, width, height } }: Artboard) => (
      point.x >= x &&
      point.x <= x + width &&
      point.y >= y &&
      point.y <= y + height
    )
    const artboard = isAt(this.active) ? null : this.list.findLast(isAt)
    if (artboard) {
      this.activate(artboard.id)
    }
  }

  get(id: number) {
    const artboard = this.list.find(artboard => artboard.id === id)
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
      name: name || getDefaultName(this.list.length),
      bounds
    }
    this.list = [...this.list, artboard]
    return artboard
  }

  set(id: number, { name, bounds }: Partial<Omit<Artboard, 'id'>>) {
    const artboard = this.get(id)
    if (bounds) {
      checkBounds(bounds)
    }
    this.list = this.list.map((entry, index) =>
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

  // Moves an artboard in the list to before the one at the given index, or to
  // the end.
  move(id: number, index: number) {
    const artboard = this.get(id)
    const isOther = (entry: Artboard) => entry !== artboard
    this.list = [
      ...this.list.slice(0, index).filter(isOther),
      artboard,
      ...this.list.slice(index).filter(isOther)
    ]
  }

  remove(id: number) {
    const artboard = this.get(id)
    if (this.list.length > 1) {
      this.list = this.list.filter(entry => entry !== artboard)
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

export function checkBounds({ x, y, width, height }: Bounds) {
  const isSide = (side: number) => (
    Number.isFinite(side) && side >= 1 && side <= maxSide
  )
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
