import TabGroupStore from "../../src/modules/verticalTabs/groupStore";
import {
  TrackedTab,
  VirtualGroup,
  VirtualGroupMember,
} from "../../src/modules/verticalTabs/types";

function assert(condition: unknown, message: string) {
  if (!condition) {
    throw new Error(message);
  }
}

function makeTab(overrides: Partial<TrackedTab>): TrackedTab {
  return {
    key: "tab:1",
    tabId: "1",
    type: "reader",
    title: "Paper",
    itemID: 1,
    parentItemID: null,
    isOpen: true,
    isSelected: false,
    nativeIndex: 0,
    openedAt: 1,
    iconKey: "reader",
    ...overrides,
  };
}

function makeGroup(overrides: Partial<VirtualGroup>): VirtualGroup {
  return {
    id: "group-1",
    name: "Group",
    color: "#F6B433",
    collapsed: false,
    sortMode: "manual",
    members: [],
    ...overrides,
  };
}

function makeMember(
  overrides: Partial<VirtualGroupMember>,
): VirtualGroupMember {
  return {
    id: "member-1",
    key: "item:1",
    sourceTabKey: "tab:1",
    tabId: "1",
    type: "reader",
    title: "Paper",
    itemID: 1,
    parentItemID: null,
    isOpen: true,
    openedAt: 1,
    iconKey: "reader",
    ...overrides,
  };
}

describe("TabGroupStore", function () {
  beforeEach(function () {
    if (!(globalThis as any).ztoolkit) {
      (globalThis as any).ztoolkit = {
        log: () => undefined,
      };
    }
    if (!(globalThis as any).Zotero) {
      (globalThis as any).Zotero = {
        Prefs: {
          get: () => null,
        },
      };
    }
  });

  it("filters grouped tabs from the ungrouped tab list", function () {
    const groupedTab = makeTab({
      key: "tab:1",
      tabId: "1",
      itemID: 1,
      nativeIndex: 0,
    });
    const ungroupedTab = makeTab({
      key: "tab:2",
      tabId: "2",
      itemID: 2,
      nativeIndex: 1,
    });
    const store = new TabGroupStore({} as _ZoteroTypes.MainWindow);
    store.setGroups([
      makeGroup({
        members: [makeMember({})],
      }),
    ]);

    const ungroupedTabs = store.getUngroupedTabs([groupedTab, ungroupedTab]);

    assert(ungroupedTabs.length === 1, "expected one ungrouped tab");
    assert(
      ungroupedTabs[0].key === "tab:2",
      "expected grouped tab to be hidden",
    );
  });

  it("filters grouped tabs when member and tab keys are equivalent aliases", function () {
    const groupedTab = makeTab({
      key: "tab:reader-attachment",
      tabId: "reader-attachment",
      type: "reader",
      itemID: 10,
      parentItemID: 100,
      nativeIndex: 0,
    });
    const ungroupedTab = makeTab({
      key: "tab:other",
      tabId: "other",
      itemID: 20,
      parentItemID: 200,
      nativeIndex: 1,
    });
    const store = new TabGroupStore({} as _ZoteroTypes.MainWindow);
    store.setGroups([
      makeGroup({
        members: [
          makeMember({
            key: "item:100",
            tabId: null,
            itemID: null,
            parentItemID: 100,
            type: "reader-unloaded",
            isOpen: false,
          }),
        ],
      }),
    ]);

    const ungroupedTabs = store.getUngroupedTabs([groupedTab, ungroupedTab]);

    assert(ungroupedTabs.length === 1, "expected one ungrouped tab");
    assert(
      ungroupedTabs[0].key === "tab:other",
      "expected alias-matched grouped tab to be hidden",
    );
  });

  it("builds one shared group, member, and ungrouped tab order", function () {
    const store = new TabGroupStore({} as _ZoteroTypes.MainWindow);
    const groupASecond = makeTab({
      key: "tab:2",
      tabId: "2",
      itemID: 2,
      nativeIndex: 4,
    });
    const ungroupedFirst = makeTab({
      key: "tab:3",
      tabId: "3",
      itemID: 3,
      nativeIndex: 1,
    });
    const groupBOnly = makeTab({
      key: "tab:4",
      tabId: "4",
      itemID: 4,
      nativeIndex: 2,
    });
    const groupAFirst = makeTab({
      key: "tab:1",
      tabId: "1",
      itemID: 1,
      nativeIndex: 3,
    });
    const ungroupedSecond = makeTab({
      key: "tab:5",
      tabId: "5",
      itemID: 5,
      nativeIndex: 5,
    });
    store.setGroups([
      makeGroup({
        id: "group-a",
        members: [
          makeMember({ id: "member-a1", key: "item:1", itemID: 1 }),
          makeMember({ id: "member-a2", key: "item:2", itemID: 2 }),
        ],
      }),
      makeGroup({
        id: "group-b",
        members: [makeMember({ id: "member-b1", key: "item:4", itemID: 4 })],
      }),
    ]);

    const ordered = store.getTabsInSharedOrder([
      groupASecond,
      ungroupedFirst,
      groupBOnly,
      groupAFirst,
      ungroupedSecond,
    ]);

    assert(
      JSON.stringify(ordered.map((tab) => tab.key)) ===
        JSON.stringify(["tab:1", "tab:2", "tab:4", "tab:3", "tab:5"]),
      "expected group and member order before native ungrouped order",
    );
  });

  it("creates one group containing all requested tabs", function () {
    const store = new TabGroupStore({} as _ZoteroTypes.MainWindow);
    const firstTab = makeTab({
      key: "tab:1",
      tabId: "1",
      itemID: 1,
      nativeIndex: 0,
      title: "First",
    });
    const secondTab = makeTab({
      key: "tab:2",
      tabId: "2",
      itemID: 2,
      nativeIndex: 1,
      title: "Second",
    });

    const group = store.createGroupFromTabs([firstTab, secondTab], "Batch");

    assert(group?.name === "Batch", "expected requested group name");
    assert(group?.members.length === 2, "expected both tabs in one group");
    assert(
      JSON.stringify(group?.members.map((member) => member.key)) ===
        JSON.stringify(["item:1", "item:2"]),
      "expected group members to preserve tab order",
    );
  });

  it("keeps single-tab group creation available", function () {
    const store = new TabGroupStore({} as _ZoteroTypes.MainWindow);
    const group = store.createGroupFromTab(
      makeTab({
        key: "tab:1",
        tabId: "1",
        itemID: 1,
      }),
      "Single",
    );

    assert(group.name === "Single", "expected single-tab group name");
    assert(group.members.length === 1, "expected only one member");
    assert(group.members[0].key === "item:1", "expected source tab member");
  });

  it("creates and preserves an empty group until it is dissolved", function () {
    const store = new TabGroupStore({} as _ZoteroTypes.MainWindow);
    const group = store.createEmptyGroup("Inbox");

    assert(group.name === "Inbox", "expected requested empty group name");
    assert(group.members.length === 0, "expected no initial members");
    assert(store.getGroups().length === 1, "expected empty group to persist");

    store.dissolveGroup(group.id);

    assert(
      store.getGroups().length === 0,
      "expected explicit dissolve to remove",
    );
  });

  it("marks a grouped member virtual when its tracked tab closes", function () {
    const store = new TabGroupStore({} as _ZoteroTypes.MainWindow);
    store.setGroups([
      makeGroup({
        members: [makeMember({})],
      }),
    ]);

    const changed = store.syncTrackedTabs([]);
    const member = store.getGroups()[0].members[0];

    assert(changed, "expected sync to report a state change");
    assert(member.isOpen === false, "expected closed member to become virtual");
    assert(
      member.sourceTabKey === null,
      "expected closed member source key cleared",
    );
    assert(member.tabId === null, "expected closed member tab id cleared");
  });

  it("reorders groups around the requested target position", function () {
    const store = new TabGroupStore({} as _ZoteroTypes.MainWindow);
    store.setGroups([
      makeGroup({ id: "group-1", members: [makeMember({ id: "member-1" })] }),
      makeGroup({
        id: "group-2",
        members: [makeMember({ id: "member-2", key: "item:2" })],
      }),
      makeGroup({
        id: "group-3",
        members: [makeMember({ id: "member-3", key: "item:3" })],
      }),
    ]);

    store.reorderGroup("group-1", "group-3", "after");

    assert(
      JSON.stringify(store.getGroups().map((group) => group.id)) ===
        JSON.stringify(["group-2", "group-3", "group-1"]),
      "expected source group to move after target group",
    );
  });

  it("moves a member before a target member in another group", function () {
    const store = new TabGroupStore({} as _ZoteroTypes.MainWindow);
    store.setGroups([
      makeGroup({
        id: "group-1",
        members: [makeMember({ id: "member-1", key: "item:1" })],
      }),
      makeGroup({
        id: "group-2",
        members: [
          makeMember({ id: "member-2", key: "item:2" }),
          makeMember({ id: "member-3", key: "item:3" }),
        ],
      }),
    ]);

    store.moveMemberToGroup("group-1", "group-2", "item:1", "item:2", "before");

    const groups = store.getGroups();
    assert(groups.length === 2, "expected empty source group to be preserved");
    assert(
      groups.find((group) => group.id === "group-1")?.members.length === 0,
      "expected source group to remain empty",
    );
    const targetGroup = groups.find((group) => group.id === "group-2");
    assert(
      JSON.stringify(targetGroup?.members.map((member) => member.key)) ===
        JSON.stringify(["item:1", "item:2", "item:3"]),
      "expected moved member before target member",
    );
  });

  it("moves a member after a target member in another group", function () {
    const store = new TabGroupStore({} as _ZoteroTypes.MainWindow);
    store.setGroups([
      makeGroup({
        id: "group-1",
        members: [
          makeMember({ id: "member-1", key: "item:1" }),
          makeMember({ id: "member-4", key: "item:4" }),
        ],
      }),
      makeGroup({
        id: "group-2",
        members: [
          makeMember({ id: "member-2", key: "item:2" }),
          makeMember({ id: "member-3", key: "item:3" }),
        ],
      }),
    ]);

    store.moveMemberToGroup("group-1", "group-2", "item:1", "item:2", "after");

    const groups = store.getGroups();
    const sourceGroup = groups.find((group) => group.id === "group-1");
    const targetGroup = groups.find((group) => group.id === "group-2");
    assert(sourceGroup?.members.length === 1, "expected source member removed");
    assert(
      JSON.stringify(targetGroup?.members.map((member) => member.key)) ===
        JSON.stringify(["item:2", "item:1", "item:3"]),
      "expected moved member after target member",
    );
  });

  it("keeps move-to-group append behavior without a target member", function () {
    const store = new TabGroupStore({} as _ZoteroTypes.MainWindow);
    store.setGroups([
      makeGroup({
        id: "group-1",
        members: [
          makeMember({ id: "member-1", key: "item:1" }),
          makeMember({ id: "member-3", key: "item:3" }),
        ],
      }),
      makeGroup({
        id: "group-2",
        members: [makeMember({ id: "member-2", key: "item:2" })],
      }),
    ]);

    store.moveMemberToGroup("group-1", "group-2", "item:1");

    const targetGroup = store
      .getGroups()
      .find((group) => group.id === "group-2");
    assert(
      JSON.stringify(targetGroup?.members.map((member) => member.key)) ===
        JSON.stringify(["item:2", "item:1"]),
      "expected move without target member to append",
    );
  });

  it("adds an ungrouped tab before a target member", function () {
    const store = new TabGroupStore({} as _ZoteroTypes.MainWindow);
    store.setGroups([
      makeGroup({
        id: "group-1",
        members: [
          makeMember({ id: "member-2", key: "item:2", itemID: 2 }),
          makeMember({ id: "member-3", key: "item:3", itemID: 3 }),
        ],
      }),
    ]);

    store.addTabToGroup(
      "group-1",
      makeTab({ key: "tab:1", tabId: "1", itemID: 1 }),
      "item:2",
      "before",
    );

    assert(
      JSON.stringify(
        store.getGroups()[0].members.map((member) => member.key),
      ) === JSON.stringify(["item:1", "item:2", "item:3"]),
      "expected added tab before target member",
    );
  });

  it("adds an ungrouped tab after a target member", function () {
    const store = new TabGroupStore({} as _ZoteroTypes.MainWindow);
    store.setGroups([
      makeGroup({
        id: "group-1",
        members: [
          makeMember({ id: "member-2", key: "item:2", itemID: 2 }),
          makeMember({ id: "member-3", key: "item:3", itemID: 3 }),
        ],
      }),
    ]);

    store.addTabToGroup(
      "group-1",
      makeTab({ key: "tab:1", tabId: "1", itemID: 1 }),
      "item:2",
      "after",
    );

    assert(
      JSON.stringify(
        store.getGroups()[0].members.map((member) => member.key),
      ) === JSON.stringify(["item:2", "item:1", "item:3"]),
      "expected added tab after target member",
    );
  });

  it("assigns an open tab to exactly one shared group", function () {
    const store = new TabGroupStore({} as _ZoteroTypes.MainWindow);
    const tab = makeTab({ key: "tab:1", tabId: "1", itemID: 1 });
    store.setGroups([
      makeGroup({
        id: "group-1",
        members: [makeMember({ id: "member-1", key: "item:1" })],
      }),
      makeGroup({
        id: "group-2",
        members: [makeMember({ id: "member-2", key: "item:2", itemID: 2 })],
      }),
    ]);

    store.assignTabToGroup("group-2", tab);

    const groups = store.getGroups();
    assert(groups.length === 2, "expected empty source group to be preserved");
    assert(
      groups.find((group) => group.id === "group-1")?.members.length === 0,
      "expected source group to remain empty",
    );
    const targetGroup = groups.find((group) => group.id === "group-2");
    assert(
      JSON.stringify(targetGroup?.members.map((member) => member.key)) ===
        JSON.stringify(["item:2", "item:1"]),
      "expected tab to appear once in the target group",
    );
  });

  it("omits only a group that already contains the full selection", function () {
    const store = new TabGroupStore({} as _ZoteroTypes.MainWindow);
    const firstTab = makeTab({ key: "tab:1", tabId: "1", itemID: 1 });
    const secondTab = makeTab({ key: "tab:2", tabId: "2", itemID: 2 });
    store.setGroups([
      makeGroup({
        id: "group-1",
        members: [makeMember({ key: "item:1", itemID: 1 })],
      }),
      makeGroup({ id: "group-2", members: [] }),
    ]);

    assert(
      JSON.stringify(
        store.getAssignableGroups([firstTab]).map((group) => group.id),
      ) === JSON.stringify(["group-2"]),
      "expected the current group to be omitted for one selected tab",
    );
    assert(
      JSON.stringify(
        store
          .getAssignableGroups([firstTab, secondTab])
          .map((group) => group.id),
      ) === JSON.stringify(["group-1", "group-2"]),
      "expected mixed selection to allow every changing destination",
    );
  });

  it("creates a new group by moving selected tabs out of old groups", function () {
    const store = new TabGroupStore({} as _ZoteroTypes.MainWindow);
    const firstTab = makeTab({ key: "tab:1", tabId: "1", itemID: 1 });
    const secondTab = makeTab({ key: "tab:2", tabId: "2", itemID: 2 });
    store.setGroups([
      makeGroup({
        id: "group-old",
        members: [
          makeMember({ id: "member-1", key: "item:1", itemID: 1 }),
          makeMember({ id: "member-3", key: "item:3", itemID: 3 }),
        ],
      }),
    ]);

    const created = store.createGroupFromTabs(
      [firstTab, secondTab],
      "Selected",
    );

    const groups = store.getGroups();
    assert(groups.length === 2, "expected old and new groups");
    assert(
      groups.find((group) => group.id === "group-old")?.members[0].key ===
        "item:3",
      "expected selected member removed from old group",
    );
    assert(
      JSON.stringify(created?.members.map((member) => member.key)) ===
        JSON.stringify(["item:1", "item:2"]),
      "expected selected tabs in the new group",
    );
  });

  it("indexes group assignments with one lookup pass per open tab", function () {
    const store = new TabGroupStore({} as _ZoteroTypes.MainWindow);
    const tabs = Array.from({ length: 500 }, (_, index) =>
      makeTab({
        key: `tab:${index}`,
        tabId: String(index),
        itemID: index,
        nativeIndex: index,
      }),
    );
    store.setGroups(
      Array.from({ length: 100 }, (_, groupIndex) =>
        makeGroup({
          id: `group-${groupIndex}`,
          members: tabs
            .slice(groupIndex * 5, groupIndex * 5 + 5)
            .map((tab, memberIndex) =>
              makeMember({
                id: `member-${groupIndex}-${memberIndex}`,
                key: `item:${tab.itemID}`,
                sourceTabKey: tab.key,
                tabId: tab.tabId,
                itemID: tab.itemID,
              }),
            ),
        }),
      ),
    );

    let tabLookupCount = 0;
    const originalLookup = store.getMemberLookupKeysFromTab.bind(store);
    store.getMemberLookupKeysFromTab = (tab) => {
      tabLookupCount += 1;
      return originalLookup(tab);
    };

    const assignments = store.getGroupAssignments(tabs);

    assert(assignments.size === 500, "expected every tab to be assigned");
    assert(
      tabLookupCount === tabs.length,
      "expected one indexed lookup pass per tab",
    );
  });
});
