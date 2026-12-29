/**
 * Image Viewer browser checks
 *
 * Exercise the public browser bundle and its optional Popup peer.
 * @package kmaterialize
 */

// Isolate the popup peer and its stylesheet
describe('ImageViewer', () => {
  // Use one known image without a network dependency
  const src = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="160" height="90"><rect width="160" height="90"/></svg>');

  // Load the same optional peer as a browser script consumer
  const script = document.createElement('script');

  // Include the peer layout rules
  const style = document.createElement('link');

  // Wait for the peer before opening the first viewer
  beforeAll(async () => {
    // Serve both dependencies from the library checkout
    script.src = '/__spec__/node_modules/sweetalert2/dist/sweetalert2.min.js';

    // Use the popup stylesheet
    style.rel = 'stylesheet';

    // Keep the tests offline
    style.href = '/__spec__/node_modules/sweetalert2/dist/sweetalert2.min.css';

    // Resolve only after both resources are ready
    await Promise.all([style, script].map((element) => new Promise((resolve, reject) => {
      // Track successful initialization
      element.onload = resolve;

      // Report missing dependencies
      element.onerror = reject;

      // Start loading the local resource
      document.head.append(element);
    })));
  });

  // Remove the animated viewer before another suite can find its toolbar or select.
  afterEach(closeTestPopup);

  // Remove test-only resources
  afterAll(() => {
    // Remove the script element
    script.remove();

    // Remove the stylesheet
    style.remove();
  });

  // Wait for a specific viewer state without assuming decode timing
  async function waitFor(selector) {
    // Prepare result
    let result;

    // Bound the wait for a usable control
    for (let attempt = 0; attempt < 150 && !result; attempt++) {
      // Let the viewer settle
      await new Promise((resolve) => setTimeout(resolve, 10));

      // Resolve only the mounted viewer
      result = document.querySelector('.image-viewer ' + selector);
    }

    // Report the missing state
    expect(result).withContext(selector).toBeTruthy();

    // Return result
    return result;
  }

  // Share the viewer with existing thumbnail links
  it('opens the selected thumbnail and releases its bindings', async () => {
    // Build an isolated set of ordinary links
    const root = document.createElement('div');

    // Supply two thumbnail positions without network traffic
    root.innerHTML = '<a class="image-viewer-thumbnail" href="#first"></a><a class="image-viewer-thumbnail" href="#second"></a>';

    // Spy only on the handoff to the already tested viewer
    const open = spyOn(M.ImageViewer, 'open').and.resolveTo();

    // Use independent originals in the same link order
    const dispose = M.ImageViewer.gallery(root, { items: [{ src }, { src }] });

    // Select the second preview
    const second = root.lastElementChild;

    // Observe the browser shortcut after the gallery handler without opening the test runner twice
    second.addEventListener('click', (event) => {
      // Leave modified clicks available for the native action
      expect(event.defaultPrevented).toBeFalse();

      // Suppress navigation only inside the test fixture
      event.preventDefault();
    }, { once: true });

    // Preserve modified clicks
    second.dispatchEvent(new MouseEvent('click', { ctrlKey: true, cancelable: true }));

    // Keep browser shortcuts outside the viewer
    expect(open).not.toHaveBeenCalled();

    // Open an ordinary click
    second.click();

    // Pass through the thumbnail order
    expect(open.calls.mostRecent().args[0].index).toBe(1);

    // Unmount the gallery
    dispose();

    // Cancel an active viewer
    expect(open.calls.mostRecent().args[0].signal.aborted).toBeTrue();

    // Leave the original link intact
    expect(second.hasAttribute('aria-haspopup')).toBeFalse();

    // Require one original for each thumbnail
    expect(() => M.ImageViewer.gallery(root, { items: [{ src }] })).toThrowError(RangeError);
  });

  // Reject invalid input before replacing an unrelated popup
  it('rejects an empty gallery or invalid starting index', async () => {
    // Require at least one entry
    await expectAsync(M.ImageViewer.open({ items: [] })).toBeRejectedWithError(RangeError);

    // Check the upper bound
    await expectAsync(M.ImageViewer.open({ items: [{ src }], index: 1 })).toBeRejectedWithError(RangeError);
  });

  // Exercise the toolbar for one image
  it('keeps labels literal and hides navigation and optional downloads', async () => {
    // Open a local image without a download action
    const result = M.ImageViewer.open({ items: [{ src, title: '<em>Proof</em>', download: false }] });

    // Wait for the original to decode
    const frame = await waitFor('.image-viewer-frame[aria-busy="false"] img:not([hidden])');

    // Keep all controls in the toolbar
    const toolbar = frame.closest('.image-viewer').querySelector('.toolbar');

    // Display untrusted labels as plain text
    expect(toolbar.querySelector('.swal2-title').textContent).toBe('<em>Proof</em>');

    // Avoid an empty navigation group
    expect(toolbar.querySelector('[data-image-nav]')).toBeNull();

    // Respect the disabled download
    expect(toolbar.querySelector('[data-image-download]').hasAttribute('href')).toBeFalse();

    // Zoom in from the fitted size
    toolbar.querySelector('[data-frame-scale="1"]').click();

    // Enable panning only after enlargement
    expect(frame.parentElement.classList.contains('is-zoomed')).toBeTrue();

    // Return to Fit with the keyboard
    toolbar.dispatchEvent(new KeyboardEvent('keydown', { key: 'f', bubbles: true }));

    // Restore the full image
    expect(frame.parentElement.classList.contains('is-zoomed')).toBeFalse();

    // Close with the rounded toolbar action
    toolbar.querySelector('.swal2-close.rounded').click();

    // Wait for dismissal
    await result;
  });

  // Exercise a failed source, a deferred loader and dismissal in a single gallery
  it('cancels stale loads, keeps navigation available and releases action state', async () => {
    // Own the gallery from the calling page
    const controller = new AbortController();

    // Inspect the pending selection
    let loading;

    // Track the active extension
    let active;

    // Delay the first read until navigation has completed
    let finish;

    // Start in the middle of the gallery
    const result = M.ImageViewer.open({
      signal: controller.signal,
      index: 1,
      items: [
        { src: 'javascript:invalid' },
        { src: (signal) => new Promise((resolve) => {
          // Expose cancellation of the pending load
          loading = signal;

          // Simulate a provider that cannot cancel
          finish = resolve;
        }) },
        { src, name: 'last.svg' }
      ],
      onReady: (context) => {
        // Remember the decoded selection
        active = context;

        // Add an application action
        context.actions.append(document.createElement('button'));
      }
    });

    // Navigate before the first load resolves
    const next = await waitFor('[data-image-step="1"]');

    // Open the last item
    next.click();

    // Verify cancellation of the old source
    expect(loading.aborted).toBeTrue();

    // Resolve the stale request
    finish(new Blob());

    // Wait for the available image and its extension
    await waitFor('.image-viewer-actions button');

    // Keep the last image active
    expect(active.index).toBe(2);

    // Wrap to the invalid image
    next.click();

    // Wait for the local error
    await waitFor('.image-viewer-frame[aria-busy="false"]');

    // Signal all previous actions to stop
    expect(active.signal.aborted).toBeTrue();

    // Remove the stale download target
    expect(document.querySelector('.image-viewer [data-image-download][href]')).toBeNull();

    // Retain navigation for recovery
    expect(next.isConnected).toBeTrue();

    // Close on page disposal
    controller.abort();

    // Resolve the original opening
    await result;
  });
});
