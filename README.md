# Scriptographer Web

Scriptographer in the browser: a shell for documents, palettes and menus, in which the tools and features are scripts written with [Paper.js](https://github.com/paperjs/paper.js) and [Scriptographer Core](https://github.com/lehni/scriptographer-core)'s API. The same scripts run in the other hosts.

The design is in `../PROPOSAL-web-host.md`, the plan in `../PLAN-web-host.md`.

## Developing

```sh
pnpm install
pnpm dev         # the shell, served by Vite
pnpm test        # Vitest, on Node
pnpm typecheck
pnpm prettier
```

Paper.js is the released package, pinned to its exact version. `PAPER_JS=<folder>` takes it from the sources of a checkout instead, as its own tests do, for changes that aren't released yet.

## How it works

The shell holds the document as records and is a Paper.js host through `paper/hosted`. `tests/document/loop.test.ts` pins the calls this rests on, against Paper.js itself:

- **Loading:** `project.host = host` creates the items from the host's records (`getChildren()`), as shells that load their content (`getContent()`) on first access.
- **Bounds:** the host has to give each item's bounds, as `boxes` in the records or through `getBounds()`: a shell doesn't measure itself. So the records keep them.
- **Changes:** with `project.trackChanges` on, `project.takeChanges()` lists each changed item once with its `ChangeFlag`s combined, and clears the list.
- **Content:** a changed item's content is its `exportJSON({ asString: false })` without `selected` and `children`, which the records hold.
- **New items:** they have no `key` until the host sets one, once; `project.getItemByKey()` finds them by it from then on.
- **Undo:** `project.invalidate(columns)` with the content flag (16) loads a record back into the same item, and logs no change.
