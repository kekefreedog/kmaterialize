/**
 * Tom Select Popup Checks
 *
 * Verify clipped popup menus, scrolling, explicit parents and teardown.
 */

// Exercise the public select component without application-specific overrides.
describe('TomSelectField popup menus', function(){

    // Retain the optional peer assets for suite cleanup.
    const assets = [];

    // Retain each mounted field for teardown after failed assertions.
    let field;

    // Retain the fixture container for cleanup.
    let fixture;

    // Load the same optional peer used by plain-script consumers.
    beforeAll(async function(){

        // Create the peer script element.
        const script = document.createElement('script');

        // Use the installed Tom Select distribution.
        script.src = '/__spec__/node_modules/tom-select/dist/js/tom-select.complete.min.js';

        // Create the peer stylesheet element.
        const style = document.createElement('link');

        // Load the baseline select styles before exercising geometry.
        style.rel = 'stylesheet';

        // Use the installed peer's stylesheet.
        style.href = '/__spec__/node_modules/tom-select/dist/css/tom-select.css';

        // Retain both elements for teardown.
        assets.push(script, style);

        // Wait until both optional assets are available.
        await Promise.all(assets.map(element => new Promise((resolve, reject) => {

            // Resolve after the browser has loaded this asset.
            element.onload = resolve;

            // Report a missing test dependency.
            element.onerror = () => reject(new Error('Could not load Tom Select test dependency'));

            // Start loading the peer asset.
            document.head.appendChild(element);

        })));

    });

    // Mount a popup-shaped scrolling boundary for each regression.
    beforeEach(function(){

        // Create the popup fixture.
        fixture = document.createElement('div');

        // Match the popup context recognized by the component.
        fixture.className = 'swal2-popup';

        // Reproduce a positioned popup above ordinary page content.
        fixture.style.cssText = 'position:fixed;left:40px;top:40px;width:320px;display:block;z-index:1100;background:white';

        // Place the field near a clipped content edge with enough content to scroll.
        fixture.innerHTML = '<div class="popup-scroll" style="height:120px;overflow:auto"><div style="padding-top:60px;padding-bottom:160px"><div class="input-field"><select><option value="quicktime">Daily Quicktime</option><option value="offline">Offline</option><option value="review">Daily Review</option></select></div></div></div>';

        // Attach the fixture before initializing the field.
        document.body.appendChild(fixture);

    });

    // Remove menus and listeners even when a check fails.
    afterEach(function(){

        // Destroy any surviving component instance.
        field?.destroy();

        // Release the field reference for the next check.
        field = undefined;

        // Remove only this test's fixture.
        fixture.remove();

    });

    // Remove optional peer assets after the suite.
    afterAll(function(){

        // Release the loaded script and stylesheet.
        assets.forEach(element => element.remove());

    });

    // Exercise the same native notch over contrasting field and container surfaces.
    it('opens a transparent notch for multi-select focus and selections', async function(){

        // Start with an empty filter and a distinct background behind the floating label.
        fixture.innerHTML = '<div class="input-field outlined" style="background:linear-gradient(red, blue)"><select multiple id="shows"><option value="one">One</option></select><label for="shows">Shows</label></div>';

        // Initialize the component without adding any application classes.
        field = M.TomSelectField.init(fixture.querySelector('select'));

        // Wait for the enhanced control and the shared outline observer.
        await field.ready;

        // Locate the decorative border and its native cutout.
        const outline = fixture.querySelector('fieldset.input-outline');

        // Keep the decorative legend out of the accessibility tree.
        expect(outline.getAttribute('aria-hidden')).toBe('true');

        // Read the label used to size the cutout.
        const legend = outline.querySelector('legend');

        // Keep the border closed while the empty field is idle.
        expect(legend.getBoundingClientRect().width).toBeLessThan(1);

        // Shrink the host before the next resize observer callback.
        fixture.style.width = '200px';

        // Keep the decorative border inside the resized control immediately.
        expect(outline.offsetWidth).toBeLessThanOrEqual(field.tomSelect.wrapper.offsetWidth);

        // Focus the actual search input.
        field.tomSelect.control_input.focus();

        // Open the cutout without painting over the host surface.
        expect(legend.getBoundingClientRect().width).toBeGreaterThan(10);

        // Preserve the background visible above the control.
        expect(getComputedStyle(fixture.querySelector('label')).backgroundColor).toBe('rgba(0, 0, 0, 0)');

        // Draw the focus ring on the fieldset alone.
        expect(getComputedStyle(outline).borderTopWidth).toBe('2px');

        // Keep the control border from crossing the caption.
        expect(getComputedStyle(field.tomSelect.control).borderTopColor).toBe('rgba(0, 0, 0, 0)');

        // Avoid drawing a second border inside the cutout.
        expect(getComputedStyle(field.tomSelect.control).boxShadow).toBe('none');

        // Retain a selected value after focus leaves the field.
        field.tomSelect.setValue(['one']);

        // Restore the idle outline.
        field.tomSelect.blur();

        // Use the ordinary one-pixel border for a selected value.
        expect(getComputedStyle(outline).borderTopWidth).toBe('1px');

        // Keep the label floated while a chip is present.
        expect(legend.getBoundingClientRect().width).toBeGreaterThan(10);

        // Return to the empty state.
        field.tomSelect.clear();

        // Close the notch when the label returns inside the field.
        expect(legend.getBoundingClientRect().width).toBeLessThan(1);

        // Release the enhanced wrapper.
        field.destroy();

        // Leave no stale instance for the shared teardown.
        field = undefined;

        // Let the outline observer process the wrapper removal.
        await Promise.resolve();

        // Remove the decorative border with the enhanced control.
        expect(fixture.querySelector('.input-outline')).toBeNull();

    });

    // Exercise wrapped values through the real optional peer.
    it('keeps wrapped selection height stable while opening and searching', async function(){

        // Provide a long selection and an outlined label.
        fixture.innerHTML = '<div class="input-field outlined"><select id="wrapped" class="tomselected" data-select-overflow="wrap"><option selected>Final lighting review for the mountain pass at sunrise in winter</option><option>Forest road</option></select><label for="wrapped">Project</label></div>';

        // Enhance the single select.
        field = M.TomSelectField.init(fixture.querySelector('select'));

        // Wait for the control to render.
        await field.ready;

        // Measure the selected value before opening.
        const control = field.tomSelect.control;

        // Retain the initial height.
        const height = control.offsetHeight;

        // Require a multi-line selection.
        expect(height).toBeGreaterThan(56);

        // Locate the animated floating label.
        const caption = fixture.querySelector('label');

        // Wait for the initial floating transition before checking alignment.
        await Promise.all(caption.getAnimations().map(animation => animation.finished));

        // Measure the settled label against the outline.
        const label = caption.getBoundingClientRect();

        // Match the native gap to the selected single field's caption.
        expect(fixture.querySelector('legend').textContent).toBe('Project');

        // Keep the caption transparent when a long selection wraps.
        expect(getComputedStyle(caption).backgroundColor).toBe('rgba(0, 0, 0, 0)');

        // Fit the fieldset around the full wrapped height.
        expect(fixture.querySelector('.input-outline').offsetHeight).toBe(height + 8);

        // Place the label center on the upper edge.
        expect(Math.abs(label.top + label.height / 2 - control.getBoundingClientRect().top)).toBeLessThan(1);

        // Open the dropdown.
        field.tomSelect.open();

        // Wait for Tom Select to reveal its search input on focus.
        await new Promise(resolve => setTimeout(resolve, 0));

        // Measure the first line of the wrapped selection.
        const selection = document.createRange();

        // Restrict the measurement to the actual selected text.
        selection.selectNodeContents(control.querySelector('.item'));

        // Use the first rendered line as the search baseline.
        const first = selection.getClientRects()[0];

        // Locate the input that draws the caret.
        const input = field.tomSelect.control_input.getBoundingClientRect();

        // Keep the caret on the first line even when the value spans several rows.
        expect(Math.abs(input.top + input.height / 2 - first.top - first.height / 2)).toBeLessThan(2);

        // Keep the focused outline inside the same bounds.
        expect(control.offsetHeight).toBe(height);

        // Display a replacement query.
        field.tomSelect.control_input.value = 'Forest';

        // Trigger the same local filtering as a keyboard search.
        field.tomSelect.control_input.dispatchEvent(new Event('input', {bubbles: true}));

        // Finish the query before a focus change can reopen this menu.
        expect(field.tomSelect.activeOption?.textContent).toBe('Forest road');

        // Preserve the original space while the selection is hidden.
        expect(control.offsetHeight).toBe(height);

    });

    // Require the final menu item to escape clipping and remain selectable.
    it('exposes the last option outside clipped popup content', async function(){

        // Initialize through the public API without a custom dropdown parent.
        field = M.TomSelectField.init(fixture.querySelector('select'));

        // Wait for the optional peer and control setup.
        await field.ready;

        // Render available options before opening the menu programmatically.
        field.tomSelect.refreshOptions(false);

        // Open the populated dropdown.
        field.tomSelect.open();

        // Read the final option's bounds.
        const option = field.tomSelect.dropdown.querySelector('[data-value="review"]');

        // Locate the final option in viewport coordinates.
        const bounds = option.getBoundingClientRect();

        // Require the library to portal popup menus into the body.
        expect(field.tomSelect.dropdown.parentElement).toBe(document.body);

        // Confirm that the final item extends beyond the clipped content.
        expect(bounds.bottom).toBeGreaterThan(fixture.querySelector('.popup-scroll').getBoundingClientRect().bottom);

        // Require the item to receive pointer events above the popup.
        expect(option.contains(document.elementFromPoint(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2))).toBeTrue();

        // Select the formerly clipped item through its real event handler.
        option.click();

        // Require the native field to receive the selected value.
        expect(field.el.value).toBe('review');

    });

    // Verify portal geometry and listener cleanup across popup scrolling.
    it('tracks nested scrolling and releases the menu and listener on destroy', async function(){

        // Initialize a default popup field.
        field = M.TomSelectField.init(fixture.querySelector('select'));

        // Wait for enhancement before opening the menu.
        await field.ready;

        // Display the menu before changing the scrolling boundary.
        field.tomSelect.open();

        // Observe positioning without replacing the library implementation.
        const reposition = spyOn(field.tomSelect, 'positionDropdown').and.callThrough();

        // Retain the nested scrolling element.
        const scroll = fixture.querySelector('.popup-scroll');

        // Move the control within the popup.
        scroll.scrollTop = 20;

        // Dispatch the non-bubbling event handled by the capture listener.
        scroll.dispatchEvent(new Event('scroll'));

        // Require the dropdown to follow its control.
        expect(reposition).toHaveBeenCalled();

        // Check the calculated document-relative menu position.
        expect(parseFloat(field.tomSelect.dropdown.style.top)).toBeCloseTo(field.tomSelect.control.getBoundingClientRect().bottom + window.scrollY, 0);

        // Retain the portal node to check removal after destruction.
        const dropdown = field.tomSelect.dropdown;

        // Destroy the component while the menu is open.
        field.destroy();

        // Avoid a second component teardown in the shared cleanup.
        field = undefined;

        // Reset the observed positioning calls after teardown.
        reposition.calls.reset();

        // Scroll again after the owner has been destroyed.
        scroll.dispatchEvent(new Event('scroll'));

        // Require the portal node to be removed.
        expect(dropdown.isConnected).toBeFalse();

        // Require the popup listener to have been removed.
        expect(reposition).not.toHaveBeenCalled();

    });

    // Preserve explicit parent choices and ordinary non-popup behavior.
    it('honors an explicit inline parent and keeps ordinary fields inline', async function(){

        // Explicitly request Tom Select's normal inline menu.
        field = M.TomSelectField.init(fixture.querySelector('select'), {settings: {dropdownParent: null}});

        // Wait for the authored configuration to be applied.
        await field.ready;

        // Require the explicit parent to take precedence over popup defaults.
        expect(field.tomSelect.dropdown.parentElement).toBe(field.tomSelect.wrapper);

        // Release the popup field before reusing the native select.
        field.destroy();

        // Turn the same markup into an ordinary page form.
        fixture.classList.remove('swal2-popup');

        // Initialize the ordinary select without popup overrides.
        field = M.TomSelectField.init(fixture.querySelector('select'));

        // Wait for the normal enhancement lifecycle.
        await field.ready;

        // Require ordinary forms to retain their inline dropdown.
        expect(field.tomSelect.dropdown.parentElement).toBe(field.tomSelect.wrapper);

    });

});
