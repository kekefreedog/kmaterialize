/** Search Input browser regression coverage. */
// Exercise public behavior against native browser events and forms
describe("SearchInput", () => {

    // Track the mounted fixture
    let fixture;

    // Track the native input
    let input;

    // Create an isolated native form for each example
    beforeEach(() => {

        // Create the form
        fixture = document.createElement("form");

        // Include an existing description and unrelated class
        fixture.innerHTML = '<span id="search-help">Artist name</span><input type="search" data-search-input class="existing" name="artist" aria-label="Artist" aria-describedby="search-help">';

        // Mount the fixture for focus and computed-style checks
        document.body.append(fixture);

        // Read the native input
        input = fixture.querySelector("input");

    });

    // Dispose the fixture and pending callbacks
    afterEach(() => {

        // Destroy remaining search instances
        fixture.querySelectorAll("input").forEach(element => M.SearchInput.getInstance(element)?.destroy());

        // Remove the fixture
        fixture.remove();

    });

    // Check zero, singular and plural counts and quiet empty queries
    it("renders custom labels and both icons while preserving native form identity", async () => {

        // Initialize a deterministic match provider
        const search = M.SearchInput.init(input, {
            icon: "person_search", iconRight: "filter_alt", matchSingular: "artist", matchPlural: "artists",
            getMatches: query => query === "Ada" ? 1 : query === "none" ? 0 : 2
        });

        // Wait for initial feedback
        await search.ready;

        // Keep empty queries visually quiet
        expect(search.wrapper.querySelector('[role="status"]').textContent).toBe("");

        // Read the leading icon
        expect(search.wrapper.firstElementChild.textContent).toBe("person_search");

        // Read the trailing icon
        expect(search.wrapper.lastElementChild.textContent).toBe("filter_alt");

        // Search for exactly one match
        search.setValue(" Ada ");

        // Wait for the count
        await search.ready;

        // Render the singular label
        expect(search.wrapper.querySelector('[role="status"]').textContent).toBe("1 artist");

        // Preserve the untrimmed native form value
        expect(new FormData(fixture).get("artist")).toBe(" Ada ");

        // Search for no matches
        search.setValue("none");

        // Wait for zero feedback
        await search.ready;

        // Render zero as plural
        expect(search.wrapper.querySelector('[role="status"]').textContent).toBe("0 artists");

        // Search for multiple matches
        search.setValue("Lighting");

        // Wait for plural feedback
        await search.ready;

        // Render multiple results
        expect(search.wrapper.querySelector('[role="status"]').textContent).toBe("2 artists");

        // Preserve existing descriptions
        expect(input.getAttribute("aria-describedby")).toContain("search-help");

    });

    // Check the public clear action and keyboard integration
    it("clears with the button and Escape, emits events and retains focus", async () => {

        // Observe application filtering
        const getMatches = jasmine.createSpy("getMatches").and.returnValue(1);

        // Initialize the field
        const search = M.SearchInput.init(input, { getMatches });

        // Observe native edit notifications
        const edited = jasmine.createSpy("edited");

        // Observe committed notifications
        const changed = jasmine.createSpy("changed");

        // Register a bubbling input listener
        fixture.addEventListener("input", edited);

        // Register a bubbling change listener
        fixture.addEventListener("change", changed);

        // Enter a query
        search.setValue("Ada");

        // Wait for results
        await search.ready;

        // Activate the generated action
        search.wrapper.querySelector("button").click();

        // Wait for the reset callback
        await search.ready;

        // Clear the native value
        expect(input.value).toBe("");

        // Restore application filtering
        expect(getMatches).toHaveBeenCalledWith("", search);

        // Notify input listeners once
        expect(edited).toHaveBeenCalledTimes(1);

        // Notify change listeners once
        expect(changed).toHaveBeenCalledTimes(1);

        // Keep keyboard focus in the field
        expect(document.activeElement).toBe(input);

        // Hide the clear action when empty
        expect(getComputedStyle(search.wrapper.querySelector("button")).display).toBe("none");

        // Enter another query
        search.setValue("Sam");

        // Activate the keyboard shortcut
        input.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));

        // Clear the query immediately
        expect(input.value).toBe("");

        // Keep keyboard focus after Escape
        expect(document.activeElement).toBe(input);

    });

    // Check option combinations without suppressing application filtering
    it("supports hidden icons, no clear button, hidden counts and custom text", async () => {

        // Initialize custom formatting
        const search = M.SearchInput.init(input, { icon: null, clearable: false, getMatches: () => 1, formatMatches: count => `<${count}> résultat` });

        // Enter a query
        search.setValue("Ada");

        // Wait for formatted feedback
        await search.ready;

        // Render the formatter as safe plain text
        expect(search.wrapper.querySelector('[role="status"]').textContent).toBe("<1> résultat");

        // Avoid interpreting formatter text as HTML
        expect(search.wrapper.querySelector('[role="status"]').children.length).toBe(0);

        // Keep the explicit clear action hidden
        expect(search.wrapper.querySelector("button").hidden).toBeTrue();

        // Omit decorative outer icons
        expect(search.wrapper.querySelectorAll(":scope > .search-input-icon").length).toBe(0);

        // Observe matching when feedback is disabled
        const getMatches = jasmine.createSpy("getMatches").and.returnValue(3);

        // Reinitialize with hidden feedback
        const quiet = M.SearchInput.init(input, { showMatches: false, getMatches });

        // Wait for the current query
        await quiet.ready;

        // Continue application matching
        expect(getMatches).toHaveBeenCalledWith("Ada", quiet);

        // Hide all count feedback
        expect(quiet.wrapper.querySelector('[role="status"]').textContent).toBe("");

    });

    // Prevent older responses from winning races
    it("discards stale async counts and clears pending results immediately", async () => {

        // Store independently resolvable requests
        const pending = new Map();

        // Initialize asynchronous matching
        const search = M.SearchInput.init(input, { getMatches: query => new Promise(resolve => pending.set(query, resolve)) });

        // Start the first search
        search.setValue("old");

        // Remember its completion
        const oldReady = search.ready;

        // Start a newer search
        search.setValue("new");

        // Resolve the newer count first
        pending.get("new")(2);

        // Wait for the newer feedback
        await search.ready;

        // Resolve the obsolete count afterward
        pending.get("old")(99);

        // Wait for the old callback
        await oldReady;

        // Keep the newest count
        expect(search.wrapper.querySelector('[role="status"]').textContent).toBe("2 matches");

        // Start another pending search
        search.setValue("pending");

        // Remember its completion
        const pendingReady = search.ready;

        // Clear before the response arrives
        search.clear();

        // Hide feedback immediately
        expect(search.wrapper.querySelector('[role="status"]').textContent).toBe("");

        // Resolve the now-obsolete request
        pending.get("pending")(8);

        // Wait for the ignored response
        await pendingReady;

        // Preserve the empty status
        expect(search.wrapper.querySelector('[role="status"]').textContent).toBe("");

    });

    // Report current callback errors without leaving stale feedback
    it("handles rejected callbacks and can refresh after data changes", async () => {

        // Observe error handling
        const onError = jasmine.createSpy("onError");

        // Initialize a failing provider
        const search = M.SearchInput.init(input, { getMatches: () => Promise.reject(new Error("Unavailable")), onError });

        // Wait for handled initialization failure
        await search.ready;

        // Report the failure once
        expect(onError).toHaveBeenCalledTimes(1);

        // Replace the application's provider after recovery
        search.options.getMatches = () => 4;

        // Set a query outside the component
        input.value = "Ada";

        // Refresh explicitly after application state changes
        await search.refresh();

        // Show the recovered count
        expect(search.wrapper.querySelector('[role="status"]').textContent).toBe("4 matches");

    });

    // Preserve native immutable input behavior
    it("respects readonly, disabled inputs and disabled fieldsets", async () => {

        // Initialize an editable field
        const search = M.SearchInput.init(input);

        // Enter a query
        search.setValue("Ada");

        // Mark the input readonly
        input.readOnly = true;

        // Attempt programmatic clearing
        search.clear();

        // Preserve readonly values
        expect(input.value).toBe("Ada");

        // Restore editability
        input.readOnly = false;

        // Disable the native input
        input.disabled = true;

        // Attempt clearing again
        search.clear();

        // Preserve disabled values
        expect(input.value).toBe("Ada");

        // Allow the state observer to update controls
        await Promise.resolve();

        // Disable the visible clear action
        expect(search.wrapper.querySelector("button").disabled).toBeTrue();

        // Restore direct enabled state
        input.disabled = false;

        // Remove the current wrapper
        search.destroy();

        // Create an enclosing fieldset
        const fieldset = document.createElement("fieldset");

        // Mount the fieldset
        fixture.append(fieldset);

        // Move the native input into it
        fieldset.append(input);

        // Reinitialize under the fieldset
        const nested = M.SearchInput.init(input);

        // Disable the inherited input state
        fieldset.disabled = true;

        // Wait for the fieldset observer
        await Promise.resolve();

        // Disable the nested clear action
        expect(nested.wrapper.querySelector("button").disabled).toBeTrue();

        // Attempt to clear the disabled fieldset's input
        nested.clear();

        // Retain the original value
        expect(input.value).toBe("Ada");

    });

    // Follow native resets and composition completion
    it("synchronizes form resets and waits for IME composition", async () => {

        // Provide a native default value
        input.defaultValue = "Ada";

        // Observe query evaluation
        const getMatches = jasmine.createSpy("getMatches").and.returnValue(1);

        // Initialize the component
        const search = M.SearchInput.init(input, { getMatches });

        // Start an IME composition
        input.dispatchEvent(new CompositionEvent("compositionstart"));

        // Apply an intermediate value
        input.value = "Al";

        // Dispatch the intermediate edit
        input.dispatchEvent(new InputEvent("input", { isComposing: true }));

        // Avoid matching intermediate characters
        expect(getMatches).toHaveBeenCalledTimes(1);

        // Complete the composition
        input.value = "Alex";

        // Notify completion
        input.dispatchEvent(new CompositionEvent("compositionend"));

        // Match the completed query
        expect(getMatches).toHaveBeenCalledWith("Alex", search);

        // Reset the form to its native default
        fixture.reset();

        // Wait for the browser reset synchronization
        await new Promise(resolve => setTimeout(resolve, 10));

        // Wait for restored match feedback
        await search.ready;

        // Restore the default native query
        expect(input.value).toBe("Ada");

        // Recompute the reset query
        expect(getMatches).toHaveBeenCalledWith("Ada", search);

    });

    // Verify lifecycle cleanup and collection initialization
    it("restores the original input and honors the AutoInit opt-out", async () => {

        // Capture the original element structure
        const original = input.outerHTML;

        // Initialize the first instance
        const first = M.SearchInput.init(input);

        // Reinitialize the same input
        const second = M.SearchInput.init(input);

        // Keep one wrapper after reinitialization
        expect(fixture.querySelectorAll(".search-input").length).toBe(1);

        // Replace the previous instance
        expect(second).not.toBe(first);

        // Destroy the current instance
        second.destroy();

        // Preserve the input's original attributes and identity
        expect(input.outerHTML).toBe(original);

        // Release the instance reference
        expect(M.SearchInput.getInstance(input)).toBeUndefined();

        // Add one opted-out input
        fixture.insertAdjacentHTML("beforeend", '<input type="search" data-search-input class="no-autoinit" aria-label="Manual">');

        // Initialize through the public registry
        M.AutoInit(fixture, { SearchInput: { iconRight: "filter_alt" } });

        // Initialize the eligible input
        expect(M.SearchInput.getInstance(input)).toBeDefined();

        // Leave the opted-out input untouched
        expect(M.SearchInput.getInstance(fixture.querySelector(".no-autoinit"))).toBeUndefined();

        // Initialize a collection explicitly
        const instances = M.SearchInput.init(fixture.querySelectorAll("input"));

        // Initialize both native inputs
        expect(instances.length).toBe(2);

        // Wait for initialization
        await Promise.all(instances.map(instance => instance.ready));

    });

    // Read per-input markup through the same public AutoInit registry
    it("reads icons, text and boolean options from HTML attributes", async () => {

        // Set declarative icons and localized labels
        input.setAttribute("data-search-icon", "person_search");

        // Set the trailing glyph
        input.setAttribute("data-search-icon-right", "filter_alt");

        // Customize the clear action glyph
        input.setAttribute("data-search-clear-icon", "backspace");

        // Name the clear action in French
        input.setAttribute("data-search-clear-label", "Effacer la recherche");

        // Set the singular result label
        input.setAttribute("data-search-match-singular", "artiste");

        // Set the plural result label
        input.setAttribute("data-search-match-plural", "artistes");

        // Enable clearing with a bare boolean attribute
        input.setAttribute("data-search-clearable", "");

        // Prefill a query before automatic initialization
        input.value = "Ada";

        // Supply only the application callback in JavaScript
        M.AutoInit(fixture, { SearchInput: { getMatches: query => query === "Ada" ? 1 : 0 } });

        // Read the automatically initialized instance
        const search = M.SearchInput.getInstance(input);

        // Wait for feedback
        await search.ready;

        // Use the authored leading icon
        expect(search.wrapper.firstElementChild.textContent).toBe("person_search");

        // Use the authored trailing icon
        expect(search.wrapper.lastElementChild.textContent).toBe("filter_alt");

        // Use the authored clear glyph
        expect(search.wrapper.querySelector("button").textContent).toBe("backspace");

        // Use the accessible custom label
        expect(search.wrapper.querySelector("button").getAttribute("aria-label")).toBe("Effacer la recherche");

        // Enable the bare clearable flag
        expect(search.wrapper.querySelector("button").hidden).toBeFalse();

        // Render singular feedback from markup
        expect(search.wrapper.querySelector('[role="status"]').textContent).toBe("1 artiste");

        // Search for zero matches
        search.setValue("none");

        // Wait for plural feedback
        await search.ready;

        // Render zero using the authored plural label
        expect(search.wrapper.querySelector('[role="status"]').textContent).toBe("0 artistes");

    });

    // Preserve explicit false values and JavaScript precedence
    it("supports empty icons and false flags while explicit options override markup", async () => {

        // Hide the default leading icon
        input.setAttribute("data-search-icon", "");

        // Disable the clear action
        input.setAttribute("data-search-clearable", "false");

        // Disable count feedback
        input.setAttribute("data-search-show-matches", "false");

        // Set a declarative singular label
        input.setAttribute("data-search-match-singular", "artiste");

        // Prefill a query
        input.value = "Ada";

        // Read the HTML-only presentation settings
        const search = M.SearchInput.init(input, { getMatches: () => 1 });

        // Wait for matching
        await search.ready;

        // Omit empty leading and default trailing icons
        expect(search.wrapper.querySelectorAll(":scope > .search-input-icon").length).toBe(0);

        // Keep the clear action hidden
        expect(search.wrapper.querySelector("button").hidden).toBeTrue();

        // Hide feedback when the flag is false
        expect(search.wrapper.querySelector('[role="status"]').textContent).toBe("");

        // Override markup with explicit application configuration
        const explicit = M.SearchInput.init(input, { icon: "search", clearable: true, showMatches: true, matchSingular: "artist", getMatches: () => 1 });

        // Wait for the overridden feedback
        await explicit.ready;

        // Apply the explicit leading icon
        expect(explicit.wrapper.firstElementChild.textContent).toBe("search");

        // Apply the explicit clear option
        expect(explicit.wrapper.querySelector("button").hidden).toBeFalse();

        // Apply the explicit count settings
        expect(explicit.wrapper.querySelector('[role="status"]').textContent).toBe("1 artist");

    });

    // Check column sizing using actual rendered browser widths
    it("fills a col s12 container and preserves classes on direct grid inputs", () => {

        // Create a wider-than-default grid column
        fixture.innerHTML = '<div class="row" style="width: 640px"><div class="col s12"><input type="search" aria-label="Artist"></div></div>';

        // Read the native column input
        input = fixture.querySelector("input");

        // Initialize inside the existing column
        const search = M.SearchInput.init(input);

        // Read the authored column
        const column = fixture.querySelector(".col");

        // Fill the entire column instead of stopping at 380px
        expect(search.wrapper.getBoundingClientRect().width).toBeCloseTo(column.getBoundingClientRect().width, 1);

        // Restore the original input
        search.destroy();

        // Read the row container
        const row = fixture.querySelector(".row");

        // Move the input directly into the grid
        row.append(input);

        // Remove the now-empty authored column
        column.remove();

        // Assign responsive layout directly to the input
        input.classList.add("col", "s12", "m6", "offset-m2");

        // Remember the original native markup
        const original = input.outerHTML;

        // Initialize the direct grid child
        const direct = M.SearchInput.init(input);

        // Preserve the responsive grid classes on the new outer grid item
        expect(direct.wrapper.classList.contains("m6")).toBeTrue();

        // Preserve the authored offset
        expect(direct.wrapper.classList.contains("offset-m2")).toBeTrue();

        // Follow the current responsive breakpoint
        expect(getComputedStyle(direct.wrapper).gridColumnEnd).toBe(window.innerWidth >= 601 ? "span 6" : "span 12");

        // Fill the responsive grid cell
        expect(direct.wrapper.getBoundingClientRect().width).toBeCloseTo(window.innerWidth >= 601 ? (640 - parseFloat(getComputedStyle(row).columnGap)) / 2 : 640, 1);

        // Restore the native grid child on disposal
        direct.destroy();

        // Keep all original attributes and layout classes
        expect(input.outerHTML).toBe(original);

    });

    // Opt into full parent width without requiring a grid
    it("supports full width from HTML or JavaScript and keeps compact defaults", () => {

        // Give the parent more room than the default pill width
        fixture.style.width = "640px";

        // Initialize with compact defaults
        const compact = M.SearchInput.init(input);

        // Retain the original standalone width
        expect(compact.wrapper.getBoundingClientRect().width).toBe(380);

        // Opt into full width through HTML
        input.setAttribute("data-search-full-width", "");

        // Apply declarative sizing
        const full = M.SearchInput.init(input);

        // Fill the wider parent
        expect(full.wrapper.getBoundingClientRect().width).toBe(640);

        // Shrink the available width
        fixture.style.width = "320px";

        // Follow the narrower containing block
        expect(full.wrapper.getBoundingClientRect().width).toBe(320);

        // Restore the wider parent
        fixture.style.width = "640px";

        // Disable declarative expansion explicitly
        input.setAttribute("data-search-full-width", "false");

        // Respect the false attribute
        const disabled = M.SearchInput.init(input);

        // Keep the compact presentation outside a grid
        expect(disabled.wrapper.getBoundingClientRect().width).toBe(380);

        // Override HTML sizing from JavaScript
        const explicit = M.SearchInput.init(input, { fullWidth: true });

        // Fill the parent using the explicit option
        expect(explicit.wrapper.getBoundingClientRect().width).toBe(640);

    });

    // Keep detached results from touching a destroyed component
    it("ignores pending results after destroy and preserves toolbar behavior", async () => {

        // Mark the enclosing form as a toolbar
        fixture.classList.add("toolbar");

        // Initialize the toolbar's own listeners
        const toolbar = M.Toolbar.init(fixture);

        // Store the pending resolver
        let resolveCount;

        // Initialize an asynchronous search
        const search = M.SearchInput.init(input, { getMatches: () => new Promise(resolve => {

            // Remember the resolver for this pending count
            resolveCount = resolve;

        }) });

        // Enter a query
        search.setValue("Ada");

        // Check toolbar-specific field height
        expect(getComputedStyle(search.wrapper).minHeight).toBe("34px");

        // Focus the field before clearing
        input.focus();

        // Clear with the toolbar present
        input.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));

        // Keep focus despite the toolbar's legacy Escape handler
        expect(document.activeElement).toBe(input);

        // Remember the pending callback
        const ready = search.ready;

        // Dispose the search before the result arrives
        search.destroy();

        // Resolve the pending callback
        resolveCount(5);

        // Wait for ignored completion
        await ready;

        // Leave the generated wrapper removed
        expect(fixture.querySelector(".search-input")).toBeNull();

        // Dispose toolbar listeners
        toolbar.destroy();

    });

});
