import TabCommandController from "../../src/modules/verticalTabs/tabCommands";

function assert(condition: unknown, message: string) {
  if (!condition) {
    throw new Error(message);
  }
}

describe("TabCommandController multi-selection commands", function () {
  beforeEach(function () {
    if (!(globalThis as any).ztoolkit) {
      (globalThis as any).ztoolkit = {
        log: () => undefined,
      };
    }
  });

  it("closes each unique selected tab and ignores the library tab", function () {
    const controller = new TabCommandController({} as any);
    const closed: string[] = [];
    (controller as any).close = (tabId: string) => closed.push(tabId);

    controller.closeMany(["tab-a", "tab-b", "tab-a", "zotero-pane", null]);

    assert(
      JSON.stringify(closed) === JSON.stringify(["tab-a", "tab-b"]),
      "expected each selected content tab to close exactly once",
    );
  });

  it("runs asynchronous batch commands sequentially", async function () {
    const controller = new TabCommandController({} as any);
    const events: string[] = [];
    (controller as any).reload = async (tabId: string) => {
      events.push(`start:${tabId}`);
      await Promise.resolve();
      events.push(`end:${tabId}`);
    };

    await controller.reloadMany(["tab-a", "tab-b"]);

    assert(
      JSON.stringify(events) ===
        JSON.stringify([
          "start:tab-a",
          "end:tab-a",
          "start:tab-b",
          "end:tab-b",
        ]),
      "expected reloads to finish one at a time",
    );
  });

  it("binds the close context command to the effective batch", function () {
    const controller = new TabCommandController({} as any);
    let received: Array<string | null> = [];
    (controller as any).closeMany = (tabIds: Array<string | null>) => {
      received = tabIds;
    };

    const closeItem = controller
      .getContextMenuItemsForTabs(["tab-a", "tab-b"])
      .find((item) => item.id === "close");
    closeItem?.handler();

    assert(
      JSON.stringify(received) === JSON.stringify(["tab-a", "tab-b"]),
      "expected the context close command to receive the full selection",
    );
  });
});
