import { ZoteroToolkit } from "zotero-plugin-toolkit";
import { getString } from "../utils/locale";
import TabCommandController from "./verticalTabs/tabCommands";
import { getPref } from "../utils/prefs";
import HorizontalTabGroups from "./horizontalTabGroups";
import TabGroupStore from "./verticalTabs/groupStore";
import TabSelectionStore from "./verticalTabs/selectionStore";
import TabTrackerService from "./verticalTabs/tabTracker";

interface TabInfo {
  tabId: string | null;
  isSelected: boolean;
  tabTitle: string | null;
}

interface MenuItemConfig {
  id: string;
  label: string;
  handler: () => Promise<void> | void;
  disabled?: boolean;
}

interface GroupMenuItemConfig {
  id: string;
  name: string;
  color: string;
}

const MENU_ITEM_IDS = {
  SHOW_IN_FILESYSTEM: "show-in-filesystem",
  RELOAD: "reload",
  COPY_REFERENCE: "copy-to-clipboard",
} as const;

export default class TabEnhance {
  private window: _ZoteroTypes.MainWindow;
  private document: Document;
  private initialized: boolean;
  private lastClickedTabInfo: TabInfo | null = null;
  private handleContextMenuEvent!: (event: Event) => void;
  private handlepopupshowingEvent!: (event: Event) => void;
  private ztoolkit: ZoteroToolkit = ztoolkit;
  private availableMenuItems: MenuItemConfig[] = [];
  private commandController: TabCommandController;
  private horizontalTabGroups: HorizontalTabGroups;

  constructor(
    window: _ZoteroTypes.MainWindow,
    tracker: TabTrackerService,
    private readonly groupStore: TabGroupStore,
    selectionStore: TabSelectionStore,
  ) {
    this.window = window;
    if (!window.document) {
      throw new Error("Document is not available on the provided window.");
    }
    this.document = window.document;
    this.initialized = false;
    this.commandController = new TabCommandController(window);
    this.horizontalTabGroups = new HorizontalTabGroups(
      window,
      tracker,
      groupStore,
      selectionStore,
    );
  }

  public init(): void {
    if (this.initialized) {
      this.ztoolkit.log("TabEnhance module already initialized, skipping");
      return;
    }
    this.registerEventHandlers();
    this.removeAllEventListeners();
    this.attachEventListeners();
    this.horizontalTabGroups.init();
    this.initialized = true;
    this.ztoolkit.log("TabEnhance module initialized successfully");
  }

  destroy() {
    if (!this.initialized) {
      this.ztoolkit.log("TabEnhance module not initialized, skipping destroy");
      return;
    }
    this.removeAllEventListeners();
    this.horizontalTabGroups.destroy();
    this.initialized = false;
    this.ztoolkit.log("TabEnhance module destroyed successfully");
  }

  private registerEventHandlers() {
    this.handleContextMenuEvent = (event: Event) => {
      this.lastClickedTabInfo = this.getSelectedTabInfo(event.target);
      this.horizontalTabGroups.prepareContextTarget(
        this.lastClickedTabInfo?.tabId ?? null,
      );
    };

    this.handlepopupshowingEvent = (event: Event) => {
      if (!this.lastClickedTabInfo) return;
      this.addExtraMenuItems(event.target, this.lastClickedTabInfo);
      this.lastClickedTabInfo = null;
    };
  }

  private getSelectedTabInfo(element: EventTarget | null): TabInfo | null {
    if (!element) return null;
    let tabElement = element as Element;
    while (tabElement && !tabElement.classList.contains("tab")) {
      if (!tabElement.parentNode) return null;
      tabElement = tabElement.parentNode as Element;
    }
    if (!tabElement) return null;

    const tabId = tabElement.getAttribute("data-id");

    if (tabId === null || tabId === "zotero-pane") return null;

    const isSelected = tabElement.classList.contains("selected");
    let tabTitle: string | null = null;

    const tabNameElement = tabElement.querySelector(".tab-name");
    if (tabNameElement) {
      tabTitle =
        tabNameElement.getAttribute("title") || tabNameElement.textContent;
    }

    return { tabId, isSelected, tabTitle };
  }

  private updateAvailableMenuItems(
    targetTabs: ReturnType<HorizontalTabGroups["getTargetTabs"]>,
  ) {
    this.availableMenuItems = [];
    const items = this.commandController.getContextMenuItemsForTabs(
      targetTabs.map((tab) => tab.tabId),
    );

    items.forEach((item) => {
      if (
        item.id === MENU_ITEM_IDS.COPY_REFERENCE &&
        !getPref("enableCopyReference")
      ) {
        return;
      }
      if (
        item.id === MENU_ITEM_IDS.SHOW_IN_FILESYSTEM &&
        !getPref("enableGoToAttachment")
      ) {
        return;
      }
      if (item.id === MENU_ITEM_IDS.RELOAD && !getPref("enableReloadTab")) {
        return;
      }
      if (item.id === "close" && targetTabs.length === 1) {
        return;
      }
      this.availableMenuItems.push(item);
    });
  }

  private addExtraMenuItems(element: EventTarget | null, tabInfo: TabInfo) {
    const menupopup = element as Element;

    const targetTabs = this.horizontalTabGroups.getTargetTabs(tabInfo.tabId);
    if (!targetTabs.length) {
      return;
    }
    this.updateAvailableMenuItems(targetTabs);
    const groups = this.getAvailableGroups(targetTabs);

    menupopup.appendChild(
      this.ztoolkit.createXULElement(this.document, "menuseparator"),
    );

    this.availableMenuItems.forEach((config) => {
      this.addMenuItemToPopup(menupopup, config);
    });

    this.addMenuItemToPopup(menupopup, {
      id: "move-to-new-group",
      label: getString("move-to-new-group"),
      handler: () => {
        const groupName = this.window.prompt(
          getString("group-name-prompt"),
          tabInfo.tabTitle ?? getString("new-group"),
        );
        if (groupName === null) {
          return;
        }
        this.horizontalTabGroups.createGroupForTarget(
          tabInfo.tabId,
          groupName.trim() || getString("new-group"),
        );
      },
    });

    if (groups.length > 0) {
      this.addGroupSubmenuToPopup(menupopup, tabInfo, groups);
    }
    if (this.horizontalTabGroups.targetIncludesGroupedTab(tabInfo.tabId)) {
      this.addMenuItemToPopup(menupopup, {
        id: "remove-from-group",
        label: getString("remove-from-group"),
        handler: () => {
          this.horizontalTabGroups.removeTargetFromGroups(tabInfo.tabId);
        },
      });
    }
  }

  private addMenuItemToPopup(element: Element, config: MenuItemConfig) {
    const menuItem = this.ztoolkit.createXULElement(this.document, "menuitem");
    menuItem.setAttribute("id", config.id);
    menuItem.setAttribute("label", config.label);
    if (config.disabled) {
      menuItem.setAttribute("disabled", "true");
    }
    menuItem.addEventListener("command", () => void config.handler());
    element.appendChild(menuItem);
  }

  private addGroupSubmenuToPopup(
    element: Element,
    tabInfo: TabInfo,
    groups: GroupMenuItemConfig[],
  ) {
    const menu = this.ztoolkit.createXULElement(this.document, "menu");
    menu.setAttribute("label", getString("move-to-group"));

    const popup = this.ztoolkit.createXULElement(this.document, "menupopup");
    groups.forEach((group) => {
      const menuItem = this.ztoolkit.createXULElement(
        this.document,
        "menuitem",
      );
      menuItem.setAttribute("label", group.name);
      menuItem.setAttribute("style", `color:${group.color};`);
      menuItem.addEventListener("command", () => {
        this.horizontalTabGroups.assignTargetToGroup(tabInfo.tabId, group.id);
      });
      popup.appendChild(menuItem);
    });

    menu.appendChild(popup);
    element.appendChild(menu);
  }

  private getAvailableGroups(
    tabs: ReturnType<HorizontalTabGroups["getTargetTabs"]>,
  ): GroupMenuItemConfig[] {
    return this.groupStore.getAssignableGroups(tabs).map((group) => ({
      id: group.id,
      name: group.name,
      color: group.color,
    }));
  }

  private removeAllEventListeners() {
    const tabContainers = this.getTabContainers();
    tabContainers.forEach((container) => {
      container.removeEventListener("contextmenu", this.handleContextMenuEvent);
    });

    this.document.removeEventListener(
      "popupshowing",
      this.handlepopupshowingEvent,
    );
  }

  private getTabContainers(): Element[] {
    return [this.document.querySelector(".tabs-wrapper .tabs")].filter(
      (container) => container !== null,
    );
  }

  private attachEventListeners() {
    const tabContainers = this.getTabContainers();
    tabContainers.forEach((container) => {
      container.addEventListener("contextmenu", this.handleContextMenuEvent);
    });

    this.document.addEventListener(
      "popupshowing",
      this.handlepopupshowingEvent,
    );
  }
}
