/**
 * Cookie consent browser regressions
 *
 * @package kmaterialize
 * @author kekefreedog <kevin.zarshenas@gmail.com>
 * @copyright 2026 Kévin Zarshenas
 */

// Exercise the public browser bundle against native dialogs and storage
describe('CookieConsent', () => {
  // Isolate this suite from application preferences
  const key = 'kmaterialize.test.cookie-consent';

  // Keep cleanup independent of the simulated browser storage restrictions
  const clearRecord = localStorage.removeItem.bind(localStorage, key);

  // Describe two independent optional services
  const categories = [
    { id: 'stats', label: 'Analytics', description: 'Count page views.' },
    { id: 'video', label: 'Video', description: 'Load embedded players.' }
  ];

  // Track the current controller
  let consent;

  // Capture application notifications
  let changed;

  // Locate the active dialog
  const dialog = () => document.querySelector('dialog.cookie-consent[open]');

  // Use button names to exercise translated controls
  const click = (name) =>
    Array.from(dialog().querySelectorAll('button')).find((button) => button.textContent === name).click();

  // Reinitialize like a returning visitor
  const init = (options = {}) => {
    // Restore the same storage key and purpose definitions
    consent = M.CookieConsent.init({ categories, storageKey: key, onChange: changed, ...options });
  };

  // Prepare an independent decision
  beforeEach(() => {
    // Start without a record
    localStorage.removeItem(key);

    // Observe restoration and subsequent changes
    changed = jasmine.createSpy('changed');
  });

  // Release listeners even when a test fails
  afterEach(() => {
    // Stop timers and remove the native dialog
    consent?.destroy();

    // Remove only test data
    clearRecord();
  });

  // Verify that showing or dismissing the dialog cannot grant consent
  it('starts unchecked and discards unconfirmed edits', () => {
    // Visit for the first time
    init();

    // Report no prior permission
    expect(changed).toHaveBeenCalledOnceWith(null, false);

    // Keep every optional category off
    expect(dialog().querySelectorAll('input:checked').length).toBe(0);

    // Change the draft
    dialog().querySelector('label').click();

    // Discard the change
    dialog().querySelector('.cookie-consent-close').click();

    // Avoid writing a record on dismissal
    expect(localStorage.getItem(key)).toBeNull();

    // Reopen with the confirmed state
    consent.open();

    // Keep abandoned choices off
    expect(dialog().querySelectorAll('input:checked').length).toBe(0);
  });

  // Check global actions and persisted withdrawal
  it('remembers acceptance and refusal equally across visits', () => {
    // Visit without a previous decision
    init();

    // Opt into both services
    click('Accept all');

    // Confirm both services are permitted
    expect(changed).toHaveBeenCalledWith({ stats: true, video: true }, true);

    // Simulate a reload
    init();

    // Avoid asking again
    expect(dialog()).toBeNull();

    // Review the saved choices
    consent.open();

    // Show both selections
    expect(dialog().querySelectorAll('input:checked').length).toBe(2);

    // Withdraw both permissions
    click('Reject all');

    // Simulate another visit
    init();

    // Respect the previous refusal
    expect(consent.preferences).toEqual({ stats: false, video: false });

    // Keep the popup closed
    expect(dialog()).toBeNull();
  });

  // Check per-purpose decisions
  it('restores a frozen selection by ID when categories are reordered', () => {
    // Open the initial prompt
    init();

    // Select analytics only
    dialog().querySelector('label').click();

    // Save individual choices
    click('Save choices');

    // Swap the order without changing the use of either purpose
    init({ categories: [...categories].reverse() });

    // Preserve the original mapping
    expect(consent.preferences).toEqual({ video: false, stats: true });

    // Prevent accidental mutation by consumers
    expect(Object.isFrozen(consent.preferences)).toBeTrue();

    // Require approval again for a different list of purposes
    init({ categories: categories.slice(0, 1) });

    // Invalidate the previous decision
    expect(consent.preferences).toBeNull();

    // Restore the original list with a changed policy
    init({ version: '2' });

    // Reject the older policy
    expect(consent.preferences).toBeNull();
  });

  // Protect consumers from malformed browser data
  it('ignores corrupt, incomplete and expired decisions', () => {
    // Create a valid record
    init();

    // Approve both purposes
    click('Accept all');

    // Inspect the persisted format
    const saved = JSON.parse(localStorage.getItem(key));

    // Verify the duration shared by all choices
    expect(saved.expiresAt - saved.savedAt).toBe(180 * 86400000);

    // Exercise several invalid records
    for (const raw of [
      '{',
      JSON.stringify({ ...saved, choices: { stats: true } }),
      JSON.stringify({ ...saved, choices: { stats: 'true', video: true } }),
      JSON.stringify({ ...saved, expiresAt: Date.now() - 1 })
    ]) {
      // Replace the saved value
      localStorage.setItem(key, raw);

      // Attempt to restore the decision
      init();

      // Require a new decision
      expect(dialog()).not.toBeNull();

      // Grant no permissions from invalid data
      expect(consent.preferences).toBeNull();
    }
  });

  // Exercise an expiry interval longer than the browser timeout limit
  it('revokes an expired choice in a long-lived page', () => {
    // Control the browser clock
    jasmine.clock().install();

    // Ensure the clock is restored on failure
    try {
      // Freeze the wall clock
      jasmine.clock().mockDate(new Date());

      // Use a lifetime longer than a signed 32-bit delay
      init({ maxAgeDays: 30 });

      // Store a positive choice
      click('Accept all');

      // Advance through the first timer interval
      jasmine.clock().tick(30 * 86400000 - 1);

      // Keep choices active until the actual deadline
      expect(consent.preferences.stats).toBeTrue();

      // Reach the deadline
      jasmine.clock().tick(1);

      // Clear permissions
      expect(consent.preferences).toBeNull();

      // Expire the stored decision
      expect(localStorage.getItem(key)).toBeNull();
    } finally {
      // Restore real time
      jasmine.clock().uninstall();
    }
  });

  // Simulate storage policies that prohibit access
  it('allows a memory-only decision when storage is denied', () => {
    // Block reads
    spyOn(Storage.prototype, 'getItem').and.throwError('Storage blocked');

    // Block writes
    spyOn(Storage.prototype, 'setItem').and.throwError('Storage blocked');

    // Block removal
    spyOn(Storage.prototype, 'removeItem').and.throwError('Storage blocked');

    // Continue with a new decision
    init();

    // Accept the displayed purposes
    click('Accept all');

    // Report the lack of persistence
    expect(changed).toHaveBeenCalledWith({ stats: true, video: true }, false);

    // Allow local withdrawal
    consent.reset();

    // Confirm revocation
    expect(consent.preferences).toBeNull();
  });

  // Protect against a failed update restoring old permissions
  it('clears an older grant when a refusal cannot be written', () => {
    // Save a grant
    init();

    // Permit both uses
    click('Accept all');

    // Simulate a full storage quota
    spyOn(Storage.prototype, 'setItem').and.throwError('Quota exceeded');

    // Reopen the settings
    consent.open();

    // Revoke the grant
    click('Reject all');

    // Avoid leaving a positive grant in storage
    expect(localStorage.getItem(key)).toBeNull();

    // Retain the refusal for the current page
    expect(consent.preferences).toEqual({ stats: false, video: false });
  });

  // Check component ownership and cleanup
  it('replaces an instance and disposes storage listeners', () => {
    // Request manual control
    init({ autoOpen: false });

    // Keep the page clear on load
    expect(dialog()).toBeNull();

    // Save a reference before replacement
    const old = consent;

    // Create a replacement
    init();

    // Ignore stale controls
    old.open();

    // Mount a single dialog
    expect(document.querySelectorAll('dialog.cookie-consent').length).toBe(1);

    // Start with a valid grant
    click('Accept all');

    // Simulate withdrawal in another tab
    localStorage.removeItem(key);

    // Represent the storage update
    const event = new StorageEvent('storage', { key, storageArea: localStorage });

    // Inform the active listener
    window.dispatchEvent(event);

    // Revoke permissions immediately
    expect(consent.preferences).toBeNull();

    // Detach the active listener
    consent.destroy();

    // Check that no remaining handler receives the update
    window.dispatchEvent(event);

    // Count two initial callbacks, one grant and one withdrawal
    expect(changed.calls.count()).toBe(4);

    // Remove all generated dialogs
    expect(document.querySelector('dialog.cookie-consent')).toBeNull();
  });

  // Check localized content and policy safety
  it('uses plain text and resolves only web policy URLs', () => {
    // Present an untrusted label
    init({ policyUrl: '/privacy', labels: { title: '<em>Cookies</em>', reject: 'Tout refuser' } });

    // Preserve markup literally
    expect(dialog().querySelector('h2').textContent).toBe('<em>Cookies</em>');

    // Resolve the relative policy path
    expect(dialog().querySelector('a').pathname).toBe('/privacy');

    // Reject a script link
    expect(() => init({ policyUrl: 'javascript:void(0)' })).toThrowError(TypeError);

    // Prevent two switches from sharing an ID
    expect(() => init({ categories: [categories[0], categories[0]] })).toThrowError(TypeError);

    // Keep the existing instance usable after invalid configuration
    click('Tout refuser');

    // Confirm the translated action
    expect(consent.preferences.stats).toBeFalse();
  });

  // Make framework-driven language changes independent of the stored decision
  it('starts in English and translates drafts in place without publishing consent', () => {
    // Listen only for effective language changes
    const language = jasmine.createSpy('language');

    // Supply application copy by ID
    init({
      showLanguageSelector: true,
      onLanguageChange: language,
      translations: {
        fr: { categories: { stats: { label: 'Mesure d’audience' } } },
        'fr-CA': { name: 'Français canadien', labels: { title: 'Témoins' } }
      }
    });

    // Keep English as the default independent of the browser
    expect(dialog().lang).toBe('en');

    // Stage a change and retain keyboard focus
    const input = dialog().querySelector('input');

    // Select analytics only
    input.click();

    // Focus the existing switch
    input.focus();

    // Resolve a case-insensitive regional override
    consent.setLanguage('FR_ca');

    // Keep the focused switch intact
    expect(document.activeElement).toBe(input);

    // Keep the pending selection
    expect(input.checked).toBeTrue();

    // Use the regional title
    expect(dialog().getAttribute('aria-label')).toBe('Témoins');

    // Use the French accessible dismissal label
    expect(dialog().querySelector('button').getAttribute('aria-label')).toBe('Fermer sans enregistrer');

    // Use French base text and unchanged missing descriptions
    expect(dialog().querySelector('.switch label').textContent).toContain('Mesure d’audienceCount page views.');

    // Change the language from the dialog
    const picker = dialog().querySelector('select');

    // Choose the built-in French translation
    picker.value = 'fr';

    // Simulate the native selection event
    picker.dispatchEvent(new Event('change'));

    // Ignore a redundant effective language
    consent.setLanguage('fr-FR');

    // Notify only once per effective change
    expect(language.calls.allArgs()).toEqual([['fr-ca'], ['fr']]);

    // Avoid publishing decisions in response to translations
    expect(changed).toHaveBeenCalledOnceWith(null, false);

    // Avoid any implicit storage
    expect(localStorage.getItem(key)).toBeNull();

    // Commit the initial draft in French
    click('Enregistrer mes choix');

    // Preserve the original storage IDs
    expect(consent.preferences).toEqual({ stats: true, video: false });
  });

  // Exercise translated copy and configured fallbacks
  it('resolves missing locales and partial translations without changing global overrides', () => {
    // Track unsupported languages
    const fallback = jasmine.createSpy('fallback');

    // Configure a secondary language and an additional partial language
    init({
      language: 'ja',
      fallbackLanguage: 'fr',
      translations: { es: { labels: { title: 'Preferencias' } } },
      labels: { save: 'OK' },
      onFallback: fallback
    });

    // Expose the selected fallback language
    expect(consent.language).toBe('fr');

    // Report the fallback to the framework
    expect(fallback).toHaveBeenCalledOnceWith('language', consent);

    // Resolve the registered base language
    consent.setLanguage('es-MX');

    // Use its available copy
    expect(dialog().querySelector('h2').textContent).toBe('Preferencias');

    // Fill omitted fields with the configured fallback
    expect(dialog().textContent).toContain('Tout accepter');

    // Give explicit global overrides precedence
    expect(dialog().textContent).toContain('OK');

    // Preserve the original compact view by default
    expect(dialog().querySelector('select')).toBeNull();
  });

  // Distinguish application state from user gestures
  it('reports lifecycle events once and never replays user actions on restoration', () => {
    // Record synchronous notifications
    const events = [];

    // Keep listeners identical across mounts
    const hooks = {
      onOpen: () => events.push('open'),
      onChange: () => events.push('change'),
      onClose: (reason) => events.push('close-' + reason),
      onAccept: () => events.push('accept'),
      onReject: () => events.push('reject'),
      onSave: () => events.push('save'),
      onReset: () => events.push('reset')
    };

    // Show an initial prompt
    init(hooks);

    // Ignore a repeated opening
    consent.open();

    // Dismiss without granting or refusing
    consent.close();

    // Ignore a repeated dismissal
    consent.close();

    // Confirm from the dialog
    consent.open();

    // Accept all purposes
    click('Accept all');

    // Restore the saved decision without replaying acceptance
    init(hooks);

    // Withdraw through the framework
    consent.rejectAll();

    // Confirm a custom selection from a host view
    consent.save({ stats: true, video: false });

    // Discard the saved decision
    consent.reset();

    // Check state notification, action and close ordering
    expect(events).toEqual([
      'change', 'open', 'close-dismiss', 'open', 'change', 'accept', 'close-accept',
      'change', 'change', 'reject', 'change', 'save', 'change', 'reset'
    ]);
  });

  // Integrate a framework-owned store with no writes to the default local storage
  it('uses custom storage and accepts only complete framework decisions', () => {
    // Keep serialized records in a standalone map
    const data = new Map();

    // Implement the storage contract
    const storage = {
      getItem: (id) => data.get(id) ?? null,
      setItem: (id, value) => data.set(id, value),
      removeItem: (id) => data.delete(id)
    };

    // Bind a host view
    init({ autoOpen: false, storage });

    // Reject incomplete external snapshots
    expect(() => consent.save({ stats: true })).toThrowError(TypeError);

    // Keep application data detached
    const selection = { stats: true, video: false };

    // Save the current values
    consent.save(selection);

    // Mutate the caller's copy
    selection.video = true;

    // Restore from the same adapter
    init({ storage });

    // Retain the saved decision
    expect(consent.preferences.video).toBeFalse();

    // Avoid touching the default backend
    expect(localStorage.getItem(key)).toBeNull();

    // Remove only the adapter record
    consent.reset();

    // Confirm the adapter received the removal
    expect(data.size).toBe(0);

    // Select memory-only mode
    init({ storage: null, autoOpen: false });

    // Report a nonpersistent decision
    consent.rejectAll();

    // Keep the original callback signature
    expect(changed).toHaveBeenCalledWith({ stats: false, video: false }, false);
  });

  // Support application-owned fallback controls
  it('requests a framework view when native dialogs are unavailable', () => {
    // Save the original dialog method
    const method = HTMLDialogElement.prototype.showModal;

    // Keep native behavior intact for other tests
    try {
      // Remove the optional native presentation feature
      HTMLDialogElement.prototype.showModal = undefined;

      // Track the fallback request
      const fallback = jasmine.createSpy('fallback');

      // Try to display a prompt
      init({ onFallback: fallback });

      // Provide the controller directly to the host
      expect(fallback).toHaveBeenCalledOnceWith('dialog', consent);

      // Keep all optional services off
      expect(consent.preferences).toBeNull();

      // Confirm a refusal from the host view
      consent.rejectAll();

      // Keep refusal persistent
      expect(consent.preferences.stats).toBeFalse();
    } finally {
      // Restore native presentation
      HTMLDialogElement.prototype.showModal = method;
    }
  });

  // Report storage failure without confusing it with refusal
  it('notifies the host when a storage adapter fails', () => {
    // Prepare a failing store
    const error = new Error('Unavailable');

    // Throw on every storage operation
    const fail = () => {
      // Signal the adapter failure
      throw error;
    };

    // Track separate failure modes
    const fallback = jasmine.createSpy('fallback');

    // Read a restricted store
    init({ storage: { getItem: fail, setItem: fail, removeItem: fail }, onFallback: fallback });

    // Notify the host without approving anything
    expect(fallback).toHaveBeenCalledWith('storage-read', consent, error);

    // Confirm a rejection
    click('Reject all');

    // Report the failed replacement
    expect(fallback).toHaveBeenCalledWith('storage-write', consent, error);

    // Report the failed deletion
    expect(fallback).toHaveBeenCalledWith('storage-remove', consent, error);

    // Revoke permission in memory
    expect(consent.preferences).toEqual({ stats: false, video: false });
  });

  // Let frameworks take over when a host blocks an existing native method
  it('does not report a successful opening when showModal throws', () => {
    // Simulate an unavailable native presentation
    spyOn(HTMLDialogElement.prototype, 'showModal').and.throwError('Not available');

    // Observe successful presentations
    const opened = jasmine.createSpy('opened');

    // Observe the framework handoff
    const fallback = jasmine.createSpy('fallback');

    // Request initial presentation
    init({ onOpen: opened, onFallback: fallback });

    // Report the error with the controller
    expect(fallback).toHaveBeenCalledOnceWith('dialog', consent, jasmine.any(Error));

    // Do not announce a native opening
    expect(opened).not.toHaveBeenCalled();

    // Remove the failed presentation
    expect(document.querySelector('dialog.cookie-consent')).toBeNull();

    // Require a new explicit decision
    expect(consent.preferences).toBeNull();
  });

  // Prevent a broken error reporter from retaining permission after a refusal
  it('applies a withdrawal even when a framework storage hook throws', () => {
    // Set up a failing notification hook
    init({
      autoOpen: false,
      onFallback() {
        // Report an application failure
        throw new Error('Framework callback failed');
      }
    });

    // Record a previous approval
    consent.acceptAll();

    // Block the replacement write
    spyOn(Storage.prototype, 'setItem').and.throwError('Quota exceeded');

    // Keep application failures visible to the caller
    expect(() => consent.rejectAll()).toThrowError('Framework callback failed');

    // Revoke permission despite the callback error
    expect(changed).toHaveBeenCalledWith({ stats: false, video: false }, false);

    // Remove the stale approval
    expect(localStorage.getItem(key)).toBeNull();
  });

  // Fail gracefully when the optional dependency cannot load
  it('keeps the native language field usable when Tom Select fails', async () => {
    // Simulate an unavailable peer independently of the shared module cache
    const error = new Error('Missing optional peer');

    // Keep track of the failed adapter
    const dispose = jasmine.createSpy('destroy');

    // Reject setup without loading another script
    spyOn(M.TomSelectField, 'init').and.callFake(() => ({
      ready: Promise.reject(error),
      destroy: dispose
    }));

    // Observe the framework fallback
    const fallback = jasmine.createSpy('fallback');

    // Request the language control
    init({ showLanguageSelector: true, onFallback: fallback });

    // Wait for the fallback
    await consent.ready;

    // Release the adapter even when initialization failed
    expect(dispose).toHaveBeenCalledTimes(1);

    // Keep the failure distinct from unavailable consent storage
    expect(fallback).toHaveBeenCalledOnceWith('tom-select', consent, error);

    // Read the original native control
    const picker = dialog().querySelector('select');

    // Retain a visible fallback
    expect(picker.offsetWidth).toBeGreaterThan(0);

    // Change the language without the optional module
    picker.value = 'fr';

    // Trigger the original native event
    picker.dispatchEvent(new Event('change'));

    // Update labels without granting consent
    expect(consent.language).toBe('fr');

    // Keep storage unchanged
    expect(localStorage.getItem(key)).toBeNull();
  });

  // Exercise the same optional adapter as the browser documentation
  describe('Tom Select language field', () => {
    // Retain the locally installed peer assets for teardown
    const script = document.createElement('script');

    // Load the peer's base stylesheet
    const style = document.createElement('link');

    // Install the plain-script distribution for this group
    beforeAll(async () => {
      // Read the installed peer from the local Jasmine server
      script.src = '/__spec__/node_modules/tom-select/dist/js/tom-select.complete.min.js';

      // Use the documentation's base theme
      style.rel = 'stylesheet';

      // Load the same optional CSS as a consumer
      style.href = '/__spec__/node_modules/tom-select/dist/css/tom-select.default.css';

      // Wait until both assets are available
      await Promise.all([style, script].map((asset) => new Promise((resolve, reject) => {
        // Resolve after the browser finishes loading
        asset.onload = resolve;

        // Surface a missing test dependency
        asset.onerror = () => reject(new Error('Could not load Tom Select'));

        // Keep the Materialize overrides after the vendor stylesheet
        document.head.prepend(asset);
      })));
    });

    // Remove only this group's assets
    afterAll(() => {
      // Remove the script element
      script.remove();

      // Restore the original stylesheet order
      style.remove();
    });

    // Verify localization, native semantics and a single adapter throughout the lifecycle
    it('synchronizes Tom Select and host language changes without losing a draft', async () => {
      // Track user and application language changes
      const language = jasmine.createSpy('language');

      // Delay mounting until a visitor opens settings
      init({ autoOpen: false, showLanguageSelector: true, onLanguageChange: language });

      // Mount the dialog and enhance its select
      consent.open();

      // Change language while setup is pending
      consent.setLanguage('fr');

      // Wait for the shared field
      await consent.ready;

      // Preserve the framework-owned native select
      const picker = dialog().querySelector('select');

      // Retrieve the real Materialize adapter
      const field = M.TomSelectField.getInstance(picker);

      // Confirm the initial host change reached the widget
      expect(field.tomSelect.getValue()).toBe('fr');

      // Keep the menu in the native top layer
      expect(dialog().contains(field.tomSelect.dropdown)).toBeTrue();

      // Retain the localized accessible label
      expect(document.getElementById(field.tomSelect.focus_node.getAttribute('aria-labelledby')).textContent).toBe('Langue');

      // Stage a change in the first switch
      dialog().querySelector('.switch label').click();

      // Select English through the actual peer
      field.tomSelect.setValue('en');

      // Synchronize the application with the generated control
      expect(consent.language).toBe('en');

      // Change the language through a framework again
      consent.setLanguage('fr');

      // Reflect the programmatic selection in the generated control
      expect(field.tomSelect.getValue()).toBe('fr');

      // Preserve the unconfirmed draft
      expect(dialog().querySelector('.switch input').checked).toBeTrue();

      // Avoid duplicate events from the silent synchronization
      expect(language.calls.allArgs()).toEqual([['fr'], ['en'], ['fr']]);

      // Keep the decision unset until explicitly saved
      expect(changed).toHaveBeenCalledOnceWith(null, false);

      // Reopen without creating a second select
      consent.close();

      // Restore the original widget
      consent.open();

      // Simulate an application initializing other controls after mounting
      M.AutoInit(dialog());

      // Keep exactly one enhanced control
      expect(dialog().querySelectorAll('.ts-wrapper').length).toBe(1);

      // Preserve the original adapter
      expect(M.TomSelectField.getInstance(picker)).toBe(field);

      // Unmount the controller
      consent.destroy();

      // Release the generated select and its document listeners
      expect(M.TomSelectField.getInstance(picker)).toBeUndefined();

      // Remove any menu created by the peer
      expect(field.tomSelect.dropdown.isConnected).toBeFalse();
    });

    // Keep fast keyboard input from reopening the menu after a choice
    it('closes the menu even when a selection precedes the queued focus handler', async () => {
      // Open an enhanced picker
      init({ showLanguageSelector: true });

      // Wait until the optional field is interactive
      await consent.ready;

      // Access the active combobox
      const widget = M.TomSelectField.getInstance(dialog().querySelector('select')).tomSelect;

      // Give keyboard focus to the field
      widget.focus_node.focus();

      // Start from the closed state after an Escape action
      widget.close();

      // Trigger Tom Select's queued focus handling
      widget.open();

      // Select a language before that focus task finishes
      widget.setValue('fr');

      // Allow the peer and component to complete their focus tasks
      await new Promise((resolve) => setTimeout(resolve, 30));

      // Keep the new language selected
      expect(consent.language).toBe('fr');

      // Leave only the consent dialog open
      expect(widget.isOpen).toBeFalse();

      // Keep keyboard focus on the combobox
      expect(document.activeElement).toBe(widget.focus_node);
    });

    // Dispose a pending import during SPA navigation
    it('releases a late Tom Select mount after replacement', async () => {
      // Start loading a field
      init({ showLanguageSelector: true });

      // Retain the original element
      const original = dialog().querySelector('select');

      // Keep the first setup promise
      const pending = consent.ready;

      // Replace the page before the peer can settle
      init({ showLanguageSelector: true });

      // Wait for both mounts
      await Promise.all([pending, consent.ready]);

      // Dispose the obsolete field completely
      expect(M.TomSelectField.getInstance(original)).toBeUndefined();

      // Leave only the current field mounted
      expect(document.querySelectorAll('.cookie-consent .ts-wrapper').length).toBe(1);
    });
  });
});
