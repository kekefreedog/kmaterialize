/**
 * Image Viewer
 *
 * Inspect a single image or browse an ordered gallery in a themed popup.
 * @package kmaterialize
 */

/**
 * Dependances
 */
import { bindImageZoom } from './image-zoom';
import { Popup } from '../popup/popup';

/** A gallery entry. The loader is called only when this image becomes active. */
export interface ImageViewerItem {
  src: string | Blob | ((signal: AbortSignal) => Promise<Blob>);
  name?: string;
  alt?: string;
  title?: string;
  download?: boolean;
}

/** Extensions can add controls for the active image without owning the dialog. */
export interface ImageViewerContext {
  index: number;
  source: string | Blob;
  actions: HTMLElement;
  status: HTMLElement;
  signal: AbortSignal;
  close: () => void;
}

/** Open at a zero-based index and optionally bind the gallery to its caller's lifetime. */
export interface ImageViewerOptions {
  items: readonly ImageViewerItem[];
  index?: number;
  signal?: AbortSignal;
  errorMessage?: string;
  onReady?: (context: ImageViewerContext) => void | Promise<void>;
}

/** A popup with one active image, an accessible toolbar and a scrollable zoom surface. */
export class ImageViewer {
  /** Stop the previous image's requests, listeners and extensions together. */
  private _current?: AbortController;

  /** Lifetime of controls shared across the gallery. */
  private readonly _lifetime = new AbortController();

  /** Index into the gallery supplied by the caller. */
  private _index: number;

  /** Build one independent viewer for each opening. */
  private constructor(private readonly _options: ImageViewerOptions) {
    // Default to the first image
    this._index = _options.index ?? 0;
  }

  /**
   * Enhance a strip of thumbnail links, keeping native link behavior for modified clicks.
   * @param root Element containing the thumbnail anchors in browsing order.
   * @param options Optional viewer settings and separately authorized originals.
   * @returns A disposer for the listeners, loading states and any active preview.
   */
  static gallery(
    root: HTMLElement,
    options: Omit<ImageViewerOptions, 'index' | 'items'> & { items?: readonly ImageViewerItem[] } = {}
  ): () => void {
    // Prepare the disposer before binding any view
    const lifetime = new AbortController();

    // Dispose all listeners together
    const result = () => lifetime.abort();

    // Keep unrelated links and secondary actions out of the viewer
    const links = Array.from(root.querySelectorAll<HTMLAnchorElement>('a.image-viewer-thumbnail[href]'));

    // Read full-size URLs separately from the displayed thumbnails
    const items = options.items ?? links.map((link) => ({
      src: link.href,
      name: link.download || link.pathname.split('/').pop(),
      title: link.dataset.title || link.querySelector('img')?.alt,
      alt: link.querySelector('img')?.alt
    }));

    // Keep thumbnail positions aligned with authorized originals
    if (items.length !== links.length) {
      // Reject mismatched sources before binding any interaction
      throw new RangeError('ImageViewer.gallery needs one item per thumbnail.');
    }

    // Avoid attaching new listeners to a retired gallery
    if (!options.signal?.aborted) {
      // Follow the page lifetime without retaining a manually disposed gallery
      options.signal?.addEventListener('abort', result, { once: true, signal: lifetime.signal });

      // Preserve direct links, captions and the original image nodes
      links.forEach((link, index) => {
        // Use the native thumbnail request without issuing a second fetch
        const thumbnail = link.querySelector('img');

        // Expose the preview destination to assistive technology
        const original = link.getAttribute('aria-haspopup');

        // Retain a caller's progress semantics on disposal
        const busy = link.getAttribute('aria-busy');

        // Announce the full-size dialog
        link.setAttribute('aria-haspopup', 'dialog');

        // Release transient presentation even while a thumbnail is loading
        lifetime.signal.addEventListener('abort', () => {
          // Remove the component's state
          delete link.dataset.imageState;

          // Restore authored ARIA attributes
          for (const [name, value] of [['aria-haspopup', original], ['aria-busy', busy]]) {
            // Preserve absent attributes
            if (value === null) {
              // Restore the ordinary link
              link.removeAttribute(name);
            } else {
              // Put back the supplied value
              link.setAttribute(name, value);
            }
          }
        }, { once: true });

        // Surface cached, pending and failed thumbnails alike
        if (thumbnail) {
          // Read the native image state after each attempt
          const update = () => {
            // Keep space reserved while the browser fetches and decodes the image
            link.dataset.imageState = !thumbnail.complete
              ? 'loading'
              : thumbnail.naturalWidth
                ? 'ready'
                : 'error';

            // Keep loading feedback accessible
            link.setAttribute('aria-busy', String(!thumbnail.complete));
          };

          // Handle successful image loads
          thumbnail.addEventListener('load', update, { signal: lifetime.signal });

          // Keep the original accessible when only the thumbnail failed
          thumbnail.addEventListener('error', update, { signal: lifetime.signal });

          // Recognize images already in the browser cache
          update();
        }

        // Open the existing viewer at the selected thumbnail
        link.addEventListener('click', (event) => {
          // Preserve new-tab, download and context-menu shortcuts
          if (!event.defaultPrevented && !event.button && !event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey) {
            // Keep the host page in place
            event.preventDefault();

            // Delegate navigation, downloads and zoom to the viewer
            void ImageViewer.open({ ...options, items, index, signal: lifetime.signal });
          }
        }, { signal: lifetime.signal });
      });
    }

    // Return result
    return result;
  }

  /** Resolve when the popup closes. A pre-aborted signal skips the popup. */
  static async open(options: ImageViewerOptions): Promise<void> {
    // Keep consecutive openings independent
    const viewer = new ImageViewer(options);

    // Reject invalid starts before opening a dialog
    if (!Number.isInteger(viewer._index) || viewer._index < 0 || viewer._index >= options.items.length) {
      // Identify a missing image or out-of-range position
      throw new RangeError('ImageViewer requires a valid starting image.');
    }

    // Avoid loading a dialog for a retired page
    if (!options.signal?.aborted) {
      // Let Popup manage focus, backdrop, Escape and focus restoration
      await viewer._open();
    }
  }

  /** Build only static markup here. All caller-supplied labels are assigned as text. */
  private async _open(): Promise<void> {
    // Share one dialog and one set of navigation controls across all images
    const html = `
      <div class="toolbar toolbar-wrap no-autoinit image-viewer-toolbar" role="toolbar" aria-label="Image controls">
        <div class="toolbar-group" data-image-nav role="group" aria-label="Image navigation">
          <button type="button" class="btn btn-expressive btn-sm btn-icon rounded text" data-image-step="-1" aria-label="Previous image" aria-keyshortcuts="ArrowLeft" title="Previous image (←)">
            <i class="material-icons" aria-hidden="true">chevron_left</i>
          </button>
          <small aria-live="polite" aria-atomic="true"></small>
          <button type="button" class="btn btn-expressive btn-sm btn-icon rounded text" data-image-step="1" aria-label="Next image" aria-keyshortcuts="ArrowRight" title="Next image (→)">
            <i class="material-icons" aria-hidden="true">chevron_right</i>
          </button>
        </div>
        <div class="image-viewer-caption"><span></span></div>
        <div class="toolbar-group image-viewer-actions"></div>
        <div class="toolbar-group" data-image-tools hidden>
          <a class="btn btn-expressive btn-sm btn-icon rounded tonal" data-image-download hidden>
            <i class="material-icons" aria-hidden="true">download</i>
          </a>
          <button type="button" class="btn btn-expressive btn-sm btn-icon rounded text" data-frame-scale="-1" aria-label="Zoom out" title="Zoom out">
            <i class="material-icons" aria-hidden="true">remove</i>
          </button>
          <button type="button" class="btn btn-expressive btn-sm rounded tonal" data-frame-zoom aria-keyshortcuts="F" title="Fit or fill (F to fit)">Fill</button>
          <button type="button" class="btn btn-expressive btn-sm btn-icon rounded text" data-frame-scale="1" aria-label="Zoom in" title="Zoom in">
            <i class="material-icons" aria-hidden="true">add</i>
          </button>
        </div>
      </div>
      <div role="status"></div>
      <div class="image-viewer-frame" tabindex="0" role="region" aria-label="Image" aria-busy="true"></div>`;

    // Release resources even if the peer fails to initialize
    try {
      // Keep SweetAlert's title and close button for accessible naming and dismissal
      await Popup.fire({
        titleText: 'Image viewer',
        html,
        width: 'min(96vw, 1600px)',
        customClass: { popup: 'image-viewer', closeButton: 'btn btn-expressive btn-sm btn-icon rounded text' },
        showConfirmButton: false,
        showCloseButton: true,
        closeButtonAriaLabel: 'Close image viewer',
        closeButtonHtml: '<i class="material-icons" aria-hidden="true">close</i>',
        willOpen: (popup) => this._mount(popup),
        didOpen: (popup) => {
          // Respect cancellation during the optional peer import
          if (this._options.signal?.aborted) {
            // Dismiss only this viewer
            this._close(popup);
          }
        },
        willClose: () => this._dispose(),
        didDestroy: () => this._dispose()
      });
    } finally {
      // Cover replacement by another popup
      this._dispose();
    }
  }

  /** Integrate native popup controls into the persistent top toolbar. */
  private _mount(popup: HTMLElement): void {
    // Keep listener cleanup scoped to this dialog
    const { signal } = this._lifetime;

    // Locate the single toolbar
    const toolbar = popup.querySelector<HTMLElement>('.image-viewer-toolbar')!;

    // Preserve the dialog's labelled-by relationship while moving the title
    toolbar.querySelector('.image-viewer-caption')!.prepend(popup.querySelector('.swal2-title')!);

    // Use SweetAlert's own close action inside the toolbar
    toolbar.append(popup.querySelector('.swal2-close')!);

    // Close on external cancellation without affecting other galleries
    this._options.signal?.addEventListener('abort', () => this._close(popup), { signal });

    // Offer navigation only for a gallery
    if (this._options.items.length > 1) {
      // Handle pointer and keyboard activation through the same buttons
      for (const button of toolbar.querySelectorAll<HTMLButtonElement>('[data-image-step]')) {
        // Keep the focus target mounted while switching images
        button.addEventListener('click', () => {
          // Wrap in either direction
          const total = this._options.items.length;

          // Advance from the latest position, even while an image is loading
          this._index = (this._index + Number(button.dataset.imageStep) + total) % total;

          // Restore focus after hiding the previous image's actions
          button.focus({ preventScroll: true });

          // Resolve the new image independently
          void this._show(popup);
        }, { signal });
      }
    } else {
      // Remove the counter and arrows for a single image
      toolbar.querySelector('[data-image-nav]')!.remove();
    }

    // Scope shortcuts to the dialog and leave editable extensions alone
    popup.addEventListener('keydown', (event) => {
      // Preserve modifier commands and text entry
      if (
        !event.defaultPrevented && !event.isComposing && !event.altKey && !event.ctrlKey &&
        !event.metaKey && !event.shiftKey &&
        !(event.target as Element).closest('input, textarea, select, [contenteditable]')
      ) {
        // Resolve only the plain arrow shortcuts
        const step = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0;

        // Leave arrow scrolling alone for single images
        const button = toolbar.querySelector<HTMLButtonElement>(`[data-image-step="${step}"]`);

        // Activate an available navigation command
        if (button) {
          // Prevent incidental movement of the zoomed image
          event.preventDefault();

          // Keep the shortcut inside the active viewer
          event.stopPropagation();

          // Advance once per deliberate keypress
          if (!event.repeat) {
            // Follow the same path as a pointer click
            button.click();
          }
        }
      }
    }, { signal, capture: true });

    // Ignore navigation away during module initialization
    if (!this._options.signal?.aborted) {
      // Load only the requested image
      void this._show(popup);
    }
  }

  /** Load an image, keeping its URL, action buttons and zoom state together. */
  private async _show(popup: HTMLElement): Promise<void> {
    // Stop reading the old image before resetting its controls
    this._current?.abort();

    // Create a lifetime for this selection
    this._current = new AbortController();

    // Retain this exact lifetime across asynchronous work
    const { signal } = this._current;

    // Snapshot the selected position
    const index = this._index;

    // Resolve the selected descriptor
    const item = this._options.items[index];

    // Prefer the application's name, then the original local filename
    const name = item.name || (item.src instanceof File ? item.src.name : '');

    // Name the dialog without interpreting user input as HTML
    popup.querySelector('.swal2-title')!.textContent = item.title || name || 'Image viewer';

    // Keep a separate filename when the title provides additional context
    const caption = popup.querySelector<HTMLElement>('.image-viewer-caption span')!;

    // Expose the full name on hover when space is limited
    caption.title = caption.textContent = item.title && item.title !== name ? name : '';

    // Announce position changes independently of image loading
    const counter = popup.querySelector('[data-image-nav] small');

    // Keep single images free of a counter
    if (counter) {
      // Convert the zero-based index for display
      counter.textContent = `${index + 1} / ${this._options.items.length}`;
    }

    // Isolate extensions from delayed work belonging to an earlier image
    const actions = document.createElement('div');

    // Keep application actions together in the toolbar
    actions.className = 'toolbar-group image-viewer-actions';

    // Replace the previous extension group and its event targets
    popup.querySelector('.image-viewer-actions')!.replaceWith(actions);

    // Resolve the control group
    const tools = popup.querySelector<HTMLElement>('[data-image-tools]')!;

    // Hide zoom and download until the original image has decoded
    tools.hidden = true;

    // Release the previous download address
    const download = tools.querySelector<HTMLAnchorElement>('[data-image-download]')!;

    // Invalidate the link even during fast navigation
    download.removeAttribute('href');

    // Prevent stale extension messages from changing this image's status
    const status = document.createElement('div');

    // Announce loading and errors in the new selection
    status.setAttribute('role', 'status');

    // Replace the previous status outside the toolbar
    popup.querySelector('.swal2-html-container > [role=status]')!.replaceWith(status);

    // Announce the new request
    status.textContent = 'Loading image…';

    // Keep the viewport mounted for keyboard focus
    const frame = popup.querySelector<HTMLElement>('.image-viewer-frame')!;

    // Reset panning while the next file decodes
    frame.classList.remove('is-zoomed');

    // Indicate the pending load
    frame.setAttribute('aria-busy', 'true');

    // Isolate each decoder from late results
    const image = new Image();

    // Provide the most descriptive available text alternative
    image.alt = item.alt ?? (name || item.title || 'Image');

    // Reserve dragging for the pan gesture
    image.draggable = false;

    // Hide the undecoded image
    image.hidden = true;

    // Replace the previous frame before any asynchronous work
    frame.replaceChildren(image);

    // Release the decoder on navigation or dismissal
    signal.addEventListener('abort', () => image.removeAttribute('src'), { once: true });

    // Keep failures local to the selected image
    try {
      // Allow protected images to use the application's existing request layer
      const source = typeof item.src === 'function' ? await item.src(signal) : item.src;

      // Ignore stale loaders even when they cannot cancel
      signal.throwIfAborted();

      // Keep caller-owned URLs separate from temporary Blob URLs
      if (typeof source === 'string') {
        // Allow browser image sources without allowing executable download links
        const url = new URL(source, document.baseURI);

        // Accept relative web URLs, browser blobs and inline images
        if (!source.trim() || (!['https:', 'http:', 'blob:'].includes(url.protocol) && !/^data:image\//i.test(source))) {
          // Reject invalid sources before assigning any link
          throw new TypeError('Invalid image URL.');
        }

        // Reuse the same address for the preview and download
        image.src = url.href;
      } else {
        // Create a private address for this selection
        const url = URL.createObjectURL(source);

        // Release only addresses created by this viewer
        signal.addEventListener('abort', () => URL.revokeObjectURL(url), { once: true });

        // Decode the original file without resampling
        image.src = url;
      }

      // Confirm the file is displayable
      await image.decode();

      // Keep late decoding from overwriting the next selection
      signal.throwIfAborted();

      // Reveal the original in its new viewport
      image.hidden = false;

      // Respect per-image download controls
      download.hidden = item.download === false;

      // Offer the exact original file
      if (!download.hidden) {
        // Keep the original filename when provided
        download.download = name;

        // Reuse the decoded file
        download.href = image.src;

        // Label the icon for keyboard and screen reader users
        download.title = name ? 'Download ' + name : 'Download image';

        // Match the accessible and visible hints
        download.setAttribute('aria-label', download.title);
      }

      // Clear the pending message before measuring the viewport
      status.textContent = '';

      // Make image controls available
      tools.hidden = false;

      // Enable fit, fill, pointer zoom and panning for this image
      bindImageZoom(popup, signal);

      // Allow application controls without blocking the standard viewer
      if (this._options.onReady) {
        // Keep extension failures independent of image decoding
        try {
          // Let the caller inspect the original file and add contextual actions
          await this._options.onReady({
            index, source, actions, status, signal,
            close: () => {
              // Protect newer selections from delayed extension callbacks
              if (!signal.aborted) {
                // Close the original viewer
                this._close(popup);
              }
            }
          });
        } catch {
          // Leave the image available when an optional action fails
          if (!signal.aborted) {
            // Report the unavailable extension
            status.textContent = 'Image actions are unavailable.';
          }
        }
      }
    } catch {
      // Keep the gallery navigable after an unavailable or invalid image
      if (!signal.aborted) {
        // Explain the failed request
        status.textContent = this._options.errorMessage ?? 'Could not load this image.';
      }
    } finally {
      // Leave the next request's pending state intact
      if (!signal.aborted) {
        // Mark this frame as settled
        frame.setAttribute('aria-busy', 'false');
      }
    }
  }

  /** Prevent a delayed application callback from closing a replacement dialog. */
  private _close(popup: HTMLElement): void {
    // Require ownership of the current popup
    if (popup.isConnected && !this._lifetime.signal.aborted) {
      // Use the popup's own close control
      popup.querySelector<HTMLButtonElement>('.swal2-close')!.click();
    }
  }

  /** Stop all work on dismissal or replacement. */
  private _dispose(): void {
    // Release the last image
    this._current?.abort();

    // Release gallery listeners
    this._lifetime.abort();
  }
}
