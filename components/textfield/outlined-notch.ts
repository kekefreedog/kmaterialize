/** Decorative native fieldset notches; the original input and label remain accessible. */
export function initOutlinedNotches() {
  if (typeof document === 'undefined') return;
  const start = () => {
    const selector = '.input-field.outlined, .input-field.outlined > .select-wrapper';
    // Delegate label activation so dynamically inserted fields work immediately.
    document.addEventListener('click', event => {
      if (event.defaultPrevented || !(event.target instanceof Element)) return;
      const label = event.target.closest('label');
      if (!label?.parentElement?.matches(selector)) return;
      if (event.target.closest('a, button, input, select, textarea, [contenteditable]')) return;
      const input = label.previousElementSibling;
      if (!(input instanceof HTMLInputElement || input instanceof HTMLTextAreaElement)) return;
      if (input.matches(':disabled, [type=hidden], [type=checkbox], [type=radio]')) return;
      // Respect explicitly associated controls, including enhanced select labels.
      if (label.hasAttribute('for') && label.control !== input) return;
      input.focus();
    });
    const entries = new Map<HTMLElement, { input: HTMLElement; outline: HTMLFieldSetElement }>();
    const position = (field: HTMLElement) => {
      const entry = entries.get(field);
      if (!entry) return;
      const { input, outline } = entry;
      outline.style.left = `${input.offsetLeft}px`;
      outline.style.top = `${input.offsetTop - 8}px`;
      outline.style.width = `${input.offsetWidth}px`;
      outline.style.height = `${input.offsetHeight + 8}px`;
    };
    const resize = new ResizeObserver(records => records.forEach(record => {
      const field = (record.target as HTMLElement).parentElement;
      if (field) position(field);
    }));
    // Synchronize one outline across native inputs and enhanced select lifecycles.
    const sync = (field: HTMLElement): void => {

      // Measure the visible wrapper for Tom Select and the input itself for native fields.
      const input = field.querySelector<HTMLElement>(
        ':scope > input:not([type=checkbox]):not([type=radio]):not([type=hidden]), :scope > textarea, :scope > select.tomselected + .ts-wrapper'
      );

      // Keep the original label accessible to the control.
      const label = input?.nextElementSibling;

      // Restrict outlines to connected controls with an adjacent label.
      const active = field.isConnected && field.matches(selector) && label?.tagName === 'LABEL';

      // Reuse the outline while the same control remains mounted.
      let entry = entries.get(field);

      // Release a removed or replaced control before observing its replacement.
      if (entry && (!active || entry.input !== input)) {

        // Stop measuring the previous control.
        resize.unobserve(entry.input);

        // Remove the previous legend and border.
        entry.outline.remove();

        // Release the cached control.
        entries.delete(field);

        // Restore the default border until the next outline is mounted.
        field.classList.remove('has-outlined-notch');

        // Allow a replacement control to create its own outline.
        entry = undefined;

      }

      // Synchronize the current control only while its label is available.
      if (active) {

        // Create the decorative border once per mounted control.
        if (!entry) {

          // Use the browser's native fieldset cutout.
          const outline = document.createElement('fieldset');

          // Apply the shared outline styles.
          outline.className = 'input-outline';

          // Keep the duplicate text out of the accessibility tree.
          outline.setAttribute('aria-hidden', 'true');

          // Size the cutout from the visible caption.
          const legend = document.createElement('legend');

          // Reserve the padding around the caption.
          legend.appendChild(document.createElement('span'));

          // Attach the legend to its fieldset.
          outline.appendChild(legend);

          // Associate the decorative outline with its visible control.
          entry = { input, outline };

          // Retain the association across label and class changes.
          entries.set(field, entry);

          // Preserve the adjacency of the control and its label.
          field.appendChild(outline);

          // Suppress the control's original border.
          field.classList.add('has-outlined-notch');

          // Follow changes in width and wrapped selection height.
          resize.observe(input);

        }

        // Read the existing legend caption.
        const text = entry.outline.querySelector('span');

        // Ignore unrelated mutations inside the control.
        if (text.textContent !== label.textContent)
          // Mirror only plain text into the hidden legend.
          text.textContent = label.textContent;

        // Position the outline using the current control bounds.
        position(field);

      }

    };

    document.querySelectorAll<HTMLElement>(selector).forEach(sync);
    const observer = new MutationObserver(records => {
      const fields = new Set<HTMLElement>();
      for (const record of records) {
        const target = record.target instanceof Element ? record.target : record.target.parentElement;
        if (target?.closest('.input-outline')) continue;
        const field = target?.closest<HTMLElement>('.input-field');
        if (field) fields.add(field);
        for (const node of record.addedNodes) {
          if (!(node instanceof HTMLElement) || node.matches('.input-outline')) continue;
          if (node.matches(selector)) fields.add(node);
          node.querySelectorAll<HTMLElement>(selector).forEach(el => fields.add(el));
        }
      }
      // Release observers for detached partials; reinsertion creates a fresh outline.
      for (const field of entries.keys()) if (!field.isConnected) fields.add(field);
      for (const field of [...fields]) {
        field.querySelectorAll<HTMLElement>(selector).forEach(el => fields.add(el));
      }
      fields.forEach(sync);
    });
    observer.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['class', 'placeholder', 'type'] });
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
}
