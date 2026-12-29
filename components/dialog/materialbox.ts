import { Utils } from '../../src/utils';
import { BaseOptions, Component, InitElements, MElement } from '../../src/component';

export interface MaterialboxOptions extends BaseOptions {
  /**
   * Transition in duration in milliseconds.
   * @default 275
   */
  inDuration: number;
  /**
   * Transition out duration in milliseconds.
   * @default 200
   */
  outDuration: number;
  /**
   * Callback function called before materialbox is opened.
   * @default null
   */
  onOpenStart: (el: Element) => void;
  /**
   * Callback function called after materialbox is opened.
   * @default null
   */
  onOpenEnd: (el: Element) => void;
  /**
   * Callback function called before materialbox is closed.
   * @default null
   */
  onCloseStart: (el: Element) => void;
  /**
   * Callback function called after materialbox is closed.
   * @default null
   */
  onCloseEnd: (el: Element) => void;
}

const _defaults: MaterialboxOptions = {
  inDuration: 275,
  outDuration: 200,
  onOpenStart: null,
  onOpenEnd: null,
  onCloseStart: null,
  onCloseEnd: null
};

export class Materialbox extends Component<MaterialboxOptions> {
  /** If the materialbox overlay is showing. */
  overlayActive: boolean;
  /** If the materialbox is no longer being animated. */
  doneAnimating: boolean;
  /** Caption, if specified. */
  caption: string;
  /** Original width of image. */
  originalWidth: number;
  /** Original height of image. */
  originalHeight: number;
  private originInlineStyles: string;
  private placeholder: HTMLElement;
  private _changedAncestorList: HTMLElement[];
  private windowWidth: number;
  private windowHeight: number;
  private _overlay: HTMLElement;
  private _photoCaption: HTMLElement;
  /** Opening notification to cancel if scrolling closes the image early. */
  private _openTimer?: number;

  constructor(el: HTMLElement, options: Partial<MaterialboxOptions>) {
    super(el, options, Materialbox);
    this.el['M_Materialbox'] = this;

    this.options = {
      ...Materialbox.defaults,
      ...options
    };

    this.overlayActive = false;
    this.doneAnimating = true;
    this.placeholder = document.createElement('div');
    this.placeholder.classList.add('material-placeholder');
    this.originalWidth = 0;
    this.originalHeight = 0;
    this.originInlineStyles = this.el.getAttribute('style');
    this.caption = this.el.getAttribute('data-caption') || '';
    this.el.tabIndex = 0;
    // Wrap
    this.el.before(this.placeholder);
    this.placeholder.append(this.el);
    this._setupEventHandlers();
  }

  static get defaults(): MaterialboxOptions {
    return _defaults;
  }

  /**
   * Initializes instance of MaterialBox.
   * @param el HTML element.
   * @param options Component options.
   */
  static init(el: HTMLElement, options?: Partial<MaterialboxOptions>): Materialbox;
  /**
   * Initializes instances of MaterialBox.
   * @param els HTML elements.
   * @param options Component options.
   */
  static init(els: InitElements<MElement>, options?: Partial<MaterialboxOptions>): Materialbox[];
  /**
   * Initializes instances of MaterialBox.
   * @param els HTML elements.
   * @param options Component options.
   */
  static init(
    els: HTMLElement | InitElements<MElement>,
    options: Partial<MaterialboxOptions> = {}
  ): Materialbox | Materialbox[] {
    return super.init(els, options, Materialbox);
  }

  static getInstance(el: HTMLElement): Materialbox {
    return el['M_Materialbox'];
  }

  destroy() {
    this._removeEventHandlers();
    this.el['M_Materialbox'] = undefined;
    // Unwrap image
    //this.placeholder.after(this.el).remove();
    this.placeholder.remove();
    this.el.removeAttribute('style');
  }

  private _setupEventHandlers() {
    this.el.addEventListener('click', this._handleMaterialboxClick);
    this.el.addEventListener('keypress', this._handleMaterialboxKeypress);
  }

  private _removeEventHandlers() {
    this.el.removeEventListener('click', this._handleMaterialboxClick);
    this.el.removeEventListener('keypress', this._handleMaterialboxKeypress);
  }

  private _handleMaterialboxClick = () => {
    this._handleMaterialboxToggle();
  };

  private _handleMaterialboxKeypress = (e: KeyboardEvent) => {
    if (Utils.keys.ENTER.includes(e.key)) {
      this._handleMaterialboxToggle();
    }
  };

  private _handleMaterialboxToggle = () => {
    // Keep repeated clicks from scheduling overlapping transitions
    if (this.doneAnimating) {
      // Toggle the current image
      if (this.overlayActive) {
        // Return to the thumbnail
        this.close();
      } else {
        // Enlarge the thumbnail
        this.open();
      }
    }
  };

  private _handleWindowScroll = () => {
    if (this.overlayActive) this.close();
  };

  private _handleWindowResize = () => {
    if (this.overlayActive) this.close();
  };

  private _handleWindowEscape = (e: KeyboardEvent) => {
    if (Utils.keys.ESC.includes(e.key) && this.doneAnimating && this.overlayActive) this.close();
  };

  private _makeAncestorsOverflowVisible() {
    this._changedAncestorList = [];
    let ancestor = this.placeholder.parentNode;
    while (ancestor !== null && ancestor !== document) {
      const curr = <HTMLElement>ancestor;
      if (curr.style.overflow !== 'visible') {
        curr.style.overflow = 'visible';
        this._changedAncestorList.push(curr);
      }
      ancestor = ancestor.parentNode;
    }
  }

  private _updateVars(): void {
    this.windowWidth = window.innerWidth;
    this.windowHeight = window.innerHeight;
    this.caption = this.el.getAttribute('data-caption') || '';
  }

  // Image
  /** Start at the rendered thumbnail before moving to the center of the viewport. */
  private _animateImageIn(): void {
    // Use the configured opening time for both movement and resizing
    const duration = this.options.inDuration;

    // Establish an explicit starting rectangle for all four transition properties
    Object.assign(this.el.style, {
      transition: 'none',
      maxHeight: 'none',
      maxWidth: 'none',
      height: this.originalHeight + 'px',
      width: this.originalWidth + 'px',
      left: '0px',
      top: '0px'
    });

    // Commit the starting layout and measure its position relative to the viewport
    const origin = this.el.getBoundingClientRect();

    // Fit either orientation within the viewport using a single scale factor
    const scale = 0.9 * Math.min(this.windowWidth / this.originalWidth, this.windowHeight / this.originalHeight);

    // Keep the width proportional to the thumbnail
    const width = this.originalWidth * scale;

    // Keep the height proportional to the thumbnail
    const height = this.originalHeight * scale;

    // Move and resize together from the first frame
    Object.assign(this.el.style, {
      transition: this._imageTransition(duration),
      height: height + 'px',
      width: width + 'px',
      left: (this.windowWidth - width) / 2 - origin.left + 'px',
      top: (this.windowHeight - height) / 2 - origin.top + 'px'
    });

    // Notify listeners once the image has reached the center
    this._openTimer = window.setTimeout(() => {
      // Allow another interaction
      this.doneAnimating = true;

      // Report the completed opening
      this.options.onOpenEnd?.call(this, this.el);
    }, duration);
  }

  /** Keep position and size on the same easing curve in both directions. */
  private _imageTransition(duration: number): string {
    // Apply the same timing to each edge
    const transition = ['height', 'width', 'left', 'top']
      .map(property => `${property} ${duration}ms ease`)
      .join(', ');

    // Return result
    return transition;
  }

  private _animateImageOut(): void {
    // Cancel a pending opening callback during an interrupted transition
    window.clearTimeout(this._openTimer);

    // Use the closing duration for the entire return to the thumbnail
    const duration = this.options.outDuration;

    // Restore both measured dimensions to preserve the original aspect ratio
    Object.assign(this.el.style, {
      transition: this._imageTransition(duration),
      height: this.originalHeight + 'px',
      width: this.originalWidth + 'px',
      left: '0px',
      top: '0px'
    });

    // Restore the original document flow after the transition
    setTimeout(() => {
      // Release the placeholder dimensions and offsets
      for (const property of ['height', 'width', 'position', 'top', 'left']) {
        // Remove only properties used by the animation
        this.placeholder.style.removeProperty(property);
      }

      // Restore inline styles without changing width or height attributes
      if (this.originInlineStyles === null) {
        // Leave an originally unstyled image untouched
        this.el.removeAttribute('style');
      } else {
        // Restore the authored appearance
        this.el.setAttribute('style', this.originInlineStyles);
      }

      // Restore the thumbnail cursor
      this.el.classList.remove('active');

      // Allow the next interaction
      this.doneAnimating = true;

      // Release the ancestor overflow overrides
      this._changedAncestorList.forEach(ancestor => ancestor.style.removeProperty('overflow'));

      // Notify listeners after the thumbnail has been restored
      this.options.onCloseEnd?.call(this, this.el);
    }, duration);
  }

  // Caption
  private _addCaption(): void {
    this._photoCaption = document.createElement('div');
    this._photoCaption.classList.add('materialbox-caption');
    this._photoCaption.innerText = this.caption;
    document.body.append(this._photoCaption);
    this._photoCaption.style.display = 'inline';
    // Animate
    this._photoCaption.style.transition = 'none';
    this._photoCaption.style.opacity = '0';
    const duration = this.options.inDuration;
    setTimeout(() => {
      this._photoCaption.style.transition = `opacity ${duration}ms ease`;
      this._photoCaption.style.opacity = '1';
    }, 1);
  }
  private _removeCaption(): void {
    const duration = this.options.outDuration;
    this._photoCaption.style.transition = `opacity ${duration}ms ease`;
    this._photoCaption.style.opacity = '0';
    setTimeout(() => {
      this._photoCaption.remove();
    }, duration);
  }

  // Overlay
  private _addOverlay(): void {
    this._overlay = document.createElement('div');
    this._overlay.id = 'materialbox-overlay';
    this._overlay.addEventListener(
      'click',
      () => {
        if (this.doneAnimating) this.close();
      },
      { once: true }
    );

    // Put before in origin image to preserve z-index layering.
    this.el.before(this._overlay);

    // Set dimensions if needed
    const overlayOffset = this._overlay.getBoundingClientRect();
    this._overlay.style.width = this.windowWidth + 'px';
    this._overlay.style.height = this.windowHeight + 'px';
    this._overlay.style.left = -1 * overlayOffset.left + 'px';
    this._overlay.style.top = -1 * overlayOffset.top + 'px';

    // Animate
    this._overlay.style.transition = 'none';
    this._overlay.style.opacity = '0';
    const duration = this.options.inDuration;
    setTimeout(() => {
      this._overlay.style.transition = `opacity ${duration}ms ease`;
      this._overlay.style.opacity = '1';
    }, 1);
  }
  private _removeOverlay(): void {
    const duration = this.options.outDuration;
    this._overlay.style.transition = `opacity ${duration}ms ease`;
    this._overlay.style.opacity = '0';
    setTimeout(() => {
      this.overlayActive = false;
      this._overlay.remove();
    }, duration);
  }

  /**
   * Open materialbox.
   */
  open = () => {
    // Measure the viewport and refresh the caption
    this._updateVars();

    // Capture the thumbnail before taking it out of the document flow
    const thumbnail = this.el.getBoundingClientRect();

    // Retain the rendered width for responsive images
    this.originalWidth = thumbnail.width;

    // Retain the independent height for non-square images
    this.originalHeight = thumbnail.height;

    // Mark the transition as active
    this.doneAnimating = false;

    // Show the zoom-out cursor
    this.el.classList.add('active');

    // Track the open overlay
    this.overlayActive = true;

    // Report the start of the transition
    this.options.onOpenStart?.call(this, this.el);

    // Measure the space occupied by the thumbnail
    const bounds = this.placeholder.getBoundingClientRect();

    // Keep the page in place while the image is enlarged
    Object.assign(this.placeholder.style, {
      width: bounds.width + 'px',
      height: bounds.height + 'px',
      position: 'relative',
      top: '0px',
      left: '0px'
    });

    // Let the image extend beyond its container
    this._makeAncestorsOverflowVisible();

    // Position the image above the backdrop
    Object.assign(this.el.style, {
      position: 'absolute',
      zIndex: '1000',
      willChange: 'left, top, width, height'
    });

    // Place the overlay behind the image
    this._addOverlay();

    // Check for a caption
    if (this.caption !== '') {
      // Show the supplied text
      this._addCaption();
    }

    // Animate from the thumbnail into the viewport
    this._animateImageIn();

    // Dismiss when the page moves
    window.addEventListener('scroll', this._handleWindowScroll);

    // Dismiss when the viewport changes
    window.addEventListener('resize', this._handleWindowResize);

    // Listen for the keyboard dismissal
    window.addEventListener('keyup', this._handleWindowEscape);
  };

  /**
   * Close materialbox.
   */
  close = () => {
    this._updateVars();
    this.doneAnimating = false;
    // onCloseStart callback
    if (typeof this.options.onCloseStart === 'function')
      this.options.onCloseStart.call(this, this.el);
    //anim.remove(this.el);
    //anim.remove(this._overlay);
    //if (this.caption !== '') anim.remove(this._photoCaption);
    // disable exit handlers
    window.removeEventListener('scroll', this._handleWindowScroll);
    window.removeEventListener('resize', this._handleWindowResize);
    window.removeEventListener('keyup', this._handleWindowEscape);
    this._removeOverlay();
    this._animateImageOut();
    if (this.caption !== '') this._removeCaption();
  };
}
