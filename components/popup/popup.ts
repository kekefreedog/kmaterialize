import { bindFloatingPopup, type FloatingPopupOptions } from './popup-floating';
import { runPopupSteps, type PopupStepsOptions } from './popup-stepper';
import type Swal from 'sweetalert2';
import type {
  SweetAlertCustomClass,
  SweetAlertOptions,
  SweetAlertResult
} from 'sweetalert2';

import { loadPeer } from '../../src/peer-loader';

export type PopupOptions = SweetAlertOptions;
export type PopupResult<T = unknown> = SweetAlertResult<T>;

function withClass(
  required: string,
  custom?: string | readonly string[]
): string {
  return [
    required,
    ...(typeof custom === 'string'
      ? custom.split(/\s+/)
      : custom ?? [])
  ]
    .filter(
      (value, index, values) =>
        value && values.indexOf(value) === index
    )
    .join(' ');
}

/** Materialize-themed SweetAlert2 dialogs. No element initialization is needed. */
export class Popup {
  /** Fresh defaults so per-dialog customization cannot affect later popups. */
  static get defaults(): PopupOptions {
    return {
      buttonsStyling: false,
      heightAuto: false,
      customClass: {
        container: 'popup-container',
        popup: 'popup',
        confirmButton: 'btn filled',
        cancelButton: 'btn outlined',
        denyButton: 'btn tonal'
      }
    };
  }

  private static _load(): Promise<typeof Swal> {
    // Use the JS-only build: the consumer controls stylesheet order.
    return loadPeer<typeof Swal>(
      {
        specifier: 'sweetalert2',
        globalName: 'Swal',
        feature: 'Popup',
        cdnHint:
          '<link rel="stylesheet" href="path/to/sweetalert2.min.css">\n' +
          '    <script src="path/to/sweetalert2.min.js"></script>\n' +
          '    (copy from node_modules/sweetalert2/dist/; load the CSS before materialize.css)'
      },
      () => import('sweetalert2/dist/sweetalert2.js')
    );
  }

  /** Open a dialog and resolve with SweetAlert2's confirmation/dismissal result. */
  static async fire<T = unknown>(
    options: PopupOptions = {}
  ): Promise<PopupResult<Awaited<T>>> {
    const swal = await Popup._load();
    const defaults = Popup.defaults;

    const customClass: SweetAlertCustomClass = {
      ...defaults.customClass,
      ...options.customClass,

      // Keep the scoped theme even when consumers add their own classes.
      container: withClass(
        'popup-container',
        options.customClass?.container
      ),

      popup: withClass(
        'popup',
        options.customClass?.popup
      )
    };

    /*
     * SweetAlertOptions is a discriminated union because `input: "file"`
     * uses a different inputValidator signature. Object spreading causes
     * TypeScript to lose that correlation, even though the resulting
     * object is valid.
     */
    const mergedOptions = {
      ...defaults,
      ...options,
      customClass
    } as SweetAlertOptions;

    const result = await swal.fire<T>(mergedOptions);

    /*
     * SweetAlert2 declares its own internal Awaited<T>, while modern
     * TypeScript provides the global Awaited<T>. They are semantically
     * equivalent here but TypeScript can report them as unrelated.
     */
    return result as PopupResult<Awaited<T>>;
  }

  /**
   * Open a non-modal, draggable SweetAlert2 card without locking the page.
   * @param options Content, viewport bounds and optional lifetime.
   * @returns A promise that settles on dismissal or replacement.
   */
  static async floating(options: FloatingPopupOptions): Promise<void> {
    // Skip retired views before loading the optional peer
    if (!options.signal?.aborted) {
      // Keep plain text out of the HTML parser
      const content = typeof options.content === 'string'
        ? document.createElement('div')
        : options.content;

      // Preserve the supplied text literally
      if (typeof options.content === 'string') {
        // Use the same DOM path for text and live content
        content.textContent = options.content;
      }

      // Remember the original insertion point for a live element
      const marker = document.createComment('popup-content');

      // Keep the element in its current view until the peer is ready
      content.before(marker);

      // Scope all interaction to this instance
      const lifetime = new AbortController();

      // Keep focus on the trigger when interacting outside the card
      const trigger = document.activeElement;

      // Restore existing content even on replacement by another SweetAlert
      const dispose = () => {
        // Ignore a deferred didDestroy after the caller has already reopened the card
        if (!lifetime.signal.aborted) {
          // Release all controls and viewport listeners together
          lifetime.abort();

          // Restore the original node and its event handlers
          if (marker.parentNode) {
            // Restore a previously mounted element
            marker.replaceWith(content);
          } else {
            // Release a detached element from the retired SweetAlert tree
            content.remove();
          }
        }
      };

      // Cover peer import failures as well as normal popup dismissal
      try {
        // Keep the standard SweetAlert close control and theme
        await Popup.fire({
          toast: true,
          animation: false,
          position: 'top-start',
          titleText: options.title,
          target: options.target ?? document.body,
          html: content,
          footer: options.resizable === false
            ? undefined
            : '<button type="button" class="popup-resize" aria-label="Resize dialog" title="Drag or use arrow keys to resize"></button>',
          showConfirmButton: false,
          showCloseButton: true,
          customClass: { container: 'popup-floating' },
          willOpen: (popup) => bindFloatingPopup(popup, options, lifetime.signal),
          didOpen: (popup) => {
            // Respect cancellation during the peer import
            if (popup.isConnected && options.signal?.aborted) {
              // Close only this instance
              popup.querySelector<HTMLButtonElement>('.swal2-close')!.click();
            } else if (popup.isConnected && document.activeElement === trigger) {
              // Offer movement shortcuts without interrupting an active background field
              const handle = popup.querySelector<HTMLElement>('.swal2-title[tabindex]') ?? popup.querySelector<HTMLElement>('.swal2-close');

              // Keep the viewport stationary when entering the floating window
              handle?.focus({ preventScroll: true });
            }

            // Restore the caller's reading position once the card has a layout
            if (popup.isConnected && !options.signal?.aborted) {
              // Expose only the active dialog
              options.onOpen?.(popup);
            }
          },
          willClose: (popup) => {
            // Distinguish an intentional dismissal from replacement by a second dialog
            options.onDismiss?.();

            // Return focus only if the user was still in this dialog
            if (trigger instanceof HTMLElement && trigger.isConnected && popup.contains(document.activeElement)) {
              // Avoid moving a scrolled document
              trigger.focus({ preventScroll: true });
            }
          },
          didDestroy: dispose
        });
      } finally {
        // Ensure cleanup if opening failed before didDestroy was registered
        dispose();
      }
    }
  }

  /** Run async steps in order, with progress, cancellation and failed-step retry. */
  static async steps<T = unknown>(options: PopupStepsOptions<T>): Promise<PopupResult<T[]>> {
    const swal = await Popup._load();
    return runPopupSteps(swal, options, dialog => Popup.fire<T[]>(dialog));
  }

  /** Confirm the current dialog, including its validation and preConfirm flow. */
  static async clickConfirm(): Promise<void> {
    const swal = await Popup._load();
    swal.clickConfirm();
  }

  /** Close the current SweetAlert2 dialog, resolving its pending result. */
  static async close(): Promise<void> {
    const swal = await Popup._load();
    swal.close();
  }
}