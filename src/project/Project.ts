import { shallowRef } from 'vue'
import {
  ChangeFlag,
  Group,
  Layer,
  Project as PaperProject,
  SymbolItem
} from 'paper/hosted'
import type { ChangeEvent, Item } from 'paper/hosted'

import { Artboards, isSameArtboards } from './artboards.ts'
import type { Artboard } from './artboards.ts'
import { History, Step, isSameList } from './history.ts'
import type { Owner } from './history.ts'
import { Library } from './library.ts'
import type { OpenSymbol } from './OpenSymbol.ts'
import type { DefinitionType, Entry, ProjectChange } from './library.ts'
import { styleKeys } from './style.ts'
import type { PaintKey } from './style.ts'

// The colors in which layers show their selection, starting with Paper.js's
// own:
const layerColors = [
  '#009dec',
  '#e5484d',
  '#2fa84f',
  '#8e5bea',
  '#f08c00',
  '#d6409f',
  '#00a3a3',
  '#8d6e4f'
]

// A project of the shell: a Paper.js project whose items are the document.
// Next to them, it keeps what each item was when its unit of work ended, as
// its own content and the list of its children, and makes a step of its
// history of what the next unit changes, with commit().
export class Project extends PaperProject {
  // Scripts only find artboards in projects with a name, as those of the app:
  name: string | null = null
  // Not `artboards`, which Core adds to projects for scripts:
  sheets = new Artboards()
  // Nor `definitions`, where Paper.js lists them for scripts:
  library = new Library(this)
  history = new History()
  // The paint in front, which swatches and the color keys work on:
  paintKey = shallowRef<PaintKey>('fillColor')
  // The committed state, for the items that the document holds or held:
  #contents = new WeakMap<Item, string>()
  #lists = new WeakMap<Owner, readonly Item[]>()
  #artboards: readonly Artboard[] = this.sheets.list
  #definitions: readonly Entry[] = []
  // What a unit of work changed before an undo or redo took the changes:
  #pending: ProjectChange[] = []
  #hasPendingContent = false
  // While something changes the items over time, as a drag of the shell
  // does, no unit of work ends: all becomes the step of the first commit()
  // after it.
  isHeld = false
  #openSymbol: OpenSymbol | null = null

  constructor(...args: ConstructorParameters<typeof PaperProject>) {
    super(...args)
    // The shell has no document and no renderer of its own, only definitions:
    this.host = {
      draw: true,
      getDefinition: key => this.library.getContent(key),
      getDefinitionKeys: type => this.library.getKeys(type as DefinitionType)
    }
    this.trackChanges = true
    // New items take the current style, as in drawing apps:
    this.currentStyle = { fillColor: 'white', strokeColor: 'black' }
    this.addLayer(new Layer({ insert: false }))
    this.colorLayers()
    this.adopt()
  }

  // The symbol that is being edited, whose group isn't part of the document:
  get openSymbol() {
    return this.#openSymbol
  }

  // Focuses the group, which is or is inside that of the symbol if it has to
  // stay open. Neither is a change of the document.
  enterGroup(group: Group | null, openSymbol: OpenSymbol | null = null) {
    this.#change(() => {
      if (openSymbol !== this.#openSymbol) {
        this.#openSymbol?.close()
        this.#openSymbol = openSymbol
        openSymbol?.open()
      }
      this.focusedGroup = group
    })
  }

  // Exports the document, in which the open symbol is as it is placed.
  exportDocument(options?: Parameters<PaperProject['exportSvg']>[0]) {
    const open = this.#openSymbol
    const { focusedGroup } = this
    let svg!: ReturnType<PaperProject['exportSvg']>
    this.#change(() => {
      open?.group.remove()
      svg = this.exportSvg(options)
      open?.show()
      this.focusedGroup = focusedGroup
    })
    return svg
  }

  // Changes what isn't part of the document, which is no content for a step.
  #change(callback: () => void) {
    this.#hasPendingContent ||= takeContentChange(this)
    callback()
    takeContentChange(this)
  }

  // The committed content of an item and children of an owner, or null for
  // what was never committed.
  getContent(item: Item) {
    return this.#contents.get(item) ?? null
  }

  getChildren(owner: Owner) {
    return this.#lists.get(owner) ?? null
  }

  // The committed artboards.
  getArtboards() {
    return this.#artboards
  }

  // The committed definitions.
  getDefinitions() {
    return this.#definitions
  }

  // Takes all as it is as the committed state, without a step: after loading.
  // `contents` gives the content of items where it is known.
  adopt(contents?: Map<Item, string>) {
    const adopt = (item: Item) => {
      this.#contents.set(item, contents?.get(item) ?? this.exportContent(item))
      if (item instanceof Group) {
        const children = [...item.children!]
        this.#lists.set(item, children)
        children.forEach(adopt)
      }
    }
    const layers = [...this.layers]
    this.#lists.set(this, layers)
    layers.forEach(adopt)
    this.#artboards = this.sheets.list
    this.#definitions = this.library.list
    this.#dropChanges()
  }

  // Ends a unit of work: makes one step to undo of what it changed.
  // Returns whether it did, which a selection alone doesn't: that becomes
  // part of the last step.
  commit(label: string): boolean {
    if (this.isHeld) {
      return false
    }
    this.colorLayers()
    // The changed items, with all that the inserted ones hold, which the
    // changes don't list:
    const open = this.#openSymbol
    const items = new Set<Item>()
    const add = (item: Item, isDeep: boolean) => {
      if (!open?.holds(item)) {
        items.add(item)
        if (isDeep && item instanceof Group) {
          for (const child of item.children!) {
            add(child, true)
          }
        }
      }
    }
    const changes = this.#pending.concat(this.takeChanges()!)
    const isInSymbol = (
      !!open && changes.some(
        ({ item }) => item && open.holds(item)
      )
    )
    const isContentChange = takeContentChange(this) || this.#hasPendingContent
    if (isInSymbol) {
      // Changes the symbol in place of the items, which makes a step by itself:
      this.#change(() => open.write())
      changes.push(...this.takeChanges()!)
    }
    // Before the items are exported, which refer to them by their keys:
    this.library.take(changes)
    for (const { item, flags } of changes) {
      if (item) {
        const changed = getDocumentItem(item)
        const isInserted = changed.isInserted()
        if (isInserted || this.#contents.has(changed)) {
          add(changed, isInserted && !!(flags & ChangeFlag.STRUCTURE))
        }
      }
    }
    this.#pending = []
    this.#hasPendingContent = false
    const step = new Step(label)
    // What the step keeps alive on top of its own texts: the items that
    // entered or left the document, as only it may hold them.
    let bytes = 0
    for (const item of items) {
      const before = this.#contents.get(item)
      const content = this.exportContent(item)
      this.#contents.set(item, content)
      if (item.isInserted()) {
        this.library.bringBack(content)
      }
      if (before === undefined) {
        bytes += content.length
      } else {
        if (content !== before) {
          step.setContent(item, before, content)
        }
        if (!item.parent && !item.isInserted()) {
          bytes += this.#weigh(item)
        }
      }
      if (item instanceof Group) {
        this.#setList(step, item, item.children!)
      }
    }
    this.#setList(step, this, this.layers)
    const { list } = this.sheets
    if (!isSameArtboards(this.#artboards, list)) {
      step.artboards = { before: this.#artboards, after: list }
      this.#artboards = list
    }
    const { list: definitions } = this.library
    if (this.#definitions !== definitions) {
      step.definitions = { before: this.#definitions, after: definitions }
      this.#definitions = definitions
      this.#cleanStyle()
    }
    const isStep = (
      !step.isEmpty &&
      (isContentChange || !!step.artboards || !!step.definitions)
    )
    if (isStep) {
      this.history.push(step, step.getBytes() + bytes)
    } else {
      // The selection belongs to the step that it follows:
      const { last } = this.history
      if (last) {
        for (const [item, { before, after }] of step.contents) {
          last.setContent(item, before, after)
        }
      }
    }
    if (!step.isEmpty || isInSymbol) {
      // The selection's style becomes the one of new items, except for that of
      // symbols, whose content has its own:
      const [selected] = this.selectedItems
      if (
        selected &&
        !(selected instanceof Layer || selected instanceof SymbolItem)
      ) {
        const entries = styleKeys
          .map(key => [key, selected[key]] as const)
          .filter(([, value]) => value !== undefined)
        if (entries.length) {
          this.currentStyle = Object.fromEntries(entries)
        }
      }
      this.emit('commit')
    }
    return isStep
  }

  undo(): boolean {
    return this.#apply(this.history.undo(), 'before')
  }

  redo(): boolean {
    return this.#apply(this.history.redo(), 'after')
  }

  // Brings the items of a step to one of its sides: first to where they
  // were, then to what they were.
  #apply(step: Step | null, side: 'before' | 'after'): boolean {
    if (step) {
      // What a unit of work changed so far is not the step's, and stays for
      // its commit:
      const pending = this.takeChanges()!
      this.#hasPendingContent ||= takeContentChange(this)
      // Out of the way of the items' places. Without it, the group in it that is
      // active would be left:
      const open = this.#openSymbol
      const focusedPath = open ? getPath(open.group, this.focusedGroup) : []
      open?.group.remove()
      // Before the items that refer to them:
      if (step.definitions) {
        // The library learns what they are at now, to bring them back from it.
        // This replaces also what changed since the last step, unlike with
        // items:
        this.library.take(pending)
        this.library.list = this.#definitions = step.definitions[side]
        this.#cleanStyle()
      }
      // All leave before any enters, so that items can swap their places:
      const other = side === 'before' ? 'after' : 'before'
      for (const lists of step.lists.values()) {
        const kept = new Set(lists[side])
        for (const item of lists[other]) {
          if (!kept.has(item)) {
            item.remove()
          }
        }
      }
      for (const [owner, lists] of step.lists) {
        lists[side].forEach((item, index) => insertChild(owner, index, item))
        this.#lists.set(owner, lists[side])
      }
      for (const [item, contents] of step.contents) {
        this.importContent(item, contents[side])
        this.#contents.set(item, contents[side])
      }
      // As with the definitions:
      if (step.artboards) {
        this.sheets.list = this.#artboards = step.artboards[side]
      }
      if (open?.isValid) {
        const getEntry = (list?: readonly Entry[]) =>
          list?.find(({ key }) => key === open.symbol.key)
        const { before, after } = step.definitions ?? {}
        if (getEntry(before) !== getEntry(after)) {
          open.read()
        }
        open.show()
        this.focusedGroup = getGroup(open.group, focusedPath)
      }
      this.#dropChanges()
      // Except in the items that the step took out of the document:
      this.#pending.push(
        ...pending.filter(({ item }) => !item || item.isInserted())
      )
      this.emit('commit')
    }
    return !!step
  }

  // Takes the swatches and patterns that left the library out of the style of
  // new items, which would bring them back:
  #cleanStyle() {
    const style = this.currentStyle
    for (const key of ['fillColor', 'strokeColor'] as const) {
      const color = style[key]
      const paint = color?.swatch ?? color?.pattern
      if (paint?.key && !this.library.has(paint.key)) {
        if (color!.swatch) {
          const own = color!.clone()
          own.swatch = null
          style[key] = own
        } else {
          style[key] = null
        }
      }
    }
  }

  // Gives each layer that is new to the committed state the color that the
  // fewest others have, unless it comes with its own. The layers keep it in
  // their data, since their style isn't saved once they hold items.
  colorLayers() {
    for (const layer of this.layers) {
      if (!this.#contents.has(layer)) {
        const used = this.layers.map(it => it.data.selectionColor)
        const counts = layerColors.map(
          color => used.filter(it => it === color).length
        )
        const color: string = (layer.data.selectionColor ??= (
          layer.selectedColor?.toCss(true) ??
          layerColors[counts.indexOf(Math.min(...counts))]
        ))
        // Layers pass their style on to their items, which should take the
        // color of the layer that they are in instead:
        const items = layer.children!.filter(item => !item.selectedColor)
        layer.selectedColor = color
        for (const item of items) {
          item.selectedColor = undefined!
        }
      }
    }
  }

  // Drops what was logged for changes that aren't a unit of work.
  #dropChanges() {
    this.takeChanges()
    this.emitChange()
  }

  #setList(step: Step, owner: Owner, children: readonly Item[]) {
    const list = this.#lists.get(owner) ?? []
    const after = children.filter(child => child !== this.#openSymbol?.group)
    if (!isSameList(list, after)) {
      step.setList(owner, list, after)
      this.#lists.set(owner, after)
    }
  }

  // The length of the committed content of an item and all it holds.
  #weigh(item: Item): number {
    return (this.#lists.get(item) ?? []).reduce(
      (bytes, child) => bytes + this.#weigh(child),
      this.#contents.get(item)?.length ?? 0
    )
  }
}

// Emits Paper.js's change event, and returns whether more than the selection
// changed since the last one, which it tells.
function takeContentChange(project: PaperProject) {
  let isContentChange = false
  const onChange = ({ content }: ChangeEvent) => (isContentChange = content)
  project.on('change', onChange)
  project.emitChange()
  project.off('change', onChange)
  return isContentChange
}

// Returns the item of the document that the given item is part of: itself,
// or the item that holds it as its content, as compound paths do with their
// paths. Only groups and layers hold items of their own.
function getDocumentItem(item: Item): Item {
  const { parent } = item
  return parent && !(parent instanceof Group) ? getDocumentItem(parent) : item
}

// Where the item is in the group, as the index on each level:
function getPath(group: Group, item: Item | null): number[] {
  return item && item !== group
    ? [...getPath(group, item.parent), item.index!]
    : []
}

// Returns the group at the path, or the last one on the way to it.
function getGroup(group: Group, [index, ...path]: number[]): Group {
  const child = group.children![index]
  return child instanceof Group ? getGroup(child, path) : group
}

// Brings the item to the given place among the children of an owner, unless
// it is there.
function insertChild(owner: Owner, index: number, item: Item) {
  if (owner instanceof PaperProject) {
    if (owner.layers[index] !== item) {
      owner.insertLayer(index, item as Layer)
    }
  } else if (owner.children![index] !== item) {
    owner.insertChild(index, item)
  }
}
