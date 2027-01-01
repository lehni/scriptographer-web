import { shallowRef } from 'vue'
import {
  Group,
  PatternDefinition,
  SwatchDefinition,
  SymbolDefinition,
  exportJson
} from 'paper/hosted'
import type { Item } from 'paper/hosted'
import type { Project } from './Project.ts'

export type ProjectChange = NonNullable<
  ReturnType<Project['takeChanges']>
>[0]

export type Definition = SymbolDefinition | SwatchDefinition | PatternDefinition

// A definition as the project saves it: its content is the JSON of the whole
// of it, in which it refers to others by their keys, as items do.
export type Entry = { readonly key: string; readonly content: string }

// What the keys of each kind of definition start with:
const kinds = {
  SymbolDefinition: 'symbol',
  SwatchDefinition: 'swatch',
  PatternDefinition: 'pattern'
} as const

export type DefinitionType = keyof typeof kinds

// The JSON that an entry holds: the definition itself comes after those that it
// uses without a key, as gradients.
export type DefinitionJson = { $definitions: object[]; $root: { $: number } }

type Props = { name?: string }
type Value = Props | [item: object, props?: Props]

// The symbols, swatches and patterns of a project, in the order of their
// panels, which its items refer to by their keys. As with the artboards, the
// list never changes in place: each change makes a new one, which steps of
// the history keep.
export class Library {
  #project: Project
  #list = shallowRef<readonly Entry[]>([])
  // What Paper.js's definitions are at, also of those that left the list, as
  // scripts may still use them:
  #contents = new Map<string, string>()

  constructor(project: Project) {
    this.#project = project
  }

  get list() {
    return this.#list.value
  }

  // Brings Paper.js's definitions to the content of the new list:
  set list(list) {
    const definitions = list
      .filter(({ key, content }) => this.#contents.get(key) !== content)
      .map(({ key }) => key)
    for (const { key, content } of list) {
      this.#contents.set(key, content)
    }
    this.#list.value = list
    if (definitions.length) {
      this.#project.invalidate({ definitions })
    }
  }

  // Takes the definitions of a file, in place of all that were there:
  load(entries: Entry[]) {
    this.#contents.clear()
    this.list = entries
  }

  getContent(key: string) {
    return this.#contents.get(key) ?? null
  }

  has(key: string) {
    return this.list.some(entry => entry.key === key)
  }

  getKeys(type: DefinitionType) {
    return this.list
      .map(({ key }) => key)
      .filter(key => getType(key) === type)
  }

  // Takes the new and changed definitions that the changes list as they are
  // now. New ones get their keys, and go to the end of the list. Returns
  // whether there were any of them. With `isUniting`, those that are equal get
  // the same key, and are one when they load again by it.
  take(changes: ProjectChange[], { isUniting = false } = {}) {
    const definitions = new Set(
      changes.map(({ definition }) => definition).filter(it => !!it)
    ) as Set<Definition>
    const added = [...definitions].filter(({ key }) => key == null)
    // The new ones first, for the others to refer to them by their keys:
    for (const definition of new Set([...added, ...definitions])) {
      const content = getContent(definition)
      if (definition.key == null || this.has(definition.key)) {
        this.bringBack(content)
      }
      if (definition.key == null) {
        // The content starts with the type:
        const equal = isUniting
          ? this.list.find(entry => entry.content === content)
          : null
        const kind = kinds[definition.className as DefinitionType]
        const key = equal?.key ?? `${kind}/${createId()}`
        definition.key = key
        if (!equal) {
          this.#append(key, content)
        }
      } else if (this.#contents.get(definition.key) !== content) {
        const { key } = definition
        // Those that left the list change too, as scripts may still use them:
        this.#contents.set(key, content)
        this.#list.value = this.list.map(entry =>
          entry.key === key ? { key, content } : entry
        )
      }
    }
    return added.length > 0
  }

  #append(key: string, content: string) {
    this.#contents.set(key, content)
    this.#list.value = [...this.list, { key, content }]
  }

  // Adds a new definition, also if nothing uses it yet:
  create(definition: Definition) {
    this.take([{ definition } as ProjectChange])
  }

  // Adds definitions of another project. Of those that are here already, this
  // project's stay.
  add(entries: Entry[]) {
    const keys = new Set(this.list.map(({ key }) => key))
    const added = entries.filter(({ key }) => !keys.has(key))
    if (added.length) {
      this.list = [...this.list, ...added]
    }
  }

  // Paper.js can't rename the definitions of its host itself.
  rename(key: string, name: string) {
    const json = JSON.parse(this.getContent(key)!)
    const [value] = Object.values(getDefinition(json)) as Value[]
    // Symbols and patterns have their item before their properties:
    const props = Array.isArray(value) ? (value[1] ??= {}) : value
    if ((props.name ?? '') !== name) {
      props.name = name || undefined
      const entry = { key, content: JSON.stringify(json) }
      this.list = this.list.map(it => (it.key === key ? entry : it))
    }
  }

  // Nothing may use them any more:
  remove(keys: string[]) {
    this.list = this.list.filter(({ key }) => !keys.includes(key))
  }

  // The definitions that the given content uses, also through others, in their
  // order in the list.
  getUsed(content: string) {
    const used = new Set<string>()
    const use = (content: string) => {
      for (const key of getReferences(content)) {
        if (!used.has(key)) {
          used.add(key)
          use(this.#contents.get(key) ?? '')
        }
      }
    }
    use(content)
    return this.list.filter(({ key }) => used.has(key))
  }

  // Whether an item or another definition uses it, which may be unused itself.
  isUsed(key: string) {
    return [
      this.#project.exportJson(),
      ...this.list.map(entry => (entry.key === key ? '' : entry.content))
    ].some(content => getReferences(content).includes(key))
  }

  // The keys of the definitions of these types that no item uses and none of
  // another type, also not through others.
  getUnused(...types: DefinitionType[]) {
    const isOfTypes = ({ key }: Entry) => types.includes(getType(key)!)
    const users = this.list.filter(entry => !isOfTypes(entry))
    const used = new Set(
      this.getUsed(
        [
          this.#project.exportJson(),
          ...users.map(({ content }) => content)
        ].join()
      )
    )
    return this.list
      .filter(entry => isOfTypes(entry) && !used.has(entry))
      .map(({ key }) => key)
  }

  // Brings back the definitions that the given content refers to and that left
  // the list, as when a script goes on with one whose making was undone.
  bringBack(content: string) {
    for (const key of getReferences(content)) {
      const known = this.#contents.get(key)
      if (known && !this.has(key)) {
        this.bringBack(known)
        this.#append(key, known)
      }
    }
  }
}

// Returns the type that the key of a definition tells, or undefined:
export function getType(key: string) {
  const [, kind] = key.match(/^(\w+)\/[\w-]+$/) ?? []
  return (Object.keys(kinds) as DefinitionType[]).find(
    type => kinds[type] === kind
  )
}

// Returns the keys of the definitions that JSON refers to, as `{"$":"key"}`.
// The quotes in texts are escaped, so they never match.
export function getReferences(content: string) {
  return [...content.matchAll(/\{"\$":"([^"\\]+)"\}/g)].map(([, key]) => key)
}

// Returns the definition itself:
export function getDefinition({ $definitions, $root }: DefinitionJson) {
  return $definitions[$root.$]
}

// The JSON of the whole definition. Those with a key export as a reference to
// it, but not their copies.
function getContent(definition: Definition) {
  return exportCopy(definition.clone())
}

// The JSON of the item as the content of a symbol, which also tells the styles
// that it sets to none or to their defaults, and so doesn't take from where the
// symbol is placed.
export function exportSymbolItem(item: Item) {
  return exportCopy(new SymbolDefinition(item.clone(false)))
}

function exportCopy(copy: Definition) {
  const content = exportJson(copy)
  if ('item' in copy) {
    // The symbols that it places keep a list of where they are placed, which
    // would hold the copy forever:
    copy.item = new Group({ insert: false })
  }
  return content
}

function createId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(6)), byte =>
    byte.toString(16).padStart(2, '0')
  ).join('')
}
