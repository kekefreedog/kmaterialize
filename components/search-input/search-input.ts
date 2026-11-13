/**
 * Search Input
 *
 * Reusable Studio Resource search field with application-owned matching.
 * @package kmaterialize
 */

/** Dependencies */
import { Component, BaseOptions, InitElements, MElement } from "../../src/component";

/** Default presentation and matching behavior. */
const _defaults:SearchInputOptions = {
    icon: "search",
    iconRight: null,
    clearable: true,
    clearIcon: "close",
    clearLabel: "Clear search",
    fullWidth: false,
    expandable: false,
    expandLabel: "Open search",
    showMatches: true,
    matchSingular: "match",
    matchPlural: "matches",
    formatMatches: null,
    getMatches: null,
    onError: null,
};

/** Enhance a native input without taking ownership of application filtering. */
export class SearchInput extends Component<SearchInputOptions> {

    /** Original input used for labels, events and form submission. */
    declare el:SearchInputElement;

    /** Completion of the most recently requested search. */
    ready:Promise<void>;

    /** Generated control wrapper. */
    wrapper:HTMLElement;

    /** Optional accessible expansion button. */
    private _toggle:HTMLButtonElement|null = null;

    /** Legacy toolbar container retained across initialization. */
    private _legacyWrapper:HTMLElement|null;

    /** Original classes on an adopted toolbar container. */
    private _legacyWrapperClass:string|null;

    /** Authored legacy toggle reused by the shared search implementation. */
    private _legacyToggle:HTMLButtonElement|null;

    /** Original toggle attributes and child nodes restored on disposal. */
    private _toggleAttributes = new Map<string, string|null>();

    /** Original toggle children, including attached application listeners. */
    private _toggleChildren:Node[] = [];

    /** Native focus attributes temporarily changed by collapsed mode. */
    private _inputAttributes = new Map<string, string|null>();

    /** Original input identifier when expansion needs to generate one. */
    private _originalInputId:string|null;

    /** Identifier generated for aria-controls, if needed. */
    private _generatedInputId:string|null = null;

    /** Markup created by this instance, excluding any adopted toggle. */
    private _generatedNodes:HTMLElement[] = [];

    /** Generated clear action. */
    private _clear:HTMLButtonElement;

    /** Accessible result feedback. */
    private _status:HTMLSpanElement;

    /** Listener lifetime. */
    private _listeners = new AbortController();

    /** Disabled and readonly state observer. */
    private _observer:MutationObserver;

    /** Classes added by this instance. */
    private _addedClasses:string[];

    /** Current request generation. */
    private _request = 0;

    /** Last searched native input value. */
    private _query = "";

    /** Composition state for IME input. */
    private _composing = false;

    /** Prevent pending work from touching a destroyed control. */
    private _destroyed = false;

    /** Deferred native form reset synchronization. */
    private _resetTimer:ReturnType<typeof setTimeout>;

    /** Unique status identifiers, including inputs without an ID. */
    private static _nextId = 0;

    /** Build the control around the supplied input. */
    constructor(el:HTMLInputElement, options:Partial<SearchInputOptions> = {}) {

        // Initialize the component and dispose an earlier instance
        super(el, options, SearchInput);

        // Store the public instance
        this.el.M_SearchInput = this;

        // Recognize the existing toolbar search presentation
        this._legacyWrapper = this.el.parentElement?.matches(".toolbar-search") ? this.el.parentElement : null;

        // Preserve an adopted container's original class attribute
        this._legacyWrapperClass = this._legacyWrapper?.getAttribute("class") ?? null;

        // Reuse the original native toggle and its application listeners
        this._legacyToggle = this._legacyWrapper?.querySelector<HTMLButtonElement>("button.toolbar-search-toggle") ?? null;

        // Preserve the legacy icon when no replacement is configured
        const legacyIcon = this._legacyToggle?.querySelector(".material-icons")?.textContent?.trim();

        // Apply legacy defaults, then markup, then explicit JavaScript options
        this.options = {
            ...SearchInput.defaults,
            ...(this._legacyWrapper ? { expandable: true, icon: legacyIcon || "search" } : {}),
            ...this._readDataOptions(),
            ...options,
        };

        // Create the rounded field wrapper
        this.wrapper = this._legacyWrapper || document.createElement("div");

        // Apply the reusable layout class
        this.wrapper.classList.add("search-input");

        // Enable the shared expandable presentation when requested
        this.wrapper.classList.toggle("search-input-expandable", this.options.expandable);

        // Recognize responsive column and offset classes without copying unrelated input classes
        const gridClass = /^(?:col|(?:s|m|l|xl)(?:[1-9]|1[0-2])|offset-(?:s|m|l|xl)(?:[1-9]|1[0-2]))$/;

        // Preserve the grid placement when an input itself is a row child
        const gridClasses = Array.from(this.el.classList).filter(name => gridClass.test(name));

        // Apply layout classes to the generated outer field
        this.wrapper.classList.add(...gridClasses);

        // Detect an existing column container before moving the input
        const inColumn = Array.from(this.el.parentElement?.classList || []).some(name => gridClass.test(name));

        // Fill grid columns automatically and allow full width in any other parent
        this.wrapper.classList.toggle("search-input-full-width", this.options.fullWidth || inColumn || gridClasses.length > 0);

        // Place the wrapper in the input's original position
        if(!this._legacyWrapper){

            // Insert a generated container beside the original input
            this.el.before(this.wrapper);

        }

        // Retain the original input node and its existing listeners
        if(!this._legacyWrapper){

            // Move only inputs that do not already belong to an adopted container
            this.wrapper.append(this.el);

        }

        // Remember only classes introduced by this component
        this._addedClasses = ["browser-default", "search-input-field"].filter(name => !this.el.classList.contains(name));

        // Prevent ordinary floating-label styles from overriding the pill
        this.el.classList.add(...this._addedClasses);

        // Create or adopt an accessible expansion control
        if(this.options.expandable || this._legacyToggle){

            // Configure the search action and its restoration state
            this._setupToggle();

        }else if(this.options.icon){

            // Create the optional decorative leading icon
            const icon = this._createIcon(this.options.icon);

            // Place the decorative icon before the field
            this.wrapper.prepend(icon);

            // Track generated markup for disposal
            this._generatedNodes.push(icon);

        }

        // Create the clear action
        this._clear = document.createElement("button");

        // Keep clearing from submitting an enclosing form
        this._clear.type = "button";

        // Apply the clear action style
        this._clear.className = "search-input-clear";

        // Name the action for assistive technology
        this._clear.setAttribute("aria-label", this.options.clearLabel);

        // Add the decorative clear glyph
        this._clear.append(this._createIcon(this.options.clearIcon));

        // Create the live result counter
        this._status = document.createElement("span");

        // Apply the result counter style
        this._status.className = "search-input-status";

        // Allocate a unique description target
        this._status.id = `search-input-status-${++SearchInput._nextId}`;

        // Announce the whole result count without interrupting typing
        this._status.setAttribute("role", "status");

        // Use polite announcements
        this._status.setAttribute("aria-live", "polite");

        // Announce the count together with its label
        this._status.setAttribute("aria-atomic", "true");

        // Preserve any existing help text association
        this.el.setAttribute("aria-describedby", [this.el.getAttribute("aria-describedby"), this._status.id].filter(Boolean).join(" "));

        // Append the trailing controls
        this.wrapper.append(this._clear, this._status);

        // Track generated trailing controls for disposal
        this._generatedNodes.push(this._clear, this._status);

        // Add an optional trailing Material icon
        if(this.options.iconRight){

            // Create the optional trailing glyph
            const icon = this._createIcon(this.options.iconRight);

            // Keep the right icon after the result count
            this.wrapper.append(icon);

            // Track the generated trailing icon
            this._generatedNodes.push(icon);

        }

        // Share one lifetime for component event listeners
        const listenerOptions = { signal: this._listeners.signal };

        // Search while the user types
        this.el.addEventListener("input", this._handleInput, listenerOptions);

        // Support native search cancellation without repeating the same query
        this.el.addEventListener("search", this._handleInput, listenerOptions);

        // Support the Escape shortcut
        this.wrapper.addEventListener("keydown", this._handleKeydown, listenerOptions);

        // Suspend matching during IME composition
        this.el.addEventListener("compositionstart", this._handleCompositionStart, listenerOptions);

        // Match the completed IME value
        this.el.addEventListener("compositionend", this._handleCompositionEnd, listenerOptions);

        // Clear and restore input focus
        this._clear.addEventListener("click", this._handleClear, listenerOptions);

        // Expand and focus from a native button activation
        this._toggle?.addEventListener("click", this._handleExpand, listenerOptions);

        // Expand when applications focus the original native input
        this.wrapper.addEventListener("focusin", this._handleFocusIn, listenerOptions);

        // Collapse empty searches only when focus leaves the entire control
        this.wrapper.addEventListener("focusout", this._handleFocusOut, listenerOptions);

        // Follow native form resets after the browser restores default values
        this.el.form?.addEventListener("reset", this._handleReset, listenerOptions);

        // Watch disabled and readonly changes
        this._observer = new MutationObserver(() => this._syncControls());

        // Observe direct state attributes
        this._observer.observe(this.el, { attributes: true, attributeFilter: ["disabled", "readonly"] });

        // Observe disabled fieldsets containing the input
        for(let parent = this.el.parentElement; parent; parent = parent.parentElement){

            // Follow inherited native disabled state
            if(parent instanceof HTMLFieldSetElement){

                // Synchronize the clear action when its fieldset changes
                this._observer.observe(parent, { attributes: true, attributeFilter: ["disabled"] });

            }

        }

        // Evaluate a prefilled field and initialize visibility
        this.ready = this.refresh();

    }

    /** Read default options. */
    static get defaults():SearchInputOptions {

        // Prepare result
        const result = _defaults;

        // Return result
        return result;

    }

    /** Initialize one input. */
    static init(el:HTMLInputElement, options?:Partial<SearchInputOptions>):SearchInput;

    /** Initialize a collection of inputs. */
    static init(els:InitElements<HTMLInputElement|MElement>, options?:Partial<SearchInputOptions>):SearchInput[];

    /** Initialize the supplied input or collection. */
    static init(els:HTMLInputElement|InitElements<HTMLInputElement|MElement>, options:Partial<SearchInputOptions> = {}):SearchInput|SearchInput[] {

        // Prepare result
        const result = super.init(els, options, SearchInput);

        // Return result
        return result;

    }

    /** Retrieve an input's current instance. */
    static getInstance(el:HTMLInputElement):SearchInput {

        // Prepare result
        const result = (el as SearchInputElement).M_SearchInput;

        // Return result
        return result;

    }

    /** Report whether the native input is currently presented. */
    get isExpanded():boolean {

        // Prepare result
        const result = !this.options.expandable || this.wrapper.classList.contains("is-expanded");

        // Return result
        return result;

    }

    /** Reveal the field and move keyboard focus into it. */
    expand():void {

        // Respect native disabled state and component lifetime
        if(!this._destroyed && !this.el.matches(":disabled")){

            // Reveal editable or readonly search text
            this._setExpanded(true);

            // Continue the search workflow in the native field
            this.el.focus();

        }

    }

    /** Collapse an empty expandable field, retaining the accessible toggle. */
    collapse():void {

        // Keep active queries visible until the application or user clears them
        if(!this._destroyed && this.options.expandable && !this.el.value){

            // Keep focus on a visible control when collapsing from inside the field
            if(this.wrapper.contains(document.activeElement)){

                // Return keyboard focus to the expansion button
                this._toggle?.focus();

            }

            // Present only the search action
            this._setExpanded(false);

        }

    }

    /** Read the native input value. */
    getValue():string {

        // Prepare result
        const result = this.el.value;

        // Return result
        return result;

    }

    /** Set a value and optionally emit bubbling input/change events. */
    setValue(value:string, emit = false):void {

        // Ignore work after disposal
        if(!this._destroyed){

            // Update the native form value
            this.el.value = value;

            // Refresh matching and control visibility
            this.ready = this.refresh();

            // Notify application listeners when requested
            if(emit){

                // Emit a native editing notification
                this.el.dispatchEvent(new Event("input", { bubbles: true }));

                // Emit a committed change notification
                this.el.dispatchEvent(new Event("change", { bubbles: true }));

            }

        }

    }

    /** Clear editable fields and preserve the user's keyboard workflow. */
    clear():void {

        // Respect native disabled and readonly state
        if(!this._destroyed && !this.el.matches(":disabled") && !this.el.readOnly){

            // Restore the unfiltered application state and emit change events
            this.setValue("", true);

            // Return focus to the search field
            this.el.focus();

        }

    }

    /** Recompute results after the query or application data changes. */
    async refresh():Promise<void> {

        // Ignore work after disposal
        if(!this._destroyed){

            // Invalidate results from every earlier request
            const request = ++this._request;

            // Remember the raw value to deduplicate native search events
            this._query = this.el.value;

            // Normalize surrounding whitespace for application matching
            const query = this._query.trim();

            // Synchronize the clear action before waiting for results
            this._syncControls();

            // Remove stale feedback while a new result is pending
            this._status.textContent = "";

            // Keep application failures out of unhandled event promises
            try{

                // Request the application's count, including an empty query to reset filtering
                const count = await this.options.getMatches?.(query, this);

                // Apply only the latest result for the currently displayed value
                if(!this._destroyed && request === this._request && this.el.value === this._query && query && this.options.showMatches && count != null){

                    // Reject invalid counts instead of displaying misleading feedback
                    if(!Number.isInteger(count) || count < 0){

                        // Report the callback contract violation
                        throw new RangeError("SearchInput.getMatches must return a non-negative integer or null.");

                    }

                    // Render plain text with a custom formatter or singular/plural labels
                    this._status.textContent = this.options.formatMatches
                        ? this.options.formatMatches(count, query, this)
                        : `${count} ${count === 1 ? this.options.matchSingular : this.options.matchPlural}`;

                }

            }catch(error){

                // Ignore failures from superseded requests
                if(!this._destroyed && request === this._request){

                    // Notify application error handling
                    this.options.onError?.(error, query, this);

                }

            }

        }

    }

    /** Remove generated controls and release listeners and pending work. */
    destroy():void {

        // Dispose each instance only once
        if(!this._destroyed){

            // Prevent delayed searches from changing the DOM
            this._destroyed = true;

            // Invalidate outstanding results
            this._request++;

            // Release every registered event listener
            this._listeners.abort();

            // Stop observing native state changes
            this._observer.disconnect();

            // Cancel a pending form reset update
            clearTimeout(this._resetTimer);

            // Preserve descriptions added by the application
            const descriptions = (this.el.getAttribute("aria-describedby") || "").split(/\s+/).filter(id => id && id !== this._status.id);

            // Restore remaining description references
            if(descriptions.length){

                // Retain existing help text
                this.el.setAttribute("aria-describedby", descriptions.join(" "));

            }else{

                // Remove the generated description attribute
                this.el.removeAttribute("aria-describedby");

            }

            // Remove only classes owned by this instance
            this.el.classList.remove(...this._addedClasses);

            // Restore native accessibility and keyboard attributes
            for(const name of this._inputAttributes.keys()){

                // Undo collapsed-state overrides
                this._restoreInputAttribute(name);

            }

            // Remove an automatically assigned ID unless the application replaced it
            if(this._generatedInputId && this.el.id === this._generatedInputId){

                // Restore an originally absent or empty identifier
                if(this._originalInputId === null){

                    // Remove the generated attribute
                    this.el.removeAttribute("id");

                }else{

                    // Restore the authored identifier
                    this.el.setAttribute("id", this._originalInputId);

                }

            }

            // Remove only generated markup from adopted or new containers
            for(const node of this._generatedNodes){

                // Release this instance's generated node
                node.remove();

            }

            // Restore an adopted button's original contents and attributes
            if(this._legacyToggle){

                // Restore the original child nodes without losing their listeners
                this._legacyToggle.replaceChildren(...this._toggleChildren);

                // Restore each attribute owned by this component
                for(const [name, value] of this._toggleAttributes){

                    // Restore present or originally absent attributes
                    if(value === null){

                        // Remove a generated toggle attribute
                        this._legacyToggle.removeAttribute(name);

                    }else{

                        // Restore the authored toggle attribute
                        this._legacyToggle.setAttribute(name, value);

                    }

                }

            }

            // Restore the original input position when still inside the wrapper
            if(!this._legacyWrapper && this.el.parentElement === this.wrapper){

                // Move the input before the wrapper if mounted
                this.wrapper.before(this.el);

                // Detach an input initialized without a parent
                if(this.el.parentElement === this.wrapper){

                    // Release the detached input from generated markup
                    this.el.remove();

                }

            }

            // Restore an adopted container or remove the generated one
            if(this._legacyWrapper){

                // Restore the original toolbar presentation classes
                this.wrapper.setAttribute("class", this._legacyWrapperClass || "");

            }else{

                // Remove the generated wrapper
                this.wrapper.remove();

            }

            // Release the public instance reference
            this.el.M_SearchInput = undefined;

        }

    }

    /** Read declarative presentation options without evaluating callbacks from HTML. */
    private _readDataOptions():Partial<SearchInputOptions> {

        // Prepare result
        const result:Partial<SearchInputOptions> = {};

        // Read nullable leading and trailing icons
        for(const [option, attribute] of [["icon", "data-search-icon"], ["iconRight", "data-search-icon-right"]] as const){

            // Read the exact authored icon value
            const value = this.el.getAttribute(attribute);

            // Preserve defaults when the attribute is absent
            if(value !== null){

                // Treat an empty icon name as a request to omit that icon
                result[option] = value.trim() || null;

            }

        }

        // Read text options, including deliberately empty labels
        for(const [option, attribute] of [
            ["clearIcon", "data-search-clear-icon"],
            ["clearLabel", "data-search-clear-label"],
            ["matchSingular", "data-search-match-singular"],
            ["matchPlural", "data-search-match-plural"],
            ["expandLabel", "data-search-expand-label"],
        ] as const){

            // Read the authored label or clear glyph
            const value = this.el.getAttribute(attribute);

            // Preserve defaults when the attribute is absent
            if(value !== null){

                // Keep custom text as plain strings
                result[option] = value;

            }

        }

        // Read opt-in and opt-out presentation switches
        for(const [option, attribute] of [
            ["clearable", "data-search-clearable"],
            ["showMatches", "data-search-show-matches"],
            ["fullWidth", "data-search-full-width"],
            ["expandable", "data-search-expandable"],
        ] as const){

            // Read the authored boolean value
            const value = this.el.getAttribute(attribute);

            // Preserve defaults when the attribute is absent
            if(value !== null){

                // Support bare attributes and explicit true or false values
                result[option] = value.trim().toLowerCase() !== "false";

            }

        }

        // Return result
        return result;

    }

    /** Configure a generated or adopted toggle and preserve authored state. */
    private _setupToggle():void {

        // Use the original native button when upgrading toolbar markup
        this._toggle = this._legacyToggle || document.createElement("button");

        // Preserve an adopted button's original DOM and attributes
        if(this._legacyToggle){

            // Keep the actual original child nodes
            this._toggleChildren = Array.from(this._toggle.childNodes);

            // Record attributes that the shared search implementation owns
            for(const name of ["class", "type", "aria-label", "aria-controls", "aria-expanded", "disabled"]){

                // Preserve each authored value or absence
                this._toggleAttributes.set(name, this._toggle.getAttribute(name));

            }

        }else{

            // Insert the generated search action before the input
            this.wrapper.prepend(this._toggle);

            // Track the generated toggle for disposal
            this._generatedNodes.push(this._toggle);

        }

        // Keep search activation from submitting an enclosing form
        this._toggle.type = "button";

        // Apply the common toggle styling
        this._toggle.classList.add("search-input-toggle");

        // Supply a configurable accessible action name
        this._toggle.setAttribute("aria-label", this.options.expandLabel);

        // Render the requested icon, keeping an opener when the decorative icon is omitted
        this._toggle.replaceChildren(this._createIcon(this.options.icon || "search"));

        // Remember the original identifier before generating an accessible target
        this._originalInputId = this.el.getAttribute("id");

        // Generate a target ID only when the native input has none
        if(!this.el.id){

            // Allocate a unique control identifier
            this._generatedInputId = `search-input-field-${++SearchInput._nextId}`;

            // Associate the native input with its opener
            this.el.id = this._generatedInputId;

        }

        // Link the opener to the native input
        this._toggle.setAttribute("aria-controls", this.el.id);

        // Snapshot focus attributes modified by collapsed mode
        if(this.options.expandable){

            // Record only the attributes changed during expansion
            for(const name of ["tabindex", "aria-hidden"]){

                // Preserve authored keyboard and accessibility behavior
                this._inputAttributes.set(name, this.el.getAttribute(name));

            }

        }

        // Reflect the always-open state when a legacy input opts out of expansion
        this._toggle.setAttribute("aria-expanded", String(!this.options.expandable));

    }

    /** Restore one native attribute after collapsed mode. */
    private _restoreInputAttribute(name:string):void {

        // Read the input's authored attribute
        const value = this._inputAttributes.get(name);

        // Restore an originally absent or present value
        if(value == null){

            // Remove the temporary attribute
            this.el.removeAttribute(name);

        }else{

            // Restore the authored attribute value
            this.el.setAttribute(name, value);

        }

    }

    /** Synchronize visual and accessible expansion state. */
    private _setExpanded(expanded:boolean):void {

        // Keep always-open controls independent of expansion state
        if(this.options.expandable){

            // Apply the expanded presentation
            this.wrapper.classList.toggle("is-expanded", expanded);

            // Expose the same state to assistive technology
            this._toggle?.setAttribute("aria-expanded", String(expanded));

            // Keep the collapsed field out of sequential focus and the accessibility tree
            if(expanded){

                // Restore the authored tab order
                this._restoreInputAttribute("tabindex");

                // Restore the authored accessibility visibility
                this._restoreInputAttribute("aria-hidden");

            }else{

                // Keep the collapsed opener as the keyboard entry point
                this.el.tabIndex = -1;

                // Hide the visually collapsed field from assistive technology
                this.el.setAttribute("aria-hidden", "true");

            }

        }

    }

    /** Create a decorative icon using text rather than HTML. */
    private _createIcon(name:string):HTMLElement {

        // Prepare result
        const result = document.createElement("i");

        // Apply Material icon styling
        result.className = "material-icons search-input-icon";

        // Exclude decorative text from the accessible name
        result.setAttribute("aria-hidden", "true");

        // Set the requested glyph safely
        result.textContent = name;

        // Return result
        return result;

    }

    /** Synchronize the clear button with native input state. */
    private _syncControls():void {

        // Hide the action when disabled by configuration or unnecessary
        this._clear.hidden = !this.options.clearable || !this.el.value;

        // Respect direct and inherited disabled state and readonly fields
        this._clear.disabled = this.el.matches(":disabled") || this.el.readOnly;

        // Reflect disabled state in the wrapper appearance
        this.wrapper.classList.toggle("is-disabled", this.el.matches(":disabled"));

        // Keep an expandable opener disabled with its native input
        if(this._toggle){

            // Respect direct and inherited disabled state
            this._toggle.disabled = this.el.matches(":disabled");

        }

        // Keep active or focused input text visible
        if(this.el.value || document.activeElement === this.el){

            // Reveal prefilled or programmatically updated queries
            this._setExpanded(true);

        }else if(!this.wrapper.contains(document.activeElement)){

            // Collapse empty searches when focus is elsewhere
            this._setExpanded(false);

        }

    }

    /** Match completed edits, including native cancellation. */
    private _handleInput = ():void => {

        // Wait for IME completion and ignore repeated native search events
        if(!this._composing && this.el.value !== this._query){

            // Track the latest result promise
            this.ready = this.refresh();

        }

    };

    /** Clear the field through its visible action. */
    private _handleClear = ():void => {

        // Run the shared clear behavior
        this.clear();

    };

    /** Open the search from its accessible native button. */
    private _handleExpand = ():void => {

        // Reveal and focus the native input
        this.expand();

    };

    /** Follow programmatic focus on the original native input. */
    private _handleFocusIn = (event:FocusEvent):void => {

        // Avoid reopening when Escape returns focus to the toggle
        if(event.target === this.el){

            // Reveal the focused native input
            this._setExpanded(true);

        }

    };

    /** Collapse empty searches after focus has moved outside the whole field. */
    private _handleFocusOut = ():void => {

        // Wait for the browser to assign the next focused element
        queueMicrotask(() => {

            // Ignore internal focus changes and disposed instances
            if(!this._destroyed && !this.el.value && !this.wrapper.contains(document.activeElement)){

                // Return to the compact search action
                this._setExpanded(false);

            }

        });

    };

    /** Clear with Escape and collapse expandable fields back to their opener. */
    private _handleKeydown = (event:KeyboardEvent):void => {

        // Leave composition and disabled fields untouched
        if(event.key === "Escape" && !event.isComposing && !this._composing && !this.el.matches(":disabled")){

            // Determine whether the query can be cleared
            const canClear = Boolean(this.el.value) && !this.el.readOnly;

            // Determine whether an empty expandable field can close
            const canCollapse = this.options.expandable && this.isExpanded && !this.el.value;

            // Consume Escape only when it performs a search action
            if(canClear || canCollapse){

                // Prevent native search cancellation from repeating the action
                event.preventDefault();

                // Keep parent popup shortcuts from closing the search workflow
                event.stopPropagation();

                // Reset editable queries through the shared clear behavior
                if(canClear){

                    // Clear the application filter and emit native editing events
                    this.clear();

                }

                // Collapse expandable inputs while always-open fields retain focus
                this.collapse();

            }

        }

    };

    /** Pause matching while composing a character. */
    private _handleCompositionStart = ():void => {

        // Mark the composition as active
        this._composing = true;

        // Invalidate a search started before composition
        this._request++;

        // Remove obsolete match feedback
        this._status.textContent = "";

    };

    /** Match the final composed value. */
    private _handleCompositionEnd = ():void => {

        // Resume ordinary input handling
        this._composing = false;

        // Recompute even if composition restored the previous value
        this.ready = this.refresh();

    };

    /** Follow the browser's default form reset action. */
    private _handleReset = (event:Event):void => {

        // Replace any previously queued reset update
        clearTimeout(this._resetTimer);

        // Wait until native default values have been restored
        this._resetTimer = setTimeout(() => {

            // Respect resets canceled by the application
            if(!event.defaultPrevented && !this._destroyed){

                // Recompute matches for the restored value
                this.ready = this.refresh();

            }

        }, 0);

    };

}

/** Native element carrying its component instance. */
type SearchInputElement = HTMLInputElement & { M_SearchInput?:SearchInput };

/** Configuration shared by standalone and toolbar search inputs. */
export interface SearchInputOptions extends BaseOptions {
    /** Leading Material icon name; null hides it. */
    icon:string|null;
    /** Trailing Material icon name; null hides it. */
    iconRight:string|null;
    /** Show the explicit clear button when the field has text. */
    clearable:boolean;
    /** Material icon name used by the clear action. */
    clearIcon:string;
    /** Accessible clear action label. */
    clearLabel:string;
    /** Fill the containing block; grid columns already use their available width. */
    fullWidth:boolean;
    /** Collapse empty unfocused fields to an accessible search button. */
    expandable:boolean;
    /** Accessible name of the expansion button. */
    expandLabel:string;
    /** Display the returned count for nonempty queries. */
    showMatches:boolean;
    /** Label used for exactly one match. */
    matchSingular:string;
    /** Label used for zero or multiple matches. */
    matchPlural:string;
    /** Optional plain-text formatter, overriding both count labels. */
    formatMatches:((count:number, query:string, instance:SearchInput) => string)|null;
    /** Filter or highlight application data and return its count; null hides feedback. */
    getMatches:((query:string, instance:SearchInput) => number|null|Promise<number|null>)|null;
    /** Handle a failure from the current matching request or formatter. */
    onError:((error:unknown, query:string, instance:SearchInput) => void)|null;
}
