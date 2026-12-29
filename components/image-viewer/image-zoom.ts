/**
 * Image zoom
 *
 * Keep the focal point under the pointer while using native scroll bounds.
 * @package kmaterialize
 */

/** Bind controls for a decoded image until it is replaced or closed. */
export function bindImageZoom(popup: HTMLElement, signal: AbortSignal): void {
  // Resolve the visible frame and the current image
  const frame = popup.querySelector<HTMLElement>('.image-viewer-frame')!;

  // Use the original dimensions for all zoom operations
  const image = frame.querySelector('img')!;

  // Keep the fit toggle between the two zoom steps
  const toggle = popup.querySelector<HTMLButtonElement>('[data-frame-zoom]')!;

  // Resolve both zoom directions
  const steps = popup.querySelectorAll<HTMLButtonElement>('[data-frame-scale]');

  // Express zoom relative to the whole-image view
  let scale = 1;

  // Keep Fill responsive to orientation changes
  let filling = false;

  // Measure the frame independently of the current scrollbars
  const resize = (mode: 'fit' | 'fill' | 'resize' | 'in' | 'out', point?: MouseEvent): void => {
    // Read the available dimensions before resizing
    const { offsetWidth: width, offsetHeight: height } = frame;

    // Wait until the popup has layout
    if (width && height && !signal.aborted) {
      // Preserve the intrinsic aspect ratio
      const horizontal = width / image.naturalWidth;

      // Measure the vertical fit independently
      const vertical = height / image.naturalHeight;

      // Fit the whole image along the limiting dimension
      const fit = Math.min(horizontal, vertical);

      // Cover both dimensions in Fill mode
      const cover = Math.max(horizontal, vertical) / fit;

      // Leave space to inspect details after filling tall or narrow images
      const maximum = Math.max(8, cover * 2);

      // Preserve the focal point for incremental zoom
      const bounds = frame.getBoundingClientRect();

      // Capture the original rendered image including popup animation transforms
      const before = image.getBoundingClientRect();

      // Zoom around the pointer or the viewport center
      const x = point?.clientX ?? bounds.left + bounds.width / 2;

      // Use the same anchor vertically
      const y = point?.clientY ?? bounds.top + bounds.height / 2;

      // Keep manual zoom independent of Fit and Fill
      filling = mode === 'fill' || (mode === 'resize' && filling);

      // Use matching magnification steps for buttons and pointer gestures
      const factor = mode === 'in' ? 1.5 : mode === 'out' ? 1 / 1.5 : 1;

      // Keep the image at least as large as its fitted size
      scale = filling ? cover : mode === 'fit' ? 1 : Math.max(1, Math.min(maximum, scale * factor));

      // Leave height to the intrinsic aspect ratio
      image.style.width = image.naturalWidth * fit * scale + 'px';

      // Indicate when dragging is available
      frame.classList.toggle('is-zoomed', scale > 1);

      // Offer a single click back to full-frame view
      toggle.textContent = scale > 1 ? 'Fit' : 'Fill';

      // Suppress Fill when the image already matches both dimensions
      toggle.disabled = scale === 1 && cover === 1;

      // Reflect zoom limits in the toolbar
      for (const button of steps) {
        // Disable only the direction at its limit
        button.disabled = button.dataset.frameScale === '1' ? scale >= maximum : scale <= 1;
      }

      // Align the same fractional image coordinates under the pointer
      if ((mode === 'in' || mode === 'out') && before.width && before.height) {
        // Measure the new origin after scroll clamping and flex centering
        const after = image.getBoundingClientRect();

        // Compensate for popup transforms during the opening animation
        frame.scrollBy(
          (after.left + (x - before.left) * after.width / before.width - x) * width / bounds.width,
          (after.top + (y - before.top) * after.height / before.height - y) * height / bounds.height
        );
      } else {
        // Center the cropped dimension on a mode or layout change
        frame.scrollTo((frame.scrollWidth - frame.clientWidth) / 2, (frame.scrollHeight - frame.clientHeight) / 2);
      }
    }
  };

  // Switch between Fit and Fill
  toggle.addEventListener('click', () => resize(scale > 1 ? 'fit' : 'fill'), { signal });

  // Enable both incremental buttons
  for (const button of steps) {
    // Zoom around the viewport center
    button.addEventListener('click', () => resize(button.dataset.frameScale === '1' ? 'in' : 'out'), { signal });
  }

  // Reset to Fit regardless of the previous zoom level
  popup.addEventListener('keydown', (event) => {
    // Leave text entry and browser commands untouched
    if (
      event.key.toLowerCase() === 'f' && !event.ctrlKey && !event.metaKey && !event.altKey &&
      !event.defaultPrevented && !event.isComposing && !event.repeat &&
      !(event.target as Element).closest('input, textarea, select, [contenteditable]')
    ) {
      // Keep the shortcut inside the active viewer
      event.preventDefault();

      // Always show the whole image
      resize('fit');
    }
  }, { signal });

  // Zoom toward a detail with Alt or Option and reverse with Shift
  frame.addEventListener('click', (event) => {
    // Leave ordinary clicks available for panning
    if (event.altKey) {
      // Suppress the browser's modified click action
      event.preventDefault();

      // Anchor this zoom at the pointer
      resize(event.shiftKey ? 'out' : 'in', event);
    }
  }, { signal });

  // Track one primary pointer with absolute coordinates
  let drag: { id: number; x: number; y: number } | undefined;

  // Accept a pen, primary mouse button or single finger
  frame.addEventListener('pointerdown', (event) => {
    // Reserve modified clicks for zoom
    if (!drag && event.isPrimary && event.button === 0 && !event.altKey && scale > 1) {
      // Remember the image point under the pointer
      drag = { id: event.pointerId, x: frame.scrollLeft + event.clientX, y: frame.scrollTop + event.clientY };

      // Continue panning when the pointer leaves the viewport
      frame.setPointerCapture(event.pointerId);
    }
  }, { signal });

  // Pan using the original contact
  frame.addEventListener('pointermove', (event) => {
    // Ignore pen hover and other contacts
    if (drag?.id === event.pointerId && (event.buttons & 1)) {
      // Preserve the point under the pointer
      frame.scrollTo(drag.x - event.clientX, drag.y - event.clientY);
    }
  }, { signal });

  // End the gesture on release, cancellation or loss of pointer capture
  frame.addEventListener('lostpointercapture', (event) => {
    // Ignore implicit capture on child elements
    if (event.target === frame && event.pointerId === drag?.id) {
      // Allow another drag
      drag = undefined;
    }
  }, { signal });

  // Fit immediately after decoding
  resize('fit');

  // Remeasure when the toolbar wraps or the viewport changes
  const observer = new ResizeObserver(() => resize('resize'));

  // Avoid feedback from scrollbar changes
  observer.observe(frame, { box: 'border-box' });

  // Disconnect the observer before replacing the image
  signal.addEventListener('abort', () => observer.disconnect(), { once: true });
}
