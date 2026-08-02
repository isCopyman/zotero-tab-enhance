import HorizontalTabGroups, {
  MAX_HORIZONTAL_TAB_MOVES_PER_FRAME,
} from "../src/modules/horizontalTabGroups";
import TabGroupStore from "../src/modules/verticalTabs/groupStore";
import { TrackedTab } from "../src/modules/verticalTabs/types";

function assert(condition: unknown, message: string) {
  if (!condition) {
    throw new Error(message);
  }
}

function makeTab(tabId: string, itemID: number): TrackedTab {
  return {
    key: `tab:${tabId}`,
    tabId,
    type: "reader",
    title: tabId,
    itemID,
    parentItemID: null,
    isOpen: true,
    isSelected: false,
    nativeIndex: itemID,
    openedAt: itemID,
    iconKey: "reader",
  };
}

function makeFrameScheduler() {
  let nextFrameId = 1;
  const callbacks = new Map<number, FrameRequestCallback>();
  return {
    requestAnimationFrame: (callback: FrameRequestCallback) => {
      const frameId = nextFrameId++;
      callbacks.set(frameId, callback);
      return frameId;
    },
    cancelAnimationFrame: (frameId: number) => {
      callbacks.delete(frameId);
    },
    getPendingCount: () => callbacks.size,
    runNext: () => {
      const next = callbacks.entries().next().value as
        [number, FrameRequestCallback] | undefined;
      if (!next) {
        return false;
      }
      callbacks.delete(next[0]);
      next[1](0);
      return true;
    },
  };
}

describe("HorizontalTabGroups shared ordering", function () {
  it("reconciles native tabs to the vertical sidebar order", function () {
    const nativeTabs = [
      { id: "zotero-pane", type: "library", title: "Library" },
      { id: "ungrouped", type: "reader", title: "Ungrouped" },
      { id: "group-second", type: "reader", title: "Second" },
      { id: "group-first", type: "reader", title: "First" },
    ];
    const trackedTabs = [
      makeTab("ungrouped", 3),
      makeTab("group-second", 2),
      makeTab("group-first", 1),
    ];
    const groupStore = new TabGroupStore({} as _ZoteroTypes.MainWindow);
    groupStore.createGroupFromTabs(
      [trackedTabs[2], trackedTabs[1]],
      "Shared Order",
    );
    const tabsAPI = {
      _tabs: nativeTabs,
      move: (tabId: string, targetIndex: number) => {
        const sourceIndex = nativeTabs.findIndex((tab) => tab.id === tabId);
        const [tab] = nativeTabs.splice(sourceIndex, 1);
        nativeTabs.splice(targetIndex, 0, tab);
      },
    };
    const frames = makeFrameScheduler();
    const controller = new HorizontalTabGroups(
      {
        document,
        Zotero_Tabs: tabsAPI,
        requestAnimationFrame: frames.requestAnimationFrame,
        cancelAnimationFrame: frames.cancelAnimationFrame,
      } as unknown as _ZoteroTypes.MainWindow,
      { getTabs: () => trackedTabs } as any,
      groupStore,
      {} as any,
    );

    controller.reconcile();
    while (frames.runNext()) {
      // Reconciliation intentionally spans frames when more moves are needed.
    }

    assert(
      JSON.stringify(nativeTabs.map((tab) => tab.id)) ===
        JSON.stringify([
          "zotero-pane",
          "group-first",
          "group-second",
          "ungrouped",
        ]),
      "expected horizontal tabs to follow shared group and member order",
    );
  });

  it("coalesces requests and limits native tab moves per frame", function () {
    const nativeTabs = [
      { id: "zotero-pane", type: "library", title: "Library" },
      ...Array.from({ length: 12 }, (_, index) => ({
        id: `tab-${index + 1}`,
        type: "reader",
        title: `Tab ${index + 1}`,
      })),
    ];
    const trackedTabs = nativeTabs
      .slice(1)
      .map((tab, index) => makeTab(tab.id, index + 1));
    let targetOrder = [...trackedTabs].reverse();
    let movesThisFrame = 0;
    let maxMovesInOneFrame = 0;
    const tabsAPI = {
      _tabs: nativeTabs,
      move: (tabId: string, targetIndex: number) => {
        movesThisFrame += 1;
        const sourceIndex = nativeTabs.findIndex((tab) => tab.id === tabId);
        const [tab] = nativeTabs.splice(sourceIndex, 1);
        nativeTabs.splice(targetIndex, 0, tab);
      },
    };
    const frames = makeFrameScheduler();
    const controller = new HorizontalTabGroups(
      {
        document,
        Zotero_Tabs: tabsAPI,
        requestAnimationFrame: frames.requestAnimationFrame,
        cancelAnimationFrame: frames.cancelAnimationFrame,
      } as unknown as _ZoteroTypes.MainWindow,
      { getTabs: () => trackedTabs } as any,
      {
        getTabsInSharedOrder: () => targetOrder,
      } as unknown as TabGroupStore,
      {} as any,
    );

    controller.reconcile();
    controller.reconcile();
    controller.reconcile();
    assert(
      frames.getPendingCount() === 1,
      "expected repeated updates to share one pending frame",
    );

    let frameCount = 0;
    while (frames.getPendingCount()) {
      movesThisFrame = 0;
      frames.runNext();
      frameCount += 1;
      maxMovesInOneFrame = Math.max(maxMovesInOneFrame, movesThisFrame);
      if (frameCount === 1) {
        targetOrder = [...trackedTabs];
        controller.reconcile();
      }
      assert(frameCount < 50, "expected reconciliation to converge");
    }

    assert(frameCount > 1, "expected a large reorder to yield between frames");
    assert(
      maxMovesInOneFrame <= MAX_HORIZONTAL_TAB_MOVES_PER_FRAME,
      "expected every frame to respect the native move budget",
    );
    assert(
      JSON.stringify(nativeTabs.map((tab) => tab.id)) ===
        JSON.stringify(["zotero-pane", ...trackedTabs.map((tab) => tab.tabId)]),
      "expected a newer order request to replace the in-flight target",
    );
  });

  it("stops retrying when the native move API makes no progress", function () {
    const nativeTabs = [
      { id: "zotero-pane", type: "library", title: "Library" },
      { id: "tab-1", type: "reader", title: "Tab 1" },
      { id: "tab-2", type: "reader", title: "Tab 2" },
    ];
    const trackedTabs = [makeTab("tab-1", 1), makeTab("tab-2", 2)];
    let moveCalls = 0;
    const frames = makeFrameScheduler();
    const controller = new HorizontalTabGroups(
      {
        document,
        Zotero_Tabs: {
          _tabs: nativeTabs,
          move: () => {
            moveCalls += 1;
          },
        },
        requestAnimationFrame: frames.requestAnimationFrame,
        cancelAnimationFrame: frames.cancelAnimationFrame,
      } as unknown as _ZoteroTypes.MainWindow,
      { getTabs: () => trackedTabs } as any,
      {
        getTabsInSharedOrder: () => [...trackedTabs].reverse(),
      } as unknown as TabGroupStore,
      {} as any,
    );

    controller.reconcile();
    let frameCount = 0;
    while (frames.runNext()) {
      frameCount += 1;
      assert(frameCount < 10, "expected stalled reconciliation to stop");
    }

    assert(frameCount === 2, "expected one bounded retry after no progress");
    assert(
      moveCalls <= MAX_HORIZONTAL_TAB_MOVES_PER_FRAME * frameCount,
      "expected stalled native moves to remain frame-limited",
    );
  });
});
