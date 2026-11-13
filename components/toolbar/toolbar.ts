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
    // Listen for segmented track selection
    this.el.addEventListener('click', this._handleTrackClick);

    // Re-measure track indicators when layout changes
    window.addEventListener('resize', this._handleWindowResize);
  }

  _removeEventHandlers() {
    // Release segmented track selection
    this.el.removeEventListener('click', this._handleTrackClick);

    // Release viewport layout updates
    window.removeEventListener('resize', this._handleWindowResize);
  }

  _handleTrackClick = (e: MouseEvent) => {
    const item = (e.target as HTMLElement).closest('.toolbar-track-item') as HTMLElement;
    if (!item) return;
    const track = item.closest('.toolbar-track') as HTMLElement;
    if (!track || !this._tracks.includes(track)) return;

    track.querySelectorAll('.toolbar-track-item.is-active').forEach((el) => el.classList.remove('is-active'));
    item.classList.add('is-active');
    this._moveIndicator(track, true);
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
