import SidebarMenuController from "../../src/modules/verticalTabs/sidebarMenu";

function assert(condition: unknown, message: string) {
  if (!condition) {
    throw new Error(message);
  }
}

describe("SidebarMenuController", function () {
  it("opens a closed context menu without hiding it first", function () {
    const popup = document.createElement("div") as unknown as XULPopupElement;
    let hideCount = 0;
    let openCount = 0;
    Object.defineProperty(popup, "state", {
      configurable: true,
      value: "closed",
    });
    popup.hidePopup = () => {
      hideCount += 1;
    };
    popup.openPopupAtScreen = () => {
      openCount += 1;
    };

    const controller = new SidebarMenuController(
      document,
      {} as any,
      {} as any,
      {
        getTrackedTabByKey: () => null,
        getTrackedTabByMemberKey: () => null,
        getSelectedTrackedTabs: () => [],
      },
      {
        beginCreateGroupEditor: () => undefined,
        beginCreateGroupFromMemberEditor: () => undefined,
        beginRenameGroupEditor: () => undefined,
        openGroupMembers: async () => undefined,
        closeGroupMembers: () => undefined,
      },
    );
    (controller as any).populateGroupHeaderContextMenu = (
      contextMenu: XULPopupElement,
    ) => {
      contextMenu.appendChild(document.createElement("span"));
    };

    controller.showContextMenu(
      popup,
      { kind: "group-header", groupId: "group-1" },
      100,
      120,
    );

    assert(hideCount === 0, "expected no initial hide transition");
    assert(openCount === 1, "expected the first right-click to open");
    assert(popup.childElementCount > 0, "expected populated menu items");
  });
});
