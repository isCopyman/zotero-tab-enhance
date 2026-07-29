import HorizontalTabGroups from "../src/modules/horizontalTabGroups";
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
    const controller = new HorizontalTabGroups(
      {
        document,
        Zotero_Tabs: tabsAPI,
      } as unknown as _ZoteroTypes.MainWindow,
      { getTabs: () => trackedTabs } as any,
      groupStore,
      {} as any,
    );

    controller.reconcile();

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
});
