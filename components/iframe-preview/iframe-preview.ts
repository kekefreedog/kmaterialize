/**
 * Iframe Preview
 *
 * Render trusted HTML fragments with local copy, open, download and custom actions.
 * @package kmaterialize
 */

/**
 * Dependances
 */
import { Component, type BaseOptions, type InitElements, type MElement } from '../../src/component';
import { copyContent, type CopyFormat } from '../textfield/input-copy';
import { Tooltip } from '../tooltip/tooltip';

/** Controls supplied by the library. */
export type IframePreviewAction = 'copy' | 'open' | 'download';

/** A custom action receives the mounted preview and its lifetime. */
export interface IframePreviewButton {
  id: string;
  label: string;
  icon: string;
  onClick: (context: {
    frame: HTMLIFrameElement;
    button: HTMLButtonElement;
    signal: AbortSignal;
  }) => void | Promise<void>;
}

/** Supply trusted markup or embed a template inside the host for AutoInit. */
export interface IframePreviewOptions extends BaseOptions {
  html: string;
  title: string;
  filename: string;
  copyFormat: CopyFormat;
  /** Allow embedded data images in this document, keeping network loads disabled. */
  allowDataImages?: boolean;
  buttons: readonly (IframePreviewAction | IframePreviewButton)[];
}

/** A read-only local document with an optional, ordered toolbar. */
export class IframePreview extends Component<IframePreviewOptions> {
  /** Default icons and accessible names. */
  private static readonly ACTIONS = {
    copy: { icon: 'content_copy', label: 'Copy content' },
    open: { icon: 'open_in_new', label: 'Open in new tab' },
    download: { icon: 'download', label: 'Download HTML' }
  };

  /** Preview element available to consumers. */
  readonly frame = document.createElement('iframe');

  /** Authored markup restored on destruction. */
  private readonly _original: Node[];

  /** Preserve the caller's original class list. */
  private readonly _addedClass: boolean;

  /** Dispose click and load listeners together. */
  private readonly _lifetime = new AbortController();

  /** Dispose tooltips with their buttons. */
  private readonly _tips: Tooltip[] = [];

  /** Configure a programmatic or declarative preview. */
  constructor(el: HTMLElement, options: Partial<IframePreviewOptions> = {}) {
    // Replace any prior enhancement and recover the original template
    super(el, options, IframePreview);

    // Resolve local content before replacing the authored children
    this.options = {
      ...IframePreview.defaults,
      html: el.querySelector<HTMLTemplateElement>(':scope > template')?.innerHTML ?? '',
      title: el.dataset.title || IframePreview.defaults.title,
      filename: el.dataset.filename || IframePreview.defaults.filename,
      copyFormat: el.dataset.copyFormat === 'text' ? 'text' : 'html',
      ...options
    };

    // Preserve the actual nodes and their event handlers
    this._original = Array.from(el.childNodes);

    // Track the class owned by this instance
    this._addedClass = !el.classList.contains('iframe-preview');

    // Apply the shared component layout
    el.classList.add('iframe-preview');

    // Register the instance before mounting the frame
    el['M_IframePreview'] = this;

    // Render one document for the toolbar and iframe
    this._mount();
  }

  /** Default control order and document information. */
  static get defaults(): IframePreviewOptions {
    // Prepare the defaults for a new instance
    const result: IframePreviewOptions = {
      html: '',
      title: 'Preview',
      filename: 'preview.html',
      copyFormat: 'html',
      allowDataImages: false,
      buttons: ['copy', 'open', 'download']
    };

    // Return result
    return result;
  }

  /** Enhance a host or collection of hosts. */
  static init(el: HTMLElement, options?: Partial<IframePreviewOptions>): IframePreview;
  static init(els: InitElements<MElement>, options?: Partial<IframePreviewOptions>): IframePreview[];
  static init(
    els: HTMLElement | InitElements<MElement>,
    options: Partial<IframePreviewOptions> = {}
  ): IframePreview | IframePreview[] {
    // Use the common component lifecycle
    const result = super.init(els, options, IframePreview);

    // Return result
    return result;
  }

  /** Resolve the active preview on a host. */
  static getInstance(el: HTMLElement): IframePreview {
    // Read the registered instance
    const result = el['M_IframePreview'];

    // Return result
    return result;
  }

  /** Release generated elements and restore the original template. */
  destroy(): void {
    // Avoid removing a replacement instance
    if (!this._lifetime.signal.aborted) {
      // Retire pending actions and remove listeners
      this._lifetime.abort();

      // Remove every tooltip from the parent document
      this._tips.forEach((tip) => tip.destroy());

      // Restore the authored contents
      this.el.replaceChildren(...this._original);

      // Remove only the class added during initialization
      if (this._addedClass) {
        // Restore the original host
        this.el.classList.remove('iframe-preview');
      }

      // Release the instance
      delete this.el['M_IframePreview'];
    }
  }

  /** Build a local preview with one optional action group. */
  private _mount(): void {
    // Use a standard toolbar above the document
    const header = document.createElement('div');

    // Keep controls reachable on narrow screens
    header.className = 'toolbar toolbar-wrap no-autoinit iframe-preview-toolbar';

    // Set up the fixed toolbar structure
    header.innerHTML = '<span></span><div class="toolbar-group" role="group"></div>';

    // Keep caller-provided labels out of the HTML parser
    header.firstElementChild.textContent = this.options.title;

    // Group controls for keyboard and screen-reader users
    const actions = header.querySelector<HTMLElement>('.toolbar-group');

    // Name the group for its document
    actions.setAttribute('aria-label', this.options.title);

    // Render the configured actions in order
    this.options.buttons.forEach((action) => actions.append(this._button(action)));

    // Render the title as plain text in the exported document too
    const title = document.createElement('title');

    // Escape the supplied title through the DOM
    title.textContent = this.options.title;

    // Allow the host to read its own HTML while blocking scripts and form submissions
    this.frame.setAttribute('sandbox', 'allow-same-origin');

    // Do not send the host URL to destinations
    this.frame.referrerPolicy = 'no-referrer';

    // Identify the document in the accessibility tree
    this.frame.title = this.options.title;

    // Wait for this srcdoc rather than the initial empty document
    this.frame.addEventListener('load', () => {
      // Reject navigation away from the original preview
      const ready = this.frame.contentDocument?.URL === 'about:srcdoc';

      // Expose actions only when their document is readable
      actions.querySelectorAll('button').forEach((button) => button.disabled = !ready);
    }, { signal: this._lifetime.signal });

    // Restrict opted-in images to self-contained data URLs
    const images = this.options.allowDataImages ? ' img-src data:;' : '';

    // Apply the same restrictions to the iframe, downloaded file and separate tab
    this.frame.srcdoc = `<!doctype html><html><head><meta charset="utf-8">
      <meta http-equiv="Content-Security-Policy" content="default-src 'none';${images} style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
      <meta name="referrer" content="no-referrer">${title.outerHTML}</head>
      <body>${this.options.html}</body></html>`;

    // Mount the document only after its sandbox and load listener are in place
    this.el.replaceChildren(header, this.frame);
  }

  /** Build an accessible, rounded control for a named or custom action. */
  private _button(action: IframePreviewAction | IframePreviewButton): HTMLButtonElement {
    // Prepare the button
    const result = document.createElement('button');

    // Resolve the icon and label
    const { icon, label } = typeof action === 'string' ? IframePreview.ACTIONS[action] : action;

    // Avoid submitting a surrounding form
    result.type = 'button';

    // Defer all actions until the preview has loaded
    result.disabled = true;

    // Use the common icon button shape and focus treatment
    result.className = 'btn btn-expressive btn-sm btn-icon rounded text';

    // Expose a stable action name to callers
    result.dataset.iframeAction = typeof action === 'string' ? action : action.id;

    // Name the control independently of its icon
    result.setAttribute('aria-label', label);

    // Create a decorative icon
    result.innerHTML = '<i class="material-icons" aria-hidden="true"></i>';

    // Treat custom icon names as text
    result.firstElementChild.textContent = icon;

    // Explain the action on hover and focus
    this._tips.push(Tooltip.init(result, { text: label, position: 'top', enterDelay: 250 }));

    // Run each action directly from the user's gesture
    result.addEventListener('click', () => this._run(action, result), { signal: this._lifetime.signal });

    // Return result
    return result;
  }

  /** Dispatch built-in and custom actions and notify the host of the outcome. */
  private async _run(action: IframePreviewAction | IframePreviewButton, button: HTMLButtonElement) {
    // Track each action independently
    let success = false;

    // Prevent repeated clicks during an asynchronous action
    button.disabled = true;

    // Report clipboard and callback errors without exposing document data
    try {
      // Forward custom actions to the host application
      if (typeof action !== 'string') {
        // Share the preview and cancellation signal
        await action.onClick({ frame: this.frame, button, signal: this._lifetime.signal });
      } else if (action === 'copy') {
        // Use the same clipboard writer as declarative copy buttons
        await copyContent(this.frame, this.options.copyFormat);
      } else {
        // Export the same document the user reviewed
        this._export(action);
      }

      // Mark completion after the requested action returns
      success = true;
    } catch {
      // Report failure through the action event
      success = false;
    } finally {
      // Suppress late events after navigation or a replacement preview
      if (!this._lifetime.signal.aborted) {
        // Restore the button for a subsequent action
        button.disabled = this.frame.contentDocument?.URL !== 'about:srcdoc';

        // Share only the action identifier and its outcome
        this.el.dispatchEvent(new CustomEvent('iframeaction', {
          bubbles: true,
          detail: { action: button.dataset.iframeAction, success }
        }));
      }
    }
  }

  /** Hand a standalone HTML file to the browser without a server round trip. */
  private _export(action: 'open' | 'download'): void {
    // Create a temporary document for this user gesture
    const url = URL.createObjectURL(new Blob([this.frame.srcdoc], { type: 'text/html;charset=utf-8' }));

    // Keep the URL valid while the browser starts opening or saving the file
    window.setTimeout(() => URL.revokeObjectURL(url), 30000);

    // Isolate the new tab from its opener
    if (action === 'open') {
      // Keep the originating page and referrer private
      window.open(url, '_blank', 'noopener,noreferrer');
    } else {
      // Use a temporary download link with a local filename
      const link = document.createElement('a');

      // Restrict the download to a simple HTML filename
      const name = this.options.filename.replace(/[\\/:*?"<>|]/g, '-').replace(/\.html?$/i, '');

      // Preserve the HTML extension even when omitted by the caller
      link.download = (name || 'preview') + '.html';

      // Target the same protected document as the new tab
      link.href = url;

      // Start the local download
      link.click();
    }
  }
}
