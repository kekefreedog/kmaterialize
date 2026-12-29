/**
 * Shared clipboard support for Kmaterialize fields, rendered content and previews.
 * @package kmaterialize
 */

/** HTML includes a plain-text alternative in the same clipboard item. */
export type CopyFormat = 'text' | 'html';

/** Copy the current value or readable document during a user gesture. */
export async function copyContent(target: HTMLElement, format: CopyFormat = 'html'): Promise<void> {
  // Reject disabled controls even when called outside the button handler
  if (target.matches(':disabled')) {
    // Leave the clipboard unchanged
    throw new Error('Disabled copy target');
  }

  // Keep literal form values intact, including addresses with angle brackets
  if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) {
    // Never interpret user-entered values as markup
    await navigator.clipboard.writeText(target.value);
  } else {
    // Resolve a preview host to its document without copying the toolbar
    const source = target.matches('.iframe-preview')
      ? target.querySelector<HTMLIFrameElement>(':scope > iframe')
      : target;

    // Read only documents accessible to this page
    const content = source instanceof HTMLIFrameElement ? source.contentDocument?.body : source;

    // A missing frame or an empty preview must not clear the clipboard
    if (!content?.innerHTML.trim()) {
      // Let the caller report the failed action
      throw new Error('Copy target is empty or unavailable');
    }

    // Preserve rendered line breaks and table separators for plain-text clients
    const text = content.innerText;

    // Respect explicit text-only requests and browsers without rich clipboard support
    const rich = format === 'html' && typeof ClipboardItem !== 'undefined'
      && navigator.clipboard?.write && ClipboardItem.supports?.('text/html') !== false;

    // Supply both representations in one write so the receiving app chooses the format
    if (rich) {
      // Preserve the outer tags of selected tables and styled elements, excluding document wrappers
      const html = content === content.ownerDocument.body ? content.innerHTML : content.outerHTML;

      // Preserve inline formatting and highlights when pasting into email
      await navigator.clipboard.write([new ClipboardItem({
        'text/html': new Blob([html], { type: 'text/html' }),
        'text/plain': new Blob([text], { type: 'text/plain' })
      })]);
    } else {
      // Use the basic clipboard API on text-only clients
      await navigator.clipboard.writeText(text);
    }
  }
}

/** Install only one listener for dynamically inserted buttons. */
let initialized = false;

/** Ignore double clicks until the browser has settled the previous write. */
const pending = new WeakSet<HTMLButtonElement>();

/** Restore any previous feedback before copying a second time. */
const feedback = new WeakMap<HTMLButtonElement, () => void>();

/** Resolve the selector at click time so replacement fields work too. */
function resolveTarget(button: HTMLButtonElement): HTMLElement | null {
  // Prepare an empty target for malformed or missing selectors
  let result: HTMLElement | null = null;

  // Keep invalid selectors local to their buttons
  try {
    // Read the current element from the button's own document
    const target = button.ownerDocument.querySelector(button.dataset.copyTarget);

    // Skip disabled controls and non-HTML targets
    if (target instanceof HTMLElement && !target.matches(':disabled')) {
      // Keep the active target
      result = target;
    }
  } catch {
    // Ignore a malformed selector without changing the clipboard
  }

  // Return result
  return result;
}

/** Give the same accessible feedback for fields and formatted documents. */
function showFeedback(button: HTMLButtonElement, success: boolean): void {
  // Save the original icon
  const icon = button.querySelector('i');

  // Retain the authored icon text
  const originalIcon = icon?.textContent;

  // Keep the button's original accessible name
  const originalLabel = button.getAttribute('aria-label');

  // Report the outcome without revealing copied content
  const message = success ? 'Copied' : 'Unable to copy';

  // Describe the action outcome
  button.setAttribute('aria-label', message);

  // Update icon buttons
  if (icon) {
    // Display success only after the clipboard accepts the write
    icon.textContent = success ? 'check' : 'error_outline';
  }

  // Provide a short screen-reader announcement
  const status = document.createElement('span');

  // Keep the announcement out of the visual layout
  status.className = 'input-copy-status';

  // Mark the announcement as a live status
  status.setAttribute('role', 'status');

  // Place feedback beside its trigger
  button.after(status);

  // Announce the result
  status.textContent = message;

  // Restore the authored markup before a repeat click or after the delay
  const restore = () => {
    // Stop any pending restoration
    clearTimeout(timer);

    // Restore the original icon
    if (icon) {
      // Replace the temporary feedback
      icon.textContent = originalIcon;
    }

    // Preserve the absence of an explicit label
    if (originalLabel === null) {
      // Remove the temporary label
      button.removeAttribute('aria-label');
    } else {
      // Restore the original label
      button.setAttribute('aria-label', originalLabel);
    }

    // Remove the live region
    status.remove();

    // Release the callback
    feedback.delete(button);
  };

  // Limit feedback to two seconds
  const timer = setTimeout(restore, 2000);

  // Allow repeated actions to restore the previous state immediately
  feedback.set(button, restore);

  // Keep the existing event contract for applications
  button.dispatchEvent(new CustomEvent('inputcopy', { bubbles: true, detail: { success } }));
}

/** Enable existing and dynamically inserted buttons with data-copy-target. */
export function initInputCopyButtons(): void {
  // Register once in a browser environment
  if (typeof document !== 'undefined' && !initialized) {
    // Retain the shared listener
    initialized = true;

    // Delegate clicks from the button or its icon
    document.addEventListener('click', async (event) => {
      // Find the authored copy action
      const button = event.target instanceof Element
        ? event.target.closest<HTMLButtonElement>('button[data-copy-target]')
        : null;

      // Ignore unrelated clicks
      if (button && !button.disabled) {
        // Avoid submitting a surrounding form
        event.preventDefault();

        // Resolve the current field, HTML element or iframe
        const target = resolveTarget(button);

        // Start one write per enabled target
        if (target && !pending.has(button)) {
          // Protect against double clicks
          pending.add(button);

          // Clear previous feedback
          feedback.get(button)?.();

          // Default to failure until the write resolves
          let success = false;

          // Keep denied writes visible to the user
          try {
            // Let plain fields retain their existing literal copy behavior
            await copyContent(target, button.dataset.copyFormat === 'text' ? 'text' : 'html');

            // Confirm the completed clipboard write
            success = true;
          } catch {
            // Keep the copied data out of errors and status messages
          } finally {
            // Allow subsequent attempts
            pending.delete(button);
          }

          // Avoid updating a removed button
          if (button.isConnected) {
            // Announce the result to the user and host
            showFeedback(button, success);
          }
        }
      }
    });
  }
}
