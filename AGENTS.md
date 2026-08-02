# AGENT Coding Guidelines

Behavioral guidelines to reduce common LLM coding mistakes. Merge with project-specific instructions as needed.

**Tradeoff:** These guidelines bias toward caution over speed. For trivial tasks, use judgment.

## 1. Think Before Coding

**Don't assume. Don't hide confusion. Surface tradeoffs.**

Before implementing:

- State your assumptions explicitly. If uncertain, ask.
- If multiple interpretations exist, present them - don't pick silently.
- If a simpler approach exists, say so. Push back when warranted.
- If something is unclear, stop. Name what's confusing. Ask.

## 2. Simplicity First

**Minimum code that solves the problem. Nothing speculative.**

- No features beyond what was asked.
- No abstractions for single-use code.
- No "flexibility" or "configurability" that wasn't requested.
- No error handling for impossible scenarios.
- If you write 200 lines and it could be 50, rewrite it.

Ask yourself: "Would a senior engineer say this is overcomplicated?" If yes, simplify.

## 3. Surgical Changes

**Touch only what you must. Clean up only your own mess.**

When editing existing code:

- Don't "improve" adjacent code, comments, or formatting.
- Don't refactor things that aren't broken.
- Match existing style, even if you'd do it differently.
- If you notice unrelated dead code, mention it - don't delete it.

When your changes create orphans:

- Remove imports/variables/functions that YOUR changes made unused.
- Don't remove pre-existing dead code unless asked.

The test: Every changed line should trace directly to the user's request.

## 4. Goal-Driven Execution

**Define success criteria. Loop until verified.**

Transform tasks into verifiable goals:

- "Add validation" → "Write tests for invalid inputs, then make them pass"
- "Fix the bug" → "Write a test that reproduces it, then make it pass"
- "Refactor X" → "Ensure tests pass before and after"

For multi-step tasks, state a brief plan:

```
1. [Step] → verify: [check]
2. [Step] → verify: [check]
3. [Step] → verify: [check]
```

Strong success criteria let you loop independently. Weak criteria ("make it work") require constant clarification.

---

**These guidelines are working if:** fewer unnecessary changes in diffs, fewer rewrites due to overcomplication, and clarifying questions come before implementation rather than after mistakes.

---

## Project Notes: zotero-tab-enhance

This repository is a Zotero add-on project. Its goal is to enhance Zotero's tab experience, mainly around two areas:

- horizontal tab context-menu enhancements
- vertical tab sidebar, grouping, ordering, and display customization

Before changing code, AGENT should first identify which layer is being touched: lifecycle/bootstrap, feature modules, preferences/UI assets, styles, or build/release config. Avoid mixing concerns unless the requested change truly crosses module boundaries.

### Module map

- `src/index.ts`: runtime entry. Creates the global add-on singleton and exposes shared globals.
- `src/addon.ts`: add-on state container. Holds global config, toolkit instance, per-window feature instances, and the shared per-window tab tracker, group store, and selection store.
- `src/hooks.ts`: lifecycle and orchestration layer. Handles startup/shutdown, main-window load/unload, notifier registration, preference events, tab-notifier-triggered reconciles, feature enable/disable syncing, shared store ownership, and centralized group persistence.
- `src/modules/tabEnhance.ts`: horizontal tab enhancement coordinator. Injects extra context-menu actions and delegates native-strip grouping to `horizontalTabGroups.ts`.
- `src/modules/horizontalTabGroups.ts`: native horizontal-strip group view. Renders group chips and frames, handles collapse/rename/color/drag actions, and applies shared multi-selection to horizontal tabs.
- `src/modules/itemMenuEnhance.ts`: Zotero item context-menu module. Adds item-list actions that open selected items or attachments and place the resulting reader tabs into vertical-tab groups.
- `src/modules/preferenceScript.ts`: preferences pane integration. Registers the preference pane, binds preference controls, and syncs UI state.
- `src/modules/verticalTabs/sidebar.ts`: vertical tabs coordinator. Owns lifecycle wiring, subscriptions, global listeners, render scheduling, inline group-name edit flow, grouped-member reopen flow, and delegates layout/persistence/render/menu/drag helpers. It consumes the shared group and selection stores supplied by `hooks.ts`.
- `src/modules/verticalTabs/sidebarCommon.ts`: shared vertical-sidebar constants and internal types for layout, drag state, persisted state, and menu/view coordination.
- `src/modules/verticalTabs/sidebarLayout.ts`: sidebar DOM mount/unmount helper. Creates the sidebar shell, splitter, search input, view switcher, and context-menu host elements.
- `src/modules/verticalTabs/sidebarPersistence.ts`: sidebar persistence helper. Restores and persists sidebar UI state and group snapshots, and sanitizes restored group/member payloads.
- `src/modules/verticalTabs/sidebarMenu.ts`: sidebar context-menu helper. Builds tab, group-member, and group-header menus plus group/color submenus.
- `src/modules/verticalTabs/sidebarDrag.ts`: sidebar drag-and-drop helper. Owns drag-state shape plus no-op detection, drop-target resolution, and drop commit helpers.
- `src/modules/verticalTabs/sidebarView.ts`: sidebar renderer. Owns aggregate/default view rendering, row/group DOM creation, search/display formatting, and display-metadata cache helpers.
- `src/modules/verticalTabs/tabTracker.ts`: tab tracking service. Reads Zotero runtime tab state, normalizes tab snapshots, and notifies subscribers.
- `src/modules/verticalTabs/groupStore.ts`: shared in-memory group state manager. Owns exclusive open-tab assignment, empty and populated group creation, membership, eligible move targets, ungrouped-tab filtering, reordering, collapse state, and synchronization with tracked tabs.
- `src/modules/verticalTabs/selectionStore.ts`: shared open-tab selection manager. Owns Ctrl/Cmd toggles, Shift ranges, selection anchors, context-target batch resolution, and cleanup when tabs close.
- `src/modules/verticalTabs/tabCommands.ts`: command adapter for native tab operations such as select, close, move, reload, show in filesystem, and copy reference.
- `src/modules/verticalTabs/collapsible.ts`: helper logic for collapsible group UI state and measured heights.
- `src/modules/verticalTabs/types.ts`: shared types and constants for the vertical-tabs subsystem.
- `src/utils/prefs.ts`: plugin preference access, defaults, JSON persistence helpers, and reset logic.
- `src/utils/locale.ts`: localization helpers for Fluent strings.
- `src/utils/window.ts`: window-related helpers.
- `src/utils/ztoolkit.ts`: toolkit creation and shared toolkit setup.
- `addon/`: packaged add-on assets shipped to Zotero, including `manifest.json`, `bootstrap.js`, `prefs.js`, preference markup, CSS, icons, and locale files.
- `addon/content/preferences.xhtml`: preference pane markup.
- `addon/content/zoteroPane.css`: main shipped styles for Zotero pane and vertical tab UI.
- `addon/locale/*`: localized Fluent resources for add-on text.
- `assets/`: design or repository assets not directly acting as runtime source code.
- `doc/`: project documentation and design notes.
- `test/`: automated test-related files and test config.
- `typings/`: local type declarations and supplemental typing support.
- `bootstrap.js`, `zotero-plugin.config.ts`, `package.json`, `tsconfig.json`, `eslint.config.mjs`: scaffold/build/tooling entrypoints. Treat these as build-system files, not feature modules.

### Working rules for this repository

- When changing feature behavior, check whether the change belongs in `src/modules/*`, `src/utils/*`, and shipped assets under `addon/`.
- When changing preferences, update both the preference logic in `src/modules/preferenceScript.ts` / `src/utils/prefs.ts` and the corresponding UI or locale assets in `addon/`.
- When changing vertical tab behavior, review the full chain: `tabTracker.ts`, `groupStore.ts`, `sidebar.ts`, `sidebarLayout.ts`, `sidebarPersistence.ts`, `sidebarMenu.ts`, `sidebarDrag.ts`, `sidebarView.ts`, `tabCommands.ts`, related types, and CSS.
- Horizontal and vertical tabs are two views over the same per-window `TabGroupStore` and `TabSelectionStore`. Preserve this identity and ensure actions from either view update the shared stores instead of maintaining parallel state.
- An open tab belongs to at most one group. All create, assign, move, drag, and batch operations must preserve this invariant so horizontal runs and vertical groups remain coherent. Empty groups are intentional persistent containers and are removed only by explicit dissolve.
- The standalone `Zotero Tab Groups` add-on (`tabgroups@shourovj.github.io`, runtime global `Zotero.TabGroups`) conflicts with this add-on's integrated horizontal layer. Keep the startup and delayed conflict guards in `horizontalTabGroups.ts`; when detected, this add-on must restore native tab decorations and detach its horizontal observer.
- Horizontal tab decoration runs against Zotero's React-owned DOM. Pause the `MutationObserver` during synchronous class/style writes and avoid same-value writes so the observer cannot form a requestAnimationFrame feedback loop.
- Horizontal decoration must build one per-pass tab/group lookup snapshot. Avoid calling `findGroupForTab` or cloning the complete group list inside native-tab or DOM-node loops; large tab sets otherwise amplify into quadratic work.
- Horizontal native-order reconciliation is coalesced and frame-batched. Recompute the latest shared target order each frame, perform at most `MAX_HORIZONTAL_TAB_MOVES_PER_FRAME` native moves, keep the observer paused until convergence, and defer decoration until the batch finishes. Preserve the bounded no-progress stop so a native `move()` implementation that fails to mutate order cannot create an endless animation-frame loop.
- When changing sidebar rendering or display formatting, prefer edits in `sidebarView.ts`; only touch `sidebar.ts` if the change affects orchestration, lifecycle, or cross-module state flow.
- When changing sidebar persistence or restored-state shape, update `sidebarPersistence.ts` together with any preference defaults, tests, and this file if responsibilities change again.
- When changing sidebar menu or drag behavior, keep `sidebarMenu.ts` and `sidebarDrag.ts` focused on isolated UI mechanics instead of re-expanding `sidebar.ts`.
- Sidebar context-menu opening must respect the XUL popup lifecycle. A `closed` popup is cleared, populated, and opened without calling `hidePopup`; an already open/showing/hiding popup waits for `popuphidden` before rebuilding. Keep one close call per command so the first right-click cannot be cancelled by a stale hide transition.
- Shared-selection-only changes should patch existing sidebar row classes and ARIA state in place. Do not schedule a full sidebar render for a plain selection change, because the render intentionally closes context menus and would dismiss the first right-click on an unselected row.
- The default horizontal strip and vertical sidebar share one linear order: groups follow `TabGroupStore` order, each group's open members follow member order, and ungrouped tabs follow afterward in native order. Use `getTabsInSharedOrder` for reconciliation and Shift-selection ranges instead of deriving a second view-specific order.
- Mouse-wheel input over the vertical tab list must remain scoped to that list after a tab activates the reader. Preserve native wheel and touchpad behavior for ordinary scrolling. Windows/Gecko native drag sessions suppress the window-level wheel events needed for drag-time wheel scrolling, so do not add a global drag-wheel listener for that interaction. Drag-over near the list's top or bottom edge auto-scrolls instead, allowing off-screen groups to remain reachable without releasing the mouse button.
- The vertical sidebar header `+` button creates an empty named group. Horizontal and vertical tab context menus use the same ownership language: "Move to New Group", "Move to Group", and, when applicable, "Remove from Group". These actions use the effective shared selection when the target is selected, or only the target tab otherwise.
- Open-tab context-menu commands follow the same effective-selection rule as grouping: close, copy reference, show in filesystem, and reload apply to the full shared selection when the context target is selected, or only to the target otherwise. Direct controls such as a row's close button remain intentionally single-target; closed virtual group members and group-header commands retain their own member- or group-scoped behavior.
- When Zotero's active horizontal tab changes, the vertical sidebar follows it without stealing keyboard focus: it expands the owning group in the default view, scrolls the matching live row into view, and briefly highlights it. Respect an active search or aggregate view rather than clearing the user's filter.
- Dragging a vertical group member onto another visible member row inserts before/after that row; dragging it onto another group header appends it to that group. Dragging an ungrouped visible tab onto a group member/header adds it to that group, and dragging an open group member onto the ungrouped tab list removes it from its group and repositions the open tab there. Keep duplicate-member targets and closed-member-to-ungrouped targets as no-ops that clear the drag indicator.
- Group-header reorder indicators must be non-layout overlays on the target group. Do not insert the shared height-bearing tab placeholder between groups, because changing group geometry during `dragover` makes adjacent end-of-list targets oscillate and flicker.
- The Zotero item context-menu group actions live in `itemMenuEnhance.ts` and delegate actual opening/grouping to `VerticalTabSidebar`; keep item-menu UI separate from tab context-menu UI.
- When changing user-visible text, update locale files under `addon/locale/`.
- Do not treat generated/package-facing assets in `addon/` as isolated from `src/`; verify whether the runtime change also requires matching packaged asset changes.

### AGENTS.md maintenance requirement

If AGENT modifies, adds, or removes:

- user-facing features
- preferences or settings structure
- module boundaries or responsibilities
- lifecycle/bootstrap flow
- storage/persistence structure
- architecture or major data flow

then AGENT must update this `AGENTS.md` in the same task to keep the project description, module map, and maintenance guidance accurate.
