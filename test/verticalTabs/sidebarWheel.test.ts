import VerticalTabSidebar from "../../src/modules/verticalTabs/sidebar";

function assert(condition: unknown, message: string) {
  if (!condition) {
    throw new Error(message);
  }
}

function makeSidebar() {
  const listContainer = {
    clientHeight: 200,
    scrollTop: 10,
  };
  const sidebar = Object.create(VerticalTabSidebar.prototype) as any;
  Object.assign(sidebar, {
    listContainer,
    draggedTabKey: null,
    draggedMemberKey: null,
    draggedHeaderGroupId: null,
  });
  return { listContainer, sidebar };
}

function makeWheelEvent(defaultPrevented: boolean) {
  let stopCount = 0;
  let immediateStopCount = 0;
  let preventCount = 0;
  const event = {
    defaultPrevented,
    deltaMode: 1,
    deltaY: 2,
    preventDefault: () => {
      preventCount += 1;
    },
    stopImmediatePropagation: () => {
      immediateStopCount += 1;
    },
    stopPropagation: () => {
      stopCount += 1;
    },
  } as unknown as WheelEvent;
  return {
    event,
    getImmediateStopCount: () => immediateStopCount,
    getPreventCount: () => preventCount,
    getStopCount: () => stopCount,
  };
}

describe("VerticalTabSidebar wheel scrolling", function () {
  it("uses cancelled wheel input as a scrolling fallback", function () {
    const { listContainer, sidebar } = makeSidebar();
    const { event, getStopCount } = makeWheelEvent(true);

    sidebar.handleListWheel(event);

    assert(
      listContainer.scrollTop === 42,
      "expected the cancelled line delta to scroll the list",
    );
    assert(getStopCount() === 1, "expected the event to remain in the list");
  });

  it("preserves native scrolling for uncancelled wheel input", function () {
    const { listContainer, sidebar } = makeSidebar();
    const { event, getStopCount } = makeWheelEvent(false);

    sidebar.handleListWheel(event);

    assert(
      listContainer.scrollTop === 10,
      "expected native scrolling to remain untouched",
    );
    assert(getStopCount() === 1, "expected the event to remain in the list");
  });

  it("routes window wheel input into the list during a drag", function () {
    const { listContainer, sidebar } = makeSidebar();
    const { event, getImmediateStopCount, getPreventCount } =
      makeWheelEvent(false);
    sidebar.draggedTabKey = "tab:1";

    sidebar.handleDragWheel(event);

    assert(
      listContainer.scrollTop === 42,
      "expected drag-time wheel input to scroll the list",
    );
    assert(getPreventCount() === 1, "expected native drag scrolling to cancel");
    assert(
      getImmediateStopCount() === 1,
      "expected Zotero to stop receiving drag-time wheel input",
    );
  });
});
