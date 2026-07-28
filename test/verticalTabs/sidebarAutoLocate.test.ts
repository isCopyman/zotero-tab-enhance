import VerticalTabSidebar from "../../src/modules/verticalTabs/sidebar";
import { TrackedTab } from "../../src/modules/verticalTabs/types";

function assert(condition: unknown, message: string) {
  if (!condition) {
    throw new Error(message);
  }
}

function makeTab(key: string): TrackedTab {
  return {
    key,
    tabId: key.replace("tab:", ""),
    type: "reader",
    title: key,
    itemID: null,
    parentItemID: null,
    isOpen: true,
    isSelected: false,
    nativeIndex: 1,
    openedAt: 1,
    iconKey: "reader",
  };
}

describe("VerticalTabSidebar auto-location", function () {
  it("expands the selected tab's group before locating it", function () {
    const expandedGroups: string[] = [];
    const sidebar = Object.create(VerticalTabSidebar.prototype) as any;
    Object.assign(sidebar, {
      lastActiveTabKey: "tab:first",
      pendingLocateTabKey: null,
      viewMode: "default",
      groupStore: {
        findGroupForTab: () => ({
          id: "group-1",
          collapsed: true,
        }),
        setCollapsed: (groupId: string, collapsed: boolean) => {
          if (!collapsed) {
            expandedGroups.push(groupId);
          }
        },
      },
    });

    sidebar.prepareActiveTabLocation("tab:second", [
      makeTab("tab:first"),
      makeTab("tab:second"),
    ]);

    assert(
      sidebar.pendingLocateTabKey === "tab:second",
      "expected the active tab to be queued for location",
    );
    assert(
      JSON.stringify(expandedGroups) === JSON.stringify(["group-1"]),
      "expected the owning group to expand",
    );
  });

  it("scrolls and highlights the matching row without focusing it", async function () {
    const win = Zotero.getMainWindow() as _ZoteroTypes.MainWindow;
    const listContainer = win.document.createElement("div");
    const row = win.document.createElement("div");
    row.className = "tab-enhance-vertical-tab-row";
    row.dataset.tabKey = "tab:target";
    listContainer.appendChild(row);
    let scrollCount = 0;
    let focusCount = 0;
    row.scrollIntoView = () => {
      scrollCount += 1;
    };
    row.focus = () => {
      focusCount += 1;
    };

    const sidebar = Object.create(VerticalTabSidebar.prototype) as any;
    Object.assign(sidebar, {
      window: win,
      listContainer,
      collapsed: false,
      pendingLocateTabKey: "tab:target",
      locateHighlightTimer: null,
    });

    sidebar.locatePendingActiveTab();

    assert(scrollCount === 1, "expected the row to scroll into view");
    assert(focusCount === 0, "expected keyboard focus to remain unchanged");
    assert(
      row.classList.contains("is-auto-located"),
      "expected the row to receive the location highlight",
    );
    await Zotero.Promise.delay(950);
    assert(
      sidebar.pendingLocateTabKey === null,
      "expected the location request to clear after highlighting",
    );
    assert(
      !row.classList.contains("is-auto-located"),
      "expected the highlight to clear",
    );
  });
});
