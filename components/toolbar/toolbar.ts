import { SearchInput, type SearchInputOptions } from '../search-input/search-input';
import { Component, BaseOptions, InitElements, MElement } from '../../src/component';

export interface ToolbarOptions extends BaseOptions {
  /** Options for search fields initialized by this toolbar. */
  search?: Partial<SearchInputOptions>;
}

const _defaults: ToolbarOptions = {};

// @implement /Users/kzarshenas/Sites/RodeoFx/rodeo_toolkit_2/app/Environment/Partials/PlanningToolbar.ts
// Generic track indicators and search ownership, with all search behavior
// delegated to SearchInput instead of the application filter/state system.
export class Toolbar extends Component<ToolbarOptions> {
  _tracks: HTMLElement[];

  /** Search fields initialized and owned by this toolbar. */
  private _searchInputs: SearchInput[] = [];

  /** Native element carrying its toolbar instance. */
  declare el: HTMLElement & { M_Toolbar?: Toolbar };

  constructor(el: HTMLElement, options: Partial<ToolbarOptions>) {
    // Dispose an earlier toolbar instance before initialization
    super(el, options, Toolbar);

    // Store the public instance
    this.el.M_Toolbar = this;

    // Merge application options with defaults
    this.options = { ...Toolbar.defaults, ...options };

    // Locate segmented track controls
    this._tracks = Array.from(this.el.querySelectorAll<HTMLElement>('.toolbar-track'));

    // Initialize native zoom groups without taking over application-owned zoom controls
    if (this.el.matches('.toolbar-zoom[data-zoom]')) {
      // Use the initial percentage for reset
      this._initialZoom = Number(this.el.dataset.zoom) || 100;

      // Synchronize the label and bounds on mount
      this._setZoom(this._initialZoom, false);
    }

    // Delegate all search behavior to the reusable component
    this._initSearchInputs();

    // Bind toolbar-specific track interactions
    this._setupEventHandlers();

    // Position indicators without an initial transition
    this._tracks.forEach((track) => this._moveIndicator(track, false));

    // Re-measure after fonts finish loading
    if (typeof document !== 'undefined' && document.fonts) {
      // Wait for final font metrics before updating indicators
      document.fonts.ready.then(() => {
        // Measure each track with the loaded font
        this._tracks.forEach((track) => this._moveIndicator(track, false));
      });
    }
  }

  static get defaults(): ToolbarOptions {
    return _defaults;
  }

  static init(el: HTMLElement, options?: Partial<ToolbarOptions>): Toolbar;
  static init(els: InitElements<MElement>, options?: Partial<ToolbarOptions>): Toolbar[];
  static init(
    els: HTMLElement | InitElements<MElement>,
    options: Partial<ToolbarOptions> = {}
  ): Toolbar | Toolbar[] {
    return super.init(els, options, Toolbar);
  }

  static getInstance(el: HTMLElement): Toolbar {
    // Prepare result
    const result = (el as HTMLElement & { M_Toolbar?: Toolbar }).M_Toolbar;

    // Return result
    return result;
  }

  destroy() {
    // Release toolbar-specific listeners
    this._removeEventHandlers();

    // Dispose only search instances still owned by this toolbar
    for (const search of this._searchInputs) {
      // Preserve instances explicitly replaced by the application
      if (SearchInput.getInstance(search.el) === search) {
        // Restore the native input or original toolbar search markup
        search.destroy();
      }
    }

    // Release ownership references
    this._searchInputs = [];

    // Release the public toolbar instance
    this.el.M_Toolbar = undefined;
  }

  /**
   * Re-measure and reposition every track's sliding indicator - call this
   * after changing which .toolbar-track-item is active from your own code,
   * or after anything that could have changed the toolbar's layout/width.
   */
  updateIndicators() {
    this._tracks.forEach((track) => this._moveIndicator(track, true));
  }

  /** Initialize modern and legacy search markup through one implementation. */
  private _initSearchInputs(): void {
    // Collect fields that have not opted out of automatic initialization
    const inputs = this.el.querySelectorAll<HTMLInputElement>('input[data-search-input]:not(.no-autoinit), input.toolbar-search-input:not(.no-autoinit)');

    // Initialize only fields belonging to this toolbar
    for (const input of inputs) {
      // Keep nested toolbar ownership and explicit application instances intact
      if (input.closest('.toolbar') === this.el && !SearchInput.getInstance(input)) {
        // Track the shared component for teardown
        this._searchInputs.push(SearchInput.init(input, this.options.search));
      }
    }
  }

  _setupEventHandlers() {
    // React only to zoom controls owned by this toolbar
    this.el.addEventListener('click', this._handleZoom);

    // Listen for segmented track selection
    this.el.addEventListener('click', this._handleTrackClick);

    // Re-measure track indicators when layout changes
    window.addEventListener('resize', this._handleWindowResize);
  }

  _removeEventHandlers() {
    // Release native zoom controls
    this.el.removeEventListener('click', this._handleZoom);

    // Release segmented track selection
    this.el.removeEventListener('click', this._handleTrackClick);

    // Release viewport layout updates
    window.removeEventListener('resize', this._handleWindowResize);
  }

  /** Reset value for an explicitly enabled zoom group. */
  private _initialZoom?: number;

  /** Apply a percentage, respecting authored limits and keeping the value visible. */
  private _setZoom(requested: number, notify: boolean): void {
    // Default to the same bounds as the standard zoom example
    const min = Math.max(1, Number(this.el.dataset.zoomMin) || 50);

    // Ensure an inverted range cannot produce an invalid percentage
    const max = Math.max(min, Number(this.el.dataset.zoomMax) || 200);

    // Clamp the requested percentage
    const value = Math.max(min, Math.min(max, requested));

    // Record the current level for subsequent clicks
    this.el.dataset.zoom = String(value);

    // Update both a passive output and an optional reset button
    for (const label of this.el.querySelectorAll(':scope > output, :scope > button.toolbar-zoom-reset')) {
      // Render a stable percentage
      label.textContent = value + '%';
    }

    // Keep unavailable actions out of the tab order
    for (const button of this.el.querySelectorAll<HTMLButtonElement>(':scope > button.toolbar-zoom-out, :scope > button.toolbar-zoom-in')) {
      // Disable the matching boundary
      button.disabled = button.classList.contains('toolbar-zoom-out')
        ? value <= min
        : value >= max;
    }

    // Leave the actual canvas or document scaling to the host
    if (notify) {
      // Notify the application once per user action
      this.el.dispatchEvent(new CustomEvent('zoomchange', { bubbles: true, detail: { value } }));
    }
  }

  /** Route native zoom button clicks without intercepting nested groups. */
  private _handleZoom = (event: MouseEvent) => {
    // Resolve icons to their parent button
    const button = (event.target as Element).closest('button');

    // Keep existing application handlers in control unless explicitly enabled
    if (this._initialZoom && button?.parentElement === this.el && !button.disabled) {
      // Read the latest percentage
      const value = Number(this.el.dataset.zoom);

      // Use positive whole percentage steps
      const step = Math.max(1, Math.round(Number(this.el.dataset.zoomStep) || 10));

      // Apply the requested zoom action
      if (button.classList.contains('toolbar-zoom-in')) {
        // Enlarge the view
        this._setZoom(value + step, true);
      } else if (button.classList.contains('toolbar-zoom-out')) {
        // Reduce the view
        this._setZoom(value - step, true);
      } else if (button.classList.contains('toolbar-zoom-reset')) {
        // Restore the authored starting value
        this._setZoom(this._initialZoom, true);
      }
    }
  };

  _handleTrackClick = (e: MouseEvent) => {
    // Resolve the item and the nearest segmented control
    const item = (e.target as HTMLElement).closest<HTMLElement>('.toolbar-track-item');

    // Ignore clicks outside this toolbar's controls
    const track = item?.closest<HTMLElement>('.toolbar-track');

    // Preserve native disabled behavior and nested toolbars
    if (track && this._tracks.includes(track) && track.closest('.toolbar') === this.el && !item.matches(':disabled, [aria-disabled=true]')) {
      // Keep visual and accessible selection synchronized
      track.querySelectorAll<HTMLElement>('.toolbar-track-item').forEach((button) => {
        // Select the clicked item only
        button.classList.toggle('is-active', button === item);

        // Update opted-in toggle semantics
        if (button.hasAttribute('aria-pressed')) {
          // Expose the new state to assistive technology
          button.setAttribute('aria-pressed', String(button === item));
        }
      });

      // Animate the indicator to the selected item
      this._moveIndicator(track, true);
    }
  };

  _handleWindowResize = () => {
    this._tracks.forEach((track) => this._moveIndicator(track, false));
  };

  _moveIndicator(track: HTMLElement, animate: boolean) {
    const indicator = track.querySelector<HTMLElement>('.toolbar-track-indicator');
    const active = track.querySelector<HTMLElement>('.toolbar-track-item.is-active');
    if (!indicator || !active) return;

    if (!animate) indicator.style.transition = 'none';
    // No "- track.clientLeft" here: offsetLeft is already relative to the
    // offsetParent's padding edge, same origin as the indicator's own
    // `left: 0` (an absolutely positioned element's containing block is
    // its ancestor's padding box) - subtracting the border width again
    // was double-counting it, nudging the indicator a px too far left.
    indicator.style.transform = `translateX(${active.offsetLeft}px)`;
    indicator.style.width = `${active.offsetWidth}px`;
    track.classList.add('is-armed');
    if (!animate) {
      // Force layout so the transition-less move above actually applies
      // before re-enabling transitions on the next frame.
      void indicator.offsetWidth;
      requestAnimationFrame(() => {
        indicator.style.transition = '';
      });
    }
  }
}
