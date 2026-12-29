/**
 * Iframe Preview
 *
 * Exercise local documents, toolbar controls and the preview's lifetime.
 * @package kmaterialize
 */
describe('IframePreview', () => {
  // Retain an isolated host for every example
  let host;

  // Scope automatic initialization to this suite
  let root;

  // Restore clipboard access after testing
  let clipboard;

  // Collect a single action without relying on fixed delays
  const activate = (id) => new Promise((resolve) => {
    // Listen before activating synchronous controls
    host.addEventListener('iframeaction', (event) => resolve(event.detail), { once: true });

    // Activate the named control through the rendered toolbar
    host.querySelector('[data-iframe-action="' + id + '"]').click();
  });

  // Wait for the real iframe document
  const loaded = (instance) => new Promise((resolve) => {
    // Load events arrive after the host has connected the frame
    instance.frame.addEventListener('load', resolve, { once: true });
  });

  // Start with a declarative preview containing a local document
  beforeEach(() => {
    // Keep clipboard mocks local to this suite
    clipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard');

    // Create a connected preview
    host = document.createElement('div');

    // Opt into normal AutoInit
    host.className = 'iframe-preview';

    // Provide the fallback document
    host.innerHTML = '<template><p>Hello <b>team</b></p></template>';

    // Isolate AutoInit from the test runner
    root = document.createElement('section');

    // Mount the host
    root.appendChild(host);

    // Connect the document
    document.body.appendChild(root);
  });

  // Restore the original environment
  afterEach(() => {
    // Release the active preview
    M.IframePreview.getInstance(host)?.destroy();

    // Remove the authored nodes
    root.remove();

    // Restore the original clipboard descriptor
    if (clipboard) {
      // Preserve any existing test service
      Object.defineProperty(navigator, 'clipboard', clipboard);
    } else {
      // Reveal the browser's original implementation
      delete navigator.clipboard;
    }
  });

  // Verify content, sandbox and teardown through the public entry point
  it('enhances template markup once and restores it on destroy', async () => {
    // Retain the original element
    const template = host.firstChild;

    // Initialize declaratively
    M.AutoInit(root);

    // Locate the preview
    const preview = M.IframePreview.getInstance(host);

    // Wait for the content
    await loaded(preview);

    // Run a second application scan
    M.AutoInit(root);

    // Preserve the active instance
    expect(M.IframePreview.getInstance(host)).toBe(preview);

    // Use a single set of built-in controls
    expect(Array.from(host.querySelectorAll('button'), (button) => button.dataset.iframeAction))
      .toEqual(['copy', 'open', 'download']);

    // Exclude the toolbar from the document
    expect(preview.frame.contentDocument.body.innerHTML).toBe('<p>Hello <b>team</b></p>');

    // Keep document scripts disabled
    expect(preview.frame.sandbox.contains('allow-scripts')).toBeFalse();

    // Keep images disabled for existing consumers
    expect(preview.frame.srcdoc).not.toContain('img-src');

    // Restore authored markup
    preview.destroy();

    // Reuse the original node
    expect(host.firstChild).toBe(template);

    // Release the instance
    expect(M.IframePreview.getInstance(host)).toBeUndefined();
  });

  // Verify a generated chart without enabling any network sources
  it('displays embedded images when requested and keeps the exported document offline', async () => {
    // Generate a local PNG without reading external resources
    const png = document.createElement('canvas').toDataURL();

    // Supply a local image only for this instance
    const preview = M.IframePreview.init(host, {
      html: '<img alt="Schedule" src="' + png + '">',
      allowDataImages: true
    });

    // Wait for the browser to load the image
    await loaded(preview);

    // Verify that the PNG decoded
    expect(preview.frame.contentDocument.images[0].naturalWidth).toBe(300);

    // Retain the same limited policy for opening and downloading
    expect(preview.frame.srcdoc).toContain("default-src 'none'; img-src data:;");

    // Keep the entire document self-contained
    expect(preview.frame.srcdoc).toContain(png);
  });

  // Check custom callbacks mixed with built-in actions
  it('supports ordered custom buttons with a per-preview signal', async () => {
    // Capture the callback context
    const action = jasmine.createSpy('inspect');

    // Supply a custom action and a single built-in
    const preview = M.IframePreview.init(host, {
      html: '<strong>Ready</strong>',
      buttons: [{ id: 'inspect', label: 'Inspect', icon: 'info', onClick: action }, 'copy']
    });

    // Wait for an interactive preview
    await loaded(preview);

    // Keep just the configured buttons
    expect(host.querySelectorAll('button').length).toBe(2);

    // Check the application event
    expect(await activate('inspect')).toEqual({ action: 'inspect', success: true });

    // Resolve the original callback context
    const context = action.calls.mostRecent().args[0];

    // Bind to the correct document
    expect(context.frame).toBe(preview.frame);

    // Preserve the caller's ordering
    expect(context.button).toBe(host.querySelector('button'));

    // Replace the preview through the public API
    M.IframePreview.init(host, { buttons: [] });

    // Retire the previous callback lifetime
    expect(context.signal.aborted).toBeTrue();

    // Remove stale custom controls
    expect(host.querySelector('button')).toBeNull();
  });

  // Use the public writer for a preview host as well as the built-in button
  it('copies just the document from a preview and allows a plain-text toolbar', async () => {
    // Capture rich writes locally
    const write = jasmine.createSpy('write').and.resolveTo();

    // Observe the text-only action
    const writeText = jasmine.createSpy('writeText').and.resolveTo();

    // Keep this test independent of clipboard permissions
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { write, writeText } });

    // Override the toolbar format through markup
    host.dataset.copyFormat = 'text';

    // Render the configured preview
    await loaded(M.IframePreview.init(host));

    // An external copy control can still request the rich document
    await M.copyContent(host, 'html');

    // Inspect the single clipboard entry
    const item = write.calls.first().args[0][0];

    // Exclude the preview title and toolbar
    expect(await (await item.getType('text/html')).text()).toBe('<p>Hello <b>team</b></p>');

    // Respect the local toolbar selection
    expect(await activate('copy')).toEqual({ action: 'copy', success: true });

    // Copy the same document without formatting
    expect(writeText).toHaveBeenCalledOnceWith('Hello team');

    // Only the external request should include HTML
    expect(write).toHaveBeenCalledTimes(1);
  });

  // Exercise the fallback without using the workstation clipboard
  it('copies just the document text when rich clipboard writes are unavailable', async () => {
    // Capture the plain text
    const writeText = jasmine.createSpy('writeText').and.resolveTo();

    // Disable the rich clipboard API
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });

    // Prepare the local document
    await loaded(M.IframePreview.init(host));

    // Confirm the reported action
    expect(await activate('copy')).toEqual({ action: 'copy', success: true });

    // Preserve the text without the markup
    expect(writeText).toHaveBeenCalledOnceWith('Hello team');
  });

  // Make permission failures recoverable
  it('reports blocked clipboard writes and re-enables copy', async () => {
    // Simulate denied clipboard permissions
    const writeText = jasmine.createSpy('writeText').and.rejectWith(new Error('Denied'));

    // Keep the rejection local to this example
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });

    // Render a document
    await loaded(M.IframePreview.init(host));

    // Surface the failure to the application
    expect(await activate('copy')).toEqual({ action: 'copy', success: false });

    // Allow a subsequent click
    expect(host.querySelector('[data-iframe-action="copy"]').disabled).toBeFalse();
  });
});
