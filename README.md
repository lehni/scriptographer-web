# Scriptographer Web

Scriptographer in the browser. [Scriptographer](https://scriptographer.org) began in 2001 as a plugin that let people script Adobe Illustrator in JavaScript, and its drawing API became [Paper.js](https://paperjs.org). This is its host for the web: a shell with projects, layers, panels and menus, in which the tools and features are scripts written with Paper.js and [Scriptographer Core](https://github.com/lehni/scriptographer-core)'s API. The same scripts run in Scriptographer's other hosts.

It is a work in progress, without releases yet. To try it, see [Developing](#developing).

## Using it

- **Projects:** the name at the top left opens the list of projects, to switch, create with a name and size, duplicate, rename (also by double-clicking the name) and delete. The one changed last comes first. Everything is saved in the browser as you go, ⌘S does so at once, and the project open last opens again. A click on a project opens it in place of the current one, and a ⌘-click in a new browser tab, with its own undo and scripts. Each project is open in one tab at a time: a second one waits until the first is closed. _Save as File…_ downloads a copy of the project, and _Open File…_ or dropping one on the window adds it as a new project.
- **Panels:** Scripts, Editor and Console on the left, Properties, Swatches, Layers, Artboards and Symbols on the right. Drag a panel's tab to change its place among the others, to move it into another group or above or below one, or to let it float. The empty part beside the tabs drags the whole group. Drag the lines between panels to resize them, and click the arrow in a panel's head to fold it. The View menu shows and hides them, and resets them.
- **Scripts:** the Scripts panel lists them, with examples to start from. Hover one to run or stop it, click it to edit it in the Editor, where ⌘↩ runs it. Drop `.js` files on the window to add scripts. All open tabs share them, and follow each other's changes. To share one, copy its link in the Editor: the link carries the script, and opening it adds the script to the other person's scripts, without running it.
- **Several scripts run side by side,** each stopped on its own in the Scripts panel. A script that makes a tool installs it in the toolbar at the bottom while it runs, and stopping the script removes it. Scripts marked to run at startup, in their context menu, run when the app opens, as the basic tools do. Scripts can add, change and remove the project's artboards, with `project.artboards`, `project.activeArtboard` and `project.addArtboard()`. `project.swatches` and `project.addSwatch()` do the same with swatches and patterns, but not in groups, and symbols and swatches that scripts use show in the panels by themselves. With several, press inside one or click its name to make it the active one.
- **Palettes and prompts:** palettes that scripts open show as panels, prompts over the canvas. Drag a prompt by its head to see what lies below it.
- **Properties** changes what is selected: position, size, opacity, blend mode, fill and stroke (including cap, join, miter limit and alignment). With nothing selected, it changes the name, position and size of the active artboard, and the style of new items, which selecting an item takes over. In the toolbar, X switches between fill and stroke, ⇧X swaps them, D restores the default style and / clears the active paint.
- **Layers** shows the items, to select, hide and lock them. New items go into the tinted layer: click another one to change that. The square at the right of a row shows what is selected on the artboard, in the color of its layer. A click there selects the item or the layer's unlocked visible items (with ⇧ to add or remove), and dragging it to another layer moves the selected items there. Expand layers and groups, double-click a name to rename it, drag rows to reorder layers and items or move items into layers and open groups (click, ⇧-click and ⌘-click rows to drag or delete several), and use the panel's buttons to add a layer or delete picked rows or the active layer.
- **Artboards** lists them: click one to make it active, double-click it to zoom to it, double-click its name to rename it, and drag the rows to reorder them. The panel's buttons add one, and delete the active one, whose drawing stays.
- **Symbols** lists them, with how often each is placed. The panel's buttons make one of the selection and delete one, which leaves what is placed as art. Drag a row onto the canvas to place it, double-click its name to rename it, and right-click it to edit it, to place it in the middle of the view, to replace its content with the selection, or to delete all that nothing uses. Properties swaps a placed symbol for another one, or breaks its link.
- **Swatches** holds the project's colors, gradients and patterns. A click gives one to the fill or stroke of the selection or of new items, whichever is in front in the toolbar (X switches), and ⌥-click to the other one. All that uses a swatch follows when its color changes, in the row below. The panel's buttons make a swatch of the color in front and delete one, which leaves the colors as they are. Properties shows the swatch of a color, with a tint, and unlinks it. Patterns in use can't be deleted, and gradients need a selection.
- **The console** shows what scripts print and their errors. Its input line runs code right away, as an undo step of its own, and ↑ and ↓ recall earlier lines.
- **The canvas:** scroll to pan, ⌘-scroll or pinch to zoom, hold space to drag. ⌘0 or ⇧1 fits the active artboard, ⌥⌘0 all of them, ⇧0 is 100%, ⌘+/⌘− or +/− step the zoom. Drop SVG files to import them. Export saves the active artboard as SVG, and the File menu also exports PNG, at twice the size.
- **Editing,** with every tool: ⌫ deletes, ⌘A selects all, Escape none, ⌘D duplicates, ⌘G and ⇧⌘G group and ungroup, ⌘] and ⌘[ (with ⇧, to the end) arrange, ⌘2 and ⌥⌘2 lock and unlock all, the arrow keys nudge (with ⇧, by 10). Hide and Show All are in the Object menu and ⌘K. Copy and paste keep symbols and swatches linked, also between projects, and work to and from other apps as SVG. Right-click an item for what can be done with it, or an empty area for the view's commands.
- **Inside groups and symbols:** double-click one with the black arrow to edit what it holds, in place. All else is dimmed and can't be picked, and what you draw or paste goes inside. The bar at the top shows where you are and leads back out, as Escape does, one level at a time; a double-click on an empty area leaves completely. All that is placed of a symbol follows its changes.
- **Undo:** each script run, drag and change is one undo step, named in the undo button's tooltip. While a script animates, what it did so far becomes a step of its own whenever you begin something else.
- **The menu** behind the S at the top left has the commands by File, Edit, Object, View and Scripts, with their keys, and works with the arrow keys too. The View menu also picks the appearance: light, dark, or as the system has it.
- **⌘K** finds and runs any script or command.
- **Agents:** an agent such as Claude can work in the open project once you let it in. It runs scripts as undo steps named Agent, reads the project, looks at it, writes scripts that you keep, and runs the app's commands, except those that open or save files. See [Agents](#agents).

## Developing

```sh
pnpm install
pnpm dev         # the shell, served by Vite
pnpm test        # Vitest, on Node
pnpm test:browser  # the tests that need a browser, in headless Chromium
BROWSER=webkit pnpm test:browser  # in WebKit, what Safari is made of
pnpm typecheck
pnpm prettier
```

Paper.js is the released package, pinned to its exact version. `PAPER_JS=<folder>` takes it from the sources of a checkout instead, as its own tests do, for changes that aren't released yet.

## How it works

The shell holds the project as records and is a Paper.js host through `paper/hosted`. `tests/project/loop.test.ts` pins the calls this rests on, against Paper.js itself:

- **Loading:** `project.host = host` creates the items from the host's records (`getChildren()`), as shells that load their content (`getContent()`) on first access.
- **Bounds:** the host has to give each item's bounds, as `boxes` in the records or through `getBounds()`: a shell doesn't measure itself. So the records keep them.
- **Changes:** with `project.trackChanges` on, `project.takeChanges()` lists each changed item once with its `ChangeFlag`s combined, and clears the list.
- **Content:** a changed item's content is its `exportJson({ asString: false })` without `selected` and `children`, which the records hold.
- **New items:** they have no `key` until the host sets one, once; `project.getItemByKey()` finds them by it from then on.
- **Definitions:** the project keeps its symbols, swatches and patterns once, by key, in `src/project/library.ts`, and items refer to them as `{ "$": "symbol/…" }`. Files hold them before the layers.
- **Files of before:** Paper.js changed its JSON in 1.0.0-rc.12, which version 4 of the files holds. `src/project/convertFile.ts` converts older ones when they load, and the next save writes them in the new version.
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
