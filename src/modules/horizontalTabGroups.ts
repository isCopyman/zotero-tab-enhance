/*
 * Horizontal group rendering adapted from shourovj/zotero-tab-groups
 * (AGPL-3.0-or-later). The model and actions here use Tab Enhance's shared
 * stores so the native strip and vertical sidebar are two views of one state.
 */
import { getString } from "../utils/locale";
import { getGroupColorPalette } from "../utils/prefs";
import TabGroupStore from "./verticalTabs/groupStore";
import TabSelectionStore from "./verticalTabs/selectionStore";
import TabTrackerService from "./verticalTabs/tabTracker";
import { TrackedTab, VirtualGroup } from "./verticalTabs/types";
import { config } from "../../package.json";

interface NativeTab {
  id: string;
  type: string;
  title: string;
  selected?: boolean;
  data?: { itemID?: number };
}

interface GroupRun {
  group: VirtualGroup;
  tabs: NativeTab[];
  nodes: HTMLElement[];
}

interface TabLookupSnapshot {
  openTabs: TrackedTab[];
  trackedByTabId: Map<string, TrackedTab>;
  groupsByTabKey: Map<string, VirtualGroup>;
}

const PILL_GAP = 6;
export const MAX_HORIZONTAL_TAB_MOVES_PER_FRAME = 2;

export default class HorizontalTabGroups {
  private readonly document: Document;
  private container: HTMLElement | null = null;
  private overlay: HTMLElement | null = null;
  private stylesheet: HTMLElement | null = null;
  private observer: MutationObserver | null = null;
  private rafPending = false;
  private reordering = false;
  private reconcileFrame: number | null = null;
  private reconcileRequested = false;
  private renderAfterReconcile = false;
  private observerPausedForReconcile = false;
  private stalledReconcileFrames = 0;
  private draggedTabId: string | null = null;
  private draggedGroupId: string | null = null;
  private pillWidths = new Map<string, number>();
  private unsubscribeGroups?: () => void;
  private unsubscribeSelection?: () => void;
  private unsubscribeTracker?: () => void;
  private conflictCheckTimers = new Set<number>();
  private listeners: Array<{
    target: EventTarget;
    type: string;
    listener: EventListener;
    capture: boolean;
  }> = [];

  constructor(
    private readonly window: _ZoteroTypes.MainWindow,
    private readonly tracker: TabTrackerService,
    private readonly groupStore: TabGroupStore,
    private readonly selectionStore: TabSelectionStore,
  ) {
    this.document = window.document;
  }

  private get tabsAPI(): any {
    return (this.window as any).Zotero_Tabs;
  }

  public init(): boolean {
    this.container = this.document.getElementById(
      "tab-bar-container",
    ) as HTMLElement | null;
    if (!this.container) {
      ztoolkit.log("HorizontalTabGroups: #tab-bar-container not found");
      return false;
    }

    if (this.hasStandaloneTabGroupsConflict()) {
      ztoolkit.log(
        "HorizontalTabGroups disabled: standalone Zotero Tab Groups is active",
      );
      this.container = null;
      return false;
    }

    // A hot reload or interrupted shutdown can leave width/collapse classes
    // behind on Zotero's React-owned nodes. Always restore the native strip
    // before attaching a new observer.
    this.clearDecorations();

    this.overlay = this.document.createElement("div");
    this.overlay.className = "tab-enhance-horizontal-group-overlay";
    this.document.documentElement?.appendChild(this.overlay);
    this.stylesheet = ztoolkit.UI.createElement(this.document, "link", {
      properties: {
        id: `${config.addonRef}-horizontal-groups-style`,
        rel: "stylesheet",
        type: "text/css",
        href: `chrome://${config.addonRef}/content/zoteroPane.css`,
      },
    }) as HTMLElement;
    this.document.documentElement?.appendChild(this.stylesheet);

    this.observer = new (this.window as any).MutationObserver(() =>
      this.scheduleRender(),
    );
    this.observeContainer();

    this.on(this.window, "resize", () => this.scheduleRender());
    this.on(this.window, "scroll", () => this.scheduleRender(), true);
    this.on(this.container, "click", this.handleTabClick, true);
    this.on(this.container, "dragstart", this.handleDragStart, true);
    this.on(this.container, "dragend", this.handleDragEnd, true);

    this.unsubscribeGroups = this.groupStore.subscribe(() => {
      this.reconcile();
      this.scheduleRender();
    });
    this.unsubscribeSelection = this.selectionStore.subscribe(() =>
      this.scheduleRender(),
    );
    this.unsubscribeTracker = this.tracker.subscribe((snapshot) => {
      this.selectionStore.syncTrackedTabs(snapshot.tabs);
      this.scheduleRender();
    });

    this.reconcile();
    this.scheduleRender();
    this.scheduleConflictChecks();
    return true;
  }

  public destroy(): void {
    if (this.reconcileFrame != null) {
      this.window.cancelAnimationFrame(this.reconcileFrame);
      this.reconcileFrame = null;
    }
    this.reconcileRequested = false;
    this.renderAfterReconcile = false;
    this.observerPausedForReconcile = false;
    this.stalledReconcileFrames = 0;
    this.unsubscribeGroups?.();
    this.unsubscribeGroups = undefined;
    this.unsubscribeSelection?.();
    this.unsubscribeSelection = undefined;
    this.unsubscribeTracker?.();
    this.unsubscribeTracker = undefined;
    this.conflictCheckTimers.forEach((timerId) =>
      this.window.clearTimeout(timerId),
    );
    this.conflictCheckTimers.clear();
    this.observer?.disconnect();
    this.observer = null;
    this.listeners.forEach(({ target, type, listener, capture }) =>
      target.removeEventListener(type, listener, capture),
    );
    this.listeners = [];
    this.overlay?.remove();
    this.overlay = null;
    this.stylesheet?.remove();
    this.stylesheet = null;
    this.clearDecorations();
    this.container = null;
  }

  public scheduleRender(): void {
    if (
      this.reordering ||
      this.reconcileRequested ||
      this.reconcileFrame != null
    ) {
      this.renderAfterReconcile = true;
      return;
    }
    if (this.rafPending || !this.container) {
      return;
    }
    this.rafPending = true;
    this.window.requestAnimationFrame(() => {
      this.rafPending = false;
      try {
        this.render();
      } catch (error) {
        ztoolkit.log("HorizontalTabGroups render failed", error);
      }
    });
  }

  public getTargetTabs(tabId: string | null): TrackedTab[] {
    const target = this.getTrackedTab(tabId);
    if (!target) {
      return [];
    }
    const selectedKeys = new Set(
      this.selectionStore.getEffectiveKeys(target.key),
    );
    return this.getOpenTabs().filter((tab) => selectedKeys.has(tab.key));
  }

  public prepareContextTarget(tabId: string | null): void {
    const target = this.getTrackedTab(tabId);
    if (target && !this.selectionStore.isSelected(target.key)) {
      this.selectionStore.selectOnly(target.key);
    }
  }

  public createGroupForTarget(tabId: string | null, name: string): boolean {
    const tabs = this.getTargetTabs(tabId);
    if (!tabs.length) {
      return false;
    }
    this.groupStore.createGroupFromTabs(tabs, name);
    return true;
  }

  public assignTargetToGroup(tabId: string | null, groupId: string): boolean {
    const tabs = this.getTargetTabs(tabId);
    if (!tabs.length) {
      return false;
    }
    tabs.forEach((tab) => this.groupStore.assignTabToGroup(groupId, tab));
    this.groupStore.setCollapsed(groupId, false);
    return true;
  }

  public removeTargetFromGroups(tabId: string | null): boolean {
    const tabs = this.getTargetTabs(tabId);
    if (!tabs.length) {
      return false;
    }
    tabs.forEach((tab) => this.groupStore.removeTab(tab));
    return true;
  }

  public getGroupForTabId(tabId: string | null): VirtualGroup | null {
    const tab = this.getTrackedTab(tabId);
    return tab ? this.groupStore.findGroupForTab(tab) : null;
  }

  public targetIncludesGroupedTab(tabId: string | null): boolean {
    return this.getTargetTabs(tabId).some((tab) =>
      Boolean(this.groupStore.findGroupForTab(tab)),
    );
  }

  private on(
    target: EventTarget,
    type: string,
    listener: EventListener,
    capture = false,
  ): void {
    target.addEventListener(type, listener, capture);
    this.listeners.push({ target, type, listener, capture });
  }

  private hasStandaloneTabGroupsConflict(): boolean {
    return Boolean(
      (Zotero as any).TabGroups ||
      this.document.querySelector(".ztg-overlay") ||
      this.document.querySelector("[data-ztg-group]"),
    );
  }

  private scheduleConflictChecks(): void {
    [250, 1000, 3000].forEach((delay) => {
      const timerId = this.window.setTimeout(() => {
        this.conflictCheckTimers.delete(timerId);
        if (!this.hasStandaloneTabGroupsConflict()) {
          return;
        }
        ztoolkit.log(
          "HorizontalTabGroups detached: standalone Zotero Tab Groups appeared",
        );
        this.destroy();
      }, delay);
      this.conflictCheckTimers.add(timerId);
    });
  }

  private observeContainer(): void {
    if (!this.observer || !this.container) {
      return;
    }
    this.observer.observe(this.container, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["class", "data-id"],
    });
  }

  private getNativeTabs(): NativeTab[] {
    return (this.tabsAPI?._tabs as NativeTab[]) ?? [];
  }

  private getOpenTabs(): TrackedTab[] {
    return this.tracker
      .getTabs()
      .filter(
        (tab) =>
          tab.isOpen &&
          tab.tabId &&
          tab.tabId !== "zotero-pane" &&
          tab.type !== "library",
      );
  }

  private getTrackedTab(tabId: string | null): TrackedTab | null {
    if (!tabId) {
      return null;
    }
    return this.getOpenTabs().find((tab) => tab.tabId === tabId) ?? null;
  }

  private createLookupSnapshot(): TabLookupSnapshot {
    const openTabs = this.getOpenTabs();
    return {
      openTabs,
      trackedByTabId: new Map(
        openTabs
          .filter((tab): tab is TrackedTab & { tabId: string } =>
            Boolean(tab.tabId),
          )
          .map((tab) => [tab.tabId, tab]),
      ),
      groupsByTabKey: this.groupStore.getGroupAssignments(openTabs),
    };
  }

  private groupRuns(
    lookup: TabLookupSnapshot = this.createLookupSnapshot(),
  ): GroupRun[] {
    const runs = new Map<string, GroupRun>();
    this.getNativeTabs().forEach((nativeTab) => {
      const tracked = lookup.trackedByTabId.get(nativeTab.id) ?? null;
      const group = tracked
        ? (lookup.groupsByTabKey.get(tracked.key) ?? null)
        : null;
      if (!group) {
        return;
      }
      const run = runs.get(group.id) ?? {
        group,
        tabs: [],
        nodes: [],
      };
      run.tabs.push(nativeTab);
      runs.set(group.id, run);
    });
    return Array.from(runs.values());
  }

  private readonly handleTabClick = (event: Event) => {
    const mouseEvent = event as MouseEvent;
    const node = (mouseEvent.target as HTMLElement | null)?.closest?.(
      ".tab[data-id]",
    ) as HTMLElement | null;
    const tabId = node?.dataset.id ?? null;
    const tab = this.getTrackedTab(tabId);
    if (!tab) {
      return;
    }

    const handledAsMultiSelection =
      mouseEvent.ctrlKey || mouseEvent.metaKey || mouseEvent.shiftKey;
    this.selectionStore.applyPointerSelection({
      key: tab.key,
      orderedKeys: this.groupStore
        .getTabsInSharedOrder(this.getOpenTabs())
        .map((item) => item.key),
      toggle: mouseEvent.ctrlKey || mouseEvent.metaKey,
      range: mouseEvent.shiftKey,
    });
    if (handledAsMultiSelection) {
      mouseEvent.preventDefault();
      mouseEvent.stopImmediatePropagation();
    }
  };

  private readonly handleDragStart = (event: Event) => {
    const node = (event.target as HTMLElement | null)?.closest?.(
      ".tab[data-id]",
    ) as HTMLElement | null;
    this.draggedTabId = node?.dataset.id ?? null;
    this.draggedGroupId = this.getGroupForTabId(this.draggedTabId)?.id ?? null;
  };

  private readonly handleDragEnd = () => {
    const tabId = this.draggedTabId;
    const sourceGroupId = this.draggedGroupId;
    this.draggedTabId = null;
    this.draggedGroupId = null;
    this.window.setTimeout(
      () => this.reconcileAfterDrag(tabId, sourceGroupId),
      0,
    );
  };

  public reconcile(): void {
    if (!this.tabsAPI) {
      return;
    }
    this.reconcileRequested = true;
    this.requestReconcileFrame();
  }

  private requestReconcileFrame(): void {
    if (!this.tabsAPI || this.reordering || this.reconcileFrame != null) {
      return;
    }
    this.reconcileFrame = this.window.requestAnimationFrame(() => {
      this.reconcileFrame = null;
      this.runReconcileBatch();
    });
  }

  private runReconcileBatch(): void {
    if (!this.tabsAPI) {
      this.finishReconcile();
      return;
    }
    this.reconcileRequested = false;
    const tabs = this.getNativeTabs();
    const initialIds = tabs.map((tab) => tab.id);
    const nativeTabsById = new Map(tabs.map((tab) => [tab.id, tab]));
    const orderedTrackedTabs = this.groupStore.getTabsInSharedOrder(
      this.getOpenTabs(),
    );
    const orderedNativeTabs = orderedTrackedTabs
      .map((tab) => (tab.tabId ? nativeTabsById.get(tab.tabId) : undefined))
      .filter((tab): tab is NativeTab => Boolean(tab));
    const orderedNativeIds = new Set(orderedNativeTabs.map((tab) => tab.id));
    const target = [
      ...tabs.filter((tab) => !orderedNativeIds.has(tab.id)),
      ...orderedNativeTabs,
    ];
    const targetIds = target.map((tab) => tab.id);
    const orderAlreadyMatches =
      initialIds.length === targetIds.length &&
      initialIds.every((tabId, index) => tabId === targetIds[index]);
    if (orderAlreadyMatches) {
      this.stalledReconcileFrames = 0;
      if (this.reconcileRequested) {
        this.requestReconcileFrame();
      } else {
        this.finishReconcile();
      }
      return;
    }

    let moveCount = 0;
    let failed = false;
    this.pauseObservationForReconcile();
    this.reordering = true;
    try {
      for (let index = 1; index < target.length; index += 1) {
        const current = this.getNativeTabs();
        if (current[index]?.id !== target[index].id) {
          this.tabsAPI.move(target[index].id, index);
          moveCount += 1;
          if (moveCount >= MAX_HORIZONTAL_TAB_MOVES_PER_FRAME) {
            break;
          }
        }
      }
    } catch (error) {
      failed = true;
      ztoolkit.log("HorizontalTabGroups reconcile failed", error);
    } finally {
      this.reordering = false;
    }
    this.renderAfterReconcile ||= moveCount > 0;

    const currentIds = this.getNativeTabs().map((tab) => tab.id);
    const orderMatches =
      currentIds.length === targetIds.length &&
      currentIds.every((tabId, index) => tabId === targetIds[index]);
    const madeProgress =
      currentIds.length !== initialIds.length ||
      currentIds.some((tabId, index) => tabId !== initialIds[index]);
    if (!orderMatches && moveCount > 0 && !madeProgress) {
      this.stalledReconcileFrames += 1;
      if (this.stalledReconcileFrames >= 2) {
        this.finishReconcile();
        return;
      }
    } else {
      this.stalledReconcileFrames = 0;
    }
    if (!failed && (!orderMatches || this.reconcileRequested)) {
      this.requestReconcileFrame();
      return;
    }
    this.finishReconcile();
  }

  private pauseObservationForReconcile(): void {
    if (this.observerPausedForReconcile) {
      return;
    }
    this.observer?.disconnect();
    this.observerPausedForReconcile = true;
  }

  private finishReconcile(): void {
    this.reconcileRequested = false;
    this.stalledReconcileFrames = 0;
    if (this.observerPausedForReconcile) {
      this.observerPausedForReconcile = false;
      this.observeContainer();
    }
    const shouldRender = this.renderAfterReconcile;
    this.renderAfterReconcile = false;
    if (shouldRender) {
      this.scheduleRender();
    }
  }

  private reconcileAfterDrag(
    tabId: string | null,
    sourceGroupId: string | null,
  ): void {
    const lookup = this.createLookupSnapshot();
    const tracked = tabId ? (lookup.trackedByTabId.get(tabId) ?? null) : null;
    if (!tabId || !tracked) {
      return;
    }
    const tabs = this.getNativeTabs();
    const draggedIndex = tabs.findIndex((tab) => tab.id === tabId);
    if (draggedIndex < 0) {
      return;
    }

    const spans = new Map<string, { min: number; max: number }>();
    tabs.forEach((tab, index) => {
      if (tab.id === tabId) {
        return;
      }
      const candidate = lookup.trackedByTabId.get(tab.id);
      const group = candidate
        ? lookup.groupsByTabKey.get(candidate.key)
        : undefined;
      if (!group) {
        return;
      }
      const span = spans.get(group.id);
      if (span) {
        span.min = Math.min(span.min, index);
        span.max = Math.max(span.max, index);
      } else {
        spans.set(group.id, { min: index, max: index });
      }
    });

    const targetGroupId =
      Array.from(spans.entries()).find(
        ([, span]) => draggedIndex > span.min && draggedIndex <= span.max,
      )?.[0] ?? null;
    if (targetGroupId && targetGroupId !== sourceGroupId) {
      this.getTargetTabs(tabId).forEach((tab) =>
        this.groupStore.assignTabToGroup(targetGroupId, tab),
      );
    } else if (!targetGroupId && sourceGroupId) {
      this.getTargetTabs(tabId).forEach((tab) =>
        this.groupStore.removeTab(tab),
      );
    }
    this.reconcile();
    this.scheduleRender();
  }

  private render(): void {
    if (
      this.reordering ||
      this.reconcileRequested ||
      this.reconcileFrame != null
    ) {
      this.renderAfterReconcile = true;
      return;
    }
    if (!this.container || !this.overlay) {
      return;
    }

    // MutationObserver callbacks are asynchronous, so a simple boolean guard
    // cannot distinguish our own class writes from Zotero's React updates.
    // Disconnecting for the synchronous decoration pass prevents a permanent
    // requestAnimationFrame feedback loop and reconnects immediately after.
    this.observer?.disconnect();
    try {
      this.renderDecorations();
    } finally {
      this.observeContainer();
    }
  }

  private renderDecorations(): void {
    if (!this.container || !this.overlay) {
      return;
    }
    const lookup = this.createLookupSnapshot();
    const runs = this.groupRuns(lookup);
    runs.forEach((run) => {
      if (run.group.collapsed && run.tabs.some((tab) => tab.selected)) {
        this.groupStore.setCollapsed(run.group.id, false);
        run.group.collapsed = false;
      }
    });

    const runsByGroup = new Map(runs.map((run) => [run.group.id, run]));
    const firstNodes = new Set<string>();
    const selectedKeys = new Set(this.selectionStore.getSelectedKeys());

    this.container
      .querySelectorAll<HTMLElement>(".tab[data-id]")
      .forEach((node: HTMLElement) => {
        const tabId = node.dataset.id ?? null;
        const tracked = tabId
          ? (lookup.trackedByTabId.get(tabId) ?? null)
          : null;
        const group = tracked
          ? (lookup.groupsByTabKey.get(tracked.key) ?? null)
          : null;
        const isMultiSelected = Boolean(
          tracked && selectedKeys.has(tracked.key) && selectedKeys.size > 1,
        );
        if (
          node.classList.contains("tab-enhance-horizontal-multi-selected") !==
          isMultiSelected
        ) {
          node.classList.toggle(
            "tab-enhance-horizontal-multi-selected",
            isMultiSelected,
          );
        }
        if (!group || !runsByGroup.has(group.id)) {
          if (node.dataset.tabEnhanceGroup !== undefined) {
            delete node.dataset.tabEnhanceGroup;
          }
          if (
            node.classList.contains("tab-enhance-horizontal-group-collapsed")
          ) {
            node.classList.remove("tab-enhance-horizontal-group-collapsed");
          }
          if (node.style.getPropertyValue("--tab-enhance-group-color")) {
            node.style.removeProperty("--tab-enhance-group-color");
          }
          if (node.style.marginInlineStart) {
            node.style.removeProperty("margin-inline-start");
          }
          return;
        }

        if (node.dataset.tabEnhanceGroup !== group.id) {
          node.dataset.tabEnhanceGroup = group.id;
        }
        if (
          node.style.getPropertyValue("--tab-enhance-group-color") !==
          group.color
        ) {
          node.style.setProperty("--tab-enhance-group-color", group.color);
        }
        if (
          node.classList.contains("tab-enhance-horizontal-group-collapsed") !==
          group.collapsed
        ) {
          node.classList.toggle(
            "tab-enhance-horizontal-group-collapsed",
            group.collapsed,
          );
        }
        const run = runsByGroup.get(group.id)!;
        if (!firstNodes.has(group.id)) {
          firstNodes.add(group.id);
          const margin = `${
            (this.pillWidths.get(group.id) ?? 60) + PILL_GAP * 2
          }px`;
          if (node.style.marginInlineStart !== margin) {
            node.style.marginInlineStart = margin;
          }
        } else if (node.style.marginInlineStart) {
          node.style.removeProperty("margin-inline-start");
        }
        run.nodes.push(node);
      });

    const wantedGroups = new Set(
      runs.filter((run) => run.nodes.length).map((run) => run.group.id),
    );
    this.overlay
      .querySelectorAll<HTMLElement>("[data-tab-enhance-group-id]")
      .forEach((element: HTMLElement) => {
        const groupId = element.dataset.tabEnhanceGroupId ?? "";
        if (!wantedGroups.has(groupId)) {
          element.remove();
          this.pillWidths.delete(groupId);
        }
      });

    const containerRect = this.container.getBoundingClientRect();
    let needsRerender = false;
    runs.forEach((run) => {
      if (!run.nodes.length) {
        return;
      }
      const pill = this.ensurePill(run.group);
      const frame = this.ensureFrame(run.group);
      const label = pill.querySelector<HTMLElement>(
        ".tab-enhance-horizontal-group-label",
      )!;
      const labelText = run.group.collapsed
        ? `${run.group.name} (${run.tabs.length})`
        : run.group.name;
      if (label.textContent !== labelText) {
        label.textContent = labelText;
      }
      pill.style.background = run.group.color;

      const width = pill.offsetWidth;
      if (width && this.pillWidths.get(run.group.id) !== width) {
        this.pillWidths.set(run.group.id, width);
        needsRerender = true;
      }
      const firstRect = run.nodes[0].getBoundingClientRect();
      const lastRect = run.nodes.at(-1)!.getBoundingClientRect();
      const pillLeft = firstRect.left - (width || 60) - PILL_GAP;
      const visible =
        pillLeft < containerRect.right &&
        firstRect.left - (width || 60) - PILL_GAP * 2 > containerRect.left - 4;
      pill.style.display = visible ? "flex" : "none";
      if (visible) {
        pill.style.left = `${pillLeft}px`;
        pill.style.top = `${
          containerRect.top + (containerRect.height - pill.offsetHeight) / 2
        }px`;
      }
      if (run.group.collapsed || !visible) {
        frame.style.display = "none";
      } else {
        frame.style.display = "block";
        frame.style.background = run.group.color;
        frame.style.left = `${pillLeft}px`;
        frame.style.top = `${containerRect.bottom - 3}px`;
        frame.style.width = `${Math.max(
          0,
          Math.min(lastRect.right, containerRect.right) - pillLeft,
        )}px`;
      }
    });

    if (needsRerender) {
      this.scheduleRender();
    }
  }

  private ensurePill(group: VirtualGroup): HTMLElement {
    let pill = this.overlay!.querySelector<HTMLElement>(
      `.tab-enhance-horizontal-group-pill[data-tab-enhance-group-id="${group.id}"]`,
    );
    if (pill) {
      return pill;
    }
    pill = this.document.createElement("div");
    pill.className = "tab-enhance-horizontal-group-pill";
    pill.dataset.tabEnhanceGroupId = group.id;
    const label = this.document.createElement("span");
    label.className = "tab-enhance-horizontal-group-label";
    pill.appendChild(label);
    this.overlay!.appendChild(pill);

    pill.addEventListener("click", () =>
      this.groupStore.toggleCollapsed(group.id),
    );
    pill.addEventListener("dblclick", () => this.promptRename(group.id));
    pill.addEventListener("contextmenu", (event) => {
      event.preventDefault();
      event.stopPropagation();
      this.openPillMenu(event as MouseEvent, group.id);
    });
    pill.addEventListener("dragover", (event) => {
      const dragEvent = event as DragEvent;
      if (dragEvent.dataTransfer?.types.includes("zotero/tab")) {
        dragEvent.preventDefault();
        dragEvent.dataTransfer.dropEffect = "move";
        pill?.classList.add("is-drop-target");
      }
    });
    pill.addEventListener("dragleave", () =>
      pill?.classList.remove("is-drop-target"),
    );
    pill.addEventListener("drop", (event) => {
      const dragEvent = event as DragEvent;
      pill?.classList.remove("is-drop-target");
      const tabId = dragEvent.dataTransfer?.getData("zotero/tab") ?? null;
      if (!tabId) {
        return;
      }
      dragEvent.preventDefault();
      dragEvent.stopPropagation();
      this.draggedTabId = null;
      this.draggedGroupId = null;
      this.assignTargetToGroup(tabId, group.id);
    });
    return pill;
  }

  private ensureFrame(group: VirtualGroup): HTMLElement {
    let frame = this.overlay!.querySelector<HTMLElement>(
      `.tab-enhance-horizontal-group-frame[data-tab-enhance-group-id="${group.id}"]`,
    );
    if (!frame) {
      frame = this.document.createElement("div");
      frame.className = "tab-enhance-horizontal-group-frame";
      frame.dataset.tabEnhanceGroupId = group.id;
      this.overlay!.appendChild(frame);
    }
    return frame;
  }

  private promptRename(groupId: string): void {
    const group = this.groupStore.findGroupById(groupId);
    if (!group) {
      return;
    }
    const name = this.window.prompt(getString("group-name-prompt"), group.name);
    if (name?.trim()) {
      this.groupStore.renameGroup(groupId, name);
    }
  }

  private openPillMenu(event: MouseEvent, groupId: string): void {
    const group = this.groupStore.findGroupById(groupId);
    const popupset = this.document.querySelector("popupset");
    if (!group || !popupset) {
      return;
    }
    const popup = this.document.createXULElement(
      "menupopup",
    ) as XULPopupElement;
    popupset.appendChild(popup);
    popup.addEventListener("popuphidden", (popupEvent: Event) => {
      if (popupEvent.target === popup) {
        popup.remove();
      }
    });

    const appendItem = (label: string, handler: () => void) => {
      const item = this.document.createXULElement("menuitem");
      item.setAttribute("label", label);
      item.addEventListener("command", handler);
      popup.appendChild(item);
    };
    appendItem(
      group.collapsed ? getString("expand-group") : getString("collapse-group"),
      () => this.groupStore.toggleCollapsed(groupId),
    );
    appendItem(getString("rename-group"), () => this.promptRename(groupId));

    const colorMenu = this.document.createXULElement("menu");
    colorMenu.setAttribute("label", getString("change-group-color"));
    const colorPopup = this.document.createXULElement("menupopup");
    getGroupColorPalette().forEach((color, index) => {
      const item = this.document.createXULElement("menuitem");
      item.setAttribute("label", `${getString("group-color")} ${index + 1}`);
      item.setAttribute("style", `color:${color};`);
      item.addEventListener("command", () =>
        this.groupStore.setColor(groupId, color),
      );
      colorPopup.appendChild(item);
    });
    colorMenu.appendChild(colorPopup);
    popup.appendChild(colorMenu);
    popup.appendChild(this.document.createXULElement("menuseparator"));

    appendItem(getString("close-group-all"), () => {
      const tabIds =
        this.groupRuns()
          .find((run) => run.group.id === groupId)
          ?.tabs.map((tab) => tab.id) ?? [];
      if (tabIds.length) {
        this.tabsAPI.close(tabIds);
      }
    });
    appendItem(getString("dissolve-group"), () =>
      this.groupStore.dissolveGroup(groupId),
    );
    popup.openPopupAtScreen(event.screenX, event.screenY, true);
  }

  private clearDecorations(): void {
    if (!this.container) {
      return;
    }
    this.container
      .querySelectorAll<HTMLElement>(".tab[data-id]")
      .forEach((node: HTMLElement) => {
        delete node.dataset.tabEnhanceGroup;
        node.classList.remove(
          "tab-enhance-horizontal-group-collapsed",
          "tab-enhance-horizontal-multi-selected",
        );
        node.style.removeProperty("--tab-enhance-group-color");
        node.style.removeProperty("margin-inline-start");
      });
  }
}
