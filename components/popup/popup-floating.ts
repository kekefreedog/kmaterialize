/**
 * Pointer and keyboard controls for the non-modal Popup variant.
 * @package kmaterialize
 */

/** CSS pixel coordinates relative to the viewport. */
export interface PopupBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** One SweetAlert2 popup can be active at a time. */
export interface FloatingPopupOptions {
  title: string;
  /** Plain text or a live element restored to its parent on dismissal. */
  content: string | HTMLElement;
  /** Keep a live element inside the scope of its styles and delegated events. */
  target?: HTMLElement;
  /** Called after mounting, including when a background editor retains focus. */
  onOpen?: (popup: HTMLElement) => void;
  /** Called before dismissal, but not when another dialog replaces the card. */
  onDismiss?: () => void;
  bounds?: Partial<PopupBounds>;
  draggable?: boolean;
  resizable?: boolean;
  signal?: AbortSignal;
  onBoundsChange?: (bounds: PopupBounds) => void;
}

/** Apply pointer deltas and arrow keys to the same pair of dimensions. */
function bindHandle(
  handle: HTMLElement,
  signal: AbortSignal,
  origin: () => [number, number],
  apply: (x: number, y: number) => void
): void {
  // Keep the pointer offset relative to the original position or size
  let offset: [number, number] | undefined;

  // Capture a drag without interrupting an editor selection
  handle.addEventListener('pointerdown', (event) => {
    // Leave secondary touches and context menus alone
    if (event.isPrimary && event.button === 0) {
      // Preserve focus in the document under the popup
      event.preventDefault();

      // Follow the pointer outside the original target
      handle.setPointerCapture(event.pointerId);

      // Measure once at the beginning of the drag
      const [x, y] = origin();

      // Preserve the grab point
      offset = [event.clientX - x, event.clientY - y];
    }
  }, { signal });

  // Ignore unrelated pointers and hover
  handle.addEventListener('pointermove', (event) => {
    // Require ownership of this pointer
    if (offset && handle.hasPointerCapture(event.pointerId)) {
      // Move or resize by the captured distance
      apply(event.clientX - offset[0], event.clientY - offset[1]);
    }
  }, { signal });

  // End the gesture on release or cancellation
  handle.addEventListener('lostpointercapture', () => { offset = undefined; }, { signal });

  // Keep the controls usable without a pointer
  handle.addEventListener('keydown', (event) => {
    // Use smaller steps with Shift for precise placement
    const step = event.shiftKey ? 1 : 16;

    // Share the same axis conventions for both handles
    const delta = new Map([
      ['ArrowUp', [0, -step]], ['ArrowDown', [0, step]],
      ['ArrowLeft', [-step, 0]], ['ArrowRight', [step, 0]]
    ]).get(event.key);

    // Keep unrelated shortcuts available
    if (delta && !event.altKey && !event.ctrlKey && !event.metaKey) {
      // Avoid scrolling the document
      event.preventDefault();

      // Read the latest applied position
      const [x, y] = origin();

      // Apply one directional step
      apply(x + delta[0], y + delta[1]);
    }
  }, { signal });
}

/** Mount SweetAlert's toast as a non-modal, viewport-bounded dialog. */
export function bindFloatingPopup(
  popup: HTMLElement,
  options: FloatingPopupOptions,
  signal: AbortSignal
): void {
  // The host controls the toast width and viewport position
  const host = popup.parentElement!;

  // Resolve the native SweetAlert controls
  const title = popup.querySelector<HTMLElement>('.swal2-title')!;

  // Capture just this dialog's close button
  const close = popup.querySelector<HTMLButtonElement>('.swal2-close')!;

  // Use an accessible non-modal dialog in place of the passive toast role
  popup.setAttribute('role', 'dialog');

  // Name the dialog independently of SweetAlert's toast configuration
  popup.setAttribute('aria-labelledby', title.id);

  // Release the toast's automatic live announcements
  popup.removeAttribute('aria-live');

  // Keep the working area interactive
  popup.setAttribute('aria-modal', 'false');

  // Use the top layer where available without automatic light dismissal
  host.popover = 'manual';

  // Fall back to the fixed container on older browsers
  host.showPopover?.();

  // Keep a copy independent of the caller's saved preferences
  const box: PopupBounds = {
    x: options.bounds?.x ?? 16,
    y: options.bounds?.y ?? 80,
    width: options.bounds?.width ?? 360,
    height: options.bounds?.height ?? Math.min(440, window.innerHeight * 0.55)
  };

  // Keep the complete card reachable, including on narrow viewports
  const render = () => {
    // Reserve room on every edge
    const width = Math.max(1, window.innerWidth - 16);

    // Account for a short landscape viewport
    const height = Math.max(1, window.innerHeight - 16);

    // Keep the title and resize button usable at small sizes
    box.width = Math.min(width, Math.max(240, box.width));

    // Reserve space below the header for content
    box.height = Math.min(height, Math.max(140, box.height));

    // Bound the left edge after a resize
    box.x = Math.max(8, Math.min(box.x, width + 8 - box.width));

    // Bound the top edge after a resize
    box.y = Math.max(8, Math.min(box.y, height + 8 - box.height));

    // Position the host without changing the scrollable body
    Object.assign(host.style, {
      left: box.x + 'px',
      top: box.y + 'px',
      width: box.width + 'px',
      height: box.height + 'px'
    });

    // Let the caller remember dimensions without persistent library storage
    options.onBoundsChange?.({ ...box });
  };

  // Enable independent position and size controls
  if (options.draggable !== false) {
    // Expose the move control to keyboard users
    title.tabIndex = 0;

    // Explain the available gestures
    title.title = 'Drag or use arrow keys to move';

    // Reposition from the heading
    bindHandle(title, signal, () => [box.x, box.y], (x, y) => {
      // Update both axes
      Object.assign(box, { x, y });

      // Clamp and publish the position
      render();
    });
  }

  // Resolve the optional resize grip
  const corner = popup.querySelector<HTMLElement>('.popup-resize');

  // Preserve the top left corner when enlarging the dialog
  if (corner) {
    // Resize the body independently of the underlying document
    bindHandle(corner, signal, () => [box.width, box.height], (width, height) => {
      // Stop at the right and bottom edges
      box.width = Math.min(width, window.innerWidth - box.x - 8);

      // Keep the grip in view
      box.height = Math.min(height, window.innerHeight - box.y - 8);

      // Refresh the visible dimensions
      render();
    });
  }

  // Support Escape without taking over other keyboard interaction
  document.addEventListener('keydown', (event) => {
    // Respect editors and other controls that consume Escape
    if (event.key === 'Escape' && !event.isComposing && !event.defaultPrevented && popup.isConnected) {
      // Dismiss only the current floating window
      close.click();
    }
  }, { signal });

  // Adapt to orientation and browser size changes
  window.addEventListener('resize', render, { signal });

  // Bind cancellation to this popup alone
  options.signal?.addEventListener('abort', () => {
    // SweetAlert locates its active host in the document even during page disposal
    if (!host.isConnected && !document.querySelector('.swal2-container')) {
      // Restore only the retired container for the synchronous close
      document.body.append(host);
    }

    // Leave any replacement dialog alone
    if (host.isConnected) {
      // Let the peer remove its body classes and resolve the popup promise
      close.click();
    }
  }, { once: true, signal });

  // Position the card before its first paint
  render();
}
