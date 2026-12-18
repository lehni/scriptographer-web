# Scriptographer Web

Scriptographer in the browser: a shell for projects, palettes and menus, in which the tools and features are scripts written with [Paper.js](https://github.com/paperjs/paper.js) and [Scriptographer Core](https://github.com/lehni/scriptographer-core)'s API. The same scripts run in the other hosts.

The design is in `../PROPOSAL-web-host.md`, the plan in `../PLAN-web-host.md`.

## Using it

- **Projects:** the name at the top left opens the list of projects, to switch, create, rename (also by double-clicking the name) and delete. Everything is saved in the browser as you go; the project open last opens again.
- **Scripts:** the Scripts tab lists them, with examples to start from. Hover one to run or stop it; click it to edit it in the Code tab, where ⌘↩ runs it. Drop `.js` files on the window to add scripts. To share one, copy its link in the editor: the link carries the script, and opening it adds the script to the other person's scripts, without running it.
- **Several scripts run side by side,** each stopped on its own in the scripts list. A script that makes a tool installs it in the toolbar at the bottom while it runs, where the number keys pick it; stopping the script removes it. Scripts marked Run at Startup in their context menu run when the app opens, as the basic tools do until marked otherwise.
- **Palettes and prompts** that scripts open show over the canvas.
- **Layers and Design:** the Layers tab shows the items, to select, hide and lock them; the Design tab changes what is selected: position, size, opacity, fill and stroke.
- **The console,** in the Code tab, shows what scripts print and their errors. Its input line runs code right away, as an undo step of its own; ↑ and ↓ recall earlier lines.
- **Layers:** expand layers and groups, double-click a name to rename it, drag rows to reorder items or move them into layers and open groups.
- **The canvas:** scroll to pan, ⌘-scroll or pinch to zoom, hold space to drag. ⇧1 fits the artboard, ⇧0 is 100%. Drop SVG files to import them. Export saves the artboard as SVG, and ⌘K also has Export PNG, at twice the size.
- **Style of new items:** new art takes the current style, white with a black stroke to start with. Selecting an item makes its style the current one, and with nothing selected the Design tab changes it, as in Illustrator.
- **Editing,** for every tool: ⌫ deletes, ⌘A selects all, Escape none, ⌘D duplicates, ⌘G and ⇧⌘G group and ungroup, ⌘] and ⌘[ (with ⇧, to the end) arrange, the arrow keys nudge (with ⇧, by 10). Copy and paste go through the clipboard as SVG, so they also work to and from other apps.
- **The menu** behind the S at the top left has the commands by File, Edit, Object, View and Scripts, with their keys.
- **⌘K** finds and runs any script or command. Each script run, drag and change is one undo step, named in the undo button's tooltip.
- **Agents:** an agent such as Claude can work in the open project, once you let it in: it runs scripts as undo steps named Agent, reads the project, looks at the artboard, writes scripts you keep, and runs the commands of ⌘K. See [Agents](#agents).

## Developing

```sh
pnpm install
pnpm dev         # the shell, served by Vite
pnpm test        # Vitest, on Node
pnpm test:browser  # the tests that need a browser, in headless Chromium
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

## Agents

`bridge/` is a server of the [Model Context Protocol](https://modelcontextprotocol.io) that the agent starts on your machine, e.g. Claude Code with:

```sh
claude mcp add scriptographer -- node <this folder>/bridge/index.js
```

The agent then tells you a code. Choose Connect Agent… in the app's menu and enter it: the page connects to that agent's bridge on `127.0.0.1`, at one of the ports from 5198 that the code's first letter names, as each agent that runs has a bridge of its own. A mark in the status bar shows while it is connected, which disconnects on a click. Each code works once, and nothing connects before you enter one.

The tools are defined in the page (`src/agent/tools.ts`); the bridge only passes on their list and their calls. Code that an agent runs has the rights of your own scripts.

## Scripts

Scripts run in the page, through [Scriptographer Core](https://github.com/lehni/scriptographer-core)'s bundle, which `pnpm core <folder>` copies from a checkout into `vendor/`, with the commit it comes from. `tests/browser/core.test.ts` pins how it loads and runs scripts:

- **The bundles are scripts, not modules.** `src/scripts/core.ts` loads them in order: acorn, `scriptographer-web.js`, `scriptographer.js`. They read `paper` (the shell's scope) and the natives (`__scriptographer`) from the global object, and the bundle adds to the natives what the shell calls: `executeScript()`, `callHandler()`, `setScript()`, `formatError()` and the rest.
- **One Paper.js.** The bundle uses the shell's, so a script's items are the shell's classes.
- **A scope per script,** on the shell's project (`createScriptScope()`): scripts share the project and its selection, and each has its own tools, palettes, timers and handlers, which Core keeps by scope and `stopScript(scope)` ends. A script ends once Core's `keepsRunning(scope)` says it has nothing left to do, checked after its run, each frame and each palette event.
- **The natives a browser lacks** are few: `print`, `readModule`, `ask`, and `canvas.properties` and `canvas.release`, which the bundle reads as it loads although it uses the browser's canvas.
- **What the bundle changes in the page:** it adds `Dialog`, `Palette` and `LocalFile`, and replaces `console` with its own, which writes through `print`.
- **It only loads in a browser's realm.** Node has some of a browser's APIs and lacks others, so these tests run in headless Chromium: `pnpm test:browser`. Playwright is pinned to the version whose Chromium build is installed.
