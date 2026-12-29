describe('Explicit input copy buttons', () => {
  let field;
  beforeEach(() => {
    field = document.createElement('div');
    field.className = 'input-field';
    field.innerHTML = '<input id="copy-regression" value="Initial"><button type="button" data-copy-target="#copy-regression" aria-label="Copy value"><i>content_copy</i></button>';
    document.body.append(field);
  });
  afterEach(() => field.remove());
  it('copies the current readonly value from a dynamically inserted field', async () => {
    const write = spyOn(navigator.clipboard, 'writeText').and.returnValue(Promise.resolve());
    const input = field.querySelector('input');
    input.value = 'Updated value';
    input.readOnly = true;
    const button = field.querySelector('button');
    button.click();
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(write).toHaveBeenCalledOnceWith('Updated value');
    expect(button.querySelector('i').textContent).toBe('check');
    expect(field.querySelector('[role=status]').textContent).toBe('Copied');
  });
  it('reports a clipboard rejection without claiming success', async () => {
    spyOn(navigator.clipboard, 'writeText').and.returnValue(Promise.reject(new Error('Denied')));
    const button = field.querySelector('button');
    button.click();
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(button.getAttribute('aria-label')).toBe('Unable to copy');
  });
  // Exercise the same delegated button on a live formatted target
  it('offers HTML and plain text together for a highlighted table', async () => {
    // Capture one write without touching the workstation clipboard
    const write = spyOn(navigator.clipboard, 'write').and.resolveTo();

    // Replace the field with a rendered document after initialization
    field.querySelector('input').outerHTML =
      '<table id="copy-regression"><tbody><tr><td><mark>Ready</mark></td><td>12 May</td></tr></tbody></table>';

    // Opt into formatted content
    const button = field.querySelector('button');

    // Keep both formats available
    button.dataset.copyFormat = 'html';

    // Listen before dispatching the user action
    const finished = new Promise((resolve) => field.addEventListener('inputcopy', resolve, { once: true }));

    // Exercise delegated clicks on the nested icon
    button.querySelector('i').click();

    // Wait for the existing result event
    expect((await finished).detail.success).toBeTrue();

    // Keep the clipboard write atomic
    expect(write).toHaveBeenCalledTimes(1);

    // Check the two representations on the same item
    const items = write.calls.first().args[0];

    // Confirm one paste operation
    expect(items.length).toBe(1);

    // Preserve the outer table as well as the cell markup
    expect(await (await items[0].getType('text/html')).text()).toContain(field.querySelector('table').outerHTML);

    // Provide readable cell values without markup
    expect(await (await items[0].getType('text/plain')).text()).toBe('Ready\t12 May');
  });

  // Preserve the field contract even for values resembling HTML
  it('keeps form values literal and honors text-only formatted targets', async () => {
    // Record plain-text writes
    const write = spyOn(navigator.clipboard, 'writeText').and.resolveTo();

    // Observe any incorrect rich writes
    const rich = spyOn(navigator.clipboard, 'write').and.resolveTo();

    // Copy an address exactly as entered
    const area = document.createElement('textarea');

    // Include angle brackets and a line break
    area.value = 'Studio <studio@example.test>\n<b>literal</b>';

    // Use the public API with its default format
    await M.copyContent(area);

    // Preserve the literal textarea content
    expect(write).toHaveBeenCalledWith(area.value);

    // Supply a rendered source
    field.querySelector('input').outerHTML = '<div id="copy-regression"><b>Plain</b> text</div>';

    // Request just the rendered value
    const button = field.querySelector('button');

    // Opt out of HTML explicitly
    button.dataset.copyFormat = 'text';

    // Exercise the delegated control
    button.click();

    // Keep only the readable text
    expect(write).toHaveBeenCalledWith('Plain text');

    // Neither target should produce an HTML entry
    expect(rich).not.toHaveBeenCalled();
  });

  // Never claim rich copy success after the browser denied it
  it('propagates rich clipboard permission failures without retrying as text', async () => {
    // Reject the rich write
    spyOn(navigator.clipboard, 'write').and.rejectWith(new DOMException('Denied', 'NotAllowedError'));

    // Guard against accidental fallback after denial
    const fallback = spyOn(navigator.clipboard, 'writeText').and.resolveTo();

    // Exercise the exported helper on rendered content
    await expectAsync(M.copyContent(field.querySelector('i'), 'html')).toBeRejected();

    // A denied write is a failed action
    expect(fallback).not.toHaveBeenCalled();
  });

  it('does not copy disabled controls or generate buttons for plain inputs', async () => {
    const write = spyOn(navigator.clipboard, 'writeText').and.returnValue(Promise.resolve());
    field.querySelector('input').disabled = true;
    field.querySelector('button').click();
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(write).not.toHaveBeenCalled();
    field.querySelector('button').remove();
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(field.querySelector('button')).toBeNull();
  });
});
