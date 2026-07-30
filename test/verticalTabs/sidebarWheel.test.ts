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
  Object.assign(sidebar, { listContainer });
  return { listContainer, sidebar };
}

function makeWheelEvent(defaultPrevented: boolean) {
  let stopCount = 0;
  const event = {
    defaultPrevented,
    deltaMode: 1,
    deltaY: 2,
    stopPropagation: () => {
      stopCount += 1;
    },
  } as unknown as WheelEvent;
  return { event, getStopCount: () => stopCount };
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
});
