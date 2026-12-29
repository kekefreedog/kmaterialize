import { Carousel } from '../carousel/carousel';
import { Component, BaseOptions, InitElements, MElement } from '../../src/component';

export interface TabsOptions extends BaseOptions {
  /**
   * Transition duration in milliseconds.
   * @default 300
   */
  duration: number;
  /**
   * Callback for when a new tab content is shown.
   * @default null
   */
  onShow: (newContent: Element) => void;
  /**
   * Set to true to enable swipeable tabs.
   * This also uses the responsiveThreshold option.
   * @default false
   */
  swipeable: boolean;
  /**
   * The maximum width of the screen, in pixels,
   * where the swipeable functionality initializes.
   * @default infinity
   */
  responsiveThreshold: number;
}

const _defaults: TabsOptions = {
  duration: 300,
  onShow: null,
  swipeable: false,
  responsiveThreshold: Infinity // breakpoint for swipeable
};

export class Tabs extends Component<TabsOptions> {
  _tabLinks: NodeListOf<HTMLAnchorElement>;
  _index: number;
  _indicator: HTMLLIElement;
  _tabWidth: number;
  _tabsWidth: number;
  _tabsCarousel: Carousel;
  _activeTabLink: HTMLAnchorElement | null;
  _content: HTMLElement;

  /** Optional edge tabs occupy part of the scrollable strip. */
  private _frozenLeft: HTMLElement | null;
  private _frozenRight: HTMLElement | null;
  private _tabObserver?: ResizeObserver;

  constructor(el: HTMLElement, options: Partial<TabsOptions>) {
    super(el, options, Tabs);
    this.el['M_Tabs'] = this;

    this.options = {
      ...Tabs.defaults,
      ...options
    };

    this._tabLinks = this.el.querySelectorAll('li.tab > a');
    this._index = 0;
    this._setupActiveTabLink();
    // Empty/unfinished tab markup is a valid inert instance. Reinitialize after adding links.
    if (!this._activeTabLink) return;
    if (this.options.swipeable) {
      this._setupSwipeableTabs();
    } else {
      this._setupNormalTabs();
    }
    // Resolve the optional edge tabs before measuring the selected link
    this._frozenLeft = this.el.querySelector(':scope > .tab.tab-freeze-left');

    // Keep both edges independent
    this._frozenRight = this.el.querySelector(':scope > .tab.tab-freeze-right');

    // Setup tabs indicator after content to ensure accurate widths
    this._setTabsAndTabWidth();
    this._createIndicator();
    this._setupEventHandlers();
  }

  static get defaults(): TabsOptions {
    return _defaults;
  }

  /**
   * Initializes instance of Tabs.
   * @param el HTML element.
   * @param options Component options.
   */
  static init(el: HTMLElement, options?: Partial<TabsOptions>): Tabs;
  /**
   * Initializes instances of Tabs.
   * @param els HTML elements.
   * @param options Component options.
   */
  static init(els: InitElements<MElement>, options?: Partial<TabsOptions>): Tabs[];
  /**
   * Initializes instances of Tabs.
   * @param els HTML elements.
   * @param options Component options.
   */
  static init(
    els: HTMLElement | InitElements<MElement>,
    options: Partial<TabsOptions> = {}
  ): Tabs | Tabs[] {
    return super.init(els, options, Tabs);
  }

  static getInstance(el: HTMLElement): Tabs {
    return el['M_Tabs'];
  }

  destroy() {
    this._removeEventHandlers();
    this._indicator?.remove();
    if (this.options.swipeable) {
      if (this._tabsCarousel) this._teardownSwipeableTabs();
    } else {
      this._teardownNormalTabs();
    }
    this.el['M_Tabs'] = undefined;
  }

  /**
   * The index of tab that is currently shown.
   */
  get index() {
    return this._index;
  }

  _setupEventHandlers() {
    window.addEventListener('resize', this._handleWindowResize);
    this.el.addEventListener('click', this._handleTabClick);
    // Map vertical scrolling to the horizontal tab bar
    this.el.addEventListener('wheel', this._handleWheel);

    // Keep ordinary tab bars free of frozen-tab listeners
    if (this._frozenLeft || this._frozenRight) {
      // Follow a frozen selection while its siblings move
      this.el.addEventListener('scroll', this._handleFrozenScroll, { passive: true });

      // Reveal keyboard focus before it passes behind a frozen tab
      this.el.addEventListener('focusin', this._handleTabFocus);

      // Account for font loads and container resizes without a window resize
      if (typeof ResizeObserver !== 'undefined') {
        // Reuse the normal geometry update
        this._tabObserver = new ResizeObserver(this._handleWindowResize);

        // Watch the strip and its tab widths
        this._tabObserver.observe(this.el);

        // Track the labels that determine the selected tab's position
        this._tabLinks.forEach((link) => this._tabObserver.observe(link));
      }
    }
  }

  _removeEventHandlers() {
    window.removeEventListener('resize', this._handleWindowResize);
    this.el.removeEventListener('click', this._handleTabClick);

    // Release scroll and focus listeners before reinitialization
    this.el.removeEventListener('wheel', this._handleWheel);

    // Stop following a frozen selection
    this.el.removeEventListener('scroll', this._handleFrozenScroll);

    // Stop revealing focused links
    this.el.removeEventListener('focusin', this._handleTabFocus);

    // Release observed elements
    this._tabObserver?.disconnect();
  }

  /** Keep native trackpad scrolling and support a vertical mouse wheel. */
  private _handleWheel = (event: WheelEvent) => {
    // Let the browser handle horizontal gestures, zoom and strips that already fit
    if (
      !event.ctrlKey &&
      !event.defaultPrevented &&
      Math.abs(event.deltaY) > Math.abs(event.deltaX) &&
      this.el.scrollWidth > this.el.clientWidth
    ) {
      // Keep the surrounding page still
      event.preventDefault();

      // Scroll the strip once per event
      this.el.scrollLeft += event.deltaY;
    }
  };

  /** Keep the selected tab visible when the strip changes width. */
  _handleWindowResize = () => {
    // Skip empty or retired tab bars
    if (this._activeTabLink && this._indicator) {
      // Refresh the available width
      this._setTabsAndTabWidth();

      // Ignore hidden containers until they have a layout
      if (this._tabWidth && this._tabsWidth) {
        // Align the indicator with the new geometry
        this._positionIndicator();
      }
    }
  };

  /** Keep the native underline on a stationary edge while the strip scrolls. */
  private _handleFrozenScroll = () => {
    // Identify the selected list item
    const tab = this._activeTabLink?.parentElement;

    // Normal tabs and their indicator already scroll together
    if (tab && (tab === this._frozenLeft || tab === this._frozenRight)) {
      // Follow the scroll without replaying the tab transition
      this._indicator.style.transition = 'none';

      // Recalculate the sticky item's offset inside the strip
      this._positionIndicator();
    }
  };

  /** Reveal keyboard focus even before the user activates the link. */
  private _handleTabFocus = (event: FocusEvent) => {
    // Limit this behavior to the bar's own tab links
    if (event.target instanceof HTMLAnchorElement && event.target.parentElement?.parentElement === this.el) {
      // Scroll only this strip
      this._revealTab(event.target);
    }
  };

  /** Scroll the minimum distance needed to clear both frozen edges. */
  private _revealTab(link: HTMLAnchorElement) {
    // Leave pinned links and non-overflowing bars in place
    if (link.parentElement !== this._frozenLeft && link.parentElement !== this._frozenRight &&
        this.el.scrollWidth > this.el.clientWidth) {
      // Measure the visible region between the two optional edges
      const strip = this.el.getBoundingClientRect();

      // Exclude the left tab
      const left = this._frozenLeft?.getBoundingClientRect().right ?? strip.left;

      // Exclude the right tab
      const right = this._frozenRight?.getBoundingClientRect().left ?? strip.right;

      // Locate the link using the same coordinate system
      const bounds = link.getBoundingClientRect();

      // Reveal the leading edge of labels wider than the available space
      if (bounds.left < left || bounds.width > right - left) {
        // Align the left edge
        this.el.scrollLeft += bounds.left - left;
      } else if (bounds.right > right) {
        // Reveal the trailing edge
        this.el.scrollLeft += bounds.right - right;
      }
    }
  }

  _handleTabClick = (e: MouseEvent) => {
    let tabLink = e.target as HTMLAnchorElement;

    if (!tabLink) return;
    let tab = tabLink.parentElement;
    while (tab && !tab.classList.contains('tab')) {
      tabLink = tabLink.parentElement as HTMLAnchorElement;
      tab = tab.parentElement;
    }

    // Handle click on tab link only
    if (!tabLink || !tab || !tab.classList.contains('tab')) return;
    // is disabled?
    if (tab.classList.contains('disabled')) {
      e.preventDefault();
      return;
    }
    // Act as regular link if target attribute is specified.
    if (tabLink.hasAttribute('target')) return;
    // Make the old tab inactive.
    this._activeTabLink.classList.remove('active');
    const _oldContent = this._content;
    // Update the variables with the new link and content

    this._activeTabLink = tabLink;
    if (tabLink.hash) this._content = document.querySelector(tabLink.hash);
    this._tabLinks = this.el.querySelectorAll('li.tab > a');
    // Make the tab active
    this._activeTabLink.classList.add('active');
    const prevIndex = this._index;
    this._index = Math.max(Array.from(this._tabLinks).indexOf(tabLink), 0);

    // Swap content
    if (this.options.swipeable) {
      if (this._tabsCarousel) {
        this._tabsCarousel.set(this._index, () => {
          if (typeof this.options.onShow === 'function')
            this.options.onShow.call(this, this._content);
        });
      }
    } else {
      if (this._content) {
        this._content.style.display = 'block';
        this._content.classList.add('active');
        if (typeof this.options.onShow === 'function')
          this.options.onShow.call(this, this._content);
        if (_oldContent && _oldContent !== this._content) {
          _oldContent.style.display = 'none';
          _oldContent.classList.remove('active');
        }
      }
    }
    // Update widths after content is swapped (scrollbar bugfix)
    this._setTabsAndTabWidth();
    this._animateIndicator(prevIndex);
    e.preventDefault();
  };

  _createIndicator() {
    const indicator = document.createElement('li');
    indicator.classList.add('indicator');
    this.el.appendChild(indicator);
    this._indicator = indicator;
    this._positionIndicator();
  }

  _setupActiveTabLink() {
    // If the location.hash matches one of the links, use that as the active tab.
    this._activeTabLink = Array.from(this._tabLinks).find(
      (a: HTMLAnchorElement) => a.getAttribute('href') === location.hash
    );
    // If no match is found, use the first link or any with class 'active' as the initial active tab.
    if (!this._activeTabLink) {
      let activeTabLink = this.el.querySelector('li.tab a.active');
      if (!activeTabLink) {
        activeTabLink = this.el.querySelector('li.tab a');
      }
      this._activeTabLink = activeTabLink as HTMLAnchorElement;
    }
    if (!this._activeTabLink) {
      this._index = -1;
      return;
    }
    Array.from(this._tabLinks).forEach((a: HTMLAnchorElement) => a.classList.remove('active'));
    this._activeTabLink.classList.add('active');

    this._index = Math.max(Array.from(this._tabLinks).indexOf(this._activeTabLink), 0);
    if (this._activeTabLink && this._activeTabLink.hash) {
      this._content = document.querySelector(this._activeTabLink.hash);
      if (this._content) this._content.classList.add('active');
    }
  }

  _setupSwipeableTabs() {
    // Change swipeable according to responsive threshold
    if (window.innerWidth > this.options.responsiveThreshold) this.options.swipeable = false;

    const tabsContent = [];
    this._tabLinks.forEach((a) => {
      if (a.hash) {
        const currContent = document.querySelector(a.hash);
        currContent.classList.add('carousel-item');
        tabsContent.push(currContent);
      }
    });

    // Create Carousel-Wrapper around Tab-Contents
    const tabsWrapper = document.createElement('div');
    tabsWrapper.classList.add('tabs-content', 'carousel', 'carousel-slider');

    // Wrap around
    tabsContent[0].parentElement.insertBefore(tabsWrapper, tabsContent[0]);
    tabsContent.forEach((tabContent) => {
      tabsWrapper.appendChild(tabContent);
      tabContent.style.display = '';
    });

    // Keep active tab index to set initial carousel slide
    const tab = this._activeTabLink.parentElement;
    const activeTabIndex = Array.from(tab.parentNode.children).indexOf(tab);

    this._tabsCarousel = Carousel.init(tabsWrapper, {
      fullWidth: true,
      noWrap: true,
      onCycleTo: (item) => {
        const prevIndex = this._index;
        this._index = Array.from(item.parentNode.children).indexOf(item);
        this._activeTabLink.classList.remove('active');
        this._activeTabLink = Array.from(this._tabLinks)[this._index];
        this._activeTabLink.classList.add('active');
        this._animateIndicator(prevIndex);
        if (typeof this.options.onShow === 'function')
          this.options.onShow.call(this, this._content);
      }
    });
    // Set initial carousel slide to active tab
    this._tabsCarousel.set(activeTabIndex);
  }

  _teardownSwipeableTabs() {
    const tabsWrapper = this._tabsCarousel.el;
    this._tabsCarousel.destroy();
    // Unwrap
    tabsWrapper.append(tabsWrapper.parentElement);
    tabsWrapper.remove();
  }

  _setupNormalTabs() {
    // Hide Tabs Content
    Array.from(this._tabLinks).forEach((a) => {
      if (a === this._activeTabLink) return;
      if ((<HTMLAnchorElement>a).hash) {
        const currContent = document.querySelector((<HTMLAnchorElement>a).hash);
        if (currContent) (<HTMLElement>currContent).style.display = 'none';
      }
    });
  }

  _teardownNormalTabs() {
    // show Tabs Content
    this._tabLinks.forEach((a) => {
      if (a.hash) {
        const currContent = document.querySelector(a.hash) as HTMLElement;
        if (currContent) currContent.style.display = '';
      }
    });
  }

  _setTabsAndTabWidth() {
    this._tabsWidth = this.el.getBoundingClientRect().width;
    this._tabWidth = Math.max(this._tabsWidth, this.el.scrollWidth) / this._tabLinks.length;

    // Reveal restored or programmatically selected tabs between frozen edges
    if ((this._frozenLeft || this._frozenRight) && this._activeTabLink) {
      // Keep the selected tab reachable
      this._revealTab(this._activeTabLink);
    }
  }

  /** Sticky list items become the offset parent of their links. */
  private _positionIndicator() {
    // Resolve the active link's tab
    const tab = this._activeTabLink.parentElement;

    // Measure the sticky item itself to obtain its position relative to the strip
    const target = tab === this._frozenLeft || tab === this._frozenRight ? tab : this._activeTabLink;

    // Align the native indicator's leading edge
    this._indicator.style.left = this._calcLeftPos(target) + 'px';

    // Preserve the measured width for variable-length labels
    this._indicator.style.right = this._calcRightPos(target) + 'px';
  }

  _calcRightPos(el: HTMLElement) {
    return Math.ceil(this._tabsWidth - el.offsetLeft - el.getBoundingClientRect().width);
  }

  _calcLeftPos(el: HTMLElement) {
    return Math.floor(el.offsetLeft);
  }

  /**
   * Recalculate tab indicator position. This is useful when
   * the indicator position is not correct.
   */
  updateTabIndicator() {
    if (!this._activeTabLink || !this._indicator) return;
    this._setTabsAndTabWidth();
    this._animateIndicator(this._index);
  }

  _animateIndicator(prevIndex: number) {
    let leftDelay = 0,
      rightDelay = 0;

    const isMovingLeftOrStaying = this._index - prevIndex >= 0;
    if (isMovingLeftOrStaying) leftDelay = 90;
    else rightDelay = 90;

    // in v1: easeOutQuad
    this._indicator.style.transition = `
      left ${this.options.duration}ms ease-out ${leftDelay}ms,
      right ${this.options.duration}ms ease-out ${rightDelay}ms`;

    this._positionIndicator();
  }

  /**
   * Show tab content that corresponds to the tab with the id.
   * @param tabId The id of the tab that you want to switch to.
   */
  select(tabId: string) {
    const tab = Array.from(this._tabLinks).find(
      (a: HTMLAnchorElement) => a.getAttribute('href') === '#' + tabId
    );
    if (tab) (<HTMLAnchorElement>tab).click();
  }
}
