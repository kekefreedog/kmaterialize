/**
 * Frozen tabs
 *
 * Verify both edges of an overflowing strip against the native indicator.
 * @package kmaterialize
 */
describe('Frozen tabs', () => {
  // Keep the fixture local to each example
  let root;

  // Hold the scrolling strip
  let bar;

  // Keep the component available for teardown
  let tabs;

  // Create a strip with room for one ordinary tab between frozen edges
  beforeEach(() => {
    // Give each link a real panel
    root = document.createElement('div');

    // Keep sizes independent of the test runner's viewport and fonts
    root.innerHTML = `
      <ul class="tabs tabs-fixed-width" style="width: 350px">
        <li class="tab tab-freeze-left"><a href="#frozen-left">Left</a></li>
        <li class="tab"><a href="#frozen-first">First</a></li>
        <li class="tab"><a href="#frozen-middle">Middle</a></li>
        <li class="tab"><a href="#frozen-last">Last</a></li>
        <li class="tab tab-freeze-right"><a class="active" href="#frozen-right">Right</a></li>
      </ul>
      <div id="frozen-left"></div><div id="frozen-first"></div>
      <div id="frozen-middle"></div><div id="frozen-last"></div><div id="frozen-right"></div>
    `;

    // Use explicit item widths to guarantee horizontal overflow
    bar = root.querySelector('.tabs');

    // Prevent the theme from shrinking the test labels
    bar.querySelectorAll('.tab').forEach((tab) => tab.style.flex = '0 0 110px');

    // Mount before measuring
    document.body.appendChild(root);

    // Restore the selected right tab
    tabs = M.Tabs.init(bar, { duration: 0 });
  });

  // Release listeners and observations
  afterEach(() => {
    // Dispose the active instance
    tabs.destroy();

    // Remove the panels
    root.remove();
  });

  // Check real positions after moving the ordinary links
  it('keeps the active edge and its indicator together while scrolling', () => {
    // Restoring an edge must not skip the first ordinary tab
    expect(bar.scrollLeft).toBe(0);

    // Exercise both directions
    for (const [side, offset] of [['right', 120], ['left', 60]]) {
      // Select through the public API
      tabs.select('frozen-' + side);

      // Move only the inner strip
      bar.scrollLeft = offset;

      // Deliver the movement before measuring
      bar.dispatchEvent(new Event('scroll'));

      // Read the selected link
      const active = bar.querySelector('a.active').getBoundingClientRect();

      // Read the single native underline
      const line = bar.querySelector('.indicator').getBoundingClientRect();

      // Check the physical edge
      expect(active[side]).toBeCloseTo(bar.getBoundingClientRect()[side], 0);

      // Verify alignment and width
      expect(line.left).toBeCloseTo(active.left, 0);

      // Verify the trailing edge
      expect(line.right).toBeCloseTo(active.right, 0);
    }
  });

  // Avoid hiding content behind a frozen edge
  it('reveals ordinary tabs on selection and keyboard focus', () => {
    // Select the last ordinary item while it is under the right edge
    tabs.select('frozen-last');

    // Locate the revealed item
    const last = bar.querySelector('a.active');

    // Require the whole item to be visible before the frozen tab
    expect(last.getBoundingClientRect().right).toBeLessThanOrEqual(
      bar.querySelector('.tab-freeze-right').getBoundingClientRect().left
    );

    // Focus an item currently hidden on the opposite side
    const first = bar.querySelector('[href="#frozen-first"]');

    // Rely on the component to reveal the focused link
    first.focus({ preventScroll: true });

    // Keep focus clear of the left edge
    expect(first.getBoundingClientRect().left).toBeGreaterThanOrEqual(
      bar.querySelector('.tab-freeze-left').getBoundingClientRect().right
    );

    // Focus alone must not change the active panel
    expect(tabs.index).toBe(3);
  });

  // Protect horizontal trackpad motion from small vertical deltas
  it('leaves horizontal gestures and zoom to the browser', () => {
    // Start away from either edge to detect movement in both directions
    bar.scrollLeft = 60;

    // Exercise both directions and the control-wheel gesture used for zoom
    for (const input of [{ deltaX: 45, deltaY: -3 }, { deltaX: -45, deltaY: 3 }, { ctrlKey: true, deltaY: 10 }]) {
      // Synthetic events do not apply the browser's native scrolling
      const event = new WheelEvent('wheel', { ...input, cancelable: true });

      // Dispatch the gesture to the live instance
      bar.dispatchEvent(event);

      // Allow the browser to act on the horizontal delta
      expect(event.defaultPrevented).toBeFalse();

      // Avoid applying the smaller delta manually
      expect(bar.scrollLeft).toBe(60);
    }
  });

  // Preserve page scrolling when every tab fits
  it('allows vertical scrolling on a strip without overflow', () => {
    // Fit the five fixed-width tabs
    bar.style.width = '600px';

    // Simulate a downward wheel gesture
    const event = new WheelEvent('wheel', { deltaY: 30, cancelable: true });

    // Let the tab bar decide whether to consume the gesture
    bar.dispatchEvent(event);

    // Keep the surrounding page scrollable
    expect(event.defaultPrevented).toBeFalse();
  });

  // Exercise cleanup when a filtered list is initialized again
  it('uses a single indicator and wheel listener after reinitialization', () => {
    // Reinitialize the same element
    tabs = M.Tabs.init(bar);

    // Simulate one vertical wheel event
    bar.dispatchEvent(new WheelEvent('wheel', { deltaY: 30, cancelable: true }));

    // Count the movement once
    expect(bar.scrollLeft).toBe(30);

    // Avoid duplicate underlines
    expect(bar.querySelectorAll('.indicator').length).toBe(1);
  });
});
