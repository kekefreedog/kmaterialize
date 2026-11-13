/** Expandable SearchInput and Toolbar ownership regression coverage. */
// Exercise the shared search implementation with native focus and legacy markup
describe("Expandable SearchInput", () => {

    // Track the mounted fixture
    let fixture;

    // Track the native input
    let input;

    // Mount one independently focusable search field
    beforeEach(() => {

        // Create a fixed-width form for rendered layout assertions
        fixture = document.createElement("form");

        // Set a wider parent than the compact default
        fixture.style.width = "640px";

        // Add the original input and an outside focus target
        fixture.innerHTML = '<input type="search" class="existing" data-search-input data-search-expandable aria-label="Artist"><button type="button" class="outside">Outside</button>';

        // Mount the native form
        document.body.append(fixture);

        // Read the native input
        input = fixture.querySelector("input");

    });

    // Release shared search and toolbar ownership
    afterEach(() => {

        // Dispose toolbar-owned components
        fixture.querySelectorAll(".toolbar").forEach(element => M.Toolbar.getInstance(element)?.destroy());

        // Dispose independently initialized searches
        fixture.querySelectorAll("input").forEach(element => M.SearchInput.getInstance(element)?.destroy());

        // Remove the mounted fixture
        fixture.remove();

    });

    // Check the compact opener and full-width expanded geometry
    it("opens a full-width field from its accessible button and collapses with Escape", async () => {

        // Configure full-width expansion from HTML
        input.setAttribute("data-search-full-width", "");

        // Customize the accessible opener text
        input.setAttribute("data-search-expand-label", "Find an artist");

        // Observe application matching
        const getMatches = jasmine.createSpy("matches").and.returnValue(1);

        // Initialize the expandable field
        const search = M.SearchInput.init(input, { getMatches });

        // Remove animation time from geometry assertions
        search.wrapper.style.transition = "none";

        // Read the generated opener
        const toggle = search.wrapper.querySelector(".search-input-toggle");

        // Start collapsed
        expect(search.isExpanded).toBeFalse();

        // Use the standalone control height for collapsed width
        expect(search.wrapper.getBoundingClientRect().width).toBe(40);

        // Exclude the invisible input from sequential focus
        expect(input.tabIndex).toBe(-1);

        // Exclude the invisible input from accessibility navigation
        expect(input.getAttribute("aria-hidden")).toBe("true");

        // Describe the accessible expansion action
        expect(toggle.getAttribute("aria-label")).toBe("Find an artist");

        // Associate the button with the input
        expect(toggle.getAttribute("aria-controls")).toBe(input.id);

        // Activate the native button without submitting the form
        toggle.click();

        // Focus the revealed input
        expect(document.activeElement).toBe(input);

        // Fill the available parent width
        expect(search.wrapper.getBoundingClientRect().width).toBe(640);

        // Report expanded state to assistive technology
        expect(toggle.getAttribute("aria-expanded")).toBe("true");

        // Restore the native input's default tab order
        expect(input.tabIndex).toBe(0);

        // Make the expanded field accessible again
        expect(input.hasAttribute("aria-hidden")).toBeFalse();

        // Search for a visible query
        search.setValue("Ada");

        // Wait for the match count
        await search.ready;

        // Clear and collapse with the keyboard
        input.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));

        // Wait for application filtering to reset
        await search.ready;

        // Clear the native query
        expect(input.value).toBe("");

        // Reset the application's filter
        expect(getMatches).toHaveBeenCalledWith("", search);

        // Return focus to a visible keyboard target
        expect(document.activeElement).toBe(toggle);

        // Restore the compact presentation
        expect(search.isExpanded).toBeFalse();

        // Shrink back to the control height
        expect(search.wrapper.getBoundingClientRect().width).toBe(40);

    });

    // Keep internal focus changes from collapsing the user's active search
    it("retains queries on blur and collapses only empty fields after focus leaves", async () => {

        // Initialize the expandable field
        const search = M.SearchInput.init(input);

        // Open through programmatic native focus
        input.focus();

        // Reveal a directly focused input
        expect(search.isExpanded).toBeTrue();

        // Apply a query without requiring a keyboard event
        search.setValue("Lighting");

        // Move focus outside the control
        fixture.querySelector(".outside").focus();

        // Wait for native focus completion
        await Promise.resolve();

        // Keep the active filter visible
        expect(search.isExpanded).toBeTrue();

        // Try to collapse an active query
        search.collapse();

        // Preserve visible active filter text
        expect(search.isExpanded).toBeTrue();

        // Focus the clear action inside the control
        search.wrapper.querySelector(".search-input-clear").focus();

        // Activate the clear action
        search.wrapper.querySelector(".search-input-clear").click();

        // Wait for internal focus handling
        await Promise.resolve();

        // Keep the field open for another query
        expect(search.isExpanded).toBeTrue();

        // Return focus to the native input after clearing
        expect(document.activeElement).toBe(input);

        // Move to an unrelated control
        fixture.querySelector(".outside").focus();

        // Wait for empty-field collapse
        await Promise.resolve();

        // Collapse after leaving the whole control
        expect(search.isExpanded).toBeFalse();

        // Preserve the new focus target
        expect(document.activeElement).toBe(fixture.querySelector(".outside"));

    });

    // Respect native disabled and readonly semantics and reversible attributes
    it("supports prefilled, disabled and readonly fields and restores native attributes", async () => {

        // Preserve an authored tab order
        input.setAttribute("tabindex", "3");

        // Preserve an authored accessibility state
        input.setAttribute("aria-hidden", "false");

        // Capture the original native markup
        const original = input.outerHTML;

        // Initialize a default icon fallback with no clear button
        const search = M.SearchInput.init(input, { icon: null, clearable: false });

        // Keep an accessible opener when the decorative leading icon is omitted
        expect(search.wrapper.querySelector(".search-input-toggle").textContent).toBe("search");

        // Disable the native input
        input.disabled = true;

        // Wait for disabled-state synchronization
        await Promise.resolve();

        // Disable the opener
        expect(search.wrapper.querySelector(".search-input-toggle").disabled).toBeTrue();

        // Attempt to expand a disabled field
        search.expand();

        // Keep disabled empty fields collapsed
        expect(search.isExpanded).toBeFalse();

        // Restore editability
        input.disabled = false;

        // Set a saved query
        search.setValue("Ada");

        // Reveal prefilled text immediately
        expect(search.isExpanded).toBeTrue();

        // Mark the native value as readonly
        input.readOnly = true;

        // Focus the value for inspection
        search.expand();

        // Attempt to clear the readonly value
        input.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));

        // Preserve readonly search text
        expect(input.value).toBe("Ada");

        // Keep a readonly query visible
        expect(search.isExpanded).toBeTrue();

        // Restore the original native readonly state
        input.readOnly = false;

        // Dispose the generated controls
        search.destroy();

        // Restore original attributes, including the absent generated ID
        expect(input.outerHTML).toBe(original);

    });

    // Upgrade old markup while keeping the native nodes and their listeners
    it("delegates legacy toolbar searches and restores the original markup on destroy", async () => {

        // Supply the original toolbar search presentation
        fixture.innerHTML = '<div class="toolbar"><div class="toolbar-search custom"><button class="toolbar-search-toggle"><i class="material-icons">person_search</i></button><input class="toolbar-search-input" type="search" aria-label="Artist"></div></div>';

        // Read the authored toolbar
        const element = fixture.querySelector(".toolbar");

        // Remember the entire original presentation
        const original = element.innerHTML;

        // Read the native field
        input = fixture.querySelector("input");

        // Read the authored toggle
        const toggle = fixture.querySelector("button");

        // Observe an application-owned listener on the original button
        const clicked = jasmine.createSpy("clicked");

        // Keep application behavior attached to the authored node
        toggle.addEventListener("click", clicked);

        // Observe application filtering
        const getMatches = jasmine.createSpy("matches").and.returnValue(2);

        // Initialize tracks and search through the public toolbar API
        const toolbar = M.Toolbar.init(element, { search: { getMatches } });

        // Retrieve the shared reusable component
        const search = M.SearchInput.getInstance(input);

        // Delegate to the SearchInput class
        expect(search instanceof M.SearchInput).toBeTrue();

        // Reuse the original button instead of replacing its application listeners
        expect(search.wrapper.querySelector(".search-input-toggle")).toBe(toggle);

        // Preserve the authored Material icon
        expect(toggle.textContent).toBe("person_search");

        // Default legacy markup to expandable mode
        expect(search.isExpanded).toBeFalse();

        // Open using the original button
        toggle.click();

        // Retain application-owned click handling
        expect(clicked).toHaveBeenCalledTimes(1);

        // Focus the original native field
        expect(document.activeElement).toBe(input);

        // Apply a query through the shared API
        search.setValue("Lighting");

        // Wait for common count feedback
        await search.ready;

        // Display the callback count in the upgraded legacy wrapper
        expect(search.wrapper.querySelector('[role="status"]').textContent).toBe("2 matches");

        // Dispose the owning toolbar
        toolbar.destroy();

        // Release its search instance
        expect(M.SearchInput.getInstance(input)).toBeUndefined();

        // Restore original legacy classes, children and button attributes
        expect(element.innerHTML).toBe(original);

    });

    // Keep automatic initialization from overwriting application matching callbacks
    it("initializes each search once through AutoInit and respects opt-outs", async () => {

        // Supply both supported markup styles and an opted-out field
        fixture.innerHTML = '<div class="toolbar"><input type="search" data-search-input data-search-expandable aria-label="New"><div class="toolbar-search"><button class="toolbar-search-toggle" type="button">Search</button><input type="search" class="toolbar-search-input" aria-label="Old"></div><input type="search" data-search-input class="no-autoinit" aria-label="Manual"></div>';

        // Observe initialization callbacks
        const getMatches = jasmine.createSpy("matches").and.returnValue(0);

        // Initialize the public registry with one callback configuration
        M.AutoInit(fixture, { SearchInput: { getMatches } });

        // Read initialized fields
        const inputs = fixture.querySelectorAll("input");

        // Wait for both initial searches
        await Promise.all([M.SearchInput.getInstance(inputs[0]).ready, M.SearchInput.getInstance(inputs[1]).ready]);

        // Invoke matching only once for each eligible input
        expect(getMatches).toHaveBeenCalledTimes(2);

        // Preserve the configured callback on the modern input
        expect(M.SearchInput.getInstance(inputs[0]).options.getMatches).toBe(getMatches);

        // Preserve the configured callback on the legacy input
        expect(M.SearchInput.getInstance(inputs[1]).options.getMatches).toBe(getMatches);

        // Leave explicit opt-outs untouched
        expect(M.SearchInput.getInstance(inputs[2])).toBeUndefined();

        // Dispose only toolbar-owned behavior
        M.Toolbar.getInstance(fixture.querySelector(".toolbar")).destroy();

        // Preserve fields initialized independently by AutoInit
        expect(M.SearchInput.getInstance(inputs[0])).toBeDefined();

    });

    // Preserve explicit search replacement and isolate nested toolbar ownership
    it("owns only fields it initializes and preserves application replacements", () => {

        // Supply nested and parent toolbar inputs
        fixture.innerHTML = '<div class="toolbar parent"><input type="search" data-search-input aria-label="Parent"><div class="toolbar child"><input type="search" data-search-input aria-label="Child"></div></div>';

        // Read the parent input
        input = fixture.querySelector(".parent > input");

        // Initialize only the parent toolbar
        const parent = M.Toolbar.init(fixture.querySelector(".parent"));

        // Read the nested field
        const childInput = fixture.querySelector(".child input");

        // Leave nested ownership to its own toolbar
        expect(M.SearchInput.getInstance(childInput)).toBeUndefined();

        // Initialize the child independently
        const child = M.Toolbar.init(fixture.querySelector(".child"));

        // Replace the parent's automatically initialized field
        const replacement = M.SearchInput.init(input, { expandable: true });

        // Dispose the original parent owner
        parent.destroy();

        // Keep the application's replacement alive
        expect(M.SearchInput.getInstance(input)).toBe(replacement);

        // Keep the child toolbar's search alive
        expect(M.SearchInput.getInstance(childInput)).toBeDefined();

        // Dispose the child owner
        child.destroy();

        // Release only its owned search
        expect(M.SearchInput.getInstance(childInput)).toBeUndefined();

    });

});
