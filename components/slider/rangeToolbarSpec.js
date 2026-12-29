/** Toolbar range labels must escape clipping without breaking scrolling or ticks. */
// Verify rendered labels against native slider and scrolling geometry
describe("Range labels in toolbars", () => {

    // Track the mounted fixture
    let fixture;

    // Track the scrolling toolbar
    let toolbar;

    // Track the native slider
    let input;

    // Track the initialized component
    let range;

    // Create a clipped and transformed ancestor around a scrolling toolbar
    beforeEach(() => {

        // Create the clipped fixture
        fixture = document.createElement("div");

        // Keep the label visibly inside the browser viewport while testing ancestor clipping
        fixture.style.cssText = "position:fixed; top:80px; left:20px; width:300px; overflow:hidden; transform:translateX(5px)";

        // Provide a slider, text labels and content that requires horizontal scrolling
        fixture.innerHTML = '<div class="toolbar" style="width:280px; --md-sys-color-primary:rgb(10, 80, 130); --md-sys-color-on-primary:rgb(255, 255, 255)"><div class="toolbar-group"><div class="toolbar-slider"><span>−</span><p class="range-field"><input type="range" min="70" max="150" value="100" step="10" data-ticks aria-label="Zoom"></p><span>+</span></div><div style="width:500px">More actions</div></div></div>';

        // Mount the fixture for real layout and top-layer behavior
        document.body.append(fixture);

        // Read the scrolling toolbar
        toolbar = fixture.querySelector(".toolbar");

        // Read the native input
        input = fixture.querySelector("input");

        // Initialize the reusable range implementation
        range = M.Range.init(input);

    });

    // Release labels and their captured scroll listeners
    afterEach(() => {

        // Destroy the current native input instance
        M.Range.getInstance(input)?.destroy();

        // Remove the fixture
        fixture.remove();

    });

    // Verify actual painting outside the clipped and transformed toolbar ancestor
    it("paints the value above clipping while retaining scoped theme colors", () => {

        // Show pointer feedback without changing focus
        input.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));

        // Disable animation while measuring final painted geometry
        range.thumb.style.transition = "none";

        // Read the displayed value label
        const label = range.thumb.getBoundingClientRect();

        // Keep horizontal toolbar scrolling enabled
        expect(getComputedStyle(toolbar).overflowX).toBe("auto");

        // Keep the toolbar's intended vertical clipping
        expect(getComputedStyle(toolbar).overflowY).toBe("hidden");

        // Place the value label above the toolbar boundary
        expect(label.top).toBeLessThan(toolbar.getBoundingClientRect().top);

        // Preserve the toolbar's scoped theme instead of inheriting body colors
        expect(getComputedStyle(range.thumb).backgroundColor).toBe("rgb(10, 80, 130)");

        // Preserve the full formatted text
        expect(range.value.textContent).toBe("100");

        // Keep toolbar side-label offsets off the popup's value text
        expect(getComputedStyle(range.value).position).toBe("static");

        // Temporarily include the decorative label in hit testing to verify actual painting
        range.thumb.style.pointerEvents = "auto";

        // Probe a point outside the clipped ancestor but inside the value label
        const painted = document.elementFromPoint(label.left + label.width / 2, label.top + label.height / 2);

        // Paint the label above the clipping boundary
        expect(range.thumb.contains(painted)).toBeTrue();

        // Restore noninteractive value feedback
        range.thumb.style.pointerEvents = "";

    });

    // Keep labels and ticks in their correct coordinate spaces during scrolling
    it("follows horizontal scrolling while ticks remain aligned to the native track", () => {

        // Show the current value
        input.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));

        // Measure the final indicator geometry without animation
        range.thumb.style.transition = "none";

        // Read the original label center
        const originalLabel = range.thumb.getBoundingClientRect();

        // Read the original local tick container
        const ticks = fixture.querySelector(".range-ticks");

        // Read the original tick position
        const originalTicks = ticks.getBoundingClientRect();

        // Scroll the toolbar by a visible portion of the slider
        toolbar.scrollLeft = 15;

        // Deliver the same captured scroll notification as a native scroll
        toolbar.dispatchEvent(new Event("scroll"));

        // Follow the native input horizontally
        expect(range.thumb.getBoundingClientRect().left).toBeCloseTo(originalLabel.left - 15, 1);

        // Move local ticks once, without adding viewport coordinates again
        expect(ticks.getBoundingClientRect().left).toBeCloseTo(originalTicks.left - 15, 1);

        // Keep the tick container aligned to the native input
        expect(ticks.getBoundingClientRect().left).toBeCloseTo(input.getBoundingClientRect().left, 1);

        // Scroll the native thumb out of the visible toolbar
        toolbar.scrollLeft = 230;

        // Recompute the floating label after scrolling
        toolbar.dispatchEvent(new Event("scroll"));

        // Remove feedback when its native thumb is no longer visible
        expect(range.thumb.classList.contains("active")).toBeFalse();

        // Release the native top layer as well as visual state
        expect(range.thumb.matches(":popover-open")).toBeFalse();

    });

    // Keep fixed-width sliders aligned when the surrounding toolbar changes layout
    it("follows toolbar resizing even when the native slider keeps its width", async () => {

        // Show feedback at the initial toolbar position
        input.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));

        // Remove animation from geometry measurements
        range.thumb.style.transition = "none";

        // Flush initial resize observation before changing the toolbar
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));

        // Reposition the toolbar without changing the native range width
        toolbar.style.marginLeft = "25px";

        // Resize the surrounding toolbar as in a responsive layout transition
        toolbar.style.width = "290px";

        // Wait for resize observation and layout to settle
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));

        // Read the actual native input position after resizing
        const rect = input.getBoundingClientRect();

        // Read the painted label instead of only its assigned CSS coordinates
        const label = range.thumb.getBoundingClientRect();

        // Read the arrow's local offset
        const arrow = parseFloat(range.thumb.style.getPropertyValue("--range-label-arrow"));

        // Point at the unchanged value of 100 within the range of 70 to 150
        expect(Math.abs(label.left + arrow - (rect.left + 10 + (rect.width - 20) * 0.375))).toBeLessThan(1);

    });

    // Preserve keyboard focus and disabled state while managing floating labels
    it("updates keyboard feedback and closes on blur, configuration changes and disable", async () => {

        // Focus the native input for keyboard interaction
        input.focus();

        // Trigger keyboard-style value feedback
        input.dispatchEvent(new Event("input", { bubbles: true }));

        // Preserve native input focus when opening feedback
        expect(document.activeElement).toBe(input);

        // Show a floating value label
        expect(range.thumb.matches(":popover-open")).toBeTrue();

        // Apply another native value
        input.value = "120";

        // Notify the component of the edited value
        input.dispatchEvent(new Event("input", { bubbles: true }));

        // Update feedback without rebuilding or replacing the input
        expect(range.value.textContent).toBe("120");

        // Disable labels declaratively
        input.dataset.valueLabel = "false";

        // Wait for native attribute observation
        await Promise.resolve();

        // Close labels disabled by configuration
        expect(range.thumb.matches(":popover-open")).toBeFalse();

        // Re-enable value feedback
        input.removeAttribute("data-value-label");

        // Resume keyboard feedback
        input.dispatchEvent(new Event("input", { bubbles: true }));

        // Disable the native input
        input.disabled = true;

        // Wait for native disabled state observation
        await Promise.resolve();

        // Close labels for disabled inputs
        expect(range.thumb.matches(":popover-open")).toBeFalse();

        // Restore native editability
        input.disabled = false;

        // Restore focus
        input.focus();

        // Show feedback again
        input.dispatchEvent(new Event("input", { bubbles: true }));

        // Leave the native input
        input.blur();

        // Close feedback on blur
        expect(range.thumb.matches(":popover-open")).toBeFalse();

    });

    // Preserve endpoint positioning, text formatting and RTL geometry
    it("anchors formatted RTL labels to the handle at both endpoints", () => {

        // Read values right to left
        input.dir = "rtl";

        // Initialize a formatted label through the public API
        range = M.Range.init(input, { formatValue: value => `${value}% zoom` });

        // Visit both native range endpoints
        for (const value of ["70", "150"]) {

            // Move to the requested endpoint
            input.value = value;

            // Show the current pointer value
            input.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));

            // Measure settled geometry without the entrance transition
            range.thumb.style.transition = "none";

            // Read the native control's geometry
            const rect = input.getBoundingClientRect();

            // Read the physical native thumb center
            const center = value === "70" ? rect.right - 10 : rect.left + 10;

            // Read the label's horizontal placement
            const left = range.thumb.getBoundingClientRect().left;

            // Read the arrow offset within the label
            const arrow = parseFloat(range.thumb.style.getPropertyValue("--range-label-arrow"));

            // Point at the correct RTL endpoint even when the label itself is clamped
            expect(Math.abs(left + arrow - center)).toBeLessThan(1);

            // Preserve custom plain-text formatting
            expect(range.value.textContent).toBe(`${value}% zoom`);

        }

    });

    // Remove active top-layer entries when controls are disposed
    it("closes on pointer cancellation and removes active labels on destroy", () => {

        // Start pointer feedback
        input.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));

        // Cancel the pointer interaction
        document.dispatchEvent(new PointerEvent("pointercancel"));

        // Close pointer-only feedback
        expect(range.thumb.matches(":popover-open")).toBeFalse();

        // Show another value indicator
        input.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));

        // Remember the generated label
        const label = range.thumb;

        // Dispose while the indicator is visible
        range.destroy();

        // Release generated markup
        expect(label.isConnected).toBeFalse();

        // Release all top-layer entries owned by the fixture
        expect(fixture.querySelector(":popover-open")).toBeNull();

        // Deliver a later toolbar scroll
        toolbar.dispatchEvent(new Event("scroll"));

        // Avoid recreating disposed feedback
        expect(fixture.querySelector(".thumb")).toBeNull();

    });

});
