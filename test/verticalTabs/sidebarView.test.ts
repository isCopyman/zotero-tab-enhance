import SidebarViewRenderer from "../../src/modules/verticalTabs/sidebarView";

function assert(condition: unknown, message: string) {
  if (!condition) {
    throw new Error(message);
  }
}

describe("sidebarView", () => {
  it("normalizes tabs and filters library tabs", () => {
    const renderer = new SidebarViewRenderer(
      {} as _ZoteroTypes.MainWindow,
      {} as Document,
      {
        getUngroupedTabs: (tabs: any[]) => tabs,
      } as any,
    );

    const normalized = renderer.normalizeTab({
      key: "",
      tabId: "abc",
      type: "reader",
      title: "Paper",
      itemID: null,
      parentItemID: null,
      isOpen: true,
      isSelected: false,
      nativeIndex: 1,
      openedAt: null,
      iconKey: "reader",
    });

    assert(normalized.key === "tab:abc", "expected empty key to normalize");
    assert(
      renderer.shouldRenderTab({
        ...normalized,
        tabId: "zotero-pane",
        type: "library",
      }) === false,
      "expected library tab to be filtered",
    );
  });

  it("shows creator, year and publication, loading item fields Zotero has not loaded yet", async () => {
    let rendered = 0;
    const renderer = new SidebarViewRenderer(
      {} as _ZoteroTypes.MainWindow,
      {} as Document,
      { getUngroupedTabs: (tabs: any[]) => tabs } as any,
      () => rendered++,
    ) as any;
    // Like a Zotero item whose itemData is not loaded: only primary fields answer.
    let loaded = false;
    const fields: Record<string, string> = {
      date: "2025/4",
      publicationTitle: "Applied Energy",
    };
    const item = {
      id: 987654,
      getField(field: string) {
        if (field === "firstCreator") return "Wang 等";
        if (!loaded) {
          const e = new Error("Item data not loaded and field 'date' not set");
          e.name = "UnloadedDataException";
          throw e;
        }
        if (field === "year") return fields.date.slice(0, 4);
        return fields[field] ?? "";
      },
      // Zotero reads the fields from the database: they arrive later, not during this call.
      async loadDataType(type: string) {
        await new Promise((r) => setTimeout(r, 0));
        if (type === "itemData") loaded = true;
      },
    };
    assert(
      renderer.getCreatorYearSourceText(item) === "Wang 等",
      "before loading only the creator is known",
    );
    for (let i = 0; i < 20 && !rendered; i++) {
      await new Promise((r) => setTimeout(r, 10));
    }
    assert(rendered === 1, "renders again once the fields are loaded");
    const text = renderer.getCreatorYearSourceText(item);
    assert(
      text === "Wang 等 · 2025 · Applied Energy",
      `expected creator, year and journal, got ${text}`,
    );
    // A thesis has no journal: its university stands in.
    const thesis = {
      id: 987655,
      getField: (f: string) =>
        ({ firstCreator: "丁婷婷", date: "2022", year: "2022", university: "华北电力大学" })[f] ?? "",
    };
    assert(
      renderer.getCreatorYearSourceText(thesis) === "丁婷婷 · 2022 · 华北电力大学",
      "thesis shows its university",
    );
  });

  it("builds recent sections in descending recency", () => {
    const renderer = new SidebarViewRenderer(
      {} as _ZoteroTypes.MainWindow,
      {} as Document,
      {
        getUngroupedTabs: (tabs: any[]) => tabs,
      } as any,
    ) as any;

    const now = Date.now();
    const sections = renderer.buildRecentSections([
      {
        key: "t1",
        tabId: "1",
        type: "reader",
        title: "Now",
        itemID: null,
        parentItemID: null,
        isOpen: true,
        isSelected: false,
        nativeIndex: 1,
        openedAt: now - 60_000,
        iconKey: "reader",
      },
      {
        key: "t2",
        tabId: "2",
        type: "reader",
        title: "Earlier",
        itemID: null,
        parentItemID: null,
        isOpen: true,
        isSelected: false,
        nativeIndex: 2,
        openedAt: now - 86_400_000 * 2,
        iconKey: "reader",
      },
    ]);

    assert(
      JSON.stringify(sections[0].tabs.map((tab: any) => tab.key)) ===
        JSON.stringify(["t1"]),
      "expected newest tab in recent-now section",
    );
    assert(
      JSON.stringify(sections[2].tabs.map((tab: any) => tab.key)) ===
        JSON.stringify(["t2"]),
      "expected older tab in recent-earlier section",
    );
  });
});
