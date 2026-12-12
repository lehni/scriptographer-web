# Scriptographer Web

Scriptographer in the browser: a shell for projects, palettes and menus, in which the tools and features are scripts written with [Paper.js](https://github.com/paperjs/paper.js) and [Scriptographer Core](https://github.com/lehni/scriptographer-core)'s API. The same scripts run in the other hosts.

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

The shell holds the project as records and is a Paper.js host through `paper/hosted`. `tests/project/loop.test.ts` pins the calls this rests on, against Paper.js itself:

- **Loading:** `project.host = host` creates the items from the host's records (`getChildren()`), as shells that load their content (`getContent()`) on first access.
- **Bounds:** the host has to give each item's bounds, as `boxes` in the records or through `getBounds()`: a shell doesn't measure itself. So the records keep them.
- **Changes:** with `project.trackChanges` on, `project.takeChanges()` lists each changed item once with its `ChangeFlag`s combined, and clears the list.
- **Content:** a changed item's content is its `exportJSON({ asString: false })` without `selected` and `children`, which the records hold.
- **New items:** they have no `key` until the host sets one, once; `project.getItemByKey()` finds them by it from then on.
- **Undo:** `project.invalidate(columns)` with the content flag (16) loads a record back into the same item, and logs no change.

## Scripts

Scripts run in the page, through [Scriptographer Core](https://github.com/lehni/scriptographer-core)'s bundle, which `pnpm core <folder>` copies from a checkout into `vendor/`, with the commit it comes from. `tests/scripts/core.test.ts` pins how it loads and runs scripts:

- **The bundles are scripts, not modules.** `src/scripts/core.ts` loads them in order: acorn, `scriptographer-web.js`, `scriptographer.js`. They read `paper` (the shell's scope) and the natives (`__scriptographer`) from the global object, and the bundle adds to the natives what the shell calls: `executeScript()`, `callHandler()`, `setScript()`, `formatError()` and the rest.
- **One Paper.js.** The bundle uses the shell's, so a script's items are the shell's classes.
- **A scope per script,** on the shell's project (`createScriptScope()`): scripts share the project and its selection, and each has its own tools.
- **The natives a browser lacks** are few: `print`, `readModule`, `ask`, and `canvas.properties` and `canvas.release`, which the bundle reads as it loads although it uses the browser's canvas.
- **What the bundle changes in the page:** it adds `Dialog`, `Palette` and `LocalFile`, and replaces `console` with its own, which writes through `print`.
- **It only loads in a browser's realm.** Node has some of a browser's APIs and lacks others, so these tests run in headless Chromium: `pnpm test:browser`. Playwright is pinned to the version whose Chromium build is installed.
