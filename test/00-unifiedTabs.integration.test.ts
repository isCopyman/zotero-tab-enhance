import HorizontalTabGroups from "../src/modules/horizontalTabGroups";

function assert(condition: unknown, message: string) {
  if (!condition) {
    throw new Error(message);
  }
}

async function settle(win: _ZoteroTypes.MainWindow, frames = 4) {
  for (let index = 0; index < frames; index += 1) {
    await new Promise<void>((resolve) =>
      win.requestAnimationFrame(() => resolve()),
    );
  }
  await Zotero.Promise.delay(50);
}

async function waitFor<T>(
  read: () => T | null | undefined,
  timeout = 1200,
): Promise<T | null> {
  const startedAt = Date.now();
  while (Date.now() - startedAt < timeout) {
    const value = read();
    if (value) {
      return value;
    }
    await Zotero.Promise.delay(25);
  }
  return null;
}

function resetSidebarFilters(win: _ZoteroTypes.MainWindow) {
  const document = win.document;
  const searchInput = document.querySelector(
    ".tab-enhance-vertical-tabs-search",
  ) as HTMLInputElement | null;
  if (searchInput) {
    searchInput.value = "";
    searchInput.dispatchEvent(new win.Event("input", { bubbles: true }));
  }
  (
    document.querySelector(
      '.tab-enhance-vertical-tabs-view-button[data-view-mode="default"]',
    ) as HTMLButtonElement | null
  )?.click();
}

describe("Unified horizontal and vertical tabs", function () {
  this.timeout(10000);

  it("mounts both views over the same per-window stores", async function () {
    const win = Zotero.getMainWindow();
    assert(win, "expected a Zotero main window");

    const runtimeAddon = (Zotero as any).zotero_tab_enhance;
    assert(runtimeAddon, "expected the Tab Enhance runtime");
    assert(
      runtimeAddon.tabEnhanceInstances.has(win),
      "expected the horizontal tab module",
    );
    assert(
      runtimeAddon.verticalTabSidebarInstances.has(win),
      "expected the vertical tab sidebar",
    );
    assert(
      runtimeAddon.tabGroupStoreInstances.has(win),
      "expected one shared group store",
    );
    assert(
      runtimeAddon.tabSelectionStoreInstances.has(win),
      "expected one shared selection store",
    );

    await Zotero.Promise.delay(50);
    assert(
      win.document.querySelector(".tab-enhance-horizontal-group-overlay"),
      "expected the horizontal group overlay to be mounted",
    );
    assert(
      win.document.querySelector(".tab-enhance-vertical-tabs-sidebar"),
      "expected the vertical sidebar to be mounted",
    );
  });

  it("renders an intentionally empty group in the sidebar", async function () {
    const win = Zotero.getMainWindow() as any;
    const runtimeAddon = (Zotero as any).zotero_tab_enhance;
    const groupStore = runtimeAddon.tabGroupStoreInstances.get(win);
    resetSidebarFilters(win);
    const group = groupStore.createEmptyGroup("Empty Inbox");

    try {
      const section = await waitFor(() =>
        win.document.querySelector(
          `.tab-enhance-vertical-group[data-group-id="${group.id}"]`,
        ),
      );
      assert(section, "expected the empty group to remain visible");
      assert(
        section.querySelector(".tab-enhance-vertical-group-count")
          ?.textContent === "0",
        "expected the empty group count to be zero",
      );
      assert(
        section.querySelector(".tab-enhance-vertical-group-members")
          ?.childElementCount === 0,
        "expected no placeholder member row",
      );
    } finally {
      groupStore.dissolveGroup(group.id);
      await settle(win, 2);
    }
  });

  it("keeps expanded native tabs visible and reaches an idle DOM", async function () {
    const win = Zotero.getMainWindow() as any;
    const runtimeAddon = (Zotero as any).zotero_tab_enhance;
    const tabsAPI = win.Zotero_Tabs;
    const tracker = runtimeAddon.tabTrackerInstances.get(win);
    const groupStore = runtimeAddon.tabGroupStoreInstances.get(win);
    const openedTabIds: string[] = [];
    let groupId: string | null = null;

    try {
      for (const [title, itemID] of [
        ["Unified Idle A", 990001],
        ["Unified Idle B", 990002],
      ] as const) {
        const { id } = tabsAPI.add({
          type: "reader",
          title,
          data: { itemID },
          select: false,
        });
        openedTabIds.push(id);
      }

      tracker.reconcile("integration-idle-tabs");
      const trackedTabs = tracker
        .getTabs()
        .filter((tab: any) => openedTabIds.includes(tab.tabId));
      const group = groupStore.createGroupFromTabs(trackedTabs, "Idle Group");
      groupId = group?.id ?? null;
      assert(groupId, "expected a shared group for fake tabs");
      await settle(win);

      const nodes = openedTabIds.map((tabId) =>
        win.document.querySelector(
          `#tab-bar-container .tab[data-id="${tabId}"]`,
        ),
      ) as HTMLElement[];
      assert(
        nodes.every((node) => node && node.getBoundingClientRect().width > 10),
        "expected expanded horizontal tabs to remain visible",
      );

      let mutationCount = 0;
      const observer = new win.MutationObserver((records: MutationRecord[]) => {
        mutationCount += records.length;
      });
      observer.observe(win.document.getElementById("tab-bar-container"), {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ["class", "style", "data-id"],
      });
      await Zotero.Promise.delay(250);
      observer.disconnect();

      assert(
        mutationCount < 5,
        `expected the horizontal strip to become idle; saw ${mutationCount} mutations`,
      );
    } finally {
      if (groupId) {
        groupStore.dissolveGroup(groupId);
      }
      tabsAPI.close(openedTabIds);
      tracker.reconcile("integration-idle-cleanup");
      await settle(win, 2);
    }
  });

  it("locates the active horizontal tab in the vertical sidebar", async function () {
    const win = Zotero.getMainWindow() as any;
    const runtimeAddon = (Zotero as any).zotero_tab_enhance;
    const tabsAPI = win.Zotero_Tabs;
    const tracker = runtimeAddon.tabTrackerInstances.get(win);
    const groupStore = runtimeAddon.tabGroupStoreInstances.get(win);
    const openedTabIds: string[] = [];
    let groupId: string | null = null;

    try {
      resetSidebarFilters(win);
      for (const [title, itemID] of [
        ["Auto Locate A", 990011],
        ["Auto Locate B", 990012],
      ] as const) {
        const { id } = tabsAPI.add({
          type: "reader",
          title,
          data: { itemID },
          select: false,
        });
        openedTabIds.push(id);
      }

      tracker.reconcile("integration-auto-locate-tabs");
      const trackedTabs = tracker
        .getTabs()
        .filter((tab: any) => openedTabIds.includes(tab.tabId));
      const group = groupStore.createGroupFromTabs(
        trackedTabs,
        "Auto Locate Group",
      );
      groupId = group?.id ?? null;
      assert(groupId, "expected an auto-locate test group");
      groupStore.setCollapsed(groupId!, true);
      await settle(win);

      tabsAPI.select(openedTabIds[1]);
      tracker.reconcile("integration-auto-locate-select");
      await settle(win);

      const updatedGroup = groupStore.findGroupById(groupId!);
      const row = win.document.querySelector(
        `.tab-enhance-vertical-tab-row[data-tab-id="${openedTabIds[1]}"]`,
      );
      assert(updatedGroup?.collapsed === false, "expected the group to expand");
      assert(row, "expected the active tab row in the vertical sidebar");
      assert(
        row.classList.contains("is-auto-located"),
        "expected a brief auto-location highlight",
      );
    } finally {
      if (groupId) {
        groupStore.dissolveGroup(groupId);
      }
      tabsAPI.close(openedTabIds);
      tracker.reconcile("integration-auto-locate-cleanup");
      await settle(win, 2);
    }
  });

  it("refuses a second horizontal controller when standalone groups are present", async function () {
    const win = Zotero.getMainWindow() as any;
    const runtimeAddon = (Zotero as any).zotero_tab_enhance;
    const priorZtoolkit = (globalThis as any).ztoolkit;
    (globalThis as any).ztoolkit = runtimeAddon.data.ztoolkit;
    const marker = win.document.createElementNS(
      "http://www.w3.org/1999/xhtml",
      "div",
    );
    marker.setAttribute("class", "ztg-overlay");
    win.document.documentElement.appendChild(marker);

    try {
      assert(
        win.document.querySelector(".ztg-overlay") === marker,
        "expected the standalone marker in the main document",
      );
      const overlaysBefore = win.document.querySelectorAll(
        ".tab-enhance-horizontal-group-overlay",
      ).length;
      const duplicate = new HorizontalTabGroups(
        win,
        runtimeAddon.tabTrackerInstances.get(win),
        runtimeAddon.tabGroupStoreInstances.get(win),
        runtimeAddon.tabSelectionStoreInstances.get(win),
      );
      const initialized = duplicate.init();
      const overlaysAfter = win.document.querySelectorAll(
        ".tab-enhance-horizontal-group-overlay",
      ).length;

      assert(
        initialized === false,
        "expected standalone groups to block the integrated controller",
      );
      assert(
        overlaysAfter === overlaysBefore,
        "expected no duplicate horizontal overlay",
      );
      duplicate.destroy();
    } catch (error) {
      await (globalThis as any).debug(
        `standalone conflict test: ${
          error instanceof Error ? `${error.message}\n${error.stack}` : error
        }`,
      );
      throw error;
    } finally {
      marker.remove();
      if (priorZtoolkit) {
        (globalThis as any).ztoolkit = priorZtoolkit;
      } else {
        delete (globalThis as any).ztoolkit;
      }
    }
  });
});
