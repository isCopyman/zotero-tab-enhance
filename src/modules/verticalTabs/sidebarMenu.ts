import { getString } from "../../utils/locale";
import { getGroupColorPalette } from "../../utils/prefs";
import TabGroupStore from "./groupStore";
import TabCommandController, { TabCommandItem } from "./tabCommands";
import { ContextMenuTarget } from "./sidebarCommon";
import { TrackedTab, VirtualGroup, VirtualGroupMember } from "./types";

type SidebarMenuActions = {
  beginCreateGroupEditor: (tabs: TrackedTab[]) => void;
  beginCreateGroupFromMemberEditor: (member: VirtualGroupMember) => void;
  beginRenameGroupEditor: (groupId: string) => void;
  openGroupMembers: (
    groupId: string,
    options?: { closeOthers?: boolean },
  ) => Promise<void>;
  closeGroupMembers: (groupId: string) => void;
};

type SidebarMenuLookups = {
  getTrackedTabByKey: (tabKey: string) => TrackedTab | null;
  getTrackedTabByMemberKey: (memberKey: string) => TrackedTab | null;
  getSelectedTrackedTabs: (targetTabKey: string) => TrackedTab[];
};

export default class SidebarMenuController {
  private openRequestToken = 0;

  constructor(
    private readonly document: Document,
    private readonly commandController: TabCommandController,
    private readonly groupStore: TabGroupStore,
    private readonly lookups: SidebarMenuLookups,
    private readonly actions: SidebarMenuActions,
  ) {}

  public showContextMenu(
    contextMenu: XULPopupElement | undefined,
    target: ContextMenuTarget,
    screenX: number,
    screenY: number,
  ): void {
    if (!contextMenu) {
      return;
    }

    const requestToken = ++this.openRequestToken;
    const populateAndOpen = () => {
      if (requestToken !== this.openRequestToken) {
        return;
      }
      this.clearContextMenu(contextMenu);

      switch (target.kind) {
        case "tab":
          this.populateTabContextMenu(contextMenu, target.tabKey);
          break;
        case "group-header":
          this.populateGroupHeaderContextMenu(contextMenu, target.groupId);
          break;
        case "group-member":
          this.populateGroupMemberContextMenu(
            contextMenu,
            target.groupId,
            target.memberKey,
          );
          break;
      }

      if (!contextMenu.firstChild) {
        return;
      }

      contextMenu.openPopupAtScreen(screenX, screenY, true);
    };

    if (!this.isContextMenuActive(contextMenu)) {
      populateAndOpen();
      return;
    }

    contextMenu.addEventListener("popuphidden", populateAndOpen, {
      once: true,
    });
    if (contextMenu.state !== "hiding") {
      contextMenu.hidePopup();
    }
  }

  public hideContextMenu(contextMenu: XULPopupElement | undefined): void {
    if (!contextMenu) {
      return;
    }

    this.openRequestToken += 1;
    if (!this.isContextMenuActive(contextMenu)) {
      this.clearContextMenu(contextMenu);
      return;
    }

    const clearAfterHidden = () => this.clearContextMenu(contextMenu);
    contextMenu.addEventListener("popuphidden", clearAfterHidden, {
      once: true,
    });
    if (contextMenu.state !== "hiding") {
      contextMenu.hidePopup();
    }
  }

  private clearContextMenu(contextMenu: XULPopupElement): void {
    while (contextMenu.firstChild) {
      contextMenu.removeChild(contextMenu.firstChild);
    }
  }

  private isContextMenuActive(contextMenu: XULPopupElement): boolean {
    return (
      contextMenu.state === "open" ||
      contextMenu.state === "showing" ||
      contextMenu.state === "hiding"
    );
  }

  private populateTabContextMenu(
    contextMenu: XULPopupElement,
    tabKey: string,
  ): void {
    const tracked = this.lookups.getTrackedTabByKey(tabKey);
    if (!tracked) {
      return;
    }
    const selectedTabs = this.lookups.getSelectedTrackedTabs(tabKey);

    this.commandController
      .getContextMenuItemsForTabs(selectedTabs.map((tab) => tab.tabId))
      .forEach((item) =>
        contextMenu.appendChild(this.renderContextMenuItem(contextMenu, item)),
      );

    this.appendSeparator(contextMenu);
    this.appendMenuItem(contextMenu, getString("move-to-new-group"), () => {
      this.actions.beginCreateGroupEditor(selectedTabs);
    });

    const groups = this.groupStore.getAssignableGroups(selectedTabs);
    if (groups.length > 0) {
      this.appendGroupSubmenu(
        contextMenu,
        getString("move-to-group"),
        groups,
        (group) => () =>
          selectedTabs.forEach((tab) =>
            this.groupStore.assignTabToGroup(group.id, tab),
          ),
      );
    }
    if (selectedTabs.some((tab) => this.groupStore.findGroupForTab(tab))) {
      this.appendMenuItem(contextMenu, getString("remove-from-group"), () => {
        selectedTabs.forEach((tab) => this.groupStore.removeTab(tab));
      });
    }
  }

  private populateGroupMemberContextMenu(
    contextMenu: XULPopupElement,
    groupId: string,
    memberKey: string,
  ): void {
    const group = this.groupStore.findGroupById(groupId);
    const member =
      group?.members.find((item) => item.key === memberKey) ?? null;
    if (!group || !member) {
      return;
    }

    const liveTab = this.lookups.getTrackedTabByMemberKey(member.key);
    const selectedTabs = liveTab
      ? this.lookups.getSelectedTrackedTabs(liveTab.key)
      : [];
    if (liveTab) {
      this.commandController
        .getContextMenuItemsForTabs(selectedTabs.map((tab) => tab.tabId))
        .forEach((item) =>
          contextMenu.appendChild(
            this.renderContextMenuItem(contextMenu, item),
          ),
        );
      this.appendSeparator(contextMenu);
    } else {
      this.commandController
        .getVirtualMemberContextMenuItems(member)
        .forEach((item) =>
          contextMenu.appendChild(
            this.renderContextMenuItem(contextMenu, item),
          ),
        );
      if (contextMenu.firstChild) {
        this.appendSeparator(contextMenu);
      }
    }

    this.appendMenuItem(contextMenu, getString("move-to-new-group"), () =>
      liveTab
        ? this.actions.beginCreateGroupEditor(selectedTabs)
        : this.actions.beginCreateGroupFromMemberEditor(member),
    );

    const otherGroups = liveTab
      ? this.groupStore.getAssignableGroups(selectedTabs)
      : this.groupStore.getGroups().filter((item) => item.id !== group.id);
    if (otherGroups.length > 0) {
      this.appendGroupSubmenu(
        contextMenu,
        getString("move-to-group"),
        otherGroups,
        (targetGroup) => () =>
          liveTab
            ? selectedTabs.forEach((tab) =>
                this.groupStore.assignTabToGroup(targetGroup.id, tab),
              )
            : this.groupStore.moveMemberToGroup(
                group.id,
                targetGroup.id,
                member.key,
              ),
      );
    }

    this.appendMenuItem(contextMenu, getString("remove-from-group"), () => {
      if (liveTab) {
        selectedTabs.forEach((tab) => this.groupStore.removeTab(tab));
      } else {
        this.groupStore.removeMember(group.id, member.key);
      }
    });
  }

  private populateGroupHeaderContextMenu(
    contextMenu: XULPopupElement,
    groupId: string,
  ): void {
    const group = this.groupStore.findGroupById(groupId);
    if (!group) {
      return;
    }

    this.appendMenuItem(contextMenu, getString("open-group-all"), async () => {
      await this.actions.openGroupMembers(group.id);
    });
    this.appendMenuItem(contextMenu, getString("open-group-only"), async () => {
      await this.actions.openGroupMembers(group.id, { closeOthers: true });
    });
    this.appendMenuItem(contextMenu, getString("close-group-all"), () => {
      this.actions.closeGroupMembers(group.id);
    });
    this.appendSeparator(contextMenu);
    this.appendMenuItem(
      contextMenu,
      group.collapsed ? getString("expand-group") : getString("collapse-group"),
      () => this.groupStore.toggleCollapsed(group.id),
    );
    this.appendMenuItem(contextMenu, getString("rename-group"), () => {
      this.actions.beginRenameGroupEditor(group.id);
    });
    this.appendColorSubmenu(contextMenu, group.id, group.color);
    this.appendSeparator(contextMenu);
    this.appendMenuItem(contextMenu, getString("dissolve-group"), () => {
      this.groupStore.dissolveGroup(group.id);
    });
  }

  private renderContextMenuItem(
    contextMenu: XULPopupElement,
    item: TabCommandItem,
  ): XULElement {
    return this.createMenuItem(
      contextMenu,
      item.label,
      async () => {
        if (item.disabled) {
          return;
        }
        await item.handler();
      },
      Boolean(item.disabled),
    );
  }

  private appendMenuItem(
    contextMenu: XULPopupElement,
    label: string,
    handler: () => void | Promise<void>,
    disabled = false,
  ): void {
    contextMenu.appendChild(
      this.createMenuItem(contextMenu, label, handler, disabled),
    );
  }

  private appendSeparator(contextMenu: XULPopupElement): void {
    if (!contextMenu.firstChild) {
      return;
    }

    contextMenu.appendChild(
      ztoolkit.createXULElement(this.document, "menuseparator"),
    );
  }

  private appendGroupSubmenu(
    contextMenu: XULPopupElement,
    label: string,
    groups: VirtualGroup[],
    handlerFactory: (group: VirtualGroup) => () => void,
  ): void {
    if (groups.length === 0) {
      return;
    }

    const menu = ztoolkit.createXULElement(this.document, "menu");
    menu.setAttribute("label", label);
    const popup = ztoolkit.createXULElement(this.document, "menupopup");

    groups.forEach((group) => {
      popup.appendChild(
        this.createMenuItem(
          contextMenu,
          group.name,
          handlerFactory(group),
          false,
          group.color,
        ),
      );
    });

    menu.appendChild(popup);
    contextMenu.appendChild(menu);
  }

  private appendColorSubmenu(
    contextMenu: XULPopupElement,
    groupId: string,
    currentColor: string,
  ): void {
    const menu = ztoolkit.createXULElement(this.document, "menu");
    menu.setAttribute("label", getString("change-group-color"));
    const popup = ztoolkit.createXULElement(this.document, "menupopup");

    const palette = getGroupColorPalette();
    palette.forEach((color, index) => {
      popup.appendChild(
        this.createMenuItem(
          contextMenu,
          `${getString("group-color")} ${index + 1}`,
          () => this.groupStore.setColor(groupId, color),
          color === currentColor,
          color,
        ),
      );
    });

    menu.appendChild(popup);
    contextMenu.appendChild(menu);
  }

  private createMenuItem(
    contextMenu: XULPopupElement,
    label: string,
    handler: () => void | Promise<void>,
    disabled = false,
    color?: string,
  ): XULElement {
    const menuItem = ztoolkit.createXULElement(this.document, "menuitem");
    menuItem.setAttribute("label", label);
    menuItem.addEventListener("command", async () => {
      this.hideContextMenu(contextMenu);
      if (disabled) {
        return;
      }
      await handler();
    });

    if (disabled) {
      menuItem.setAttribute("disabled", "true");
    }
    if (color) {
      menuItem.setAttribute("style", `color:${color};`);
    }

    return menuItem;
  }
}
