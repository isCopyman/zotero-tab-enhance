import TabSelectionStore from "../../src/modules/verticalTabs/selectionStore";
import { TrackedTab } from "../../src/modules/verticalTabs/types";

function assert(condition: unknown, message: string) {
  if (!condition) {
    throw new Error(message);
  }
}

function makeTab(index: number): TrackedTab {
  return {
    key: `tab:${index}`,
    tabId: String(index),
    type: "reader",
    title: `Paper ${index}`,
    itemID: index,
    parentItemID: null,
    isOpen: true,
    isSelected: false,
    nativeIndex: index,
    openedAt: index,
    iconKey: "reader",
  };
}

describe("TabSelectionStore", function () {
  beforeEach(function () {
    if (!(globalThis as any).ztoolkit) {
      (globalThis as any).ztoolkit = {
        log: () => undefined,
      };
    }
  });

  it("supports Ctrl/Cmd-style non-contiguous selection", function () {
    const store = new TabSelectionStore();
    store.selectOnly("tab:1");
    store.toggle("tab:3");

    assert(
      JSON.stringify(store.getSelectedKeys()) ===
        JSON.stringify(["tab:1", "tab:3"]),
      "expected both toggled tabs to remain selected",
    );
  });

  it("supports Shift-style range selection from the anchor", function () {
    const store = new TabSelectionStore();
    const orderedKeys = ["tab:1", "tab:2", "tab:3", "tab:4"];
    store.selectOnly("tab:2");
    store.selectRange("tab:4", orderedKeys);

    assert(
      JSON.stringify(store.getSelectedKeys()) ===
        JSON.stringify(["tab:2", "tab:3", "tab:4"]),
      "expected an inclusive range from anchor to target",
    );
  });

  it("returns the shared batch only when the context target is selected", function () {
    const store = new TabSelectionStore();
    store.setSelectedKeys(["tab:1", "tab:3"]);

    assert(
      JSON.stringify(store.getEffectiveKeys("tab:1")) ===
        JSON.stringify(["tab:1", "tab:3"]),
      "expected selected context target to address the batch",
    );
    assert(
      JSON.stringify(store.getEffectiveKeys("tab:2")) ===
        JSON.stringify(["tab:2"]),
      "expected an unselected context target to address only itself",
    );
  });

  it("drops closed tabs from the shared selection", function () {
    const store = new TabSelectionStore();
    store.setSelectedKeys(["tab:1", "tab:2"]);
    store.syncTrackedTabs([makeTab(2)]);

    assert(
      JSON.stringify(store.getSelectedKeys()) === JSON.stringify(["tab:2"]),
      "expected closed tab selection to be removed",
    );
  });
});
