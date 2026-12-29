/**
 * Native Toolbar browser checks.
 * @package kmaterialize
 */

// Exercise the public toolbar API through the browser distribution
describe('Toolbar controls', () => {
  // Check compact tracks next to a taller zoom group
  it('keeps the top and bottom insets equal to the left inset', () => {
    // Render the compact toolbar with the two groups used in the example
    const toolbar = document.createElement('div');

    // Apply the compact layout
    toolbar.className = 'toolbar toolbar-compact toolbar-wrap';

    // Include a selectable track and the taller zoom controls
    toolbar.innerHTML = `
      <div class="toolbar-track">
        <button class="toolbar-track-item">Lake</button>
      </div>
      <div class="toolbar toolbar-zoom"></div>`;

    // Measure both groups in the browser
    document.body.append(toolbar);

    // Locate the toolbar edges
    const bounds = toolbar.getBoundingClientRect();

    // Measure the first control
    const track = toolbar.querySelector('.toolbar-track').getBoundingClientRect();

    // Read the intended inset from the left edge
    const inset = track.left - bounds.left;

    // Match the top spacing
    expect(track.top - bounds.top).toBeCloseTo(inset);

    // Match the bottom spacing
    expect(bounds.bottom - track.bottom).toBeCloseTo(inset);

    // Release the fixture
    toolbar.remove();
  });

  // Keep the native actions round regardless of glyph width
  it('gives both native zoom buttons square hit areas', () => {
    // Render the same native group used by the compact demo
    const group = document.createElement('div');

    // Apply the zoom layout
    group.className = 'toolbar toolbar-zoom';

    // Include both directions
    group.innerHTML = '<button class="btn text toolbar-zoom-out">−</button><button class="btn text toolbar-zoom-in">+</button>';

    // Measure the controls in the document
    document.body.append(group);

    // Check both actions
    for (const button of group.children) {
      // Keep the target wide enough for a compact icon
      expect(button.offsetWidth).toBe(32);

      // Match the height to the width
      expect(button.offsetHeight).toBe(button.offsetWidth);
    }

    // Release the fixture
    group.remove();
  });

  // Verify bounded zoom and listener disposal
  it('limits zoom and resets to the authored percentage', () => {
    // Keep the fixture independent of other toolbars
    const root = document.createElement('div');

    // Enable native controls
    root.className = 'toolbar toolbar-zoom';

    // Supply a non-default starting percentage
    root.dataset.zoom = '110';

    // Exercise clamping when the final step is smaller than the increment
    root.dataset.zoomMax = '115';

    // Use ordinary buttons and a reset label
    root.innerHTML = '<button class="toolbar-zoom-in">+</button><button class="toolbar-zoom-reset"></button>';

    // Observe the public event
    const changed = jasmine.createSpy('zoomchange');

    // Subscribe before initialization
    root.addEventListener('zoomchange', changed);

    // Use the ordinary component lifecycle
    const instance = M.Toolbar.init(root);

    // Trigger one user action
    root.firstElementChild.click();

    // Emit only the applied percentage
    expect(changed.calls.mostRecent().args[0].detail.value).toBe(115);

    // Stop at the upper limit
    expect(root.firstElementChild.disabled).toBeTrue();

    // Reset the percentage
    root.lastElementChild.click();

    // Return to the authored value
    expect(root.lastElementChild.textContent).toBe('110%');

    // Release the control after use
    instance.destroy();

    // Ignore further clicks
    root.firstElementChild.click();

    // Publish only the two user changes
    expect(changed.calls.count()).toBe(2);
  });
});
