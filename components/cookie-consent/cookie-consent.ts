/**
 * Cookie preferences
 *
 * Collect optional choices without loading third-party services.
 * @package   kmaterialize
 * @author    kekefreedog <kevin.zarshenas@gmail.com>
 * @copyright 2026 Kévin Zarshenas
 */

/**
 * Dependances
 */
import { TomSelectField } from '../tom-select/tom-select-field';
import { resolveCookieCopy, type CookieCopy } from './cookie-language';

/**
 * Manage one set of optional cookie purposes per storage key.
 * @package kmaterialize
 */
export class CookieConsent {
  /** Private Parameters
   ******************************************************
   */

  /** Current owner of each key on this page. */
  private static readonly _instances = new Map<string, CookieConsent>();

  /** Unique association for each language field and its floating label. */
  private static _nextPickerId = 0;

  /** Native control remains usable until the optional peer loads. */
  private _picker?: HTMLSelectElement;

  /** Only the dialog owns this enhancement, including during AutoInit. */
  private _languageField?: TomSelectField;

  /** Restore focus behavior after Tom Select's queued focus tasks. */
  private _pickerTimer?: number;

  /** Language picker setup for the current opening, including native fallback. */
  ready: Promise<void> = Promise.resolve();

  /** Validated application settings. */
  private readonly _options: CookieConsentOptions;

  /** One switch per purpose in display order. */
  private readonly _inputs = new Map<string, HTMLInputElement>();

  /** Native focus containment and Escape handling. */
  private readonly _dialog?: HTMLDialogElement;

  /** Resolved labels without any user preferences. */
  private _copy: CookieCopy;

  /** Update text in place to preserve input focus and unconfirmed selections. */
  private _translate?: (copy: CookieCopy) => void;

  /** Storage selected for the lifetime of this instance. */
  private _storage: CookieConsentStorage | null = null;

  /** Last confirmed choices, including explicit refusals. */
  private _choices: CookiePreferences | null = null;

  /** Scheduled expiry check for long-running pages. */
  private _timer?: number;

  /** Normalized storage key. */
  private readonly _key: string;

  /** Configured lifetime in milliseconds. */
  private readonly _lifetime: number;

  /**
   * Prepare a dialog without mounting it on returning visits.
   * @param options Application purposes and presentation
   */
  private constructor(options: CookieConsentOptions) {
    // Capture independent definitions for the lifetime of the dialog
    this._options = {
      ...options,
      categories: options.categories.map((category) => ({ ...category }))
    };

    // Choose a separate key when multiple sites share an origin
    this._key = options.storageKey ?? 'kmaterialize.cookie-consent';

    // Use the same lifetime for every decision
    this._lifetime = (options.maxAgeDays ?? 180) * 86400000;

    // Check that each switch maps to exactly one recorded purpose
    const ids = options.categories.map((category) => category.id);

    // Reject invalid settings before replacing an active instance
    if (
      !this._key.trim() ||
      !Number.isSafeInteger(this._lifetime) ||
      this._lifetime <= 0 ||
      !ids.length ||
      new Set(ids).size !== ids.length ||
      ids.some((id) => !id.trim() || id === 'essential') ||
      options.categories.some(({ label, description }) => !label.trim() || !description.trim())
    ) {
      // Identify the invalid configuration
      throw new TypeError(
        'Provide a key, a positive lifetime and described, unique optional purposes other than "essential".'
      );
    }

    // Resolve English by default even if the host browser uses another language
    this._copy = resolveCookieCopy(this._options, options.language ?? 'en');

    // Keep server-side rendering independent of browser globals
    if (typeof window !== 'undefined' && typeof document !== 'undefined') {
      // Create controls only in the browser
      this._dialog = document.createElement('dialog');

      // Build the controls and their text bindings
      this._render(this._dialog);
    }
  }

  /** Public Static Methods
   ******************************************************
   */

  /**
   * Restore choices and prompt only when a decision is missing.
   * @param options Optional purposes, copy and persistence settings
   * @returns {CookieConsent} Active preferences controller
   */
  static init(options: CookieConsentOptions): CookieConsent {
    // Prepare the new instance before removing the old one
    const result = new CookieConsent(options);

    // Avoid registering server-side instances across requests
    if (result._dialog) {
      // Remove duplicate listeners and dialogs during SPA navigation
      CookieConsent._instances.get(result._key)?.destroy();

      // Register the active instance
      CookieConsent._instances.set(result._key, result);

      // Release listeners if the initial application callback or mounting fails
      try {
        // Connect storage and restore the initial state
        result._start();
      } catch (error) {
        // Remove the incomplete instance
        result.destroy();

        // Preserve the original application error
        throw error;
      }
    } else {
      // Keep every optional purpose disabled until client-side initialization
      options.onChange?.(null, false);

      // Let the framework defer presentation to its mount hook
      options.onFallback?.('ssr', result);
    }

    // Return the active controller
    return result;
  }

  /** Public Methods
   ******************************************************
   */

  /**
   * Read the last explicit decision.
   * @returns {CookiePreferences | null} Frozen choices or null before a decision
   */
  get preferences(): CookiePreferences | null {
    // Read the confirmed choices independently of unsaved edits
    const result = this._choices;

    // Return the snapshot
    return result;
  }

  /**
   * Read the active language after regional and configured fallbacks.
   * @returns {string} Normalized language tag
   */
  get language(): string {
    // Read the resolved language
    const result = this._copy.language;

    // Return the current tag
    return result;
  }

  /**
   * Update displayed text without committing or discarding edits.
   * @param language Language tag supplied by the host or picker
   * @returns {void}
   */
  setLanguage(language: string): void {
    // Ignore calls from unmounted application components
    if (CookieConsent._instances.get(this._key) === this) {
      // Resolve the requested language and its fallback chain
      const copy = resolveCookieCopy(this._options, language);

      // Update the visible text only when the effective language changes
      if (copy.language !== this.language) {
        // Expose the new language before notifying the host
        this._copy = copy;

        // Preserve the original controls and focus
        this._translate?.(copy);

        // Let the host synchronize its language preference
        this._options.onLanguageChange?.(copy.language);
      }

      // Report an unsupported language separately from an ordinary regional match
      if (copy.fallback) {
        // Expose the effective fallback language through the controller
        this._options.onFallback?.('language', this);
      }
    }
  }

  /**
   * Open the dialog with the last confirmed choices.
   * @returns {void}
   */
  open(): void {
    // Ignore stale references and repeated clicks
    if (this._dialog && CookieConsent._instances.get(this._key) === this && !this._dialog.open) {
      // Let a framework supply its own interface when native dialogs are unavailable
      if (
        !document.body ||
        typeof this._dialog.showModal !== 'function' ||
        typeof this._dialog.close !== 'function'
      ) {
        // Keep choices unchanged until an explicit decision
        this._options.onFallback?.('dialog', this);
      } else {
        // Discard any changes abandoned with Escape or Close
        this._inputs.forEach((input, id) => (input.checked = this._choices?.[id] === true));

        // Mount the dialog on demand
        document.body.append(this._dialog);

        // Handle hosts where the dialog API exists but cannot be used
        try {
          // Let the browser handle keyboard focus and the backdrop
          this._dialog.showModal();
        } catch (error) {
          // Remove the failed native presentation
          this._dialog.remove();

          // Hand presentation back to the application
          this._options.onFallback?.('dialog', this, error);
        }

        // Notify only after a successful opening
        if (this._dialog.open) {
          // Load the optional picker only after its label and select are mounted
          if (this._picker && !this._languageField) {
            // Expose enhancement readiness to framework hooks
            this.ready = this._enhancePicker(this._picker);
          }

          // Pass the controller even during the initial automatic opening
          this._options.onOpen?.(this);
        }
      }
    }
  }

  /**
   * Dismiss the dialog without changing preferences.
   * @returns {void}
   */
  close(): void {
    // Ignore repeated close requests
    if (this._dialog?.open) {
      // Restore native keyboard focus
      this._dialog.close();

      // Distinguish cancellation from a refusal
      this._options.onClose?.('dismiss');
    }
  }

  /**
   * Confirm all optional purposes from an explicit user action.
   * @returns {void}
   */
  acceptAll(): void {
    // Share the native dialog's acceptance path
    this._save('accept');
  }

  /**
   * Refuse all optional purposes from an explicit user action.
   * @returns {void}
   */
  rejectAll(): void {
    // Share the native dialog's refusal path
    this._save('reject');
  }

  /**
   * Confirm an explicit selection from a framework-owned interface.
   * @param choices Complete map of configured optional purposes
   * @returns {void}
   */
  save(choices: CookiePreferences): void {
    // Reject partial or ambiguous decisions
    if (!this._validChoices(choices)) {
      // Keep the previous decision unchanged
      throw new TypeError('Provide a boolean for every configured cookie category.');
    }

    // Copy only the configured choices into the decision
    this._save('save', choices);
  }

  /**
   * Clear this decision and turn off optional services.
   * @returns {void}
   */
  reset(): void {
    // Keep an obsolete instance from clearing a newer decision
    if (CookieConsent._instances.get(this._key) === this) {
      // Keep local withdrawal independent of storage and error reporting
      try {
        // Remove only this controller's entry
        this._removeStored();
      } finally {
        // Revoke the current choices
        this._apply(null, false, 'reset');
      }
    }
  }

  /**
   * Release the dialog and listeners without changing storage.
   * @returns {void}
   */
  destroy(): void {
    // Release resources only once and only from the active client instance
    if (this._dialog && CookieConsent._instances.get(this._key) === this) {
      // Unregister this controller
      CookieConsent._instances.delete(this._key);

      // Stop watching other tabs
      window.removeEventListener('storage', this._onStorage);

      // Stop pending expiry checks
      window.clearTimeout(this._timer);

      // Record whether the host needs a close notification
      const wasOpen = this._dialog.open;

      // Restore focus before removing the dialog
      if (wasOpen) {
        // Close only a mounted native dialog
        this._dialog.close();
      }

      // Release a mounted Tom Select and its document listeners
      if (this._languageField?.tomSelect) {
        // Remove the generated control before detaching its parent
        this._languageField.destroy();
      }

      // Discard any queued restoration for the detached field
      window.clearTimeout(this._pickerTimer);

      // Let pending setup detect that this instance has been disposed
      this._languageField = undefined;

      // Detach the generated markup
      this._dialog.remove();

      // Notify the host after cleanup
      if (wasOpen) {
        // Distinguish teardown from cancellation
        this._options.onClose?.('destroy');
      }
    }
  }

  /** Private Methods | Persistence
   ******************************************************
   */

  /**
   * Connect a synchronous application store or the browser's local storage.
   * @returns {void}
   */
  private _start(): void {
    // Respect an explicitly configured store, including memory-only mode
    if (this._options.storage !== undefined) {
      // Keep custom stores independent of browser storage events
      this._storage = this._options.storage;
    } else {
      // Access to localStorage itself can be denied
      try {
        // Capture the storage area for later event filtering
        this._storage = window.localStorage;

        // Follow changes from other tabs on the same origin
        window.addEventListener('storage', this._onStorage);
      } catch (error) {
        // Continue in memory when the browser blocks storage
        this._options.onFallback?.('storage-read', this, error);
      }
    }

    // Report the initial state even when all optional services must stay off
    this._restore('init');

    // Report an unavailable initial locale
    if (this._copy.fallback) {
      // Expose the resolved language to the application
      this._options.onFallback?.('language', this);
    }

    // Respect applications that provide their own trigger
    if (!this.preferences && this._options.autoOpen !== false) {
      // Ask for a first decision
      this.open();
    }
  }

  /**
   * Validate both restored data and externally supplied choices.
   * @param choices Candidate preference map
   * @returns {boolean} Whether all purposes have an explicit boolean decision
   */
  private _validChoices(choices: CookiePreferences): boolean {
    // Require one own boolean property per configured purpose
    const result = !!choices &&
      typeof choices === 'object' &&
      !Array.isArray(choices) &&
      Object.keys(choices).length === this._options.categories.length &&
      this._options.categories.every(({ id }) =>
        Object.prototype.hasOwnProperty.call(choices, id) && typeof choices[id] === 'boolean'
      );

    // Return the validation result
    return result;
  }

  /** Read the latest value after another tab changes or clears storage. */
  private readonly _onStorage = (event: StorageEvent): void => {
    // Handle a matching entry or a complete storage clear
    if (
      (event.key === this._key || event.key === null) &&
      event.storageArea === this._storage
    ) {
      // Re-read storage in case multiple changes were queued
      this._restore('sync');
    }
  };

  /**
   * Accept only complete, unexpired choices for the current purposes.
   * @param source Reason for this snapshot
   * @returns {void}
   */
  private _restore(source: 'init' | 'sync' | 'expire'): void {
    // Start with all optional purposes disabled
    let record: CookieRecord | null = null;

    // Allow private browsing or malformed entries to fall back to a new decision
    try {
      // Read the stored record as untrusted input
      const value: CookieRecord | null = JSON.parse(this._storage?.getItem(this._key) ?? 'null');

      // Check the age against the original and the current retention limits
      const now = Date.now();

      // Require exactly the configured set of boolean preferences
      if (
        value &&
        value.version === (this._options.version ?? '1') &&
        Number.isSafeInteger(value.savedAt) &&
        Number.isSafeInteger(value.expiresAt) &&
        value.savedAt <= now &&
        this._validChoices(value.choices)
      ) {
        // Never extend a previous choice by increasing the configured lifetime
        value.expiresAt = Math.min(value.expiresAt, value.savedAt + this._lifetime);

        // Discard expired records
        if (value.expiresAt > now) {
          // Restore a complete decision
          record = value;
        } else {
          // Remove expired data from the browser
          this._removeStored();
        }
      }
    } catch (error) {
      // Report unreadable data while keeping optional services off
      this._options.onFallback?.('storage-read', this, error);
    } finally {
      // Keep revocation independent of errors thrown by fallback handlers
      this._apply(record, record !== null, source);
    }
  }

  /**
   * Replace the stored decision after an explicit action.
   * @param action Confirmed user action
   * @param choices Optional selection from the host
   * @returns {void}
   */
  private _save(action: 'accept' | 'reject' | 'save', choices?: CookiePreferences): void {
    // Ignore stale references after framework teardown
    if (CookieConsent._instances.get(this._key) === this) {
      // Timestamp the user action once
      const savedAt = Date.now();

      // Store only configured category IDs, decisions and validity information
      const record: CookieRecord = {
        version: this._options.version ?? '1',
        savedAt,
        expiresAt: savedAt + this._lifetime,
        choices: Object.fromEntries(
          Array.from(this._inputs, ([id, input]) => [
            id,
            action === 'save' ? choices?.[id] ?? input.checked : action === 'accept'
          ])
        )
      };

      // Assume memory-only storage until the store accepts the write
      let persisted = false;

      // Support browsers with restricted storage
      try {
        // Allow deliberate memory-only mode
        if (this._storage) {
          // Save refusals and approvals identically
          this._storage.setItem(this._key, JSON.stringify(record));

          // Mark this decision as durable
          persisted = true;
        }
      } catch (error) {
        // Avoid restoring an earlier approval after a failed withdrawal
        this._removeStored();

        // Surface the failed write to the host
        this._options.onFallback?.('storage-write', this, error);
      } finally {
        // Apply withdrawals even if the host's fallback handler throws
        this._apply(record, persisted, action);
      }
    }
  }

  /**
   * Forget this site's decision when storage is available.
   * @returns {void}
   */
  private _removeStored(): void {
    // Attempt a targeted deletion
    try {
      // Preserve unrelated application data
      this._storage?.removeItem(this._key);
    } catch (error) {
      // Tell the host that an older stored decision may remain
      this._options.onFallback?.('storage-remove', this, error);
    }
  }

  /**
   * Publish one frozen snapshot and schedule its expiry.
   * @param record Decision to apply or null to disable all optional services
   * @param persisted Whether the store retained this decision
   * @param source Origin of the decision
   * @returns {void}
   */
  private _apply(
    record: CookieRecord | null,
    persisted: boolean,
    source: Exclude<CookieCloseReason, 'dismiss' | 'destroy'> | 'init'
  ): void {
    // Cancel the previous record's expiry
    window.clearTimeout(this._timer);

    // Close pending edits when another decision supersedes them
    const wasOpen = this._dialog?.open;

    // Support hosts without native dialog methods
    if (wasOpen && this._dialog) {
      // Restore native keyboard focus
      this._dialog.close();
    }

    // Retain a read-only snapshot for future openings
    this._choices = record ? Object.freeze(record.choices) : null;

    // Keep long-running pages within the configured lifetime
    if (record) {
      // Start checking this record's expiry
      this._expireAt(record.expiresAt, persisted);
    }

    // Let the application start or stop individual services
    this._options.onChange?.(this._choices, persisted);

    // Keep local user actions distinct from restoration and synchronization
    if (record && source === 'accept') {
      // Report explicit approval
      this._options.onAccept?.(record.choices, persisted);
    } else if (record && source === 'reject') {
      // Report explicit refusal
      this._options.onReject?.(record.choices, persisted);
    } else if (record && source === 'save') {
      // Report an individual selection
      this._options.onSave?.(record.choices, persisted);
    } else if (source === 'reset') {
      // Report an explicit reset
      this._options.onReset?.();
    }

    // Avoid reporting a close for an already hidden dialog
    if (wasOpen && source !== 'init') {
      // Identify the action that closed the prompt
      this._options.onClose?.(source);
    }
  }

  /**
   * Split long lifetimes into delays supported by browser timers.
   * @param deadline Expiration timestamp
   * @param persisted Whether to recheck storage at expiry
   * @returns {void}
   */
  private _expireAt(deadline: number, persisted: boolean): void {
    // Recompute the delay after sleep or background throttling
    const remaining = deadline - Date.now();

    // Limit each timeout to a signed 32-bit delay
    this._timer = window.setTimeout(() => {
      // Check the deadline again when the timer fires
      if (Date.now() < deadline) {
        // Wait for the next interval
        this._expireAt(deadline, persisted);
      } else if (persisted) {
        // Preserve a newer decision saved in another tab
        this._restore('expire');
      } else {
        // Revoke a memory-only decision
        this._apply(null, false, 'expire');
      }
    }, Math.min(remaining, 2147483647));
  }

  /** Private Methods | Dialog
   ******************************************************
   */

  /**
   * Enhance the mounted language selector through the shared Materialize adapter.
   * @param picker Native selector associated with the localized label
   * @returns {Promise<void>} Completion of enhancement or native fallback
   */
  private async _enhancePicker(picker: HTMLSelectElement): Promise<void> {
    // Keep a single required selection and the menu inside the native dialog
    const field = TomSelectField.init(picker, {
      settings: {
        controlInput: null,
        onDelete: () => false,
        closeAfterSelect: true,
        onDropdownClose: () => {
          // A fast Enter or Escape can precede Tom Select's queued focus handler
          const widget = this._languageField?.tomSelect;

          // Suppress reopening only while that focus task is pending
          if (widget?.ignoreFocus) {
            // A second open and close can arrive in the same keyboard turn
            window.clearTimeout(this._pickerTimer);

            // Keep focus on the combobox without expanding the menu again
            widget.settings.openOnFocus = false;

            // Restore the usual behavior for the next interaction
            this._pickerTimer = window.setTimeout(() => (widget.settings.openOnFocus = true), 0);
          }
        }
      }
    });

    // Reuse the same field on later openings
    this._languageField = field;

    // Support plain-script consumers without the optional peer
    try {
      // Wait for the shared peer loader and generated combobox
      await field.ready;

      // Dispose a late mount after navigation or replacement
      if (this._languageField !== field) {
        // Avoid destroying a widget twice
        if (TomSelectField.getInstance(picker) === field) {
          // Remove document listeners attached after teardown
          field.destroy();
        }
      } else if (field.tomSelect && field.tomSelect.getValue() !== this.language) {
        // Respect changes made by the host while the module loaded
        field.tomSelect.setValue(this.language, true);
      }
    } catch (error) {
      // Release the adapter and preserve the original select
      field.destroy();

      // Ignore failures from an obsolete instance
      if (this._languageField === field) {
        // Keep the native control for subsequent openings
        this._picker = undefined;

        // Drop the failed adapter
        this._languageField = undefined;

        // Restore the selected language on the native fallback
        picker.value = this.language;

        // Let frameworks report missing enhancement assets
        this._options.onFallback?.('tom-select', this, error);
      }
    }
  }

  /**
   * Build the dialog from plain text and native Materialize controls.
   * @param dialog Native client-side dialog
   * @returns {void}
   */
  private _render(dialog: HTMLDialogElement): void {
    // Use the shared theme outside the legacy modal initializer
    dialog.className = 'modal cookie-consent no-autoinit';

    // Use the same dismissal path for Escape and the close button
    dialog.addEventListener('cancel', (event) => {
      // Handle the native cancel synchronously
      event.preventDefault();

      // Notify the host once
      this.close();
    });

    // Keep dismissal independent of the three decision actions
    const header = element('div', 'cookie-consent-heading');

    // Provide a keyboard-accessible dismissal control
    const close = element(
      'button',
      'btn btn-expressive btn-icon btn-icon-standard text cookie-consent-close',
      '×'
    );

    // Leave the previous choices intact
    close.addEventListener('click', () => this.close());

    // Bind translations to stable nodes so switching language preserves the active control
    const title = element('h2');

    // Keep the description separate from any policy link
    const introduction = element('p', 'cookie-consent-description');

    // Group the title and close button
    header.append(title, close);

    // Introduce the dialog
    dialog.append(header);

    // Exclude the dialog-owned field from both select initializers
    const picker = element('select', 'tomselected no-autoinit');

    // Prepare an accessible label in the selected language
    const caption = element('label');

    // Offer a language picker only when explicitly requested
    if (this._options.showLanguageSelector) {
      // Use the shared outlined field with a floating label
      const row = element('div', 'input-field outlined cookie-consent-language');

      // Keep the field unique across independent dialogs
      picker.id = 'cookie-language-' + ++CookieConsent._nextPickerId;

      // Let Tom Select transfer the label to its focusable control
      caption.htmlFor = picker.id;

      // Delay setup until the dialog has been mounted
      this._picker = picker;

      // Populate the available translations
      for (const [tag, name] of this._copy.names) {
        // Expose native language names to screen readers
        const option = element('option', '', name);

        // Configure the stable value and pronunciation
        Object.assign(option, { value: tag, lang: tag });

        // Include this language in the list
        picker.append(option);
      }

      // Keep framework and visitor language changes on the same path
      picker.addEventListener('change', () => this.setLanguage(picker.value));

      // Follow the shared Materialize input and label order
      row.append(picker, caption);

      // Display the picker before the explanation
      dialog.append(row);
    }

    // Show the translated introduction
    dialog.append(introduction);

    // Prepare an optional policy link
    const policy = element('a', 'cookie-consent-policy');

    // Offer a policy link without accepting arbitrary URL schemes
    if (this._options.policyUrl) {
      // Resolve relative paths against the current site
      const url = new URL(this._options.policyUrl, document.baseURI);

      // Allow only ordinary web links
      if (url.protocol !== 'https:' && url.protocol !== 'http:') {
        // Reject unsafe or unsupported protocols
        throw new TypeError('Cookie policy links must use HTTP or HTTPS.');
      }

      // Isolate the policy tab from the current page
      Object.assign(policy, { href: url.href, target: '_blank', rel: 'noopener noreferrer' });

      // Display the policy immediately below the introduction
      dialog.append(policy);
    }

    // Distinguish the fixed essential row from optional switches
    const essential = element('div', 'list-item cookie-consent-row');

    // Keep the essential label and status available for language updates
    const required = element('strong', 'list-content list-headline');

    // Prepare the always-on explanation
    const status = element('span', 'chip cookie-consent-status');

    // Explain why this row has no switch
    essential.append(required, status);

    // Group all purposes together
    const purposes = element('div', 'list switch cookie-consent-purposes');

    // Show essential cookies first
    purposes.append(essential);

    // Keep translated text separate from the live checkboxes
    const purposeText: HTMLElement[] = [];

    // Render one native checkbox for each optional purpose
    for (const { id } of this._options.categories) {
      // Make the entire row clickable
      const row = element('label', 'list-item list-two-line list-interactive cookie-consent-row');

      // Keep the description beside the switch
      const text = element('span', 'list-content');

      // Track the label container in the same order as the definitions
      purposeText.push(text);

      // Start new purposes switched off
      const input = element('input');

      // Enable standard keyboard interaction
      input.type = 'checkbox';

      // Track the switch without creating selectors from application data
      this._inputs.set(id, input);

      // Use the library's existing switch presentation
      row.append(text, input, element('span', 'lever'));

      // Separate each optional purpose with an inset Materialize divider
      purposes.append(element('div', 'divider divider-line divider-middle'), row);
    }

    // Prepare the decision controls
    const actions = element('div', 'cookie-consent-actions');

    // Keep global acceptance and refusal equally prominent
    const reject = element('button', 'btn btn-expressive tonal');

    // Match the refusal control
    const accept = element('button', 'btn btn-expressive tonal');

    // Offer a separate action for individual selections
    const save = element('button', 'btn btn-expressive outlined');

    // Decline all optional purposes
    reject.addEventListener('click', () => this.rejectAll());

    // Allow all displayed optional purposes
    accept.addEventListener('click', () => this.acceptAll());

    // Confirm only the checked switches
    save.addEventListener('click', () => this._save('save'));

    // Keep keyboard and visual order identical
    actions.append(reject, accept, save);

    // Complete the dialog
    dialog.append(purposes, actions);

    // Change text in place without replacing inputs, listeners or the focused picker
    this._translate = ({ language, labels, categories }) => {
      // Identify the dialog's language for assistive technology
      dialog.lang = language;

      // Keep the accessible title synchronized
      dialog.setAttribute('aria-label', labels.title);

      // Describe dismissal in the active language
      close.setAttribute('aria-label', labels.close);

      // Keep the enhanced label and original value synchronized without a second change event
      const widget = this._languageField?.tomSelect;

      // Avoid resetting the active option when the user made the change
      if (widget && widget.getValue() !== language) {
        // Silently mirror the framework's selected language
        widget.setValue(language, true);
      } else if (!widget) {
        // Support initial rendering, pending setup and native fallback
        picker.value = language;
      }

      // Update the fixed controls using plain text only
      for (const [node, text] of [
        [title, labels.title], [caption, labels.language], [introduction, labels.description],
        [policy, labels.policy], [required, labels.essential], [status, labels.alwaysOn],
        [reject, labels.reject], [accept, labels.accept], [save, labels.save]
      ] as const) {
        // Preserve the existing element
        node.textContent = text;
      }

      // Update only the descriptive text beside each switch
      categories.forEach(({ label, description }, index) =>
        purposeText[index].replaceChildren(
          element('strong', 'list-headline', label),
          element('span', 'list-supporting', description)
        )
      );
    };

    // Apply the resolved initial language
    this._translate(this._copy);
  }
}

/**
 * Create a typed element without interpreting supplied text as markup.
 * @param tag Native element name
 * @param className Materialize classes
 * @param text Plain text
 * @returns {HTMLElement} Configured element
 */
function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className = '',
  text = ''
): HTMLElementTagNameMap[K] {
  // Create the requested native element
  const result = document.createElement(tag);

  // Apply the presentation and plain text
  Object.assign(result, { className, textContent: text });

  // Return the element
  return result;
}

/** One optional purpose with a stable identifier and user-facing explanation. */
export interface CookieCategory {
  id: string;
  label: string;
  description: string;
}

/** Localizable copy, rendered as plain text. */
export interface CookieConsentLabels {
  title: string;
  description: string;
  policy: string;
  essential: string;
  alwaysOn: string;
  reject: string;
  accept: string;
  save: string;
  close: string;
  language?: string;
}

/** Partial translations for one language or region. */
export interface CookieTranslation {
  name?: string;
  labels?: Partial<CookieConsentLabels>;
  categories?: Record<string, Partial<Pick<CookieCategory, 'label' | 'description'>>>;
}

/** Synchronous adapter compatible with the browser Storage interface. */
export type CookieConsentStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

/** Reason for an application fallback. */
export type CookieFallbackReason =
  'ssr' | 'language' | 'dialog' | 'tom-select' | 'storage-read' | 'storage-write' | 'storage-remove';

/** Action that closed a visible dialog. */
export type CookieCloseReason =
  'dismiss' | 'accept' | 'reject' | 'save' | 'reset' | 'sync' | 'expire' | 'destroy';

/** Only explicit choices for optional categories appear in this snapshot. */
export type CookiePreferences = Readonly<Record<string, boolean>>;

/** Options for a single site or application. */
export interface CookieConsentOptions {
  categories: readonly CookieCategory[];
  language?: string;
  fallbackLanguage?: string;
  showLanguageSelector?: boolean;
  translations?: Record<string, CookieTranslation>;
  labels?: Partial<CookieConsentLabels>;
  policyUrl?: string;
  storageKey?: string;
  storage?: CookieConsentStorage | null;
  version?: string;
  maxAgeDays?: number;
  autoOpen?: boolean;
  onOpen?: (controller: CookieConsent) => void;
  onClose?: (reason: CookieCloseReason) => void;
  onLanguageChange?: (language: string) => void;
  onAccept?: (choices: CookiePreferences, persisted: boolean) => void;
  onReject?: (choices: CookiePreferences, persisted: boolean) => void;
  onSave?: (choices: CookiePreferences, persisted: boolean) => void;
  onReset?: () => void;
  onFallback?: (reason: CookieFallbackReason, controller: CookieConsent, error?: unknown) => void;
  /** Called on initialization, save, reset, expiry and updates in other tabs. */
  onChange?: (choices: CookiePreferences | null, persisted: boolean) => void;
}

/** Versioned data stored per origin. */
interface CookieRecord {
  version: string;
  savedAt: number;
  expiresAt: number;
  choices: CookiePreferences;
}
