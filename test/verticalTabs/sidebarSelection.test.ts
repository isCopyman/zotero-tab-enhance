import VerticalTabSidebar from "../../src/modules/verticalTabs/sidebar";

function assert(condition: unknown, message: string) {
  if (!condition) {
    throw new Error(message);
  }
}

describe("VerticalTabSidebar shared selection updates", function () {
  it("patches row selection without scheduling a full render", function () {
    const listContainer = document.createElement("div");
    const firstRow = document.createElement("div");
    const secondRow = document.createElement("div");
    [firstRow, secondRow].forEach((row, index) => {
      row.className = "tab-enhance-vertical-tab-row";
      row.dataset.tabKey = `tab:${index + 1}`;
      listContainer.appendChild(row);
    });

    const sidebar = Object.create(VerticalTabSidebar.prototype) as any;
    Object.assign(sidebar, {
      pendingRenderTimer: null,
      listContainer,
      groupNameEditor: null,
      draggedTabKey: null,
      draggedGroupId: null,
      draggedMemberKey: null,
      draggedHeaderGroupId: null,
      tracker: {
        getSnapshot: () => ({
          tabs: [],
          selectedTabKey: "tab:1",
        }),
      },
      selectionStore: {
        getSelectedKeys: () => ["tab:1", "tab:2"],
      },
      trackedTabsByKey: new Map(),
    });

    const patched = sidebar.applySharedSelectionUpdate();

    assert(patched, "expected selection-only DOM patching");
    assert(
      firstRow.classList.contains("is-selected"),
      "expected the active row to remain selected",
    );
    assert(
      firstRow.classList.contains("is-multi-selected") &&
        secondRow.classList.contains("is-multi-selected"),
      "expected shared multi-selection styling on both rows",
    );
  });
});
