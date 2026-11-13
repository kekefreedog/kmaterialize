/*!
* Materialize v2.3.3 (https://materializeweb.com)
* Copyright 2014-2026 Materialize
* MIT License (https://raw.githubusercontent.com/materializecss/materialize/master/LICENSE)
*/
var M = (function (exports) {
    'use strict';

    /**
     * Base class implementation for Materialize components.
     */
    class Component {
        /**
         * The DOM element the plugin was initialized with.
         */
        el;
        /**
         * The options the instance was initialized with.
         */
        options;
        /**
         * Constructs component instance and set everything up.
         */
        constructor(el, options, classDef) {
            // Display error if el is not a valid HTML Element
            if (!(el instanceof HTMLElement)) {
                console.error(Error(el + ' is not an HTML Element'));
            }
            // If exists, destroy and reinitialize in child
            const ins = classDef.getInstance(el);
            if (!!ins) {
                ins.destroy();
            }
            this.el = el;
        }
        /**
         * Initializes component instances.
         * @param els HTML elements.
         * @param options Component options.
         * @param classDef Class definition.
         */
        static init(els, options, classDef) {
            let instances = null;
            if (els instanceof Element) {
                instances = new classDef(els, options);
            }
            else if (!!els && els.length) {
                instances = [];
                for (let i = 0; i < els.length; i++) {
                    instances.push(new classDef(els[i], options));
                }
            }
            return instances;
        }
        /**
         * @returns default options for component instance.
         */
        static get defaults() {
            return {};
        }
        /**
         * Retrieves component instance for the given element.
         * @param el Associated HTML Element.
         */
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        static getInstance(el) {
            throw new Error('This method must be implemented.');
        }
        /**
         * Destroy plugin instance and teardown.
         */
        destroy() {
            throw new Error('This method must be implemented.');
        }
    }

    /** Compact navigation or announcement bar, optionally fixed to either viewport edge. */
    class TinyNavbar extends Component {
        _closeButton = null;
        _originalClasses;
        _originalHidden;
        static _classes = ['navbar-tiny', 'navbar-tiny-top', 'navbar-tiny-bottom', 'navbar-tiny-dismissible'];
        constructor(el, options = {}) {
            const settings = { ...TinyNavbar.defaults,
                position: el.classList.contains('navbar-tiny-bottom') ? 'bottom' : el.classList.contains('navbar-tiny-top') ? 'top' : 'inline',
                dismissible: el.classList.contains('navbar-tiny-dismissible'), ...options };
            TinyNavbar._validatePosition(settings.position);
            super(el, options, TinyNavbar);
            this.options = settings;
            this._originalClasses = TinyNavbar._classes.filter(name => el.classList.contains(name));
            this._originalHidden = el.hidden;
            el.classList.add('navbar-tiny');
            el.classList.toggle('navbar-tiny-dismissible', settings.dismissible);
            this.setPosition(settings.position);
            if (settings.dismissible) {
                const button = document.createElement('button');
                button.type = 'button';
                button.className = 'navbar-tiny-close';
                button.setAttribute('aria-label', settings.closeLabel);
                button.title = settings.closeLabel;
                const icon = document.createElement('i');
                icon.className = 'material-icons';
                icon.textContent = 'close';
                icon.setAttribute('aria-hidden', 'true');
                button.append(icon);
                button.addEventListener('click', this.close);
                el.append(button);
                this._closeButton = button;
            }
            el['M_TinyNavbar'] = this;
        }
        static get defaults() {
            return { position: 'inline', dismissible: false, closeLabel: 'Close navigation', returnFocus: null, onClose: null };
        }
        static init(els, options = {}) {
            return super.init(els, options, TinyNavbar);
        }
        static getInstance(el) { return el['M_TinyNavbar']; }
        static _validatePosition(position) {
            if (!['inline', 'top', 'bottom'].includes(position))
                throw new Error('Tiny navbar position must be inline, top, or bottom.');
        }
        get isOpen() { return !this.el.hidden; }
        getPosition() { return this.options.position; }
        setPosition(position) {
            TinyNavbar._validatePosition(position);
            this.options.position = position;
            this.el.classList.toggle('navbar-tiny-top', position === 'top');
            this.el.classList.toggle('navbar-tiny-bottom', position === 'bottom');
        }
        open() { this.el.hidden = false; }
        close = () => {
            if (!this.isOpen)
                return;
            const moveFocus = this.el.contains(document.activeElement);
            this.el.hidden = true;
            if (moveFocus) {
                const available = (node) => node.isConnected && !this.el.contains(node) && !node.closest('[hidden], [inert]') && node.getClientRects().length > 0;
                const controls = Array.from(document.querySelectorAll('a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]'))
                    .filter(node => node.tabIndex >= 0 && available(node));
                const preferred = this.options.returnFocus;
                const target = preferred && available(preferred) ? preferred
                    : controls.find(node => !!(this.el.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING)) || controls[controls.length - 1];
                if (target)
                    target.focus({ preventScroll: true });
                else {
                    const parent = this.el.parentElement;
                    if (parent) {
                        const tabindex = parent.getAttribute('tabindex');
                        parent.setAttribute('tabindex', '-1');
                        parent.focus({ preventScroll: true });
                        if (tabindex === null)
                            parent.removeAttribute('tabindex');
                        else
                            parent.setAttribute('tabindex', tabindex);
                    }
                }
            }
            this.options.onClose?.(this);
        };
        destroy() {
            this._closeButton?.removeEventListener('click', this.close);
            this._closeButton?.remove();
            for (const name of TinyNavbar._classes)
                this.el.classList.toggle(name, this._originalClasses.includes(name));
            this.el.hidden = this._originalHidden;
            delete this.el['M_TinyNavbar'];
        }
    }

    /** A sticky navbar that hides going down and returns going up. */
    class NavbarAutoHide extends Component {
        _target;
        _events = new AbortController();
        _frame = 0;
        _last = 0;
        _distance = 0;
        _direction = 0;
        _originalClasses;
        constructor(el, options = {}) {
            const settings = { ...NavbarAutoHide.defaults, ...options };
            if (!Number.isFinite(settings.tolerance) || settings.tolerance < 0)
                throw new Error('Navbar scroll tolerance must be a non-negative number.');
            if (!Number.isFinite(settings.offset) || settings.offset < 0)
                throw new Error('Navbar scroll offset must be a non-negative number.');
            if (settings.scrollTarget !== null && !(settings.scrollTarget instanceof HTMLElement))
                throw new Error('Navbar scrollTarget must be an HTMLElement or null.');
            super(el, options, NavbarAutoHide);
            this.options = settings;
            this._target = settings.scrollTarget || window;
            this._originalClasses = ['navbar-hide-on-scroll', 'is-navbar-hidden'].filter(name => el.classList.contains(name));
            el.classList.add('navbar-hide-on-scroll');
            el.classList.remove('is-navbar-hidden');
            el['M_NavbarAutoHide'] = this;
            this._last = this._position();
            const signal = this._events.signal;
            this._target.addEventListener('scroll', this._schedule, { passive: true, signal });
            window.addEventListener('resize', this._reset, { signal });
            window.addEventListener('pageshow', this._reset, { signal });
            el.addEventListener('focusin', this._reset, { signal });
            el.addEventListener('focusout', this._reset, { signal });
        }
        static get defaults() { return { scrollTarget: null, tolerance: 4, offset: 0 }; }
        static init(els, options = {}) {
            return super.init(els, options, NavbarAutoHide);
        }
        static getInstance(el) { return el['M_NavbarAutoHide']; }
        _position() {
            const target = this.options.scrollTarget;
            const max = target ? target.scrollHeight - target.clientHeight : (document.scrollingElement?.scrollHeight || 0) - window.innerHeight;
            return Math.max(0, Math.min(Math.max(0, max), target ? target.scrollTop : window.scrollY));
        }
        _reset = () => {
            cancelAnimationFrame(this._frame);
            this._frame = 0;
            this._last = this._position();
            this._distance = 0;
            this._direction = 0;
            this.el.classList.remove('is-navbar-hidden');
        };
        _schedule = () => {
            if (!this._frame)
                this._frame = requestAnimationFrame(this._update);
        };
        _update = () => {
            this._frame = 0;
            const position = this._position(), delta = position - this._last;
            this._last = position;
            if (position <= this.options.offset || this.el.contains(document.activeElement)) {
                this._reset();
                return;
            }
            if (!delta)
                return;
            const direction = Math.sign(delta);
            if (direction !== this._direction)
                this._distance = 0;
            this._direction = direction;
            this._distance += Math.abs(delta);
            if (this._distance >= this.options.tolerance) {
                this.el.classList.toggle('is-navbar-hidden', direction > 0);
                this._distance = 0;
            }
        };
        destroy() {
            this._events.abort();
            cancelAnimationFrame(this._frame);
            for (const name of ['navbar-hide-on-scroll', 'is-navbar-hidden'])
                this.el.classList.toggle(name, this._originalClasses.includes(name));
            delete this.el['M_NavbarAutoHide'];
        }
    }

    const _cache = new Map();
    async function loadPeer(spec, importer) {
        if (_cache.has(spec.specifier))
            return _cache.get(spec.specifier);
        try {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const mod = await importer();
            const resolved = mod?.default ?? mod;
            _cache.set(spec.specifier, resolved);
            return resolved;
        }
        catch {
            // fall through to the global-scope lookup below
        }
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const globalScope = typeof window !== 'undefined' ? window : undefined;
        if (globalScope && globalScope[spec.globalName]) {
            const resolved = globalScope[spec.globalName];
            _cache.set(spec.specifier, resolved);
            return resolved;
        }
        throw new Error(`kmaterialize's ${spec.feature} requires "${spec.specifier}", which isn't installed/loaded.\n` +
            `- If you're using a bundler: npm/pnpm/yarn install "${spec.specifier}".\n` +
            `- If you're using the plain <script> (no-bundler) build: add\n` +
            `    ${spec.cdnHint}\n` +
            `  before initializing this component, so window.${spec.globalName} is defined.`);
    }

    const _defaults$A = {
        thousandsSeparator: ' ',
        radix: '.',
        mapToRadix: [',']
    };
    // @implement /Users/kzarshenas/Sites/CrazyProject/CrazyPHP/src/Front/Library/Utility/Form/Number.ts
    // Masked/formatted numeric input via IMask (thousands separator, decimal
    // scale, min/max) - deliberately opts in on `type="text" data-type="number"`
    // rather than `type="number"`, so IMask can format the display value
    // (thousands separators etc.) that a native number input wouldn't allow.
    //
    // IMask is an optional peerDependency, loaded on demand via peer-loader -
    // see that file for the bundler/no-bundler resolution strategy.
    class NumberInput extends Component {
        mask;
        ready;
        constructor(el, options) {
            super(el, options, NumberInput);
            this.el.M_NumberInput = this;
            this.options = {
                ...NumberInput.defaults,
                ...options
            };
            this.ready = this._setup();
        }
        static get defaults() {
            return _defaults$A;
        }
        static init(els, options = {}) {
            return super.init(els, options, NumberInput);
        }
        static getInstance(el) {
            return el.M_NumberInput;
        }
        destroy() {
            this._destroyed = true;
            this._events?.abort();
            this._observer?.disconnect();
            this.mask?.off('accept', this.syncControls);
            this.mask?.destroy();
            if (this._controls) {
                this._controls.replaceWith(this.el);
                this._controls = undefined;
            }
            for (const [name, value] of this._originalAttributes) {
                if (value === null)
                    this.el.removeAttribute(name);
                else
                    this.el.setAttribute(name, value);
            }
            this.el.M_NumberInput = undefined;
        }
        _destroyed = false;
        _controls;
        _events;
        _observer;
        _originalAttributes = new Map();
        get stepSize() {
            const value = this.options.step ?? Number(this.el.getAttribute('step') || 1);
            return Number.isFinite(value) && value > 0 ? value : 1;
        }
        get largeStepSize() {
            const value = this.options.largeStep ?? Number(this.el.dataset.numberLargeStep || this.stepSize * 10);
            return Number.isFinite(value) && value > 0 ? value : this.stepSize * 10;
        }
        bound(name) {
            const value = this.options[name] ?? (this.el.hasAttribute(name) ? Number(this.el.getAttribute(name)) : undefined);
            return Number.isFinite(value) ? value : undefined;
        }
        decimalPlaces(value) {
            const [coefficient, exponent = '0'] = String(value).split('e');
            return Math.max(0, (coefficient.split('.')[1]?.length || 0) - Number(exponent));
        }
        /** Increase by the fine step, or the coarse step when large is true. */
        increment(large = false) { this.adjust(large ? this.largeStepSize : this.stepSize); }
        /** Decrease by the fine step, or the coarse step when large is true. */
        decrement(large = false) { this.adjust(-(large ? this.largeStepSize : this.stepSize)); }
        adjust(delta) {
            if (!this.mask || this._destroyed || this.el.matches(':disabled') || this.el.readOnly)
                return;
            const current = Number(this.mask.typedValue) || 0;
            // Round decimal steps before formatting: 0.2 + 0.1 must display 0.3.
            const precision = Math.min(15, Math.max(this.decimalPlaces(current), this.decimalPlaces(delta)));
            let next = Number((current + delta).toFixed(precision));
            next = Math.max(this.bound('min') ?? -Infinity, Math.min(this.bound('max') ?? Infinity, next));
            if (!Number.isFinite(next))
                return;
            if (next === current && this.el.value !== '')
                return;
            this.mask.typedValue = next;
            this.syncControls();
            this.el.dispatchEvent(new Event('input', { bubbles: true }));
            this.el.dispatchEvent(new Event('change', { bubbles: true }));
        }
        setupControls() {
            this._events = new AbortController();
            const signal = this._events.signal;
            for (const name of ['role', 'inputmode', 'aria-valuemin', 'aria-valuemax', 'aria-valuenow']) {
                this._originalAttributes.set(name, this.el.getAttribute(name));
            }
            this.el.setAttribute('role', 'spinbutton');
            this.el.setAttribute('inputmode', 'decimal');
            const wrapper = document.createElement('div');
            wrapper.className = 'number-input-stepper';
            this.el.before(wrapper);
            wrapper.append(this.el);
            this._controls = wrapper;
            const makeButton = (direction, large) => {
                const button = document.createElement('button');
                button.type = 'button';
                button.dataset.direction = String(direction);
                button.dataset.large = String(large);
                button.innerHTML = `<span aria-hidden="true">${direction < 0 ? large ? '«' : '‹' : large ? '»' : '›'}</span><small aria-hidden="true"></small>`;
                button.addEventListener('click', () => {
                    this.adjust(direction * (large ? this.largeStepSize : this.stepSize));
                }, { signal });
                return button;
            };
            wrapper.prepend(makeButton(-1, true), makeButton(-1, false));
            wrapper.append(makeButton(1, false), makeButton(1, true));
            this.el.addEventListener('keydown', event => {
                if (event.altKey || event.ctrlKey || event.metaKey)
                    return;
                if (!['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown'].includes(event.key))
                    return;
                event.preventDefault();
                const large = event.shiftKey || event.key.startsWith('Page');
                if (event.key === 'ArrowUp' || event.key === 'PageUp')
                    this.increment(large);
                else
                    this.decrement(large);
            }, { signal });
            this.el.addEventListener('change', () => { this.mask?.updateValue(); this.syncControls(); }, { signal });
            this.mask.on('accept', this.syncControls);
            this._observer = new MutationObserver(() => {
                this.mask?.updateOptions({ min: this.bound('min'), max: this.bound('max') });
                this.syncControls();
            });
            this._observer.observe(this.el, { attributes: true, attributeFilter: ['disabled', 'readonly', 'min', 'max', 'step', 'data-number-large-step'] });
            for (let parent = this.el.parentElement; parent; parent = parent.parentElement) {
                if (parent instanceof HTMLFieldSetElement)
                    this._observer.observe(parent, { attributes: true, attributeFilter: ['disabled'] });
            }
            this.el.form?.addEventListener('reset', () => {
                queueMicrotask(() => { if (!this._destroyed) {
                    this.mask?.updateValue();
                    this.syncControls();
                } });
            }, { signal });
            this.syncControls();
        }
        syncControls = () => {
            if (!this._controls || !this.mask)
                return;
            const value = Number(this.mask.typedValue) || 0;
            const min = this.bound('min');
            const max = this.bound('max');
            for (const [name, bound] of [['aria-valuemin', min], ['aria-valuemax', max]]) {
                if (bound === undefined)
                    this.el.removeAttribute(name);
                else
                    this.el.setAttribute(name, String(bound));
            }
            if (this.el.value === '')
                this.el.removeAttribute('aria-valuenow');
            else
                this.el.setAttribute('aria-valuenow', String(value));
            this._controls.querySelectorAll('button').forEach(button => {
                const direction = Number(button.dataset.direction);
                const step = button.dataset.large === 'true' ? this.largeStepSize : this.stepSize;
                button.setAttribute('aria-label', `${direction < 0 ? 'Decrease' : 'Increase'} by ${step}`);
                button.title = button.getAttribute('aria-label');
                button.querySelector('small').textContent = String(step);
                button.disabled = this.el.matches(':disabled') || this.el.readOnly ||
                    (this.el.value !== '' && (direction < 0 ? min !== undefined && value <= min : max !== undefined && value >= max));
            });
        };
        async _setup() {
            const IMask = await loadPeer({
                specifier: 'imask',
                globalName: 'IMask',
                feature: 'Number input (IMask) enhancement',
                cdnHint: '<script src="path/to/imask.min.js"></script> (self-hosted - copy from node_modules/imask/dist/imask.min.js, or a CDN of your choice)'
            }, () => import('imask'));
            if (this._destroyed)
                return;
            const maskOptions = {
                mask: Number,
                skipInvalid: true,
                thousandsSeparator: this.options.thousandsSeparator,
                radix: this.options.radix,
                mapToRadix: this.options.mapToRadix,
                autofix: true
            };
            const max = this.options.max ?? (this.el.hasAttribute('max') ? Number(this.el.getAttribute('max')) : undefined);
            if (max !== undefined && !Number.isNaN(max))
                maskOptions.max = max;
            const min = this.options.min ?? (this.el.hasAttribute('min') ? Number(this.el.getAttribute('min')) : undefined);
            if (min !== undefined && !Number.isNaN(min))
                maskOptions.min = min;
            const step = this.el.getAttribute('step');
            const controls = this.options.controls ?? (this.el.hasAttribute('data-number-controls') && this.el.dataset.numberControls !== 'false');
            const scale = this.options.scale ?? (controls ? Math.max(this.decimalPlaces(this.stepSize), this.decimalPlaces(this.largeStepSize)) : step?.includes('.') ? step.split('.').at(-1)?.length : undefined);
            if (scale !== undefined)
                maskOptions.scale = scale;
            this.mask = IMask(this.el, maskOptions);
            if (controls)
                this.setupControls();
        }
    }

    /** Optional Maskito enhancement for native text inputs. */
    class MaskitoInput extends Component {
        mask;
        ready;
        _core;
        _maskOptions;
        _destroyed = false;
        _form;
        _resetTimer;
        constructor(el, options) {
            if (!['text', 'tel', 'search', 'url', 'password'].includes(el.type)) {
                throw new TypeError('MaskitoInput requires a text, tel, search, url, or password input. Use inputmode for a numeric keyboard.');
            }
            const markup = MaskitoInput._readMarkup(el);
            super(el, options, MaskitoInput);
            this.el['M_MaskitoInput'] = this;
            this.options = { ...MaskitoInput.defaults, ...markup, ...options };
            this._form = el.form;
            this.ready = this._setup().catch(error => { this.destroy(); throw error; });
        }
        static get defaults() { return { preset: 'pattern' }; }
        static init(els, options = {}) {
            return super.init(els, options, MaskitoInput);
        }
        static getInstance(el) { return el['M_MaskitoInput']; }
        static _readMarkup(el) {
            let json = {};
            if (el.dataset.maskitoOptions) {
                const value = JSON.parse(el.dataset.maskitoOptions);
                if (!value || typeof value !== 'object' || Array.isArray(value))
                    throw new TypeError('data-maskito-options must be a JSON object.');
                json = value;
            }
            return {
                preset: (el.dataset.maskito || 'pattern'),
                pattern: el.dataset.maskitoPattern,
                ...json
            };
        }
        async _options() {
            const custom = this.options.maskOptions;
            let base;
            if (custom?.mask !== undefined) {
                base = { mask: custom.mask };
            }
            else if (this.options.preset === 'pattern') {
                if (!this.options.pattern)
                    throw new TypeError('Provide a pattern or maskOptions.mask for MaskitoInput.');
                const tokens = { '#': /\d/, A: /[a-zA-Z]/, '*': /[a-zA-Z0-9]/ };
                const expression = [];
                let escaped = false;
                for (const character of this.options.pattern) {
                    if (escaped) {
                        expression.push(character);
                        escaped = false;
                    }
                    else if (character === '\\')
                        escaped = true;
                    else
                        expression.push(tokens[character] || character);
                }
                if (escaped)
                    throw new TypeError('A Maskito pattern cannot end with an unpaired backslash.');
                base = { mask: expression };
            }
            else {
                if (!['number', 'date', 'time'].includes(this.options.preset || ''))
                    throw new TypeError(`Unknown MaskitoInput preset: ${this.options.preset}`);
                const kit = await loadPeer({
                    specifier: '@maskito/kit', globalName: 'MaskitoKit', feature: 'MaskitoInput number/date/time presets',
                    cdnHint: 'Bundle @maskito/kit with your application, or expose its exports as window.MaskitoKit.'
                }, () => import('@maskito/kit'));
                if (this.options.preset === 'number')
                    base = kit.maskitoNumber(this.options.number ?? {});
                else if (this.options.preset === 'date')
                    base = kit.maskitoDate(this.options.date ?? { mode: 'dd/mm/yyyy', separator: '/' });
                else
                    base = kit.maskitoTime(this.options.time ?? { mode: 'HH:MM' });
            }
            return {
                ...base, ...custom,
                preprocessors: [...(custom?.preprocessors || []), ...(base.preprocessors || [])],
                postprocessors: [...(base.postprocessors || []), ...(custom?.postprocessors || [])],
                plugins: [...(base.plugins || []), ...(custom?.plugins || [])]
            };
        }
        async _setup() {
            const core = await loadPeer({
                specifier: '@maskito/core', globalName: 'MaskitoCore', feature: 'MaskitoInput',
                cdnHint: 'Bundle @maskito/core with your application, or expose its exports as window.MaskitoCore.'
            }, () => import('@maskito/core'));
            if (this._destroyed)
                return;
            const options = await this._options();
            if (this._destroyed)
                return;
            // An explicitly selected Maskito input must have only one masking engine.
            NumberInput.getInstance(this.el)?.destroy();
            this._core = core;
            this._maskOptions = options;
            this.el.value = core.maskitoTransform(this.el.value, options);
            this.mask = new core.Maskito(this.el, options);
            this._form?.addEventListener('reset', this._onReset);
        }
        /** Set and format a value, emitting a normal input event by default. */
        async setValue(value, emit = true) {
            await this.ready;
            if (this._destroyed)
                return;
            const formatted = this._core.maskitoTransform(value, this._maskOptions);
            if (emit)
                this._core.maskitoUpdateElement(this.el, formatted);
            else
                this.el.value = formatted;
        }
        /** Normalize a value assigned through input.value without emitting input. */
        async refresh() { await this.setValue(this.el.value, false); }
        /** The native, formatted string. Use Maskito kit parsers for typed values. */
        getValue() { return this.el.value; }
        _onReset = () => {
            clearTimeout(this._resetTimer);
            this._resetTimer = setTimeout(() => {
                if (!this._destroyed)
                    this.el.value = this._core.maskitoTransform(this.el.value, this._maskOptions);
            }, 0);
        };
        destroy() {
            if (this._destroyed)
                return;
            this._destroyed = true;
            clearTimeout(this._resetTimer);
            this._form?.removeEventListener('reset', this._onReset);
            this.mask?.destroy();
            this.mask = undefined;
            if (MaskitoInput.getInstance(this.el) === this)
                this.el['M_MaskitoInput'] = undefined;
        }
    }

    const tokenExpressions = { '#': '[0-9]', A: '[a-zA-Z]', '*': '[a-zA-Z0-9]' };
    const escapePattern = (value) => value.replace(/[\\^$.*+?()[\]{}|/\-]/g, '\\$&');
    /** A single accessible native input, rendered as Material OTP/PIN slots. Requires @maskito/core. */
    class OtpInput extends Component {
        ready;
        _mask;
        _wrapper;
        _cells = [];
        _slots;
        _attributes = new Map();
        _observer;
        _form;
        _resetTimer;
        _destroyed = false;
        _lastComplete = '';
        _hadClass;
        constructor(el, options = {}) {
            if (!['text', 'tel', 'password'].includes(el.type))
                throw new TypeError('OtpInput requires a text, tel, or password input.');
            const settings = { ...OtpInput.defaults, ...OtpInput._markup(el), ...options };
            if (!['left', 'center', 'right'].includes(settings.align))
                throw new TypeError('Unknown OTP alignment.');
            if (!['digits', 'alphanumeric'].includes(settings.characters))
                throw new TypeError('Unknown OTP character set.');
            if (!Number.isInteger(settings.groupSize) || settings.groupSize < 0 || settings.groupSize > 32)
                throw new TypeError('OTP groupSize must be an integer between 0 and 32.');
            if (settings.length !== undefined && (!Number.isInteger(settings.length) || settings.length < 1 || settings.length > 32))
                throw new TypeError('OTP length must be an integer between 1 and 32.');
            const pattern = settings.pattern ?? (settings.characters === 'alphanumeric' ? '*' : '#').repeat(settings.length ?? 6);
            const slots = [];
            let escaped = false;
            for (const char of pattern) {
                if (!escaped && char === '\\') {
                    escaped = true;
                    continue;
                }
                const expression = !escaped && tokenExpressions[char];
                if (char.length !== 1)
                    throw new TypeError('OTP patterns support single UTF-16 code-unit characters.');
                slots.push({ index: slots.length, expression: expression || escapePattern(char), ...(!expression ? { literal: char } : {}) });
                escaped = false;
            }
            const length = slots.filter(slot => slot.literal === undefined).length;
            if (escaped || length < 1 || length > 32 || slots.length > 64)
                throw new TypeError('OTP pattern must contain 1–32 editable slots and at most 64 characters, with paired escapes.');
            if (settings.pattern && settings.length !== undefined && settings.length !== length)
                throw new TypeError('OTP length must match the editable slots in the pattern.');
            // Validate before replacing an existing instance.
            super(el, options, OtpInput);
            this.el['M_OtpInput'] = this;
            this.options = { ...settings, pattern, length };
            this._slots = slots;
            this._form = el.form;
            this._hadClass = el.classList.contains('otp-input-native');
            this.ready = this._setup().catch(error => { this.destroy(); throw error; });
        }
        static get defaults() { return { characters: 'digits', groupSize: 0, align: 'center' }; }
        static init(els, options = {}) {
            return super.init(els, options, OtpInput);
        }
        static getInstance(el) { return el['M_OtpInput']; }
        static _markup(el) {
            return {
                ...(el.dataset.otpAlign !== undefined ? { align: el.dataset.otpAlign } : {}),
                ...(el.dataset.otpLength !== undefined ? { length: Number(el.dataset.otpLength) } : {}),
                ...(el.dataset.otpPattern !== undefined ? { pattern: el.dataset.otpPattern } : {}),
                ...(el.dataset.otpGroupSize !== undefined ? { groupSize: Number(el.dataset.otpGroupSize) } : {}),
                ...(el.dataset.otpCharacters ? { characters: el.dataset.otpCharacters } : {}),
                ...(el.dataset.otpMasked !== undefined ? { masked: el.dataset.otpMasked !== 'false' } : {})
            };
        }
        _setAttribute(name, value) {
            this._attributes.set(name, this.el.getAttribute(name));
            this.el.setAttribute(name, value);
        }
        async _setup() {
            this._mask = MaskitoInput.init(this.el, {
                preset: 'pattern', pattern: this.options.pattern,
                maskOptions: { overwriteMode: 'replace', ...this.options.maskOptions, mask: this._slots.map(slot => slot.literal ?? new RegExp(slot.expression)) }
            });
            await this._mask.ready;
            if (this._destroyed)
                return;
            this._setAttribute('maxlength', String(this._slots.length));
            if (!this.el.hasAttribute('pattern'))
                this._setAttribute('pattern', this._slots.map(slot => slot.expression).join(''));
            if (!this.el.hasAttribute('inputmode'))
                this._setAttribute('inputmode', this._slots.every(slot => slot.literal !== undefined || slot.expression === '[0-9]') ? 'numeric' : 'text');
            if (this.options.masked !== undefined)
                this._setAttribute('type', this.options.masked ? 'password' : 'text');
            if (!this.el.hasAttribute('autocomplete'))
                this._setAttribute('autocomplete', this.el.type === 'password' ? 'off' : 'one-time-code');
            if (!this.el.hasAttribute('spellcheck'))
                this._setAttribute('spellcheck', 'false');
            if (!this.el.hasAttribute('autocapitalize'))
                this._setAttribute('autocapitalize', 'off');
            const wrapper = this._wrapper = document.createElement('div');
            wrapper.className = 'otp-input';
            wrapper.dir = 'ltr';
            wrapper.dataset.otpAlign = this.options.align;
            const cells = document.createElement('div');
            cells.className = 'otp-input-slots';
            cells.setAttribute('aria-hidden', 'true');
            let editableIndex = 0;
            for (const slot of this._slots) {
                const cell = document.createElement('span');
                cell.className = slot.literal !== undefined ? 'otp-input-separator' : 'otp-input-slot';
                if (slot.literal !== undefined)
                    cell.textContent = slot.literal;
                else {
                    if (this.options.groupSize && editableIndex && editableIndex % this.options.groupSize === 0)
                        cell.classList.add('otp-input-group-start');
                    editableIndex++;
                }
                cells.append(cell);
                this._cells.push({ slot, el: cell });
            }
            this.el.before(wrapper);
            wrapper.append(this.el, cells);
            this.el.classList.add('otp-input-native');
            // Register after Maskito so all displays and completion events see the formatted value.
            this.el.addEventListener('input', this._onInput);
            for (const event of ['focus', 'blur', 'keyup', 'click', 'select'])
                this.el.addEventListener(event, this._onSelection);
            this.el.addEventListener('invalid', this._onInvalid);
            document.addEventListener('selectionchange', this._onSelection);
            wrapper.addEventListener('pointerdown', this._onPointerDown);
            this._form?.addEventListener('reset', this._onReset);
            this._observer = new MutationObserver(() => this._render(false));
            this._observer.observe(this.el, { attributes: true, attributeFilter: ['type', 'disabled', 'readonly', 'aria-invalid'] });
            this._render(false);
        }
        getValue() { return this.el.value; }
        /** Editable characters only; pattern separators are omitted. */
        getUnmaskedValue() { return this._slots.filter(slot => slot.literal === undefined).map(slot => this.el.value[slot.index] || '').join(''); }
        isComplete() { return new RegExp(`^(?:${this._slots.map(slot => slot.expression).join('')})$`).test(this.el.value); }
        async setValue(value, emit = true) {
            await this.ready;
            if (this._destroyed)
                return;
            await this._mask.setValue(value, emit);
            this._render(false);
        }
        async clear(emit = true) { await this.setValue('', emit); }
        async refresh() {
            await this.ready;
            if (this._destroyed)
                return;
            await this._mask.refresh();
            this._render(false);
        }
        focus() { if (!this._destroyed)
            this.el.focus(); }
        _onInput = () => {
            if (this._wrapper)
                this._wrapper.removeAttribute('data-invalid');
            this._render(true);
        };
        _onSelection = () => { this._render(false); };
        _onInvalid = () => { this._wrapper?.setAttribute('data-invalid', 'true'); };
        _onReset = () => {
            clearTimeout(this._resetTimer);
            this._resetTimer = setTimeout(() => {
                this._wrapper?.removeAttribute('data-invalid');
                this._render(false);
            }, 0);
        };
        _onPointerDown = (event) => {
            if (event.button !== 0 || this.el.matches(':disabled'))
                return;
            const cells = this._cells.filter(cell => cell.slot.literal === undefined);
            let nearest = cells[0], distance = Infinity;
            for (const cell of cells) {
                const rect = cell.el.getBoundingClientRect();
                const next = Math.abs(event.clientX - (rect.left + rect.width / 2)) + Math.abs(event.clientY - (rect.top + rect.height / 2));
                if (next < distance) {
                    nearest = cell;
                    distance = next;
                }
            }
            event.preventDefault();
            this.el.focus();
            const index = Math.min(nearest.slot.index, this.el.value.length);
            this.el.setSelectionRange(index, Math.min(index + 1, this.el.value.length));
            this._render(false);
        };
        _render(emit) {
            if (this._destroyed || !this._wrapper)
                return;
            const focused = document.activeElement === this.el;
            const start = this.el.selectionStart ?? 0, end = this.el.selectionEnd ?? start;
            const editable = this._cells.filter(cell => cell.slot.literal === undefined);
            const active = editable.find(cell => cell.slot.index >= start) ?? editable[editable.length - 1];
            for (const cell of editable) {
                const value = this.el.value[cell.slot.index] || '';
                cell.el.textContent = value ? (this.el.type === 'password' ? '•' : value) : '';
                cell.el.classList.toggle('is-active', focused && cell === active);
                cell.el.classList.toggle('is-selected', focused && cell.slot.index >= start && cell.slot.index < end);
                cell.el.classList.toggle('is-filled', !!value);
            }
            this._wrapper.classList.toggle('is-complete', this.isComplete());
            const complete = this.isComplete() ? this.el.value : '';
            const changed = complete !== this._lastComplete;
            this._lastComplete = complete;
            if (emit && complete && changed) {
                this.el.dispatchEvent(new CustomEvent('otpcomplete', { bubbles: true, detail: { value: complete, unmaskedValue: this.getUnmaskedValue() } }));
                this.options.onComplete?.(complete, this);
            }
        }
        destroy() {
            if (this._destroyed)
                return;
            this._destroyed = true;
            clearTimeout(this._resetTimer);
            this._observer?.disconnect();
            this._mask?.destroy();
            this.el.removeEventListener('input', this._onInput);
            for (const event of ['focus', 'blur', 'keyup', 'click', 'select'])
                this.el.removeEventListener(event, this._onSelection);
            this.el.removeEventListener('invalid', this._onInvalid);
            document.removeEventListener('selectionchange', this._onSelection);
            this._wrapper?.removeEventListener('pointerdown', this._onPointerDown);
            this._form?.removeEventListener('reset', this._onReset);
            if (this._wrapper?.contains(this.el))
                this._wrapper.replaceWith(this.el);
            else
                this._wrapper?.remove();
            if (!this._hadClass)
                this.el.classList.remove('otp-input-native');
            for (const [name, value] of this._attributes) {
                if (value === null)
                    this.el.removeAttribute(name);
                else
                    this.el.setAttribute(name, value);
            }
            if (OtpInput.getInstance(this.el) === this)
                this.el['M_OtpInput'] = undefined;
        }
    }

    let sequence$2 = 0;
    function uniqueId() {
        let id;
        do {
            id = `m-rich-textarea-${++sequence$2}`;
        } while (document.getElementById(id));
        return id;
    }
    /** Quill enhancement of a native textarea, including form value synchronization. */
    class RichTextarea extends Component {
        quill;
        ready;
        _wrapper;
        _error;
        _observer;
        _form;
        _labels = [];
        _labelIds = [];
        _hidden;
        _ariaHidden;
        _destroyed = false;
        _updating = false;
        _dirty = false;
        _invalid = false;
        _lastValue = '';
        _resetTimer;
        _blurTimer;
        constructor(el, options) {
            super(el, options, RichTextarea);
            this.el['M_RichTextarea'] = this;
            this.options = {
                ...RichTextarea.defaults,
                valueFormat: el.dataset.valueFormat === 'text' ? 'text' : 'html',
                ...options
            };
            this._form = el.form;
            this._hidden = el.getAttribute('hidden');
            this._ariaHidden = el.getAttribute('aria-hidden');
            this.ready = this._setup().catch(error => { this.destroy(); throw error; });
        }
        static get defaults() {
            return {
                valueFormat: 'html',
                toolbar: [
                    [{ header: [1, 2, 3, false] }],
                    ['bold', 'italic', 'underline', 'strike'],
                    [{ list: 'ordered' }, { list: 'bullet' }],
                    ['blockquote', 'link', 'clean']
                ],
                formats: ['header', 'bold', 'italic', 'underline', 'strike', 'list', 'blockquote', 'link']
            };
        }
        static init(els, options = {}) {
            return super.init(els, options, RichTextarea);
        }
        static getInstance(el) { return el['M_RichTextarea']; }
        async _setup() {
            const QuillCtor = await loadPeer({
                specifier: 'quill', globalName: 'Quill', feature: 'RichTextarea',
                cdnHint: '<link rel="stylesheet" href="path/to/quill.snow.css"> (before materialize.css)\n<script src="path/to/quill.js"></script>'
            }, () => import('quill'));
            if (this._destroyed)
                return;
            const wrapper = document.createElement('div');
            this._wrapper = wrapper;
            wrapper.className = 'rich-textarea';
            if (this.options.fontFamily)
                wrapper.style.setProperty('--rich-textarea-font-family', this.options.fontFamily);
            const editor = document.createElement('div');
            const error = document.createElement('div');
            this._error = error;
            error.className = 'rich-textarea-error';
            error.id = uniqueId();
            error.hidden = true;
            error.setAttribute('role', 'alert');
            wrapper.append(editor, error);
            this.el.after(wrapper);
            this.quill = new QuillCtor(editor, {
                theme: 'snow', bounds: wrapper,
                placeholder: this.options.placeholder ?? this.el.placeholder,
                formats: this.options.formats,
                modules: { toolbar: this.options.toolbar, history: { userOnly: true } }
            });
            this._labels = Array.from(this.el.labels || []);
            this._labels.forEach(label => {
                if (!label.id) {
                    label.id = uniqueId();
                    this._labelIds.push({ label, id: label.id });
                }
                label.addEventListener('click', this._onLabelClick);
            });
            this._labelToolbar();
            this.quill.root.setAttribute('role', 'textbox');
            this.quill.root.setAttribute('aria-multiline', 'true');
            this.quill.on('text-change', this._onTextChange);
            wrapper.addEventListener('focusout', this._onBlur);
            this.el.addEventListener('input', this._onNativeInput);
            this.el.addEventListener('change', this._onNativeInput);
            this.el.addEventListener('invalid', this._onInvalid);
            this._form?.addEventListener('reset', this._onReset);
            this._observer = new MutationObserver(() => this.refresh());
            this._observer.observe(this.el, { attributes: true, attributeFilter: [
                    'disabled', 'readonly', 'required', 'placeholder', 'aria-label', 'aria-labelledby', 'aria-describedby', 'aria-invalid'
                ] });
            let ancestor = this.el.parentElement;
            while (ancestor) {
                if (ancestor instanceof HTMLFieldSetElement)
                    this._observer.observe(ancestor, { attributes: true, attributeFilter: ['disabled'] });
                ancestor = ancestor.parentElement;
            }
            this.setValue(this.el.value, false);
            this.quill.history.clear();
            this.el.hidden = true;
            this.el.setAttribute('aria-hidden', 'true');
            this.refresh();
        }
        _labelToolbar() {
            const toolbar = this._wrapper?.querySelector('.ql-toolbar');
            if (!toolbar)
                return;
            toolbar.querySelectorAll('select').forEach(select => select.classList.add('no-autoinit'));
            toolbar.setAttribute('role', 'group');
            toolbar.setAttribute('aria-label', 'Text formatting');
            const names = { header: 'Heading', bold: 'Bold', italic: 'Italic', underline: 'Underline', strike: 'Strikethrough', list: 'List', blockquote: 'Block quote', link: 'Insert link', clean: 'Clear formatting' };
            toolbar.querySelectorAll('button').forEach(button => {
                const format = Array.from(button.classList).find(name => name.startsWith('ql-'))?.slice(3) || 'format';
                const label = `${names[format] || format}${button.value ? `: ${button.value}` : ''}`;
                button.type = 'button';
                button.setAttribute('aria-label', label);
                button.title = label;
            });
            toolbar.querySelectorAll('.ql-picker').forEach(picker => {
                const format = Array.from(picker.classList).find(name => name !== 'ql-picker' && name.startsWith('ql-'))?.slice(3) || 'format';
                picker.querySelector('.ql-picker-label')?.setAttribute('aria-label', names[format] || format);
                picker.querySelectorAll('.ql-picker-item').forEach(item => {
                    item.setAttribute('aria-label', item.dataset.label || (item.dataset.value ? `${names[format] || format} ${item.dataset.value}` : 'Normal text'));
                });
            });
        }
        /** Refresh native value, state and accessible labels after programmatic changes. */
        refresh() {
            if (!this.quill || this._destroyed)
                return;
            if (this.el.value !== this._lastValue)
                this.setValue(this.el.value, false);
            const disabled = this.el.matches(':disabled');
            const readOnly = this.el.readOnly;
            this.quill.enable(!disabled && !readOnly);
            this._wrapper.classList.toggle('is-disabled', disabled);
            this._wrapper.classList.toggle('is-readonly', readOnly);
            const toolbar = this._wrapper.querySelector('.ql-toolbar');
            if (toolbar) {
                toolbar.inert = disabled || readOnly;
                toolbar.setAttribute('aria-disabled', String(disabled || readOnly));
            }
            const root = this.quill.root;
            root.setAttribute('aria-disabled', String(disabled));
            root.setAttribute('aria-readonly', String(readOnly));
            root.setAttribute('aria-required', String(this.el.required));
            root.setAttribute('tabindex', disabled ? '-1' : '0');
            const labelledBy = this.el.getAttribute('aria-labelledby') || (!this.options.label && !this.el.hasAttribute('aria-label') ? this._labels.map(label => label.id).join(' ') : '');
            if (labelledBy) {
                root.setAttribute('aria-labelledby', labelledBy);
                root.removeAttribute('aria-label');
            }
            else {
                root.removeAttribute('aria-labelledby');
                root.setAttribute('aria-label', this.options.label || this.el.getAttribute('aria-label') || 'Rich text editor');
            }
            root.setAttribute('aria-describedby', [this.el.getAttribute('aria-describedby'), this._error.id].filter(Boolean).join(' '));
            root.dataset.placeholder = this.options.placeholder ?? this.el.placeholder;
            this._updateValidity();
        }
        /** Set serialized content. Call after ready to update both editor and textarea. */
        setValue(value, emit = true) {
            this.el.value = value;
            if (!this.quill || this._destroyed)
                return;
            if (this.options.valueFormat === 'text')
                this.quill.setText(value, 'silent');
            else
                this.quill.setContents(this.quill.clipboard.convert({ html: value }), 'silent');
            this._sync(emit);
        }
        getValue() { return this.el.value; }
        getHTML() { return this.quill ? this._isEmpty() ? '' : this.quill.getSemanticHTML() : ''; }
        getText() { return this.quill?.getText().replace(/\n$/, '') || ''; }
        focus() { if (!this.el.matches(':disabled'))
            this.quill?.focus(); }
        _isEmpty() {
            return !this.quill.getText().trim() && !this.quill.getContents().ops.some(op => typeof op.insert === 'object');
        }
        _sync(emit) {
            if (!this.quill || this._destroyed)
                return;
            this.el.value = this._isEmpty() ? '' : this.options.valueFormat === 'text' ? this.getText() : this.quill.getSemanticHTML();
            this._lastValue = this.el.value;
            this._updateValidity();
            if (emit) {
                this._dirty = true;
                this._updating = true;
                try {
                    this.el.dispatchEvent(new Event('input', { bubbles: true }));
                }
                finally {
                    this._updating = false;
                }
            }
        }
        _updateValidity() {
            if (!this.quill || !this._error)
                return;
            if (this.el.validity.valid)
                this._invalid = false;
            const invalid = this._invalid || this.el.getAttribute('aria-invalid') === 'true';
            this.quill.root.setAttribute('aria-invalid', String(invalid));
            this._wrapper.classList.toggle('is-invalid', invalid);
            this._error.textContent = this._invalid ? this.el.validationMessage : '';
            this._error.hidden = !this._error.textContent;
        }
        _onTextChange = () => this._sync(true);
        _onNativeInput = () => { if (!this._updating)
            this.setValue(this.el.value, false); };
        _onLabelClick = (event) => {
            if (event.target instanceof Node && this._wrapper?.contains(event.target))
                return;
            event.preventDefault();
            this.focus();
        };
        _onInvalid = (event) => {
            event.preventDefault();
            this._invalid = true;
            this._updateValidity();
            this.focus();
        };
        _onBlur = () => {
            clearTimeout(this._blurTimer);
            this._blurTimer = setTimeout(() => {
                if (!this._dirty || this._wrapper?.contains(document.activeElement))
                    return;
                this._dirty = false;
                this._updating = true;
                try {
                    this.el.dispatchEvent(new Event('change', { bubbles: true }));
                }
                finally {
                    this._updating = false;
                }
            }, 0);
        };
        _onReset = () => {
            clearTimeout(this._resetTimer);
            this._resetTimer = setTimeout(() => {
                if (this._destroyed)
                    return;
                this._invalid = false;
                this._dirty = false;
                this.setValue(this.el.value, false);
                this.quill?.history.clear();
            }, 0);
        };
        destroy() {
            if (this._destroyed)
                return;
            this._destroyed = true;
            clearTimeout(this._resetTimer);
            clearTimeout(this._blurTimer);
            this._observer?.disconnect();
            this.quill?.off('text-change', this._onTextChange);
            this.quill?.disable();
            // Quill has no destroy API. Detach Parchment's observer and remove owned DOM.
            this.quill?.scroll.detach();
            this._wrapper?.removeEventListener('focusout', this._onBlur);
            this._wrapper?.remove();
            this.el.removeEventListener('input', this._onNativeInput);
            this.el.removeEventListener('change', this._onNativeInput);
            this.el.removeEventListener('invalid', this._onInvalid);
            this._form?.removeEventListener('reset', this._onReset);
            this._labels.forEach(label => label.removeEventListener('click', this._onLabelClick));
            this._labelIds.forEach(({ label, id }) => { if (label.id === id)
                label.removeAttribute('id'); });
            if (this._hidden === null)
                this.el.removeAttribute('hidden');
            else
                this.el.setAttribute('hidden', this._hidden);
            if (this._ariaHidden === null)
                this.el.removeAttribute('aria-hidden');
            else
                this.el.setAttribute('aria-hidden', this._ariaHidden);
            if (RichTextarea.getInstance(this.el) === this)
                this.el['M_RichTextarea'] = undefined;
            this.quill = undefined;
        }
    }

    /**
     * Front
     *
     * Front TS scripts for your Crazy App.
     *
     * @package    kzarshenas/crazyphp
     * @author     kekefreedog <kevin.zarshenas@gmail.com>
     * @copyright  2022-2026 Kévin Zarshenas
     */
    /**
     * Kmcomponent
     *
     * Reactive web components using compiled Handlebars templates and SCSS styles.
     * Supports light DOM projection or native slots inside an open shadow root.
     *
     * @package    kzarshenas/crazyphp
     * @author     kekefreedog <kevin.zarshenas@gmail.com>
     * @copyright  2022-2026 Kévin Zarshenas
     */
    class Kmcomponent extends (typeof HTMLElement === "undefined" ? class {
    } : HTMLElement) {
        /** Static Parameters
         ******************************************************
         */
        /** @var properties Property schema, available before custom element registration */
        static properties = {};
        /** @var template Compiled HBS function, HTML string, or module export */
        static template = "";
        /** @var styles Compiled CSS, context function, or css-loader export */
        static styles = "";
        /** @var options Default rendering mode for instances of the component */
        static options = { shadow: false };
        /** Parameters
         ******************************************************
         */
        /** @var renderRoot Query this element or shadow root in component hooks */
        renderRoot;
        /** @var updateComplete Resolves true after rendering, false if disconnected before the update */
        updateComplete = Promise.resolve(false);
        /** Private Parameters
         ******************************************************
         */
        /** @var _values Current typed values, independent from the static schema */
        _values = Object.create(null);
        /** @var _initialized Whether defaults have been validated and copied */
        _initialized = false;
        /** @var _pending Whether a render microtask is already queued */
        _pending = false;
        /** @var _reflecting Prevent attribute reflection from feeding back into property updates */
        _reflecting = false;
        /** @var _template Optional template override for this instance */
        _template;
        /** @var _styles Optional stylesheet override for this instance */
        _styles;
        /** @var _cleanups Resources to release before rerendering or disconnecting */
        _cleanups = [];
        /** @var _observer Observer for light DOM child changes */
        _observer = null;
        /** @var _children Supplied child nodes in their projection order */
        _children = [];
        /** @var _ownedRoots Template roots, excluded when collecting supplied children */
        _ownedRoots = new Set();
        /** @var _slots Light DOM insertion points and their original fallback content */
        _slots = [];
        /** @var _parking Retained children without a matching light DOM slot */
        _parking;
        /**
         * Constructor
         *
         * Choose the rendering root without reading attributes or supplied children.
         * Subclass fields are initialized after this constructor returns.
         *
         * @param options Rendering options overriding the static defaults
         */
        constructor(options = {}) {
            // Construct the native element before accessing the subclass configuration.
            super();
            // Constructor options take precedence over the component's static defaults.
            const configuration = { ...this.component.options, ...options };
            this.renderRoot = configuration.shadow ? this.attachShadow({ mode: "open" }) : this;
            // Keep unmatched light DOM children alive without displaying them.
            this._parking = this.ownerDocument.createDocumentFragment();
        }
        /** Methods | Events
         ******************************************************
         */
        /**
         * Post Render
         *
         * Called after the generated markup and projected children have been mounted.
         * Override to install event handlers or widgets, paired with onCleanup().
         *
         * @return void
         */
        postRender() {
            // Component subclasses can attach their behavior after rendering.
        }
        /**
         * On Cleanup
         *
         * Register a resource disposer for the current rendered content.
         *
         * @param cleanup Callback executed before rerendering or disconnecting
         * @return void
         */
        onCleanup(cleanup) {
            this._cleanups.push(cleanup);
        }
        /** Public Methods | Properties
         ******************************************************
         */
        /**
         * Get Property
         *
         * Read a typed value, initializing per-instance defaults when necessary.
         *
         * @param name Declared property name
         * @return Current property value
         * @throws TypeError When the property is not declared
         */
        getProperty(name) {
            this.definition(name);
            this.initialize();
            return this._values[name];
        }
        /**
         * Set Property
         *
         * Update a typed value and optionally reflect it to the mapped HTML attribute.
         * Programmatic values must already match the declared type.
         *
         * @param name Declared property name
         * @param value New typed value
         * @return void
         * @throws TypeError When the value is invalid or cannot be serialized
         */
        setProperty(name, value) {
            const property = this.definition(name);
            this.initialize();
            if (!this.valid(value, property))
                throw new TypeError(`Invalid component property: ${name}`);
            const attribute = this.component.attributeName(name, property);
            // Serialize before changing state: circular JSON must not partially update it.
            const serialized = property.reflect && attribute !== null
                ? property.type === "array" || property.type === "object" ? JSON.stringify(value)
                    : String(value)
                : null;
            const changed = !Object.is(this._values[name], value);
            this._values[name] = value;
            // Reflected writes must not trigger a second conversion or render request.
            if (serialized !== null && attribute !== null) {
                this._reflecting = true;
                try {
                    if (this.getAttribute(attribute) !== serialized)
                        this.setAttribute(attribute, serialized);
                }
                finally {
                    this._reflecting = false;
                }
            }
            if (changed)
                this.requestUpdate();
        }
        /** Public Methods | Rendering
         ******************************************************
         */
        /**
         * Set Html And Css
         *
         * Override the static assets for one instance, including constructor-based setup.
         *
         * @param html HTML string, compiled template, or module export
         * @param css CSS string, context function, or css-loader export
         * @return void
         */
        setHtmlAndCss(html, css) {
            this._template = html;
            this._styles = css;
            this.requestUpdate();
        }
        /**
         * Render
         *
         * Evaluate the template without mounting it or changing supplied children.
         * Styles are mounted separately during the scheduled update.
         *
         * @return Rendered HTML
         */
        render() {
            let template = this._template ?? this.component.template;
            while (typeof template === "object")
                template = template.default;
            return typeof template === "function" ? template(this.prepareContext()) : template;
        }
        /**
         * Request Update
         *
         * Batch synchronous changes into one render microtask.
         * Changes made while disconnected are rendered on the next connection.
         *
         * @return Promise resolving whether the queued update rendered
         */
        requestUpdate() {
            // Reuse the pending update so synchronous property changes render together.
            if (this._pending)
                return this.updateComplete;
            this._pending = true;
            this.updateComplete = Promise.resolve().then(() => {
                // Release the queue before rendering so hooks can request a later update.
                this._pending = false;
                if (!this.isConnected)
                    return false;
                this.update();
                return true;
            });
            return this.updateComplete;
        }
        /** Protected Methods
         ******************************************************
         */
        /**
         * Prepare Context
         *
         * Build the template data using the existing attributes/name convention.
         * Override to add component-specific context.
         *
         * @return Template context
         */
        prepareContext() {
            this.initialize();
            return { attributes: { ...this._values }, name: this.localName };
        }
        /** Private Methods | Properties
         ******************************************************
         */
        /**
         * Get Component
         *
         * Access declarations on the concrete subclass rather than instance fields.
         *
         * @return Component constructor
         */
        get component() {
            return this.constructor;
        }
        /**
         * Get Definition
         *
         * Resolve an own schema entry, rejecting undeclared property names.
         *
         * @param name Property name
         * @return Property definition
         */
        definition(name) {
            if (!Object.prototype.hasOwnProperty.call(this.component.properties, name)) {
                throw new TypeError(`Unknown component property: ${name}`);
            }
            return this.component.properties[name];
        }
        /**
         * Clone Default
         *
         * Copy JSON-compatible defaults recursively so instances do not share objects.
         *
         * @param value Default value to copy
         * @return Independent copy of the value
         */
        clone(value) {
            if (Array.isArray(value))
                return value.map(item => this.clone(item));
            if (value !== null && typeof value === "object") {
                const result = {};
                for (const key of Object.keys(value)) {
                    Object.defineProperty(result, key, {
                        value: this.clone(value[key]),
                        enumerable: true, configurable: true, writable: true,
                    });
                }
                return result;
            }
            return value;
        }
        /**
         * Get Default Value
         *
         * Use the declared default or the empty value for the declared type.
         *
         * @param property Property definition
         * @return Fresh default value
         */
        defaultValue(property) {
            if (property.default !== undefined)
                return this.clone(property.default);
            switch (property.type) {
                case "string": return "";
                case "number": return 0;
                case "boolean": return false;
                case "array": return [];
                case "object": return {};
            }
        }
        /**
         * Validate Value
         *
         * Check the runtime type and any allowed scalar values.
         *
         * @param value Value to validate
         * @param property Property definition
         * @return Whether the value matches the schema
         */
        valid(value, property) {
            let matches;
            switch (property.type) {
                case "number":
                    matches = typeof value === "number" && Number.isFinite(value);
                    break;
                case "array":
                    matches = Array.isArray(value);
                    break;
                case "object":
                    matches = Object.prototype.toString.call(value) === "[object Object]";
                    break;
                default: matches = typeof value === property.type;
            }
            return matches && (!property.select || property.select.includes(value));
        }
        /**
         * Initialize Properties
         *
         * Validate the schema and create each instance's initial values once.
         *
         * @return void
         * @throws TypeError When defaults or reflection options are inconsistent
         */
        initialize() {
            if (this._initialized)
                return;
            for (const name of Object.keys(this.component.properties)) {
                const property = this.definition(name);
                const value = this.defaultValue(property);
                if (!this.valid(value, property)) {
                    throw new TypeError(`Invalid default for component property: ${name}`);
                }
                if (property.reflect && property.attribute === false) {
                    throw new TypeError(`Reflected property must have an attribute: ${name}`);
                }
                this._values[name] = value;
            }
            this._initialized = true;
        }
        /**
         * Convert Attribute
         *
         * Convert HTML strings to typed values. Invalid or removed attributes restore
         * the declared default, including explicit false and zero values.
         *
         * @param value HTML attribute value, or null when removed
         * @param property Property definition
         * @return Converted value or default
         */
        fromAttribute(value, property) {
            if (value === null)
                return this.defaultValue(property);
            let parsed = value;
            switch (property.type) {
                case "number":
                    parsed = value.trim() === "" ? NaN : Number(value);
                    break;
                case "boolean": {
                    const normalized = value.trim().toLowerCase();
                    parsed = ["", "true", "1"].includes(normalized) ? true
                        : ["false", "0"].includes(normalized) ? false : undefined;
                    break;
                }
                case "array":
                case "object":
                    try {
                        parsed = JSON.parse(value);
                    }
                    catch {
                        parsed = undefined;
                    }
                    break;
            }
            return this.valid(parsed, property) ? parsed : this.defaultValue(property);
        }
        /** Private Methods | Rendering
         ******************************************************
         */
        /**
         * Get Style Text
         *
         * Normalize styles while retaining css-loader's CSS-aware serialization.
         *
         * @return CSS text
         */
        styleText() {
            let styles = this._styles ?? this.component.styles;
            while (typeof styles === "object" && "default" in styles)
                styles = styles.default;
            if (typeof styles === "function")
                return styles(this.prepareContext());
            if (typeof styles === "string")
                return styles;
            // css-loader exports a list with its own CSS-aware toString().
            if (styles.toString !== Object.prototype.toString && styles.toString !== Array.prototype.toString) {
                return styles.toString();
            }
            throw new TypeError("Component styles must be CSS text or a css-loader export.");
        }
        /**
         * Update
         *
         * Prepare the new markup before replacing the current render.
         * Retain supplied light DOM nodes and mount them into the new insertion points.
         *
         * @return void
         */
        update() {
            this.initialize();
            // Evaluate both assets before disturbing the currently mounted content.
            const template = this.ownerDocument.createElement("template");
            template.innerHTML = this.render();
            const css = this.styleText();
            if (css) {
                const style = this.ownerDocument.createElement("style");
                style.textContent = css;
                template.content.prepend(style);
            }
            // Internal node moves must not be interpreted as new supplied children.
            this._observer?.disconnect();
            try {
                this.cleanup();
                if (this.renderRoot === this) {
                    // Save original nodes rather than cloning their markup and losing state.
                    this.collectChildren();
                    for (const node of this._children)
                        this._parking.appendChild(node);
                    // A nested custom element owns its own slots.
                    this._slots = Array.from(template.content.querySelectorAll("slot"))
                        .filter(slot => {
                        for (let parent = slot.parentElement; parent; parent = parent.parentElement) {
                            if (parent.localName.includes("-"))
                                return false;
                        }
                        return true;
                    })
                        .map(element => ({ element, fallback: Array.from(element.childNodes) }));
                    this._ownedRoots = new Set(template.content.childNodes);
                }
                // Native shadow slots project automatically; light DOM requires explicit moves.
                this.renderRoot.replaceChildren(template.content);
                if (this.renderRoot === this)
                    this.projectChildren();
            }
            finally {
                this.observeChildren();
            }
            // Hooks see the complete render, including any supplied content.
            this.postRender();
        }
        /**
         * Cleanup
         *
         * Release resources in reverse registration order.
         * Run every disposer even if one fails, then propagate the last error.
         *
         * @return void
         */
        cleanup() {
            const callbacks = this._cleanups.splice(0).reverse();
            let failure;
            let failed = false;
            for (const callback of callbacks) {
                try {
                    callback();
                }
                catch (error) {
                    failed = true;
                    failure = error;
                }
            }
            if (failed)
                throw failure;
        }
        /** Private Methods | Children
         ******************************************************
         */
        /**
         * Collect Children
         *
         * Retain supplied nodes still owned by this component and discover newly
         * appended host children. Removed nodes must not return on the next render.
         *
         * @return void
         */
        collectChildren() {
            // Drop nodes removed or transferred out of this component by application code.
            this._children = this._children.filter(node => this.contains(node) || node.parentNode === this._parking);
            const added = Array.from(this.childNodes).filter(node => !this._ownedRoots.has(node));
            // Re-appending a supplied node moves it to the end, as appendChild does.
            this._children = this._children.filter(node => !added.includes(node));
            this._children.push(...added);
        }
        /**
         * Project Children
         *
         * Assign supplied nodes to the first matching light DOM slot.
         * Restore fallback content for empty slots and retain unmatched nodes.
         *
         * @return void
         */
        projectChildren() {
            // Group nodes by the first matching named or default slot.
            const groups = new Map();
            for (const node of this._children) {
                const name = node.nodeType === 1 ? node.getAttribute("slot") ?? "" : "";
                const slot = this._slots.find(slot => slot.element.name === name);
                if (slot) {
                    const group = groups.get(slot.element) ?? [];
                    group.push(node);
                    groups.set(slot.element, group);
                }
                else if (node.parentNode !== this._parking) {
                    this._parking.appendChild(node);
                }
            }
            // Avoid unnecessary moves, which would reconnect nested custom elements.
            for (const slot of this._slots) {
                const children = groups.get(slot.element) ?? slot.fallback;
                if (children.length !== slot.element.childNodes.length
                    || children.some((node, index) => node !== slot.element.childNodes[index])) {
                    slot.element.replaceChildren(...children);
                }
            }
        }
        /**
         * Observe Children
         *
         * Watch supplied child changes only in light DOM. Native shadow slots are
         * managed by the browser. Pause observation while performing internal moves.
         *
         * @return void
         */
        observeChildren() {
            if (this.renderRoot !== this || !this.isConnected)
                return;
            if (!this._observer) {
                const Observer = this.ownerDocument.defaultView.MutationObserver;
                this._observer = new Observer(() => {
                    this._observer.disconnect();
                    try {
                        this.collectChildren();
                        this.projectChildren();
                    }
                    finally {
                        this.observeChildren();
                    }
                });
            }
            // Also watch retained nodes: a changed slot name can make them visible again.
            this._observer.observe(this, { childList: true, subtree: true, attributes: true, attributeFilter: ["slot"] });
            this._observer.observe(this._parking, { childList: true, subtree: true, attributes: true, attributeFilter: ["slot"] });
        }
        /** Methods | Callbacks
         ******************************************************
         */
        /**
         * Connected Callback
         *
         * Initialize values, resume child observation, and schedule rendering.
         *
         * @return void
         */
        connectedCallback() {
            this.initialize();
            this.observeChildren();
            this.requestUpdate();
        }
        /**
         * Disconnected Callback
         *
         * Stop child observation and release resources for the current render.
         *
         * @return void
         */
        disconnectedCallback() {
            this._observer?.disconnect();
            this.cleanup();
        }
        /**
         * Attribute Changed Callback
         *
         * Keep typed values current even while detached, without reflection loops.
         *
         * @param name Changed HTML attribute name
         * @param oldValue Previous attribute value
         * @param newValue New attribute value, or null when removed
         * @return void
         */
        attributeChangedCallback(name, oldValue, newValue) {
            if (this._reflecting || oldValue === newValue)
                return;
            this.initialize();
            const key = Object.keys(this.component.properties).find(key => this.component.attributeName(key, this.definition(key)) === name);
            if (key === undefined)
                return;
            const value = this.fromAttribute(newValue, this.definition(key));
            if (!Object.is(this._values[key], value)) {
                this._values[key] = value;
                this.requestUpdate();
            }
        }
        /** Static Methods
         ******************************************************
         */
        /**
         * Observed Attributes
         *
         * Derive observed attributes from the static schema at registration time.
         * Duplicate mappings would make property updates ambiguous.
         *
         * @return Mapped HTML attribute names
         */
        static get observedAttributes() {
            const names = Object.keys(this.properties)
                .map(name => this.attributeName(name, this.properties[name]))
                .filter((name) => name !== null);
            if (new Set(names).size !== names.length) {
                throw new TypeError("Component properties must use distinct attribute names.");
            }
            return names;
        }
        /**
         * Get Attribute Name
         *
         * Resolve and validate an optional lowercase HTML attribute mapping.
         *
         * @param name Property name
         * @param property Property definition
         * @return Mapped name, or null for a property without an attribute
         */
        static attributeName(name, property) {
            if (property.attribute === false)
                return null;
            const attribute = typeof property.attribute === "string" ? property.attribute : name.toLowerCase();
            if (!attribute || /[\s\u0000"'>/=]/.test(attribute) || attribute !== attribute.toLowerCase()) {
                throw new TypeError(`Invalid component attribute name: ${attribute}`);
            }
            return attribute;
        }
    }

    /**
     * Class with utilitary functions for global usage.
     */
    class Utils {
        /** Specifies wether tab is pressed or not. */
        static tabPressed = false;
        /** Specifies wether there is a key pressed. */
        static keyDown = false;
        /**
         * Key maps.
         */
        static keys = {
            TAB: ['Tab'],
            ENTER: ['Enter'],
            ESC: ['Escape', 'Esc'],
            BACKSPACE: ['Backspace'],
            ARROW_UP: ['ArrowUp', 'Up'],
            ARROW_DOWN: ['ArrowDown', 'Down'],
            ARROW_LEFT: ['ArrowLeft', 'Left'],
            ARROW_RIGHT: ['ArrowRight', 'Right'],
            DELETE: ['Delete', 'Del']
        };
        /**
         * Detects when a key is pressed.
         * @param e Event instance.
         */
        static docHandleKeydown(e) {
            Utils.keyDown = true;
            if ([...Utils.keys.TAB, ...Utils.keys.ARROW_DOWN, ...Utils.keys.ARROW_UP].includes(e.key)) {
                Utils.tabPressed = true;
            }
        }
        /**
         * Detects when a key is released.
         * @param e Event instance.
         */
        static docHandleKeyup(e) {
            Utils.keyDown = false;
            if ([...Utils.keys.TAB, ...Utils.keys.ARROW_DOWN, ...Utils.keys.ARROW_UP].includes(e.key)) {
                Utils.tabPressed = false;
            }
        }
        /**
         * Detects when document is focused.
         * @param e Event instance.
         */
        /* eslint-disabled as of required event type condition check */
        /* eslint-disable-next-line */
        static docHandleFocus(e) {
            if (Utils.keyDown) {
                document.body.classList.add('keyboard-focused');
            }
        }
        /**
         * Detects when document is not focused.
         * @param e Event instance.
         */
        /* eslint-disabled as of required event type condition check */
        /* eslint-disable-next-line */
        static docHandleBlur(e) {
            document.body.classList.remove('keyboard-focused');
        }
        /**
         * Generates a unique string identifier.
         */
        static guid() {
            const s4 = () => {
                return Math.floor((1 + Math.random()) * 0x10000)
                    .toString(16)
                    .substring(1);
            };
            return s4() + s4() + '-' + s4() + '-' + s4() + '-' + s4() + '-' + s4() + s4() + s4();
        }
        /**
         * Checks for exceeded edges
         * @param container Container element.
         * @param bounding Bounding rect.
         * @param offset Element offset.
         */
        static checkWithinContainer(container, bounding, offset) {
            const edges = {
                top: false,
                right: false,
                bottom: false,
                left: false
            };
            const containerRect = container.getBoundingClientRect();
            // If body element is smaller than viewport, use viewport height instead.
            const containerBottom = container === document.body
                ? Math.max(containerRect.bottom, window.innerHeight)
                : containerRect.bottom;
            const scrollLeft = container.scrollLeft;
            const scrollTop = container.scrollTop;
            const scrolledX = bounding.left - scrollLeft;
            const scrolledY = bounding.top - scrollTop;
            // Check for container and viewport for each edge
            if (scrolledX < containerRect.left + offset || scrolledX < offset) {
                edges.left = true;
            }
            if (scrolledX + bounding.width > containerRect.right - offset ||
                scrolledX + bounding.width > window.innerWidth - offset) {
                edges.right = true;
            }
            if (scrolledY < containerRect.top + offset || scrolledY < offset) {
                edges.top = true;
            }
            if (scrolledY + bounding.height > containerBottom - offset ||
                scrolledY + bounding.height > window.innerHeight - offset) {
                edges.bottom = true;
            }
            return edges;
        }
        /**
         * Checks if element can be aligned in multiple directions.
         * @param el Element to be inspected.
         * @param container Container element.
         * @param bounding Bounding rect.
         * @param offset Element offset.
         */
        static checkPossibleAlignments(el, container, bounding, offset) {
            const canAlign = {
                top: true,
                right: true,
                bottom: true,
                left: true,
                spaceOnTop: null,
                spaceOnRight: null,
                spaceOnBottom: null,
                spaceOnLeft: null
            };
            const containerAllowsOverflow = getComputedStyle(container).overflow === 'visible';
            const containerRect = container.getBoundingClientRect();
            const containerHeight = Math.min(containerRect.height, window.innerHeight);
            const containerWidth = Math.min(containerRect.width, window.innerWidth);
            const elOffsetRect = el.getBoundingClientRect();
            const scrollLeft = container.scrollLeft;
            const scrollTop = container.scrollTop;
            const scrolledX = bounding.left - scrollLeft;
            const scrolledYTopEdge = bounding.top - scrollTop;
            const scrolledYBottomEdge = bounding.top + elOffsetRect.height - scrollTop;
            // Check for container and viewport for left
            canAlign.spaceOnRight = !containerAllowsOverflow
                ? containerWidth - (scrolledX + bounding.width)
                : window.innerWidth - (elOffsetRect.left + bounding.width);
            if (canAlign.spaceOnRight < 0) {
                canAlign.left = false;
            }
            // Check for container and viewport for Right
            canAlign.spaceOnLeft = !containerAllowsOverflow
                ? scrolledX - bounding.width + elOffsetRect.width
                : elOffsetRect.right - bounding.width;
            if (canAlign.spaceOnLeft < 0) {
                canAlign.right = false;
            }
            // Check for container and viewport for Top
            canAlign.spaceOnBottom = !containerAllowsOverflow
                ? containerHeight - (scrolledYTopEdge + bounding.height + offset)
                : window.innerHeight - (elOffsetRect.top + bounding.height + offset);
            if (canAlign.spaceOnBottom < 0) {
                canAlign.top = false;
            }
            // Check for container and viewport for Bottom
            canAlign.spaceOnTop = !containerAllowsOverflow
                ? scrolledYBottomEdge - (bounding.height - offset)
                : elOffsetRect.bottom - (bounding.height + offset);
            if (canAlign.spaceOnTop < 0) {
                canAlign.bottom = false;
            }
            return canAlign;
        }
        /**
         * Retrieves target element id from trigger.
         * @param trigger Trigger element.
         */
        static getIdFromTrigger(trigger) {
            let id = trigger.dataset.target;
            if (!id) {
                id = trigger.getAttribute('href');
                return id ? id.slice(1) : '';
            }
            return id;
        }
        /**
         * Retrieves document scroll postion from top.
         */
        static getDocumentScrollTop() {
            return window.scrollY || document.documentElement.scrollTop || document.body.scrollTop || 0;
        }
        /**
         * Retrieves document scroll postion from left.
         */
        static getDocumentScrollLeft() {
            return window.scrollX || document.documentElement.scrollLeft || document.body.scrollLeft || 0;
        }
        /**
         * Fires the given function after a certain ammount of time.
         * @param func Function to be fired.
         * @param wait Wait time.
         * @param options Additional options.
         */
        static throttle(func, wait, options = {}) {
            let context, args, result, timeout = null, previous = 0;
            const later = () => {
                previous = options.leading === false ? 0 : new Date().getTime();
                timeout = null;
                result = func.apply(context, args);
                context = args = null;
            };
            return (...args) => {
                const now = new Date().getTime();
                if (!previous && options.leading === false)
                    previous = now;
                const remaining = wait - (now - previous);
                if (remaining <= 0) {
                    clearTimeout(timeout);
                    timeout = null;
                    previous = now;
                    result = func.apply(this, args);
                }
                else if (!timeout && options.trailing !== false) {
                    timeout = setTimeout(later, remaining);
                }
                return result;
            };
        }
        /**
         * Renders confirm/close buttons with callback function
         */
        static createConfirmationContainer(container, confirmText, cancelText, onConfirm, onCancel) {
            const confirmationButtonsContainer = document.createElement('div');
            confirmationButtonsContainer.classList.add('confirmation-btns');
            container.append(confirmationButtonsContainer);
            this.createButton(confirmationButtonsContainer, cancelText, ['btn-cancel'], true, onCancel);
            this.createButton(confirmationButtonsContainer, confirmText, ['btn-confirm'], true, onConfirm);
        }
        /**
         * Renders a button with optional callback function
         */
        static createButton(container, text, className = [], visibility = true, callback = null) {
            className = className.concat(['btn', 'waves-effect', 'text']);
            const button = document.createElement('button');
            button.className = className.join(' ');
            button.style.visibility = visibility ? 'visible' : 'hidden';
            button.type = 'button';
            button.tabIndex = !!visibility ? 0 : -1;
            button.innerText = text;
            button.addEventListener('click', callback);
            button.addEventListener('keypress', (e) => {
                if (Utils.keys.ENTER.includes(e.key))
                    callback(e);
            });
            container.append(button);
        }
        static _setAbsolutePosition(origin, container, position, margin, transitionMovement, align = 'center') {
            const originHeight = origin.offsetHeight, originWidth = origin.offsetWidth, containerHeight = container.offsetHeight, containerWidth = container.offsetWidth;
            let xMovement = 0, yMovement = 0, targetTop = origin.getBoundingClientRect().top + Utils.getDocumentScrollTop(), targetLeft = origin.getBoundingClientRect().left + Utils.getDocumentScrollLeft();
            if (position === 'top') {
                targetTop += -containerHeight - margin;
                if (align === 'center') {
                    targetLeft += originWidth / 2 - containerWidth / 2; // This is center align
                }
                yMovement = -transitionMovement;
            }
            else if (position === 'right') {
                targetTop += originHeight / 2 - containerHeight / 2;
                targetLeft = originWidth + margin;
                xMovement = transitionMovement;
            }
            else if (position === 'left') {
                targetTop += originHeight / 2 - containerHeight / 2;
                targetLeft = -containerWidth - margin;
                xMovement = -transitionMovement;
            }
            else {
                targetTop += originHeight + margin;
                if (align === 'center') {
                    targetLeft += originWidth / 2 - containerWidth / 2; // This is center align
                }
                yMovement = transitionMovement;
            }
            if (align === 'right') {
                targetLeft += originWidth - containerWidth - margin;
            }
            const newCoordinates = Utils._repositionWithinScreen(targetLeft, targetTop, containerWidth, containerHeight, margin, transitionMovement, align);
            container.style.top = newCoordinates.y + 'px';
            container.style.left = newCoordinates.x + 'px';
            return { x: xMovement, y: yMovement };
        }
        static _repositionWithinScreen(x, y, width, height, margin, transitionMovement, align) {
            const scrollLeft = Utils.getDocumentScrollLeft();
            const scrollTop = Utils.getDocumentScrollTop();
            let newX = x - scrollLeft;
            let newY = y - scrollTop;
            const bounding = {
                left: newX,
                top: newY,
                width: width,
                height: height
            };
            let offset;
            if (align === 'left' || align == 'center') {
                offset = margin + transitionMovement;
            }
            else if (align === 'right') {
                offset = margin - transitionMovement;
            }
            const edges = Utils.checkWithinContainer(document.body, bounding, offset);
            if (edges.left) {
                newX = offset;
            }
            else if (edges.right) {
                newX -= newX + width - window.innerWidth;
            }
            if (edges.top) {
                newY = offset;
            }
            else if (edges.bottom) {
                newY -= newY + height - window.innerHeight;
            }
            return {
                x: newX + scrollLeft,
                y: newY + scrollTop
            };
        }
    }

    const _defaults$z = {
        alignment: 'left',
        autoFocus: true,
        constrainWidth: true,
        container: null,
        coverTrigger: true,
        closeOnClick: true,
        hover: false,
        inDuration: 150,
        outDuration: 250,
        onOpenStart: null,
        onOpenEnd: null,
        onCloseStart: null,
        onCloseEnd: null,
        onItemClick: null
    };
    class Dropdown extends Component {
        static _dropdowns = [];
        /** ID of the dropdown element. */
        id;
        /** The DOM element of the dropdown. */
        dropdownEl;
        /** If the dropdown is open. */
        isOpen;
        /** If the dropdown content is scrollable. */
        isScrollable;
        isTouchMoving;
        /** The index of the item focused. */
        focusedIndex;
        filterQuery;
        filterTimeout;
        /** Timers owned by the current opening or closing animation. */
        _animationTimers = [];
        /** Delay before opening a submenu with the pointer. */
        _submenuTimer;
        /** Whether this opening should transfer keyboard focus. */
        _focusOnOpen = true;
        constructor(el, options) {
            super(el, options, Dropdown);
            this.el['M_Dropdown'] = this;
            Dropdown._dropdowns.push(this);
            this.id = Utils.getIdFromTrigger(el);
            this.dropdownEl = document.getElementById(this.id);
            this.options = {
                ...Dropdown.defaults,
                ...options
            };
            this.isOpen = false;
            this.isScrollable = false;
            this.isTouchMoving = false;
            this.focusedIndex = -1;
            this.filterQuery = [];
            this.el.ariaExpanded = 'false';
            // Move dropdown-content after dropdown-trigger
            this._moveDropdownToElement();
            this._makeDropdownFocusable();
            this._setupEventHandlers();
        }
        static get defaults() {
            return _defaults$z;
        }
        /**
         * Initializes instances of Dropdown.
         * @param els HTML elements.
         * @param options Component options.
         */
        static init(els, options = {}) {
            return super.init(els, options, Dropdown);
        }
        static getInstance(el) {
            return el['M_Dropdown'];
        }
        destroy() {
            // Destroy descendants before unregistering their parent.
            this._getChildren().forEach(child => child.destroy());
            // Close without stealing focus during teardown.
            this._close(false);
            // Cancel pending animation callbacks.
            this._clearAnimationTimers();
            // Cancel delayed pointer navigation.
            clearTimeout(this._submenuTimer);
            // Remove temporary and permanent listeners.
            this._removeTemporaryEventHandlers();
            // Remove permanent listeners.
            this._removeEventHandlers();
            // Remove a submenu from the native top layer during immediate teardown.
            if (this.dropdownEl.matches(':popover-open'))
                // Hide without waiting for a cancelled closing animation.
                this.dropdownEl.hidePopover();
            // Restore the hidden menu styles.
            this._resetDropdownStyles();
            // Remove submenu presentation metadata.
            this.dropdownEl.removeAttribute('data-submenu');
            // Unregister this instance.
            Dropdown._dropdowns.splice(Dropdown._dropdowns.indexOf(this), 1);
            // Remove the element instance reference.
            this.el['M_Dropdown'] = undefined;
        }
        _setupEventHandlers() {
            // Handle keyboard activation of the root trigger.
            this.el.addEventListener('keydown', this._handleTriggerKeydown);
            // Dispatch item callbacks for the owning menu only.
            this.dropdownEl?.addEventListener('click', this._handleDropdownClick);
            // Open submenu rows on pointer hover.
            this.dropdownEl?.addEventListener('pointerover', this._handleMenuPointerOver);
            // Cancel pending submenu opening when leaving a menu.
            this.dropdownEl?.addEventListener('pointerleave', this._handleMenuPointerLeave);
            // Preserve the existing root hover option.
            if (this.options.hover) {
                // Open a hover trigger.
                this.el.addEventListener('mouseenter', this._handleMouseEnter);
                // Track pointer exit from the trigger.
                this.el.addEventListener('mouseleave', this._handleMouseLeave);
                // Track pointer exit from the menu.
                this.dropdownEl.addEventListener('mouseleave', this._handleMouseLeave);
            }
            else {
                // Toggle click and touch triggers.
                this.el.addEventListener('click', this._handleClick);
            }
        }
        _removeEventHandlers() {
            // Remove trigger keyboard handling.
            this.el.removeEventListener('keydown', this._handleTriggerKeydown);
            // Remove item callback handling.
            this.dropdownEl.removeEventListener('click', this._handleDropdownClick);
            // Remove submenu hover handling.
            this.dropdownEl.removeEventListener('pointerover', this._handleMenuPointerOver);
            // Remove pointer exit handling.
            this.dropdownEl.removeEventListener('pointerleave', this._handleMenuPointerLeave);
            // Remove hover trigger listeners.
            this.el.removeEventListener('mouseenter', this._handleMouseEnter);
            // Remove trigger exit handling.
            this.el.removeEventListener('mouseleave', this._handleMouseLeave);
            // Remove hover menu exit handling.
            this.dropdownEl.removeEventListener('mouseleave', this._handleMouseLeave);
            // Remove click trigger handling.
            this.el.removeEventListener('click', this._handleClick);
        }
        _setupTemporaryEventHandlers() {
            // Handle outside clicks and leaf selections.
            document.body.addEventListener('click', this._handleDocumentClick);
            // Distinguish touch scrolling from selection.
            document.body.addEventListener('touchmove', this._handleDocumentTouchmove);
            // Handle keys only within the current menu level.
            this.dropdownEl.addEventListener('keydown', this._handleDropdownKeydown);
            // Reposition menus after viewport changes.
            window.addEventListener('resize', this._handleWindowResize);
            // Dismiss fixed submenus when their anchor scrolls away.
            window.addEventListener('scroll', this._handleAncestorScroll, true);
        }
        _removeTemporaryEventHandlers() {
            // Remove outside click handling.
            document.body.removeEventListener('click', this._handleDocumentClick);
            // Remove touch scrolling handling.
            document.body.removeEventListener('touchmove', this._handleDocumentTouchmove);
            // Remove menu keyboard handling.
            this.dropdownEl.removeEventListener('keydown', this._handleDropdownKeydown);
            // Remove viewport resize handling.
            window.removeEventListener('resize', this._handleWindowResize);
            // Remove anchor scroll handling.
            window.removeEventListener('scroll', this._handleAncestorScroll, true);
        }
        _handleClick = (e) => {
            e.preventDefault();
            //this._moveDropdown((<HTMLElement>e.target).closest('li'));
            if (this.isOpen) {
                this.close();
            }
            else {
                this.open();
            }
        };
        _handleMouseEnter = () => {
            //this._moveDropdown((<HTMLElement>e.target).closest('li'));
            this.open();
        };
        _handleMouseLeave = (e) => {
            // Resolve the pointer destination, including leaving the window.
            const target = e.relatedTarget;
            // Keep the menu open while moving through its submenu tree.
            if (!(target instanceof Node) || !this._contains(target))
                // Close a hover menu after leaving its tree.
                this.close();
        };
        _handleMenuPointerOver = (e) => {
            // Resolve the row under the pointer.
            const row = e.target.closest('li');
            // Handle only available rows belonging to this menu.
            if (e.pointerType !== 'touch' && this.isOpen && row?.parentElement === this.dropdownEl && this._isAvailable(row)) {
                // Cancel any previous pending row change.
                clearTimeout(this._submenuTimer);
                // Resolve a child menu for this row.
                const child = this._getSubmenu(row);
                // Delay activation to avoid opening menus while crossing rows.
                this._submenuTimer = setTimeout(() => {
                    // Close sibling menus without moving keyboard focus.
                    this._getChildren().filter(menu => menu !== child).forEach(menu => menu._close(false));
                    // Open the hovered child without stealing keyboard focus.
                    if (child && !child.isOpen) {
                        // Preserve the current keyboard focus during pointer navigation.
                        child._focusOnOpen = false;
                        // Open the child beside this menu.
                        child.open();
                    }
                }, 150);
            }
        };
        _handleMenuPointerLeave = () => {
            // Cancel delayed activation when the pointer leaves before opening.
            clearTimeout(this._submenuTimer);
        };
        _handleAncestorScroll = (e) => {
            // Resolve the scrolling node.
            const target = e.target;
            // Close only when an ancestor scrolls, allowing the submenu itself to scroll.
            if (this._getParentDropdown() && target instanceof Node && !this.dropdownEl.contains(target))
                // Dismiss without taking focus away from the scrolling control.
                this._close(false);
        };
        _handleDocumentClick = (e) => {
            // Preserve the original path if selecting an option rerenders its menu.
            const path = e.composedPath();
            // Resolve a submenu trigger anywhere along the original click path.
            const submenuTrigger = path.find(node => node instanceof HTMLElement && Dropdown.getInstance(node)?._getParentDropdown());
            // Include portalled descendants in the current menu tree.
            const insideMenu = path.some(node => node instanceof Node && this._contains(node) && node !== this.el);
            // Identify activation of this menu's trigger.
            const insideTrigger = path.includes(this.el);
            // Close the tree only for a leaf selection, never for a submenu toggle.
            if (this.options.closeOnClick && insideMenu && !insideTrigger && !submenuTrigger && !this.isTouchMoving) {
                // Close this menu and all open descendants.
                this.close();
            }
            else if (!insideMenu && !insideTrigger) {
                // Allow other click handlers to finish before dismissing the menu.
                setTimeout(() => {
                    // Close only if the menu remains open.
                    if (this.isOpen)
                        // Dismiss the menu after an outside click.
                        this.close();
                }, 0);
            }
            // Reset the touch-scroll guard for the next click.
            this.isTouchMoving = false;
        };
        _handleTriggerKeydown = (e) => {
            // Let the owning menu handle nested trigger keys.
            const isRoot = !this._getParentDropdown();
            // Recognize keyboard activation of a closed root menu.
            const openKey = Utils.keys.ARROW_DOWN.includes(e.key) || Utils.keys.ENTER.includes(e.key) || e.key === ' ';
            // Open root menus without also activating the underlying control.
            if (isRoot && openKey && !this.isOpen) {
                // Prevent native button or link activation.
                e.preventDefault();
                // Open the root menu.
                this.open();
            }
        };
        _handleDocumentTouchmove = (e) => {
            const target = e.target;
            if (target.closest('.dropdown-content')) {
                this.isTouchMoving = true;
            }
        };
        _handleDropdownClick = (e) => {
            // Resolve the clicked row at this menu level.
            const row = e.target.closest('li');
            // Dispatch leaf callbacks only once, from the owning menu.
            if (row?.parentElement === this.dropdownEl && this._isAvailable(row) && !this._getSubmenu(row) && typeof this.options.onItemClick === 'function')
                // Notify the application of the selected leaf item.
                this.options.onItemClick.call(this, row);
        };
        _handleDropdownKeydown = (e) => {
            // Resolve the menu that owns the key event.
            const owner = e.target.closest('.dropdown-content');
            // Keep key handling confined to the active level.
            if (this.isOpen && owner === this.dropdownEl) {
                // Resolve the parent menu for backwards navigation.
                const parent = this._getParentDropdown();
                // Follow the document's writing direction for submenu keys.
                const rtl = getComputedStyle(this.el).direction === 'rtl';
                // Choose the forward key for the current writing direction.
                const forward = rtl ? 'ArrowLeft' : 'ArrowRight';
                // Choose the backward key for the current writing direction.
                const backward = rtl ? 'ArrowRight' : 'ArrowLeft';
                // Resolve the currently focused row.
                const row = this.dropdownEl.children[this.focusedIndex];
                // Resolve its submenu if present.
                const child = row ? this._getSubmenu(row) : null;
                // Close the whole tree when leaving by Tab.
                if (Utils.keys.TAB.includes(e.key)) {
                    // Preserve the component's existing Tab dismissal behavior.
                    e.preventDefault();
                    // Stop ancestor menus from handling the same key.
                    e.stopPropagation();
                    // Find the root of this menu tree.
                    let root = this;
                    // Walk back to the root trigger.
                    while (root._getParentDropdown())
                        // Advance to the parent menu.
                        root = root._getParentDropdown();
                    // Close the tree and restore the root trigger.
                    root.close();
                }
                else if (Utils.keys.ESC.includes(e.key) || (e.key === backward && parent)) {
                    // Prevent native popover dismissal from closing additional levels.
                    e.preventDefault();
                    // Keep dismissal scoped to this level.
                    e.stopPropagation();
                    // Return to the trigger in the parent menu.
                    this.close();
                }
                else if (e.key === forward && child) {
                    // Prevent horizontal page scrolling.
                    e.preventDefault();
                    // Prevent ancestor menu navigation.
                    e.stopPropagation();
                    // Open and focus the submenu's first available row.
                    this._openChild(child);
                }
                else if (Utils.keys.ARROW_DOWN.includes(e.key) || Utils.keys.ARROW_UP.includes(e.key)) {
                    // Prevent page scrolling while navigating items.
                    e.preventDefault();
                    // Prevent ancestor menu navigation.
                    e.stopPropagation();
                    // Cancel delayed hover activation after a keyboard move.
                    clearTimeout(this._submenuTimer);
                    // Choose the direction through the current menu's rows.
                    const direction = Utils.keys.ARROW_DOWN.includes(e.key) ? 1 : -1;
                    // Start from the focused row or the appropriate list edge.
                    let index = this.focusedIndex < 0 && direction < 0 ? this.dropdownEl.children.length : this.focusedIndex;
                    // Search for the next available row.
                    do {
                        // Advance one row at a time.
                        index += direction;
                    } while (index >= 0 && index < this.dropdownEl.children.length && !this._isAvailable(this.dropdownEl.children[index]));
                    // Move focus only when another available row exists.
                    if (index >= 0 && index < this.dropdownEl.children.length) {
                        // Close descendants attached to the previous row.
                        this._getChildren().forEach(menu => menu._close(false));
                        // Remove the transient active marker from the previous row.
                        row?.classList.remove('active');
                        // Store the new keyboard position.
                        this.focusedIndex = index;
                        // Focus and reveal the selected keyboard row.
                        this._focusFocusedItem();
                    }
                }
                else if (Utils.keys.ENTER.includes(e.key) || e.key === ' ') {
                    // Prevent a second native click on focused buttons or links.
                    e.preventDefault();
                    // Keep activation scoped to this menu.
                    e.stopPropagation();
                    // Open submenus without selecting their parent row.
                    if (child) {
                        // Move keyboard focus into the child.
                        this._openChild(child);
                    }
                    else if (row && this._isAvailable(row)) {
                        // Resolve the direct action without searching nested menus.
                        const action = row.querySelector(':scope > a, :scope > button') || row;
                        // Activate the focused leaf action.
                        action.click();
                    }
                }
                else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
                    // Keep typeahead scoped to the current level.
                    e.stopPropagation();
                    // Append this character to the current search.
                    this.filterQuery.push(e.key.toLowerCase());
                    // Resolve the accumulated prefix.
                    const query = this.filterQuery.join('');
                    // Search only available direct rows, excluding nested submenu text.
                    const index = Array.from(this.dropdownEl.children).findIndex((item) => {
                        // Resolve the label at this level.
                        const label = item.querySelector(':scope > a, :scope > button, :scope > span') || item;
                        // Return whether this available label matches the prefix.
                        return this._isAvailable(item) && label.innerText.trim().toLowerCase().startsWith(query);
                    });
                    // Focus a matching row when found.
                    if (index >= 0) {
                        // Close submenus attached to a different row.
                        this._getChildren().forEach(menu => menu._close(false));
                        // Record the matching row.
                        this.focusedIndex = index;
                        // Focus the matching row.
                        this._focusFocusedItem();
                    }
                    // Restart the typeahead expiry timer.
                    clearTimeout(this.filterTimeout);
                    // Clear the search after the typing pause.
                    this.filterTimeout = setTimeout(this._resetFilterQuery, 1000);
                }
            }
        };
        _handleWindowResize = () => {
            // Only re-place the dropdown if it's still visible
            // Accounts for elements hiding via media queries
            if (this.el.offsetParent) {
                this.recalculateDimensions();
            }
        };
        _resetFilterQuery = () => {
            this.filterQuery = [];
        };
        _resetDropdownStyles() {
            this.dropdownEl.style.display = '';
            this._resetDropdownPositioningStyles();
            this.dropdownEl.style.transform = '';
            this.dropdownEl.style.opacity = '';
        }
        _resetDropdownPositioningStyles() {
            this.dropdownEl.style.width = '';
            this.dropdownEl.style.height = '';
            this.dropdownEl.style.left = '';
            this.dropdownEl.style.top = '';
            this.dropdownEl.style.transformOrigin = '';
        }
        _moveDropdownToElement(containerEl = null) {
            if (this.options.container) {
                this.options.container.append(this.dropdownEl);
                return;
            }
            if (containerEl) {
                if (!containerEl.contains(this.dropdownEl))
                    containerEl.append(this.dropdownEl);
                return;
            }
            this.el.after(this.dropdownEl);
        }
        /** Resolve the owning menu from the trigger, even if its popup is portalled. */
        _getParentDropdown() {
            // Find the menu containing this trigger.
            const menu = this.el.closest('.dropdown-content');
            // Resolve the owning instance independently of initialization order.
            const result = Dropdown._dropdowns.find(instance => instance !== this && instance.dropdownEl === menu) || null;
            // Return the parent when this is a submenu.
            return result;
        }
        /** Resolve direct child instances. */
        _getChildren() {
            // Collect menus owned by this level.
            const result = Dropdown._dropdowns.filter(instance => instance._getParentDropdown() === this);
            // Return the direct children.
            return result;
        }
        /** Resolve a row's registered submenu trigger. */
        _getSubmenu(row) {
            // Find a trigger belonging directly to this row.
            const trigger = row.querySelector(':scope > .dropdown-trigger');
            // Resolve an initialized submenu without creating duplicate instances.
            const result = trigger ? Dropdown.getInstance(trigger) || null : null;
            // Return the submenu for this row.
            return result;
        }
        /** Check whether a row can receive keyboard focus. */
        _isAvailable(row) {
            // Exclude hidden, disabled, decorative, and explicitly skipped rows.
            const result = !!row && row.tabIndex !== -1 && !row.matches('.disabled, .divider, .optgroup, [aria-disabled="true"], [role="separator"], [hidden]');
            // Return whether the row can be activated.
            return result;
        }
        /** Include descendant popups when testing pointer containment. */
        _contains(node) {
            // Include this menu, its trigger, and portalled descendants.
            const result = this.el.contains(node) || this.dropdownEl.contains(node) || this._getChildren().some(child => child._contains(node));
            // Return whether the node belongs to the menu tree.
            return result;
        }
        /** Open or refocus a child from keyboard navigation. */
        _openChild(child) {
            // Cancel pending pointer navigation.
            clearTimeout(this._submenuTimer);
            // Request focus transfer for this opening.
            child._focusOnOpen = true;
            // Open a closed submenu.
            if (!child.isOpen)
                // Open beside the current menu.
                child.open();
            else {
                // Start at the first available child row.
                child.focusedIndex = Array.from(child.dropdownEl.children).findIndex((item) => child._isAvailable(item));
                // Move focus into an already open submenu.
                child._focusFocusedItem();
            }
        }
        /** Cancel callbacks from a previous animation. */
        _clearAnimationTimers() {
            // Cancel each pending callback.
            this._animationTimers.forEach(timer => clearTimeout(timer));
            // Reset timer ownership.
            this._animationTimers = [];
        }
        /** Place a submenu beside its parent and keep it in the viewport. */
        _placeSubmenu(parent) {
            // Resolve the parent popup's visible bounds.
            const parentBounds = parent.dropdownEl.getBoundingClientRect();
            // Align the child with its trigger row.
            const rowBounds = this.el.closest('li').getBoundingClientRect();
            // Measure the child at its natural width.
            const bounds = this.dropdownEl.getBoundingClientRect();
            // Reserve an outer viewport gutter.
            const gutter = 8;
            // Keep the child readable while fitting narrow screens.
            const width = Math.min(Math.max(bounds.width, 180), Math.max(0, window.innerWidth - gutter * 2));
            // Keep long menus scrollable inside the viewport.
            const height = Math.min(bounds.height, Math.max(0, window.innerHeight - gutter * 2));
            // Prefer the writing direction's forward edge.
            const preferLeft = getComputedStyle(this.el).direction === 'rtl';
            // Measure the space on the parent's right.
            const rightSpace = window.innerWidth - parentBounds.right - gutter - 2;
            // Measure the space on the parent's left.
            const leftSpace = parentBounds.left - gutter - 2;
            // Flip when the preferred side does not fit and the opposite side has more room.
            const useLeft = preferLeft ? leftSpace >= width || leftSpace >= rightSpace : rightSpace < width && leftSpace > rightSpace;
            // Resolve the preferred horizontal coordinate.
            const x = useLeft ? parentBounds.left - width - 2 : parentBounds.right + 2;
            // Clamp the child to the viewport, including narrow mobile screens.
            this.dropdownEl.style.left = Math.max(gutter, Math.min(x, window.innerWidth - width - gutter)) + 'px';
            // Align vertically while retaining the viewport gutter.
            this.dropdownEl.style.top = Math.max(gutter, Math.min(rowBounds.top - 2, window.innerHeight - height - gutter)) + 'px';
            // Apply the measured child width.
            this.dropdownEl.style.width = width + 'px';
            // Apply the available child height.
            this.dropdownEl.style.height = height + 'px';
            // Animate from the edge attached to the parent.
            this.dropdownEl.style.transformOrigin = `${useLeft ? '100%' : '0'} 0`;
            // Report whether the popup needs vertical scrolling.
            this.isScrollable = bounds.height > height;
        }
        _makeDropdownFocusable() {
            // Prepare keyboard navigation when the menu exists.
            if (this.dropdownEl) {
                // Associate the trigger with its controlled menu.
                this.el.setAttribute('aria-controls', this.id);
                // Announce submenu availability to assistive technology.
                this.el.setAttribute('aria-haspopup', 'true');
                // Enable native popover positioning.
                this.dropdownEl.popover = '';
                // Allow focus on the menu before navigating its items.
                this.dropdownEl.tabIndex = 0;
                // Keep separators and unavailable choices out of arrow-key navigation.
                Array.from(this.dropdownEl.children).forEach((el) => {
                    // Identify rows that cannot be activated.
                    const unavailable = el.matches('.divider, .disabled, .optgroup, [aria-disabled="true"], [role="separator"]');
                    // Exclude decorative and disabled rows from keyboard focus.
                    if (unavailable)
                        // Preserve the menu row while skipping it during navigation.
                        el.setAttribute('tabindex', '-1');
                    else if (!el.hasAttribute('tabindex'))
                        // Retain explicit caller-provided tab order for available rows.
                        el.setAttribute('tabindex', '0');
                });
            }
        }
        _focusFocusedItem() {
            if (this.focusedIndex >= 0 &&
                this.focusedIndex < this.dropdownEl.children.length &&
                this.options.autoFocus) {
                this.dropdownEl.children[this.focusedIndex].focus({
                    preventScroll: true
                });
                this.dropdownEl.children[this.focusedIndex].scrollIntoView({
                    behavior: 'smooth',
                    block: 'nearest',
                    inline: 'nearest'
                });
            }
        }
        _getDropdownPosition(closestOverflowParent) {
            // const offsetParentBRect = this.el.offsetParent.getBoundingClientRect();
            const triggerBRect = this.el.getBoundingClientRect();
            const dropdownBRect = this.dropdownEl.getBoundingClientRect();
            let idealHeight = dropdownBRect.height;
            let idealWidth = dropdownBRect.width;
            let idealXPos = triggerBRect.left - dropdownBRect.left;
            let idealYPos = triggerBRect.top - dropdownBRect.top;
            const dropdownBounds = {
                left: idealXPos,
                top: idealYPos,
                height: idealHeight,
                width: idealWidth
            };
            const alignments = Utils.checkPossibleAlignments(this.el, closestOverflowParent, dropdownBounds, this.options.coverTrigger ? 0 : triggerBRect.height);
            let verticalAlignment = 'top';
            let horizontalAlignment = this.options.alignment;
            idealYPos += this.options.coverTrigger ? 0 : triggerBRect.height;
            // Reset isScrollable
            this.isScrollable = false;
            if (!alignments.top) {
                if (alignments.bottom) {
                    verticalAlignment = 'bottom';
                    if (!this.options.coverTrigger) {
                        idealYPos -= triggerBRect.height;
                    }
                }
                else {
                    this.isScrollable = true;
                    // Determine which side has most space and cutoff at correct height
                    idealHeight -= 20; // Add padding when cutoff
                    if (alignments.spaceOnTop > alignments.spaceOnBottom) {
                        verticalAlignment = 'bottom';
                        idealHeight += alignments.spaceOnTop;
                        idealYPos -= this.options.coverTrigger
                            ? alignments.spaceOnTop - 20
                            : alignments.spaceOnTop - 20 + triggerBRect.height;
                    }
                    else {
                        idealHeight += alignments.spaceOnBottom;
                    }
                }
            }
            // If preferred horizontal alignment is possible
            if (!alignments[horizontalAlignment]) {
                const oppositeAlignment = horizontalAlignment === 'left' ? 'right' : 'left';
                if (alignments[oppositeAlignment]) {
                    horizontalAlignment = oppositeAlignment;
                }
                else {
                    // Determine which side has most space and cutoff at correct height
                    if (alignments.spaceOnLeft > alignments.spaceOnRight) {
                        horizontalAlignment = 'right';
                        idealWidth += alignments.spaceOnLeft;
                        idealXPos -= alignments.spaceOnLeft;
                    }
                    else {
                        horizontalAlignment = 'left';
                        idealWidth += alignments.spaceOnRight;
                    }
                }
            }
            if (verticalAlignment === 'bottom') {
                idealYPos =
                    idealYPos - dropdownBRect.height + (this.options.coverTrigger ? triggerBRect.height : 0);
            }
            if (horizontalAlignment === 'right') {
                idealXPos = idealXPos - dropdownBRect.width + triggerBRect.width;
            }
            return {
                x: idealXPos,
                y: idealYPos,
                verticalAlignment: verticalAlignment,
                horizontalAlignment: horizontalAlignment,
                height: idealHeight,
                width: idealWidth
            };
        }
        _animateIn() {
            // Respect reduced-motion preferences.
            const duration = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : this.options.inDuration;
            // Capture whether this opening should receive keyboard focus.
            const focus = this._focusOnOpen && this.options.autoFocus;
            // Restore the default for subsequent openings.
            this._focusOnOpen = true;
            // Prepare the initial animation state.
            this.dropdownEl.style.transition = 'none';
            // Fade in from transparent.
            this.dropdownEl.style.opacity = '0';
            // Use a restrained scale for the Expressive surface.
            this.dropdownEl.style.transform = duration ? 'scale(0.9)' : 'none';
            // Animate to the final state on the next task.
            this._animationTimers.push(setTimeout(() => {
                // Apply the opening transition.
                this.dropdownEl.style.transition = `opacity ${duration}ms ease, transform ${duration}ms ease`;
                // Reveal the menu.
                this.dropdownEl.style.opacity = '1';
                // Restore the final scale.
                this.dropdownEl.style.transform = 'none';
            }, 1));
            // Transfer focus after the opening transition.
            this._animationTimers.push(setTimeout(() => {
                // Focus only menus opened for keyboard interaction.
                if (focus) {
                    // Start submenus on their first available item.
                    if (this._getParentDropdown()) {
                        // Resolve the first available child row.
                        this.focusedIndex = Array.from(this.dropdownEl.children).findIndex((item) => this._isAvailable(item));
                        // Focus the child row.
                        this._focusFocusedItem();
                    }
                    else {
                        // Preserve root menu focus behavior.
                        this.dropdownEl.focus();
                    }
                }
                // Notify callers once the menu is open.
                if (typeof this.options.onOpenEnd === 'function')
                    // Dispatch the opening callback.
                    this.options.onOpenEnd.call(this, this.el);
            }, duration));
        }
        _animateOut() {
            // Respect reduced-motion preferences.
            const duration = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : this.options.outDuration;
            // Apply the closing transition.
            this.dropdownEl.style.transition = `opacity ${duration}ms ease, transform ${duration}ms ease`;
            // Fade the menu out.
            this.dropdownEl.style.opacity = '0';
            // Contract the surface slightly during dismissal.
            this.dropdownEl.style.transform = duration ? 'scale(0.9)' : 'none';
            // Finish hiding the surface after its transition.
            this._animationTimers.push(setTimeout(() => {
                // Hide native submenu popovers.
                if (this.dropdownEl.matches(':popover-open'))
                    // Remove the popup from the top layer.
                    this.dropdownEl.hidePopover();
                // Restore closed styling.
                this._resetDropdownStyles();
                // Notify callers after dismissal.
                if (typeof this.options.onCloseEnd === 'function')
                    // Dispatch the closing callback.
                    this.options.onCloseEnd.call(this, this.el);
            }, duration));
        }
        _getClosestAncestor(el, condition) {
            let ancestor = el.parentNode;
            while (ancestor !== null && ancestor !== document) {
                if (condition(ancestor)) {
                    return ancestor;
                }
                ancestor = ancestor.parentElement;
            }
            return null;
        }
        _placeDropdown() {
            // Resolve whether this menu is nested.
            const parent = this._getParentDropdown();
            // Position child menus beside their parent surface.
            if (parent) {
                // Keep submenu positioning independent of parent overflow.
                this._placeSubmenu(parent);
            }
            else {
                // Container here will be closest ancestor with overflow: hidden
                let closestOverflowParent = this._getClosestAncestor(this.dropdownEl, (ancestor) => {
                    // Return whether this ancestor clips its contents.
                    return (!['HTML', 'BODY'].includes(ancestor.tagName) &&
                        getComputedStyle(ancestor).overflow !== 'visible');
                });
                // Fallback
                if (!closestOverflowParent) {
                    // Resolve the root menu's positioning container.
                    closestOverflowParent = ((!!this.dropdownEl.offsetParent ? this.dropdownEl.offsetParent : this.dropdownEl.parentNode));
                }
                // Establish a positioning context for the root popup.
                if (getComputedStyle(closestOverflowParent).position === 'static')
                    // Anchor absolute root positioning to the container.
                    closestOverflowParent.style.position = 'relative';
                //this._moveDropdown(closestOverflowParent);
                // Set width before calculating positionInfo
                const idealWidth = this.options.constrainWidth
                    ? this.el.getBoundingClientRect().width
                    : this.dropdownEl.getBoundingClientRect().width;
                // Apply the requested trigger or natural width.
                this.dropdownEl.style.width = idealWidth + 'px';
                // Resolve the root placement using the existing alignment rules.
                const positionInfo = this._getDropdownPosition(closestOverflowParent);
                // Apply the root horizontal position.
                this.dropdownEl.style.left = positionInfo.x + 'px';
                // Apply the root vertical position.
                this.dropdownEl.style.top = positionInfo.y + 'px';
                // Apply the available root height.
                this.dropdownEl.style.height = positionInfo.height + 'px';
                // Apply the available root width.
                this.dropdownEl.style.width = positionInfo.width + 'px';
                // Animate from the anchored root corner.
                this.dropdownEl.style.transformOrigin = `${positionInfo.horizontalAlignment === 'left' ? '0' : '100%'} ${positionInfo.verticalAlignment === 'top' ? '0' : '100%'}`;
            }
        }
        /**
         * Open dropdown.
         */
        open = () => {
            // Open only closed menus with a valid popup.
            if (!this.isOpen && this.dropdownEl) {
                // Resolve this menu's parent before changing its presentation.
                const parent = this._getParentDropdown();
                // Cancel callbacks from an earlier closing animation.
                this._clearAnimationTimers();
                // Cancel delayed pointer navigation.
                clearTimeout(this._submenuTimer);
                // Keep only one child open at each level.
                if (parent) {
                    // Close sibling submenus without stealing focus.
                    parent._getChildren().filter(child => child !== this).forEach(child => child._close(false));
                    // Synchronize the parent keyboard position only when focus will move.
                    if (this._focusOnOpen)
                        // Record the row to restore with Left or Escape.
                        parent.focusedIndex = Array.from(parent.dropdownEl.children).indexOf(this.el.closest('li'));
                    // Mark fixed submenu presentation.
                    this.dropdownEl.setAttribute('data-submenu', '');
                    // Manage dismissal explicitly across all submenu levels.
                    this.dropdownEl.popover = 'manual';
                }
                // Record the opening state.
                this.isOpen = true;
                // Notify callers before measuring content.
                if (typeof this.options.onOpenStart === 'function')
                    // Dispatch the opening callback.
                    this.options.onOpenStart.call(this, this.el);
                // Reset dimensions and animation state.
                this._resetDropdownStyles();
                // Reveal the popup for measurement.
                this.dropdownEl.style.display = 'block';
                // Lift submenus above their parent's clipping and scrolling container.
                if (parent && !this.dropdownEl.matches(':popover-open'))
                    // Show the fixed submenu in the browser top layer.
                    this.dropdownEl.showPopover();
                // Position the popup at its anchor.
                this._placeDropdown();
                // Animate the popup and transfer focus when appropriate.
                this._animateIn();
                // Bind document handlers after the triggering click completes.
                this._animationTimers.push(setTimeout(() => this._setupTemporaryEventHandlers(), 0));
                // Announce the expanded trigger.
                this.el.ariaExpanded = 'true';
            }
        };
        /** Close this menu and its descendants, restoring the trigger focus. */
        close = () => {
            // Use the normal focus-restoring dismissal path.
            this._close(true);
        };
        /** Close descendants without repeatedly moving focus through the tree. */
        _close(restoreFocus) {
            // Close only open menus.
            if (this.isOpen) {
                // Cancel pending pointer activation.
                clearTimeout(this._submenuTimer);
                // Cancel opening callbacks that could refocus a closed popup.
                this._clearAnimationTimers();
                // Close descendants before the parent surface disappears.
                this._getChildren().forEach(child => child._close(false));
                // Record the closed state.
                this.isOpen = false;
                // Reset keyboard navigation.
                this.focusedIndex = -1;
                // Cancel pending typeahead cleanup.
                clearTimeout(this.filterTimeout);
                // Reset the typeahead prefix.
                this.filterQuery = [];
                // Notify callers before dismissal.
                if (typeof this.options.onCloseStart === 'function')
                    // Dispatch the closing callback.
                    this.options.onCloseStart.call(this, this.el);
                // Animate the surface out.
                this._animateOut();
                // Stop observing keyboard and document events.
                this._removeTemporaryEventHandlers();
                // Restore focus only for the menu explicitly dismissed.
                if (restoreFocus && this.options.autoFocus)
                    // Return to its trigger without scrolling the document.
                    this.el.focus({ preventScroll: true });
                // Announce the collapsed trigger.
                this.el.ariaExpanded = 'false';
            }
        }
        /**
         * While dropdown is open, you can recalculate its dimensions if its contents have changed.
         */
        recalculateDimensions = () => {
            if (this.isOpen) {
                this._resetDropdownPositioningStyles();
                this._placeDropdown();
            }
        };
    }

    /** Shared tooltip configuration for direct imports and lazy component tooltips. */
    function createTooltipWith(factory, fill, target, style, options = {}) {
        // Dynamic imports of CommonJS builds can wrap Tippy in one or more
        // default exports. Static ESM imports and browser globals are callable already.
        let resolved = factory;
        const seen = new Set();
        while (resolved && typeof resolved === "object" && !seen.has(resolved)) {
            seen.add(resolved);
            const module = resolved;
            fill ??= module.animateFill;
            resolved = module.default;
        }
        if (typeof resolved !== "function") {
            throw new TypeError('kmaterialize: "tippy.js" did not export a tooltip function.');
        }
        const create = resolved;
        const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        const instance = create(target, {
            animateFill: !reducedMotion && !!fill,
            arrow: false,
            plugins: fill ? [fill] : [],
            placement: "auto",
            theme: style === "material" ? "materialize" : "",
            allowHTML: false,
            ...options,
            ...(reducedMotion
                ? { animateFill: false, animation: false, duration: 0 }
                : {}),
        });
        // Escape dismisses a focused tooltip without moving keyboard focus.
        const escape = (event) => {
            if (event.key === "Escape")
                instance.hide();
        };
        document.addEventListener("keydown", escape);
        const destroy = instance.destroy.bind(instance);
        instance.destroy = () => {
            document.removeEventListener("keydown", escape);
            destroy();
        };
        return instance;
    }

    let pending;
    /** Keep the optional tooltip peer out of the core bundle until a trigger needs it. */
    function loadTooltipPeer() {
        if (!pending) {
            pending = loadPeer({
                specifier: 'tippy.js', globalName: 'tippy', feature: 'Classic tooltips',
                cdnHint: '<script src="path/to/tippy-bundle.umd.min.js"></script>',
            }, async () => {
                const module = await import('tippy.js');
                return { create: module.default, fill: module.animateFill };
            }).then(peer => typeof peer === 'function'
                ? { create: peer, fill: peer.animateFill }
                : peer).catch(error => { pending = undefined; throw error; });
        }
        return pending;
    }

    const string$1 = (value = '', select) => ({ type: 'string', default: value, select });
    const boolean = () => ({ type: 'boolean', default: false, reflect: true });
    const escape$1 = (value) => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
    const sizes = { small: 'xs', normal: 'sm', large: 'md', 'extra-large': 'lg' };
    // Palette names from sass/_colors.scss take precedence over CSS named colors.
    const paletteColors = new Set([
        'materialize-red', 'red', 'pink', 'purple', 'deep-purple', 'indigo',
        'blue', 'light-blue', 'cyan', 'teal', 'green', 'light-green', 'lime',
        'yellow', 'amber', 'orange', 'deep-orange', 'brown', 'blue-grey',
        'grey', 'gold', 'black', 'white', 'transparent',
    ]);
    /** RegularBtn's attribute API, backed by the renamed Crazycomponent2 runtime. */
    class CrazyButton extends Kmcomponent {
        static properties = {
            type: string$1('floating', ['floating', 'extended', 'icon', 'fab', 'extended-fab', 'rail']),
            depth: string$1('flat', ['flat', 'outlined', '1', '2', '3', '4', '5']),
            shape: string$1('round', ['round', 'box', 'square', 'round-left', 'round-right']),
            size: string$1('large', ['small', 'normal', 'large', 'extra-large', 'xs', 'sm', 'md', 'lg', 'xl']),
            wave: string$1('light', ['light', 'dark', 'false']),
            'tooltip-style': string$1('classic', ['classic', 'material']),
            'tooltip-position': string$1('top', ['top', 'right', 'bottom', 'left']),
            cursor: string$1(),
            label: string$1(), 'icon-class': string$1('material-icons'), 'icon-text': string$1(),
            'icon-image': string$1(), 'icon-image-style': string$1(),
            'icon-position': string$1('right', ['left', 'right']),
            'color-primary': string$1(), 'color-secondary': string$1(),
            'data-view': string$1(), 'aria-current': string$1(),
            'aria-controls': string$1(), 'aria-pressed': string$1(),
            href: string$1(), target: string$1('_self', ['_self', '_blank']),
            variant: string$1('', ['', 'filled', 'tonal', 'outlined', 'elevated', 'text', 'standard']),
            disabled: boolean(), toggle: boolean(), pressed: boolean(),
            'icon-width': string$1('normal', ['normal', 'narrow', 'wide']),
            'fab-color': string$1('primary', ['primary', 'secondary', 'tertiary']),
            'fab-size': string$1('normal', ['small', 'normal', 'large']),
            'menu-target': string$1(), split: boolean(), 'menu-label': string$1('More options'),
            'aria-label': string$1(), 'button-type': string$1('button', ['button', 'submit', 'reset']),
            name: string$1(), value: string$1(), form: string$1(), action: string$1(),
        };
        /** Resolves when the current render’s optional tooltip has initialized. */
        tooltipReady = Promise.resolve();
        getCurrentAttribute(name) { return this.getProperty(name); }
        hasCurrentAttribute(name) { return Boolean(this.getProperty(name)); }
        render() {
            const a = this.prepareContext().attributes;
            const rail = a.type === 'rail';
            const iconOnly = ['floating', 'icon', 'fab'].includes(String(a.type));
            const fab = ['fab', 'extended-fab'].includes(String(a.type));
            const variant = a.variant || (a.depth === 'flat' ? 'text' : a.depth === 'outlined' ? 'outlined' : 'elevated');
            // Resolve asymmetric shapes independently from the legacy square aliases.
            const shapeClass = ['round-left', 'round-right'].includes(String(a.shape))
                ? `btn-${a.shape}` : a.shape !== 'round' ? 'btn-square' : '';
            // Combine the chosen shape with the existing button variants.
            const classes = rail ? 'btn btn-rail' : ['btn', 'btn-expressive', variant === 'standard' ? 'btn-icon-standard' : variant,
                `btn-${sizes[String(a.size)] || a.size}`, shapeClass,
                iconOnly ? 'btn-icon' : '', a.toggle ? 'btn-toggle' : '',
                a['icon-width'] !== 'normal' ? `btn-icon-${a['icon-width']}` : '',
                fab ? `btn-fab fab-${a['fab-color']} fab-${a['fab-size']}` : '',
                a.type === 'extended-fab' ? 'btn-fab-extended' : '',
                a.wave !== 'false' ? `waves-effect ${a.wave === 'light' ? 'waves-light' : ''}` : '',
                /^[1-5]$/.test(String(a.depth)) ? `z-depth-${a.depth}` : '',
            ].filter(Boolean).join(' ');
            const icon = a['icon-image']
                ? `<img src="${escape$1(a['icon-image'])}" alt="" style="${escape$1(a['icon-image-style'])}">`
                : a['icon-text'] ? `<i class="${escape$1(a['icon-class'])}" aria-hidden="true">${escape$1(a['icon-text'])}</i>` : '';
            const label = iconOnly ? '' : `<slot>${escape$1(a.label)}</slot>`;
            const content = rail
                ? `<span class="m3-rail-icon">${icon}</span><span>${label}</span>`
                : a['icon-position'] === 'left' ? icon + label : label + icon;
            const menu = a['menu-target'] && !a.split;
            // A disabled link becomes a native disabled button, including keyboard behavior.
            const link = a.href && !a.disabled;
            const tag = link ? 'a' : 'button';
            const attributes = link
                ? `href="${escape$1(a.href)}" target="${escape$1(a.target)}"${a.target === '_blank' ? ' rel="noopener noreferrer"' : ''}`
                : `type="${escape$1(a['button-type'])}" ${a.disabled ? 'disabled' : ''} name="${escape$1(a.name)}" value="${escape$1(a.value)}"${a.form ? ` form="${escape$1(a.form)}"` : ''}`;
            const menuAttrs = `data-target="${escape$1(a['menu-target'])}" aria-haspopup="true" aria-expanded="false" aria-controls="${escape$1(a['menu-target'])}"`;
            const button = `<${tag} part="button" class="${escape$1(classes)}${menu ? ' dropdown-trigger no-autoinit btn-menu-trigger' : ''}" ${attributes}
      ${a['aria-label'] || iconOnly ? `aria-label="${escape$1(a['aria-label'] || a.label || a['icon-text'] || 'Button')}"` : ''}
      ${a['data-view'] ? `data-view="${escape$1(a['data-view'])}"` : ''}
      ${a['aria-current'] ? `aria-current="${escape$1(a['aria-current'])}"` : ''}
      ${a.toggle ? `aria-pressed="${a.pressed}"` : a['aria-pressed'] ? `aria-pressed="${escape$1(a['aria-pressed'])}"` : ''}
      ${a['aria-controls'] && !menu ? `aria-controls="${escape$1(a['aria-controls'])}"` : ''} ${menu ? menuAttrs : ''}>${content}</${tag}>`;
            return a.split && a['menu-target']
                ? `<span class="btn-split">${button}<button type="button" class="${escape$1(classes)} btn-icon btn-menu-trigger dropdown-trigger no-autoinit" ${menuAttrs} aria-label="${escape$1(a['menu-label'])}" ${a.disabled ? 'disabled' : ''}><i class="material-icons" aria-hidden="true">arrow_drop_down</i></button></span>`
                : button;
        }
        postRender() {
            // Read the current component attributes.
            const a = this.prepareContext().attributes;
            // Locate the rendered native control.
            const button = this.querySelector('[part="button"]');
            // Apply caller colors to each rendered control.
            for (const el of this.querySelectorAll('.btn')) {
                // Respect disabled state when customizing the cursor.
                if (!a.disabled && a.cursor)
                    // Let CSSOM validate the supplied cursor value.
                    el.style.cursor = String(a.cursor);
                // Apply the background color before restoring focus.
                this.applyColor(el, String(a['color-primary']), false);
                // Apply the foreground and outline color.
                this.applyColor(el, String(a['color-secondary']), true);
            }
            // Restore focus after styles are applied to avoid a color transition.
            if (this.restoreFocus) {
                // Return keyboard focus to the rebuilt control.
                button.focus();
                // Clear the pending focus restoration.
                this.restoreFocus = false;
            }
            // Give icon-only controls an accessible visual tooltip.
            if (['floating', 'icon', 'fab'].includes(String(a.type)) && a.label) {
                // Track the optional tooltip instance.
                let tooltip;
                // Track asynchronous cleanup.
                let cancelled = false;
                // Dispose tooltips when the control rerenders.
                this.onCleanup(() => {
                    // Prevent late tooltip creation.
                    cancelled = true;
                    // Release an already-created tooltip.
                    tooltip?.destroy();
                });
                // Load the tooltip peer on demand.
                this.tooltipReady = loadTooltipPeer().then(peer => {
                    // Create tooltips only for the current render.
                    if (!cancelled)
                        // Attach the configured label and placement.
                        tooltip = createTooltipWith(peer.create, peer.fill, button, a['tooltip-style'], {
                            content: String(a.label), placement: a['tooltip-position'],
                        });
                });
                // Keep optional tooltip failures from becoming unhandled page errors.
                void this.tooltipReady.catch(() => {
                    // Preserve a visual label when the tooltip peer is unavailable.
                    if (!cancelled)
                        // Fall back to the browser tooltip without changing the accessible name.
                        button.title = String(a.label);
                });
            }
            // Handle native activation through one public custom event.
            const click = () => {
                // Ignore disabled controls.
                if (!this.getProperty('disabled')) {
                    // Update optional toggle state.
                    if (this.getProperty('toggle')) {
                        // Find an owning selection group.
                        const group = this.closest('[data-selection]');
                        // Enforce exclusive selection where configured.
                        if (group?.getAttribute('data-selection') === 'single') {
                            // Update toggle controls in the same group.
                            group.querySelectorAll('crazy-button, regular-btn').forEach(peer => {
                                // Exclude nested groups and non-toggle controls.
                                if (peer.closest('[data-selection]') === group && peer.getProperty('toggle'))
                                    // Select this control and release its peers.
                                    peer.setProperty('pressed', peer === this);
                            });
                        }
                        else
                            // Toggle independent controls directly.
                            this.setProperty('pressed', !this.getProperty('pressed'));
                    }
                    // Emit the existing public activation event.
                    this.dispatchEvent(new CustomEvent('buttonaction', { bubbles: true, composed: true, detail: {
                            action: this.getProperty('action') || this.getProperty('label'),
                            pressed: this.getProperty('toggle') ? String(this.getProperty('pressed')) : null,
                        } }));
                }
            };
            // Listen to the rendered native button.
            button.addEventListener('click', click);
            // Preserve focus and release the listener on rerender.
            this.onCleanup(() => {
                // Remember whether this render owned keyboard focus.
                this.restoreFocus = document.activeElement === button;
                // Release the old native control.
                button.removeEventListener('click', click);
            });
            // Resolve an optional dropdown trigger.
            const trigger = this.querySelector('.dropdown-trigger');
            // Read its external menu identifier.
            const menuTarget = String(a['menu-target'] ?? '');
            // Resolve the authored menu node.
            const menu = trigger && menuTarget ? document.getElementById(menuTarget) : null;
            // Initialize an enabled menu control.
            if (trigger && menu && !a.disabled) {
                // Preserve the original menu location.
                const parent = menu.parentNode;
                // Preserve its position among siblings.
                const next = menu.nextSibling;
                // Keep the menu outside light-DOM slots and scrolling toolbar clipping.
                const dropdown = Dropdown.init(trigger, {
                    container: this.closest('dialog') || this.ownerDocument.body,
                    alignment: 'right', constrainWidth: false, coverTrigger: false, closeOnClick: true,
                    onOpenStart: () => trigger.setAttribute('aria-expanded', 'true'),
                    onCloseEnd: () => trigger.setAttribute('aria-expanded', 'false'),
                });
                // Avoid duplicate activation from Enter's native default.
                const keydown = (event) => {
                    // Handle only the menu activation key.
                    if (event.key === 'Enter')
                        // Let Dropdown own keyboard activation.
                        event.preventDefault();
                };
                // Observe menu keys before default button activation.
                menu.addEventListener('keydown', keydown, true);
                // Restore caller-owned menu nodes on rerender or disconnection.
                this.onCleanup(() => {
                    // Release dropdown behavior and positioning.
                    dropdown.destroy();
                    // Remove this render's keyboard listener.
                    menu.removeEventListener('keydown', keydown, true);
                    // Restore the menu's authored location when available.
                    if (parent)
                        // Keep external menus out of subsequent slot projection.
                        parent.insertBefore(menu, next?.parentNode === parent ? next : null);
                });
            }
        }
        restoreFocus = false;
        applyColor(element, color, foreground) {
            color = color.trim();
            if (!color || this.getProperty('disabled'))
                return;
            if (!paletteColors.has(color) && CSS.supports('color', color)) {
                element.style.setProperty(foreground ? 'color' : 'background-color', color);
                if (foreground)
                    element.style.borderColor = color;
            }
            else {
                // Rodeo accepts Materialize palette classes, e.g. "blue lighten-5".
                element.classList.add(...color.trim().split(/\s+/).map((token, index) => foreground ? index === 0 ? `${token}-text` : `text-${token}` : token));
                if (foreground)
                    element.style.borderColor = 'currentColor';
            }
        }
    }
    if (typeof customElements !== 'undefined' && !customElements.get('crazy-button'))
        customElements.define('crazy-button', CrazyButton);
    // Native customElements requires a separate constructor for an alias.
    if (typeof customElements !== 'undefined' && !customElements.get('regular-btn'))
        customElements.define('regular-btn', class RegularBtn extends CrazyButton {
        });

    const _defaults$y = {
        code: "",
        language: "plain",
        title: "",
        copy: true,
        highlight: true,
        copyLabel: "Copy code",
        copiedLabel: "Copied!",
        errorLabel: "Unable to copy",
    };
    /** A themed code card. Source text is never executed or interpreted as markup. */
    class CodeCard extends Component {
        ready;
        _prism;
        _originalNodes;
        _addedClasses;
        _code;
        _pre;
        _button;
        _status;
        _timer;
        _copying = false;
        _destroyed = false;
        _revision = 0;
        constructor(el, options = {}) {
            super(el, options, CodeCard);
            const source = el.querySelector("pre > code, code");
            const language = Array.from(source?.classList || []).find(name => name.startsWith("language-"))?.slice(9);
            this.options = {
                ...CodeCard.defaults,
                code: source?.textContent || "",
                language: el.dataset.codeLanguage || language || "plain",
                title: el.dataset.codeTitle || "",
                copy: el.dataset.codeCopy !== "false",
                highlight: el.dataset.codeHighlight !== "false",
                ...options,
            };
            this._originalNodes = Array.from(el.childNodes);
            this._addedClasses = ["card", "code-card"].filter(name => !el.classList.contains(name));
            el.classList.add(...this._addedClasses);
            el["M_CodeCard"] = this;
            this._createElements();
            this._render();
            this.ready = this.update({});
        }
        static get defaults() { return _defaults$y; }
        static init(els, options = {}) {
            return super.init(els, options, CodeCard);
        }
        static getInstance(el) { return el["M_CodeCard"]; }
        /** Update content, language, title, or the optional copy control. */
        async update(options) {
            if (this._destroyed)
                return;
            this.options = { ...this.options, ...options };
            this._revision++;
            clearTimeout(this._timer);
            this._setCopyFeedback("content_copy");
            this._render();
            if (this.options.highlight && !this._prism) {
                this._prism = await loadPeer({
                    specifier: "prismjs",
                    globalName: "Prism",
                    feature: "CodeCard syntax highlighting",
                    cdnHint: '<script src="path/to/prism.js" data-manual></script> (include the language grammars you use)',
                }, async () => {
                    const scope = window;
                    const created = !scope.Prism;
                    if (created)
                        scope.Prism = { manual: true };
                    try {
                        return await import('prismjs');
                    }
                    catch (error) {
                        if (created)
                            delete scope.Prism;
                        throw error;
                    }
                });
            }
            if (!this._destroyed)
                this._render();
        }
        getCode() { return this.options.code; }
        /** Copy the original source, preserving whitespace and excluding UI labels. */
        async copy() {
            if (this._destroyed || this._copying || !this.options.copy)
                return false;
            const revision = this._revision;
            const restoreFocus = this._button.contains(document.activeElement);
            this._copying = true;
            this._button.setProperty("disabled", true);
            clearTimeout(this._timer);
            this._setCopyFeedback("content_copy");
            let success = false;
            try {
                await navigator.clipboard.writeText(this.options.code);
                success = true;
            }
            catch {
                // Leave the source available for manual selection when clipboard access fails.
            }
            finally {
                this._copying = false;
            }
            if (this._destroyed)
                return success;
            this._button.setProperty("disabled", false);
            if (revision === this._revision) {
                this._setCopyFeedback(success ? "check" : "error_outline", success ? this.options.copiedLabel : this.options.errorLabel);
                this._timer = setTimeout(() => this._setCopyFeedback("content_copy"), 2000);
            }
            await this._button.updateComplete;
            if (this._destroyed)
                return success;
            if (restoreFocus && document.activeElement === document.body && this.options.copy && this._button.isConnected)
                this._button.querySelector("button")?.focus({ preventScroll: true });
            this.el.dispatchEvent(new CustomEvent("codecopy", { bubbles: true, detail: { success } }));
            return success;
        }
        /** Restore the authored markup and remove component-owned listeners. */
        destroy() {
            if (this._destroyed)
                return;
            this._destroyed = true;
            clearTimeout(this._timer);
            this._button.removeEventListener("buttonaction", this._onCopy);
            this.el.replaceChildren(...this._originalNodes);
            this.el.classList.remove(...this._addedClasses);
            delete this.el["M_CodeCard"];
        }
        _onCopy = () => { void this.copy(); };
        _createElements() {
            this._status = document.createElement("span");
            this._status.className = "code-card-status";
            this._status.setAttribute("role", "status");
            this._button = new CrazyButton();
            this._button.className = "code-card-copy";
            this._button.setAttribute("type", "icon");
            this._button.setAttribute("variant", "standard");
            this._button.setAttribute("size", "xs");
            this._button.addEventListener("buttonaction", this._onCopy);
            this._pre = document.createElement("pre");
            this._pre.className = "code-card-body";
            this._pre.tabIndex = 0;
            this._code = document.createElement("code");
            this._pre.append(this._code);
            this.el.replaceChildren(this._status, this._button, this._pre);
        }
        _setCopyFeedback(icon, message = "") {
            this._status.textContent = message;
            this._button.setAttribute("icon-text", icon);
            this._button.setAttribute("aria-label", message || this.options.copyLabel);
            this._button.title = message || this.options.copyLabel;
        }
        _render() {
            const requested = this.options.language.trim().toLowerCase();
            const aliases = { html: "markup", xml: "markup", js: "javascript", ts: "typescript", shell: "bash", text: "plain", plaintext: "plain" };
            const language = /^[a-z0-9-]+$/.test(requested) ? aliases[requested] || requested : "plain";
            const labels = { markup: "HTML", css: "CSS", javascript: "JavaScript", typescript: "TypeScript", php: "PHP", json: "JSON", yaml: "YAML", bash: "Shell", python: "Python", handlebars: "Handlebars", plain: "Plain text" };
            this._pre.setAttribute("aria-label", this.options.title || (labels[language] || requested.toUpperCase()) + " code");
            this._button.hidden = !this.options.copy;
            this._code.className = "language-" + language;
            let grammar = this._prism?.languages[language];
            if (grammar && (language === "javascript" || language === "typescript")) {
                // Match the documentation's class and browser-global colors without changing shared grammars.
                const classes = grammar["class-name"];
                grammar = {
                    ...grammar,
                    "class-name": [
                        ...(Array.isArray(classes) ? classes : classes ? [classes] : []),
                        { pattern: /\b[A-Z][\w$]*(?=\s*\.)/ },
                    ],
                    "builtin-variable": /\b(?:document|window|console|navigator|globalThis)\b/,
                };
            }
            if (this.options.highlight && grammar)
                this._code.innerHTML = this._prism.highlight(this.options.code, grammar, language);
            else
                this._code.textContent = this.options.code;
        }
    }

    const _defaults$x = {
        data: [], // Autocomplete data set
        onAutocomplete: null, // Callback for when autocompleted
        dropdownOptions: {
            // Default dropdown options
            autoFocus: false,
            closeOnClick: false,
            coverTrigger: false
        },
        minLength: 1, // Min characters before autocomplete starts
        isMultiSelect: false,
        onSearch: (text, autocomplete) => {
            const normSearch = text.toLocaleLowerCase();
            autocomplete.setMenuItems(autocomplete.data.filter((option) => option.id.toString().toLocaleLowerCase().includes(normSearch) ||
                option.text?.toLocaleLowerCase().includes(normSearch)));
        },
        maxDropDownHeight: '300px',
        allowUnsafeHTML: false,
        selected: [],
    };
    class Autocomplete extends Component {
        /** If the autocomplete is open. */
        isOpen;
        /** Number of matching autocomplete options. */
        count;
        /** Index of the current selected option. */
        activeIndex;
        oldVal;
        $active;
        _mousedown;
        container;
        /** Instance of the dropdown plugin for this autocomplete. */
        dropdown;
        static _keydown;
        selectedValues;
        menuItems;
        data;
        constructor(el, options) {
            super(el, options, Autocomplete);
            this.el['M_Autocomplete'] = this;
            this.options = {
                ...Autocomplete.defaults,
                ...options
            };
            this.isOpen = false;
            this.count = 0;
            this.activeIndex = -1;
            this.oldVal = '';
            this.selectedValues =
                this.selectedValues ||
                    this.options.selected.map((value) => ({ id: value })) ||
                    [];
            this.menuItems = this.options.data || [];
            this.data = this.options.data || [];
            this.$active = null;
            this._mousedown = false;
            this._setupDropdown();
            this._setupEventHandlers();
        }
        static get defaults() {
            return _defaults$x;
        }
        /**
         * Initializes instances of Autocomplete.
         * @param els HTML elements.
         * @param options Component options.
         */
        static init(els, options = {}) {
            return super.init(els, options, Autocomplete);
        }
        static getInstance(el) {
            return el['M_Autocomplete'];
        }
        destroy() {
            this._removeEventHandlers();
            this._removeDropdown();
            this.el['M_Autocomplete'] = undefined;
        }
        _setupEventHandlers() {
            this.el.addEventListener('blur', this._handleInputBlur);
            this.el.addEventListener('keyup', this._handleInputKeyup);
            this.el.addEventListener('focus', this._handleInputFocus);
            this.el.addEventListener('keydown', this._handleInputKeydown);
            this.el.addEventListener('click', this._handleInputClick);
            this.container.addEventListener('mousedown', this._handleContainerMousedownAndTouchstart);
            this.container.addEventListener('mouseup', this._handleContainerMouseupAndTouchend);
            if (typeof window.ontouchstart !== 'undefined') {
                this.container.addEventListener('touchstart', this._handleContainerMousedownAndTouchstart);
                this.container.addEventListener('touchend', this._handleContainerMouseupAndTouchend);
            }
        }
        _removeEventHandlers() {
            this.el.removeEventListener('blur', this._handleInputBlur);
            this.el.removeEventListener('keyup', this._handleInputKeyup);
            this.el.removeEventListener('focus', this._handleInputFocus);
            this.el.removeEventListener('keydown', this._handleInputKeydown);
            this.el.removeEventListener('click', this._handleInputClick);
            this.container.removeEventListener('mousedown', this._handleContainerMousedownAndTouchstart);
            this.container.removeEventListener('mouseup', this._handleContainerMouseupAndTouchend);
            if (typeof window.ontouchstart !== 'undefined') {
                this.container.removeEventListener('touchstart', this._handleContainerMousedownAndTouchstart);
                this.container.removeEventListener('touchend', this._handleContainerMouseupAndTouchend);
            }
        }
        _setupDropdown() {
            this.container = document.createElement('ul');
            this.container.style.maxHeight = this.options.maxDropDownHeight;
            this.container.id = `autocomplete-options-${Utils.guid()}`;
            this.container.classList.add('autocomplete-content', 'dropdown-content');
            this.container.ariaExpanded = 'true';
            this.el.setAttribute('data-target', this.container.id);
            this.menuItems.forEach((menuItem) => {
                const itemElement = this._createDropdownItem(menuItem);
                this.container.append(itemElement);
            });
            // ! Issue in Component Dropdown: _placeDropdown moves dom-position
            this.el.parentElement.appendChild(this.container);
            // Initialize dropdown
            const dropdownOptions = {
                ...Autocomplete.defaults.dropdownOptions,
                ...this.options.dropdownOptions
            };
            // @todo shouldn't we conditionally check if dropdownOptions.onItemClick is set in first place?
            const userOnItemClick = dropdownOptions.onItemClick;
            // Ensuring the select Option call when user passes custom onItemClick function to dropdown
            dropdownOptions.onItemClick = (li) => {
                if (!li)
                    return;
                const entryID = li.getAttribute('data-id');
                this.selectOption(entryID);
                // Handle user declared onItemClick if needed
                if (userOnItemClick && typeof userOnItemClick === 'function')
                    userOnItemClick.call(this.dropdown, this.el);
            };
            this.dropdown = Dropdown.init(this.el, dropdownOptions);
            // ! Workaround for Label: move label up again
            // TODO: Just use PopperJS in future!
            const label = this.el.parentElement.querySelector('label');
            if (label)
                this.el.after(label);
            // Sketchy removal of dropdown click handler
            this.el.removeEventListener('click', this.dropdown._handleClick);
            if (!this.options.isMultiSelect && !(this.options.selected.length === 0)) {
                const selectedValue = this.menuItems.filter((value) => value.id === this.selectedValues[0].id);
                this.el.value = selectedValue[0].text;
            }
            // Set Value if already set in HTML
            if (this.el.value)
                this.selectOption(this.el.value);
            // Add StatusInfo
            const div = document.createElement('div');
            div.classList.add('status-info');
            div.setAttribute('style', 'position: absolute;right:0;top:0;');
            this.el.parentElement.appendChild(div);
            this._updateSelectedInfo();
        }
        _removeDropdown() {
            this.el.parentElement.querySelector('.autocomplete-selected')?.remove();
            this.container.ariaExpanded = 'false';
            this.container.parentNode.removeChild(this.container);
        }
        _handleInputBlur = () => {
            if (!this._mousedown) {
                this.close();
                this._resetAutocomplete();
            }
        };
        _handleInputKeyup = (e) => {
            if (e.type === 'keyup')
                Autocomplete._keydown = false;
            this.count = 0;
            const actualValue = this.el.value.toLocaleLowerCase();
            // Don't capture enter or arrow key usage.
            if (Utils.keys.ENTER.includes(e.key) ||
                Utils.keys.ARROW_UP.includes(e.key) ||
                Utils.keys.ARROW_DOWN.includes(e.key))
                return;
            // Check if the input isn't empty
            // Check if focus triggered by tab
            if (this.oldVal !== actualValue && Utils.tabPressed) {
                this.open();
            }
            this._inputChangeDetection(actualValue);
        };
        _handleInputFocus = () => {
            this.count = 0;
            const actualValue = this.el.value.toLocaleLowerCase();
            this._inputChangeDetection(actualValue);
        };
        _inputChangeDetection = (value) => {
            // Value has changed!
            if (this.oldVal !== value) {
                this._setStatusLoading();
                this.options.onSearch(this.el.value, this);
            }
            // Reset Single-Select when Input cleared
            if (!this.options.isMultiSelect && this.el.value.length === 0) {
                this.selectedValues = [];
                this._triggerChanged();
            }
            this.oldVal = value;
        };
        _handleInputKeydown = (e) => {
            Autocomplete._keydown = true;
            // Arrow keys and enter key usage
            const numItems = this.container.querySelectorAll('li').length;
            // select element on Enter
            if (Utils.keys.ENTER.includes(e.key) && this.activeIndex >= 0) {
                const liElement = this.container.querySelectorAll('li')[this.activeIndex];
                if (liElement) {
                    this.selectOption(liElement.getAttribute('data-id'));
                    e.preventDefault();
                }
                return;
            }
            // Capture up and down key
            if (Utils.keys.ARROW_UP.includes(e.key) || Utils.keys.ARROW_DOWN.includes(e.key)) {
                e.preventDefault();
                if (Utils.keys.ARROW_UP.includes(e.key) && this.activeIndex > 0)
                    this.activeIndex--;
                if (Utils.keys.ARROW_DOWN.includes(e.key) && this.activeIndex < numItems - 1)
                    this.activeIndex++;
                this.$active?.classList.remove('active');
                if (this.activeIndex >= 0) {
                    this.$active = this.container.querySelectorAll('li')[this.activeIndex];
                    this.$active?.classList.add('active');
                    // Focus selected
                    this.container.children[this.activeIndex].scrollIntoView({
                        behavior: 'smooth',
                        block: 'nearest',
                        inline: 'nearest'
                    });
                }
            }
        };
        _handleInputClick = () => {
            this.open();
        };
        _handleContainerMousedownAndTouchstart = () => {
            this._mousedown = true;
        };
        _handleContainerMouseupAndTouchend = () => {
            this._mousedown = false;
        };
        _resetCurrentElementPosition() {
            this.activeIndex = -1;
            this.$active?.classList.remove('active');
        }
        _resetAutocomplete() {
            this.container.replaceChildren();
            this._resetCurrentElementPosition();
            this.oldVal = null;
            this.isOpen = false;
            this._mousedown = false;
        }
        _highlightPartialText(input, label) {
            const start = label.toLocaleLowerCase().indexOf('' + input.toLocaleLowerCase() + '');
            const end = start + input.length - 1;
            //custom filters may return results where the string does not match any part
            if (start == -1 || end == -1) {
                return [label, '', ''];
            }
            return [label.slice(0, start), label.slice(start, end + 1), label.slice(end + 1)];
        }
        _createDropdownItem(entry) {
            const item = document.createElement('li');
            item.setAttribute('data-id', entry.id);
            item.setAttribute('style', 'display:grid; grid-auto-flow: column; user-select: none; align-items: center;');
            item.tabIndex = 0;
            // Checkbox
            if (this.options.isMultiSelect) {
                item.innerHTML = `
        <div class="item-selection" style="text-align:center;">
        <input type="checkbox"${this.selectedValues.some((sel) => sel.id === entry.id) ? ' checked="checked"' : ''}><span style="padding-left:21px;"></span>
      </div>`;
            }
            // Image
            if (entry.image) {
                const img = document.createElement('img');
                img.classList.add('circle');
                img.src = entry.image;
                item.appendChild(img);
            }
            // Text
            const inputText = this.el.value.toLocaleLowerCase();
            const parts = this._highlightPartialText(inputText, (entry.text || entry.id).toString());
            const div = document.createElement('div');
            div.setAttribute('style', 'line-height:1.2;font-weight:500;');
            if (this.options.allowUnsafeHTML) {
                div.innerHTML = parts[0] + '<span class="highlight">' + parts[1] + '</span>' + parts[2];
            }
            else {
                div.appendChild(document.createTextNode(parts[0]));
                if (parts[1]) {
                    const highlight = document.createElement('span');
                    highlight.textContent = parts[1];
                    highlight.classList.add('highlight');
                    div.appendChild(highlight);
                    div.appendChild(document.createTextNode(parts[2]));
                }
            }
            const itemText = document.createElement('div');
            itemText.classList.add('item-text');
            itemText.setAttribute('style', 'padding:5px;overflow:hidden;');
            item.appendChild(itemText);
            item.querySelector('.item-text').appendChild(div);
            // Description
            if (typeof entry.description === 'string' ||
                (typeof entry.description === 'number' && !isNaN(entry.description))) {
                const description = document.createElement('small');
                description.setAttribute('style', 'line-height:1.3;color:grey;white-space:nowrap;text-overflow:ellipsis;display:block;width:90%;overflow:hidden;');
                description.innerText = entry.description;
                item.querySelector('.item-text').appendChild(description);
            }
            // Set Grid
            const getGridConfig = () => {
                if (this.options.isMultiSelect) {
                    if (entry.image)
                        return '40px min-content auto'; // cb-img-txt
                    return '40px auto'; // cb-txt
                }
                if (entry.image)
                    return 'min-content auto'; // img-txt
                return 'auto'; // txt
            };
            item.style.gridTemplateColumns = getGridConfig();
            return item;
        }
        _renderDropdown() {
            this._resetAutocomplete();
            // Check if Data is empty
            if (this.menuItems.length === 0) {
                this.menuItems = this.selectedValues; // Show selected Items
            }
            for (let i = 0; i < this.menuItems.length; i++) {
                const item = this._createDropdownItem(this.menuItems[i]);
                this.container.append(item);
            }
        }
        _setStatusLoading() {
            this.el.parentElement.querySelector('.status-info').innerHTML = `<div style="height:100%;width:50px;"><svg version="1.1" id="L4" xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" x="0px" y="0px" viewBox="0 0 100 100" enable-background="new 0 0 0 0" xml:space="preserve">
    <circle fill="#888c" stroke="none" cx="6" cy="50" r="6"><animate attributeName="opacity" dur="1s" values="0;1;0" repeatCount="indefinite" begin="0.1"/></circle>
    <circle fill="#888c" stroke="none" cx="26" cy="50" r="6"><animate attributeName="opacity" dur="1s" values="0;1;0" repeatCount="indefinite" begin="0.2"/></circle>
    <circle fill="#888c" stroke="none" cx="46" cy="50" r="6"><animate attributeName="opacity" dur="1s" values="0;1;0" repeatCount="indefinite"  begin="0.3"/></circle>
  </svg></div>`;
        }
        _updateSelectedInfo() {
            if (this.options.isMultiSelect) {
                let selected = this.el.parentElement.querySelector('.autocomplete-selected');
                if (!selected) {
                    selected = document.createElement('div');
                    selected.className = 'autocomplete-selected';
                    selected.setAttribute('aria-label', 'Selected items');
                    this.el.parentElement.append(selected);
                }
                selected.replaceChildren();
                for (const entry of this.selectedValues) {
                    const chip = document.createElement('span');
                    chip.className = 'autocomplete-selected-chip';
                    const text = document.createElement('span');
                    text.textContent = String(entry.text ?? entry.id);
                    const remove = document.createElement('button');
                    remove.type = 'button';
                    remove.setAttribute('aria-label', `Remove ${text.textContent}`);
                    remove.textContent = '×';
                    remove.addEventListener('click', () => {
                        this.selectedValues = this.selectedValues.filter(item => item.id !== entry.id);
                        this._updateSelectedInfo();
                        if (this.dropdown.isOpen)
                            this._renderDropdown();
                        this._triggerChanged();
                        this.el.focus({ preventScroll: true });
                    });
                    chip.append(text, remove);
                    selected.append(chip);
                }
                selected.hidden = !this.selectedValues.length;
            }
            const statusElement = this.el.parentElement.querySelector('.status-info');
            if (statusElement) {
                if (this.options.isMultiSelect)
                    statusElement.innerHTML = this.selectedValues.length.toString();
                else
                    statusElement.innerHTML = '';
            }
        }
        _refreshInputText() {
            if (this.selectedValues.length === 1) {
                const entry = this.selectedValues[0];
                this.el.value = entry.text || entry.id; // Write Text to Input
            }
        }
        _triggerChanged() {
            this.el.dispatchEvent(new Event('change'));
            // Trigger Autocomplete Event
            if (typeof this.options.onAutocomplete === 'function')
                this.options.onAutocomplete.call(this, this.selectedValues);
        }
        /**
         * Show autocomplete.
         */
        open = () => {
            const inputText = this.el.value.toLocaleLowerCase();
            this._resetAutocomplete();
            if (inputText.length >= this.options.minLength) {
                this.isOpen = true;
                this._renderDropdown();
            }
            // Open dropdown
            if (!this.dropdown.isOpen) {
                setTimeout(() => {
                    this.dropdown.open();
                }, 0); // TODO: why?
            }
            else
                this.dropdown.recalculateDimensions(); // Recalculate dropdown when its already open
        };
        /**
         * Hide autocomplete.
         */
        close = () => {
            this.dropdown.close();
        };
        /**
         * Updates the visible or selectable items shown in the menu.
         * @param menuItems Items to be available.
         * @param selected Selected item ids
         * @param open Option to conditionally open dropdown
         * @param initial Condition to set initial data
         */
        setMenuItems(menuItems, selected = null, open = true, initial = false) {
            this.menuItems = menuItems;
            this.options.data = menuItems;
            if (initial) {
                this.data = menuItems;
            }
            if (selected) {
                this.selectedValues = this.menuItems.filter((item) => !(selected.indexOf(item.id) === -1));
            }
            if (this.options.isMultiSelect) {
                this._renderDropdown();
            }
            if (open)
                this.open();
            this._updateSelectedInfo();
            this._triggerChanged();
        }
        /**
         * Sets selected values.
         * @deprecated @see https://github.com/materializecss/materialize/issues/552
         * @param entries
         */
        setValues(entries) {
            this.selectedValues = entries;
            this._updateSelectedInfo();
            if (!this.options.isMultiSelect) {
                this._refreshInputText();
            }
            this._triggerChanged();
        }
        /**
         * Select a specific autocomplete option via id-property.
         * @param id The id of a data-entry.
         */
        selectOption(id) {
            const entry = this.menuItems.find((item) => item.id == id);
            if (!entry)
                return;
            // Toggle Checkbox
            /* const li = this.container.querySelector('li[data-id="' + id + '"]');
            if (!li) return;*/
            if (this.options.isMultiSelect) {
                /* const checkbox = <HTMLInputElement | null>li.querySelector('input[type="checkbox"]');
                checkbox.checked = !checkbox.checked;*/
                if (!(this.selectedValues.filter((selectedEntry) => selectedEntry.id === entry.id).length >= 1))
                    this.selectedValues.push(entry);
                else
                    this.selectedValues = this.selectedValues.filter((selectedEntry) => selectedEntry.id !== entry.id);
                this._renderDropdown();
                this.el.focus();
            }
            else {
                // Single-Select
                this.selectedValues = [entry];
                this._refreshInputText();
                this._resetAutocomplete();
                this.close();
            }
            this._updateSelectedInfo();
            this._triggerChanged();
        }
        selectOptions(ids) {
            const entries = this.menuItems.filter((item) => !(ids.indexOf(item.id) === -1));
            if (!entries)
                return;
            this.selectedValues = entries;
            this._renderDropdown();
        }
    }

    /** Internal runner; Popup.steps supplies the themed dialog and optional peer. */
    async function runPopupSteps(swal, options, fire) {
        if (!options.steps?.length || options.steps.some(step => typeof step.run !== 'function')) {
            throw new TypeError('Popup.steps requires at least one step with a run function.');
        }
        const steps = options.steps.map(step => ({ ...step }));
        const controller = new AbortController();
        const results = [];
        const root = document.createElement('div');
        root.className = 'popup-stepper';
        if (options.description) {
            const description = document.createElement('p');
            description.textContent = options.description;
            root.append(description);
        }
        const progress = document.createElement('progress');
        progress.className = 'popup-stepper-progress';
        progress.max = steps.length;
        progress.value = 0;
        progress.setAttribute('aria-label', 'Completed steps');
        const list = document.createElement('ol');
        list.className = 'popup-stepper-list';
        const rows = steps.map((step, index) => {
            const row = document.createElement('li');
            row.className = 'popup-stepper-step';
            row.dataset.state = 'pending';
            const marker = document.createElement('span');
            marker.className = 'popup-stepper-marker';
            marker.textContent = String(index + 1);
            marker.setAttribute('aria-hidden', 'true');
            const body = document.createElement('div');
            const title = document.createElement('strong');
            title.textContent = step.title;
            const state = document.createElement('span');
            state.className = 'popup-stepper-state';
            state.textContent = 'Waiting';
            const message = document.createElement('p');
            message.textContent = step.description || '';
            const content = document.createElement('div');
            content.className = 'popup-stepper-content';
            body.append(title, state, message, content);
            row.append(marker, body);
            list.append(row);
            return { row, marker, state, message, content };
        });
        const status = document.createElement('p');
        status.className = 'popup-stepper-status';
        status.setAttribute('role', 'status');
        status.setAttribute('aria-live', 'polite');
        status.setAttribute('aria-atomic', 'true');
        root.append(progress, list, status);
        let popup;
        let running = false;
        let complete = false;
        let confirmation;
        let activeStep;
        const alive = () => !controller.signal.aborted && popup === swal.getPopup();
        const run = async () => {
            if (running || complete || !alive())
                return;
            running = true;
            swal.update({ showConfirmButton: false });
            list.setAttribute('aria-busy', 'true');
            try {
                while (results.length < steps.length && alive()) {
                    const index = results.length;
                    const step = steps[index];
                    const view = rows[index];
                    const token = activeStep = Symbol();
                    const current = () => alive() && running && activeStep === token;
                    view.content.replaceChildren();
                    view.row.dataset.state = 'active';
                    view.row.setAttribute('aria-current', 'step');
                    view.marker.textContent = String(index + 1);
                    view.state.textContent = 'In progress';
                    view.message.textContent = step.description || '';
                    status.textContent = `Step ${index + 1} of ${steps.length}: ${step.title}`;
                    const value = await step.run({
                        signal: controller.signal,
                        results: Object.freeze([...results]),
                        setMessage(message) {
                            if (current())
                                view.message.textContent = message;
                        },
                        waitForConfirmation(request) {
                            if (!current())
                                return Promise.reject(new DOMException('Cancelled', 'AbortError'));
                            if (confirmation)
                                return Promise.reject(new Error('Await the current confirmation before requesting another.'));
                            return new Promise((resolve, reject) => {
                                let validating = false;
                                const error = document.createElement('p');
                                error.className = 'popup-stepper-validation';
                                error.setAttribute('role', 'alert');
                                error.hidden = true;
                                view.content.replaceChildren(request.content, error);
                                view.row.dataset.state = 'waiting';
                                view.state.textContent = 'Waiting for you';
                                status.textContent = `Step ${index + 1} of ${steps.length}: ${step.title}. Confirm to continue.`;
                                list.removeAttribute('aria-busy');
                                const cleanup = () => {
                                    controller.signal.removeEventListener('abort', abort);
                                    if (confirmation === pending)
                                        confirmation = undefined;
                                };
                                const abort = () => {
                                    cleanup();
                                    reject(new DOMException('Cancelled', 'AbortError'));
                                };
                                const pending = {
                                    async submit() {
                                        if (validating || !current())
                                            return;
                                        validating = true;
                                        error.hidden = true;
                                        swal.getConfirmButton()?.setAttribute('disabled', '');
                                        try {
                                            const value = await request.readValue();
                                            if (!current())
                                                return;
                                            cleanup();
                                            view.row.dataset.state = 'active';
                                            view.state.textContent = 'In progress';
                                            list.setAttribute('aria-busy', 'true');
                                            swal.update({ showConfirmButton: false });
                                            resolve(value);
                                        }
                                        catch (reason) {
                                            if (!current())
                                                return;
                                            error.textContent = reason instanceof Error ? reason.message : String(reason);
                                            error.hidden = false;
                                            view.content.querySelector('[aria-invalid="true"], :invalid')?.focus();
                                        }
                                        finally {
                                            validating = false;
                                            if (alive())
                                                swal.getConfirmButton()?.removeAttribute('disabled');
                                        }
                                    }
                                };
                                confirmation = pending;
                                controller.signal.addEventListener('abort', abort, { once: true });
                                swal.update({ showConfirmButton: true, confirmButtonText: request.confirmButtonText || 'Continue' });
                                const focusable = 'input:not([type="hidden"]):not(:disabled), select:not(:disabled), textarea:not(:disabled), button:not(:disabled), [tabindex="0"]';
                                const focus = request.content.matches(focusable) ? request.content : view.content.querySelector(focusable);
                                (focus || swal.getConfirmButton())?.focus();
                            });
                        }
                    });
                    if (!alive())
                        return;
                    results.push(value);
                    progress.value = results.length;
                    view.row.dataset.state = 'complete';
                    view.row.removeAttribute('aria-current');
                    view.marker.textContent = '✓';
                    view.state.textContent = 'Complete';
                    if (index < steps.length - 1)
                        view.content.replaceChildren();
                }
                if (!alive())
                    return;
                complete = true;
                status.textContent = 'All steps completed.';
                swal.update({ showConfirmButton: true, showCancelButton: false,
                    confirmButtonText: options.doneButtonText || 'Done' });
                swal.getConfirmButton()?.focus();
            }
            catch (error) {
                if (!alive())
                    return;
                const view = rows[results.length];
                view.row.dataset.state = 'error';
                view.row.removeAttribute('aria-current');
                view.marker.textContent = '!';
                view.state.textContent = 'Failed';
                view.message.textContent = error instanceof Error ? error.message : String(error);
                status.textContent = `${steps[results.length].title} failed. Retry this step or close the popup.`;
                // Even a non-cancellable run can be dismissed after a failure.
                swal.update({ showConfirmButton: true, showCancelButton: true,
                    confirmButtonText: options.retryButtonText || 'Retry step' });
                swal.getConfirmButton()?.focus();
            }
            finally {
                activeStep = undefined;
                running = false;
                list.removeAttribute('aria-busy');
            }
        };
        try {
            return await fire({
                titleText: options.title,
                html: root,
                customClass: { popup: 'popup-stepper-dialog' },
                showConfirmButton: false,
                showCancelButton: options.cancellable !== false,
                cancelButtonText: options.cancelButtonText || 'Cancel',
                allowOutsideClick: false,
                allowEscapeKey: () => options.cancellable !== false || (!running && !complete),
                didOpen(element) { popup = element; void run(); },
                willClose() { controller.abort(); },
                didDestroy() { controller.abort(); },
                preConfirm() {
                    if (confirmation) {
                        void confirmation.submit();
                        return false;
                    }
                    if (complete)
                        return [...results];
                    void run();
                    return false;
                }
            });
        }
        finally {
            controller.abort();
        }
    }

    function withClass(required, custom) {
        return [
            required,
            ...(typeof custom === 'string'
                ? custom.split(/\s+/)
                : custom ?? [])
        ]
            .filter((value, index, values) => value && values.indexOf(value) === index)
            .join(' ');
    }
    /** Materialize-themed SweetAlert2 dialogs. No element initialization is needed. */
    class Popup {
        /** Fresh defaults so per-dialog customization cannot affect later popups. */
        static get defaults() {
            return {
                buttonsStyling: false,
                heightAuto: false,
                customClass: {
                    container: 'popup-container',
                    popup: 'popup',
                    confirmButton: 'btn filled',
                    cancelButton: 'btn outlined',
                    denyButton: 'btn tonal'
                }
            };
        }
        static _load() {
            // Use the JS-only build: the consumer controls stylesheet order.
            return loadPeer({
                specifier: 'sweetalert2',
                globalName: 'Swal',
                feature: 'Popup',
                cdnHint: '<link rel="stylesheet" href="path/to/sweetalert2.min.css">\n' +
                    '    <script src="path/to/sweetalert2.min.js"></script>\n' +
                    '    (copy from node_modules/sweetalert2/dist/; load the CSS before materialize.css)'
            }, () => import('sweetalert2/dist/sweetalert2.js'));
        }
        /** Open a dialog and resolve with SweetAlert2's confirmation/dismissal result. */
        static async fire(options = {}) {
            const swal = await Popup._load();
            const defaults = Popup.defaults;
            const customClass = {
                ...defaults.customClass,
                ...options.customClass,
                // Keep the scoped theme even when consumers add their own classes.
                container: withClass('popup-container', options.customClass?.container),
                popup: withClass('popup', options.customClass?.popup)
            };
            /*
             * SweetAlertOptions is a discriminated union because `input: "file"`
             * uses a different inputValidator signature. Object spreading causes
             * TypeScript to lose that correlation, even though the resulting
             * object is valid.
             */
            const mergedOptions = {
                ...defaults,
                ...options,
                customClass
            };
            const result = await swal.fire(mergedOptions);
            /*
             * SweetAlert2 declares its own internal Awaited<T>, while modern
             * TypeScript provides the global Awaited<T>. They are semantically
             * equivalent here but TypeScript can report them as unrelated.
             */
            return result;
        }
        /** Run async steps in order, with progress, cancellation and failed-step retry. */
        static async steps(options) {
            const swal = await Popup._load();
            return runPopupSteps(swal, options, dialog => Popup.fire(dialog));
        }
        /** Confirm the current dialog, including its validation and preConfirm flow. */
        static async clickConfirm() {
            const swal = await Popup._load();
            swal.clickConfirm();
        }
        /** Close the current SweetAlert2 dialog, resolving its pending result. */
        static async close() {
            const swal = await Popup._load();
            swal.close();
        }
    }

    const _defaults$w = {
        active: true,
        label: 'Loading…',
        completeLabel: 'Ready'
    };
    /** A circular loading indicator with an optional centered logo or icon. */
    class Loading extends Component {
        _originalAttributes = {};
        _originalActive;
        _originalLoading;
        _generatedSpinner = null;
        constructor(el, options = {}) {
            super(el, options, Loading);
            this.options = { ...Loading.defaults, ...options };
            this.el['M_Loading'] = this;
            this._originalActive = this.el.classList.contains('active');
            this._originalLoading = this.el.classList.contains('loading');
            for (const name of ['role', 'aria-live', 'aria-busy', 'aria-label']) {
                this._originalAttributes[name] = this.el.getAttribute(name);
            }
            // Preserve an accessible name supplied in the markup unless overridden.
            if (options.label === undefined && this.el.hasAttribute('aria-label')) {
                this.options.label = this.el.getAttribute('aria-label');
            }
            this.el.classList.add('loading');
            // Reuse authored Preloader markup; generate it for the compact JS API.
            if (!this.el.querySelector(':scope > .preloader-wrapper')) {
                this._generatedSpinner = document.createElement('div');
                this._generatedSpinner.className = 'preloader-wrapper active';
                this._generatedSpinner.setAttribute('aria-hidden', 'true');
                this._generatedSpinner.innerHTML = `<div class="spinner-layer">
        <div class="circle-clipper left"><div class="circle"></div></div>
        <div class="gap-patch"><div class="circle"></div></div>
        <div class="circle-clipper right"><div class="circle"></div></div>
      </div>`;
                this.el.appendChild(this._generatedSpinner);
            }
            if (!this.el.hasAttribute('role'))
                this.el.setAttribute('role', 'status');
            if (!this.el.hasAttribute('aria-live'))
                this.el.setAttribute('aria-live', 'polite');
            if (this.options.active)
                this.start();
            else
                this.stop();
        }
        static get defaults() {
            return _defaults$w;
        }
        static init(els, options = {}) {
            return super.init(els, options, Loading);
        }
        static getInstance(el) {
            return el['M_Loading'];
        }
        get isActive() {
            return this.el.classList.contains('active');
        }
        /** Show the animated ring and announce the loading status. */
        start(label = this.options.label) {
            this.el.setAttribute('aria-label', label);
            this.el.setAttribute('aria-busy', 'true');
            this.el.classList.add('active');
        }
        /** Hide the ring, keeping the centered content visible. */
        stop(label = this.options.completeLabel) {
            this.el.setAttribute('aria-label', label);
            this.el.setAttribute('aria-busy', 'false');
            this.el.classList.remove('active');
        }
        /** Restore the original markup state and remove the instance. */
        destroy() {
            this._generatedSpinner?.remove();
            this._generatedSpinner = null;
            for (const [name, value] of Object.entries(this._originalAttributes)) {
                if (value === null)
                    this.el.removeAttribute(name);
                else
                    this.el.setAttribute(name, value);
            }
            this.el.classList.toggle('active', this._originalActive);
            this.el.classList.toggle('loading', this._originalLoading);
            delete this.el['M_Loading'];
        }
    }

    const _defaults$v = {
        dismissible: true
    };
    /** A persistent, contextual feedback banner. */
    class Alert extends Component {
        _closeButton = null;
        _onClose = () => this.dismiss();
        constructor(el, options) {
            super(el, options, Alert);
            this.options = { ...Alert.defaults, ...options };
            this.el['M_Alert'] = this;
            this._bindCloseButton();
        }
        static get defaults() {
            return _defaults$v;
        }
        static init(els, options = {}) {
            return super.init(els, options, Alert);
        }
        static getInstance(el) {
            return el['M_Alert'];
        }
        _bindCloseButton() {
            this._closeButton = this.el.querySelector('.alert-close');
            if (this.options.dismissible && this._closeButton) {
                this._closeButton.addEventListener('click', this._onClose);
            }
        }
        /** Hide and remove the alert from the document. */
        dismiss() {
            if (!this.el.isConnected)
                return;
            this.el.classList.add('alert-dismissing');
            const remove = () => {
                this.el.removeEventListener('transitionend', remove);
                this.el.hidden = true;
                this.options.onDismiss?.(this);
            };
            if (getComputedStyle(this.el).transitionDuration === '0s')
                remove();
            else
                this.el.addEventListener('transitionend', remove, { once: true });
        }
        /** Show an alert that was previously dismissed. */
        open() {
            this.el.hidden = false;
            this.el.classList.remove('alert-dismissing');
        }
        destroy() {
            this._closeButton?.removeEventListener('click', this._onClose);
            delete this.el['M_Alert'];
        }
    }

    /** Direct dependency editing, separate from task movement and resizing. */
    function enableGanttConnections(root, enabled, canConnect, connect, disconnect, announce) {
        const events = new AbortController(), signal = events.signal;
        let source;
        let gesture;
        let preview;
        let suppressClick = false;
        const ports = () => Array.from(root.querySelectorAll('[data-gantt-connect]'));
        const cancel = () => {
            const pointer = gesture?.pointer;
            source = undefined;
            gesture = undefined;
            preview?.remove();
            preview = undefined;
            root.classList.remove('gantt-connecting');
            root.querySelectorAll('.gantt-connect-target').forEach(node => node.classList.remove('gantt-connect-target'));
            ports().forEach(port => port.setAttribute('aria-pressed', 'false'));
            if (pointer !== undefined && root.hasPointerCapture(pointer))
                root.releasePointerCapture(pointer);
        };
        const start = (port) => {
            cancel();
            source = port.dataset.ganttConnect;
            root.classList.add('gantt-connecting');
            port.setAttribute('aria-pressed', 'true');
            port.focus({ preventScroll: true });
            announce('Choose a downstream task. Press Escape to cancel.');
        };
        const target = (node) => {
            const bar = node?.closest('.gantt-bar');
            return bar && root.contains(bar) ? bar : undefined;
        };
        const finish = (bar) => {
            const from = source, to = bar?.dataset.ganttTask;
            if (from !== undefined && to !== undefined && canConnect(from, to)) {
                cancel();
                connect(from, to);
                Array.from(root.querySelectorAll('.gantt-bar')).find(node => node.dataset.ganttTask === to)?.focus({ preventScroll: true });
                announce('Dependency connected. Dates are unchanged.');
            }
            else {
                cancel();
                announce('No link added. Choose different tasks without an existing link or cycle.');
            }
        };
        root.addEventListener('pointerdown', event => {
            suppressClick = false;
            if (!enabled() || event.button !== 0 || !event.isPrimary)
                return;
            const node = event.target instanceof Element ? event.target : null;
            const port = node?.closest('[data-gantt-connect]');
            if (port) {
                event.preventDefault();
                event.stopImmediatePropagation();
                start(port);
                gesture = { pointer: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
                root.setPointerCapture(event.pointerId);
            }
            else if (source !== undefined || node?.closest('[data-gantt-disconnect]')) {
                // A destination click must not start a date edit or alter selection.
                event.stopImmediatePropagation();
            }
        }, { capture: true, signal });
        const move = (event) => {
            if (!gesture || event.pointerId !== gesture.pointer)
                return;
            event.preventDefault();
            event.stopImmediatePropagation();
            gesture.moved ||= Math.hypot(event.clientX - gesture.x, event.clientY - gesture.y) >= 4;
            if (!gesture.moved)
                return;
            const bar = target(document.elementFromPoint(event.clientX, event.clientY));
            root.querySelectorAll('.gantt-connect-target').forEach(node => node.classList.remove('gantt-connect-target'));
            if (bar && canConnect(source, bar.dataset.ganttTask))
                bar.classList.add('gantt-connect-target');
            const table = root.querySelector('.gantt-table');
            const port = ports().find(node => node.dataset.ganttConnect === source);
            if (!preview) {
                preview = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
                preview.classList.add('gantt-connection-preview');
                preview.setAttribute('aria-hidden', 'true');
                preview.append(document.createElementNS('http://www.w3.org/2000/svg', 'path'));
                table.append(preview);
            }
            const rect = table.getBoundingClientRect(), origin = port.getBoundingClientRect();
            const x = origin.left + origin.width / 2 - rect.left, y = origin.top + origin.height / 2 - rect.top;
            const endX = event.clientX - rect.left, endY = event.clientY - rect.top;
            const bend = Math.max(32, Math.abs(endX - x) / 2);
            preview.firstElementChild.setAttribute('d', `M ${x} ${y} C ${x + bend} ${y}, ${endX - bend} ${endY}, ${endX} ${endY}`);
        };
        root.addEventListener('pointermove', move, { capture: true, signal });
        root.addEventListener('pointerup', event => {
            if (!gesture || event.pointerId !== gesture.pointer)
                return;
            move(event);
            const { pointer, moved } = gesture;
            gesture = undefined;
            if (root.hasPointerCapture(pointer))
                root.releasePointerCapture(pointer);
            suppressClick = true;
            if (moved)
                finish(target(document.elementFromPoint(event.clientX, event.clientY)));
        }, { capture: true, signal });
        root.addEventListener('click', event => {
            if (suppressClick && event.detail !== 0) {
                event.preventDefault();
                event.stopImmediatePropagation();
                suppressClick = false;
                return;
            }
            if (!enabled())
                return;
            const node = event.target instanceof Element ? event.target : null;
            const port = node?.closest('[data-gantt-connect]');
            const remove = node?.closest('[data-gantt-disconnect]');
            if (port || remove || source !== undefined) {
                event.preventDefault();
                event.stopImmediatePropagation();
                if (remove) {
                    const to = remove.dataset.to;
                    cancel();
                    disconnect(remove.dataset.from, to);
                    Array.from(root.querySelectorAll('.gantt-bar')).find(bar => bar.dataset.ganttTask === to)?.focus({ preventScroll: true });
                    announce('Dependency disconnected. Dates are unchanged.');
                }
                else if (port) {
                    if (source === port.dataset.ganttConnect)
                        cancel();
                    else
                        start(port);
                }
                else
                    finish(target(node));
            }
        }, { capture: true, signal });
        root.addEventListener('keydown', event => {
            if (source === undefined)
                return;
            if (event.key === 'Escape') {
                event.preventDefault();
                cancel();
                announce('Connection canceled.');
            }
            if (event.key.startsWith('Arrow') || event.key === 'Escape')
                event.stopImmediatePropagation();
        }, { capture: true, signal });
        const lost = (event) => { if (event.pointerId === gesture?.pointer)
            cancel(); };
        root.addEventListener('pointercancel', lost, { capture: true, signal });
        root.addEventListener('lostpointercapture', lost, { capture: true, signal });
        root.addEventListener('scroll', () => { if (gesture)
            cancel(); }, { signal });
        window.addEventListener('blur', cancel, { signal });
        return { cancel, destroy: () => { cancel(); events.abort(); } };
    }

    const DAY = 86400000;
    let nextGanttId = 0;
    /** Calendar arithmetic uses UTC so daylight-saving changes never shift a bar. */
    function dateNumber(value) {
        if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
            throw new Error('Gantt dates must use YYYY-MM-DD.');
        }
        const result = Date.parse(`${value}T00:00:00Z`);
        if (!Number.isFinite(result) || new Date(result).toISOString().slice(0, 10) !== value) {
            throw new Error(`Invalid Gantt date: ${value}`);
        }
        return result / DAY;
    }
    function todayNumber() {
        const now = new Date();
        return Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / DAY;
    }
    function copyTask(task) {
        return { ...task, ...(task.progressMeter ? { progressMeter: { ...task.progressMeter } } : {}),
            ...(task.dependencies ? { dependencies: [...task.dependencies] } : {}) };
    }
    function progressRegion(task) {
        const value = task.progress ?? 0;
        if (value > 100)
            return 'critical';
        const meter = task.progressMeter;
        if (!meter)
            return value < 30 ? 'low' : value < 90 ? 'optimal' : 'suboptimal';
        const optimum = meter.optimum ?? 100;
        if (optimum < meter.low)
            return value <= meter.low ? 'optimal' : value <= meter.high ? 'suboptimal' : 'critical';
        if (optimum > meter.high)
            return value >= meter.high ? 'optimal' : value >= meter.low ? 'suboptimal' : 'critical';
        return value >= meter.low && value <= meter.high ? 'optimal' : 'suboptimal';
    }
    function validateTasks(tasks) {
        if (!Array.isArray(tasks))
            throw new Error('Gantt tasks must be an array.');
        const ids = new Set();
        let first = Infinity, last = -Infinity;
        const copy = tasks.map(task => {
            if (!task || typeof task.id !== 'string' || !task.id.trim() || ids.has(task.id)) {
                throw new Error('Gantt tasks require unique, non-empty string IDs.');
            }
            ids.add(task.id);
            if (typeof task.name !== 'string' || !task.name.trim())
                throw new Error('Gantt tasks require a name.');
            const start = dateNumber(task.start), end = dateNumber(task.end);
            if (end < start)
                throw new Error('Gantt end dates must be on or after start dates.');
            if (task.milestone && start !== end)
                throw new Error('A Gantt milestone must occupy one date.');
            if (task.progress !== undefined && (!Number.isFinite(task.progress) || task.progress < 0)) {
                throw new Error('Gantt progress must be a finite, non-negative number.');
            }
            if (task.tone !== undefined && !['primary', 'secondary', 'tertiary', 'error'].includes(task.tone)) {
                throw new Error('Invalid Gantt tone.');
            }
            if (task.dependencies !== undefined && (!Array.isArray(task.dependencies) || task.dependencies.some(id => typeof id !== 'string') || new Set(task.dependencies).size !== task.dependencies.length)) {
                throw new Error('Gantt dependencies must be an array of unique task IDs.');
            }
            const meter = task.progressMeter;
            if (meter !== undefined && (!meter || ![meter.low, meter.high, meter.optimum ?? 100].every(value => Number.isFinite(value) && value >= 0 && value <= 100) || meter.low > meter.high)) {
                throw new Error('Gantt meter thresholds must be between 0 and 100, with low <= high.');
            }
            for (const color of [task.progressColor, meter?.optimalColor, meter?.suboptimalColor, meter?.criticalColor]) {
                if (color !== undefined && (typeof color !== 'string' || !CSS.supports('color', color)))
                    throw new Error('Gantt progress colors must be valid CSS colors.');
            }
            first = Math.min(first, start);
            last = Math.max(last, end);
            return copyTask(task);
        });
        if (last - first > 3660)
            throw new Error('A Gantt timeline can span at most 3661 calendar days.');
        const successors = new Map(copy.map(task => [task.id, []]));
        const indegree = new Map(copy.map(task => [task.id, task.dependencies?.length || 0]));
        for (const task of copy) {
            for (const id of task.dependencies || []) {
                if (!ids.has(id) || id === task.id)
                    throw new Error('Gantt dependencies must reference another existing task.');
                successors.get(id).push(task.id);
            }
        }
        const ready = copy.filter(task => !indegree.get(task.id)).map(task => task.id);
        for (let i = 0; i < ready.length; i++) {
            for (const id of successors.get(ready[i])) {
                indegree.set(id, indegree.get(id) - 1);
                if (!indegree.get(id))
                    ready.push(id);
            }
        }
        if (ready.length !== copy.length)
            throw new Error('Gantt dependencies cannot contain a cycle.');
        return copy;
    }
    function element$1(tag, className, text) {
        const node = document.createElement(tag);
        node.className = className;
        if (text !== undefined)
            node.textContent = text;
        return node;
    }
    /** Material-themed, horizontally scrollable calendar timeline. */
    class Gantt extends Component {
        _tasks;
        _view;
        _start = 0;
        _end = 0;
        _dayWidth = 48;
        _viewport;
        _original;
        _hadClass;
        _zoom;
        _drag = null;
        _scrollFrame = 0;
        _suppressClick = false;
        _announcement;
        _originalClasses;
        _selected = new Set();
        _selectionAnchor;
        _arrowId = `gantt-dependency-arrow-${++nextGanttId}`;
        _resizeObserver;
        _connections;
        constructor(el, options = {}) {
            // Validate before replacing a previously initialized chart.
            const settings = { ...Gantt.defaults, ...options };
            const tasks = validateTasks(settings.tasks);
            Gantt.validateView(settings.view);
            if (![settings.zoom, settings.minZoom, settings.maxZoom].every(value => Number.isFinite(value) && value > 0)
                || settings.minZoom > settings.maxZoom)
                throw new Error('Gantt zoom values must be positive, with minZoom <= maxZoom.');
            new Intl.DateTimeFormat(settings.locale);
            super(el, options, Gantt);
            this.options = settings;
            this._tasks = tasks;
            this._view = settings.view;
            this._zoom = Math.max(settings.minZoom, Math.min(settings.maxZoom, settings.zoom));
            this._hadClass = el.classList.contains('gantt');
            this._originalClasses = ['gantt-editable', 'gantt-dragging'].filter(name => el.classList.contains(name));
            this._original = document.createDocumentFragment();
            while (el.firstChild)
                this._original.append(el.firstChild);
            el.classList.add('gantt');
            this._viewport = element$1('div', 'gantt-viewport');
            this._viewport.tabIndex = 0;
            this._viewport.setAttribute('role', 'region');
            this._viewport.setAttribute('aria-label', settings.label);
            this._viewport.addEventListener('click', this._handleClick);
            this._viewport.addEventListener('pointerdown', this._handlePointerDown);
            this._viewport.addEventListener('pointermove', this._handlePointerMove);
            this._viewport.addEventListener('pointerup', this._handlePointerUp);
            this._viewport.addEventListener('pointercancel', this._handlePointerCancel);
            this._viewport.addEventListener('lostpointercapture', this._handlePointerCancel);
            this._viewport.addEventListener('keydown', this._handleKeyDown);
            window.addEventListener('blur', this._cancelDrag);
            this._announcement = element$1('div', 'gantt-announcement');
            this._announcement.setAttribute('role', 'status');
            this._announcement.setAttribute('aria-atomic', 'true');
            el.append(this._viewport, this._announcement);
            this._resizeObserver = new ResizeObserver(() => this._drawDependencies());
            this._connections = enableGanttConnections(this._viewport, () => this.options.editable && this.options.connectable && !this._drag, (from, to) => {
                if (from === to || this._tasks.find(task => task.id === to)?.dependencies?.includes(from))
                    return false;
                const next = this.getTasks(), target = next.find(task => task.id === to);
                if (!target)
                    return false;
                target.dependencies = [...(target.dependencies || []), from];
                try {
                    validateTasks(next);
                    return true;
                }
                catch {
                    return false;
                }
            }, (from, to) => this.addDependency(from, to), (from, to) => this.removeDependency(from, to), message => { this._announcement.textContent = message; });
            el['M_Gantt'] = this;
            this._render();
        }
        static get defaults() {
            return { tasks: [], view: 'day', locale: 'en', label: 'Project timeline', emptyText: 'No tasks scheduled.', showToday: true,
                editable: false, connectable: true, zoom: 1, minZoom: 0.5, maxZoom: 3, onTaskClick: null, onTaskChange: null, onSelectionChange: null, onDependencyChange: null };
        }
        static init(els, options = {}) {
            return super.init(els, options, Gantt);
        }
        static getInstance(el) { return el['M_Gantt']; }
        static validateView(view) {
            if (view !== 'day' && view !== 'week')
                throw new Error('Gantt view must be day or week.');
        }
        /** Returns a copy; mutate it and call setTasks to update the chart. */
        getTasks() { return this._tasks.map(copyTask); }
        /** Add an upstream → downstream link without rescheduling either task. */
        addDependency(from, to) {
            const next = this.getTasks(), target = next.find(task => task.id === to);
            if (!target || !next.some(task => task.id === from))
                throw new Error('Gantt dependencies require existing task IDs.');
            if (target.dependencies?.includes(from))
                return;
            target.dependencies = [...(target.dependencies || []), from];
            this.setTasks(next);
            this.options.onDependencyChange?.({ from, to, action: 'add' });
        }
        removeDependency(from, to) {
            const next = this.getTasks(), target = next.find(task => task.id === to);
            if (!target || !next.some(task => task.id === from))
                throw new Error('Gantt dependencies require existing task IDs.');
            if (!target.dependencies?.includes(from))
                return;
            target.dependencies = target.dependencies.filter(id => id !== from);
            this.setTasks(next);
            this.options.onDependencyChange?.({ from, to, action: 'remove' });
        }
        setTasks(tasks) {
            const next = validateTasks(tasks);
            this._cancelDrag();
            this._tasks = next;
            const remaining = new Set(next.map(task => task.id));
            const removed = [...this._selected].some(id => !remaining.has(id));
            this._selected = new Set([...this._selected].filter(id => remaining.has(id)));
            this._render();
            if (removed)
                this.options.onSelectionChange?.(this.getSelectedTaskIds());
        }
        getSelectedTaskIds() { return this._tasks.filter(task => this._selected.has(task.id)).map(task => task.id); }
        setSelectedTaskIds(ids) {
            if (!Array.isArray(ids) || ids.some(id => !this._tasks.some(task => task.id === id)))
                throw new Error('Gantt selection must contain existing task IDs.');
            this._cancelDrag();
            const next = new Set(ids);
            const changed = next.size !== this._selected.size || [...next].some(id => !this._selected.has(id));
            this._selected = next;
            this._selectionAnchor = ids[0];
            if (changed) {
                this._render();
                this.options.onSelectionChange?.(this.getSelectedTaskIds());
            }
        }
        _selectForInteraction(id, event) {
            const anchor = this._selectionAnchor;
            if (event.shiftKey && anchor && this._tasks.some(task => task.id === anchor)) {
                const from = this._tasks.findIndex(task => task.id === anchor), to = this._tasks.findIndex(task => task.id === id);
                this.setSelectedTaskIds(this._tasks.slice(Math.min(from, to), Math.max(from, to) + 1).map(task => task.id));
                this._selectionAnchor = anchor;
            }
            else if (event.ctrlKey || event.metaKey) {
                this.setSelectedTaskIds(this._selected.has(id) ? this.getSelectedTaskIds().filter(item => item !== id) : [...this.getSelectedTaskIds(), id]);
                this._selectionAnchor = id;
            }
            else if (!this._selected.has(id))
                this.setSelectedTaskIds([id]);
        }
        getView() { return this._view; }
        setView(view) {
            Gantt.validateView(view);
            this._cancelDrag();
            const visibleDay = this._start + this._viewport.scrollLeft / this._dayWidth;
            this._view = view;
            this._render();
            this._viewport.scrollLeft = (visibleDay - this._start) * this._dayWidth;
        }
        isEditable() { return this.options.editable; }
        setEditable(editable) {
            this._cancelDrag();
            this.options.editable = !!editable;
            this._render();
        }
        getZoom() { return this._zoom; }
        /** Scale calendar columns, preserving the date at the center of the viewport. */
        setZoom(zoom) {
            if (!Number.isFinite(zoom) || zoom <= 0)
                throw new Error('Gantt zoom must be a positive number.');
            this._cancelDrag();
            const offset = Math.max(0, (this._viewport.clientWidth - this._labelWidth()) / 2);
            const centerDay = this._start + (this._viewport.scrollLeft + offset) / this._dayWidth;
            this._zoom = Math.max(this.options.minZoom, Math.min(this.options.maxZoom, zoom));
            this._render();
            this._viewport.scrollLeft = (centerDay - this._start) * this._dayWidth - offset;
        }
        resetZoom() { this.setZoom(1); }
        /** Scroll to a calendar date, or to the user's local today when omitted. */
        scrollToDate(date) {
            const day = date === undefined ? todayNumber() : dateNumber(date);
            this._viewport.scrollLeft = Math.max(0, (day - this._start - 1) * this._dayWidth);
        }
        destroy() {
            this._connections.destroy();
            this._finishDrag();
            this._resizeObserver.disconnect();
            this._viewport.removeEventListener('click', this._handleClick);
            this._viewport.removeEventListener('pointerdown', this._handlePointerDown);
            this._viewport.removeEventListener('pointermove', this._handlePointerMove);
            this._viewport.removeEventListener('pointerup', this._handlePointerUp);
            this._viewport.removeEventListener('pointercancel', this._handlePointerCancel);
            this._viewport.removeEventListener('lostpointercapture', this._handlePointerCancel);
            this._viewport.removeEventListener('keydown', this._handleKeyDown);
            window.removeEventListener('blur', this._cancelDrag);
            this.el.replaceChildren(this._original);
            this.el.classList.toggle('gantt', this._hadClass);
            for (const name of ['gantt-editable', 'gantt-dragging'])
                this.el.classList.toggle(name, this._originalClasses.includes(name));
            delete this.el['M_Gantt'];
        }
        _handleClick = (event) => {
            if (this._suppressClick && event.detail !== 0) {
                event.preventDefault();
                return;
            }
            const selector = event.target instanceof Element ? event.target.closest('[data-gantt-select]') : null;
            if (selector) {
                const id = selector.dataset.ganttSelect;
                if (event.shiftKey && this._selectionAnchor) {
                    this._selectForInteraction(id, event);
                }
                else {
                    this.setSelectedTaskIds(this._selected.has(id) ? this.getSelectedTaskIds().filter(item => item !== id) : [...this.getSelectedTaskIds(), id]);
                    this._selectionAnchor = id;
                }
                // A repeated range may not re-render; undo the native toggle in that case.
                if (selector instanceof HTMLInputElement)
                    selector.checked = this._selected.has(id);
                return;
            }
            const target = event.target instanceof Element ? event.target.closest('[data-gantt-task]') : null;
            if (target?.dataset.ganttEdge)
                return;
            const task = target && this._tasks.find(item => item.id === target.dataset.ganttTask);
            if (task) {
                if (this.options.editable && event.detail === 0)
                    this._selectForInteraction(task.id, event);
                this.options.onTaskClick?.(copyTask(task), event);
            }
        };
        _labelWidth() {
            return this._viewport.querySelector('.gantt-label')?.getBoundingClientRect().width || 0;
        }
        _pointerDay(clientX) {
            return this._start + (this._viewport.scrollLeft + clientX - this._viewport.getBoundingClientRect().left - this._labelWidth()) / this._dayWidth;
        }
        _handlePointerDown = (event) => {
            this._suppressClick = false;
            if (!this.options.editable || this._drag || event.button !== 0 || !event.isPrimary)
                return;
            const target = event.target instanceof Element ? event.target.closest('[data-gantt-task]') : null;
            const task = target && this._tasks.find(item => item.id === target.dataset.ganttTask);
            if (!task)
                return;
            target.focus({ preventScroll: true });
            this._selectForInteraction(task.id, event);
            if (event.ctrlKey || event.metaKey || event.shiftKey) {
                this._suppressClick = true;
                return;
            }
            const action = target.dataset.ganttEdge || 'move';
            const { previousTasks, downstream } = this._editContext(action);
            this._drag = {
                pointerId: event.pointerId, previousTask: copyTask(task), task: copyTask(task),
                previousTasks, tasks: previousTasks.map(copyTask), downstream, action,
                anchorDay: this._pointerDay(event.clientX), clientX: event.clientX, startX: event.clientX, moved: false
            };
            this._viewport.setPointerCapture(event.pointerId);
        };
        _handlePointerMove = (event) => {
            if (event.pointerId !== this._drag?.pointerId)
                return;
            this._drag.clientX = event.clientX;
            if (Math.abs(event.clientX - this._drag.startX) >= 4)
                this._drag.moved = true;
            if (!this._drag.moved)
                return;
            event.preventDefault();
            this._previewDrag();
            if (!this._scrollFrame)
                this._scrollFrame = requestAnimationFrame(this._autoScroll);
        };
        _previewDrag() {
            const drag = this._drag;
            if (!drag)
                return;
            const tasks = this._editedTasks(drag.previousTasks, drag.action, Math.round(this._pointerDay(drag.clientX) - drag.anchorDay), drag.downstream);
            if (!tasks || tasks.every((task, index) => task.start === drag.tasks[index].start && task.end === drag.tasks[index].end))
                return;
            drag.tasks = tasks;
            const task = tasks.find(item => item.id === drag.previousTask.id);
            drag.task = task;
            this._renderKeepingDate();
            this._announcement.textContent = `${tasks.length > 1 ? `${tasks.length} affected tasks · ` : ''}${task.name}: ${task.start} – ${task.end}`;
        }
        _autoScroll = () => {
            this._scrollFrame = 0;
            const drag = this._drag;
            if (!drag?.moved)
                return;
            const rect = this._viewport.getBoundingClientRect();
            const left = rect.left + this._labelWidth() + 28, right = rect.right - 28;
            const distance = drag.clientX < left ? drag.clientX - left : drag.clientX > right ? drag.clientX - right : 0;
            if (distance) {
                this._viewport.scrollLeft += Math.sign(distance) * Math.min(16, Math.abs(distance));
                this._previewDrag();
            }
            this._scrollFrame = requestAnimationFrame(this._autoScroll);
        };
        _handlePointerUp = (event) => {
            if (event.pointerId !== this._drag?.pointerId)
                return;
            const drag = this._drag;
            const target = event.target instanceof Element ? event.target.closest('[data-gantt-task]') : null;
            // Captured pointer events target the viewport; click selection is handled below.
            this._finishDrag();
            if (drag.moved) {
                this._suppressClick = true;
                this._commitEdits(drag.previousTasks, drag.tasks, drag.action);
            }
            else if (!target && drag.action === 'move') {
                this.options.onTaskClick?.(copyTask(drag.previousTask), event);
                this._suppressClick = true;
            }
        };
        _handlePointerCancel = (event) => {
            if (event.pointerId === this._drag?.pointerId)
                this._cancelDrag();
        };
        _finishDrag() {
            const pointerId = this._drag?.pointerId;
            this._drag = null;
            cancelAnimationFrame(this._scrollFrame);
            this._scrollFrame = 0;
            if (pointerId !== undefined && this._viewport.hasPointerCapture(pointerId))
                this._viewport.releasePointerCapture(pointerId);
            this.el.classList.remove('gantt-dragging');
        }
        _cancelDrag = () => {
            if (!this._drag)
                return;
            this._suppressClick = this._drag.moved;
            this._finishDrag();
            this._renderKeepingDate();
            this._announcement.textContent = 'Edit canceled.';
        };
        _editedTask(previous, action, delta) {
            let start = dateNumber(previous.start), end = dateNumber(previous.end);
            if (action === 'move') {
                start += delta;
                end += delta;
            }
            if (action === 'resize-start')
                start = Math.min(start + delta, end);
            if (action === 'resize-end')
                end = Math.max(start, end + delta);
            if (!Number.isFinite(start) || !Number.isFinite(end) || start < dateNumber('0000-01-01') || end > dateNumber('9999-12-31'))
                return null;
            return { ...previous, start: new Date(start * DAY).toISOString().slice(0, 10), end: new Date(end * DAY).toISOString().slice(0, 10) };
        }
        _editContext(action) {
            const affected = new Set(this._selected), downstream = new Set();
            if (action === 'move') {
                const successors = new Map(this._tasks.map(task => [task.id, []]));
                for (const task of this._tasks)
                    for (const id of task.dependencies || [])
                        successors.get(id).push(task.id);
                const queue = [...affected];
                for (let i = 0; i < queue.length; i++) {
                    for (const id of successors.get(queue[i])) {
                        downstream.add(id);
                        if (!affected.has(id)) {
                            affected.add(id);
                            queue.push(id);
                        }
                    }
                }
            }
            return { previousTasks: this._tasks.filter(task => affected.has(task.id)).map(copyTask), downstream };
        }
        _editedTasks(previous, action, delta, downstream = new Set()) {
            const resizable = previous.filter(task => !task.milestone);
            if (action !== 'move' && resizable.length) {
                const shortest = Math.min(...resizable.map(task => dateNumber(task.end) - dateNumber(task.start)));
                delta = action === 'resize-start' ? Math.min(delta, shortest) : Math.max(delta, -shortest);
            }
            const tasks = previous.map(task => {
                if (action !== 'move' && task.milestone)
                    return copyTask(task);
                if (action === 'move' && downstream.has(task.id) && (task.progress ?? 0) > 0) {
                    // Started work keeps its actual start, even if selected along with its predecessor.
                    // A started milestone is a fixed point; its downstream tasks still receive the move.
                    return task.milestone || delta <= 0 ? copyTask(task) : this._editedTask(task, 'resize-end', delta);
                }
                return this._editedTask(task, action, delta);
            });
            if (tasks.some(task => !task))
                return null;
            const replacements = new Map(tasks.map(task => [task.id, task]));
            try {
                validateTasks(this._tasks.map(task => replacements.get(task.id) || task));
            }
            catch {
                return null;
            }
            return tasks;
        }
        _commitEdits(previousTasks, tasks, action) {
            const changes = tasks.flatMap((task, index) => {
                const previousTask = previousTasks[index];
                const actualAction = action === 'move' && task.start === previousTask.start ? 'resize-end' : action;
                return task.start === previousTask.start && task.end === previousTask.end ? [] : [{ task: copyTask(task), previousTask: copyTask(previousTask), action: actualAction }];
            });
            const replacements = new Map(changes.map(change => [change.task.id, copyTask(change.task)]));
            this._tasks = this._tasks.map(task => replacements.get(task.id) || task);
            this._renderKeepingDate();
            if (changes.length) {
                const task = changes[0].task;
                this._announcement.textContent = changes.length > 1 ? `${changes.length} tasks updated.` : `${task.name}: ${task.start} – ${task.end}`;
                for (const change of changes)
                    this.options.onTaskChange?.(change);
            }
        }
        _handleKeyDown = (event) => {
            if (event.key === 'Escape' && this._drag) {
                event.preventDefault();
                this._cancelDrag();
                return;
            }
            if (!this.options.editable || this._drag || event.ctrlKey || event.metaKey || event.altKey || !['ArrowLeft', 'ArrowRight'].includes(event.key))
                return;
            const target = event.target instanceof Element ? event.target.closest('[data-gantt-task]') : null;
            const previous = target && this._tasks.find(item => item.id === target.dataset.ganttTask);
            if (!previous)
                return;
            event.preventDefault();
            if (!this._selected.has(previous.id))
                this.setSelectedTaskIds([previous.id]);
            const action = (target.dataset.ganttEdge || (event.shiftKey && !previous.milestone ? 'resize-end' : 'move'));
            const { previousTasks, downstream } = this._editContext(action);
            const tasks = this._editedTasks(previousTasks, action, event.key === 'ArrowRight' ? 1 : -1, downstream);
            if (tasks)
                this._commitEdits(previousTasks, tasks, action);
        };
        _renderKeepingDate() {
            const day = this._start + this._viewport.scrollLeft / this._dayWidth;
            this._render();
            this._viewport.scrollLeft = (day - this._start) * this._dayWidth;
        }
        _format(day, options) {
            return new Intl.DateTimeFormat(this.options.locale, { ...options, timeZone: 'UTC' }).format(new Date(day * DAY));
        }
        /** Measure actual row heights so connectors follow wrapping labels and responsive layouts. */
        _drawDependencies() {
            const table = this._viewport.querySelector('.gantt-table');
            if (!table)
                return;
            const focusedRemove = table.contains(document.activeElement) && document.activeElement?.classList.contains('gantt-link-remove')
                ? { ...document.activeElement.dataset } : undefined;
            table.querySelector('.gantt-dependencies')?.remove();
            const tasks = this._drag?.tasks.length
                ? this._tasks.map(task => this._drag.tasks.find(item => item.id === task.id) || task) : this._tasks;
            if (!tasks.some(task => task.dependencies?.length))
                return;
            const rect = table.getBoundingClientRect(), labelWidth = this._labelWidth();
            if (!rect.width || !rect.height)
                return;
            const ns = 'http://www.w3.org/2000/svg';
            const svg = document.createElementNS(ns, 'svg');
            svg.classList.add('gantt-dependencies');
            const editable = this.options.editable && this.options.connectable;
            if (!editable)
                svg.setAttribute('aria-hidden', 'true');
            else {
                svg.setAttribute('role', 'group');
                svg.setAttribute('aria-label', 'Task dependencies');
            }
            svg.setAttribute('focusable', 'false');
            svg.setAttribute('width', String(rect.width - labelWidth));
            svg.setAttribute('height', String(rect.height));
            const defs = document.createElementNS(ns, 'defs');
            const marker = document.createElementNS(ns, 'marker');
            marker.id = this._arrowId;
            for (const [name, value] of Object.entries({ markerWidth: '6', markerHeight: '6', refX: '5', refY: '3', orient: 'auto', viewBox: '0 0 6 6' }))
                marker.setAttribute(name, value);
            const arrow = document.createElementNS(ns, 'path');
            arrow.setAttribute('d', 'M 0 0 L 6 3 L 0 6 Z');
            arrow.setAttribute('fill', 'currentColor');
            marker.append(arrow);
            defs.append(marker);
            svg.append(defs);
            const bars = new Map(Array.from(table.querySelectorAll('.gantt-bar')).map(bar => [bar.dataset.ganttTask, bar.getBoundingClientRect()]));
            for (const task of tasks) {
                const to = bars.get(task.id);
                for (const id of task.dependencies || []) {
                    const from = bars.get(id);
                    if (!from || !to)
                        continue;
                    const x1 = from.right - rect.left - labelWidth + 2, y1 = from.top + from.height / 2 - rect.top;
                    const x2 = to.left - rect.left - labelWidth - 3, y2 = to.top + to.height / 2 - rect.top;
                    const path = document.createElementNS(ns, 'path');
                    path.classList.add('gantt-dependency');
                    path.dataset.from = id;
                    path.dataset.to = task.id;
                    // Route overlapping schedules through the gap below the source row.
                    const lane = y1 + (y2 >= y1 ? 1 : -1) * (from.height / 2 + 16);
                    const d = x2 > x1 + 24
                        ? `M ${x1} ${y1} H ${(x1 + x2) / 2} V ${y2} H ${x2}`
                        : `M ${x1} ${y1} H ${x1 + 12} V ${lane} H ${x2 - 12} V ${y2} H ${x2}`;
                    path.setAttribute('d', d);
                    path.setAttribute('marker-end', `url(#${this._arrowId})`);
                    const group = document.createElementNS(ns, 'g');
                    group.classList.add('gantt-dependency-link');
                    path.setAttribute('aria-hidden', 'true');
                    group.append(path);
                    if (editable) {
                        const hit = document.createElementNS(ns, 'path');
                        hit.classList.add('gantt-dependency-hit');
                        hit.setAttribute('d', d);
                        hit.setAttribute('aria-hidden', 'true');
                        group.append(hit);
                        const control = document.createElementNS(ns, 'foreignObject');
                        const x = (x1 + x2) / 2;
                        const y = x2 > x1 + 24 ? (y1 + y2) / 2 : lane;
                        control.setAttribute('x', String(x - 16));
                        control.setAttribute('y', String(y - 16));
                        control.setAttribute('width', '32');
                        control.setAttribute('height', '32');
                        control.classList.add('gantt-link-control');
                        const remove = element$1('button', 'gantt-link-remove', '×');
                        remove.type = 'button';
                        remove.dataset.ganttDisconnect = '';
                        remove.dataset.from = id;
                        remove.dataset.to = task.id;
                        remove.setAttribute('aria-label', `Disconnect ${tasks.find(item => item.id === id).name} from ${task.name}`);
                        remove.title = remove.getAttribute('aria-label');
                        control.append(remove);
                        group.append(control);
                    }
                    svg.append(group);
                }
            }
            table.append(svg);
            if (focusedRemove) {
                Array.from(svg.querySelectorAll('.gantt-link-remove'))
                    .find(button => button.dataset.from === focusedRemove.from && button.dataset.to === focusedRemove.to)?.focus({ preventScroll: true });
            }
        }
        _render() {
            this._connections.cancel();
            const scroll = this._viewport.scrollLeft;
            const focusId = this._viewport.contains(document.activeElement)
                ? document.activeElement?.dataset.ganttTask : undefined;
            const focusEdge = document.activeElement?.dataset.ganttEdge;
            const focusSelect = document.activeElement?.dataset.ganttSelect;
            const focusConnect = document.activeElement?.dataset.ganttConnect;
            const focusLink = this._viewport.contains(document.activeElement) && document.activeElement?.classList.contains('gantt-link-remove')
                ? { ...document.activeElement.dataset } : undefined;
            this.el.classList.toggle('gantt-editable', this.options.editable);
            this.el.classList.toggle('gantt-dragging', !!this._drag?.moved);
            this._resizeObserver.disconnect();
            this._viewport.replaceChildren();
            if (!this._tasks.length) {
                const empty = element$1('p', 'gantt-empty', this.options.emptyText);
                empty.setAttribute('role', 'status');
                this._viewport.append(empty);
                return;
            }
            const previews = new Map(this._drag?.tasks.map(task => [task.id, task]) || []);
            const tasks = this._tasks.map(task => previews.get(task.id) || task);
            const taskNames = new Map(tasks.map(task => [task.id, task.name]));
            const start = Math.min(...tasks.map(task => dateNumber(task.start))) - 2;
            this._dayWidth = (this._view === 'day' ? 48 : 16) * this._zoom;
            const trailing = this.options.editable && this.options.connectable ? Math.max(3, Math.ceil(40 / this._dayWidth) + 1) : 3;
            const end = Math.max(...tasks.map(task => dateNumber(task.end))) + trailing;
            // Keep the calendar stable during a gesture, extending it when needed.
            this._start = this._drag ? Math.min(start, this._start) : start;
            this._end = this._drag ? Math.max(end, this._end) : end;
            if (this._view === 'week') {
                this._start -= (new Date(this._start * DAY).getUTCDay() + 6) % 7;
                this._end += (7 - (this._end - this._start) % 7) % 7;
            }
            this._dayWidth = (this._view === 'day' ? 48 : 16) * this._zoom;
            const days = this._end - this._start;
            const table = element$1('div', 'gantt-table');
            table.setAttribute('role', 'table');
            table.setAttribute('aria-label', this.options.label);
            table.style.setProperty('--gantt-timeline-width', `${days * this._dayWidth}px`);
            table.style.setProperty('--gantt-day-width', `${this._dayWidth}px`);
            const header = element$1('div', 'gantt-row gantt-header');
            header.setAttribute('role', 'row');
            const heading = element$1('div', 'gantt-label', this.options.label);
            heading.setAttribute('role', 'columnheader');
            const calendar = element$1('div', 'gantt-calendar');
            calendar.setAttribute('role', 'columnheader');
            calendar.setAttribute('aria-label', `${this._format(this._start, { dateStyle: 'long' })} – ${this._format(this._end - 1, { dateStyle: 'long' })}`);
            const months = element$1('div', 'gantt-months');
            months.setAttribute('aria-hidden', 'true');
            let monthStart = this._start;
            for (let day = this._start + 1; day <= this._end; day++) {
                if (day === this._end || new Date(day * DAY).getUTCDate() === 1) {
                    const month = element$1('span', 'gantt-month', this._format(monthStart, { month: 'short', year: 'numeric' }));
                    month.style.width = `${(day - monthStart) * this._dayWidth}px`;
                    months.append(month);
                    monthStart = day;
                }
            }
            const ticks = element$1('div', 'gantt-ticks');
            ticks.setAttribute('aria-hidden', 'true');
            const step = this._view === 'day' ? (this._dayWidth < 36 ? 2 : 1) : 7;
            const today = todayNumber();
            for (let day = this._start; day < this._end; day += step) {
                const tick = element$1('span', 'gantt-tick');
                tick.style.width = `${Math.min(step, this._end - day) * this._dayWidth}px`;
                tick.classList.toggle('is-today', this.options.showToday && today >= day && today < day + step);
                tick.append(element$1('span', '', this._format(day, this._view === 'day' ? { weekday: 'short' } : { month: 'short' })));
                tick.append(element$1('strong', '', this._format(day, { day: 'numeric' })));
                ticks.append(tick);
            }
            calendar.append(months, ticks);
            header.append(heading, calendar);
            table.append(header);
            for (const task of tasks) {
                const row = element$1('div', 'gantt-row');
                row.classList.toggle('is-selected', this._selected.has(task.id));
                row.setAttribute('role', 'row');
                const label = element$1('div', 'gantt-label');
                label.setAttribute('role', 'rowheader');
                if (this.options.editable) {
                    label.classList.add('gantt-selectable-label');
                    const select = element$1('input', 'gantt-select');
                    select.type = 'checkbox';
                    select.dataset.ganttSelect = task.id;
                    select.setAttribute('aria-label', `Select ${task.name}`);
                    select.checked = this._selected.has(task.id);
                    label.append(select);
                }
                label.append(element$1('span', 'gantt-task-name', task.name));
                if (task.detail)
                    label.append(element$1('span', 'gantt-task-detail', task.detail));
                const dependencyNames = task.dependencies?.map(id => taskNames.get(id)).join(', ');
                if (dependencyNames) {
                    const caption = element$1('span', 'gantt-dependency-caption', 'Linked from: ');
                    for (const id of task.dependencies) {
                        const chip = element$1('span', 'gantt-dependency-chip', taskNames.get(id));
                        if (this.options.editable && this.options.connectable) {
                            const remove = element$1('button', 'gantt-disconnect', '×');
                            remove.type = 'button';
                            remove.dataset.ganttDisconnect = '';
                            remove.dataset.from = id;
                            remove.dataset.to = task.id;
                            remove.setAttribute('aria-label', `Disconnect ${taskNames.get(id)} from ${task.name}`);
                            remove.title = remove.getAttribute('aria-label');
                            chip.append(remove);
                        }
                        caption.append(chip);
                    }
                    label.append(caption);
                }
                const value = task.progress ?? 0;
                const overrun = !task.milestone && value > 100 ? `${Number((value - 100).toPrecision(12))}% over expected` : '';
                if (overrun)
                    label.append(element$1('span', 'gantt-overrun-text', `${value}% · ${overrun}`));
                const track = element$1('div', 'gantt-track');
                track.setAttribute('role', 'cell');
                const weekendOffset = (6 - new Date(this._start * DAY).getUTCDay() + 7) % 7;
                track.style.setProperty('--gantt-weekend-offset', `${weekendOffset * this._dayWidth}px`);
                const bar = element$1('button', 'gantt-bar');
                bar.type = 'button';
                bar.dataset.ganttTask = task.id;
                bar.dataset.tone = task.tone || 'primary';
                bar.classList.toggle('is-milestone', !!task.milestone);
                const start = dateNumber(task.start), end = dateNumber(task.end);
                bar.style.left = `${(start - this._start) * this._dayWidth + (task.milestone ? this._dayWidth / 2 : 3)}px`;
                if (!task.milestone)
                    bar.style.width = `${(end - start + 1) * this._dayWidth - 6}px`;
                const dateLabel = this._format(start, { dateStyle: 'medium' }) + (task.milestone ? '' : ` – ${this._format(end, { dateStyle: 'medium' })}`);
                const region = task.milestone ? null : progressRegion(task);
                bar.setAttribute('aria-label', `${task.name}${task.detail ? `, ${task.detail}` : ''}, ${dateLabel}, ${task.milestone ? 'milestone' : `${value}% progress`}${overrun ? `, ${overrun}` : ''}${region ? `, ${region} range` : ''}`);
                if (dependencyNames)
                    bar.setAttribute('aria-label', `${bar.getAttribute('aria-label')}, linked from ${dependencyNames}`);
                bar.title = bar.getAttribute('aria-label');
                if (this.options.editable) {
                    bar.setAttribute('aria-description', task.milestone ? 'Drag or use Left and Right arrows to move by one day.' : 'Drag or use Left and Right arrows to move by one day. Shift and arrow resizes the end. Use the start and end handles to resize. Escape cancels a drag.');
                }
                if (!task.milestone) {
                    const progress = element$1('span', 'gantt-progress');
                    progress.style.width = `${Math.min(100, value)}%`;
                    if (region)
                        progress.dataset.progressRegion = region;
                    const progressColor = task.progressColor || (region && region !== 'low' && task.progressMeter?.[`${region}Color`]);
                    if (progressColor)
                        progress.style.setProperty('--gantt-progress-color', progressColor);
                    progress.setAttribute('aria-hidden', 'true');
                    const text = element$1('span', 'gantt-bar-text', task.name);
                    text.setAttribute('aria-hidden', 'true');
                    bar.append(progress, text);
                }
                const group = element$1('div', 'gantt-task');
                group.append(bar);
                if (this.options.editable && !task.milestone) {
                    for (const edge of ['start', 'end']) {
                        const handle = element$1('button', `gantt-resize gantt-resize-${edge}`);
                        handle.type = 'button';
                        handle.dataset.ganttTask = task.id;
                        handle.dataset.ganttEdge = `resize-${edge}`;
                        handle.setAttribute('aria-label', `Resize ${edge} of ${task.name}: ${task[edge]}`);
                        handle.setAttribute('aria-description', 'Drag or use Left and Right arrows to change the date by one day. Escape cancels a drag.');
                        handle.title = handle.getAttribute('aria-label');
                        handle.style.left = `${edge === 'start' ? (start - this._start) * this._dayWidth - 9 : (start - this._start) * this._dayWidth + 3 + Math.max(8, (end - start + 1) * this._dayWidth - 6) - 12}px`;
                        group.append(handle);
                    }
                }
                if (this.options.editable && this.options.connectable) {
                    const port = element$1('button', 'gantt-connect-port');
                    const icon = element$1('i', 'material-icons', 'add');
                    icon.setAttribute('aria-hidden', 'true');
                    port.append(icon);
                    port.type = 'button';
                    port.dataset.ganttConnect = task.id;
                    port.setAttribute('aria-label', `Connect ${task.name} to a downstream task`);
                    port.setAttribute('aria-pressed', 'false');
                    port.setAttribute('aria-description', 'Drag to another task, or activate then choose a task. Escape cancels.');
                    port.title = `Drag or click to connect ${task.name} to a downstream task`;
                    port.style.left = `${task.milestone ? (start - this._start + 0.5) * this._dayWidth + 20 : (start - this._start) * this._dayWidth + 3 + Math.max(8, (end - start + 1) * this._dayWidth - 6) + 4}px`;
                    group.append(port);
                }
                track.append(group);
                if (this.options.showToday && today >= this._start && today < this._end) {
                    const marker = element$1('span', 'gantt-today');
                    marker.style.left = `${(today - this._start + 0.5) * this._dayWidth}px`;
                    marker.setAttribute('aria-hidden', 'true');
                    track.append(marker);
                }
                row.append(label, track);
                table.append(row);
            }
            this._viewport.append(table);
            this._drawDependencies();
            this._resizeObserver.observe(table);
            this._viewport.scrollLeft = scroll;
            if (focusId !== undefined) {
                Array.from(table.querySelectorAll('[data-gantt-task]'))
                    .find(bar => bar.dataset.ganttTask === focusId && bar.dataset.ganttEdge === focusEdge)?.focus({ preventScroll: true });
            }
            if (focusLink) {
                Array.from(table.querySelectorAll('.gantt-link-remove'))
                    .find(button => button.dataset.from === focusLink.from && button.dataset.to === focusLink.to)?.focus({ preventScroll: true });
            }
            if (focusConnect !== undefined) {
                Array.from(table.querySelectorAll('[data-gantt-connect]'))
                    .find(button => button.dataset.ganttConnect === focusConnect)?.focus({ preventScroll: true });
            }
            if (focusSelect !== undefined) {
                Array.from(table.querySelectorAll('[data-gantt-select]'))
                    .find(button => button.dataset.ganttSelect === focusSelect)?.focus({ preventScroll: true });
            }
        }
    }

    const _defaults$u = {
        draggable: true
    };
    /** A lightweight, dependency-free board for columns of draggable cards. */
    class Kanban extends Component {
        _zoom = 1;
        _draggedCard = null;
        _dragSourceColumn = null;
        _dropPreview = null;
        _dragImage = null;
        _previewHeight = 64;
        _onDragStart = (event) => {
            const card = event.target?.closest('.kanban-card');
            if (!card || !this.options.draggable || card.classList.contains('is-disabled') || card.getAttribute('aria-disabled') === 'true')
                return;
            this._draggedCard = card;
            this._dragSourceColumn = card.closest('.kanban-column');
            this._previewHeight = card.offsetHeight;
            card.classList.add('is-dragging');
            this._dragImage = card.cloneNode(true);
            this._dragImage.classList.remove('is-dragging');
            this._dragImage.classList.add('kanban-drag-image');
            this._dragImage.setAttribute('aria-hidden', 'true');
            this._dragImage.style.width = `${card.offsetWidth}px`;
            this._dragImage.style.transform = `scale(${this._zoom})`;
            this._dragImage.style.transformOrigin = 'top left';
            document.body.appendChild(this._dragImage);
            event.dataTransfer?.setDragImage(this._dragImage, card.offsetWidth / 2, card.offsetHeight / 2);
            event.dataTransfer?.setData('text/plain', card.dataset.kanbanCard || '');
            if (event.dataTransfer)
                event.dataTransfer.effectAllowed = 'move';
        };
        _onDragOver = (event) => {
            if (!this._draggedCard)
                return;
            const column = event.target?.closest('.kanban-column');
            if (!column || !this.el.contains(column))
                return;
            event.preventDefault();
            if (event.dataTransfer)
                event.dataTransfer.dropEffect = 'move';
            this.el.querySelectorAll('.kanban-column.is-drag-over').forEach((item) => item.classList.remove('is-drag-over'));
            column.classList.add('is-drag-over');
            this._updateDropPreview(column, event);
        };
        _onDrop = (event) => {
            if (!this._draggedCard)
                return;
            const column = event.target?.closest('.kanban-column');
            if (!column || !this.el.contains(column))
                return;
            event.preventDefault();
            const body = column.querySelector('.kanban-column-body') || column;
            const targetCard = event.target?.closest('.kanban-card');
            const source = this._dragSourceColumn;
            const movedCard = this._draggedCard;
            if (this._dropPreview?.parentElement === body) {
                body.insertBefore(movedCard, this._dropPreview);
                this._dropPreview.remove();
            }
            else if (targetCard && targetCard !== movedCard && targetCard.parentElement === body) {
                body.insertBefore(movedCard, targetCard);
            }
            else {
                body.appendChild(movedCard);
            }
            this._clearDragState();
            this._updateCounts();
            if (source && source !== column)
                this.options.onMove?.({ card: movedCard, from: source, to: column });
        };
        _onDragEnd = () => this._clearDragState();
        constructor(el, options) {
            super(el, options, Kanban);
            this.options = { ...Kanban.defaults, ...options };
            this._zoom = this._clampZoom(this.options.zoom ?? 1);
            this.el['M_Kanban'] = this;
            this._prepareMarkup();
            this._applyZoom();
            if (this.options.draggable)
                this._bindEvents();
        }
        static get defaults() {
            return { ..._defaults$u, zoom: 1, minZoom: 0.5, maxZoom: 2 };
        }
        /** Set the board scale, clamped to the configured limits. */
        setZoom(value) {
            if (!Number.isFinite(value))
                throw new TypeError('Zoom must be finite.');
            this._zoom = this._clampZoom(value);
            this._applyZoom();
        }
        /** Return the current board scale multiplier. */
        getZoom() { return this._zoom; }
        /** Restore the board to 100% scale. */
        resetZoom() { this.setZoom(1); }
        _clampZoom(value) {
            if (!Number.isFinite(value))
                throw new TypeError('Zoom must be finite.');
            const min = this.options.minZoom ?? 0.5;
            const max = this.options.maxZoom ?? 2;
            if (!Number.isFinite(min) || !Number.isFinite(max) || min <= 0 || max < min)
                throw new TypeError('Invalid zoom limits.');
            return Math.min(max, Math.max(min, value));
        }
        _applyZoom() {
            this.el.style.setProperty('--kanban-zoom', String(this._zoom));
            this.el.dataset.zoom = String(this._zoom);
        }
        static init(els, options = {}) {
            return super.init(els, options, Kanban);
        }
        static getInstance(el) {
            return el['M_Kanban'];
        }
        _prepareMarkup() {
            this.el.setAttribute('role', 'region');
            this.el.querySelectorAll('.kanban-column').forEach((column) => {
                column.setAttribute('role', 'group');
                const body = column.querySelector('.kanban-column-body');
                if (body)
                    body.setAttribute('role', 'list');
                column.querySelectorAll('.kanban-card').forEach((card) => {
                    // Optional inline item colors override the Materialize defaults while
                    // keeping the public markup independent from the Sass implementation.
                    const color = card.dataset.kanbanColor;
                    const textColor = card.dataset.kanbanTextColor;
                    const accent = card.dataset.kanbanAccent;
                    const accentPosition = card.dataset.kanbanAccentPosition;
                    if (color && CSS.supports('color', color))
                        card.style.setProperty('--kanban-card-color', color);
                    if (textColor && CSS.supports('color', textColor))
                        card.style.setProperty('--kanban-card-text', textColor);
                    if (accent && CSS.supports('color', accent)) {
                        card.style.setProperty('--kanban-card-accent', accent);
                        card.classList.add('kanban-card-accent');
                    }
                    if (['top', 'right', 'bottom', 'left'].includes(accentPosition || '')) {
                        card.classList.add(`kanban-card-accent-${accentPosition}`);
                    }
                    card.setAttribute('role', 'listitem');
                    const disabled = card.classList.contains('is-disabled') || card.getAttribute('aria-disabled') === 'true';
                    card.setAttribute('tabindex', disabled ? '-1' : '0');
                    if (disabled) {
                        card.setAttribute('aria-disabled', 'true');
                        card.draggable = false;
                    }
                    else if (this.options.draggable) {
                        card.draggable = true;
                    }
                });
            });
            this._updateCounts();
        }
        _bindEvents() {
            this.el.addEventListener('dragstart', this._onDragStart);
            this.el.addEventListener('dragover', this._onDragOver);
            this.el.addEventListener('drop', this._onDrop);
            this.el.addEventListener('dragend', this._onDragEnd);
        }
        _clearDragState() {
            this._dragImage?.remove();
            this._dragImage = null;
            this._dropPreview?.remove();
            this._dropPreview = null;
            this._draggedCard?.classList.remove('is-dragging');
            this.el.querySelectorAll('.kanban-column.is-drag-over').forEach((item) => item.classList.remove('is-drag-over'));
            this._draggedCard = null;
            this._dragSourceColumn = null;
            this._previewHeight = 64;
        }
        _updateCounts() {
            this.el.querySelectorAll('.kanban-column').forEach((column) => {
                const count = column.querySelector('.kanban-column-count');
                const body = column.querySelector('.kanban-column-body');
                if (count && body)
                    count.textContent = String(body.querySelectorAll(':scope > .kanban-card').length);
                const empty = body?.querySelector('.kanban-empty');
                if (empty && body)
                    empty.hidden = body.querySelectorAll(':scope > .kanban-card').length > 0;
            });
        }
        _updateDropPreview(column, event) {
            const body = column.querySelector('.kanban-column-body') || column;
            const targetCard = event.target?.closest('.kanban-card');
            if (targetCard === this._draggedCard)
                return;
            if (!this._dropPreview) {
                this._dropPreview = document.createElement('div');
                this._dropPreview.className = 'kanban-drop-preview';
                this._dropPreview.setAttribute('aria-hidden', 'true');
            }
            // Keep the preview tied to the dragged card's original height. Using the
            // hovered card's height makes the placeholder jump as the pointer crosses
            // cards with different content lengths.
            this._dropPreview.style.height = `${this._previewHeight}px`;
            if (targetCard && targetCard.parentElement === body) {
                const box = targetCard.getBoundingClientRect();
                body.insertBefore(this._dropPreview, event.clientY < box.top + box.height / 2 ? targetCard : targetCard.nextSibling);
            }
            else if (this._dropPreview.parentElement !== body) {
                body.appendChild(this._dropPreview);
            }
        }
        destroy() {
            this._clearDragState();
            this.el.removeEventListener('dragstart', this._onDragStart);
            this.el.removeEventListener('dragover', this._onDragOver);
            this.el.removeEventListener('drop', this._onDrop);
            this.el.removeEventListener('dragend', this._onDragEnd);
            delete this.el['M_Kanban'];
        }
    }

    const _defaults$t = {
        direction: 'top',
        hoverEnabled: true,
        toolbarEnabled: false
    };
    class FloatingActionButton extends Component {
        #anchor;
        #menu;
        #floatingBtns;
        #floatingBtnsReverse;
        /**
         * Describes open/close state of FAB.
         */
        isOpen;
        offsetY;
        offsetX;
        btnBottom;
        btnLeft;
        btnWidth;
        constructor(el, options) {
            super(el, options, FloatingActionButton);
            this.el['M_FloatingActionButton'] = this;
            this.options = {
                ...FloatingActionButton.defaults,
                ...options
            };
            this.isOpen = false;
            this.#anchor = this.el.querySelector('a');
            this.#menu = this.el.querySelector('ul');
            this.#floatingBtns = Array.from(this.el.querySelectorAll('ul .btn-floating'));
            this.#floatingBtnsReverse = this.#floatingBtns.reverse();
            this.offsetY = 0;
            this.offsetX = 0;
            this.el.classList.add(`direction-${this.options.direction}`);
            this.#anchor.tabIndex = 0;
            this.#menu.ariaExpanded = 'false';
            if (this.options.direction === 'top')
                this.offsetY = 40;
            else if (this.options.direction === 'right')
                this.offsetX = -40;
            else if (this.options.direction === 'bottom')
                this.offsetY = -40;
            else
                this.offsetX = 40;
            this.#setupEventHandlers();
        }
        static get defaults() {
            return _defaults$t;
        }
        /**
         * Initializes instances of FloatingActionButton.
         * @param els HTML elements.
         * @param options Component options.
         */
        static init(els, options = {}) {
            return super.init(els, options, FloatingActionButton);
        }
        static getInstance(el) {
            return el['M_FloatingActionButton'];
        }
        destroy() {
            this.#removeEventHandlers();
            this.el['M_FloatingActionButton'] = undefined;
        }
        #setupEventHandlers() {
            if (this.options.hoverEnabled && !this.options.toolbarEnabled) {
                this.el.addEventListener('mouseenter', this.open);
                this.el.addEventListener('mouseleave', this.close);
            }
            else {
                this.el.addEventListener('click', this.#handleFABClick);
            }
            this.el.addEventListener('keypress', this.#handleFABKeyPress);
        }
        #removeEventHandlers() {
            if (this.options.hoverEnabled && !this.options.toolbarEnabled) {
                this.el.removeEventListener('mouseenter', this.open);
                this.el.removeEventListener('mouseleave', this.close);
            }
            else {
                this.el.removeEventListener('click', this.#handleFABClick);
            }
            this.el.removeEventListener('keypress', this.#handleFABKeyPress);
        }
        #handleFABClick = () => {
            this.#handleFABToggle();
        };
        #handleFABKeyPress = (e) => {
            if (Utils.keys.ENTER.includes(e.key)) {
                this.#handleFABToggle();
            }
        };
        #handleFABToggle = () => {
            if (this.isOpen) {
                this.close();
            }
            else {
                this.open();
            }
        };
        #handleDocumentClick = (e) => {
            const elem = e.target;
            if (elem !== this.#menu)
                this.close();
        };
        /**
         * Open FAB.
         */
        open = () => {
            if (this.isOpen)
                return;
            if (this.options.toolbarEnabled)
                this.#animateInToolbar();
            else
                this.#animateInFAB();
            this.isOpen = true;
        };
        /**
         * Close FAB.
         */
        close = () => {
            if (!this.isOpen)
                return;
            if (this.options.toolbarEnabled) {
                window.removeEventListener('scroll', this.close, true);
                document.body.removeEventListener('click', this.#handleDocumentClick, true);
            }
            else {
                this.#animateOutFAB();
            }
            this.isOpen = false;
        };
        #animateInFAB() {
            this.el.classList.add('active');
            this.#menu.ariaExpanded = 'true';
            const delayIncrement = 40;
            const duration = 275;
            this.#floatingBtnsReverse.forEach((el, index) => {
                const delay = delayIncrement * index;
                el.style.transition = 'none';
                el.style.opacity = '0';
                el.style.transform = `translate(${this.offsetX}px, ${this.offsetY}px) scale(0.4)`;
                setTimeout(() => {
                    // from:
                    el.style.opacity = '0.4';
                    // easeInOutQuad
                    setTimeout(() => {
                        // to:
                        el.style.transition = `opacity ${duration}ms ease, transform ${duration}ms ease`;
                        el.style.opacity = '1';
                        el.style.transform = 'translate(0, 0) scale(1)';
                        el.tabIndex = 0;
                    }, 1);
                }, delay);
            });
        }
        #animateOutFAB() {
            const duration = 175;
            setTimeout(() => {
                this.el.classList.remove('active');
                this.#menu.ariaExpanded = 'false';
            }, duration);
            this.#floatingBtnsReverse.forEach((el) => {
                el.style.transition = `opacity ${duration}ms ease, transform ${duration}ms ease`;
                // to
                el.style.opacity = '0';
                el.style.transform = `translate(${this.offsetX}px, ${this.offsetY}px) scale(0.4)`;
                el.tabIndex = -1;
            });
        }
        #animateInToolbar() {
            const windowWidth = window.innerWidth;
            const windowHeight = window.innerHeight;
            const btnRect = this.el.getBoundingClientRect();
            const backdrop = document.createElement('div'), scaleFactor = windowWidth / backdrop[0].clientWidth, fabColor = getComputedStyle(this.#anchor).backgroundColor; // css('background-color');
            backdrop.classList.add('fab-backdrop'); //  $('<div class="fab-backdrop"></div>');
            backdrop.style.backgroundColor = fabColor;
            this.#anchor.append(backdrop);
            this.offsetX = btnRect.left - windowWidth / 2 + btnRect.width / 2;
            this.offsetY = windowHeight - btnRect.bottom;
            this.btnBottom = btnRect.bottom;
            this.btnLeft = btnRect.left;
            this.btnWidth = btnRect.width;
            // Set initial state
            this.el.classList.add('active');
            this.el.style.textAlign = 'center';
            this.el.style.width = '100%';
            this.el.style.bottom = '0';
            this.el.style.left = '0';
            this.el.style.transform = 'translateX(' + this.offsetX + 'px)';
            this.el.style.transition = 'none';
            this.#menu.ariaExpanded = 'true';
            this.#anchor.style.transform = `translateY(${this.offsetY}px`;
            this.#anchor.style.transition = 'none';
            setTimeout(() => {
                this.el.style.transform = '';
                this.el.style.transition =
                    'transform .2s cubic-bezier(0.550, 0.085, 0.680, 0.530), background-color 0s linear .2s';
                this.#anchor.style.overflow = 'visible';
                this.#anchor.style.transform = '';
                this.#anchor.style.transition = 'transform .2s';
                setTimeout(() => {
                    this.el.style.overflow = 'hidden';
                    this.el.style.backgroundColor = fabColor;
                    backdrop.style.transform = 'scale(' + scaleFactor + ')';
                    backdrop.style.transition = 'transform .2s cubic-bezier(0.550, 0.055, 0.675, 0.190)';
                    this.#menu.querySelectorAll('li > a').forEach((a) => {
                        a.style.opacity = '1';
                        a.tabIndex = 0;
                    });
                    // Scroll to close.
                    window.addEventListener('scroll', this.close, true);
                    document.body.addEventListener('click', this.#handleDocumentClick, true);
                }, 100);
            }, 0);
        }
    }

    const _defaults$s = {
        onOpen: null,
        onClose: null,
        inDuration: 225,
        outDuration: 300
    };
    class Cards extends Component {
        #cardReveal;
        #initialOverflow;
        #activators;
        #cardRevealClose;
        isOpen = false;
        constructor(el, options) {
            super(el, options, Cards);
            this.el['M_Cards'] = this;
            this.options = {
                ...Cards.defaults,
                ...options
            };
            this.#activators = [];
            this.#cardReveal = this.el.querySelector('.card-reveal');
            if (this.#cardReveal) {
                this.#initialOverflow = getComputedStyle(this.el).overflow;
                this.#activators = Array.from(this.el.querySelectorAll('.activator'));
                this.#activators.forEach((el) => {
                    if (el)
                        el.tabIndex = 0;
                });
                this.#cardRevealClose = this.#cardReveal?.querySelector('.card-title');
                if (this.#cardRevealClose)
                    this.#cardRevealClose.tabIndex = -1;
                this.#cardReveal.ariaExpanded = 'false';
                this.#setupEventHandlers();
            }
        }
        static get defaults() {
            return _defaults$s;
        }
        /**
         * Initializes instances of Cards.
         * @param els HTML elements.
         * @param options Component options.
         */
        static init(els, options) {
            return super.init(els, options, Cards);
        }
        static getInstance(el) {
            return el['M_Cards'];
        }
        /**
         * {@inheritDoc}
         */
        destroy() {
            this.#removeEventHandlers();
            this.#activators = [];
        }
        #setupEventHandlers = () => {
            this.#activators.forEach((el) => {
                el.addEventListener('click', this.#handleClickInteraction);
                el.addEventListener('keypress', this.#handleKeypressEvent);
            });
        };
        #removeEventHandlers = () => {
            this.#activators.forEach((el) => {
                el.removeEventListener('click', this.#handleClickInteraction);
                el.removeEventListener('keypress', this.#handleKeypressEvent);
            });
        };
        #handleClickInteraction = () => {
            this.#handleRevealEvent();
        };
        #handleKeypressEvent = (e) => {
            if (Utils.keys.ENTER.includes(e.key)) {
                this.#handleRevealEvent();
            }
        };
        #handleRevealEvent = () => {
            this.#activators.forEach((el) => (el.tabIndex = -1)); // Reveal Card
            this.open();
        };
        #setupRevealCloseEventHandlers = () => {
            this.#cardRevealClose.addEventListener('click', this.close);
            this.#cardRevealClose.addEventListener('keypress', this.#handleKeypressCloseEvent);
        };
        #removeRevealCloseEventHandlers = () => {
            this.#cardRevealClose.addEventListener('click', this.close);
            this.#cardRevealClose.addEventListener('keypress', this.#handleKeypressCloseEvent);
        };
        #handleKeypressCloseEvent = (e) => {
            if (Utils.keys.ENTER.includes(e.key)) {
                this.close();
            }
        };
        /**
         * Show card reveal.
         */
        open = () => {
            if (this.isOpen)
                return;
            this.isOpen = true;
            this.el.style.overflow = 'hidden';
            this.#cardReveal.style.display = 'block';
            this.#cardReveal.ariaExpanded = 'true';
            this.#cardRevealClose.tabIndex = 0;
            setTimeout(() => {
                this.#cardReveal.style.transition = `transform ${this.options.outDuration}ms ease`; //easeInOutQuad
                this.#cardReveal.style.transform = 'translateY(-100%)';
            }, 1);
            if (typeof this.options.onOpen === 'function') {
                this.options.onOpen.call(this);
            }
            this.#setupRevealCloseEventHandlers();
        };
        /**
         * Hide card reveal.
         */
        close = () => {
            if (!this.isOpen)
                return;
            this.isOpen = false;
            this.#cardReveal.style.transition = `transform ${this.options.inDuration}ms ease`; //easeInOutQuad
            this.#cardReveal.style.transform = 'translateY(0)';
            setTimeout(() => {
                this.#cardReveal.style.display = 'none';
                this.#cardReveal.ariaExpanded = 'false';
                this.#activators.forEach((el) => (el.tabIndex = 0));
                this.#cardRevealClose.tabIndex = -1;
                this.el.style.overflow = this.#initialOverflow;
            }, this.options.inDuration);
            if (typeof this.options.onClose === 'function') {
                this.options.onClose.call(this);
            }
            this.#removeRevealCloseEventHandlers();
        };
        static Init() {
            if (typeof document !== 'undefined')
                // Handle initialization of static cards.
                document.addEventListener('DOMContentLoaded', () => {
                    const cards = document.querySelectorAll('.card');
                    cards.forEach((el) => {
                        if (el && el['M_Card'] == undefined)
                            this.init(el);
                    });
                });
        }
    }

    const _defaults$r = {
        duration: 200, // ms
        dist: -100, // zoom scale TODO: make this more intuitive as an option
        shift: 0, // spacing for center image
        padding: 0, // Padding between non center items
        numVisible: 5, // Number of visible items in carousel
        fullWidth: false, // Change to full width styles
        indicators: false, // Toggle indicators
        noWrap: false, // Don't wrap around and cycle through items.
        onCycleTo: null // Callback for when a new slide is cycled to.
    };
    class Carousel extends Component {
        hasMultipleSlides;
        showIndicators;
        noWrap;
        /** If the carousel is being clicked or tapped. */
        pressed;
        /** If the carousel is currently being dragged. */
        dragged;
        offset;
        target;
        images;
        itemWidth;
        itemHeight;
        dim;
        _indicators;
        count;
        xform;
        verticalDragged;
        reference;
        referenceY;
        velocity;
        frame;
        timestamp;
        ticker;
        amplitude;
        /** The index of the center carousel item. */
        center = 0;
        imageHeight;
        scrollingTimeout;
        oneTimeCallback;
        constructor(el, options) {
            super(el, options, Carousel);
            this.el['M_Carousel'] = this;
            this.options = {
                ...Carousel.defaults,
                ...options
            };
            // Setup
            this.hasMultipleSlides = this.el.querySelectorAll('.carousel-item').length > 1;
            this.showIndicators = this.options.indicators && this.hasMultipleSlides;
            this.noWrap = this.options.noWrap || !this.hasMultipleSlides;
            this.pressed = false;
            this.dragged = false;
            this.offset = this.target = 0;
            this.images = [];
            this.itemWidth = this.el.querySelector('.carousel-item').clientWidth;
            this.itemHeight = this.el.querySelector('.carousel-item').clientHeight;
            this.dim = this.itemWidth * 2 + this.options.padding || 1; // Make sure dim is non zero for divisions.
            // Full Width carousel setup
            if (this.options.fullWidth) {
                this.options.dist = 0;
                this._setCarouselHeight();
                // Offset fixed items when indicators.
                if (this.showIndicators) {
                    this.el.querySelector('.carousel-fixed-item')?.classList.add('with-indicators');
                }
            }
            // Iterate through slides
            this._indicators = document.createElement('ul');
            this._indicators.classList.add('indicators');
            this.el.querySelectorAll('.carousel-item').forEach((item, i) => {
                this.images.push(item);
                if (this.showIndicators) {
                    const indicator = document.createElement('li');
                    indicator.classList.add('indicator-item');
                    indicator.tabIndex = 0;
                    if (i === 0) {
                        indicator.classList.add('active');
                    }
                    this._indicators.appendChild(indicator);
                }
            });
            if (this.showIndicators)
                this.el.appendChild(this._indicators);
            this.count = this.images.length;
            // Cap numVisible at count
            this.options.numVisible = Math.min(this.count, this.options.numVisible);
            // Setup cross browser string
            this.xform = 'transform';
            ['webkit', 'Moz', 'O', 'ms'].every((prefix) => {
                const e = prefix + 'Transform';
                if (typeof document.body.style[e] !== 'undefined') {
                    this.xform = e;
                    return false;
                }
                return true;
            });
            this._setupEventHandlers();
            this._scroll(this.offset);
        }
        static get defaults() {
            return _defaults$r;
        }
        /**
         * Initializes instances of Carousel.
         * @param els HTML elements.
         * @param options Component options.
         */
        static init(els, options = {}) {
            return super.init(els, options, Carousel);
        }
        static getInstance(el) {
            return el['M_Carousel'];
        }
        destroy() {
            this._removeEventHandlers();
            this.el['M_Carousel'] = undefined;
        }
        _setupEventHandlers() {
            if (typeof window.ontouchstart !== 'undefined') {
                this.el.addEventListener('touchstart', this._handleCarouselTap);
                this.el.addEventListener('touchmove', this._handleCarouselDrag);
                this.el.addEventListener('touchend', this._handleCarouselRelease);
            }
            this.el.addEventListener('mousedown', this._handleCarouselTap);
            this.el.addEventListener('mousemove', this._handleCarouselDrag);
            this.el.addEventListener('mouseup', this._handleCarouselRelease);
            this.el.addEventListener('mouseleave', this._handleCarouselRelease);
            this.el.addEventListener('click', this._handleCarouselClick);
            if (this.showIndicators && this._indicators) {
                this._indicators.querySelectorAll('.indicator-item').forEach((el) => {
                    el.addEventListener('click', this._handleIndicatorClick);
                    el.addEventListener('keypress', this._handleIndicatorKeyPress);
                });
            }
            // Resize
            window.addEventListener('resize', this._handleThrottledResize);
        }
        _removeEventHandlers() {
            if (typeof window.ontouchstart !== 'undefined') {
                this.el.removeEventListener('touchstart', this._handleCarouselTap);
                this.el.removeEventListener('touchmove', this._handleCarouselDrag);
                this.el.removeEventListener('touchend', this._handleCarouselRelease);
            }
            this.el.removeEventListener('mousedown', this._handleCarouselTap);
            this.el.removeEventListener('mousemove', this._handleCarouselDrag);
            this.el.removeEventListener('mouseup', this._handleCarouselRelease);
            this.el.removeEventListener('mouseleave', this._handleCarouselRelease);
            this.el.removeEventListener('click', this._handleCarouselClick);
            if (this.showIndicators && this._indicators) {
                this._indicators.querySelectorAll('.indicator-item').forEach((el) => {
                    el.removeEventListener('click', this._handleIndicatorClick);
                });
            }
            window.removeEventListener('resize', this._handleThrottledResize);
        }
        _handleThrottledResize = () => Utils.throttle(this._handleResize, 200, null).bind(this);
        _handleCarouselTap = (e) => {
            // Fixes firefox draggable image bug
            if (e.type === 'mousedown' && e.target.tagName === 'IMG') {
                e.preventDefault();
            }
            this.pressed = true;
            this.dragged = false;
            this.verticalDragged = false;
            this.reference = this._xpos(e);
            this.referenceY = this._ypos(e);
            this.velocity = this.amplitude = 0;
            this.frame = this.offset;
            this.timestamp = Date.now();
            clearInterval(this.ticker);
            this.ticker = setInterval(this._track, 100);
        };
        _handleCarouselDrag = (e) => {
            let x, y, delta, deltaY;
            if (this.pressed) {
                x = this._xpos(e);
                y = this._ypos(e);
                delta = this.reference - x;
                deltaY = Math.abs(this.referenceY - y);
                if (deltaY < 30 && !this.verticalDragged) {
                    // If vertical scrolling don't allow dragging.
                    if (delta > 2 || delta < -2) {
                        this.dragged = true;
                        this.reference = x;
                        this._scroll(this.offset + delta);
                    }
                }
                else if (this.dragged) {
                    // If dragging don't allow vertical scroll.
                    e.preventDefault();
                    e.stopPropagation();
                    return false;
                }
                else {
                    // Vertical scrolling.
                    this.verticalDragged = true;
                }
            }
            if (this.dragged) {
                // If dragging don't allow vertical scroll.
                e.preventDefault();
                e.stopPropagation();
                return false;
            }
        };
        _handleCarouselRelease = (e) => {
            if (this.pressed) {
                this.pressed = false;
            }
            else {
                return;
            }
            clearInterval(this.ticker);
            this.target = this.offset;
            if (this.velocity > 10 || this.velocity < -10) {
                this.amplitude = 0.9 * this.velocity;
                this.target = this.offset + this.amplitude;
            }
            this.target = Math.round(this.target / this.dim) * this.dim;
            // No wrap of items.
            if (this.noWrap) {
                if (this.target >= this.dim * (this.count - 1)) {
                    this.target = this.dim * (this.count - 1);
                }
                else if (this.target < 0) {
                    this.target = 0;
                }
            }
            this.amplitude = this.target - this.offset;
            this.timestamp = Date.now();
            requestAnimationFrame(this._autoScroll);
            if (this.dragged) {
                e.preventDefault();
                e.stopPropagation();
            }
            return false;
        };
        _handleCarouselClick = (e) => {
            // Disable clicks if carousel was dragged.
            if (this.dragged) {
                e.preventDefault();
                e.stopPropagation();
                return false;
            }
            else if (!this.options.fullWidth) {
                const clickedElem = e.target.closest('.carousel-item');
                if (!clickedElem)
                    return;
                const clickedIndex = [...clickedElem.parentNode.children].indexOf(clickedElem);
                const diff = this._wrap(this.center) - clickedIndex;
                // Disable clicks if carousel was shifted by click
                if (diff !== 0) {
                    e.preventDefault();
                    e.stopPropagation();
                }
                // fixes https://github.com/materializecss/materialize/issues/180
                if (clickedIndex < 0) {
                    // relative X position > center of carousel = clicked at the right part of the carousel
                    if (e.clientX - e.target.getBoundingClientRect().left >
                        this.el.clientWidth / 2) {
                        this.next();
                    }
                    else {
                        this.prev();
                    }
                }
                else {
                    this._cycleTo(clickedIndex);
                }
            }
        };
        _handleIndicatorClick = (e) => {
            e.stopPropagation();
            this._handleIndicatorInteraction(e);
        };
        _handleIndicatorKeyPress = (e) => {
            e.stopPropagation();
            if (Utils.keys.ENTER.includes(e.key)) {
                this._handleIndicatorInteraction(e);
            }
        };
        _handleIndicatorInteraction = (e) => {
            const indicator = e.target.closest('.indicator-item');
            if (indicator) {
                const index = [...indicator.parentNode.children].indexOf(indicator);
                this._cycleTo(index);
            }
        };
        _handleResize = () => {
            if (this.options.fullWidth) {
                this.itemWidth = this.el.querySelector('.carousel-item').clientWidth;
                this.imageHeight = this.el.querySelector('.carousel-item.active').clientHeight;
                this.dim = this.itemWidth * 2 + this.options.padding;
                this.offset = this.center * 2 * this.itemWidth;
                this.target = this.offset;
                this._setCarouselHeight(true);
            }
            else {
                this._scroll();
            }
        };
        _setCarouselHeight(imageOnly = false) {
            const firstSlide = this.el.querySelector('.carousel-item.active')
                ? this.el.querySelector('.carousel-item.active')
                : this.el.querySelector('.carousel-item');
            const firstImage = firstSlide.querySelector('img');
            if (firstImage) {
                if (firstImage.complete) {
                    // If image won't trigger the load event
                    const imageHeight = firstImage.clientHeight;
                    if (imageHeight > 0) {
                        this.el.style.height = imageHeight + 'px';
                    }
                    else {
                        // If image still has no height, use the natural dimensions to calculate
                        const naturalWidth = firstImage.naturalWidth;
                        const naturalHeight = firstImage.naturalHeight;
                        const adjustedHeight = (this.el.clientWidth / naturalWidth) * naturalHeight;
                        this.el.style.height = adjustedHeight + 'px';
                    }
                }
                else {
                    // Get height when image is loaded normally
                    firstImage.addEventListener('load', () => {
                        this.el.style.height = firstImage.offsetHeight + 'px';
                    });
                }
            }
            else if (!imageOnly) {
                const slideHeight = firstSlide.clientHeight;
                this.el.style.height = slideHeight + 'px';
            }
        }
        _xpos(e) {
            // touch event
            if (e.type.startsWith('touch') && e.targetTouches.length >= 1) {
                return e.targetTouches[0].clientX;
            }
            // mouse event
            return e.clientX;
        }
        _ypos(e) {
            // touch event
            if (e.type.startsWith('touch') && e.targetTouches.length >= 1) {
                return e.targetTouches[0].clientY;
            }
            // mouse event
            return e.clientY;
        }
        _wrap(x) {
            return x >= this.count ? x % this.count : x < 0 ? this._wrap(this.count + (x % this.count)) : x;
        }
        _track = () => {
            const now = Date.now(), elapsed = now - this.timestamp, delta = this.offset - this.frame, v = (1000 * delta) / (1 + elapsed);
            // now = Date.now();
            // elapsed = now - this.timestamp;
            this.timestamp = now;
            // delta = this.offset - this.frame;
            this.frame = this.offset;
            // v = (1000 * delta) / (1 + elapsed);
            this.velocity = 0.8 * v + 0.2 * this.velocity;
        };
        _autoScroll = () => {
            let elapsed, delta;
            if (this.amplitude) {
                elapsed = Date.now() - this.timestamp;
                delta = this.amplitude * Math.exp(-elapsed / this.options.duration);
                if (delta > 2 || delta < -2) {
                    this._scroll(this.target - delta);
                    requestAnimationFrame(this._autoScroll);
                }
                else {
                    this._scroll(this.target);
                }
            }
        };
        _scroll(x = 0) {
            // Track scrolling state
            if (!this.el.classList.contains('scrolling')) {
                this.el.classList.add('scrolling');
            }
            if (this.scrollingTimeout != null) {
                clearTimeout(this.scrollingTimeout);
            }
            this.scrollingTimeout = setTimeout(() => {
                this.el.classList.remove('scrolling');
            }, this.options.duration);
            // Save last center before updating the center for onCycleTo callback
            const lastCenter = this.center;
            // Start actual scroll
            this.offset = typeof x === 'number' ? x : this.offset;
            this.center = Math.floor((this.offset + this.dim / 2) / this.dim);
            const half = this.count >> 1, delta = this.offset - this.center * this.dim, dir = delta < 0 ? 1 : -1, tween = (-dir * delta * 2) / this.dim;
            let i, el, alignment, zTranslation, tweenedOpacity, centerTweenedOpacity;
            const numVisibleOffset = 1 / this.options.numVisible;
            // delta = this.offset - this.center * this.dim;
            // dir = delta < 0 ? 1 : -1;
            // tween = (-dir * delta * 2) / this.dim;
            // half = this.count >> 1;
            if (this.options.fullWidth) {
                alignment = 'translateX(0)';
                centerTweenedOpacity = 1;
            }
            else {
                alignment = 'translateX(' + (this.el.clientWidth - this.itemWidth) / 2 + 'px) ';
                alignment += 'translateY(' + (this.el.clientHeight - this.itemHeight) / 2 + 'px)';
                centerTweenedOpacity = 1 - numVisibleOffset * tween;
            }
            // Set indicator active
            if (this.showIndicators) {
                const diff = this.center % this.count;
                const activeIndicator = this._indicators.querySelector('.indicator-item.active');
                const activeIndicatorIndex = [...activeIndicator.parentNode.children].indexOf(activeIndicator);
                if (activeIndicatorIndex !== diff) {
                    activeIndicator.classList.remove('active');
                    const pos = diff < 0 ? this.count + diff : diff;
                    this._indicators.querySelectorAll('.indicator-item')[pos].classList.add('active');
                }
            }
            // center
            // Don't show wrapped items.
            if (!this.noWrap || (this.center >= 0 && this.center < this.count)) {
                el = this.images[this._wrap(this.center)];
                // Add active class to center item.
                if (!el.classList.contains('active')) {
                    this.el.querySelector('.carousel-item').classList.remove('active');
                    el.classList.add('active');
                }
                const transformString = `${alignment} translateX(${-delta / 2}px) translateX(${dir * this.options.shift * tween * i}px) translateZ(${this.options.dist * tween}px)`;
                this._updateItemStyle(el, centerTweenedOpacity, 0, transformString);
            }
            for (i = 1; i <= half; ++i) {
                // right side
                if (this.options.fullWidth) {
                    zTranslation = this.options.dist;
                    tweenedOpacity = i === half && delta < 0 ? 1 - tween : 1;
                }
                else {
                    zTranslation = this.options.dist * (i * 2 + tween * dir);
                    tweenedOpacity = 1 - numVisibleOffset * (i * 2 + tween * dir);
                }
                // Don't show wrapped items.
                if (!this.noWrap || this.center + i < this.count) {
                    el = this.images[this._wrap(this.center + i)];
                    const transformString = `${alignment} translateX(${this.options.shift + (this.dim * i - delta) / 2}px) translateZ(${zTranslation}px)`;
                    this._updateItemStyle(el, tweenedOpacity, -i, transformString);
                }
                // left side
                if (this.options.fullWidth) {
                    zTranslation = this.options.dist;
                    tweenedOpacity = i === half && delta > 0 ? 1 - tween : 1;
                }
                else {
                    zTranslation = this.options.dist * (i * 2 - tween * dir);
                    tweenedOpacity = 1 - numVisibleOffset * (i * 2 - tween * dir);
                }
                // Don't show wrapped items.
                if (!this.noWrap || this.center - i >= 0) {
                    el = this.images[this._wrap(this.center - i)];
                    const transformString = `${alignment} translateX(${-this.options.shift + (-this.dim * i - delta) / 2}px) translateZ(${zTranslation}px)`;
                    this._updateItemStyle(el, tweenedOpacity, -i, transformString);
                }
            }
            // center
            // Don't show wrapped items.
            if (!this.noWrap || (this.center >= 0 && this.center < this.count)) {
                el = this.images[this._wrap(this.center)];
                const transformString = `${alignment} translateX(${-delta / 2}px) translateX(${dir * this.options.shift * tween}px) translateZ(${this.options.dist * tween}px)`;
                this._updateItemStyle(el, centerTweenedOpacity, 0, transformString);
            }
            // onCycleTo callback
            const _currItem = this.el.querySelectorAll('.carousel-item')[this._wrap(this.center)];
            if (lastCenter !== this.center && typeof this.options.onCycleTo === 'function') {
                this.options.onCycleTo.call(this, _currItem, this.dragged);
            }
            // One time callback
            if (typeof this.oneTimeCallback === 'function') {
                this.oneTimeCallback.call(this, _currItem, this.dragged);
                this.oneTimeCallback = null;
            }
        }
        _updateItemStyle(el, opacity, zIndex, transform) {
            el.style[this.xform] = transform;
            el.style.zIndex = zIndex.toString();
            el.style.opacity = opacity.toString();
            el.style.visibility = 'visible';
        }
        _cycleTo(n, callback = null) {
            let diff = (this.center % this.count) - n;
            // Account for wraparound.
            if (!this.noWrap) {
                if (diff < 0) {
                    if (Math.abs(diff + this.count) < Math.abs(diff)) {
                        diff += this.count;
                    }
                }
                else if (diff > 0) {
                    if (Math.abs(diff - this.count) < diff) {
                        diff -= this.count;
                    }
                }
            }
            this.target = this.dim * Math.round(this.offset / this.dim);
            // Next
            if (diff < 0) {
                this.target += this.dim * Math.abs(diff);
            } // Prev
            else if (diff > 0) {
                this.target -= this.dim * diff;
            }
            // Set one time callback
            if (typeof callback === 'function') {
                this.oneTimeCallback = callback;
            }
            // Scroll
            if (this.offset !== this.target) {
                this.amplitude = this.target - this.offset;
                this.timestamp = Date.now();
                requestAnimationFrame(this._autoScroll);
            }
        }
        /**
         * Move carousel to next slide or go forward a given amount of slides.
         * @param n How many times the carousel slides.
         */
        next(n = 1) {
            if (n === undefined || isNaN(n)) {
                n = 1;
            }
            let index = this.center + n;
            if (index >= this.count || index < 0) {
                if (this.noWrap)
                    return;
                index = this._wrap(index);
            }
            this._cycleTo(index);
        }
        /**
         * Move carousel to previous slide or go back a given amount of slides.
         * @param n How many times the carousel slides.
         */
        prev(n = 1) {
            if (n === undefined || isNaN(n)) {
                n = 1;
            }
            let index = this.center - n;
            if (index >= this.count || index < 0) {
                if (this.noWrap)
                    return;
                index = this._wrap(index);
            }
            this._cycleTo(index);
        }
        /**
         * Move carousel to nth slide.
         * @param n Index of slide.
         * @param callback "onCycleTo" optional callback.
         */
        set(n, callback) {
            if (n === undefined || isNaN(n)) {
                n = 0;
            }
            if (n > this.count || n < 0) {
                if (this.noWrap)
                    return;
                n = this._wrap(n);
            }
            this._cycleTo(n, callback);
        }
    }

    var _a;
    const _defaults$q = {
        data: [],
        placeholder: '',
        secondaryPlaceholder: '',
        closeIconClass: 'material-icons',
        autocompleteOptions: {},
        autocompleteOnly: false,
        limit: Infinity,
        allowUserInput: false,
        onChipAdd: null,
        onChipSelect: null,
        onChipDelete: null
    };
    function gGetIndex(el) {
        return [...el.parentNode.children].indexOf(el);
    }
    class Chips extends Component {
        /** Array of the current chips data. */
        chipsData;
        /** If the chips has autocomplete enabled. */
        hasAutocomplete;
        /** Autocomplete instance, if any. */
        autocomplete;
        #input;
        #label;
        #chips;
        static #keydown;
        #selectedChip;
        constructor(el, options) {
            super(el, options, _a);
            this.el['M_Chips'] = this;
            this.options = {
                ..._a.defaults,
                ...options
            };
            this.el.classList.add('chips');
            this.chipsData = [];
            this.#chips = [];
            // Render initial chips
            if (this.options.data.length) {
                this.chipsData = this.options.data;
                this.#renderChips();
            }
            // Render input element, setup event handlers
            if (this.options.allowUserInput) {
                this.#setupLabel();
                this.el.classList.add('input-field');
                this.#setupInput();
                this.#setupEventHandlers();
                // move input to end
                this.el.append(this.#input);
            }
        }
        static get defaults() {
            return _defaults$q;
        }
        /**
         * Initializes instances of Chips.
         * @param els HTML elements.
         * @param options Component options.
         */
        static init(els, options = {}) {
            return super.init(els, options, _a);
        }
        static getInstance(el) {
            return el['M_Chips'];
        }
        getData() {
            return this.chipsData;
        }
        destroy() {
            if (this.options.allowUserInput)
                this.#removeEventHandlers();
            this.#chips.forEach((c) => c.remove());
            this.#chips = [];
            this.el['M_Chips'] = undefined;
        }
        #setupEventHandlers() {
            this.el.addEventListener('click', this.#handleChipClick);
            // @todo why do we need this as document event listener, shouldn't we apply it to the element wrapper itself?
            document.addEventListener('keydown', _a.#handleChipsKeydown);
            document.addEventListener('keyup', _a.#handleChipsKeyup);
            this.el.addEventListener('blur', _a.#handleChipsBlur, true);
            this.#input.addEventListener('focus', this.#handleInputFocus);
            this.#input.addEventListener('blur', this.#handleInputBlur);
            this.#input.addEventListener('keydown', this.#handleInputKeydown);
        }
        #removeEventHandlers() {
            this.el.removeEventListener('click', this.#handleChipClick);
            document.removeEventListener('keydown', _a.#handleChipsKeydown);
            document.removeEventListener('keyup', _a.#handleChipsKeyup);
            this.el.removeEventListener('blur', _a.#handleChipsBlur, true);
            this.#input.removeEventListener('focus', this.#handleInputFocus);
            this.#input.removeEventListener('blur', this.#handleInputBlur);
            this.#input.removeEventListener('keydown', this.#handleInputKeydown);
        }
        #handleChipClick = (e) => {
            const _chip = e.target.closest('.chip');
            const clickedClose = e.target.classList.contains('close');
            if (_chip) {
                const index = [..._chip.parentNode.children].indexOf(_chip);
                if (clickedClose) {
                    this.deleteChip(index);
                    this.#input.focus();
                }
                else {
                    this.selectChip(index);
                }
                // Default handle click to focus on input
            }
            else {
                this.#input.focus();
            }
        };
        static #handleChipsKeydown(e) {
            _a.#keydown = true;
            const chips = e.target.closest('.chips');
            const chipsKeydown = e.target && chips;
            // Don't handle keydown inputs on input and textarea
            const tag = e.target.tagName;
            if (tag === 'INPUT' || tag === 'TEXTAREA' || !chipsKeydown)
                return;
            const currChips = chips['M_Chips'];
            if (Utils.keys.BACKSPACE.includes(e.key) || Utils.keys.DELETE.includes(e.key)) {
                e.preventDefault();
                let selectIndex = currChips.chipsData.length;
                if (currChips.#selectedChip) {
                    const index = gGetIndex(currChips.#selectedChip);
                    currChips.deleteChip(index);
                    currChips.#selectedChip = null;
                    // Make sure selectIndex doesn't go negative
                    selectIndex = Math.max(index - 1, 0);
                }
                if (currChips.chipsData.length)
                    currChips.selectChip(selectIndex);
                else
                    currChips.#input.focus();
            }
            else if (Utils.keys.ARROW_LEFT.includes(e.key)) {
                if (currChips.#selectedChip) {
                    const selectIndex = gGetIndex(currChips.#selectedChip) - 1;
                    if (selectIndex < 0)
                        return;
                    currChips.selectChip(selectIndex);
                }
            }
            else if (Utils.keys.ARROW_RIGHT.includes(e.key)) {
                if (currChips.#selectedChip) {
                    const selectIndex = gGetIndex(currChips.#selectedChip) + 1;
                    if (selectIndex >= currChips.chipsData.length)
                        currChips.#input.focus();
                    else
                        currChips.selectChip(selectIndex);
                }
            }
        }
        static #handleChipsKeyup() {
            _a.#keydown = false;
        }
        static #handleChipsBlur(e) {
            if (!_a.#keydown && document.hidden) {
                const chips = e.target.closest('.chips');
                const currChips = chips['M_Chips'];
                currChips.#selectedChip = null;
            }
        }
        #handleInputFocus = () => {
            this.el.classList.add('focus');
        };
        #handleInputBlur = () => {
            this.el.classList.remove('focus');
        };
        #handleInputKeydown = (e) => {
            _a.#keydown = true;
            if (Utils.keys.ENTER.includes(e.key)) {
                // Override enter if autocompleting.
                if (this.hasAutocomplete && this.autocomplete && this.autocomplete.isOpen) {
                    return;
                }
                e.preventDefault();
                if (!this.hasAutocomplete || (this.hasAutocomplete && !this.options.autocompleteOnly)) {
                    this.addChip({ id: this.#input.value });
                }
                this.#input.value = '';
            }
            else if ((Utils.keys.BACKSPACE.includes(e.key) || Utils.keys.ARROW_LEFT.includes(e.key)) &&
                this.#input.value === '' &&
                this.chipsData.length) {
                e.preventDefault();
                this.selectChip(this.chipsData.length - 1);
            }
        };
        #renderChip(chip) {
            if (!chip.id)
                return;
            const renderedChip = document.createElement('li');
            renderedChip.classList.add('chip');
            renderedChip.innerText = chip.text || chip.id;
            // attach image if needed
            if (chip.image) {
                const img = document.createElement('img');
                img.setAttribute('src', chip.image);
                renderedChip.insertBefore(img, renderedChip.firstChild);
            }
            if (this.options.allowUserInput) {
                const closeButton = document.createElement('button');
                closeButton.classList.add(this.options.closeIconClass, 'close');
                closeButton.innerText = 'close';
                renderedChip.appendChild(closeButton);
            }
            return renderedChip;
        }
        #renderChips() {
            this.#chips = []; //.remove();
            for (let i = 0; i < this.chipsData.length; i++) {
                const chipElem = this.#renderChip(this.chipsData[i]);
                this.el.appendChild(chipElem);
                this.#chips.push(chipElem);
            }
        }
        #setupAutocomplete() {
            this.options.autocompleteOptions.onAutocomplete = (items) => {
                if (items.length > 0)
                    this.addChip({
                        id: items[0].id,
                        text: items[0].text,
                        image: items[0].image
                    });
                this.#input.value = '';
                this.#input.focus();
            };
            this.autocomplete = Autocomplete.init(this.#input, this.options.autocompleteOptions);
        }
        #setupInput() {
            this.#input = this.el.querySelector('input');
            if (!this.#input) {
                this.#input = document.createElement('input');
                this.el.append(this.#input);
            }
            this.#input.classList.add('input');
            this.hasAutocomplete = Object.keys(this.options.autocompleteOptions).length > 0;
            // Setup autocomplete if needed
            if (this.hasAutocomplete)
                this.#setupAutocomplete();
            this.#setPlaceholder();
            // Set input id
            if (!this.#input.getAttribute('id'))
                this.#input.setAttribute('id', Utils.guid());
        }
        #setupLabel() {
            this.#label = this.el.querySelector('label');
            if (this.#label)
                this.#label.setAttribute('for', this.#input.getAttribute('id'));
        }
        #setPlaceholder() {
            if (this.chipsData !== undefined && !this.chipsData.length && this.options.placeholder) {
                this.#input.placeholder = this.options.placeholder;
            }
            else if ((this.chipsData === undefined || !!this.chipsData.length) &&
                this.options.secondaryPlaceholder) {
                this.#input.placeholder = this.options.secondaryPlaceholder;
            }
        }
        #isValidAndNotExist(chip) {
            const isValid = !!chip.id;
            const doesNotExist = !this.chipsData.some((item) => item.id == chip.id);
            return isValid && doesNotExist;
        }
        /**
         * Add chip to input.
         * @param chip Chip data object
         */
        addChip(chip) {
            if (!this.#isValidAndNotExist(chip) || this.chipsData.length >= this.options.limit)
                return;
            const renderedChip = this.#renderChip(chip);
            this.#chips.push(renderedChip);
            this.chipsData.push(chip);
            //$(this._input).before(renderedChip);
            this.#input.before(renderedChip);
            this.#setPlaceholder();
            // fire chipAdd callback
            if (typeof this.options.onChipAdd === 'function') {
                this.options.onChipAdd(this.el, renderedChip);
            }
        }
        /**
         * Delete nth chip.
         * @param chipIndex  Index of chip
         */
        deleteChip(chipIndex) {
            const chip = this.#chips[chipIndex];
            this.#chips[chipIndex].remove();
            this.#chips.splice(chipIndex, 1);
            this.chipsData.splice(chipIndex, 1);
            this.#setPlaceholder();
            // fire chipDelete callback
            if (typeof this.options.onChipDelete === 'function') {
                this.options.onChipDelete(this.el, chip);
            }
        }
        /**
         * Select nth chip.
         * @param chipIndex Index of chip
         */
        selectChip(chipIndex) {
            const chip = this.#chips[chipIndex];
            this.#selectedChip = chip;
            chip.focus();
            // fire chipSelect callback
            if (typeof this.options.onChipSelect === 'function') {
                this.options.onChipSelect(this.el, chip);
            }
        }
        static Init() {
            if (typeof document !== 'undefined')
                // Handle removal of static chips.
                document.addEventListener('DOMContentLoaded', () => {
                    const chips = document.querySelectorAll('.chips');
                    chips.forEach((el) => {
                        // if (el && (el['M_Chips == undefined) return;
                        el.addEventListener('click', (e) => {
                            if (e.target.classList.contains('close')) {
                                const chip = e.target.closest('.chip');
                                if (chip)
                                    chip.remove();
                            }
                        });
                    });
                });
        }
        static {
            this.#keydown = false;
        }
    }
    _a = Chips;

    const _defaults$p = {
        accordion: true,
        onOpenStart: null,
        onOpenEnd: null,
        onCloseStart: null,
        onCloseEnd: null,
        inDuration: 300,
        outDuration: 300
    };
    class Collapsible extends Component {
        _headers;
        constructor(el, options) {
            super(el, options, Collapsible);
            this.el['M_Collapsible'] = this;
            this.options = {
                ...Collapsible.defaults,
                ...options
            };
            // Setup tab indices
            this._headers = Array.from(this.el.querySelectorAll('li > .collapsible-header'));
            this._headers.forEach((el) => (el.tabIndex = 0));
            this._setupEventHandlers();
            // Open active
            const activeBodies = Array.from(this.el.querySelectorAll('li.active > .collapsible-body'));
            if (this.options.accordion) {
                if (activeBodies.length > 0) {
                    // Accordion => open first active only
                    this._setExpanded(activeBodies[0]);
                }
            }
            else {
                // Expandables => all active
                activeBodies.forEach((el) => this._setExpanded(el));
            }
        }
        static get defaults() {
            return _defaults$p;
        }
        /**
         * Initializes instances of Collapsible.
         * @param els HTML elements.
         * @param options Component options.
         */
        static init(els, options = {}) {
            return super.init(els, options, Collapsible);
        }
        static getInstance(el) {
            return el['M_Collapsible'];
        }
        destroy() {
            this._removeEventHandlers();
            this.el['M_Collapsible'] = undefined;
        }
        _setupEventHandlers() {
            this.el.addEventListener('click', this._handleCollapsibleClick);
            this._headers.forEach((header) => header.addEventListener('keydown', this._handleCollapsibleKeydown));
        }
        _removeEventHandlers() {
            this.el.removeEventListener('click', this._handleCollapsibleClick);
            this._headers.forEach((header) => header.removeEventListener('keydown', this._handleCollapsibleKeydown));
        }
        _handleCollapsibleClick = (e) => {
            const header = e.target.closest('.collapsible-header');
            if (e.target && header) {
                const collapsible = header.closest('.collapsible');
                if (collapsible !== this.el)
                    return;
                const li = header.closest('li');
                const isActive = li.classList.contains('active');
                const index = [...li.parentNode.children].indexOf(li);
                if (isActive)
                    this.close(index);
                else
                    this.open(index);
            }
        };
        _handleCollapsibleKeydown = (e) => {
            if (Utils.keys.ENTER.includes(e.key)) {
                this._handleCollapsibleClick(e);
            }
        };
        _setExpanded(li) {
            li.style.maxHeight = li.scrollHeight + 'px';
        }
        _animateIn(index) {
            const li = this.el.children[index];
            if (!li)
                return;
            const body = li.querySelector('.collapsible-body');
            const duration = this.options.inDuration; // easeInOutCubic
            body.style.transition = `max-height ${duration}ms ease-out`;
            this._setExpanded(body);
            setTimeout(() => {
                if (typeof this.options.onOpenEnd === 'function') {
                    this.options.onOpenEnd.call(this, li);
                }
            }, duration);
        }
        _animateOut(index) {
            const li = this.el.children[index];
            if (!li)
                return;
            const body = li.querySelector('.collapsible-body');
            const duration = this.options.outDuration; // easeInOutCubic
            body.style.transition = `max-height ${duration}ms ease-out`;
            body.style.maxHeight = '0';
            setTimeout(() => {
                if (typeof this.options.onCloseEnd === 'function') {
                    this.options.onCloseEnd.call(this, li);
                }
            }, duration);
        }
        /**
         * Open collapsible section.
         * @param n Nth section to open.
         */
        open = (index) => {
            const listItems = Array.from(this.el.children).filter((c) => c.tagName === 'LI');
            const li = listItems[index];
            if (li && !li.classList.contains('active')) {
                // onOpenStart callback
                if (typeof this.options.onOpenStart === 'function') {
                    this.options.onOpenStart.call(this, li);
                }
                // Handle accordion behavior
                if (this.options.accordion) {
                    const activeLis = listItems.filter((li) => li.classList.contains('active'));
                    activeLis.forEach((activeLi) => {
                        const index = listItems.indexOf(activeLi);
                        this.close(index);
                    });
                }
                // Animate in
                li.classList.add('active');
                this._animateIn(index);
            }
        };
        /**
         * Close collapsible section.
         * @param n Nth section to close.
         */
        close = (index) => {
            const li = Array.from(this.el.children).filter((c) => c.tagName === 'LI')[index];
            if (li && li.classList.contains('active')) {
                // onCloseStart callback
                if (typeof this.options.onCloseStart === 'function') {
                    this.options.onCloseStart.call(this, li);
                }
                // Animate out
                li.classList.remove('active');
                this._animateOut(index);
            }
        };
    }

    const _defaults$o = {
        classes: '',
        dropdownOptions: {}
    };
    class FormSelect extends Component {
        /** If this is a multiple select. */
        isMultiple;
        /**
         * Label associated with the current select element.
         * Is "null", if not detected.
         */
        labelEl;
        /** Dropdown UL element. */
        dropdownOptions;
        /** Text input that shows current selected option. */
        input;
        /** Instance of the dropdown plugin for this select. */
        dropdown;
        /** The select wrapper element. */
        wrapper;
        selectOptions;
        _values;
        nativeTabIndex;
        constructor(el, options) {
            super(el, options, FormSelect);
            if (this.el.classList.contains('browser-default'))
                return;
            this.el['M_FormSelect'] = this;
            this.options = {
                ...FormSelect.defaults,
                ...options
            };
            this.isMultiple = this.el.multiple;
            this.nativeTabIndex = this.el.tabIndex ?? -1;
            this.el.tabIndex = -1;
            this._values = [];
            this._setupDropdown();
            this._setupEventHandlers();
        }
        static get defaults() {
            return _defaults$o;
        }
        /**
         * Initializes instances of FormSelect.
         * @param els HTML elements.
         * @param options Component options.
         */
        static init(els, options = {}) {
            return super.init(els, options, FormSelect);
        }
        static getInstance(el) {
            return el['M_FormSelect'];
        }
        destroy() {
            this._removeEventHandlers();
            this._removeDropdown();
            this.el['M_FormSelect'] = undefined;
        }
        _setupEventHandlers() {
            this.dropdownOptions.querySelectorAll('li:not(.optgroup)').forEach((el) => {
                el.addEventListener('click', this._handleOptionClick);
                el.addEventListener('keydown', (e) => {
                    if (e.key === ' ' || e.key === 'Enter')
                        this._handleOptionClick(e);
                });
            });
            this.el.addEventListener('change', this._handleSelectChange);
            this.input.addEventListener('click', this._handleInputClick);
        }
        _removeEventHandlers() {
            this.dropdownOptions.querySelectorAll('li:not(.optgroup)').forEach((el) => {
                el.removeEventListener('click', this._handleOptionClick);
            });
            this.el.removeEventListener('change', this._handleSelectChange);
            this.input.removeEventListener('click', this._handleInputClick);
        }
        _handleSelectChange = () => {
            this._setValueToInput();
        };
        _handleOptionClick = (e) => {
            e.preventDefault();
            const virtualOption = e.target.closest('li');
            this._selectOptionElement(virtualOption);
            e.stopPropagation();
        };
        _arraysEqual(a, b) {
            if (a === b)
                return true;
            if (a == null || b == null)
                return false;
            if (a.length !== b.length)
                return false;
            for (let i = 0; i < a.length; ++i)
                if (a[i] !== b[i])
                    return false;
            return true;
        }
        _selectOptionElement(virtualOption) {
            if (!virtualOption.classList.contains('disabled') &&
                !virtualOption.classList.contains('optgroup')) {
                const value = this._values.find((value) => value.optionEl === virtualOption);
                const previousSelectedValues = this.getSelectedValues();
                if (this.isMultiple) {
                    // Multi-Select
                    this._toggleEntryFromArray(value);
                }
                else {
                    // Single-Select
                    this._deselectAll();
                    this._selectValue(value);
                }
                // Refresh Input-Text
                this._setValueToInput();
                // Trigger Change-Event only when data is different
                const actualSelectedValues = this.getSelectedValues();
                const selectionHasChanged = !this._arraysEqual(previousSelectedValues, actualSelectedValues);
                if (selectionHasChanged)
                    this.el.dispatchEvent(new Event('change', { bubbles: true, cancelable: true, composed: true })); // trigger('change');
            }
            if (!this.isMultiple)
                this.dropdown.close();
        }
        _handleInputClick = () => {
            if (this.dropdown && this.dropdown.isOpen) {
                this._setValueToInput();
                this._setSelectedStates();
            }
        };
        _setupDropdown() {
            this.labelEl = document.querySelector('[for="' + this.el.id + '"]');
            this.wrapper = document.createElement('div');
            this.wrapper.classList.add('select-wrapper', 'input-field');
            if (this.options.classes.length > 0) {
                this.wrapper.classList.add(...this.options.classes.split(' '));
            }
            this.el.before(this.wrapper);
            // Move actual select element into overflow hidden wrapper
            const hiddenDiv = document.createElement('div');
            hiddenDiv.classList.add('hide-select');
            this.wrapper.append(hiddenDiv);
            hiddenDiv.appendChild(this.el);
            if (this.el.disabled)
                this.wrapper.classList.add('disabled');
            this.selectOptions = (Array.from(this.el.children).filter((el) => ['OPTION', 'OPTGROUP'].includes(el.tagName)));
            // Create dropdown
            this.dropdownOptions = document.createElement('ul');
            this.dropdownOptions.id = `select-options-${Utils.guid()}`;
            this.dropdownOptions.setAttribute('popover', 'auto');
            this.dropdownOptions.classList.add('dropdown-content', 'select-dropdown');
            this.dropdownOptions.setAttribute('role', 'listbox');
            this.dropdownOptions.ariaMultiSelectable = this.isMultiple.toString();
            if (this.isMultiple)
                this.dropdownOptions.classList.add('multiple-select-dropdown');
            // Create dropdown structure
            if (this.selectOptions.length > 0) {
                this.selectOptions.forEach((realOption) => {
                    if (realOption.tagName === 'OPTION') {
                        // Option
                        const virtualOption = this._createAndAppendOptionWithIcon(realOption, this.isMultiple ? 'multiple' : undefined);
                        this._addOptionToValues(realOption, virtualOption);
                    }
                    else if (realOption.tagName === 'OPTGROUP') {
                        // Optgroup
                        const groupId = 'opt-group-' + Utils.guid();
                        const groupParent = document.createElement('li');
                        groupParent.classList.add('optgroup');
                        groupParent.tabIndex = -1;
                        groupParent.setAttribute('role', 'group');
                        groupParent.setAttribute('aria-labelledby', groupId);
                        groupParent.innerHTML = `<span id="${groupId}" role="presentation">${realOption.getAttribute('label')}</span>`;
                        this.dropdownOptions.append(groupParent);
                        const groupChildren = [];
                        const selectOptions = (Array.from(realOption.children).filter((el) => el.tagName === 'OPTION'));
                        selectOptions.forEach((realOption) => {
                            const virtualOption = this._createAndAppendOptionWithIcon(realOption, 'optgroup-option');
                            const childId = 'opt-child-' + Utils.guid();
                            virtualOption.id = childId;
                            groupChildren.push(childId);
                            this._addOptionToValues(realOption, virtualOption);
                        });
                        groupParent.setAttribute('aria-owns', groupChildren.join(' '));
                    }
                });
            }
            this.wrapper.append(this.dropdownOptions);
            // Add input dropdown
            this.input = document.createElement('input');
            this.input.id = 'm_select-input-' + Utils.guid();
            this.input.classList.add('select-dropdown', 'dropdown-trigger', 'no-autoinit');
            this.input.type = 'text';
            this.input.readOnly = true;
            this.input.setAttribute('data-target', this.dropdownOptions.id);
            this.input.ariaReadOnly = 'true';
            this.input.ariaRequired = this.el.hasAttribute('required').toString(); //setAttribute("aria-required", this.el.hasAttribute("required"));
            if (this.el.disabled)
                this.input.disabled = true; // 'true');
            this.input.setAttribute('tabindex', this.nativeTabIndex.toString());
            const attrs = this.el.attributes;
            for (let i = 0; i < attrs.length; ++i) {
                const attr = attrs[i];
                if (attr.name.startsWith('aria-'))
                    this.input.setAttribute(attr.name, attr.value);
            }
            // Adds aria-attributes to input element
            this.input.setAttribute('role', 'combobox');
            this.input.ariaExpanded = 'false';
            this.input.setAttribute('aria-owns', this.dropdownOptions.id);
            this.input.setAttribute('aria-controls', this.dropdownOptions.id);
            this.input.placeholder = ' ';
            this.wrapper.prepend(this.input);
            this._setValueToInput();
            // Add caret
            const dropdownIcon = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); //document.createElement('svg')
            dropdownIcon.classList.add('caret');
            dropdownIcon.setAttribute('height', '24');
            dropdownIcon.setAttribute('width', '24');
            dropdownIcon.setAttribute('viewBox', '0 0 24 24');
            dropdownIcon.ariaHidden = 'true';
            dropdownIcon.innerHTML = `<path d="M7 10l5 5 5-5z"/><path d="M0 0h24v24H0z" fill="none"/>`;
            this.wrapper.prepend(dropdownIcon);
            // Initialize dropdown
            if (!this.el.disabled) {
                const dropdownOptions = { ...this.options.dropdownOptions };
                dropdownOptions.coverTrigger = false;
                const userOnOpenEnd = dropdownOptions.onOpenEnd;
                const userOnCloseEnd = dropdownOptions.onCloseEnd;
                // Add callback for centering selected option when dropdown content is scrollable
                dropdownOptions.onOpenEnd = () => {
                    const selectedOption = this.dropdownOptions.querySelector('.selected');
                    if (selectedOption) {
                        // Focus selected option in dropdown
                        Utils.keyDown = true;
                        this.dropdown.focusedIndex = [...selectedOption.parentNode.children].indexOf(selectedOption);
                        this.dropdown._focusFocusedItem();
                        Utils.keyDown = false;
                        // Handle scrolling to selected option
                        if (this.dropdown.isScrollable) {
                            let scrollOffset = selectedOption.getBoundingClientRect().top -
                                this.dropdownOptions.getBoundingClientRect().top; // scroll to selected option
                            scrollOffset -= this.dropdownOptions.clientHeight / 2; // center in dropdown
                            this.dropdownOptions.scrollTop = scrollOffset;
                        }
                    }
                    this.input.ariaExpanded = 'true';
                    // Handle user declared onOpenEnd if needed
                    if (userOnOpenEnd && typeof userOnOpenEnd === 'function')
                        userOnOpenEnd.call(this.dropdown, this.el);
                };
                // Add callback for reseting "expanded" state
                dropdownOptions.onCloseEnd = () => {
                    this.input.ariaExpanded = 'false';
                    // Handle user declared onOpenEnd if needed
                    if (userOnCloseEnd && typeof userOnCloseEnd === 'function')
                        userOnCloseEnd.call(this.dropdown, this.el);
                };
                // Prevent dropdown from closing too early
                dropdownOptions.closeOnClick = false;
                this.dropdown = Dropdown.init(this.input, dropdownOptions);
            }
            // Add initial selections
            this._setSelectedStates();
            // move label
            if (this.labelEl)
                this.input.after(this.labelEl);
        }
        _addOptionToValues(realOption, virtualOption) {
            this._values.push({ el: realOption, optionEl: virtualOption });
        }
        _removeDropdown() {
            this.wrapper.querySelector('.caret').remove();
            this.input.remove();
            this.dropdownOptions.remove();
            this.wrapper.before(this.el);
            this.wrapper.remove();
        }
        _createAndAppendOptionWithIcon(realOption, type) {
            const li = document.createElement('li');
            li.setAttribute('role', 'option');
            if (realOption.disabled) {
                li.classList.add('disabled');
                li.ariaDisabled = 'true';
            }
            if (type === 'optgroup-option')
                li.classList.add(type);
            // Text / Checkbox
            const span = document.createElement('span');
            span.innerHTML = realOption.innerHTML;
            if (this.isMultiple && !realOption.disabled) {
                span.innerHTML = `<label><input type="checkbox"><span>${realOption.innerHTML}</span></label>`;
            }
            li.appendChild(span);
            // add Icon
            const iconUrl = realOption.getAttribute('data-icon');
            const classes = realOption.getAttribute('class')?.split(' ');
            if (iconUrl) {
                const img = document.createElement('img');
                if (classes)
                    img.classList.add(...classes);
                img.src = iconUrl;
                img.ariaHidden = 'true';
                li.prepend(img);
            }
            // Check for multiple type
            this.dropdownOptions.append(li);
            return li;
        }
        _selectValue(value) {
            value.el.selected = true;
            value.optionEl.classList.add('selected');
            value.optionEl.ariaSelected = 'true'; // setAttribute("aria-selected", true);
            const checkbox = value.optionEl.querySelector('input[type="checkbox"]');
            if (checkbox)
                checkbox.checked = true;
        }
        _deselectValue(value) {
            value.el.selected = false;
            value.optionEl.classList.remove('selected');
            value.optionEl.ariaSelected = 'false'; //setAttribute("aria-selected", false);
            const checkbox = value.optionEl.querySelector('input[type="checkbox"]');
            if (checkbox)
                checkbox.checked = false;
        }
        _deselectAll() {
            this._values.forEach((value) => this._deselectValue(value));
        }
        _isValueSelected(value) {
            const realValues = this.getSelectedValues();
            return realValues.some((realValue) => realValue === value.el.value);
        }
        _toggleEntryFromArray(value) {
            if (this._isValueSelected(value))
                this._deselectValue(value);
            else
                this._selectValue(value);
        }
        _getSelectedOptions() {
            // remove null, false, ... values
            return Array.prototype.filter.call(this.el.selectedOptions, (realOption) => realOption);
        }
        _setValueToInput() {
            const selectedRealOptions = this._getSelectedOptions();
            const selectedOptionPairs = this._values.filter((value) => selectedRealOptions.indexOf(value.el) >= 0);
            // Filter not disabled
            const notDisabledOptionPairs = selectedOptionPairs.filter((op) => !op.el.disabled);
            const texts = notDisabledOptionPairs.map((value) => value.optionEl.querySelector('span').innerText.trim());
            // Set input-text to first Option with empty value which indicates a description like "choose your option"
            if (texts.length === 0) {
                const firstDisabledOption = this.el.querySelector('option:disabled');
                if (firstDisabledOption && firstDisabledOption.value === '') {
                    this.input.value = firstDisabledOption.innerText;
                    return;
                }
            }
            this.input.value = texts.join(', ');
        }
        _setSelectedStates() {
            this._values.forEach((value) => {
                const optionIsSelected = value.el.selected;
                const cb = value.optionEl.querySelector('input[type="checkbox"]');
                if (cb)
                    cb.checked = optionIsSelected;
                if (optionIsSelected) {
                    this._activateOption(this.dropdownOptions, value.optionEl);
                }
                else {
                    value.optionEl.classList.remove('selected');
                    value.optionEl.ariaSelected = 'false'; // attr("aria-selected", 'false');
                }
            });
        }
        _activateOption(ul, li) {
            if (!li)
                return;
            if (!this.isMultiple)
                ul.querySelectorAll('li.selected').forEach((li) => li.classList.remove('selected'));
            li.classList.add('selected');
            li.ariaSelected = 'true';
        }
        getSelectedValues() {
            return this._getSelectedOptions().map((realOption) => realOption.value);
        }
    }

    const _defaults$n = {
        margin: 5,
        transition: 10,
        duration: 250,
        align: 'left',
        title: null,
        onOpen: null,
        onClose: null
    };
    class DockedDisplayPlugin {
        el;
        container;
        options;
        visible;
        constructor(el, container, options) {
            this.el = el;
            this.options = {
                ..._defaults$n,
                ...options
            };
            this.container = document.createElement('div');
            this.container.classList.add('display-docked');
            this.container.append(container);
            el.parentElement.append(this.container);
            document.addEventListener('click', (e) => {
                if (this.visible &&
                    !(this.el === e.target) &&
                    !e.target.closest('.display-docked')) {
                    this.hide();
                }
            }, true);
        }
        /**
         * Initializes instance of DockedDisplayPlugin
         * @param el HTMLElement to position to
         * @param container HTMLElement to be positioned
         * @param options Plugin options
         */
        static init(el, container, options) {
            return new DockedDisplayPlugin(el, container, options);
        }
        show = () => {
            if (this.visible)
                return;
            this.visible = true;
            const coordinates = Utils._setAbsolutePosition(this.el, this.container, 'bottom', this.options.margin, this.options.transition, this.options.align);
            // @todo move to Util? -> duplicate code fragment with tooltip
            // easeOutCubic
            this.container.style.visibility = 'visible';
            this.container.style.transition = `
      transform ${this.options.duration}ms ease-out,
      opacity ${this.options.duration}ms ease-out`;
            setTimeout(() => {
                this.container.style.transform = `translateX(${coordinates.x}px) translateY(${coordinates.y}px)`;
                this.container.style.opacity = (1).toString();
                if (typeof this.options.onOpen == 'function') {
                    this.options.onOpen.call(this);
                }
            }, 100);
        };
        hide = () => {
            if (!this.visible)
                return;
            this.visible = false;
            // @todo move to Util? -> duplicate code fragment with tooltip
            this.container.removeAttribute('style');
            this.container.style.transition = `
      transform ${this.options.duration}ms ease-out,
      opacity ${this.options.duration}ms ease-out`;
            setTimeout(() => {
                this.container.style.transform = `translateX(0px) translateY(0px)`;
                this.container.style.opacity = '0';
                if (typeof this.options.onClose == 'function') {
                    this.options.onClose.call(this);
                }
            }, 100);
        };
    }

    const _defaults$m = {
        classList: ['modal'],
        title: null,
        onOpen: null,
        onClose: null,
    };
    class ModalDisplayPlugin {
        el;
        container;
        options;
        visible;
        footer;
        constructor(el, container, options) {
            this.el = el;
            this.options = {
                ..._defaults$m,
                ...options,
            };
            this.container = document.createElement('dialog');
            this.container.classList.add('modal', 'display-modal', this.options.classList.join(' '));
            if (options.title) {
                const modalHeader = document.createElement('div');
                modalHeader.classList.add('modal-header');
                modalHeader.append(options.title);
                this.container.append(modalHeader);
            }
            const modalContent = document.createElement('div');
            modalContent.classList.add('modal-content');
            modalContent.append(container);
            this.container.append(modalContent);
            this.footer = document.createElement('div');
            this.footer.classList.add('modal-footer');
            this.container.append(this.footer);
            document.body.append(this.container);
            document.addEventListener('click', (e) => {
                if (this.visible && !(this.el === e.target) && !(e.target.closest('.display-modal'))) {
                    this.hide();
                }
            }, true);
        }
        /**
         * Initializes instance of ModalDisplayPlugin
         * @param el HTMLElement to position to
         * @param container HTMLElement to be positioned
         * @param options Plugin options
         */
        static init(el, container, options) {
            return new ModalDisplayPlugin(el, container, options);
        }
        show = () => {
            if (this.visible)
                return;
            this.visible = true;
            this.container.setAttribute('open', 'true');
            setTimeout(() => {
                if (typeof this.options.onOpen == 'function') {
                    this.options.onOpen.call(this);
                }
            }, 10);
        };
        hide = () => {
            if (!this.visible)
                return;
            this.visible = false;
            this.container.removeAttribute('open');
            setTimeout(() => {
                if (typeof this.options.onClose == 'function') {
                    this.options.onClose.call(this);
                }
            }, 10);
        };
    }

    const _defaults$l = {
        // the default output format for the input field value
        format: 'mmm dd, yyyy',
        // Used to create date object from current input string
        parse: null,
        // The initial condition if the datepicker is based on date range
        isDateRange: false,
        // The selector of the user specified date range end element
        dateRangeEndEl: null,
        // The initial condition if the datepicker is based on multiple date selection
        isMultipleSelection: false,
        // The initial date to view when first opened
        defaultDate: null,
        // The initial end date to view when first opened
        defaultEndDate: null,
        // Make the `defaultDate` the initial selected value
        setDefaultDate: false,
        // Make the `defaultEndDate` the initial selected value
        setDefaultEndDate: false,
        disableWeekends: false,
        disableDayFn: null,
        // First day of week (0: Sunday, 1: Monday etc)
        firstDay: 0,
        // The earliest date that can be selected
        minDate: null,
        // Thelatest date that can be selected
        maxDate: null,
        // Number of years either side, or array of upper/lower range
        yearRange: 10,
        // used internally (don't config outside)
        minYear: 0,
        maxYear: 9999,
        minMonth: undefined,
        maxMonth: undefined,
        startRange: null,
        endRange: null,
        isRTL: false,
        yearRangeReverse: false,
        // Render the month after year in the calendar title
        showMonthAfterYear: false,
        // Render days of the calendar grid that fall in the next or previous month
        showDaysInNextAndPreviousMonths: false,
        // Specify if docked picker is in open state by default
        openByDefault: false,
        // Specify a DOM element to render the calendar in
        container: null,
        // Show clear button
        showClearBtn: false,
        // Autosubmit
        autoSubmit: true,
        // internationalization
        i18n: {
            cancel: 'Cancel',
            clear: 'Clear',
            done: 'Ok',
            previousMonth: '‹',
            nextMonth: '›',
            months: [
                'January',
                'February',
                'March',
                'April',
                'May',
                'June',
                'July',
                'August',
                'September',
                'October',
                'November',
                'December'
            ],
            monthsShort: [
                'Jan',
                'Feb',
                'Mar',
                'Apr',
                'May',
                'Jun',
                'Jul',
                'Aug',
                'Sep',
                'Oct',
                'Nov',
                'Dec'
            ],
            weekdays: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
            weekdaysShort: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
            weekdaysAbbrev: ['S', 'M', 'T', 'W', 'T', 'F', 'S']
        },
        // events array
        events: [],
        // callback function
        onSelect: null,
        onDraw: null,
        onInputInteraction: null,
        displayPlugin: null,
        displayPluginOptions: null,
        onConfirm: null,
        onCancel: null
    };
    class Datepicker extends Component {
        id;
        multiple = false;
        calendarEl;
        /** CLEAR button instance. */
        // clearBtn: HTMLElement;
        /** DONE button instance */
        /*doneBtn: HTMLElement;
        cancelBtn: HTMLElement;*/
        containerEl;
        yearTextEl;
        dateTextEl;
        endDateEl;
        dateEls;
        /** The selected Date. */
        date;
        endDate;
        dates;
        formats;
        calendars;
        _y;
        _m;
        displayPlugin;
        footer;
        static _template;
        constructor(el, options) {
            super(el, options, Datepicker);
            this.el['M_Datepicker'] = this;
            this.options = {
                ...Datepicker.defaults,
                ...options
            };
            // make sure i18n defaults are not lost when only few i18n option properties are passed
            if (!!options && options.hasOwnProperty('i18n') && typeof options.i18n === 'object') {
                this.options.i18n = { ...Datepicker.defaults.i18n, ...options.i18n };
            }
            // Remove time component from minDate and maxDate options
            if (this.options.minDate)
                this.options.minDate.setHours(0, 0, 0, 0);
            if (this.options.maxDate)
                this.options.maxDate.setHours(0, 0, 0, 0);
            this.id = Utils.guid();
            this._setupVariables();
            this._insertHTMLIntoDOM();
            this._setupEventHandlers();
            if (this.options.displayPlugin)
                this._setupDisplayPlugin();
            this._pickerSetup();
        }
        static get defaults() {
            return _defaults$l;
        }
        /**
         * Initializes instances of Datepicker.
         * @param els HTML elements.
         * @param options Component options.
         */
        static init(els, options = {}) {
            return super.init(els, options, Datepicker);
        }
        static _isDate(obj) {
            return /Date/.test(Object.prototype.toString.call(obj)) && !isNaN(obj.getTime());
        }
        static _isWeekend(date) {
            const day = date.getDay();
            return day === 0 || day === 6;
        }
        /**
         * @deprecated as this function has no effect without any return statement or global parameter setter.
         */
        static _setToStartOfDay(date) {
            if (Datepicker._isDate(date))
                date.setHours(0, 0, 0, 0);
        }
        static _getDaysInMonth(year, month) {
            return [31, Datepicker._isLeapYear(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month];
        }
        static _isLeapYear(year) {
            // solution by Matti Virkkunen: http://stackoverflow.com/a/4881951
            return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
        }
        static _compareDates(a, b) {
            // weak date comparison (use setToStartOfDay(date) to ensure correct result)
            return a.getTime() === b.getTime();
        }
        static _compareWithinRange(day, date, dateEnd) {
            return day.getTime() > date.getTime() && day.getTime() < dateEnd.getTime();
        }
        static _comparePastDate(a, b) {
            return a.getTime() < b.getTime();
        }
        static getInstance(el) {
            return el['M_Datepicker'];
        }
        destroy() {
            this._removeEventHandlers();
            this.containerEl.remove();
            this.destroySelects();
            this.el['M_Datepicker'] = undefined;
        }
        destroySelects() {
            const oldYearSelect = this.calendarEl.querySelector('.orig-select-year');
            if (oldYearSelect) {
                FormSelect.getInstance(oldYearSelect).destroy();
            }
            const oldMonthSelect = this.calendarEl.querySelector('.orig-select-month');
            if (oldMonthSelect) {
                FormSelect.getInstance(oldMonthSelect).destroy();
            }
        }
        _insertHTMLIntoDOM() {
            // HTML5 input date field support
            if (this.el.type == 'date') {
                this.el.classList.add('datepicker-date-input');
            }
            if (!this.el.parentElement.querySelector('.datepicker-format') === null) {
                this._renderDateInputFormat(this.el);
            }
            if (this.options.isDateRange) {
                this.containerEl.classList.add('daterange');
                if (!this.options.dateRangeEndEl) {
                    this.endDateEl = this.createDateInput();
                    this.endDateEl.classList.add('datepicker-end-date');
                }
                else if (document.querySelector(this.options.dateRangeEndEl) === undefined) {
                    console.warn('Specified date range end input element in dateRangeEndEl not found');
                }
                else {
                    this.endDateEl = document.querySelector(this.options.dateRangeEndEl);
                    if (!this.endDateEl.parentElement.querySelector('.datepicker-format') === null) {
                        this._renderDateInputFormat(this.endDateEl);
                    }
                }
            }
            Utils.createButton(this.footer, this.options.i18n.clear, ['datepicker-clear'], this.options.showClearBtn, this._handleClearClick);
            if (!this.options.autoSubmit) {
                Utils.createConfirmationContainer(this.footer, this.options.i18n.done, this.options.i18n.cancel, this._confirm, this._cancel);
            }
            if (this.options.container) {
                const optEl = this.options.container;
                this.options.container =
                    optEl instanceof HTMLElement ? optEl : document.querySelector(optEl);
                this.options.container.append(this.containerEl);
            }
            else {
                const appendTo = !this.endDateEl ? this.el : this.endDateEl;
                appendTo.parentElement.after(this.containerEl);
            }
        }
        /**
         * Renders the date input format
         */
        _renderDateInputFormat(el) {
            el.parentElement.querySelector('.datepicker-format').innerHTML = this.options.format.toString();
        }
        /**
         * Gets a string representation of the given date.
         */
        toString(date = this.date, format = null) {
            format = format || this.options.format;
            if (typeof format === 'function')
                return format(date);
            if (!Datepicker._isDate(date))
                return '';
            // String Format
            return this.formatDate(date, format);
        }
        /**
         * Returns the formatted date.
         */
        formatDate(date, format) {
            const formatArray = format.split(/(d{1,4}|m{1,4}|y{4}|yy|!.)/g);
            return formatArray
                .map((label) => (this.formats[label] ? this.formats[label](date) : label))
                .join('');
        }
        /**
         * Sets date from input field.
         */
        setDateFromInput(el) {
            const date = new Date(Date.parse(el.value));
            this.setDate(date, false, el == this.endDateEl, true);
        }
        /**
         * Set a date on the datepicker.
         * @param date Date to set on the datepicker.
         * @param preventOnSelect Undocumented as of 5 March 2018.
         * @param isEndDate
         * @param fromUserInput
         */
        setDate(date = null, preventOnSelect = false, isEndDate = false, fromUserInput = false) {
            const selectedDate = this.validateDate(date);
            if (!selectedDate) {
                return;
            }
            if (!this.options.isMultipleSelection)
                this.setSingleDate(selectedDate, isEndDate);
            else if (!fromUserInput)
                this.setMultiDate(selectedDate);
            Datepicker._setToStartOfDay(selectedDate);
            this.gotoDate(selectedDate);
            if (!preventOnSelect && typeof this.options.onSelect === 'function') {
                this.options.onSelect.call(this, selectedDate);
            }
        }
        validateDate(date) {
            if (!date) {
                this._renderDateDisplay(date);
                return this.draw();
            }
            if (typeof date === 'string') {
                date = new Date(Date.parse(date));
            }
            if (!Datepicker._isDate(date)) {
                return;
            }
            const min = this.options.minDate, max = this.options.maxDate;
            if (Datepicker._isDate(min) && date < min) {
                date = min;
            }
            else if (Datepicker._isDate(max) && date > max) {
                date = max;
            }
            return new Date(date.getTime());
        }
        /**
         * Set a single date on the datepicker.
         * @param date Date to set on the datepicker.
         * @param isEndDate
         */
        setSingleDate(date, isEndDate) {
            if (!isEndDate) {
                this.date = date;
            }
            else if (isEndDate) {
                this.endDate = date;
            }
        }
        /**
         * Set a multi date on the datepicker.
         * @param date Date to set on the datepicker.
         */
        setMultiDate(date) {
            const selectedDate = this.dates?.find((item) => {
                return item.getTime() === date.getTime() ? item : false;
            });
            if (!selectedDate) {
                this.dates.push(date);
            }
            else {
                this.dates.splice(this.dates.indexOf(selectedDate), 1);
            }
            this.dates.sort((a, b) => (a.getTime() < b.getTime() ? -1 : 0));
        }
        /**
         * Sets the data-date attribute on the date input field
         */
        setDataDate(el, date) {
            el.setAttribute('data-date', this.toString(date));
        }
        /**
         * Sets dates on the input values.
         */
        setInputValues() {
            if (!this.options?.isMultipleSelection) {
                this.setInputValue(this.el, this.date);
                if (this.options?.isDateRange) {
                    this.setInputValue(this.endDateEl, this.endDate);
                }
                return;
            }
            this.setMultipleSelectionInputValues();
        }
        setMultipleSelectionInputValues() {
            const dateElsArr = Array.from(this.dateEls).filter((el, index) => {
                if (index > this.dates.length - 1)
                    return el;
            });
            dateElsArr.forEach((el) => {
                el.remove();
            });
            this.dates.forEach((date, index) => {
                if (Array.from(this.dateEls)[index]) {
                    this.setInputValue(this.dateEls[index], date);
                    return;
                }
                const dateEl = this.createDateInput();
                this.setInputValue(dateEl, date);
                this.dateEls.push(dateEl);
            });
        }
        /**
         * Sets given date as the input value on the given element.
         */
        setInputValue(el, date) {
            if (el.type == 'date') {
                this.setDataDate(el, date);
                el.value = this.formatDate(date, 'yyyy-mm-dd');
            }
            else {
                el.value = this.toString(date);
            }
            this.el.dispatchEvent(new CustomEvent('change', {
                bubbles: true,
                cancelable: true,
                composed: true,
                detail: { firedBy: this }
            }));
        }
        /**
         * Display plugin setup.
         */
        _setupDisplayPlugin() {
            const displayPluginOptions = {
                ...this.options.displayPluginOptions,
                ...{
                    onOpen: () => {
                        document.querySelectorAll('.select-dropdown').forEach((e) => {
                            e.tabIndex = 0;
                        });
                    },
                    onClose: () => {
                        document.querySelectorAll('.select-dropdown').forEach((e) => {
                            e.tabIndex = -1;
                        });
                    }
                }
            };
            if (this.options.displayPlugin === 'docked')
                this.displayPlugin = DockedDisplayPlugin.init(this.el, this.containerEl, displayPluginOptions);
            if (this.options.displayPlugin === 'modal') {
                this.displayPlugin = ModalDisplayPlugin.init(this.el, this.containerEl, {
                    ...displayPluginOptions,
                    ...{ classList: ['datepicker-modal'] }
                });
                this.footer.remove();
                this.footer = this.displayPlugin.footer;
            }
            if (this.options.openByDefault)
                this.displayPlugin.show();
        }
        /**
         * Renders the date in the modal head section.
         */
        _renderDateDisplay(date, endDate = null) {
            const displayDate = Datepicker._isDate(date) ? date : new Date();
            // this.yearTextEl.innerHTML = displayDate.getFullYear().toString();
            // @todo should we include an option for date formatting by component options?
            if (!this.options.isDateRange) {
                this.dateTextEl.innerHTML = this.formatDate(displayDate, 'ddd, mmm d');
            }
            else {
                const displayEndDate = Datepicker._isDate(endDate) ? endDate : new Date();
                this.dateTextEl.innerHTML = `${this.formatDate(displayDate, 'mmm d')} - ${this.formatDate(displayEndDate, 'mmm d')}`;
            }
        }
        /**
         * Change date view to a specific date on the datepicker.
         * @param date Date to show on the datepicker.
         */
        gotoDate(date) {
            let newCalendar = true;
            if (!Datepicker._isDate(date)) {
                return;
            }
            if (this.calendars) {
                const firstVisibleDate = new Date(this.calendars[0].year, this.calendars[0].month, 1), lastVisibleDate = new Date(this.calendars[this.calendars.length - 1].year, this.calendars[this.calendars.length - 1].month, 1), visibleDate = date.getTime();
                // get the end of the month
                lastVisibleDate.setMonth(lastVisibleDate.getMonth() + 1);
                lastVisibleDate.setDate(lastVisibleDate.getDate() - 1);
                newCalendar =
                    visibleDate < firstVisibleDate.getTime() || lastVisibleDate.getTime() < visibleDate;
            }
            if (newCalendar) {
                this.calendars = [
                    {
                        month: date.getMonth(),
                        year: date.getFullYear()
                    }
                ];
            }
            this.adjustCalendars();
        }
        adjustCalendars() {
            this.calendars[0] = this.adjustCalendar(this.calendars[0]);
            this.draw();
        }
        adjustCalendar(calendar) {
            if (calendar.month < 0) {
                calendar.year -= Math.ceil(Math.abs(calendar.month) / 12);
                calendar.month += 12;
            }
            if (calendar.month > 11) {
                calendar.year += Math.floor(Math.abs(calendar.month) / 12);
                calendar.month -= 12;
            }
            return calendar;
        }
        nextMonth() {
            this.calendars[0].month++;
            this.adjustCalendars();
        }
        prevMonth() {
            this.calendars[0].month--;
            this.adjustCalendars();
        }
        render(year, month, randId) {
            const now = new Date(), days = Datepicker._getDaysInMonth(year, month), data = [];
            let before = new Date(year, month, 1).getDay(), row = [];
            Datepicker._setToStartOfDay(now);
            if (this.options.firstDay > 0) {
                before -= this.options.firstDay;
                if (before < 0) {
                    before += 7;
                }
            }
            const previousMonth = month === 0 ? 11 : month - 1, nextMonth = month === 11 ? 0 : month + 1, yearOfPreviousMonth = month === 0 ? year - 1 : year, yearOfNextMonth = month === 11 ? year + 1 : year, daysInPreviousMonth = Datepicker._getDaysInMonth(yearOfPreviousMonth, previousMonth);
            let cells = days + before, after = cells;
            while (after > 7) {
                after -= 7;
            }
            cells += 7 - after;
            let isWeekSelected = false;
            for (let i = 0, r = 0; i < cells; i++) {
                const day = new Date(year, month, 1 + (i - before)), isToday = Datepicker._compareDates(day, now), hasEvent = this.options.events.indexOf(day.toDateString()) !== -1, isEmpty = i < before || i >= days + before, isStartRange = this.options.startRange && Datepicker._compareDates(this.options.startRange, day), isEndRange = this.options.endRange && Datepicker._compareDates(this.options.endRange, day), isInRange = this.options.startRange &&
                    this.options.endRange &&
                    this.options.startRange < day &&
                    day < this.options.endRange, isDisabled = (this.options.minDate && day < this.options.minDate) ||
                    (this.options.maxDate && day > this.options.maxDate) ||
                    (this.options.disableWeekends && Datepicker._isWeekend(day)) ||
                    (this.options.disableDayFn && this.options.disableDayFn(day)), isDateRangeStart = this.options.isDateRange &&
                    this.date &&
                    this.endDate &&
                    Datepicker._compareDates(this.date, day), isDateRangeEnd = this.options.isDateRange && this.endDate && Datepicker._compareDates(this.endDate, day), isDateRange = this.options.isDateRange &&
                    Datepicker._isDate(this.endDate) &&
                    Datepicker._compareWithinRange(day, this.date, this.endDate);
                let dayNumber = 1 + (i - before), monthNumber = month, yearNumber = year;
                let isSelected = false;
                if (Datepicker._isDate(this.date)) {
                    isSelected = Datepicker._compareDates(day, this.date);
                }
                if (!isSelected && Datepicker._isDate(this.endDate)) {
                    isSelected = Datepicker._compareDates(day, this.endDate);
                }
                if (this.options.isMultipleSelection &&
                    this.dates?.some((item) => item.getTime() === day.getTime())) {
                    isSelected = true;
                }
                if (isEmpty) {
                    if (i < before) {
                        dayNumber = daysInPreviousMonth + dayNumber;
                        monthNumber = previousMonth;
                        yearNumber = yearOfPreviousMonth;
                    }
                    else {
                        dayNumber = dayNumber - days;
                        monthNumber = nextMonth;
                        yearNumber = yearOfNextMonth;
                    }
                }
                const dayConfig = {
                    day: dayNumber,
                    month: monthNumber,
                    year: yearNumber,
                    hasEvent: hasEvent,
                    isSelected: isSelected,
                    isToday: isToday,
                    isDisabled: isDisabled,
                    isEmpty: isEmpty,
                    isStartRange: isStartRange,
                    isEndRange: isEndRange,
                    isInRange: isInRange,
                    showDaysInNextAndPreviousMonths: this.options.showDaysInNextAndPreviousMonths,
                    isDateRangeStart: isDateRangeStart,
                    isDateRangeEnd: isDateRangeEnd,
                    isDateRange: isDateRange
                };
                row.push(this.renderDay(dayConfig));
                if (++r === 7) {
                    data.push(this.renderRow(row, this.options.isRTL, isWeekSelected));
                    row = [];
                    r = 0;
                    isWeekSelected = false;
                }
            }
            return this.renderTable(this.options, data, randId);
        }
        renderDay(opts) {
            const classMap = {
                isDisabled: 'is-disabled',
                isToday: 'is-today',
                isSelected: 'is-selected',
                hasEvent: 'has-event',
                isInRange: 'is-inrange',
                isStartRange: 'is-startrange',
                isEndRange: 'is-endrange',
                isDateRangeStart: 'is-daterange-start',
                isDateRangeEnd: 'is-daterange-end',
                isDateRange: 'is-daterange'
            }, ariaSelected = !(['isSelected', 'isDateRange'].filter((prop) => !!(opts.hasOwnProperty(prop) && opts[prop] === true)).length === 0), arr = ['datepicker-day'];
            if (opts.isEmpty) {
                if (opts.showDaysInNextAndPreviousMonths) {
                    arr.push('is-outside-current-month');
                    arr.push('is-selection-disabled');
                }
                else {
                    return '<td class="is-empty"></td>';
                }
            }
            for (const [property, className] of Object.entries(classMap)) {
                if (opts.hasOwnProperty(property) && opts[property]) {
                    arr.push(className);
                }
            }
            return (`<td data-day="${opts.day}" class="${arr.join(' ')}" aria-selected="${ariaSelected}">` +
                `<button class="datepicker-day-button" type="button" data-year="${opts.year}" data-month="${opts.month}" data-day="${opts.day}">${opts.day}</button>` +
                '</td>');
        }
        renderRow(days, isRTL, isRowSelected) {
            return ('<tr class="datepicker-row' +
                (isRowSelected ? ' is-selected' : '') +
                '">' +
                (isRTL ? days.reverse() : days).join('') +
                '</tr>');
        }
        renderTable(opts, data, randId) {
            return ('<div class="datepicker-table-wrapper"><table cellpadding="0" cellspacing="0" class="datepicker-table" role="grid" aria-labelledby="' +
                randId +
                '">' +
                this.renderHead(opts) +
                this.renderBody(data) +
                '</table></div>');
        }
        renderHead(opts) {
            const arr = [];
            let i;
            for (i = 0; i < 7; i++) {
                arr.push(`<th scope="col"><abbr title="${this.renderDayName(opts, i)}">${this.renderDayName(opts, i, true)}</abbr></th>`);
            }
            return '<thead><tr>' + (opts.isRTL ? arr.reverse() : arr).join('') + '</tr></thead>';
        }
        renderBody(rows) {
            return '<tbody>' + rows.join('') + '</tbody>';
        }
        renderTitle(instance, c, year, month, refYear, randId) {
            const opts = this.options, isMinYear = year === opts.minYear, isMaxYear = year === opts.maxYear;
            let i, j, arr = [], html = '<div id="' +
                randId +
                '" class="datepicker-controls" role="heading" aria-live="assertive">', prev = true, next = true;
            for (i = 0; i < 12; i++) {
                arr.push('<option value="' +
                    (year === refYear ? i - c : 12 + i - c) +
                    '"' +
                    (i === month ? ' selected="selected"' : '') +
                    ((isMinYear && i < opts.minMonth) || (isMaxYear && i > opts.maxMonth)
                        ? 'disabled="disabled"'
                        : '') +
                    '>' +
                    opts.i18n.months[i] +
                    '</option>');
            }
            const monthHtml = '<select class="datepicker-select orig-select-month" tabindex="-1">' +
                arr.join('') +
                '</select>';
            if (Array.isArray(opts.yearRange)) {
                i = opts.yearRange[0];
                j = opts.yearRange[1] + 1;
            }
            else {
                i = year - opts.yearRange;
                j = 1 + year + opts.yearRange;
            }
            for (arr = []; i < j && i <= opts.maxYear; i++) {
                if (i >= opts.minYear) {
                    arr.push(`<option value="${i}" ${i === year ? 'selected="selected"' : ''}>${i}</option>`);
                }
            }
            if (opts.yearRangeReverse)
                arr.reverse();
            const yearHtml = `<select class="datepicker-select orig-select-year" tabindex="-1">${arr.join('')}</select>`;
            const leftArrow = '<svg height="24" viewBox="0 0 24 24" width="24" xmlns="http://www.w3.org/2000/svg"><path d="M15.41 16.09l-4.58-4.59 4.58-4.59L14 5.5l-6 6 6 6z"/><path d="M0-.5h24v24H0z" fill="none"/></svg>';
            html += `<button class="month-prev${prev ? '' : ' is-disabled'
        // @todo remove button class and add scss mixin, current implementation temporary for focus states, @see https://github.com/materializecss/materialize/issues/566
        } btn" type="button">${leftArrow}</button>`;
            html += '<div class="selects-container">';
            if (opts.showMonthAfterYear) {
                html += yearHtml + monthHtml;
            }
            else {
                html += monthHtml + yearHtml;
            }
            html += '</div>';
            if (isMinYear && (month === 0 || opts.minMonth >= month)) {
                prev = false;
            }
            if (isMaxYear && (month === 11 || opts.maxMonth <= month)) {
                next = false;
            }
            const rightArrow = '<svg height="24" viewBox="0 0 24 24" width="24" xmlns="http://www.w3.org/2000/svg"><path d="M8.59 16.34l4.58-4.59-4.58-4.59L10 5.75l6 6-6 6z"/><path d="M0-.25h24v24H0z" fill="none"/></svg>';
            html += `<button class="month-next${next ? '' : ' is-disabled'
        // @todo remove button class and add scss mixin, current implementation temporary for focus states, @see https://github.com/materializecss/materialize/issues/566
        } btn" type="button">${rightArrow}</button>`;
            return (html += '</div>');
        }
        // refresh HTML
        draw() {
            const opts = this.options, minYear = opts.minYear, maxYear = opts.maxYear, minMonth = opts.minMonth, maxMonth = opts.maxMonth;
            let html = '';
            if (this._y <= minYear) {
                this._y = minYear;
                if (!isNaN(minMonth) && this._m < minMonth) {
                    this._m = minMonth;
                }
            }
            if (this._y >= maxYear) {
                this._y = maxYear;
                if (!isNaN(maxMonth) && this._m > maxMonth) {
                    this._m = maxMonth;
                }
            }
            const randId = 'datepicker-title-' +
                Math.random()
                    .toString(36)
                    .replace(/[^a-z]+/g, '')
                    .substr(0, 2);
            for (let c = 0; c < 1; c++) {
                if (!this.options.isDateRange) {
                    this._renderDateDisplay(this.date);
                }
                else {
                    this._renderDateDisplay(this.date, this.endDate);
                }
                html +=
                    this.renderTitle(this, c, this.calendars[c].year, this.calendars[c].month, this.calendars[0].year, randId) + this.render(this.calendars[c].year, this.calendars[c].month, randId);
            }
            this.destroySelects();
            this.calendarEl.innerHTML = html;
            // Init Materialize Select
            const yearSelect = this.calendarEl.querySelector('.orig-select-year');
            const monthSelect = this.calendarEl.querySelector('.orig-select-month');
            // @todo fix accessibility @see https://github.com/materializecss/materialize/issues/522
            FormSelect.init(yearSelect, {
                classes: 'select-year',
                dropdownOptions: { container: document.body, constrainWidth: false }
            });
            FormSelect.init(monthSelect, {
                classes: 'select-month',
                dropdownOptions: { container: document.body, constrainWidth: false }
            });
            // Add change handlers for select
            yearSelect.addEventListener('change', this._handleYearChange);
            monthSelect.addEventListener('change', this._handleMonthChange);
            if (typeof this.options.onDraw === 'function') {
                this.options.onDraw.call(this);
            }
        }
        _setupEventHandlers() {
            this.el.addEventListener('click', this._handleInputClick);
            this.el.addEventListener('keydown', this._handleInputKeydown);
            this.el.addEventListener('change', this._handleInputChange);
            this.calendarEl.addEventListener('click', this._handleCalendarClick);
        }
        _setupVariables() {
            const template = document.createElement('template');
            template.innerHTML = Datepicker._template.trim();
            this.containerEl = template.content.firstChild;
            this.calendarEl = this.containerEl.querySelector('.datepicker-calendar');
            this.yearTextEl = this.containerEl.querySelector('.year-text');
            this.dateTextEl = this.containerEl.querySelector('.date-text');
            this.footer = this.containerEl.querySelector('.datepicker-footer');
            this.formats = {
                d: (date) => {
                    return date.getDate();
                },
                dd: (date) => {
                    const d = date.getDate();
                    return (d < 10 ? '0' : '') + d;
                },
                ddd: (date) => {
                    return this.options.i18n.weekdaysShort[date.getDay()];
                },
                dddd: (date) => {
                    return this.options.i18n.weekdays[date.getDay()];
                },
                m: (date) => {
                    return date.getMonth() + 1;
                },
                mm: (date) => {
                    const m = date.getMonth() + 1;
                    return (m < 10 ? '0' : '') + m;
                },
                mmm: (date) => {
                    return this.options.i18n.monthsShort[date.getMonth()];
                },
                mmmm: (date) => {
                    return this.options.i18n.months[date.getMonth()];
                },
                yy: (date) => {
                    return ('' + date.getFullYear()).slice(2);
                },
                yyyy: (date) => {
                    return date.getFullYear();
                }
            };
        }
        _pickerSetup() {
            if (!this.options.defaultDate) {
                this.options.defaultDate = new Date(Date.parse(this.el.value));
            }
            const defDate = this.options.defaultDate;
            if (Datepicker._isDate(defDate)) {
                if (this.options.setDefaultDate) {
                    this.setDate(defDate, true);
                    this.setInputValue(this.el, defDate);
                }
                else {
                    this.gotoDate(defDate);
                }
            }
            else {
                this.gotoDate(new Date());
            }
            if (this.options.isDateRange) {
                this.multiple = true;
                const defEndDate = this.options.defaultEndDate;
                if (Datepicker._isDate(defEndDate)) {
                    if (this.options.setDefaultEndDate) {
                        this.setDate(defEndDate, true, true);
                        this.setInputValue(this.endDateEl, defEndDate);
                    }
                }
            }
            if (this.options.isMultipleSelection) {
                this.multiple = true;
                this.dates = [];
                this.dateEls = [];
                this.dateEls.push(this.el);
            }
        }
        _removeEventHandlers() {
            this.el.removeEventListener('click', this._handleInputClick);
            this.el.removeEventListener('keydown', this._handleInputKeydown);
            this.el.removeEventListener('change', this._handleInputChange);
            this.calendarEl.removeEventListener('click', this._handleCalendarClick);
            if (this.options.isDateRange) {
                this.endDateEl.removeEventListener('click', this._handleInputClick);
                this.endDateEl.removeEventListener('keypress', this._handleInputKeydown);
                this.endDateEl.removeEventListener('change', this._handleInputChange);
            }
        }
        _handleInputClick = (e) => {
            // Prevents default browser datepicker modal rendering
            if (e.type == 'date') {
                e.preventDefault();
            }
            this.setDateFromInput(e.target);
            this.draw();
            this.gotoDate(e.target === this.el ? this.date : this.endDate);
            if (this.displayPlugin)
                this.displayPlugin.show();
            if (this.options.onInputInteraction)
                this.options.onInputInteraction.call(this);
        };
        _handleInputKeydown = (e) => {
            if (Utils.keys.ENTER.includes(e.key)) {
                e.preventDefault();
                this.setDateFromInput(e.target);
                this.draw();
                if (this.displayPlugin)
                    this.displayPlugin.show();
                if (this.options.onInputInteraction)
                    this.options.onInputInteraction.call(this);
            }
        };
        _handleCalendarClick = (e) => {
            const target = e.target;
            if (!target.classList.contains('is-disabled')) {
                if (target.classList.contains('datepicker-day-button') &&
                    !target.classList.contains('is-empty') &&
                    !target.parentElement.classList.contains('is-disabled')) {
                    const selectedDate = new Date(e.target.getAttribute('data-year'), e.target.getAttribute('data-month'), e.target.getAttribute('data-day'));
                    if (!this.multiple || (this.multiple && this.options.isMultipleSelection)) {
                        this.setDate(selectedDate);
                    }
                    if (this.options.isDateRange) {
                        const confirmAfterSelection = Datepicker._isDate(this.date) && this.options.autoSubmit;
                        this._handleDateRangeCalendarClick(selectedDate);
                        if (confirmAfterSelection) {
                            this._confirm();
                        }
                    }
                    if (!this.options.isDateRange && this.options.autoSubmit)
                        this._confirm();
                }
                else if (target.closest('.month-prev')) {
                    this.prevMonth();
                }
                else if (target.closest('.month-next')) {
                    this.nextMonth();
                }
            }
        };
        _handleDateRangeCalendarClick = (date) => {
            if (this.endDate == null || !Datepicker._compareDates(date, this.endDate)) {
                if (Datepicker._isDate(this.date) && Datepicker._comparePastDate(date, this.date)) {
                    return;
                }
                this.setDate(date, true, Datepicker._isDate(this.date));
                return;
            }
            this._clearDates();
            this.draw();
        };
        _handleClearClick = () => {
            this._clearDates();
            this.setInputValues();
        };
        _clearDates = () => {
            this.date = null;
            this.endDate = null;
            this.draw();
        };
        _handleMonthChange = (e) => {
            this.gotoMonth(e.target.value);
        };
        _handleYearChange = (e) => {
            this.gotoYear(e.target.value);
        };
        // change view to a specific month (zero-index, e.g. 0: January)
        gotoMonth(month) {
            if (!isNaN(month)) {
                this.calendars[0].month = parseInt(month, 10);
                this.adjustCalendars();
            }
        }
        // change view to a specific full year (e.g. "2012")
        gotoYear(year) {
            if (!isNaN(year)) {
                this.calendars[0].year = parseInt(year, 10);
                this.adjustCalendars();
            }
        }
        _handleInputChange = (e) => {
            let date;
            const el = e.target;
            // Prevent change event from being fired when triggered by the plugin
            if (e['detail']?.firedBy === this)
                return;
            // Prevent change event from being fired if an end date is set without a start date
            if (el == this.endDateEl && !this.date)
                return;
            if (this.options.parse) {
                date = this.options.parse(e.target.value, typeof this.options.format === 'function'
                    ? this.options.format(new Date(this.el.value))
                    : this.options.format);
            }
            else {
                date = new Date(Date.parse(e.target.value));
            }
            if (Datepicker._isDate(date)) {
                this.setDate(date, false, el == this.endDateEl, true);
                if (e.type == 'date') {
                    this.setDataDate(e, date);
                    this.setInputValues();
                }
            }
        };
        renderDayName(opts, day, abbr = false) {
            day += opts.firstDay;
            while (day >= 7) {
                day -= 7;
            }
            return abbr ? opts.i18n.weekdaysAbbrev[day] : opts.i18n.weekdays[day];
        }
        createDateInput() {
            const dateInput = this.el.cloneNode(true);
            dateInput.addEventListener('click', this._handleInputClick);
            dateInput.addEventListener('keypress', this._handleInputKeydown);
            dateInput.addEventListener('change', this._handleInputChange);
            this.el.parentElement.appendChild(dateInput);
            return dateInput;
        }
        // Set input value to the selected date and close Datepicker
        _finishSelection = () => {
            this.setInputValues();
            // Commented out because of function deprecations
            // this.close();
        };
        _confirm = () => {
            this._finishSelection();
            if (this.displayPlugin)
                this.displayPlugin.hide();
            if (typeof this.options.onConfirm === 'function')
                this.options.onConfirm.call(this);
        };
        _cancel = () => {
            if (this.displayPlugin)
                this.displayPlugin.hide();
            if (typeof this.options.onCancel === 'function')
                this.options.onCancel.call(this);
        };
        // deprecated
        open() {
            console.warn('Datepicker.open() is deprecated. Remove this method and wrap in modal yourself.');
            return this;
        }
        close() {
            console.warn('Datepicker.close() is deprecated. Remove this method and wrap in modal yourself.');
            return this;
        }
        static {
            Datepicker._template = `
        <div class="datepicker-container">
          <div class="datepicker-date-display">
            <span class="year-text"></span>
            <span class="date-text"></span>
          </div>
          <div class="datepicker-calendar-container">
            <div class="datepicker-calendar"></div>
            <div class="datepicker-footer">
              <!--<button class="btn-flat datepicker-clear waves-effect" style="visibility: hidden;" type="button"></button>
              <div class="confirmation-btns">
                <button class="btn-flat datepicker-cancel waves-effect" type="button"></button>
                <button class="btn-flat datepicker-done waves-effect" type="button"></button>
              </div>-->
            </div>
          </div>
        </div>`;
        }
    }

    /** Opt-in copy action for explicitly authored text-field buttons. */
    let initialized$1 = false;
    function initInputCopyButtons() {
        if (typeof document === 'undefined' || initialized$1)
            return;
        initialized$1 = true;
        const pending = new WeakSet();
        const feedback = new WeakMap();
        document.addEventListener('click', async (event) => {
            const target = event.target instanceof Element ? event.target : null;
            const button = target?.closest('button[data-copy-target]');
            if (!button || button.disabled)
                return;
            event.preventDefault();
            if (pending.has(button))
                return;
            let input;
            try {
                input = document.querySelector(button.dataset.copyTarget);
            }
            catch {
                return;
            }
            if (!(input instanceof HTMLInputElement || input instanceof HTMLTextAreaElement) || input.disabled)
                return;
            pending.add(button);
            feedback.get(button)?.();
            const icon = button.querySelector('i');
            const originalIcon = icon?.textContent;
            const originalLabel = button.getAttribute('aria-label');
            let success = false;
            try {
                await navigator.clipboard.writeText(input.value);
                success = true;
            }
            catch {
                // Report failure without displaying or logging the field's contents.
            }
            finally {
                pending.delete(button);
            }
            if (!button.isConnected)
                return;
            const message = success ? 'Copied' : 'Unable to copy';
            button.setAttribute('aria-label', message);
            if (icon)
                icon.textContent = success ? 'check' : 'error_outline';
            const status = document.createElement('span');
            status.className = 'input-copy-status';
            status.setAttribute('role', 'status');
            button.after(status);
            status.textContent = message;
            const restore = () => {
                clearTimeout(timer);
                if (icon)
                    icon.textContent = originalIcon;
                if (originalLabel === null)
                    button.removeAttribute('aria-label');
                else
                    button.setAttribute('aria-label', originalLabel);
                status.remove();
                feedback.delete(button);
            };
            const timer = setTimeout(restore, 2000);
            feedback.set(button, restore);
            button.dispatchEvent(new CustomEvent('inputcopy', { bubbles: true, detail: { success } }));
        });
    }

    /** Decorative native fieldset notches; the original input and label remain accessible. */
    function initOutlinedNotches() {
        if (typeof document === 'undefined')
            return;
        const start = () => {
            const selector = '.input-field.outlined, .input-field.outlined > .select-wrapper';
            // Delegate label activation so dynamically inserted fields work immediately.
            document.addEventListener('click', event => {
                if (event.defaultPrevented || !(event.target instanceof Element))
                    return;
                const label = event.target.closest('label');
                if (!label?.parentElement?.matches(selector))
                    return;
                if (event.target.closest('a, button, input, select, textarea, [contenteditable]'))
                    return;
                const input = label.previousElementSibling;
                if (!(input instanceof HTMLInputElement || input instanceof HTMLTextAreaElement))
                    return;
                if (input.matches(':disabled, [type=hidden], [type=checkbox], [type=radio]'))
                    return;
                // Respect explicitly associated controls, including enhanced select labels.
                if (label.hasAttribute('for') && label.control !== input)
                    return;
                input.focus();
            });
            const entries = new Map();
            const position = (field) => {
                const entry = entries.get(field);
                if (!entry)
                    return;
                const { input, outline } = entry;
                outline.style.left = `${input.offsetLeft}px`;
                outline.style.top = `${input.offsetTop - 8}px`;
                outline.style.width = `${input.offsetWidth}px`;
                outline.style.height = `${input.offsetHeight + 8}px`;
            };
            const resize = new ResizeObserver(records => records.forEach(record => {
                const field = record.target.parentElement;
                if (field)
                    position(field);
            }));
            const sync = (field) => {
                const input = field.querySelector(':scope > input:not([type=checkbox]):not([type=radio]):not([type=hidden]), :scope > textarea');
                const label = input?.nextElementSibling;
                const old = entries.get(field);
                if (!field.isConnected || !field.matches(selector) || !input || label?.tagName !== 'LABEL') {
                    if (old) {
                        resize.unobserve(old.input);
                        old.outline.remove();
                        entries.delete(field);
                        field.classList.remove('has-outlined-notch');
                    }
                    return;
                }
                if (old && old.input !== input) {
                    resize.unobserve(old.input);
                    old.outline.remove();
                    entries.delete(field);
                }
                let entry = entries.get(field);
                if (!entry) {
                    const outline = document.createElement('fieldset');
                    outline.className = 'input-outline';
                    outline.setAttribute('aria-hidden', 'true');
                    const legend = document.createElement('legend');
                    legend.appendChild(document.createElement('span'));
                    outline.appendChild(legend);
                    entry = { input, outline };
                    entries.set(field, entry);
                    field.appendChild(outline);
                    field.classList.add('has-outlined-notch');
                    resize.observe(input);
                }
                const text = entry.outline.querySelector('span');
                if (text.textContent !== label.textContent)
                    text.textContent = label.textContent;
                position(field);
            };
            document.querySelectorAll(selector).forEach(sync);
            const observer = new MutationObserver(records => {
                const fields = new Set();
                for (const record of records) {
                    const target = record.target instanceof Element ? record.target : record.target.parentElement;
                    if (target?.closest('.input-outline'))
                        continue;
                    const field = target?.closest('.input-field');
                    if (field)
                        fields.add(field);
                    for (const node of record.addedNodes) {
                        if (!(node instanceof HTMLElement) || node.matches('.input-outline'))
                            continue;
                        if (node.matches(selector))
                            fields.add(node);
                        node.querySelectorAll(selector).forEach(el => fields.add(el));
                    }
                }
                // Release observers for detached partials; reinsertion creates a fresh outline.
                for (const field of entries.keys())
                    if (!field.isConnected)
                        fields.add(field);
                for (const field of [...fields]) {
                    field.querySelectorAll(selector).forEach(el => fields.add(el));
                }
                fields.forEach(sync);
            });
            observer.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['class', 'placeholder', 'type'] });
        };
        if (document.readyState === 'loading')
            document.addEventListener('DOMContentLoaded', start, { once: true });
        else
            start();
    }

    /** Continuous pointer dragging for native-checkbox Material switches. */
    let initialized = false;
    /** Install delegated behavior once, including switches inserted later. */
    function initSwitchDragging() {
        if (typeof document === "undefined" || initialized)
            return;
        initialized = true;
        let gesture = null;
        let suppressedClick = null;
        const setProgress = (clientX) => {
            const progress = Math.max(0, Math.min(1, Number(gesture.checked) + (clientX - gesture.startX) * gesture.direction / gesture.travel));
            gesture.progress = progress;
            gesture.lever.style.setProperty("--switch-drag-progress", String(progress));
            gesture.lever.style.setProperty("--switch-drag-percent", `${progress * 100}%`);
            gesture.lever.classList.add("is-dragging");
            gesture.lever.classList.toggle("is-drag-on", progress >= 0.5);
        };
        const finish = (commit, canceled = false) => {
            if (!gesture)
                return;
            const current = gesture;
            gesture = null;
            document.removeEventListener("pointermove", move, true);
            document.removeEventListener("pointerup", release, true);
            document.removeEventListener("pointercancel", cancel, true);
            document.removeEventListener("keydown", keydown, true);
            document.removeEventListener("reset", reset, true);
            current.lever.removeEventListener("lostpointercapture", cancel);
            window.removeEventListener("blur", cancel);
            window.removeEventListener("resize", cancel);
            if (current.dragging || current.canceled || canceled)
                suppressedClick = { input: current.input, lever: current.lever, until: Date.now() + 500 };
            current.lever.classList.remove("is-dragging", "is-drag-on");
            current.lever.style.removeProperty("--switch-drag-progress");
            current.lever.style.removeProperty("--switch-drag-percent");
            if (current.lever.hasPointerCapture(current.pointerId))
                current.lever.releasePointerCapture(current.pointerId);
            // Native activation preserves canceled clicks, input/change events, and form behavior.
            if (commit && current.dragging && !current.canceled && current.input.isConnected &&
                !current.input.matches(":disabled") && current.input.checked === current.checked &&
                current.input.checked !== (current.progress >= 0.5))
                current.input.click();
        };
        const move = (event) => {
            if (!gesture || event.pointerId !== gesture.pointerId || gesture.canceled)
                return;
            if (!gesture.input.isConnected || !gesture.lever.isConnected ||
                gesture.input.matches(":disabled") || gesture.input.checked !== gesture.checked) {
                finish(false, true);
                return;
            }
            if (!gesture.dragging) {
                const dx = Math.abs(event.clientX - gesture.startX);
                const dy = Math.abs(event.clientY - gesture.startY);
                if (Math.max(dx, dy) < 4)
                    return;
                if (dy > dx) {
                    gesture.canceled = true;
                    return;
                }
                gesture.dragging = true;
                gesture.input.focus({ preventScroll: true });
                try {
                    gesture.lever.setPointerCapture(event.pointerId);
                }
                catch {
                    // Synthetic pointers may not own capture; document listeners still clean up.
                }
            }
            event.preventDefault();
            setProgress(event.clientX);
        };
        const release = (event) => {
            if (!gesture || event.pointerId !== gesture.pointerId)
                return;
            if (gesture.dragging && !gesture.canceled)
                setProgress(event.clientX);
            finish(true);
        };
        const cancel = (event) => {
            if (event instanceof PointerEvent && gesture && event.pointerId !== gesture.pointerId)
                return;
            finish(false, true);
        };
        const keydown = (event) => {
            if (event.key === "Escape") {
                event.preventDefault();
                finish(false, true);
            }
        };
        const reset = (event) => {
            if (event.target === gesture?.input.form)
                finish(false, true);
        };
        document.addEventListener("pointerdown", event => {
            if (!event.isPrimary || event.button !== 0)
                return;
            finish(false, true);
            suppressedClick = null;
            if (event.defaultPrevented || !(event.target instanceof Element))
                return;
            const lever = event.target.closest(".switch label .lever");
            const input = lever?.previousElementSibling;
            if (!lever || !(input instanceof HTMLInputElement) || input.type !== "checkbox" || input.matches(":disabled"))
                return;
            const rect = lever.getBoundingClientRect();
            const travel = rect.width - rect.height;
            if (travel <= 0)
                return;
            gesture = {
                input, lever, pointerId: event.pointerId,
                startX: event.clientX, startY: event.clientY,
                checked: input.checked, travel,
                direction: getComputedStyle(lever).direction === "rtl" ? -1 : 1,
                progress: Number(input.checked), dragging: false, canceled: false,
            };
            document.addEventListener("pointermove", move, { capture: true, passive: false });
            document.addEventListener("pointerup", release, true);
            document.addEventListener("pointercancel", cancel, true);
            document.addEventListener("keydown", keydown, true);
            document.addEventListener("reset", reset, true);
            lever.addEventListener("lostpointercapture", cancel);
            window.addEventListener("blur", cancel);
            window.addEventListener("resize", cancel);
        });
        document.addEventListener("click", event => {
            // Ignore only the pointer click following a drag. Keyboard and native .click() stay intact.
            if (!suppressedClick || event.detail === 0)
                return;
            const { input, lever, until } = suppressedClick;
            if (Date.now() > until) {
                suppressedClick = null;
                return;
            }
            if (event.target === input || event.composedPath().includes(lever)) {
                suppressedClick = null;
                event.preventDefault();
                event.stopImmediatePropagation();
            }
        }, true);
    }

    class Forms {
        /**
         * Checks if the label has validation and apply
         * the correct class and styles
         * @param textfield
         */
        static validateField(textfield) {
            if (!textfield) {
                console.error('No text field element found');
                return;
            }
            const hasLength = textfield.getAttribute('data-length') !== null;
            const lenAttr = parseInt(textfield.getAttribute('data-length'));
            const len = textfield.value.length;
            if (len === 0 &&
                textfield.validity.badInput === false &&
                !textfield.required &&
                textfield.classList.contains('validate')) {
                textfield.classList.remove('invalid');
            }
            else if (textfield.classList.contains('validate')) {
                // Check for character counter attributes
                if ((textfield.validity.valid && hasLength && len <= lenAttr) ||
                    (textfield.validity.valid && !hasLength)) {
                    textfield.classList.remove('invalid');
                }
                else {
                    textfield.classList.add('invalid');
                }
            }
        }
        /**
         * Resizes the given TextArea after updating the
         *  value content dynamically.
         * @param e EventTarget
         */
        static textareaAutoResize(e) {
            const textarea = e;
            // Hidden fields cannot be measured until their layout is available.
            if (!textarea.getClientRects().length || !textarea.offsetWidth)
                return;
            const style = getComputedStyle(textarea);
            const border = parseFloat(style.borderTopWidth) + parseFloat(style.borderBottomWidth);
            const padding = parseFloat(style.paddingTop) + parseFloat(style.paddingBottom);
            const borderBox = style.boxSizing === 'border-box';
            if (!textarea.hasAttribute('original-height'))
                textarea.setAttribute('original-height', textarea.getBoundingClientRect().height.toString());
            const originalHeight = parseFloat(textarea.getAttribute('original-height')) || 0;
            const minimum = borderBox ? originalHeight : Math.max(0, originalHeight - border - padding);
            // Measure the native control so wrapping, fonts and trailing newlines agree.
            // Reset first to let a previously expanded textarea shrink after deletion.
            textarea.style.height = '0px';
            const height = textarea.scrollHeight + (borderBox ? border : -padding);
            textarea.style.height = Math.ceil(Math.max(minimum, height)) + 'px';
            textarea.setAttribute('previous-length', textarea.value.length.toString());
        }
        static Init() {
            initOutlinedNotches();
            initInputCopyButtons();
            initSwitchDragging();
            if (typeof document !== 'undefined')
                document?.addEventListener('DOMContentLoaded', () => {
                    document.addEventListener('change', (e) => {
                        const target = e.target;
                        if (target instanceof HTMLInputElement) {
                            if (target.value.length !== 0 || target.getAttribute('placeholder') !== null) {
                                for (const child of target.parentNode.children) {
                                    if (child.tagName == 'label') {
                                        child.classList.add('active');
                                    }
                                }
                            }
                            Forms.validateField(target);
                        }
                    });
                    document.addEventListener('keyup', (e) => {
                        const target = e.target;
                        // Radio and Checkbox focus class
                        if (target instanceof HTMLInputElement && ['radio', 'checkbox'].includes(target.type)) {
                            // TAB, check if tabbing to radio or checkbox.
                            if (Utils.keys.TAB.includes(e.key)) {
                                target.classList.add('tabbed');
                                target.addEventListener('blur', () => target.classList.remove('tabbed'), {
                                    once: true
                                });
                            }
                        }
                    });
                    document
                        .querySelectorAll('.materialize-textarea')
                        .forEach((textArea) => {
                        Forms.InitTextarea(textArea);
                    });
                    // File Input Path
                    document
                        .querySelectorAll('.file-field input[type="file"]')
                        .forEach((fileInput) => {
                        Forms.InitFileInputPath(fileInput);
                    });
                });
        }
        static InitTextarea(textarea) {
            // Save Data in Element
            textarea.setAttribute('original-height', textarea.getBoundingClientRect().height.toString());
            textarea.setAttribute('previous-length', (textarea.value || '').length.toString());
            Forms.textareaAutoResize(textarea);
            textarea.addEventListener('input', (e) => Forms.textareaAutoResize(e.target));
            textarea.addEventListener('keyup', (e) => Forms.textareaAutoResize(e.target));
            textarea.addEventListener('keydown', (e) => Forms.textareaAutoResize(e.target));
        }
        static InitFileInputPath(fileInput) {
            fileInput.addEventListener('change', () => {
                const fileField = fileInput.closest('.file-field');
                const pathInput = fileField.querySelector('input.file-path');
                const files = fileInput.files;
                const filenames = [];
                for (let i = 0; i < files.length; i++) {
                    filenames.push(files[i].name);
                }
                pathInput.value = filenames.join(', ');
                pathInput.dispatchEvent(new Event('change', { bubbles: true, cancelable: true, composed: true }));
            });
        }
    }

    const _defaults$k = {
        inDuration: 275,
        outDuration: 200,
        onOpenStart: null,
        onOpenEnd: null,
        onCloseStart: null,
        onCloseEnd: null
    };
    class Materialbox extends Component {
        /** If the materialbox overlay is showing. */
        overlayActive;
        /** If the materialbox is no longer being animated. */
        doneAnimating;
        /** Caption, if specified. */
        caption;
        /** Original width of image. */
        originalWidth;
        /** Original height of image. */
        originalHeight;
        originInlineStyles;
        placeholder;
        _changedAncestorList;
        newHeight;
        newWidth;
        windowWidth;
        windowHeight;
        attrWidth;
        attrHeight;
        _overlay;
        _photoCaption;
        constructor(el, options) {
            super(el, options, Materialbox);
            this.el['M_Materialbox'] = this;
            this.options = {
                ...Materialbox.defaults,
                ...options
            };
            this.overlayActive = false;
            this.doneAnimating = true;
            this.placeholder = document.createElement('div');
            this.placeholder.classList.add('material-placeholder');
            this.originalWidth = 0;
            this.originalHeight = 0;
            this.originInlineStyles = this.el.getAttribute('style');
            this.caption = this.el.getAttribute('data-caption') || '';
            this.el.tabIndex = 0;
            // Wrap
            this.el.before(this.placeholder);
            this.placeholder.append(this.el);
            this._setupEventHandlers();
        }
        static get defaults() {
            return _defaults$k;
        }
        /**
         * Initializes instances of MaterialBox.
         * @param els HTML elements.
         * @param options Component options.
         */
        static init(els, options = {}) {
            return super.init(els, options, Materialbox);
        }
        static getInstance(el) {
            return el['M_Materialbox'];
        }
        destroy() {
            this._removeEventHandlers();
            this.el['M_Materialbox'] = undefined;
            // Unwrap image
            //this.placeholder.after(this.el).remove();
            this.placeholder.remove();
            this.el.removeAttribute('style');
        }
        _setupEventHandlers() {
            this.el.addEventListener('click', this._handleMaterialboxClick);
            this.el.addEventListener('keypress', this._handleMaterialboxKeypress);
        }
        _removeEventHandlers() {
            this.el.removeEventListener('click', this._handleMaterialboxClick);
            this.el.removeEventListener('keypress', this._handleMaterialboxKeypress);
        }
        _handleMaterialboxClick = () => {
            this._handleMaterialboxToggle();
        };
        _handleMaterialboxKeypress = (e) => {
            if (Utils.keys.ENTER.includes(e.key)) {
                this._handleMaterialboxToggle();
            }
        };
        _handleMaterialboxToggle = () => {
            // If already modal, return to original
            if (this.doneAnimating === false || (this.overlayActive && this.doneAnimating))
                this.close();
            else
                this.open();
        };
        _handleWindowScroll = () => {
            if (this.overlayActive)
                this.close();
        };
        _handleWindowResize = () => {
            if (this.overlayActive)
                this.close();
        };
        _handleWindowEscape = (e) => {
            if (Utils.keys.ESC.includes(e.key) && this.doneAnimating && this.overlayActive)
                this.close();
        };
        _makeAncestorsOverflowVisible() {
            this._changedAncestorList = [];
            let ancestor = this.placeholder.parentNode;
            while (ancestor !== null && ancestor !== document) {
                const curr = ancestor;
                if (curr.style.overflow !== 'visible') {
                    curr.style.overflow = 'visible';
                    this._changedAncestorList.push(curr);
                }
                ancestor = ancestor.parentNode;
            }
        }
        _offset(el) {
            const box = el.getBoundingClientRect();
            const docElem = document.documentElement;
            return {
                top: box.top + window.scrollY - docElem.clientTop,
                left: box.left + window.scrollX - docElem.clientLeft
            };
        }
        _updateVars() {
            this.windowWidth = window.innerWidth;
            this.windowHeight = window.innerHeight;
            this.caption = this.el.getAttribute('data-caption') || '';
        }
        // Image
        _animateImageIn() {
            this.el.style.maxHeight = this.newHeight.toString() + 'px';
            this.el.style.maxWidth = this.newWidth.toString() + 'px';
            const duration = this.options.inDuration;
            // from
            this.el.style.transition = 'none';
            this.el.style.height = this.originalHeight + 'px';
            this.el.style.width = this.originalWidth + 'px';
            setTimeout(() => {
                // easeOutQuad
                this.el.style.transition = `height ${duration}ms ease,
        width ${duration}ms ease,
        left ${duration}ms ease,
        top ${duration}ms ease
      `;
                // to
                this.el.style.height = this.newHeight + 'px';
                this.el.style.width = this.newWidth + 'px';
                this.el.style.left =
                    Utils.getDocumentScrollLeft() +
                        this.windowWidth / 2 -
                        this._offset(this.placeholder).left -
                        this.newWidth / 2 +
                        'px';
                this.el.style.top =
                    Utils.getDocumentScrollTop() +
                        this.windowHeight / 2 -
                        this._offset(this.placeholder).top -
                        this.newHeight / 2 +
                        'px';
            }, 1);
            setTimeout(() => {
                this.doneAnimating = true;
                if (typeof this.options.onOpenEnd === 'function')
                    this.options.onOpenEnd.call(this, this.el);
            }, duration);
            /*
            anim({
              targets: this.el, // image
              height: [this.originalHeight, this.newHeight],
              width: [this.originalWidth, this.newWidth],
              left:
                Utils.getDocumentScrollLeft() +
                this.windowWidth / 2 -
                this._offset(this.placeholder).left -
                this.newWidth / 2,
              top:
                Utils.getDocumentScrollTop() +
                this.windowHeight / 2 -
                this._offset(this.placeholder).top -
                this.newHeight / 2,
        
              duration: this.options.inDuration,
              easing: 'easeOutQuad',
              complete: () => {
                this.doneAnimating = true;
                if (typeof this.options.onOpenEnd === 'function') this.options.onOpenEnd.call(this, this.el);
              }
            });
            */
        }
        _animateImageOut() {
            const duration = this.options.outDuration;
            // easeOutQuad
            this.el.style.transition = `height ${duration}ms ease,
      width ${duration}ms ease,
      left ${duration}ms ease,
      top ${duration}ms ease
    `;
            // to
            this.el.style.height = this.originalWidth + 'px';
            this.el.style.width = this.originalWidth + 'px';
            this.el.style.left = '0';
            this.el.style.top = '0';
            setTimeout(() => {
                this.placeholder.style.height = '';
                this.placeholder.style.width = '';
                this.placeholder.style.position = '';
                this.placeholder.style.top = '';
                this.placeholder.style.left = '';
                // Revert to width or height attribute
                if (this.attrWidth)
                    this.el.setAttribute('width', this.attrWidth.toString());
                if (this.attrHeight)
                    this.el.setAttribute('height', this.attrHeight.toString());
                this.el.removeAttribute('style');
                if (this.originInlineStyles)
                    this.el.setAttribute('style', this.originInlineStyles);
                // Remove class
                this.el.classList.remove('active');
                this.doneAnimating = true;
                // Remove overflow overrides on ancestors
                this._changedAncestorList.forEach((anchestor) => (anchestor.style.overflow = ''));
                // onCloseEnd callback
                if (typeof this.options.onCloseEnd === 'function')
                    this.options.onCloseEnd.call(this, this.el);
            }, duration);
        }
        // Caption
        _addCaption() {
            this._photoCaption = document.createElement('div');
            this._photoCaption.classList.add('materialbox-caption');
            this._photoCaption.innerText = this.caption;
            document.body.append(this._photoCaption);
            this._photoCaption.style.display = 'inline';
            // Animate
            this._photoCaption.style.transition = 'none';
            this._photoCaption.style.opacity = '0';
            const duration = this.options.inDuration;
            setTimeout(() => {
                this._photoCaption.style.transition = `opacity ${duration}ms ease`;
                this._photoCaption.style.opacity = '1';
            }, 1);
        }
        _removeCaption() {
            const duration = this.options.outDuration;
            this._photoCaption.style.transition = `opacity ${duration}ms ease`;
            this._photoCaption.style.opacity = '0';
            setTimeout(() => {
                this._photoCaption.remove();
            }, duration);
        }
        // Overlay
        _addOverlay() {
            this._overlay = document.createElement('div');
            this._overlay.id = 'materialbox-overlay';
            this._overlay.addEventListener('click', () => {
                if (this.doneAnimating)
                    this.close();
            }, { once: true });
            // Put before in origin image to preserve z-index layering.
            this.el.before(this._overlay);
            // Set dimensions if needed
            const overlayOffset = this._overlay.getBoundingClientRect();
            this._overlay.style.width = this.windowWidth + 'px';
            this._overlay.style.height = this.windowHeight + 'px';
            this._overlay.style.left = -1 * overlayOffset.left + 'px';
            this._overlay.style.top = -1 * overlayOffset.top + 'px';
            // Animate
            this._overlay.style.transition = 'none';
            this._overlay.style.opacity = '0';
            const duration = this.options.inDuration;
            setTimeout(() => {
                this._overlay.style.transition = `opacity ${duration}ms ease`;
                this._overlay.style.opacity = '1';
            }, 1);
        }
        _removeOverlay() {
            const duration = this.options.outDuration;
            this._overlay.style.transition = `opacity ${duration}ms ease`;
            this._overlay.style.opacity = '0';
            setTimeout(() => {
                this.overlayActive = false;
                this._overlay.remove();
            }, duration);
        }
        /**
         * Open materialbox.
         */
        open = () => {
            this._updateVars();
            this.originalWidth = this.el.getBoundingClientRect().width;
            this.originalHeight = this.el.getBoundingClientRect().height;
            // Set states
            this.doneAnimating = false;
            this.el.classList.add('active');
            this.overlayActive = true;
            // onOpenStart callback
            if (typeof this.options.onOpenStart === 'function')
                this.options.onOpenStart.call(this, this.el);
            // Set positioning for placeholder
            this.placeholder.style.width = this.placeholder.getBoundingClientRect().width + 'px';
            this.placeholder.style.height = this.placeholder.getBoundingClientRect().height + 'px';
            this.placeholder.style.position = 'relative';
            this.placeholder.style.top = '0';
            this.placeholder.style.left = '0';
            this._makeAncestorsOverflowVisible();
            // Set css on origin
            this.el.style.position = 'absolute';
            this.el.style.zIndex = '1000';
            this.el.style.willChange = 'left, top, width, height';
            // Change from width or height attribute to css
            this.attrWidth = this.el.getAttribute('width');
            this.attrHeight = this.el.getAttribute('height');
            if (this.attrWidth) {
                this.el.style.width = this.attrWidth + 'px';
                this.el.removeAttribute('width');
            }
            if (this.attrHeight) {
                this.el.style.width = this.attrHeight + 'px';
                this.el.removeAttribute('height');
            }
            this._addOverlay();
            // Add and animate caption if it exists
            if (this.caption !== '')
                this._addCaption();
            // Resize Image
            const widthPercent = this.originalWidth / this.windowWidth;
            const heightPercent = this.originalHeight / this.windowHeight;
            this.newWidth = 0;
            this.newHeight = 0;
            if (widthPercent > heightPercent) {
                // Width first
                const ratio = this.originalHeight / this.originalWidth;
                this.newWidth = this.windowWidth * 0.9;
                this.newHeight = this.windowWidth * 0.9 * ratio;
            }
            else {
                // Height first
                const ratio = this.originalWidth / this.originalHeight;
                this.newWidth = this.windowHeight * 0.9 * ratio;
                this.newHeight = this.windowHeight * 0.9;
            }
            this._animateImageIn();
            // Handle Exit triggers
            window.addEventListener('scroll', this._handleWindowScroll);
            window.addEventListener('resize', this._handleWindowResize);
            window.addEventListener('keyup', this._handleWindowEscape);
        };
        /**
         * Close materialbox.
         */
        close = () => {
            this._updateVars();
            this.doneAnimating = false;
            // onCloseStart callback
            if (typeof this.options.onCloseStart === 'function')
                this.options.onCloseStart.call(this, this.el);
            //anim.remove(this.el);
            //anim.remove(this._overlay);
            //if (this.caption !== '') anim.remove(this._photoCaption);
            // disable exit handlers
            window.removeEventListener('scroll', this._handleWindowScroll);
            window.removeEventListener('resize', this._handleWindowResize);
            window.removeEventListener('keyup', this._handleWindowEscape);
            this._removeOverlay();
            this._animateImageOut();
            if (this.caption !== '')
                this._removeCaption();
        };
    }

    const _defaults$j = {
        opacity: 0.5,
        inDuration: 250,
        outDuration: 250,
        onOpenStart: null,
        onOpenEnd: null,
        onCloseStart: null,
        onCloseEnd: null,
        preventScrolling: true,
        dismissible: true,
        startingTop: '4%',
        endingTop: '10%'
    };
    class Modal extends Component {
        constructor(el, options) {
            super(el, options, Modal);
            this.el['M_Modal'] = this;
            this.options = {
                ...Modal.defaults,
                ...options
            };
            this.el.tabIndex = 0;
            this._setupEventHandlers();
        }
        static get defaults() {
            return _defaults$j;
        }
        static init(els, options = {}) {
            return super.init(els, options, Modal);
        }
        static getInstance(el) {
            return el['M_Modal'];
        }
        destroy() { }
        _setupEventHandlers() { }
        _removeEventHandlers() { }
        _handleTriggerClick() { }
        _handleOverlayClick() { }
        _handleModalCloseClick() { }
        _handleKeydown() { }
        _handleFocus() { }
        open() {
            return this;
        }
        close() {
            return this;
        }
        // Experimental!
        static #createHtml(config) {
            return `<dialog id="modal1" class="modal">
      ${config.header ? '<div class="modal-header">' + config.header + '</div>' : ''}
      <div class="modal-content">
        ${config.content}
      </div>
      ${config.header ? '<div class="modal-footer">' + config.footer + '</div>' : ''}
    </dialog>`;
        }
        static #createHtmlElement(config) {
            const dialog = document.createElement('dialog');
            dialog.id = config.id;
            return dialog;
        }
        static create(config) {
            return this.#createHtmlElement(config);
        }
        static { }
    }

    const _defaults$i = {
        edge: 'left',
        draggable: true,
        dragTargetWidth: '10px',
        inDuration: 250,
        outDuration: 200,
        onOpenStart: null,
        onOpenEnd: null,
        onCloseStart: null,
        onCloseEnd: null,
        preventScrolling: true
    };
    class Sidenav extends Component {
        id;
        /** Describes open/close state of Sidenav. */
        isOpen;
        /** Describes if sidenav is fixed. */
        isFixed;
        /** Describes if Sidenav is being dragged. */
        isDragged;
        lastWindowWidth;
        lastWindowHeight;
        static _sidenavs;
        _overlay;
        dragTarget;
        _startingXpos;
        _xPos;
        _time;
        _width;
        _initialScrollTop;
        _verticallyScrolling;
        deltaX;
        velocityX;
        percentOpen;
        constructor(el, options) {
            super(el, options, Sidenav);
            this.el['M_Sidenav'] = this;
            this.options = {
                ...Sidenav.defaults,
                ...options
            };
            this.id = this.el.id;
            this.isOpen = false;
            this.isFixed = this.el.classList.contains('sidenav-fixed');
            this.isDragged = false;
            // Window size variables for window resize checks
            this.lastWindowWidth = window.innerWidth;
            this.lastWindowHeight = window.innerHeight;
            this._createOverlay();
            this._createDragTarget();
            this._setupEventHandlers();
            this._setupClasses();
            this._setupFixed();
            Sidenav._sidenavs.push(this);
        }
        static get defaults() {
            return _defaults$i;
        }
        /**
         * Initializes instances of Sidenav.
         * @param els HTML elements.
         * @param options Component options.
         */
        static init(els, options = {}) {
            return super.init(els, options, Sidenav);
        }
        static getInstance(el) {
            return el['M_Sidenav'];
        }
        destroy() {
            this._removeEventHandlers();
            this._enableBodyScrolling();
            this._overlay.parentNode.removeChild(this._overlay);
            this.dragTarget.parentNode.removeChild(this.dragTarget);
            this.el['M_Sidenav'] = undefined;
            this.el.style.transform = '';
            const index = Sidenav._sidenavs.indexOf(this);
            if (index >= 0) {
                Sidenav._sidenavs.splice(index, 1);
            }
        }
        _createOverlay() {
            this._overlay = document.createElement('div');
            this._overlay.classList.add('sidenav-overlay');
            this._overlay.addEventListener('click', this.close);
            document.body.appendChild(this._overlay);
        }
        _setupEventHandlers() {
            if (Sidenav._sidenavs.length === 0) {
                document.body.addEventListener('click', this._handleTriggerClick);
            }
            const passiveIfSupported = null;
            this.dragTarget.addEventListener('touchmove', this._handleDragTargetDrag, passiveIfSupported);
            this.dragTarget.addEventListener('touchend', this._handleDragTargetRelease);
            this._overlay.addEventListener('touchmove', this._handleCloseDrag, passiveIfSupported);
            this._overlay.addEventListener('touchend', this._handleCloseRelease);
            this.el.addEventListener('touchmove', this._handleCloseDrag); // , passiveIfSupported);
            this.el.addEventListener('touchend', this._handleCloseRelease);
            this.el.addEventListener('click', this._handleCloseTriggerClick);
            // Add resize for side nav fixed
            if (this.isFixed) {
                window.addEventListener('resize', this._handleWindowResize);
            }
            /* Set aria-hidden state */
            this._setAriaHidden();
            this._setTabIndex();
        }
        _removeEventHandlers() {
            if (Sidenav._sidenavs.length === 1) {
                document.body.removeEventListener('click', this._handleTriggerClick);
            }
            this.dragTarget.removeEventListener('touchmove', this._handleDragTargetDrag);
            this.dragTarget.removeEventListener('touchend', this._handleDragTargetRelease);
            this._overlay.removeEventListener('touchmove', this._handleCloseDrag);
            this._overlay.removeEventListener('touchend', this._handleCloseRelease);
            this.el.removeEventListener('touchmove', this._handleCloseDrag);
            this.el.removeEventListener('touchend', this._handleCloseRelease);
            this.el.removeEventListener('click', this._handleCloseTriggerClick);
            // Remove resize for side nav fixed
            if (this.isFixed) {
                window.removeEventListener('resize', this._handleWindowResize);
            }
        }
        _handleTriggerClick(e) {
            const trigger = e.target.closest('.sidenav-trigger');
            if (e.target && trigger) {
                const sidenavId = Utils.getIdFromTrigger(trigger);
                const sidenavInstance = document.getElementById(sidenavId)['M_Sidenav'];
                if (sidenavInstance) {
                    sidenavInstance.open();
                }
                e.preventDefault();
            }
        }
        // Set variables needed at the beginning of drag and stop any current transition.
        _startDrag(e) {
            const clientX = e.targetTouches[0].clientX;
            this.isDragged = true;
            this._startingXpos = clientX;
            this._xPos = this._startingXpos;
            this._time = Date.now();
            this._width = this.el.getBoundingClientRect().width;
            this._overlay.style.display = 'block';
            this._initialScrollTop = this.isOpen ? this.el.scrollTop : Utils.getDocumentScrollTop();
            this._verticallyScrolling = false;
        }
        //Set variables needed at each drag move update tick
        _dragMoveUpdate(e) {
            const clientX = e.targetTouches[0].clientX;
            const currentScrollTop = this.isOpen ? this.el.scrollTop : Utils.getDocumentScrollTop();
            this.deltaX = Math.abs(this._xPos - clientX);
            this._xPos = clientX;
            this.velocityX = this.deltaX / (Date.now() - this._time);
            this._time = Date.now();
            if (this._initialScrollTop !== currentScrollTop) {
                this._verticallyScrolling = true;
            }
        }
        _handleDragTargetDrag = (e) => {
            // Check if draggable
            if (!this._isDraggable())
                return;
            let totalDeltaX = this._calculateDelta(e);
            const dragDirection = totalDeltaX > 0 ? 'right' : 'left';
            // Don't allow totalDeltaX to exceed Sidenav width or be dragged in the opposite direction
            totalDeltaX = Math.min(this._width, Math.abs(totalDeltaX));
            if (this.options.edge === dragDirection) {
                totalDeltaX = 0;
            }
            /**
             * transformX is the drag displacement
             * transformPrefix is the initial transform placement
             * Invert values if Sidenav is right edge
             */
            let transformX = totalDeltaX;
            let transformPrefix = 'translateX(-100%)';
            if (this.options.edge === 'right') {
                transformPrefix = 'translateX(100%)';
                transformX = -transformX;
            }
            // Calculate open/close percentage of sidenav, with open = 1 and close = 0
            this.percentOpen = Math.min(1, totalDeltaX / this._width);
            // Set transform and opacity styles
            this.el.style.transform = `${transformPrefix} translateX(${transformX}px)`;
            this._overlay.style.opacity = this.percentOpen.toString();
        };
        _handleDragTargetRelease = () => {
            if (this.isDragged) {
                if (this.percentOpen > 0.2) {
                    this.open();
                }
                else {
                    this._animateOut();
                }
                this.isDragged = false;
                this._verticallyScrolling = false;
            }
        };
        _handleCloseDrag = (e) => {
            // Check if open and draggable
            if (!this.isOpen || !this._isDraggable())
                return;
            let totalDeltaX = this._calculateDelta(e);
            // dragDirection is the attempted user drag direction
            const dragDirection = totalDeltaX > 0 ? 'right' : 'left';
            totalDeltaX = Math.min(this._width, Math.abs(totalDeltaX));
            if (this.options.edge !== dragDirection) {
                totalDeltaX = 0;
            }
            let transformX = -totalDeltaX;
            if (this.options.edge === 'right') {
                transformX = -transformX;
            }
            // Calculate open/close percentage of sidenav, with open = 1 and close = 0
            this.percentOpen = Math.min(1, 1 - totalDeltaX / this._width);
            // Set transform and opacity styles
            this.el.style.transform = `translateX(${transformX}px)`;
            this._overlay.style.opacity = this.percentOpen.toString();
        };
        _calculateDelta = (e) => {
            // If not being dragged, set initial drag start variables
            if (!this.isDragged) {
                this._startDrag(e);
            }
            // Run touchmove updates
            this._dragMoveUpdate(e);
            // Calculate raw deltaX
            return this._xPos - this._startingXpos;
        };
        _handleCloseRelease = () => {
            if (this.isOpen && this.isDragged) {
                if (this.percentOpen > 0.8) {
                    this._animateIn();
                }
                else {
                    this.close();
                }
                this.isDragged = false;
                this._verticallyScrolling = false;
            }
        };
        // Handles closing of Sidenav when element with class .sidenav-close
        _handleCloseTriggerClick = (e) => {
            const closeTrigger = e.target.closest('.sidenav-close');
            if (closeTrigger && !this._isCurrentlyFixed()) {
                this.close();
            }
        };
        _handleWindowResize = () => {
            // Only handle horizontal resizes
            if (this.lastWindowWidth !== window.innerWidth) {
                if (window.innerWidth > 992) {
                    this.open();
                }
                else {
                    this.close();
                }
            }
            this.lastWindowWidth = window.innerWidth;
            this.lastWindowHeight = window.innerHeight;
        };
        _setupClasses() {
            if (this.options.edge === 'right') {
                this.el.classList.add('right-aligned');
                this.dragTarget.classList.add('right-aligned');
            }
        }
        _removeClasses() {
            this.el.classList.remove('right-aligned');
            this.dragTarget.classList.remove('right-aligned');
        }
        _setupFixed() {
            if (this._isCurrentlyFixed())
                this.open();
        }
        _isDraggable() {
            return this.options.draggable && !this._isCurrentlyFixed() && !this._verticallyScrolling;
        }
        _isCurrentlyFixed() {
            return this.isFixed && window.innerWidth > 992;
        }
        _createDragTarget() {
            const dragTarget = document.createElement('div');
            dragTarget.classList.add('drag-target');
            dragTarget.style.width = this.options.dragTargetWidth;
            document.body.appendChild(dragTarget);
            this.dragTarget = dragTarget;
        }
        _preventBodyScrolling() {
            document.body.style.overflow = 'hidden';
        }
        _enableBodyScrolling() {
            document.body.style.overflow = '';
        }
        /**
         * Opens Sidenav.
         */
        open = () => {
            if (this.isOpen === true)
                return;
            this.isOpen = true;
            // Run onOpenStart callback
            if (typeof this.options.onOpenStart === 'function') {
                this.options.onOpenStart.call(this, this.el);
            }
            // Handle fixed Sidenav
            if (this._isCurrentlyFixed()) {
                // Show if fixed
                this.el.style.transform = 'translateX(0)';
                this._enableBodyScrolling();
                this._overlay.style.display = 'none';
            }
            // Handle non-fixed Sidenav
            else {
                if (this.options.preventScrolling)
                    this._preventBodyScrolling();
                if (!this.isDragged || this.percentOpen != 1)
                    this._animateIn();
                /* Set aria-hidden state */
                this._setAriaHidden();
                this._setTabIndex();
            }
        };
        /**
         * Closes Sidenav.
         */
        close = () => {
            if (this.isOpen === false)
                return;
            this.isOpen = false;
            // Run onCloseStart callback
            if (typeof this.options.onCloseStart === 'function') {
                this.options.onCloseStart.call(this, this.el);
            }
            // Handle fixed Sidenav
            if (this._isCurrentlyFixed()) {
                const transformX = this.options.edge === 'left' ? '-105%' : '105%';
                this.el.style.transform = `translateX(${transformX})`;
            }
            // Handle non-fixed Sidenav
            else {
                this._enableBodyScrolling();
                if (!this.isDragged || this.percentOpen != 0) {
                    this._animateOut();
                }
                else {
                    this._overlay.style.display = 'none';
                }
                /* Set aria-hidden state */
                this._setAriaHidden();
                this._setTabIndex();
            }
        };
        _animateIn() {
            this._animateSidenavIn();
            this._animateOverlayIn();
        }
        _animateOut() {
            this._animateSidenavOut();
            this._animateOverlayOut();
        }
        _animateSidenavIn() {
            let slideOutPercent = this.options.edge === 'left' ? -1 : 1;
            if (this.isDragged) {
                slideOutPercent =
                    this.options.edge === 'left'
                        ? slideOutPercent + this.percentOpen
                        : slideOutPercent - this.percentOpen;
            }
            const duration = this.options.inDuration;
            // from
            this.el.style.transition = 'none';
            this.el.style.transform = 'translateX(' + slideOutPercent * 100 + '%)';
            setTimeout(() => {
                this.el.style.transition = `transform ${duration}ms ease`; // easeOutQuad
                // to
                this.el.style.transform = 'translateX(0)';
            }, 1);
            setTimeout(() => {
                if (typeof this.options.onOpenEnd === 'function')
                    this.options.onOpenEnd.call(this, this.el);
            }, duration);
        }
        _animateSidenavOut() {
            const endPercent = this.options.edge === 'left' ? -1 : 1;
            // let slideOutPercent = 0;
            // if (this.isDragged) {
            //   // @todo unused variable
            //   slideOutPercent =
            //     this.options.edge === 'left'
            //       ? endPercent + this.percentOpen
            //       : endPercent - this.percentOpen;
            // }
            const duration = this.options.outDuration;
            this.el.style.transition = `transform ${duration}ms ease`; // easeOutQuad
            // to
            this.el.style.transform = 'translateX(' + endPercent * 100 + '%)';
            setTimeout(() => {
                if (typeof this.options.onCloseEnd === 'function')
                    this.options.onCloseEnd.call(this, this.el);
            }, duration);
        }
        _animateOverlayIn() {
            let start = 0;
            if (this.isDragged)
                start = this.percentOpen;
            else
                this._overlay.style.display = 'block';
            // Animation
            const duration = this.options.inDuration;
            // from
            this._overlay.style.transition = 'none';
            this._overlay.style.opacity = start.toString();
            // easeOutQuad
            setTimeout(() => {
                this._overlay.style.transition = `opacity ${duration}ms ease`;
                // to
                this._overlay.style.opacity = '1';
            }, 1);
        }
        _animateOverlayOut() {
            const duration = this.options.outDuration;
            // easeOutQuad
            this._overlay.style.transition = `opacity ${duration}ms ease`;
            // to
            this._overlay.style.opacity = '0';
            setTimeout(() => {
                this._overlay.style.display = 'none';
            }, duration);
        }
        _setAriaHidden = () => {
            this.el.ariaHidden = this.isOpen ? 'false' : 'true';
            const navWrapper = document.querySelector('.nav-wrapper ul');
            if (navWrapper)
                navWrapper.ariaHidden = this.isOpen.toString();
        };
        _setTabIndex = () => {
            const navLinks = document.querySelectorAll('.nav-wrapper ul li a');
            const sideNavLinks = document.querySelectorAll('.sidenav li a');
            if (navLinks)
                navLinks.forEach((navLink) => {
                    navLink.tabIndex = this.isOpen ? -1 : 0;
                });
            if (sideNavLinks)
                sideNavLinks.forEach((sideNavLink) => {
                    sideNavLink.tabIndex = this.isOpen ? 0 : -1;
                });
        };
        static {
            Sidenav._sidenavs = [];
        }
    }

    const _defaults$h = {
        indicators: true,
        height: 400,
        duration: 500,
        interval: 6000,
        pauseOnFocus: true,
        pauseOnHover: true,
        indicatorLabelFunc: null // Function which will generate a label for the indicators (ARIA)
    };
    class Slider extends Component {
        /** Index of current slide. */
        activeIndex;
        interval;
        eventPause;
        _slider;
        _slides;
        _activeSlide;
        _indicators;
        _hovered;
        _focused;
        _focusCurrent;
        _sliderId;
        constructor(el, options) {
            super(el, options, Slider);
            this.el['M_Slider'] = this;
            this.options = {
                ...Slider.defaults,
                ...options
            };
            // init props
            this.interval = null;
            this.eventPause = false;
            this._hovered = false;
            this._focused = false;
            this._focusCurrent = false;
            // setup
            this._slider = this.el.querySelector('.slides');
            this._slides = Array.from(this._slider.querySelectorAll('li'));
            this.activeIndex = this._slides.findIndex((li) => li.classList.contains('active'));
            if (this.activeIndex !== -1) {
                this._activeSlide = this._slides[this.activeIndex];
            }
            this._setSliderHeight();
            // Sets element id if it does not have one
            if (this._slider.hasAttribute('id'))
                this._sliderId = this._slider.getAttribute('id');
            else {
                this._sliderId = 'slider-' + Utils.guid();
                this._slider.setAttribute('id', this._sliderId);
            }
            const placeholderBase64 = 'data:image/gif;base64,R0lGODlhAQABAIABAP///wAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';
            // Set initial positions of captions
            this._slides.forEach((slide) => {
                // Caption
                //const caption = <HTMLElement|null>slide.querySelector('.caption');
                //if (caption) this._animateCaptionIn(caption, 0);
                // Set Images as Background Images
                const img = slide.querySelector('img');
                if (img) {
                    if (img.src !== placeholderBase64) {
                        img.style.backgroundImage = 'url(' + img.src + ')';
                        img.src = placeholderBase64;
                    }
                }
                // Sets slide as focusable by code
                if (!slide.hasAttribute('tabindex'))
                    slide.setAttribute('tabindex', '-1');
                // Removes initial visibility from "inactive" slides
                slide.style.visibility = 'hidden';
            });
            this._setupIndicators();
            // Show active slide
            if (this._activeSlide) {
                this._activeSlide.style.display = 'block';
                this._activeSlide.style.visibility = 'visible';
            }
            else {
                this.activeIndex = 0;
                this._slides[0].classList.add('active');
                this._slides[0].style.visibility = 'visible';
                this._activeSlide = this._slides[0];
                this._animateSlide(this._slides[0], true);
                // Update indicators
                if (this.options.indicators) {
                    this._indicators[this.activeIndex].children[0].classList.add('active');
                }
            }
            this._setupEventHandlers();
            // auto scroll
            this.start();
        }
        static get defaults() {
            return _defaults$h;
        }
        /**
         * Initializes instances of Slider.
         * @param els HTML elements.
         * @param options Component options.
         */
        static init(els, options = {}) {
            return super.init(els, options, Slider);
        }
        static getInstance(el) {
            return el['M_Slider'];
        }
        destroy() {
            this.pause();
            this._removeIndicators();
            this._removeEventHandlers();
            this.el['M_Slider'] = undefined;
        }
        _setupEventHandlers() {
            if (this.options.pauseOnFocus) {
                this.el.addEventListener('focusin', this._handleAutoPauseFocus);
                this.el.addEventListener('focusout', this._handleAutoStartFocus);
            }
            if (this.options.pauseOnHover) {
                this.el.addEventListener('mouseenter', this._handleAutoPauseHover);
                this.el.addEventListener('mouseleave', this._handleAutoStartHover);
            }
            if (this.options.indicators) {
                this._indicators.forEach((el) => {
                    el.addEventListener('click', this._handleIndicatorClick);
                });
            }
        }
        _removeEventHandlers() {
            if (this.options.pauseOnFocus) {
                this.el.removeEventListener('focusin', this._handleAutoPauseFocus);
                this.el.removeEventListener('focusout', this._handleAutoStartFocus);
            }
            if (this.options.pauseOnHover) {
                this.el.removeEventListener('mouseenter', this._handleAutoPauseHover);
                this.el.removeEventListener('mouseleave', this._handleAutoStartHover);
            }
            if (this.options.indicators) {
                this._indicators.forEach((el) => {
                    el.removeEventListener('click', this._handleIndicatorClick);
                });
            }
        }
        _handleIndicatorClick = (e) => {
            const el = e.target.parentElement;
            const currIndex = [...el.parentNode.children].indexOf(el);
            this._focusCurrent = true;
            this.set(currIndex);
        };
        _handleAutoPauseHover = () => {
            this._hovered = true;
            if (this.interval != null) {
                this._pause(true);
            }
        };
        _handleAutoPauseFocus = () => {
            this._focused = true;
            if (this.interval != null) {
                this._pause(true);
            }
        };
        _handleAutoStartHover = () => {
            this._hovered = false;
            if (!(this.options.pauseOnFocus && this._focused) && this.eventPause) {
                this.start();
            }
        };
        _handleAutoStartFocus = () => {
            this._focused = false;
            if (!(this.options.pauseOnHover && this._hovered) && this.eventPause) {
                this.start();
            }
        };
        _handleInterval = () => {
            const activeElem = this._slider.querySelector('.active');
            let newActiveIndex = [...activeElem.parentNode.children].indexOf(activeElem);
            if (this._slides.length === newActiveIndex + 1)
                newActiveIndex = 0; // loop to start
            else
                newActiveIndex += 1;
            this.set(newActiveIndex);
        };
        _animateSlide(slide, isDirectionIn) {
            let dx = 0, dy = 0;
            // from
            slide.style.opacity = isDirectionIn ? '0' : '1';
            setTimeout(() => {
                slide.style.transition = `opacity ${this.options.duration}ms ease`;
                // to
                slide.style.opacity = isDirectionIn ? '1' : '0';
            }, 1);
            // Caption
            const caption = slide.querySelector('.caption');
            if (!caption)
                return;
            if (caption.classList.contains('center-align'))
                dy = -100;
            else if (caption.classList.contains('right-align'))
                dx = 100;
            else if (caption.classList.contains('left-align'))
                dx = -100;
            // from
            caption.style.opacity = isDirectionIn ? '0' : '1';
            caption.style.transform = isDirectionIn ? `translate(${dx}px, ${dy}px)` : `translate(0, 0)`;
            setTimeout(() => {
                caption.style.transition = `opacity ${this.options.duration}ms ease, transform ${this.options.duration}ms ease`;
                // to
                caption.style.opacity = isDirectionIn ? '1' : '0';
                caption.style.transform = isDirectionIn ? `translate(0, 0)` : `translate(${dx}px, ${dy}px)`;
            }, this.options.duration); // delay
        }
        _setSliderHeight() {
            // If fullscreen, do nothing
            if (!this.el.classList.contains('fullscreen')) {
                if (this.options.indicators) {
                    // Add height if indicators are present
                    this.el.style.height = this.options.height + 40 + 'px'; //.css('height', this.options.height + 40 + 'px');
                }
                else {
                    this.el.style.height = this.options.height + 'px';
                }
                this._slider.style.height = this.options.height + 'px';
            }
        }
        _setupIndicators() {
            if (this.options.indicators) {
                const ul = document.createElement('ul');
                ul.classList.add('indicators');
                const arrLi = [];
                this._slides.forEach((el, i) => {
                    const label = this.options.indicatorLabelFunc
                        ? this.options.indicatorLabelFunc.call(this, i + 1, i === 0)
                        : `${i + 1}`;
                    const li = document.createElement('li');
                    li.classList.add('indicator-item');
                    li.innerHTML = `<button type="button" class="indicator-item-btn" aria-label="${label}" aria-controls="${this._sliderId}"></button>`;
                    arrLi.push(li);
                    ul.append(li);
                });
                this.el.append(ul);
                this._indicators = arrLi;
            }
        }
        _removeIndicators() {
            this.el.querySelector('ul.indicators').remove(); //find('ul.indicators').remove();
        }
        set(index) {
            // Wrap around indices.
            if (index >= this._slides.length)
                index = 0;
            else if (index < 0)
                index = this._slides.length - 1;
            // Only do if index changes
            if (this.activeIndex === index)
                return;
            this._activeSlide = this._slides[this.activeIndex];
            const _caption = this._activeSlide.querySelector('.caption');
            this._activeSlide.classList.remove('active');
            // Enables every slide
            this._slides.forEach((slide) => (slide.style.visibility = 'visible'));
            //--- Hide active Slide + Caption
            this._activeSlide.style.opacity = '0';
            setTimeout(() => {
                this._slides.forEach((slide) => {
                    if (slide.classList.contains('active'))
                        return;
                    slide.style.opacity = '0';
                    slide.style.transform = 'translate(0, 0)';
                    // Disables invisible slides (for assistive technologies)
                    slide.style.visibility = 'hidden';
                });
            }, this.options.duration);
            // Hide active Caption
            //this._animateCaptionIn(_caption, this.options.duration);
            _caption.style.opacity = '0';
            // Update indicators
            if (this.options.indicators) {
                const activeIndicator = this._indicators[this.activeIndex].children[0];
                const nextIndicator = this._indicators[index].children[0];
                activeIndicator.classList.remove('active');
                nextIndicator.classList.add('active');
                if (typeof this.options.indicatorLabelFunc === 'function') {
                    activeIndicator.ariaLabel = this.options.indicatorLabelFunc.call(this, this.activeIndex, false);
                    nextIndicator.ariaLabel = this.options.indicatorLabelFunc.call(this, index, true);
                }
            }
            //--- Show new Slide + Caption
            this._animateSlide(this._slides[index], true);
            this._slides[index].classList.add('active');
            this.activeIndex = index;
            // Reset interval, if allowed. This check prevents autostart
            // when slider is paused, since it can be changed though indicators.
            if (this.interval != null) {
                this.start();
            }
        }
        _pause(fromEvent) {
            clearInterval(this.interval);
            this.eventPause = fromEvent;
            this.interval = null;
        }
        /**
         * Pause slider autoslide.
         */
        pause = () => {
            this._pause(false);
        };
        /**
         * Start slider autoslide.
         */
        start = () => {
            clearInterval(this.interval);
            this.interval = setInterval(this._handleInterval, this.options.duration + this.options.interval);
            this.eventPause = false;
        };
        /**
         * Move to next slider.
         */
        next = () => {
            let newIndex = this.activeIndex + 1;
            // Wrap around indices.
            if (newIndex >= this._slides.length)
                newIndex = 0;
            else if (newIndex < 0)
                newIndex = this._slides.length - 1;
            this.set(newIndex);
        };
        /**
         * Move to prev slider.
         */
        prev = () => {
            let newIndex = this.activeIndex - 1;
            // Wrap around indices.
            if (newIndex >= this._slides.length)
                newIndex = 0;
            else if (newIndex < 0)
                newIndex = this._slides.length - 1;
            this.set(newIndex);
        };
    }

    const _defaults$g = {
        duration: 300,
        onShow: null,
        swipeable: false,
        responsiveThreshold: Infinity // breakpoint for swipeable
    };
    class Tabs extends Component {
        _tabLinks;
        _index;
        _indicator;
        _tabWidth;
        _tabsWidth;
        _tabsCarousel;
        _activeTabLink;
        _content;
        constructor(el, options) {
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
            if (!this._activeTabLink)
                return;
            if (this.options.swipeable) {
                this._setupSwipeableTabs();
            }
            else {
                this._setupNormalTabs();
            }
            // Setup tabs indicator after content to ensure accurate widths
            this._setTabsAndTabWidth();
            this._createIndicator();
            this._setupEventHandlers();
        }
        static get defaults() {
            return _defaults$g;
        }
        /**
         * Initializes instances of Tabs.
         * @param els HTML elements.
         * @param options Component options.
         */
        static init(els, options = {}) {
            return super.init(els, options, Tabs);
        }
        static getInstance(el) {
            return el['M_Tabs'];
        }
        destroy() {
            this._removeEventHandlers();
            this._indicator?.remove();
            if (this.options.swipeable) {
                if (this._tabsCarousel)
                    this._teardownSwipeableTabs();
            }
            else {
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
            // map vertical scrolling to horizontal scrolling because no scrollbar is shown on desktop
            this.el.addEventListener('wheel', (event) => {
                if (event.deltaY !== 0) {
                    event.preventDefault();
                    this.el.scrollLeft += event.deltaY * 1;
                }
            });
        }
        _removeEventHandlers() {
            window.removeEventListener('resize', this._handleWindowResize);
            this.el.removeEventListener('click', this._handleTabClick);
        }
        _handleWindowResize = () => {
            if (!this._activeTabLink || !this._indicator)
                return;
            this._setTabsAndTabWidth();
            if (this._tabWidth !== 0 && this._tabsWidth !== 0) {
                this._indicator.style.left = this._calcLeftPos(this._activeTabLink) + 'px';
                this._indicator.style.right = this._calcRightPos(this._activeTabLink) + 'px';
            }
        };
        _handleTabClick = (e) => {
            let tabLink = e.target;
            if (!tabLink)
                return;
            let tab = tabLink.parentElement;
            while (tab && !tab.classList.contains('tab')) {
                tabLink = tabLink.parentElement;
                tab = tab.parentElement;
            }
            // Handle click on tab link only
            if (!tabLink || !tab || !tab.classList.contains('tab'))
                return;
            // is disabled?
            if (tab.classList.contains('disabled')) {
                e.preventDefault();
                return;
            }
            // Act as regular link if target attribute is specified.
            if (tabLink.hasAttribute('target'))
                return;
            // Make the old tab inactive.
            this._activeTabLink.classList.remove('active');
            const _oldContent = this._content;
            // Update the variables with the new link and content
            this._activeTabLink = tabLink;
            if (tabLink.hash)
                this._content = document.querySelector(tabLink.hash);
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
            }
            else {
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
            this._indicator.style.left = this._calcLeftPos(this._activeTabLink) + 'px';
            this._indicator.style.right = this._calcRightPos(this._activeTabLink) + 'px';
        }
        _setupActiveTabLink() {
            // If the location.hash matches one of the links, use that as the active tab.
            this._activeTabLink = Array.from(this._tabLinks).find((a) => a.getAttribute('href') === location.hash);
            // If no match is found, use the first link or any with class 'active' as the initial active tab.
            if (!this._activeTabLink) {
                let activeTabLink = this.el.querySelector('li.tab a.active');
                if (!activeTabLink) {
                    activeTabLink = this.el.querySelector('li.tab a');
                }
                this._activeTabLink = activeTabLink;
            }
            if (!this._activeTabLink) {
                this._index = -1;
                return;
            }
            Array.from(this._tabLinks).forEach((a) => a.classList.remove('active'));
            this._activeTabLink.classList.add('active');
            this._index = Math.max(Array.from(this._tabLinks).indexOf(this._activeTabLink), 0);
            if (this._activeTabLink && this._activeTabLink.hash) {
                this._content = document.querySelector(this._activeTabLink.hash);
                if (this._content)
                    this._content.classList.add('active');
            }
        }
        _setupSwipeableTabs() {
            // Change swipeable according to responsive threshold
            if (window.innerWidth > this.options.responsiveThreshold)
                this.options.swipeable = false;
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
                if (a === this._activeTabLink)
                    return;
                if (a.hash) {
                    const currContent = document.querySelector(a.hash);
                    if (currContent)
                        currContent.style.display = 'none';
                }
            });
        }
        _teardownNormalTabs() {
            // show Tabs Content
            this._tabLinks.forEach((a) => {
                if (a.hash) {
                    const currContent = document.querySelector(a.hash);
                    if (currContent)
                        currContent.style.display = '';
                }
            });
        }
        _setTabsAndTabWidth() {
            this._tabsWidth = this.el.getBoundingClientRect().width;
            this._tabWidth = Math.max(this._tabsWidth, this.el.scrollWidth) / this._tabLinks.length;
        }
        _calcRightPos(el) {
            return Math.ceil(this._tabsWidth - el.offsetLeft - el.getBoundingClientRect().width);
        }
        _calcLeftPos(el) {
            return Math.floor(el.offsetLeft);
        }
        /**
         * Recalculate tab indicator position. This is useful when
         * the indicator position is not correct.
         */
        updateTabIndicator() {
            if (!this._activeTabLink || !this._indicator)
                return;
            this._setTabsAndTabWidth();
            this._animateIndicator(this._index);
        }
        _animateIndicator(prevIndex) {
            let leftDelay = 0, rightDelay = 0;
            const isMovingLeftOrStaying = this._index - prevIndex >= 0;
            if (isMovingLeftOrStaying)
                leftDelay = 90;
            else
                rightDelay = 90;
            // in v1: easeOutQuad
            this._indicator.style.transition = `
      left ${this.options.duration}ms ease-out ${leftDelay}ms,
      right ${this.options.duration}ms ease-out ${rightDelay}ms`;
            this._indicator.style.left = this._calcLeftPos(this._activeTabLink) + 'px';
            this._indicator.style.right = this._calcRightPos(this._activeTabLink) + 'px';
        }
        /**
         * Show tab content that corresponds to the tab with the id.
         * @param tabId The id of the tab that you want to switch to.
         */
        select(tabId) {
            const tab = Array.from(this._tabLinks).find((a) => a.getAttribute('href') === '#' + tabId);
            if (tab)
                tab.click();
        }
    }

    const _defaults$f = {
        dialRadius: 135,
        outerRadius: 105,
        innerRadius: 70,
        tickRadius: 20,
        duration: 350,
        container: null,
        defaultTime: 'now', // default time, 'now' or '13:14' e.g.
        fromNow: 0, // Millisecond offset from the defaultTime
        showClearBtn: false,
        autoSubmit: true,
        // internationalization
        i18n: {
            cancel: 'Cancel',
            clear: 'Clear',
            done: 'Ok'
        },
        twelveHour: true, // change to 12 hour AM/PM clock from 24 hour
        vibrate: true, // vibrate the device when dragging clock hand
        // Callbacks
        onSelect: null,
        onInputInteraction: null,
        onDone: null,
        onCancel: null,
        displayPlugin: null,
        displayPluginOptions: null
    };
    class Timepicker extends Component {
        id;
        containerEl;
        plate;
        digitalClock;
        inputHours;
        inputMinutes;
        x0;
        y0;
        moved;
        dx;
        dy;
        /**
         * Current view on the timepicker.
         * @default 'hours'
         */
        currentView;
        hand;
        minutesView;
        hours;
        minutes;
        /** The selected time. */
        time;
        /**
         * If the time is AM or PM on twelve-hour clock.
         * @default 'PM'
         */
        amOrPm;
        static _template;
        /** Vibrate device when dragging clock hand. */
        vibrate;
        _canvas;
        hoursView;
        spanAmPm;
        footer;
        _amBtn;
        _pmBtn;
        bg;
        bearing;
        g;
        toggleViewTimer;
        vibrateTimer;
        displayPlugin;
        constructor(el, options) {
            super(el, options, Timepicker);
            this.el['M_Timepicker'] = this;
            this.options = {
                ...Timepicker.defaults,
                ...options
            };
            this.id = Utils.guid();
            this._insertHTMLIntoDOM();
            this._setupVariables();
            this._setupEventHandlers();
            this._clockSetup();
            if (this.options.displayPlugin)
                this._setupDisplayPlugin();
            this._pickerSetup();
        }
        static get defaults() {
            return _defaults$f;
        }
        /**
         * Initializes instances of Timepicker.
         * @param els HTML elements.
         * @param options Component options.
         */
        static init(els, options = {}) {
            return super.init(els, options, Timepicker);
        }
        static _addLeadingZero(num) {
            return (num < 10 ? '0' : '') + num;
        }
        static _createSVGEl(name) {
            const svgNS = 'http://www.w3.org/2000/svg';
            return document.createElementNS(svgNS, name);
        }
        static _Pos(e) {
            if (e.type.startsWith('touch') && e.targetTouches.length >= 1) {
                return {
                    x: e.targetTouches[0].clientX,
                    y: e.targetTouches[0].clientY
                };
            }
            // mouse event
            return { x: e.clientX, y: e.clientY };
        }
        static getInstance(el) {
            return el['M_Timepicker'];
        }
        destroy() {
            this._removeEventHandlers();
            this.containerEl.remove();
            this.el['M_Timepicker'] = undefined;
        }
        _setupEventHandlers() {
            this.el.addEventListener('click', this._handleInputClick);
            // @todo allow input field to fill values from input field when container/modal opens
            this.el.addEventListener('keydown', this._handleInputKeydown);
            this.plate.addEventListener('mousedown', this._handleClockClickStart);
            this.plate.addEventListener('touchstart', this._handleClockClickStart);
            this.digitalClock.addEventListener('keyup', this._inputFromTextField);
            this.inputHours.addEventListener('focus', () => this.showView('hours'));
            this.inputHours.addEventListener('focusout', () => this.formatHours());
            this.inputMinutes.addEventListener('focus', () => this.showView('minutes'));
            this.inputMinutes.addEventListener('focusout', () => this.formatMinutes());
        }
        _removeEventHandlers() {
            this.el.removeEventListener('click', this._handleInputClick);
            this.el.removeEventListener('keydown', this._handleInputKeydown);
        }
        _handleInputClick = () => {
            this.inputHours.focus();
            if (typeof this.options.onInputInteraction === 'function')
                this.options.onInputInteraction.call(this);
            if (this.displayPlugin)
                this.displayPlugin.show();
        };
        _handleInputKeydown = (e) => {
            if (Utils.keys.ENTER.includes(e.key)) {
                e.preventDefault();
                this.inputHours.focus();
                if (typeof this.options.onInputInteraction === 'function')
                    this.options.onInputInteraction.call(this);
                if (this.displayPlugin)
                    this.displayPlugin.show();
            }
        };
        _handleTimeInputEnterKey = (e) => {
            if (Utils.keys.ENTER.includes(e.key)) {
                e.preventDefault();
                this._inputFromTextField();
            }
        };
        _handleClockClickStart = (e) => {
            e.preventDefault();
            const clockPlateBR = this.plate.getBoundingClientRect();
            const offset = { x: clockPlateBR.left, y: clockPlateBR.top };
            this.x0 = offset.x + this.options.dialRadius;
            this.y0 = offset.y + this.options.dialRadius;
            this.moved = false;
            const clickPos = Timepicker._Pos(e);
            this.dx = clickPos.x - this.x0;
            this.dy = clickPos.y - this.y0;
            // Set clock hands
            this.setHand(this.dx, this.dy, false);
            // Mousemove on document
            document.addEventListener('mousemove', this._handleDocumentClickMove);
            document.addEventListener('touchmove', this._handleDocumentClickMove);
            // Mouseup on document
            document.addEventListener('mouseup', this._handleDocumentClickEnd);
            document.addEventListener('touchend', this._handleDocumentClickEnd);
        };
        _handleDocumentClickMove = (e) => {
            e.preventDefault();
            const clickPos = Timepicker._Pos(e);
            const x = clickPos.x - this.x0;
            const y = clickPos.y - this.y0;
            this.moved = true;
            this.setHand(x, y, false);
        };
        _handleDocumentClickEnd = (e) => {
            e.preventDefault();
            document.removeEventListener('mouseup', this._handleDocumentClickEnd);
            document.removeEventListener('touchend', this._handleDocumentClickEnd);
            const clickPos = Timepicker._Pos(e);
            const x = clickPos.x - this.x0;
            const y = clickPos.y - this.y0;
            if (this.moved && x === this.dx && y === this.dy) {
                this.setHand(x, y);
            }
            if (this.currentView === 'hours') {
                this.inputMinutes.focus();
                this.showView('minutes', this.options.duration / 2);
            }
            else {
                // this.minutesView.classList.add('timepicker-dial-out');
                setTimeout(() => {
                    if (this.options.autoSubmit)
                        this.done();
                }, this.options.duration / 2);
            }
            if (typeof this.options.onSelect === 'function') {
                this.options.onSelect.call(this, this.hours, this.minutes);
            }
            // Unbind mousemove event
            document.removeEventListener('mousemove', this._handleDocumentClickMove);
            document.removeEventListener('touchmove', this._handleDocumentClickMove);
        };
        _insertHTMLIntoDOM() {
            const template = document.createElement('template');
            template.innerHTML = Timepicker._template.trim();
            this.containerEl = template.content.firstChild;
            this.containerEl.id = 'container-' + this.id;
            // Append popover to input by default
            const optEl = this.options.container;
            const containerEl = optEl instanceof HTMLElement ? optEl : document.querySelector(optEl);
            if (this.options.container && !!containerEl) {
                containerEl.append(this.containerEl);
            }
            else {
                this.el.parentElement.appendChild(this.containerEl);
            }
        }
        _setupVariables() {
            this.currentView = 'hours';
            this.vibrate = navigator.vibrate
                ? 'vibrate'
                : navigator['webkitVibrate']
                    ? 'webkitVibrate'
                    : null;
            this._canvas = this.containerEl.querySelector('.timepicker-canvas');
            this.plate = this.containerEl.querySelector('.timepicker-plate');
            this.digitalClock = this.containerEl.querySelector('.timepicker-display-column');
            this.hoursView = this.containerEl.querySelector('.timepicker-hours');
            this.minutesView = this.containerEl.querySelector('.timepicker-minutes');
            this.inputHours = this.containerEl.querySelector('.timepicker-input-hours');
            this.inputMinutes = this.containerEl.querySelector('.timepicker-input-minutes');
            this.spanAmPm = this.containerEl.querySelector('.timepicker-span-am-pm');
            this.footer = this.containerEl.querySelector('.timepicker-footer');
            this.amOrPm = 'PM';
        }
        /*private _createButton(text: string, visibility: string): HTMLButtonElement {
          const button = document.createElement('button');
          button.classList.add('btn', 'waves-effect', 'text');
          button.style.visibility = visibility;
          button.type = 'button';
          button.tabIndex = -1;
          button.innerText = text;
          return button;
        }*/
        _pickerSetup() {
            // clearButton.classList.add('timepicker-clear');
            // clearButton.addEventListener('click', this.clear);
            // this.footer.appendChild(clearButton);
            if (this.options.showClearBtn) {
                Utils.createButton(this.footer, this.options.i18n.clear, ['timepicker-clear'], true, this.clear);
            }
            if (!this.options.autoSubmit) {
                /*const confirmationBtnsContainer = document.createElement('div');
              confirmationBtnsContainer.classList.add('confirmation-btns');
              this.footer.append(confirmationBtnsContainer);
          
              const cancelButton = this._createButton(this.options.i18n.cancel, '');
              cancelButton.classList.add('timepicker-close');
              cancelButton.addEventListener('click', this.close);
              confirmationBtnsContainer.appendChild(cancelButton);
          
              const doneButton = this._createButton(this.options.i18n.done, '');
              doneButton.classList.add('timepicker-close');
              //doneButton.addEventListener('click', this._finishSelection);
              confirmationBtnsContainer.appendChild(doneButton);*/
                Utils.createConfirmationContainer(this.footer, this.options.i18n.done, this.options.i18n.cancel, this.confirm, this.cancel);
            }
            this._updateTimeFromInput();
            this.showView('hours');
        }
        _setupDisplayPlugin() {
            if (this.options.displayPlugin === 'docked')
                this.displayPlugin = DockedDisplayPlugin.init(this.el, this.containerEl, this.options.displayPluginOptions);
            if (this.options.displayPlugin === 'modal') {
                this.displayPlugin = ModalDisplayPlugin.init(this.el, this.containerEl, {
                    ...this.options.displayPluginOptions,
                    ...{ classList: ['timepicker-modal'] }
                });
                this.footer.remove();
                this.footer = this.displayPlugin.footer;
            }
        }
        _clockSetup() {
            if (this.options.twelveHour) {
                // AM Button
                this._amBtn = document.createElement('div');
                this._amBtn.classList.add('am-btn', 'btn');
                this._amBtn.innerText = 'AM';
                this._amBtn.tabIndex = 0;
                this._amBtn.addEventListener('click', this._handleAmPmClick);
                this._amBtn.addEventListener('keypress', this._handleAmPmKeypress);
                this.spanAmPm.appendChild(this._amBtn);
                // PM Button
                this._pmBtn = document.createElement('div');
                this._pmBtn.classList.add('pm-btn', 'btn');
                this._pmBtn.innerText = 'PM';
                this._pmBtn.tabIndex = 0;
                this._pmBtn.addEventListener('click', this._handleAmPmClick);
                this._pmBtn.addEventListener('keypress', this._handleAmPmKeypress);
                this.spanAmPm.appendChild(this._pmBtn);
            }
            this._buildHoursView();
            this._buildMinutesView();
            this._buildSVGClock();
        }
        _buildSVGClock() {
            // Draw clock hands and others
            const dialRadius = this.options.dialRadius;
            const tickRadius = this.options.tickRadius;
            const diameter = dialRadius * 2;
            const svg = Timepicker._createSVGEl('svg');
            svg.setAttribute('class', 'timepicker-svg');
            svg.setAttribute('width', diameter.toString());
            svg.setAttribute('height', diameter.toString());
            const g = Timepicker._createSVGEl('g');
            g.setAttribute('transform', 'translate(' + dialRadius + ',' + dialRadius + ')');
            const bearing = Timepicker._createSVGEl('circle');
            bearing.setAttribute('class', 'timepicker-canvas-bearing');
            bearing.setAttribute('cx', '0');
            bearing.setAttribute('cy', '0');
            bearing.setAttribute('r', '4');
            const hand = Timepicker._createSVGEl('line');
            hand.setAttribute('x1', '0');
            hand.setAttribute('y1', '0');
            const bg = Timepicker._createSVGEl('circle');
            bg.setAttribute('class', 'timepicker-canvas-bg');
            bg.setAttribute('r', tickRadius.toString());
            g.appendChild(hand);
            g.appendChild(bg);
            g.appendChild(bearing);
            svg.appendChild(g);
            this._canvas.appendChild(svg);
            this.hand = hand;
            this.bg = bg;
            this.bearing = bearing;
            this.g = g;
        }
        _buildHoursView() {
            // const $tick = document.createElement('div');
            // $tick.classList.add('timepicker-tick');
            // Hours view
            if (this.options.twelveHour) {
                for (let i = 1; i < 13; i += 1) {
                    // const tick = <HTMLElement>$tick.cloneNode(true);
                    const radian = (i / 6) * Math.PI;
                    const radius = this.options.outerRadius;
                    this._buildHoursTick(i, radian, radius);
                }
            }
            else {
                for (let i = 0; i < 24; i += 1) {
                    // const tick = <HTMLElement>$tick.cloneNode(true);
                    const radian = (i / 6) * Math.PI;
                    const inner = i > 0 && i < 13;
                    const radius = inner ? this.options.innerRadius : this.options.outerRadius;
                    this._buildHoursTick(i, radian, radius);
                }
            }
        }
        _buildHoursTick(i, radian, radius) {
            const tick = document.createElement('div');
            tick.classList.add('timepicker-tick');
            tick.style.left =
                this.options.dialRadius + Math.sin(radian) * radius - this.options.tickRadius + 'px';
            tick.style.top =
                this.options.dialRadius - Math.cos(radian) * radius - this.options.tickRadius + 'px';
            tick.innerHTML = i === 0 ? '00' : i.toString();
            this.hoursView.appendChild(tick);
        }
        _buildMinutesView() {
            const _tick = document.createElement('div');
            _tick.classList.add('timepicker-tick');
            // Minutes view
            for (let i = 0; i < 60; i += 5) {
                const tick = _tick.cloneNode(true);
                const radian = (i / 30) * Math.PI;
                tick.style.left =
                    this.options.dialRadius +
                        Math.sin(radian) * this.options.outerRadius -
                        this.options.tickRadius +
                        'px';
                tick.style.top =
                    this.options.dialRadius -
                        Math.cos(radian) * this.options.outerRadius -
                        this.options.tickRadius +
                        'px';
                tick.innerHTML = Timepicker._addLeadingZero(i);
                this.minutesView.appendChild(tick);
            }
        }
        _handleAmPmClick = (e) => {
            this._handleAmPmInteraction(e.target);
        };
        _handleAmPmKeypress = (e) => {
            if (Utils.keys.ENTER.includes(e.key)) {
                this._handleAmPmInteraction(e.target);
            }
        };
        _handleAmPmInteraction = (e) => {
            this.amOrPm = e.classList.contains('am-btn') ? 'AM' : 'PM';
            this._updateAmPmView();
        };
        _updateAmPmView() {
            if (this.options.twelveHour) {
                if (this.amOrPm === 'PM') {
                    this._amBtn.classList.remove('filled');
                    this._pmBtn.classList.add('filled');
                }
                else if (this.amOrPm === 'AM') {
                    this._amBtn.classList.add('filled');
                    this._pmBtn.classList.remove('filled');
                }
            }
        }
        _updateTimeFromInput() {
            // Get the time
            let value = ((this.el.value || this.options.defaultTime || '') + '').split(':');
            if (this.options.twelveHour && !(typeof value[1] === 'undefined')) {
                if (value[1].toUpperCase().indexOf('AM') > 0) {
                    this.amOrPm = 'AM';
                }
                else {
                    this.amOrPm = 'PM';
                }
                value[1] = value[1].replace('AM', '').replace('PM', '');
            }
            if (value[0] === 'now') {
                const now = new Date(+new Date() + this.options.fromNow);
                value = [now.getHours().toString(), now.getMinutes().toString()];
                if (this.options.twelveHour) {
                    this.amOrPm = parseInt(value[0]) >= 12 && parseInt(value[0]) < 24 ? 'PM' : 'AM';
                }
            }
            this.hours = +value[0] || 0;
            this.minutes = +value[1] || 0;
            this.inputHours.value = Timepicker._addLeadingZero(this.hours);
            this.inputMinutes.value = Timepicker._addLeadingZero(this.minutes);
            this._updateAmPmView();
        }
        /**
         * Show hours or minutes view on timepicker.
         * @param view The name of the view you want to switch to, 'hours' or 'minutes'.
         * @param delay
         */
        showView = (view, delay = null) => {
            if (view === 'minutes' && getComputedStyle(this.hoursView).visibility === 'visible') ;
            const isHours = view === 'hours', nextView = isHours ? this.hoursView : this.minutesView, hideView = isHours ? this.minutesView : this.hoursView;
            this.currentView = view;
            /*if (isHours) {
              this.inputHours.classList.add('text-primary');
              this.inputMinutes.classList.remove('text-primary');
            } else {
              this.inputHours.classList.remove('text-primary');
              this.inputMinutes.classList.add('text-primary');
            }*/
            // Transition view
            hideView.classList.add('timepicker-dial-out');
            nextView.style.visibility = 'visible';
            nextView.classList.remove('timepicker-dial-out');
            // Reset clock hand
            this.resetClock(delay);
            // After transitions ended
            clearTimeout(this.toggleViewTimer);
            this.toggleViewTimer = setTimeout(() => {
                hideView.style.visibility = 'hidden';
            }, this.options.duration);
        };
        resetClock(delay) {
            const view = this.currentView, value = this[view], isHours = view === 'hours', unit = Math.PI / (isHours ? 6 : 30), radian = value * unit, radius = isHours && value > 0 && value < 13 ? this.options.innerRadius : this.options.outerRadius, x = Math.sin(radian) * radius, y = -Math.cos(radian) * radius;
            if (delay) {
                this._canvas?.classList.add('timepicker-canvas-out');
                setTimeout(() => {
                    this._canvas?.classList.remove('timepicker-canvas-out');
                    this.setHand(x, y);
                }, delay);
            }
            else {
                this.setHand(x, y);
            }
        }
        _inputFromTextField = () => {
            const isHours = this.currentView === 'hours';
            if (isHours && this.inputHours.value !== '') {
                const value = parseInt(this.inputHours.value);
                if (value > 0 && value < (this.options.twelveHour ? 13 : 24)) {
                    this.hours = value;
                }
                else {
                    this.setHoursDefault();
                }
                this.drawClockFromTimeInput(this.hours, isHours);
            }
            else if (!isHours && this.inputMinutes.value !== '') {
                const value = parseInt(this.inputMinutes.value);
                if (value >= 0 && value < 60) {
                    this.minutes = value;
                }
                else {
                    this.minutes = new Date().getMinutes();
                    this.inputMinutes.value = this.minutes.toString();
                }
                this.drawClockFromTimeInput(this.minutes, isHours);
            }
        };
        drawClockFromTimeInput(value, isHours) {
            const unit = Math.PI / (isHours ? 6 : 30);
            const radian = value * unit;
            let radius;
            if (this.options.twelveHour) {
                radius = this.options.outerRadius;
            }
            else {
                radius =
                    isHours && value > 0 && value < 13 ? this.options.innerRadius : this.options.outerRadius;
            }
            this.setClockAttributes(radian, radius);
        }
        setHand(x, y, roundBy5 = false) {
            const isHours = this.currentView === 'hours', unit = Math.PI / (isHours || roundBy5 ? 6 : 30), z = Math.sqrt(x * x + y * y), inner = isHours && z < (this.options.outerRadius + this.options.innerRadius) / 2;
            let radian = Math.atan2(x, -y), radius = inner ? this.options.innerRadius : this.options.outerRadius;
            if (this.options.twelveHour) {
                radius = this.options.outerRadius;
            }
            // Radian should in range [0, 2PI]
            if (radian < 0) {
                radian = Math.PI * 2 + radian;
            }
            // Get the round value
            let value = Math.round(radian / unit);
            // Get the round radian
            radian = value * unit;
            // Correct the hours or minutes
            if (this.options.twelveHour) {
                if (isHours) {
                    if (value === 0)
                        value = 12;
                }
                else {
                    if (roundBy5)
                        value *= 5;
                    if (value === 60)
                        value = 0;
                }
            }
            else {
                if (isHours) {
                    if (value === 12) {
                        value = 0;
                    }
                    value = inner ? (value === 0 ? 12 : value) : value === 0 ? 0 : value + 12;
                }
                else {
                    if (roundBy5) {
                        value *= 5;
                    }
                    if (value === 60) {
                        value = 0;
                    }
                }
            }
            // Once hours or minutes changed, vibrate the device
            if (this[this.currentView] !== value) {
                if (this.vibrate && this.options.vibrate) {
                    // Do not vibrate too frequently
                    if (!this.vibrateTimer) {
                        navigator[this.vibrate](10);
                        this.vibrateTimer = setTimeout(() => {
                            this.vibrateTimer = null;
                        }, 100);
                    }
                }
            }
            this[this.currentView] = value;
            if (isHours) {
                this.inputHours.value = Timepicker._addLeadingZero(value);
            }
            else {
                this.inputMinutes.value = Timepicker._addLeadingZero(value);
            }
            // Set clock hand and others' position
            this.setClockAttributes(radian, radius);
        }
        setClockAttributes(radian, radius) {
            const cx1 = Math.sin(radian) * (radius - this.options.tickRadius), cy1 = -Math.cos(radian) * (radius - this.options.tickRadius), cx2 = Math.sin(radian) * radius, cy2 = -Math.cos(radian) * radius;
            this.hand.setAttribute('x2', cx1.toString());
            this.hand.setAttribute('y2', cy1.toString());
            this.bg.setAttribute('cx', cx2.toString());
            this.bg.setAttribute('cy', cy2.toString());
        }
        formatHours() {
            if (this.inputHours.value == '')
                this.setHoursDefault();
            this.inputHours.value = Timepicker._addLeadingZero(Number(this.inputHours.value));
        }
        formatMinutes() {
            if (this.inputMinutes.value == '')
                this.minutes = new Date().getMinutes();
            this.inputMinutes.value = Timepicker._addLeadingZero(Number(this.inputMinutes.value));
        }
        setHoursDefault() {
            this.hours = new Date().getHours();
            this.inputHours.value = (this.hours % (this.options.twelveHour ? 12 : 24)).toString();
        }
        done = (clearValue = null) => {
            // Set input value
            const last = this.el.value;
            let value = clearValue
                ? ''
                : Timepicker._addLeadingZero(this.hours) + ':' + Timepicker._addLeadingZero(this.minutes);
            this.time = value;
            if (!clearValue && this.options.twelveHour) {
                value = `${value} ${this.amOrPm}`;
            }
            this.el.value = value;
            // Trigger change event
            if (value !== last) {
                this.el.dispatchEvent(new Event('change', { bubbles: true, cancelable: true, composed: true }));
            }
        };
        confirm = () => {
            this.done();
            if (this.displayPlugin)
                this.displayPlugin.hide();
            if (typeof this.options.onDone === 'function')
                this.options.onDone.call(this);
        };
        cancel = () => {
            // not logical clearing the input field on cancel, since the end user might want to make use of the previously submitted value
            // this.clear();
            if (this.displayPlugin)
                this.displayPlugin.hide();
            if (typeof this.options.onCancel === 'function')
                this.options.onCancel.call(this);
        };
        clear = () => {
            // @todo should clear timepicker hour/minute input elems and reset analog clock, currently clears input el
            this.done(true);
        };
        // deprecated
        open() {
            console.warn('Timepicker.close() is deprecated. Remove this method and wrap in modal yourself.');
            return this;
        }
        close() {
            console.warn('Timepicker.close() is deprecated. Remove this method and wrap in modal yourself.');
            return this;
        }
        static {
            Timepicker._template = `<div class="timepicker-container">
          <div class="timepicker-digital-display">
            <div class="timepicker-text-container">
              <div class="timepicker-display-column timepicker-display-digital-clock">
                <div class="timepicker-input-hours-wrapper">
                  <input type="text" maxlength="2" class="timepicker-input-hours text-primary" />
                </div>
                <div class="timepicker-input-divider-wrapper">
                  <span class="timepicker-input-divider">:</span>
                </div>
                <div class="timepicker-input-minutes-wrapper">
                  <input type="text" maxlength="2" class="timepicker-input-minutes" />
                </div>
              </div>
              <div class="timepicker-display-column timepicker-display-am-pm">
                <div class="timepicker-span-am-pm"></div>
              </div>
            </div>
          </div>
          <div class="timepicker-analog-display">
            <div class="timepicker-plate">
              <div class="timepicker-canvas"></div>
              <div class="timepicker-dial timepicker-hours"></div>
              <div class="timepicker-dial timepicker-minutes timepicker-dial-out"></div>
            </div>
            <div class="timepicker-footer"></div>
          </div>
        </div>`;
        }
    }

    const _defaults$e = {
        text: '',
        displayLength: 4000,
        inDuration: 300,
        outDuration: 375,
        classes: '',
        completeCallback: null,
        activationPercent: 0.8
    };
    class Toast {
        /** The toast element. */
        el;
        /**
         * The remaining amount of time in ms that the toast
         * will stay before dismissal.
         */
        timeRemaining;
        /**
         * Describes the current pan state of the Toast.
         */
        panning;
        options;
        message;
        counterInterval;
        wasSwiped;
        startingXPos;
        xPos;
        time;
        deltaX;
        velocityX;
        static _toasts;
        static _container;
        static _draggedToast;
        constructor(options) {
            this.options = {
                ...Toast.defaults,
                ...options
            };
            this.message = this.options.text;
            this.panning = false;
            this.timeRemaining = this.options.displayLength;
            if (!Toast._container) {
                Toast._createContainer();
            }
            // Create new toast
            Toast._toasts.push(this);
            const toastElement = this._createToast();
            toastElement['M_Toast'] = this;
            this.el = toastElement;
            this._animateIn();
            this._setTimer();
        }
        static get defaults() {
            return _defaults$e;
        }
        static getInstance(el) {
            return el['M_Toast'];
        }
        static _createContainer() {
            const container = document.createElement('div');
            container.setAttribute('id', 'toast-container');
            // Add event handler
            container.addEventListener('touchstart', Toast._onDragStart);
            container.addEventListener('touchmove', Toast._onDragMove);
            container.addEventListener('touchend', Toast._onDragEnd);
            container.addEventListener('mousedown', Toast._onDragStart);
            document.addEventListener('mousemove', Toast._onDragMove);
            document.addEventListener('mouseup', Toast._onDragEnd);
            document.body.appendChild(container);
            Toast._container = container;
        }
        static _removeContainer() {
            document.removeEventListener('mousemove', Toast._onDragMove);
            document.removeEventListener('mouseup', Toast._onDragEnd);
            if (Toast._container) {
                Toast._container.remove();
                Toast._container = null;
            }
        }
        static _onDragStart(e) {
            if (e.target && e.target.closest('.toast')) {
                const toastElem = e.target.closest('.toast');
                const toast = toastElem['M_Toast'];
                toast.panning = true;
                Toast._draggedToast = toast;
                toast.el.classList.add('panning');
                toast.el.style.transition = '';
                toast.startingXPos = Toast._xPos(e);
                toast.time = Date.now();
                toast.xPos = Toast._xPos(e);
            }
        }
        static _onDragMove(e) {
            if (!!Toast._draggedToast) {
                e.preventDefault();
                const toast = Toast._draggedToast;
                toast.deltaX = Math.abs(toast.xPos - Toast._xPos(e));
                toast.xPos = Toast._xPos(e);
                toast.velocityX = toast.deltaX / (Date.now() - toast.time);
                toast.time = Date.now();
                const totalDeltaX = toast.xPos - toast.startingXPos;
                const activationDistance = toast.el.offsetWidth * toast.options.activationPercent;
                toast.el.style.transform = `translateX(${totalDeltaX}px)`;
                toast.el.style.opacity = (1 - Math.abs(totalDeltaX / activationDistance)).toString();
            }
        }
        static _onDragEnd() {
            if (!!Toast._draggedToast) {
                const toast = Toast._draggedToast;
                toast.panning = false;
                toast.el.classList.remove('panning');
                const totalDeltaX = toast.xPos - toast.startingXPos;
                const activationDistance = toast.el.offsetWidth * toast.options.activationPercent;
                const shouldBeDismissed = Math.abs(totalDeltaX) > activationDistance || toast.velocityX > 1;
                // Remove toast
                if (shouldBeDismissed) {
                    toast.wasSwiped = true;
                    toast.dismiss();
                    // Animate toast back to original position
                }
                else {
                    toast.el.style.transition = 'transform .2s, opacity .2s';
                    toast.el.style.transform = '';
                    toast.el.style.opacity = '';
                }
                Toast._draggedToast = null;
            }
        }
        static _xPos(e) {
            if (e.type.startsWith('touch') && e.targetTouches.length >= 1) {
                return e.targetTouches[0].clientX;
            }
            // mouse event
            return e.clientX;
        }
        /**
         * dismiss all toasts.
         */
        static dismissAll() {
            for (const toastIndex in Toast._toasts) {
                Toast._toasts[toastIndex].dismiss();
            }
        }
        _createToast() {
            let toast = this.options.toastId
                ? document.getElementById(this.options.toastId)
                : document.createElement('div');
            if (toast instanceof HTMLTemplateElement) {
                const node = toast.content.cloneNode(true);
                toast = node.firstElementChild;
            }
            toast.classList.add('toast');
            toast.setAttribute('role', 'alert');
            toast.setAttribute('aria-live', 'assertive');
            toast.setAttribute('aria-atomic', 'true');
            // Add custom classes onto toast
            if (this.options.classes.length > 0) {
                toast.classList.add(...this.options.classes.split(' '));
            }
            if (this.message)
                toast.innerText = this.message;
            if (Toast._container) {
                Toast._container.appendChild(toast);
            }
            return toast;
        }
        _animateIn() {
            // Animate toast in
            this.el.style.display = '';
            this.el.style.opacity = '0';
            // easeOutCubic
            this.el.style.transition = `
      top ${this.options.inDuration}ms ease,
      opacity ${this.options.inDuration}ms ease
    `;
            setTimeout(() => {
                this.el.style.top = '0';
                this.el.style.opacity = '1';
            }, 1);
        }
        /**
         * Create setInterval which automatically removes toast when timeRemaining >= 0
         * has been reached.
         */
        _setTimer() {
            if (this.timeRemaining !== Infinity) {
                this.counterInterval = setInterval(() => {
                    // If toast is not being dragged, decrease its time remaining
                    if (!this.panning) {
                        this.timeRemaining -= 20;
                    }
                    // Animate toast out
                    if (this.timeRemaining <= 0) {
                        this.dismiss();
                    }
                }, 20);
            }
        }
        /**
         * Dismiss toast with animation.
         */
        dismiss() {
            clearInterval(this.counterInterval);
            const activationDistance = this.el.offsetWidth * this.options.activationPercent;
            if (this.wasSwiped) {
                this.el.style.transition = 'transform .05s, opacity .05s';
                this.el.style.transform = `translateX(${activationDistance}px)`;
                this.el.style.opacity = '0';
            }
            // easeOutExpo
            this.el.style.transition = `
      margin ${this.options.outDuration}ms ease,
      opacity ${this.options.outDuration}ms ease`;
            setTimeout(() => {
                this.el.style.opacity = '0';
                this.el.style.marginTop = '-40px';
            }, 1);
            setTimeout(() => {
                // Call the optional callback
                if (typeof this.options.completeCallback === 'function') {
                    this.options.completeCallback();
                }
                // Remove toast from DOM
                if (this.el.id != this.options.toastId) {
                    this.el.remove();
                    const toastIndex = Toast._toasts.indexOf(this);
                    // indexOf returns -1 if this toast is no longer tracked (e.g. the
                    // static state was already reset elsewhere); splice(-1, 1) would
                    // otherwise silently remove an unrelated, still-active toast.
                    if (toastIndex !== -1) {
                        Toast._toasts.splice(toastIndex, 1);
                    }
                    if (Toast._toasts.length === 0) {
                        Toast._removeContainer();
                    }
                }
            }, this.options.outDuration);
        }
        static {
            Toast._toasts = [];
            Toast._container = null;
            Toast._draggedToast = null;
        }
    }

    const _defaults$d = {
        exitDelay: 200,
        enterDelay: 0,
        text: '',
        margin: 5,
        inDuration: 250,
        outDuration: 200,
        position: 'bottom',
        transitionMovement: 10,
        opacity: 1
    };
    class Tooltip extends Component {
        /**
         * If tooltip is open.
         */
        isOpen;
        /**
         * If tooltip is hovered.
         */
        isHovered;
        /**
         * If tooltip is focused.
         */
        isFocused;
        tooltipEl;
        _exitDelayTimeout;
        _enterDelayTimeout;
        xMovement;
        yMovement;
        constructor(el, options) {
            super(el, options, Tooltip);
            this.el['M_Tooltip'] = this;
            this.options = {
                ...Tooltip.defaults,
                ...this._getAttributeOptions(),
                ...options
            };
            this.isOpen = false;
            this.isHovered = false;
            this.isFocused = false;
            this._appendTooltipEl();
            this._setupEventHandlers();
        }
        static get defaults() {
            return _defaults$d;
        }
        /**
         * Initializes instances of Tooltip.
         * @param els HTML elements.
         * @param options Component options.
         */
        static init(els, options = {}) {
            return super.init(els, options, Tooltip);
        }
        static getInstance(el) {
            return el['M_Tooltip'];
        }
        destroy() {
            this.tooltipEl.remove();
            this._removeEventHandlers();
            this.el['M_Tooltip'] = undefined;
        }
        _appendTooltipEl() {
            this.tooltipEl = document.createElement('div');
            this.tooltipEl.classList.add('material-tooltip');
            const tooltipContentEl = this.options.tooltipId
                ? document.getElementById(this.options.tooltipId)
                : document.createElement('div');
            this.tooltipEl.append(tooltipContentEl);
            tooltipContentEl.style.display = '';
            tooltipContentEl.classList.add('tooltip-content');
            this._setTooltipContent(tooltipContentEl);
            this.tooltipEl.appendChild(tooltipContentEl);
            document.body.appendChild(this.tooltipEl);
        }
        _setTooltipContent(tooltipContentEl) {
            if (this.options.tooltipId)
                return;
            tooltipContentEl.innerText = this.options.text;
        }
        _updateTooltipContent() {
            this._setTooltipContent(this.tooltipEl.querySelector('.tooltip-content'));
        }
        _setupEventHandlers() {
            this.el.addEventListener('mouseenter', this._handleMouseEnter);
            this.el.addEventListener('mouseleave', this._handleMouseLeave);
            this.el.addEventListener('focus', this._handleFocus, true);
            this.el.addEventListener('blur', this._handleBlur, true);
        }
        _removeEventHandlers() {
            this.el.removeEventListener('mouseenter', this._handleMouseEnter);
            this.el.removeEventListener('mouseleave', this._handleMouseLeave);
            this.el.removeEventListener('focus', this._handleFocus, true);
            this.el.removeEventListener('blur', this._handleBlur, true);
        }
        /**
         * Show tooltip.
         */
        open = (isManual) => {
            if (this.isOpen)
                return;
            isManual = isManual === undefined ? true : undefined; // Default value true
            this.isOpen = true;
            // Update tooltip content with HTML attribute options
            this.options = { ...this.options, ...this._getAttributeOptions() };
            this._updateTooltipContent();
            this._setEnterDelayTimeout(isManual);
        };
        /**
         * Hide tooltip.
         */
        close = () => {
            if (!this.isOpen)
                return;
            this.isHovered = false;
            this.isFocused = false;
            this.isOpen = false;
            this._setExitDelayTimeout();
        };
        _setExitDelayTimeout() {
            clearTimeout(this._exitDelayTimeout);
            this._exitDelayTimeout = setTimeout(() => {
                if (this.isHovered || this.isFocused)
                    return;
                this._animateOut();
            }, this.options.exitDelay);
        }
        _setEnterDelayTimeout(isManual) {
            clearTimeout(this._enterDelayTimeout);
            this._enterDelayTimeout = setTimeout(() => {
                if (!this.isHovered && !this.isFocused && !isManual)
                    return;
                this._animateIn();
            }, this.options.enterDelay);
        }
        _positionTooltip() {
            const tooltip = this.tooltipEl;
            const origin = this.el, originHeight = origin.offsetHeight, originWidth = origin.offsetWidth, tooltipHeight = tooltip.offsetHeight, tooltipWidth = tooltip.offsetWidth, margin = this.options.margin;
            this.xMovement = 0;
            this.yMovement = 0;
            let targetTop = origin.getBoundingClientRect().top + Utils.getDocumentScrollTop();
            let targetLeft = origin.getBoundingClientRect().left + Utils.getDocumentScrollLeft();
            if (this.options.position === 'top') {
                targetTop += -tooltipHeight - margin;
                targetLeft += originWidth / 2 - tooltipWidth / 2;
                this.yMovement = -this.options.transitionMovement;
            }
            else if (this.options.position === 'right') {
                targetTop += originHeight / 2 - tooltipHeight / 2;
                targetLeft += originWidth + margin;
                this.xMovement = this.options.transitionMovement;
            }
            else if (this.options.position === 'left') {
                targetTop += originHeight / 2 - tooltipHeight / 2;
                targetLeft += -tooltipWidth - margin;
                this.xMovement = -this.options.transitionMovement;
            }
            else {
                targetTop += originHeight + margin;
                targetLeft += originWidth / 2 - tooltipWidth / 2;
                this.yMovement = this.options.transitionMovement;
            }
            const newCoordinates = this._repositionWithinScreen(targetLeft, targetTop, tooltipWidth, tooltipHeight);
            tooltip.style.top = newCoordinates.y + 'px';
            tooltip.style.left = newCoordinates.x + 'px';
        }
        _repositionWithinScreen(x, y, width, height) {
            const scrollLeft = Utils.getDocumentScrollLeft();
            const scrollTop = Utils.getDocumentScrollTop();
            let newX = x - scrollLeft;
            let newY = y - scrollTop;
            const bounding = {
                left: newX,
                top: newY,
                width: width,
                height: height
            };
            const offset = this.options.margin + this.options.transitionMovement;
            const edges = Utils.checkWithinContainer(document.body, bounding, offset);
            if (edges.left) {
                newX = offset;
            }
            else if (edges.right) {
                newX -= newX + width - window.innerWidth;
            }
            if (edges.top) {
                newY = offset;
            }
            else if (edges.bottom) {
                newY -= newY + height - window.innerHeight;
            }
            return {
                x: newX + scrollLeft,
                y: newY + scrollTop
            };
        }
        _animateIn() {
            this._positionTooltip();
            this.tooltipEl.style.visibility = 'visible';
            const duration = this.options.inDuration;
            // easeOutCubic
            this.tooltipEl.style.transition = `
      transform ${duration}ms ease-out,
      opacity ${duration}ms ease-out`;
            setTimeout(() => {
                this.tooltipEl.style.transform = `translateX(${this.xMovement}px) translateY(${this.yMovement}px)`;
                this.tooltipEl.style.opacity = (this.options.opacity || 1).toString();
            }, 1);
        }
        _animateOut() {
            const duration = this.options.outDuration;
            // easeOutCubic
            this.tooltipEl.style.transition = `
      transform ${duration}ms ease-out,
      opacity ${duration}ms ease-out`;
            setTimeout(() => {
                this.tooltipEl.style.transform = `translateX(0px) translateY(0px)`;
                this.tooltipEl.style.opacity = '0';
            }, 1);
            /*
            anim.remove(this.tooltipEl);
            anim({
              targets: this.tooltipEl,
              opacity: 0,
              translateX: 0,
              translateY: 0,
              duration: this.options.outDuration,
              easing: 'easeOutCubic'
            });
            */
        }
        _handleMouseEnter = () => {
            this.isHovered = true;
            this.isFocused = false; // Allows close of tooltip when opened by focus.
            this.open(false);
        };
        _handleMouseLeave = () => {
            this.isHovered = false;
            this.isFocused = false; // Allows close of tooltip when opened by focus.
            this.close();
        };
        _handleFocus = () => {
            if (Utils.tabPressed) {
                this.isFocused = true;
                this.open(false);
            }
        };
        _handleBlur = () => {
            this.isFocused = false;
            this.close();
        };
        _getAttributeOptions() {
            const attributeOptions = {};
            const tooltipTextOption = this.el.getAttribute('data-tooltip');
            const tooltipId = this.el.getAttribute('data-tooltip-id');
            const positionOption = this.el.getAttribute('data-position');
            if (tooltipTextOption) {
                attributeOptions.text = tooltipTextOption;
            }
            if (positionOption) {
                attributeOptions.position = positionOption;
            }
            if (tooltipId) {
                attributeOptions.tooltipId = tooltipId;
            }
            return attributeOptions;
        }
    }

    /** Keep the decimal point stable without changing the submitted range value. */
    function formatRangeNumber(input) {
        if (input.step === 'any')
            return input.value;
        const precision = (text) => {
            const [coefficient, exponent = '0'] = text.toLowerCase().split('e');
            if (!Number.isFinite(Number(text)))
                return 0;
            return Math.max(0, (coefficient.split('.')[1]?.length || 0) - Number(exponent));
        };
        const digits = Math.min(20, Math.max(precision(input.step || '1'), precision(input.min || '0')));
        return input.valueAsNumber.toFixed(digits);
    }
    const rangeReadouts = new WeakMap();
    /** Decorative rolling display; the native number input remains the editable control. */
    function createRangeReadout(field) {
        const wrapper = document.createElement('span');
        wrapper.className = 'range-control-number';
        const readout = document.createElement('span');
        readout.className = 'range-control-readout';
        readout.setAttribute('aria-hidden', 'true');
        rangeReadouts.set(field, readout);
        wrapper.append(field, readout);
        return wrapper;
    }
    function updateRangeReadout(field, value) {
        field.value = value;
        const readout = rangeReadouts.get(field);
        if (!readout || readout.dataset.value === value)
            return;
        const previous = readout.dataset.value;
        readout.dataset.value = value;
        readout.getAnimations({ subtree: true }).forEach(animation => animation.cancel());
        const strip = document.createElement('span');
        strip.className = 'range-control-reel';
        const animate = previous !== undefined && document.activeElement !== field && !field.disabled
            && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const increasing = Number(value) >= Number(previous);
        const values = animate ? (increasing ? [previous, value] : [value, previous]) : [value];
        values.forEach(text => {
            const row = document.createElement('span');
            row.textContent = text;
            strip.append(row);
        });
        readout.replaceChildren(strip);
        if (animate) {
            const from = increasing ? 'translateY(0)' : 'translateY(-30px)';
            const to = increasing ? 'translateY(-30px)' : 'translateY(0)';
            strip.style.transform = to;
            // Blur only the moving reel; each update settles back to a sharp number.
            strip.animate([
                { transform: from, filter: 'blur(0px)' },
                { filter: 'blur(1.4px)', offset: .35 },
                { transform: to, filter: 'blur(0px)' }
            ], { duration: 140, easing: 'cubic-bezier(.2,.7,.2,1)' });
        }
    }
    function clearRangeReadout(field) {
        rangeReadouts.get(field)?.getAnimations({ subtree: true }).forEach(animation => animation.cancel());
        rangeReadouts.delete(field);
    }
    const _defaults$c = { showValue: true, showTicks: false };
    /** Material-styled native range input. */
    class Range extends Component {
        value;
        thumb;
        _control;
        _numberField;
        _editingNumber = false;
        _ticks;
        _tickValues = [];
        _pointerDown = false;
        _disposed = false;
        _resize;
        _attributes;
        _form;
        _resetTimer;
        _originalProgress;
        _originalPriority;
        _originalValueText;
        constructor(el, options) {
            // Initialize the component and dispose an earlier instance
            super(el, options, Range);
            // Store the public range instance
            this.el['M_Range'] = this;
            // Merge application options with defaults
            this.options = { ...Range.defaults, ...options };
            // Preserve the authored track progress
            this._originalProgress = el.style.getPropertyValue('--range-progress');
            // Preserve the authored progress priority
            this._originalPriority = el.style.getPropertyPriority('--range-progress');
            // Preserve the authored accessible value
            this._originalValueText = el.getAttribute('aria-valuetext');
            // Add an optional editable numeric field for a single slider
            if (!el.closest('.range-interval') && (this.options.showInput || el.hasAttribute('data-range-inputs'))) {
                // Build the numeric control wrapper
                this._createNumberField();
            }
            // Create the decorative value label
            this.thumb = document.createElement('span');
            // Apply value indicator styling
            this.thumb.className = 'thumb';
            // Keep the native input as the accessible value source
            this.thumb.setAttribute('aria-hidden', 'true');
            // Create the plain-text value container
            this.value = document.createElement('span');
            // Apply value text styling
            this.value.className = 'value';
            // Place the text inside the indicator
            this.thumb.append(this.value);
            // Create the local tick container
            this._ticks = document.createElement('span');
            // Apply tick styling
            this._ticks.className = 'range-ticks';
            // Keep decorative ticks out of accessibility navigation
            this._ticks.setAttribute('aria-hidden', 'true');
            // Retain labels and ticks beside the native input
            el.after(this.thumb, this._ticks);
            // Update feedback while editing
            el.addEventListener('input', this._handleInput);
            // Update committed values
            el.addEventListener('change', this._handleInput);
            // Show feedback during pointer interaction
            el.addEventListener('pointerdown', this._handleDown);
            // Show keyboard feedback on focus
            el.addEventListener('focus', this._handleFocus);
            // Dismiss feedback when focus leaves
            el.addEventListener('blur', this._handleBlur);
            // Finish drags even outside the native input
            document.addEventListener('pointerup', this._handleUp);
            // Handle interrupted pointer interactions
            document.addEventListener('pointercancel', this._handleUp);
            // Release interaction when the window loses focus
            window.addEventListener('blur', this._handleBlur);
            // Refresh geometry when the viewport changes
            window.addEventListener('resize', this.update);
            // Follow scrolling ancestors of active toolbar labels
            window.addEventListener('scroll', this._handleScroll, true);
            // Remember the owning native form
            this._form = el.form;
            // Follow native form resets
            this._form?.addEventListener('reset', this._handleReset);
            // Rebuild ticks and feedback when native attributes change
            this._attributes = new MutationObserver(() => {
                // Rebuild ticks for the new bounds or step
                this._buildTicks();
                // Refresh the value label and progress
                this.update();
            });
            // Observe range bounds and presentation attributes
            this._attributes.observe(el, {
                attributes: true, attributeFilter: ['min', 'max', 'step', 'value', 'disabled', 'dir', 'data-ticks', 'data-value-label']
            });
            // Follow control and container size changes when supported
            if (typeof ResizeObserver !== 'undefined') {
                // Create a geometry observer
                this._resize = new ResizeObserver(this.update);
                // Watch the native input size
                this._resize.observe(el);
                // Observe the containing field when mounted
                if (el.parentElement) {
                    // Follow container resizing
                    this._resize.observe(el.parentElement);
                }
                // Find the scrolling toolbar that can reposition a fixed-width slider
                const toolbar = el.closest('.toolbar:not(.fixed-action-btn)');
                // Follow toolbar layout changes even when the native slider size stays fixed
                if (toolbar) {
                    // Keep floating feedback aligned during responsive toolbar resizing
                    this._resize.observe(toolbar);
                }
            }
            // Build the initial tick marks
            this._buildTicks();
            // Synchronize the initial value and geometry
            this.update();
        }
        static get defaults() { return { ..._defaults$c }; }
        static init(els, options = {}) {
            return super.init(els, options, Range);
        }
        static getInstance(el) { return el['M_Range']; }
        _bounds() {
            const number = (text, fallback) => text !== null && text.trim() !== '' && Number.isFinite(Number(text)) ? Number(text) : fallback;
            const min = number(this.el.getAttribute('min'), 0);
            return { min, max: Math.max(min, number(this.el.getAttribute('max'), 100)) };
        }
        _buildTicks() {
            this._ticks.replaceChildren();
            this._tickValues = [];
            if (!(this.options.showTicks || this.el.hasAttribute('data-ticks')) || this.el.step === 'any')
                return;
            const { min, max } = this._bounds();
            const step = Number(this.el.step) > 0 ? Number(this.el.step) : 1;
            const count = Math.floor((max - min) / step + 1e-8);
            if (!Number.isFinite(count) || count < 1)
                return;
            const stride = Math.max(1, Math.ceil(count / 100));
            for (let i = 0; i < count; i += stride)
                this._tickValues.push(min + i * step);
            this._tickValues.push(min + count * step);
            this._ticks.append(...this._tickValues.map(() => document.createElement('span')));
        }
        /** Refresh after assigning input.value programmatically or changing layout/direction. */
        update = () => {
            // Ignore delayed work after disposal
            if (!this._disposed) {
                // Read the native numeric bounds
                const { min, max } = this._bounds();
                // Normalize the current value into the available interval
                const ratio = max > min ? Math.min(1, Math.max(0, (this.el.valueAsNumber - min) / (max - min))) : 0;
                // Read the current input position in the viewport
                const rect = this.el.getBoundingClientRect();
                // Read the current theme and text direction
                const styles = getComputedStyle(this.el);
                // Read the native thumb size from the theme
                const handle = parseFloat(styles.getPropertyValue('--range-handle-size')) || 20;
                // Reserve half a native thumb at each endpoint
                const travel = Math.max(0, rect.width - handle);
                // Read right-to-left positioning
                const rtl = styles.direction === 'rtl';
                // Locate the native thumb along the track
                const distance = handle / 2 + ratio * travel;
                // Update the filled track
                this.el.style.setProperty('--range-progress', `${distance}px`);
                // Format the visible value as plain text
                this.value.textContent = this.options.formatValue ? this.options.formatValue(this.el.valueAsNumber) : this.el.value;
                // Keep accessible formatting synchronized
                if (this.options.formatValue) {
                    // Expose the same formatted value to assistive technology
                    this.el.setAttribute('aria-valuetext', this.value.textContent);
                }
                // Keep tick coordinates relative to their local container, even for floating labels
                const parent = this._ticks.offsetParent;
                // Read the track container's viewport origin
                const origin = parent?.getBoundingClientRect();
                // Convert the input's horizontal position to local track coordinates
                const left = rect.left - (origin?.left || 0) + (parent?.scrollLeft || 0) - (parent?.clientLeft || 0);
                // Convert the input's vertical position to local track coordinates
                const top = rect.top - (origin?.top || 0) + (parent?.scrollTop || 0) - (parent?.clientTop || 0);
                // Identify labels positioned in the browser's top layer
                const floating = this.thumb.hasAttribute('popover');
                // Use viewport coordinates only for the floating label
                const labelLeft = floating ? rect.left : left;
                // Use the matching vertical coordinate space
                const labelTop = floating ? rect.top : top;
                // Keep formatted labels within the control at either endpoint
                this.thumb.style.maxWidth = `${rect.width}px`;
                // Measure the visible value label
                const labelWidth = this.thumb.offsetWidth;
                // Locate the physical native thumb center
                const center = labelLeft + (rtl ? rect.width - distance : distance);
                // Keep the value text inside the input's horizontal extent
                const labelCenter = Math.max(labelLeft + labelWidth / 2, Math.min(labelLeft + rect.width - labelWidth / 2, center));
                // Align the value label with the native thumb
                this.thumb.style.left = `${labelCenter}px`;
                // Keep the label arrow pointing at the thumb near either endpoint
                this.thumb.style.setProperty('--range-label-arrow', `${center - labelCenter + labelWidth / 2}px`);
                // Place the label above the native thumb
                this.thumb.style.top = `${labelTop + rect.height / 2 - handle / 2 - 12}px`;
                // Anchor the local ticks beside the input
                this._ticks.style.left = `${left}px`;
                // Center the ticks vertically on the native track
                this._ticks.style.top = `${top + rect.height / 2 - 2}px`;
                // Match the tick container to the input width
                this._ticks.style.width = `${rect.width}px`;
                // Reflect disabled tick styling
                this._ticks.classList.toggle('is-disabled', this.el.disabled);
                // Update each tick's position and active state
                Array.from(this._ticks.children).forEach((tick, index) => {
                    // Normalize this tick's value
                    const tickRatio = (this._tickValues[index] - min) / (max - min);
                    // Locate this tick along the native track
                    const position = handle / 2 + tickRatio * travel;
                    // Respect the input's text direction
                    tick.style.left = `${rtl ? rect.width - position : position}px`;
                    // Hide tick marks under the native thumb
                    tick.style.visibility = Math.abs(position - distance) < handle / 2 ? 'hidden' : '';
                    // Highlight ticks within the filled portion
                    tick.classList.toggle('is-active', this._tickValues[index] <= this.el.valueAsNumber);
                });
                // Hide indicators disabled by state or configuration
                if (this.el.disabled || !this._showValue()) {
                    // Release the top layer as well as visible styling
                    this._hideIndicator();
                }
                // Stop dragging a disabled native input
                if (this.el.disabled) {
                    // Clear pointer tracking
                    this._pointerDown = false;
                    // Remove active native-thumb styling
                    this.el.classList.remove('active');
                }
                // Hide a floating label when its thumb scrolls outside the toolbar
                if (floating && this.thumb.classList.contains('active')) {
                    // Read the toolbar's visible clipping boundary
                    const toolbar = this.el.closest('.toolbar:not(.fixed-action-btn)')?.getBoundingClientRect();
                    // Locate the native track's vertical center
                    const centerY = rect.top + rect.height / 2;
                    // Avoid leaving an orphaned label over unrelated toolbar controls
                    if (toolbar && (center < toolbar.left || center > toolbar.right || centerY < toolbar.top || centerY > toolbar.bottom)) {
                        // Dismiss feedback for a fully scrolled-out thumb
                        this._hideIndicator();
                    }
                }
                // Synchronize the optional numeric field
                if (this._numberField) {
                    // Copy the lower bound
                    this._numberField.min = String(min);
                    // Copy the upper bound
                    this._numberField.max = String(max);
                    // Copy native stepping behavior
                    this._numberField.step = this.el.step || '1';
                    // Preserve inherited disabled state
                    this._numberField.disabled = this.el.matches(':disabled');
                    // Keep in-progress numeric edits intact
                    if (!this._editingNumber) {
                        // Synchronize the committed numeric readout
                        updateRangeReadout(this._numberField, formatRangeNumber(this.el));
                    }
                }
            }
        };
        _createNumberField() {
            this._control = document.createElement('div');
            this._control.className = 'range-control range-control-single';
            this._control.dataset.rangeVariant = this.el.dataset.rangeVariant || 'filled';
            const track = document.createElement('div');
            track.className = 'range-field range-control-track';
            const label = document.createElement('label');
            label.className = 'range-control-value';
            const caption = document.createElement('span');
            caption.textContent = this.options.inputLabel || this.el.getAttribute('aria-label') || this.el.labels?.[0]?.textContent?.trim() || 'Value';
            this._numberField = document.createElement('input');
            this._numberField.type = 'number';
            this._numberField.setAttribute('aria-label', caption.textContent);
            this._numberField.addEventListener('input', this._handleNumber);
            this._numberField.addEventListener('change', this._handleNumber);
            this._numberField.addEventListener('blur', this._handleNumberBlur);
            label.append(caption, createRangeReadout(this._numberField));
            this.el.before(this._control);
            track.append(this.el);
            this._control.append(label, track);
        }
        _handleNumber = (event) => {
            event.stopPropagation();
            if (this.el.matches(':disabled'))
                return;
            this._editingNumber = event.type === 'input';
            if (Number.isFinite(this._numberField.valueAsNumber)) {
                this.el.valueAsNumber = this._numberField.valueAsNumber;
                this.el.dispatchEvent(new Event(event.type, { bubbles: true }));
            }
            else if (event.type === 'change')
                this.update();
            this._editingNumber = false;
        };
        _handleNumberBlur = () => { this._editingNumber = false; this.update(); };
        _showValue() {
            return !this.el.closest('.range-control') && this.options.showValue && this.el.dataset.valueLabel !== 'false';
        }
        _activate() {
            // Display feedback only for enabled fields that allow value labels
            if (!this.el.disabled && this._showValue() && this.thumb.isConnected) {
                // Remember whether opening the label changes its coordinate space
                let opened = false;
                // Escape toolbar overflow without moving the label out of its theme scope
                if ((this.thumb.hasAttribute('popover') || this.el.closest('.toolbar:not(.fixed-action-btn)')) && typeof this.thumb.showPopover === 'function') {
                    // Keep the decorative label independent of menus and dialog dismissal
                    this.thumb.setAttribute('popover', 'manual');
                    // Open a previously closed top-layer label
                    if (!this.thumb.matches(':popover-open')) {
                        // Promote the existing label without changing native input focus
                        this.thumb.showPopover();
                        // Re-measure after the label becomes visible
                        opened = true;
                    }
                }
                // Show the value indicator
                this.thumb.classList.add('active');
                // Recompute geometry after promotion to the top layer
                if (opened) {
                    // Anchor the floating label to the current native thumb
                    this.update();
                }
            }
        }
        /** Close visible feedback and release any top-layer entry. */
        _hideIndicator() {
            // Remove the value indicator's visible state
            this.thumb.classList.remove('active');
            // Close only an active native popover
            if (this.thumb.hasAttribute('popover') && this.thumb.matches(':popover-open')) {
                // Release the browser's top-layer entry
                this.thumb.hidePopover();
            }
        }
        /** Follow page scrolling and horizontal toolbar scrolling while open. */
        _handleScroll = () => {
            // Avoid re-measuring inactive and ordinary inline labels
            if (this.thumb.hasAttribute('popover') && this.thumb.classList.contains('active')) {
                // Keep the value label aligned with its native slider
                this.update();
            }
        };
        _handleInput = () => { this.update(); if (document.activeElement === this.el || this._pointerDown)
            this._activate(); };
        _handleDown = () => {
            if (this.el.disabled)
                return;
            this._pointerDown = true;
            this.el.classList.add('active');
            this.update();
            this._activate();
        };
        _handleUp = () => {
            // Stop pointer tracking
            this._pointerDown = false;
            // Remove pointer-active thumb styling
            this.el.classList.remove('active');
            // Retain feedback only for keyboard-visible focus
            if (!this.el.matches(':focus-visible')) {
                // Release pointer-only feedback
                this._hideIndicator();
            }
        };
        _handleFocus = () => { this.update(); if (this.el.matches(':focus-visible'))
            this._activate(); };
        _handleBlur = () => {
            // Stop pointer tracking when focus or the window is lost
            this._pointerDown = false;
            // Remove active native-thumb styling
            this.el.classList.remove('active');
            // Close both inline and top-layer value indicators
            this._hideIndicator();
        };
        _handleReset = () => {
            clearTimeout(this._resetTimer);
            this._resetTimer = setTimeout(this.update, 0);
        };
        destroy() {
            // Stop delayed updates after disposal
            this._disposed = true;
            // Cancel a pending native reset update
            clearTimeout(this._resetTimer);
            // Release live input feedback
            this.el.removeEventListener('input', this._handleInput);
            // Release committed-value feedback
            this.el.removeEventListener('change', this._handleInput);
            // Release pointer activation
            this.el.removeEventListener('pointerdown', this._handleDown);
            // Release keyboard activation
            this.el.removeEventListener('focus', this._handleFocus);
            // Release focus dismissal
            this.el.removeEventListener('blur', this._handleBlur);
            // Release global pointer completion
            document.removeEventListener('pointerup', this._handleUp);
            // Release pointer cancellation
            document.removeEventListener('pointercancel', this._handleUp);
            // Release window focus handling
            window.removeEventListener('blur', this._handleBlur);
            // Release viewport geometry updates
            window.removeEventListener('resize', this.update);
            // Release captured ancestor scroll events
            window.removeEventListener('scroll', this._handleScroll, true);
            // Release native form reset handling
            this._form?.removeEventListener('reset', this._handleReset);
            // Disconnect geometry observation
            this._resize?.disconnect();
            // Disconnect native attribute observation
            this._attributes.disconnect();
            // Release any active top-layer value indicator
            this._hideIndicator();
            // Remove the generated value label
            this.thumb.remove();
            // Remove generated tick marks
            this._ticks.remove();
            // Restore the native input from optional number controls
            if (this._control) {
                // Release numeric readout state
                clearRangeReadout(this._numberField);
                // Release numeric live editing
                this._numberField.removeEventListener('input', this._handleNumber);
                // Release numeric commit handling
                this._numberField.removeEventListener('change', this._handleNumber);
                // Release numeric blur handling
                this._numberField.removeEventListener('blur', this._handleNumberBlur);
                // Restore the original native input position
                this._control.replaceWith(this.el);
                // Release the generated control reference
                this._control = undefined;
                // Release the generated numeric field reference
                this._numberField = undefined;
            }
            // Remove interaction styling
            this.el.classList.remove('active');
            // Restore the authored track progress
            if (this._originalProgress) {
                // Restore the original value and priority
                this.el.style.setProperty('--range-progress', this._originalProgress, this._originalPriority);
            }
            else {
                // Remove generated track progress
                this.el.style.removeProperty('--range-progress');
            }
            // Restore an authored accessible value after custom formatting
            if (this.options.formatValue) {
                // Restore a present or originally absent accessible value
                if (this._originalValueText === null) {
                    // Remove generated accessible formatting
                    this.el.removeAttribute('aria-valuetext');
                }
                else {
                    // Restore the authored accessible value
                    this.el.setAttribute('aria-valuetext', this._originalValueText);
                }
            }
            // Release the public range instance
            this.el['M_Range'] = undefined;
        }
        /** Initialize uninitialized ranges currently in the document. */
        static Init() {
            if (typeof document === 'undefined')
                return;
            document.querySelectorAll('.range-interval:not(.no-autoinit)').forEach(el => {
                if (!RangeInterval.getInstance(el))
                    RangeInterval.init(el);
            });
            document.querySelectorAll('input[type=range]').forEach(el => {
                if (!Range.getInstance(el))
                    Range.init(el);
            });
        }
    }
    /** Two native sliders sharing a track. The first input defines min, max and step. */
    class RangeInterval extends Component {
        start;
        end;
        _ranges;
        _control;
        _fields = [];
        _editing;
        _attributes;
        _resize;
        _form;
        _resetTimer;
        _disposed = false;
        _originalAttributes;
        _originalStyle;
        constructor(el, options = {}) {
            const inputs = el.querySelectorAll('input[type="range"]');
            if (inputs.length !== 2 || Array.from(inputs).some(input => input.parentElement !== el))
                throw new Error('RangeInterval requires exactly two direct range input children.');
            super(el, options, RangeInterval);
            this.start = inputs[0];
            this.end = inputs[1];
            this.options = { ...RangeInterval.defaults, ...options, showTicks: false };
            this._originalStyle = el.getAttribute('style');
            this._originalAttributes = new Map(Array.from(inputs, input => [input, new Map((input === this.end ? ['min', 'max', 'step', 'aria-valuemin', 'aria-valuemax'] : ['aria-valuemin', 'aria-valuemax']).map(name => [name, input.getAttribute(name)]))]));
            el['M_RangeInterval'] = this;
            this._syncBounds();
            this._ranges = Array.from(inputs, input => Range.init(input, this.options));
            // Capture clamps before the individual Range and application listeners read the value.
            el.addEventListener('input', this._handleInput, true);
            el.addEventListener('change', this._handleInput, true);
            this._form = this.start.form;
            this._form?.addEventListener('reset', this._handleReset);
            this._attributes = new MutationObserver(this.update);
            inputs.forEach(input => this._attributes.observe(input, {
                attributes: true, attributeFilter: ['min', 'max', 'step', 'value', 'disabled', 'dir']
            }));
            if (typeof ResizeObserver !== 'undefined') {
                this._resize = new ResizeObserver(this.update);
                this._resize.observe(el);
            }
            window.addEventListener('resize', this.update);
            if (this.options.showInputs || el.hasAttribute('data-range-inputs'))
                this._createFields();
            this.update();
        }
        static get defaults() {
            return { ...Range.defaults, showInputs: false, startLabel: 'In', endLabel: 'Out' };
        }
        static init(els, options = {}) {
            return super.init(els, options, RangeInterval);
        }
        static getInstance(el) { return el['M_RangeInterval']; }
        /** Read the numeric in/out values in ascending order. */
        getValues() { return [this.start.valueAsNumber, this.end.valueAsNumber]; }
        /** Set both values, applying native bounds/step rounding. Does not dispatch input/change. */
        setValues(start, end) {
            if (!Number.isFinite(start) || !Number.isFinite(end))
                throw new TypeError('RangeInterval values must be finite numbers.');
            this._syncBounds();
            this.start.valueAsNumber = Math.min(start, end);
            this.end.valueAsNumber = Math.max(start, end);
            this.update();
        }
        _syncBounds() {
            for (const name of ['min', 'max', 'step']) {
                const value = this.start.getAttribute(name);
                if (this.end.getAttribute(name) === value)
                    continue;
                if (value === null)
                    this.end.removeAttribute(name);
                else
                    this.end.setAttribute(name, value);
            }
        }
        /** Refresh after programmatic changes. The first input owns the shared bounds and step. */
        update = () => {
            if (this._disposed)
                return;
            this._syncBounds();
            if (this.start.valueAsNumber > this.end.valueAsNumber) {
                const start = this.start.value;
                this.start.value = this.end.value;
                this.end.value = start;
            }
            this._ranges.forEach(range => range.update());
            const [start, end] = this.getValues();
            const numeric = (value, fallback) => value.trim() && Number.isFinite(Number(value)) ? Number(value) : fallback;
            const min = numeric(this.start.min, 0);
            const max = Math.max(min, numeric(this.start.max, 100));
            this.start.setAttribute('aria-valuemin', String(min));
            this.start.setAttribute('aria-valuemax', String(end));
            this.end.setAttribute('aria-valuemin', String(start));
            this.end.setAttribute('aria-valuemax', String(max));
            const handleSize = parseFloat(getComputedStyle(this.start).getPropertyValue('--range-handle-size')) || 20;
            this.el.style.setProperty('--range-edge', `${handleSize / 2}px`);
            this.el.style.setProperty('--range-start', this.start.style.getPropertyValue('--range-progress'));
            this.el.style.setProperty('--range-end', this.end.style.getPropertyValue('--range-progress'));
            // At the maximum the in handle must remain reachable when both handles coincide.
            this.el.style.setProperty('--range-start-layer', start === max ? '2' : '1');
            this._fields.forEach((field, index) => {
                const input = index === 0 ? this.start : this.end;
                field.min = String(index === 0 ? min : start);
                field.max = String(index === 0 ? end : max);
                field.step = this.start.step || '1';
                field.disabled = input.matches(':disabled');
                if (field !== this._editing)
                    updateRangeReadout(field, formatRangeNumber(input));
            });
        };
        _handleInput = (event) => {
            if (event.target !== this.start && event.target !== this.end)
                return;
            if (this.start.valueAsNumber > this.end.valueAsNumber) {
                if (event.target === this.start)
                    this.start.value = this.end.value;
                else
                    this.end.value = this.start.value;
            }
            this.update();
        };
        _createFields() {
            this._control = document.createElement('div');
            this._control.className = 'range-control';
            this._control.dataset.rangeVariant = this.el.dataset.rangeVariant || 'filled';
            // Keep the fields in the same directional context as the slider.
            if (this.el.hasAttribute('dir'))
                this._control.dir = this.el.dir;
            this.el.before(this._control);
            this._control.append(this.el);
            [this.options.startLabel, this.options.endLabel].forEach((text, index) => {
                const label = document.createElement('label');
                label.className = 'range-control-value';
                const caption = document.createElement('span');
                caption.textContent = text;
                const field = document.createElement('input');
                field.type = 'number';
                field.setAttribute('aria-label', text);
                // The native ranges remain the only named/submitted values.
                field.addEventListener('input', this._handleField);
                field.addEventListener('change', this._handleField);
                field.addEventListener('blur', this._handleFieldBlur);
                label.append(caption, createRangeReadout(field));
                this._fields.push(field);
                if (index === 0)
                    this._control.prepend(label);
                else
                    this._control.append(label);
            });
        }
        _handleField = (event) => {
            const field = event.currentTarget;
            const input = this._fields.indexOf(field) === 0 ? this.start : this.end;
            event.stopPropagation();
            if (input.matches(':disabled'))
                return;
            // Allow empty/partial drafts and multi-digit typing; normalize on commit.
            this._editing = event.type === 'input' ? field : undefined;
            if (Number.isFinite(field.valueAsNumber)) {
                input.valueAsNumber = field.valueAsNumber;
                input.dispatchEvent(new Event(event.type, { bubbles: true }));
            }
            else if (event.type === 'change')
                this.update();
            this._editing = undefined;
        };
        _handleFieldBlur = () => { this._editing = undefined; this.update(); };
        _handleReset = () => {
            clearTimeout(this._resetTimer);
            this._resetTimer = setTimeout(this.update, 0);
        };
        destroy() {
            this._disposed = true;
            clearTimeout(this._resetTimer);
            this._attributes.disconnect();
            this._resize?.disconnect();
            this._form?.removeEventListener('reset', this._handleReset);
            window.removeEventListener('resize', this.update);
            this.el.removeEventListener('input', this._handleInput, true);
            this.el.removeEventListener('change', this._handleInput, true);
            this._ranges.forEach(range => range.destroy());
            this._fields.forEach(field => {
                clearRangeReadout(field);
                field.removeEventListener('input', this._handleField);
                field.removeEventListener('change', this._handleField);
                field.removeEventListener('blur', this._handleFieldBlur);
            });
            if (this._control) {
                this._control.replaceWith(this.el);
                this._control = undefined;
            }
            this._fields = [];
            this._originalAttributes.forEach((attributes, input) => attributes.forEach((value, name) => {
                if (value === null)
                    input.removeAttribute(name);
                else
                    input.setAttribute(name, value);
            }));
            for (const name of ['--range-start', '--range-end', '--range-start-layer', '--range-edge']) {
                const original = document.createElement('div');
                original.setAttribute('style', this._originalStyle || '');
                const value = original.style.getPropertyValue(name);
                if (value)
                    this.el.style.setProperty(name, value, original.style.getPropertyPriority(name));
                else
                    this.el.style.removeProperty(name);
            }
            this.el['M_RangeInterval'] = undefined;
        }
    }

    /**
     * Search Input
     *
     * Reusable Studio Resource search field with application-owned matching.
     * @package kmaterialize
     */
    /** Dependencies */
    /** Default presentation and matching behavior. */
    const _defaults$b = {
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
    class SearchInput extends Component {
        /** Completion of the most recently requested search. */
        ready;
        /** Generated control wrapper. */
        wrapper;
        /** Optional accessible expansion button. */
        _toggle = null;
        /** Legacy toolbar container retained across initialization. */
        _legacyWrapper;
        /** Original classes on an adopted toolbar container. */
        _legacyWrapperClass;
        /** Authored legacy toggle reused by the shared search implementation. */
        _legacyToggle;
        /** Original toggle attributes and child nodes restored on disposal. */
        _toggleAttributes = new Map();
        /** Original toggle children, including attached application listeners. */
        _toggleChildren = [];
        /** Native focus attributes temporarily changed by collapsed mode. */
        _inputAttributes = new Map();
        /** Original input identifier when expansion needs to generate one. */
        _originalInputId;
        /** Identifier generated for aria-controls, if needed. */
        _generatedInputId = null;
        /** Markup created by this instance, excluding any adopted toggle. */
        _generatedNodes = [];
        /** Generated clear action. */
        _clear;
        /** Accessible result feedback. */
        _status;
        /** Listener lifetime. */
        _listeners = new AbortController();
        /** Disabled and readonly state observer. */
        _observer;
        /** Classes added by this instance. */
        _addedClasses;
        /** Current request generation. */
        _request = 0;
        /** Last searched native input value. */
        _query = "";
        /** Composition state for IME input. */
        _composing = false;
        /** Prevent pending work from touching a destroyed control. */
        _destroyed = false;
        /** Deferred native form reset synchronization. */
        _resetTimer;
        /** Unique status identifiers, including inputs without an ID. */
        static _nextId = 0;
        /** Build the control around the supplied input. */
        constructor(el, options = {}) {
            // Initialize the component and dispose an earlier instance
            super(el, options, SearchInput);
            // Store the public instance
            this.el.M_SearchInput = this;
            // Recognize the existing toolbar search presentation
            this._legacyWrapper = this.el.parentElement?.matches(".toolbar-search") ? this.el.parentElement : null;
            // Preserve an adopted container's original class attribute
            this._legacyWrapperClass = this._legacyWrapper?.getAttribute("class") ?? null;
            // Reuse the original native toggle and its application listeners
            this._legacyToggle = this._legacyWrapper?.querySelector("button.toolbar-search-toggle") ?? null;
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
            if (!this._legacyWrapper) {
                // Insert a generated container beside the original input
                this.el.before(this.wrapper);
            }
            // Retain the original input node and its existing listeners
            if (!this._legacyWrapper) {
                // Move only inputs that do not already belong to an adopted container
                this.wrapper.append(this.el);
            }
            // Remember only classes introduced by this component
            this._addedClasses = ["browser-default", "search-input-field"].filter(name => !this.el.classList.contains(name));
            // Prevent ordinary floating-label styles from overriding the pill
            this.el.classList.add(...this._addedClasses);
            // Create or adopt an accessible expansion control
            if (this.options.expandable || this._legacyToggle) {
                // Configure the search action and its restoration state
                this._setupToggle();
            }
            else if (this.options.icon) {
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
            if (this.options.iconRight) {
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
            for (let parent = this.el.parentElement; parent; parent = parent.parentElement) {
                // Follow inherited native disabled state
                if (parent instanceof HTMLFieldSetElement) {
                    // Synchronize the clear action when its fieldset changes
                    this._observer.observe(parent, { attributes: true, attributeFilter: ["disabled"] });
                }
            }
            // Evaluate a prefilled field and initialize visibility
            this.ready = this.refresh();
        }
        /** Read default options. */
        static get defaults() {
            // Prepare result
            const result = _defaults$b;
            // Return result
            return result;
        }
        /** Initialize the supplied input or collection. */
        static init(els, options = {}) {
            // Prepare result
            const result = super.init(els, options, SearchInput);
            // Return result
            return result;
        }
        /** Retrieve an input's current instance. */
        static getInstance(el) {
            // Prepare result
            const result = el.M_SearchInput;
            // Return result
            return result;
        }
        /** Report whether the native input is currently presented. */
        get isExpanded() {
            // Prepare result
            const result = !this.options.expandable || this.wrapper.classList.contains("is-expanded");
            // Return result
            return result;
        }
        /** Reveal the field and move keyboard focus into it. */
        expand() {
            // Respect native disabled state and component lifetime
            if (!this._destroyed && !this.el.matches(":disabled")) {
                // Reveal editable or readonly search text
                this._setExpanded(true);
                // Continue the search workflow in the native field
                this.el.focus();
            }
        }
        /** Collapse an empty expandable field, retaining the accessible toggle. */
        collapse() {
            // Keep active queries visible until the application or user clears them
            if (!this._destroyed && this.options.expandable && !this.el.value) {
                // Keep focus on a visible control when collapsing from inside the field
                if (this.wrapper.contains(document.activeElement)) {
                    // Return keyboard focus to the expansion button
                    this._toggle?.focus();
                }
                // Present only the search action
                this._setExpanded(false);
            }
        }
        /** Read the native input value. */
        getValue() {
            // Prepare result
            const result = this.el.value;
            // Return result
            return result;
        }
        /** Set a value and optionally emit bubbling input/change events. */
        setValue(value, emit = false) {
            // Ignore work after disposal
            if (!this._destroyed) {
                // Update the native form value
                this.el.value = value;
                // Refresh matching and control visibility
                this.ready = this.refresh();
                // Notify application listeners when requested
                if (emit) {
                    // Emit a native editing notification
                    this.el.dispatchEvent(new Event("input", { bubbles: true }));
                    // Emit a committed change notification
                    this.el.dispatchEvent(new Event("change", { bubbles: true }));
                }
            }
        }
        /** Clear editable fields and preserve the user's keyboard workflow. */
        clear() {
            // Respect native disabled and readonly state
            if (!this._destroyed && !this.el.matches(":disabled") && !this.el.readOnly) {
                // Restore the unfiltered application state and emit change events
                this.setValue("", true);
                // Return focus to the search field
                this.el.focus();
            }
        }
        /** Recompute results after the query or application data changes. */
        async refresh() {
            // Ignore work after disposal
            if (!this._destroyed) {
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
                try {
                    // Request the application's count, including an empty query to reset filtering
                    const count = await this.options.getMatches?.(query, this);
                    // Apply only the latest result for the currently displayed value
                    if (!this._destroyed && request === this._request && this.el.value === this._query && query && this.options.showMatches && count != null) {
                        // Reject invalid counts instead of displaying misleading feedback
                        if (!Number.isInteger(count) || count < 0) {
                            // Report the callback contract violation
                            throw new RangeError("SearchInput.getMatches must return a non-negative integer or null.");
                        }
                        // Render plain text with a custom formatter or singular/plural labels
                        this._status.textContent = this.options.formatMatches
                            ? this.options.formatMatches(count, query, this)
                            : `${count} ${count === 1 ? this.options.matchSingular : this.options.matchPlural}`;
                    }
                }
                catch (error) {
                    // Ignore failures from superseded requests
                    if (!this._destroyed && request === this._request) {
                        // Notify application error handling
                        this.options.onError?.(error, query, this);
                    }
                }
            }
        }
        /** Remove generated controls and release listeners and pending work. */
        destroy() {
            // Dispose each instance only once
            if (!this._destroyed) {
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
                if (descriptions.length) {
                    // Retain existing help text
                    this.el.setAttribute("aria-describedby", descriptions.join(" "));
                }
                else {
                    // Remove the generated description attribute
                    this.el.removeAttribute("aria-describedby");
                }
                // Remove only classes owned by this instance
                this.el.classList.remove(...this._addedClasses);
                // Restore native accessibility and keyboard attributes
                for (const name of this._inputAttributes.keys()) {
                    // Undo collapsed-state overrides
                    this._restoreInputAttribute(name);
                }
                // Remove an automatically assigned ID unless the application replaced it
                if (this._generatedInputId && this.el.id === this._generatedInputId) {
                    // Restore an originally absent or empty identifier
                    if (this._originalInputId === null) {
                        // Remove the generated attribute
                        this.el.removeAttribute("id");
                    }
                    else {
                        // Restore the authored identifier
                        this.el.setAttribute("id", this._originalInputId);
                    }
                }
                // Remove only generated markup from adopted or new containers
                for (const node of this._generatedNodes) {
                    // Release this instance's generated node
                    node.remove();
                }
                // Restore an adopted button's original contents and attributes
                if (this._legacyToggle) {
                    // Restore the original child nodes without losing their listeners
                    this._legacyToggle.replaceChildren(...this._toggleChildren);
                    // Restore each attribute owned by this component
                    for (const [name, value] of this._toggleAttributes) {
                        // Restore present or originally absent attributes
                        if (value === null) {
                            // Remove a generated toggle attribute
                            this._legacyToggle.removeAttribute(name);
                        }
                        else {
                            // Restore the authored toggle attribute
                            this._legacyToggle.setAttribute(name, value);
                        }
                    }
                }
                // Restore the original input position when still inside the wrapper
                if (!this._legacyWrapper && this.el.parentElement === this.wrapper) {
                    // Move the input before the wrapper if mounted
                    this.wrapper.before(this.el);
                    // Detach an input initialized without a parent
                    if (this.el.parentElement === this.wrapper) {
                        // Release the detached input from generated markup
                        this.el.remove();
                    }
                }
                // Restore an adopted container or remove the generated one
                if (this._legacyWrapper) {
                    // Restore the original toolbar presentation classes
                    this.wrapper.setAttribute("class", this._legacyWrapperClass || "");
                }
                else {
                    // Remove the generated wrapper
                    this.wrapper.remove();
                }
                // Release the public instance reference
                this.el.M_SearchInput = undefined;
            }
        }
        /** Read declarative presentation options without evaluating callbacks from HTML. */
        _readDataOptions() {
            // Prepare result
            const result = {};
            // Read nullable leading and trailing icons
            for (const [option, attribute] of [["icon", "data-search-icon"], ["iconRight", "data-search-icon-right"]]) {
                // Read the exact authored icon value
                const value = this.el.getAttribute(attribute);
                // Preserve defaults when the attribute is absent
                if (value !== null) {
                    // Treat an empty icon name as a request to omit that icon
                    result[option] = value.trim() || null;
                }
            }
            // Read text options, including deliberately empty labels
            for (const [option, attribute] of [
                ["clearIcon", "data-search-clear-icon"],
                ["clearLabel", "data-search-clear-label"],
                ["matchSingular", "data-search-match-singular"],
                ["matchPlural", "data-search-match-plural"],
                ["expandLabel", "data-search-expand-label"],
            ]) {
                // Read the authored label or clear glyph
                const value = this.el.getAttribute(attribute);
                // Preserve defaults when the attribute is absent
                if (value !== null) {
                    // Keep custom text as plain strings
                    result[option] = value;
                }
            }
            // Read opt-in and opt-out presentation switches
            for (const [option, attribute] of [
                ["clearable", "data-search-clearable"],
                ["showMatches", "data-search-show-matches"],
                ["fullWidth", "data-search-full-width"],
                ["expandable", "data-search-expandable"],
            ]) {
                // Read the authored boolean value
                const value = this.el.getAttribute(attribute);
                // Preserve defaults when the attribute is absent
                if (value !== null) {
                    // Support bare attributes and explicit true or false values
                    result[option] = value.trim().toLowerCase() !== "false";
                }
            }
            // Return result
            return result;
        }
        /** Configure a generated or adopted toggle and preserve authored state. */
        _setupToggle() {
            // Use the original native button when upgrading toolbar markup
            this._toggle = this._legacyToggle || document.createElement("button");
            // Preserve an adopted button's original DOM and attributes
            if (this._legacyToggle) {
                // Keep the actual original child nodes
                this._toggleChildren = Array.from(this._toggle.childNodes);
                // Record attributes that the shared search implementation owns
                for (const name of ["class", "type", "aria-label", "aria-controls", "aria-expanded", "disabled"]) {
                    // Preserve each authored value or absence
                    this._toggleAttributes.set(name, this._toggle.getAttribute(name));
                }
            }
            else {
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
            if (!this.el.id) {
                // Allocate a unique control identifier
                this._generatedInputId = `search-input-field-${++SearchInput._nextId}`;
                // Associate the native input with its opener
                this.el.id = this._generatedInputId;
            }
            // Link the opener to the native input
            this._toggle.setAttribute("aria-controls", this.el.id);
            // Snapshot focus attributes modified by collapsed mode
            if (this.options.expandable) {
                // Record only the attributes changed during expansion
                for (const name of ["tabindex", "aria-hidden"]) {
                    // Preserve authored keyboard and accessibility behavior
                    this._inputAttributes.set(name, this.el.getAttribute(name));
                }
            }
            // Reflect the always-open state when a legacy input opts out of expansion
            this._toggle.setAttribute("aria-expanded", String(!this.options.expandable));
        }
        /** Restore one native attribute after collapsed mode. */
        _restoreInputAttribute(name) {
            // Read the input's authored attribute
            const value = this._inputAttributes.get(name);
            // Restore an originally absent or present value
            if (value == null) {
                // Remove the temporary attribute
                this.el.removeAttribute(name);
            }
            else {
                // Restore the authored attribute value
                this.el.setAttribute(name, value);
            }
        }
        /** Synchronize visual and accessible expansion state. */
        _setExpanded(expanded) {
            // Keep always-open controls independent of expansion state
            if (this.options.expandable) {
                // Apply the expanded presentation
                this.wrapper.classList.toggle("is-expanded", expanded);
                // Expose the same state to assistive technology
                this._toggle?.setAttribute("aria-expanded", String(expanded));
                // Keep the collapsed field out of sequential focus and the accessibility tree
                if (expanded) {
                    // Restore the authored tab order
                    this._restoreInputAttribute("tabindex");
                    // Restore the authored accessibility visibility
                    this._restoreInputAttribute("aria-hidden");
                }
                else {
                    // Keep the collapsed opener as the keyboard entry point
                    this.el.tabIndex = -1;
                    // Hide the visually collapsed field from assistive technology
                    this.el.setAttribute("aria-hidden", "true");
                }
            }
        }
        /** Create a decorative icon using text rather than HTML. */
        _createIcon(name) {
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
        _syncControls() {
            // Hide the action when disabled by configuration or unnecessary
            this._clear.hidden = !this.options.clearable || !this.el.value;
            // Respect direct and inherited disabled state and readonly fields
            this._clear.disabled = this.el.matches(":disabled") || this.el.readOnly;
            // Reflect disabled state in the wrapper appearance
            this.wrapper.classList.toggle("is-disabled", this.el.matches(":disabled"));
            // Keep an expandable opener disabled with its native input
            if (this._toggle) {
                // Respect direct and inherited disabled state
                this._toggle.disabled = this.el.matches(":disabled");
            }
            // Keep active or focused input text visible
            if (this.el.value || document.activeElement === this.el) {
                // Reveal prefilled or programmatically updated queries
                this._setExpanded(true);
            }
            else if (!this.wrapper.contains(document.activeElement)) {
                // Collapse empty searches when focus is elsewhere
                this._setExpanded(false);
            }
        }
        /** Match completed edits, including native cancellation. */
        _handleInput = () => {
            // Wait for IME completion and ignore repeated native search events
            if (!this._composing && this.el.value !== this._query) {
                // Track the latest result promise
                this.ready = this.refresh();
            }
        };
        /** Clear the field through its visible action. */
        _handleClear = () => {
            // Run the shared clear behavior
            this.clear();
        };
        /** Open the search from its accessible native button. */
        _handleExpand = () => {
            // Reveal and focus the native input
            this.expand();
        };
        /** Follow programmatic focus on the original native input. */
        _handleFocusIn = (event) => {
            // Avoid reopening when Escape returns focus to the toggle
            if (event.target === this.el) {
                // Reveal the focused native input
                this._setExpanded(true);
            }
        };
        /** Collapse empty searches after focus has moved outside the whole field. */
        _handleFocusOut = () => {
            // Wait for the browser to assign the next focused element
            queueMicrotask(() => {
                // Ignore internal focus changes and disposed instances
                if (!this._destroyed && !this.el.value && !this.wrapper.contains(document.activeElement)) {
                    // Return to the compact search action
                    this._setExpanded(false);
                }
            });
        };
        /** Clear with Escape and collapse expandable fields back to their opener. */
        _handleKeydown = (event) => {
            // Leave composition and disabled fields untouched
            if (event.key === "Escape" && !event.isComposing && !this._composing && !this.el.matches(":disabled")) {
                // Determine whether the query can be cleared
                const canClear = Boolean(this.el.value) && !this.el.readOnly;
                // Determine whether an empty expandable field can close
                const canCollapse = this.options.expandable && this.isExpanded && !this.el.value;
                // Consume Escape only when it performs a search action
                if (canClear || canCollapse) {
                    // Prevent native search cancellation from repeating the action
                    event.preventDefault();
                    // Keep parent popup shortcuts from closing the search workflow
                    event.stopPropagation();
                    // Reset editable queries through the shared clear behavior
                    if (canClear) {
                        // Clear the application filter and emit native editing events
                        this.clear();
                    }
                    // Collapse expandable inputs while always-open fields retain focus
                    this.collapse();
                }
            }
        };
        /** Pause matching while composing a character. */
        _handleCompositionStart = () => {
            // Mark the composition as active
            this._composing = true;
            // Invalidate a search started before composition
            this._request++;
            // Remove obsolete match feedback
            this._status.textContent = "";
        };
        /** Match the final composed value. */
        _handleCompositionEnd = () => {
            // Resume ordinary input handling
            this._composing = false;
            // Recompute even if composition restored the previous value
            this.ready = this.refresh();
        };
        /** Follow the browser's default form reset action. */
        _handleReset = (event) => {
            // Replace any previously queued reset update
            clearTimeout(this._resetTimer);
            // Wait until native default values have been restored
            this._resetTimer = setTimeout(() => {
                // Respect resets canceled by the application
                if (!event.defaultPrevented && !this._destroyed) {
                    // Recompute matches for the restored value
                    this.ready = this.refresh();
                }
            }, 0);
        };
    }

    const _defaults$a = {};
    // @implement /Users/kzarshenas/Sites/RodeoFx/rodeo_toolkit_2/app/Environment/Partials/PlanningToolbar.ts
    // Generic track indicators and search ownership, with all search behavior
    // delegated to SearchInput instead of the application filter/state system.
    class Toolbar extends Component {
        _tracks;
        /** Search fields initialized and owned by this toolbar. */
        _searchInputs = [];
        constructor(el, options) {
            // Dispose an earlier toolbar instance before initialization
            super(el, options, Toolbar);
            // Store the public instance
            this.el.M_Toolbar = this;
            // Merge application options with defaults
            this.options = { ...Toolbar.defaults, ...options };
            // Locate segmented track controls
            this._tracks = Array.from(this.el.querySelectorAll('.toolbar-track'));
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
        static get defaults() {
            return _defaults$a;
        }
        static init(els, options = {}) {
            return super.init(els, options, Toolbar);
        }
        static getInstance(el) {
            // Prepare result
            const result = el.M_Toolbar;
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
        _initSearchInputs() {
            // Collect fields that have not opted out of automatic initialization
            const inputs = this.el.querySelectorAll('input[data-search-input]:not(.no-autoinit), input.toolbar-search-input:not(.no-autoinit)');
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
        _handleTrackClick = (e) => {
            const item = e.target.closest('.toolbar-track-item');
            if (!item)
                return;
            const track = item.closest('.toolbar-track');
            if (!track || !this._tracks.includes(track))
                return;
            track.querySelectorAll('.toolbar-track-item.is-active').forEach((el) => el.classList.remove('is-active'));
            item.classList.add('is-active');
            this._moveIndicator(track, true);
        };
        _handleWindowResize = () => {
            this._tracks.forEach((track) => this._moveIndicator(track, false));
        };
        _moveIndicator(track, animate) {
            const indicator = track.querySelector('.toolbar-track-indicator');
            const active = track.querySelector('.toolbar-track-item.is-active');
            if (!indicator || !active)
                return;
            if (!animate)
                indicator.style.transition = 'none';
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

    const _defaults$9 = {
        showLabel: 'Show password',
        hideLabel: 'Hide password'
    };
    /**
     * Show or hide a password with an accessible suffix button.
     * Existing data-password-toggle-icon wrappers remain supported.
     */
    class PasswordInput extends Component {
        _suffixEl;
        _stateObserver;
        _originalAttributes = new Map();
        constructor(el, options) {
            super(el, options, PasswordInput);
            this.el.M_PasswordInput = this;
            this.options = { ...PasswordInput.defaults, ...options };
            this._suffixEl = this.el.parentElement?.querySelector('[data-password-toggle-icon]') ?? null;
            if (this._suffixEl) {
                for (const name of ['type', 'role', 'tabindex', 'aria-label', 'aria-pressed', 'aria-controls', 'aria-disabled', 'disabled', 'icon-text'])
                    this._originalAttributes.set(name, this._suffixEl.getAttribute(name));
                if (this._suffixEl instanceof HTMLButtonElement) {
                    this._suffixEl.type = 'button';
                }
                else if (!this._isCrazyButton()) {
                    this._suffixEl.setAttribute('role', 'button');
                    this._suffixEl.tabIndex = 0;
                }
                if (this.el.id)
                    this._suffixEl.setAttribute('aria-controls', this.el.id);
            }
            // Read the actual input type, including an initially visible password.
            this._syncState();
            this._suffixEl?.addEventListener('click', this._handleToggleClick);
            this._suffixEl?.addEventListener('keydown', this._handleToggleKeydown);
            this._stateObserver = new MutationObserver(() => this._syncState());
            this._stateObserver.observe(this.el, { attributes: true, attributeFilter: ['type', 'disabled'] });
            for (let parent = this.el.parentElement; parent; parent = parent.parentElement) {
                if (parent instanceof HTMLFieldSetElement)
                    this._stateObserver.observe(parent, { attributes: true, attributeFilter: ['disabled'] });
            }
        }
        static get defaults() {
            return _defaults$9;
        }
        static init(els, options = {}) {
            return super.init(els, options, PasswordInput);
        }
        static getInstance(el) {
            return el.M_PasswordInput;
        }
        /** Remove listeners and restore the supplied button attributes. */
        destroy() {
            this._stateObserver.disconnect();
            this._suffixEl?.removeEventListener('click', this._handleToggleClick);
            this._suffixEl?.removeEventListener('keydown', this._handleToggleKeydown);
            for (const [name, value] of this._originalAttributes) {
                if (value === null)
                    this._suffixEl?.removeAttribute(name);
                else
                    this._suffixEl?.setAttribute(name, value);
            }
            this.el.M_PasswordInput = undefined;
        }
        /** Toggle without submitting the form or changing its value or selection. */
        toggle() {
            if (this.el.matches(':disabled'))
                return;
            const start = this.el.selectionStart;
            const end = this.el.selectionEnd;
            const direction = this.el.selectionDirection;
            this.el.type = this.el.type === 'password' ? 'text' : 'password';
            if (start !== null && end !== null)
                this.el.setSelectionRange(start, end, direction ?? undefined);
            this._syncState();
        }
        _isCrazyButton() {
            return this._suffixEl?.matches('crazy-button, regular-btn') ?? false;
        }
        _syncState() {
            const visible = this.el.type === 'text';
            const disabled = this.el.matches(':disabled');
            this.el.dataset.passwordVisible = visible ? '1' : '0';
            this._suffixEl?.setAttribute('aria-label', visible ? this.options.hideLabel : this.options.showLabel);
            this._suffixEl?.setAttribute('aria-pressed', String(visible));
            this._suffixEl?.setAttribute('aria-disabled', String(disabled));
            if (this._suffixEl instanceof HTMLButtonElement)
                this._suffixEl.disabled = disabled;
            if (this._isCrazyButton()) {
                this._suffixEl?.toggleAttribute('disabled', disabled);
                this._suffixEl?.setAttribute('icon-text', visible ? 'visibility_off' : 'visibility');
            }
            else {
                const icon = this._suffixEl?.querySelector('i');
                if (icon)
                    icon.textContent = visible ? 'visibility_off' : 'visibility';
            }
        }
        _handleToggleClick = (event) => {
            event.preventDefault();
            this.toggle();
        };
        _handleToggleKeydown = (event) => {
            // Native buttons already dispatch clicks for Enter and Space.
            if (this._suffixEl instanceof HTMLButtonElement || this._isCrazyButton() || !['Enter', ' '].includes(event.key))
                return;
            event.preventDefault();
            this.toggle();
        };
    }

    // @implement /Users/kzarshenas/Sites/CrazyProject/CrazyPHP/src/Front/Library/Utility/Form/Color.ts
    // Built-in French translation for Pickr's UI strings, activated by
    // `data-color-locale="fr-fr"` alone - no separate options object required
    // from the consumer, unlike a fully custom `options.locale` override.
    const FR_FR = {
        'ui:dialog': 'boîte de dialogue du sélecteur de couleur',
        'btn:toggle': 'basculer la boîte de dialogue du sélecteur de couleur',
        'btn:swatch': 'échantillon de couleur',
        'btn:last-color': 'utiliser la couleur précédente',
        'btn:save': 'Enregistrer',
        'btn:cancel': 'Annuler',
        'btn:clear': 'Effacer',
        'aria:btn:save': 'enregistrer et fermer',
        'aria:btn:cancel': 'annuler et fermer',
        'aria:btn:clear': 'effacer et fermer',
        'aria:input': 'champ de saisie de couleur',
        'aria:palette': 'zone de sélection des couleurs',
        'aria:hue': 'curseur de sélection de teinte',
        'aria:opacity': "curseur de sélection d'opacité"
    };
    const _defaults$8 = {
        theme: 'classic',
        opacity: true,
        swatches: [
            'rgba(244, 67, 54, 1)',
            'rgba(233, 30, 99, 0.95)',
            'rgba(156, 39, 176, 0.9)',
            'rgba(103, 58, 183, 0.85)',
            'rgba(63, 81, 181, 0.8)',
            'rgba(33, 150, 243, 0.75)',
            'rgba(3, 169, 244, 0.7)',
            'rgba(0, 188, 212, 0.7)',
            'rgba(0, 150, 136, 0.75)',
            'rgba(76, 175, 80, 0.8)',
            'rgba(139, 195, 74, 0.85)',
            'rgba(205, 220, 57, 0.9)',
            'rgba(255, 235, 59, 0.95)',
            'rgba(255, 193, 7, 1)'
        ]
    };
    // @implement /Users/kzarshenas/Sites/CrazyProject/CrazyPHP/src/Front/Library/Utility/Form/Color.ts
    // Enhances a native `<input type="color" data-color-picker="pickr">` with a
    // full Pickr popup (palette, hue/opacity sliders, swatches, hex/rgba/hsla).
    // If `data-color-picker` is absent the input is left completely untouched -
    // still a plain native color swatch, matching CrazyPHP's own fallback.
    //
    // Pickr remains an optional peerDependency and is loaded on demand via peer-loader.
    class ColorInput extends Component {
        pickr;
        ready;
        _swatchEl;
        _labels;
        constructor(el, options) {
            super(el, options, ColorInput);
            this.el.M_ColorInput = this;
            this.options = {
                ...ColorInput.defaults,
                ...options
            };
            this._swatchEl = document.createElement('div');
            this.el.after(this._swatchEl);
            this.el.classList.add('hide');
            this.el.addEventListener('change', this._handleInputChange);
            this._labels = Array.from(document.querySelectorAll('label')).filter(label => label.htmlFor === this.el.id);
            this._labels.forEach(label => label.addEventListener('click', this._handleLabelClick));
            this.ready = this._setup();
        }
        static get defaults() {
            return _defaults$8;
        }
        static init(els, options = {}) {
            return super.init(els, options, ColorInput);
        }
        static getInstance(el) {
            return el.M_ColorInput;
        }
        destroy() {
            this.el.removeEventListener('change', this._handleInputChange);
            this._labels.forEach(label => label.removeEventListener('click', this._handleLabelClick));
            this.pickr?.destroyAndRemove();
            this._swatchEl.remove();
            this.el.classList.remove('hide');
            this.el.M_ColorInput = undefined;
        }
        _handleInputChange = () => {
            // A programmatic sync must not emit save and recursively dispatch change.
            this.pickr?.setColor(this.el.value, true);
        };
        _handleLabelClick = (event) => {
            // A label associated with a hidden input[type=color] otherwise opens
            // the browser's native picker (notably in Firefox). Route the same
            // accessible label activation to Pickr instead.
            event.preventDefault();
            void this.ready.then(() => this.pickr?.show());
        };
        async _setup() {
            const Pickr = await loadPeer({
                specifier: '@simonwep/pickr',
                globalName: 'Pickr',
                feature: 'Color input (Pickr) enhancement',
                cdnHint: '<link rel="stylesheet" href="path/to/pickr-classic.min.css">\n' +
                    '    <script src="path/to/pickr.min.js"></script>\n' +
                    '    (self-hosted - copy from node_modules/@simonwep/pickr/dist/, or a CDN of your choice)'
            }, () => import('@simonwep/pickr'));
            const dataset = this.el.dataset;
            const theme = (['classic', 'monolith', 'nano'].includes(dataset.colorTheme ?? '')
                ? dataset.colorTheme
                : this.options.theme);
            const lockOpacity = dataset.colorOpacity !== undefined
                ? ['false', '0', '', 'null'].includes(dataset.colorOpacity)
                : !this.options.opacity;
            const pickrOptions = {
                el: this._swatchEl,
                theme,
                lockOpacity,
                swatches: this.options.swatches,
                components: {
                    preview: true,
                    opacity: true,
                    hue: true,
                    interaction: {
                        hex: true,
                        rgba: true,
                        hsla: true,
                        hsva: true,
                        cmyk: true,
                        input: true,
                        clear: true,
                        save: true
                    }
                }
            };
            if (this.options.locale) {
                pickrOptions.i18n = this.options.locale;
            }
            else if (dataset.colorLocale === 'fr-fr') {
                pickrOptions.i18n = FR_FR;
            }
            const currentValue = this.el.getAttribute('value');
            if (currentValue && currentValue !== 'randomHex()') {
                pickrOptions.default = currentValue;
            }
            else if (this.el.hasAttribute('default')) {
                const currentDefault = this.el.getAttribute('default');
                if (currentDefault === 'randomHex()') {
                    const randomColor = Math.floor(Math.random() * 16777216);
                    pickrOptions.default = `#${randomColor.toString(16).padStart(6, '0')}`;
                }
                else if (currentDefault) {
                    pickrOptions.default = currentDefault;
                }
            }
            this.pickr = Pickr.create(pickrOptions);
            if (this.el.disabled)
                this.pickr.disable();
            this.pickr.on('save', (color, instance) => {
                const hexa = color?.toHEXA().toString();
                if (hexa) {
                    this.el.value = hexa;
                    this.el.dispatchEvent(new Event('change', { bubbles: true }));
                }
                instance.hide();
            });
        }
    }

    const _defaults$7 = {};
    let activeAirDatepickerField;
    // @implement /Users/kzarshenas/Sites/CrazyProject/CrazyPHP/src/Front/Library/Utility/Form/Date.ts
    // Enhances `<input type="text" data-type="date" data-date-picker="air-datepicker">`
    // with the air-datepicker calendar/range picker - deliberately separate from
    // kmaterialize's own native `components/datepicker/` (a different, already
    // existing class-based component); this one is opted into per-input via the
    // `data-date-picker` attribute so it never collides with `.datepicker`
    // elements. The `multiple` attribute switches the picker into range mode,
    // `data-date-format`/`data-date-lang` (only "fr-FR" ported so far) mirror
    // CrazyPHP's own dataset convention.
    //
    // air-datepicker is an optional peerDependency, loaded on demand via
    // peer-loader. Its own base stylesheet (air-datepicker/air-datepicker.css)
    // must be imported separately by the consumer - see the docs page.
    class AirDatepickerField extends Component {
        picker;
        ready;
        _triggers;
        _handleOutsideClick = (e) => {
            const calendarEl = document.querySelector('.air-datepicker');
            const clickedTrigger = this._triggers.some(trigger => trigger.contains(e.target));
            if (calendarEl instanceof HTMLElement &&
                !calendarEl.contains(e.target) &&
                !this.el.contains(e.target) &&
                !clickedTrigger) {
                this.picker?.hide();
            }
        };
        constructor(el, options) {
            super(el, options, AirDatepickerField);
            this.el.M_AirDatepickerField = this;
            this.options = {
                ...AirDatepickerField.defaults,
                ...options
            };
            const labels = Array.from(document.querySelectorAll('label')).filter(label => label.htmlFor === this.el.id);
            const icons = Array.from(this.el.parentElement?.querySelectorAll('.prefix, .suffix') ?? []);
            this._triggers = [...labels, ...icons];
            this._triggers.forEach(trigger => trigger.addEventListener('click', this._handleTriggerClick));
            this.ready = this._setup();
        }
        static get defaults() {
            return _defaults$7;
        }
        static init(els, options = {}) {
            return super.init(els, options, AirDatepickerField);
        }
        static getInstance(el) {
            return el.M_AirDatepickerField;
        }
        destroy() {
            document.removeEventListener('click', this._handleOutsideClick);
            this._triggers.forEach(trigger => trigger.removeEventListener('click', this._handleTriggerClick));
            this.picker?.destroy();
            if (activeAirDatepickerField === this)
                activeAirDatepickerField = undefined;
            this.el.M_AirDatepickerField = undefined;
        }
        _handleTriggerClick = (event) => {
            event.preventDefault();
            event.stopPropagation();
            void this.ready.then(() => this.picker?.show());
        };
        async _setup() {
            const AirDatepicker = await loadPeer({
                specifier: 'air-datepicker',
                globalName: 'AirDatepicker',
                feature: 'Date input (air-datepicker) enhancement',
                cdnHint: '<link rel="stylesheet" href="path/to/air-datepicker.css">\n' +
                    '    <script src="path/to/air-datepicker.js"></script>\n' +
                    '    (self-hosted - copy from node_modules/air-datepicker/, or a CDN of your choice)'
            }, () => import('air-datepicker'));
            const dataset = this.el.dataset;
            const builtInLocale = dataset.dateLang === 'fr-FR'
                ? (await import('air-datepicker/locale/fr.js')).default
                : (await import('air-datepicker/locale/en.js')).default;
            const pickerOptions = {
                dateFormat: dataset.dateFormat || 'yyyy-MM-dd',
                autoClose: dataset.dateAutoClose !== 'false',
                locale: (this.options.locale ?? builtInLocale),
                onShow: isAnimationComplete => {
                    if (isAnimationComplete)
                        return;
                    if (activeAirDatepickerField && activeAirDatepickerField !== this) {
                        activeAirDatepickerField.picker?.hide();
                    }
                    activeAirDatepickerField = this;
                },
                onHide: isAnimationComplete => {
                    if (isAnimationComplete && activeAirDatepickerField === this) {
                        activeAirDatepickerField = undefined;
                    }
                }
            };
            let multiple = false;
            if (this.el.multiple || dataset.dateRange === 'true') {
                pickerOptions.range = true;
                pickerOptions.multipleDatesSeparator = ' - ';
                multiple = true;
            }
            const initialValue = this.el.getAttribute('value')?.trim();
            if (initialValue) {
                pickerOptions.selectedDates = multiple
                    ? initialValue.split(' - ').map(value => value.trim())
                    : [initialValue];
            }
            if (dataset.dateTimepicker === 'true') {
                pickerOptions.timepicker = true;
                if (dataset.dateTimeFormat)
                    pickerOptions.timeFormat = dataset.dateTimeFormat;
            }
            const supportedViews = ['days', 'months', 'years'];
            if (supportedViews.includes(dataset.dateView ?? '')) {
                pickerOptions.view = dataset.dateView;
            }
            if (supportedViews.includes(dataset.dateMinView ?? '')) {
                pickerOptions.minView = dataset.dateMinView;
            }
            if (dataset.dateMobile === 'true')
                pickerOptions.isMobile = true;
            if (dataset.datePosition) {
                pickerOptions.position = dataset.datePosition;
            }
            if (dataset.dateButtons) {
                const supportedButtons = ['today', 'clear'];
                pickerOptions.buttons = dataset.dateButtons
                    .split(',')
                    .map(button => button.trim())
                    .filter(button => supportedButtons.includes(button));
            }
            if (this.el.hasAttribute('min') && this.el.getAttribute('min')) {
                pickerOptions.minDate = new Date(this.el.getAttribute('min'));
            }
            if (this.el.hasAttribute('max') && this.el.getAttribute('max')) {
                pickerOptions.maxDate = new Date(this.el.getAttribute('max'));
            }
            if (!this.el.required && !pickerOptions.buttons) {
                pickerOptions.buttons = ['clear'];
            }
            pickerOptions.onSelect = ({ date }) => {
                if (multiple && Array.isArray(date) && date.length === 1)
                    return;
                this.el.dispatchEvent(new Event('input', { bubbles: true }));
                this.el.dispatchEvent(new Event('change', { bubbles: true }));
            };
            this.picker = new AirDatepicker(this.el, pickerOptions);
            document.addEventListener('click', this._handleOutsideClick);
        }
    }

    const _defaults$6 = {
        plugins: []
    };
    // Each plugin needs its own literal `import('literal-string')` call (see
    // peer-loader.ts) so Vite/webpack/Rollup can statically discover it - a
    // generic specifier-driven loop can't produce that, hence one entry per
    // plugin instead of building the import call from PLUGIN_SPECS's string.
    const PLUGIN_LOADERS = {
        'image-preview': {
            specifier: 'filepond-plugin-image-preview',
            globalName: 'FilePondPluginImagePreview',
            importer: () => import('filepond-plugin-image-preview')
        },
        'file-validate-type': {
            specifier: 'filepond-plugin-file-validate-type',
            globalName: 'FilePondPluginFileValidateType',
            importer: () => import('filepond-plugin-file-validate-type')
        },
        'image-exif-orientation': {
            specifier: 'filepond-plugin-image-exif-orientation',
            globalName: 'FilePondPluginImageExifOrientation',
            importer: () => import('filepond-plugin-image-exif-orientation')
        }
    };
    // @implement /Users/kzarshenas/Sites/CrazyProject/CrazyPHP/src/Front/Library/Utility/Form/File.ts
    // Enhances the EXISTING `.file-field` structure in place - add
    // `data-file-picker="filepond"` (+ optional `data-file-plugins="a,b,c"`) to
    // an otherwise completely stock `.file-field`, nothing else about the
    // markup changes. FilePond.create() hides the native `<input type=file>`
    // and injects its own root as a *sibling*, it never removes anything from
    // the DOM, so the surrounding button/label/file-path-wrapper stay intact
    // at rest - only the interactive drop area swaps in visually.
    //
    // FilePond and its plugins are optional peerDependencies, loaded on demand
    // via peer-loader.
    class FileInput extends Component {
        pond;
        ready;
        _fileEl;
        _pathEl;
        constructor(el, options) {
            super(el, options, FileInput);
            this.el.M_FileInput = this;
            const pluginsAttr = this.el.dataset.filePlugins;
            this.options = {
                ...FileInput.defaults,
                plugins: pluginsAttr
                    ? pluginsAttr.split(',').map((p) => p.trim())
                    : FileInput.defaults.plugins,
                ...options
            };
            this._fileEl = this.el.querySelector('input[type="file"]');
            this._pathEl = this.el.querySelector('.file-path');
            this.ready = this._setup();
        }
        static get defaults() {
            return _defaults$6;
        }
        static init(els, options = {}) {
            return super.init(els, options, FileInput);
        }
        static getInstance(el) {
            return el.M_FileInput;
        }
        destroy() {
            this.el.classList.remove('file-field-enhanced');
            this.el.querySelector('.btn')?.classList.remove('hide');
            this.el.querySelector('.file-path-wrapper')?.classList.remove('hide');
            this.pond?.destroy();
            this.el.M_FileInput = undefined;
        }
        /** Convenience wrapper over the underlying FilePond instance's own getFiles(). */
        getFiles() {
            return this.pond?.getFiles() ?? [];
        }
        async _setup() {
            if (!this._fileEl) {
                console.error(Error('.file-field enhanced with data-file-picker="filepond" needs an input[type=file]'));
                return;
            }
            const FilePond = await loadPeer({
                specifier: 'filepond',
                globalName: 'FilePond',
                feature: 'File input (FilePond) enhancement',
                cdnHint: '<link rel="stylesheet" href="path/to/filepond.min.css">\n' +
                    '    <script src="path/to/filepond.min.js"></script>\n' +
                    '    (self-hosted - copy from node_modules/filepond/dist/, or a CDN of your choice)'
            }, () => import('filepond'));
            const pluginNames = new Set(this.options.plugins);
            // file-validate-type is auto-registered whenever the input restricts
            // `accept`, matching CrazyPHP's own convention, even if the consumer
            // didn't list it explicitly in data-file-plugins.
            if (this._fileEl.accept)
                pluginNames.add('file-validate-type');
            for (const name of pluginNames) {
                const loader = PLUGIN_LOADERS[name];
                if (!loader)
                    continue;
                const plugin = await loadPeer({
                    specifier: loader.specifier,
                    globalName: loader.globalName,
                    feature: `File input FilePond plugin "${name}"`,
                    cdnHint: `<script src="path/to/${loader.specifier}.min.js"></script> (self-hosted - copy from node_modules/${loader.specifier}/dist/, or a CDN of your choice)`
                }, loader.importer);
                FilePond.registerPlugin(plugin);
            }
            const pondOptions = {};
            const { dataset } = this._fileEl;
            const readBoolean = (value) => value !== 'false';
            pondOptions.allowMultiple = this._fileEl.multiple;
            pondOptions.disabled = this._fileEl.disabled;
            if (dataset.defaultFile)
                pondOptions.files = [dataset.defaultFile];
            if (dataset.maxFiles)
                pondOptions.maxFiles = Number(dataset.maxFiles);
            if (this._fileEl.multiple)
                pondOptions.allowReorder = readBoolean(dataset.allowReorder);
            if (dataset.labelIdle)
                pondOptions.labelIdle = dataset.labelIdle;
            if (dataset.instantUpload !== undefined)
                pondOptions.instantUpload = readBoolean(dataset.instantUpload);
            if (dataset.dropValidation !== undefined)
                pondOptions.dropValidation = readBoolean(dataset.dropValidation);
            if (dataset.imagePreviewHeight)
                pondOptions.imagePreviewHeight = Number(dataset.imagePreviewHeight);
            if (dataset.stylePanelLayout) {
                pondOptions.stylePanelLayout = dataset.stylePanelLayout;
            }
            if (dataset.stylePanelAspectRatio)
                pondOptions.stylePanelAspectRatio = dataset.stylePanelAspectRatio;
            this.pond = FilePond.create(this._fileEl, pondOptions);
            // FilePond inserts its own root as a *sibling* of the input it was
            // given - but that input lives inside .btn (stock .file-field markup
            // is `.btn > input[type=file]`), so the fresh FilePond root lands
            // inside .btn too. Move it back out to be a direct child of .file-field
            // itself before hiding .btn, or hiding .btn would take the whole
            // FilePond widget down with it.
            const pondRoot = this.pond.element;
            if (pondRoot) {
                this.el.appendChild(pondRoot);
                const fileHeight = Number(dataset.fileHeight);
                if (Number.isFinite(fileHeight) && fileHeight > 0) {
                    pondRoot.style.height = `${fileHeight}px`;
                }
                // Matches CrazyPHP's own File.ts behavior - FilePond's free-tier
                // "Powered by FilePond" credit link doesn't fit a themed, branded UI.
                pondRoot.querySelectorAll('.filepond--credits').forEach((el) => el.remove());
            }
            // Everything from the stock .file-field is now redundant - FilePond's
            // own drop zone is the entire upload affordance. Hidden, not removed,
            // so the .file-field structure this component promises to preserve is
            // still there, just not shown alongside FilePond's widget.
            this.el.classList.add('file-field-enhanced');
            this.el.querySelector('.btn')?.classList.add('hide');
            this.el.querySelector('.file-path-wrapper')?.classList.add('hide');
            this._syncPathInput();
            this.pond.on('updatefiles', this._syncPathInput);
        }
        _syncPathInput = () => {
            if (!this._pathEl || !this.pond)
                return;
            this._pathEl.value = this.pond
                .getFiles()
                .map((f) => f.filename)
                .join(', ');
        };
    }

    const _defaults$5 = {};
    function readRemoteSpec(el) {
        const raw = el.dataset.selectRemote;
        if (!raw)
            return undefined;
        try {
            return JSON.parse(raw);
        }
        catch {
            return undefined;
        }
    }
    // @implement /Users/kzarshenas/Sites/CrazyProject/CrazyPHP/src/Front/Library/Utility/Form/Select.ts
    // Enhances an EXISTING native `<select class="tomselected">` with Tom
    // Select - searchable, taggable, remote-loading, dependent-field wiring,
    // clear button, drag-drop reorder. Ported in a somewhat scoped form: the
    // CrazyPHP source's remote-loading path goes through its own app-specific
    // Crazyrequest/Crazyurl HTTP-client and query-param helpers, which have no
    // equivalent in a standalone UI library - this version uses a plain
    // `fetch()` instead, keeping the same `data-select-remote` JSON shape
    // (url/value/label/search/dataKey) and the same `{{field}}` render-template
    // convention.
    //
    // Coexistence with FormSelect: `.tomselected` is a recognized exclusion
    // marker in FormSelect's own AutoInit selector (see src/index.ts), so a
    // `.tomselected` select is never picked up by FormSelect regardless of
    // init ordering. This constructor still defensively tears down any
    // FormSelect instance found on the same element, belt-and-suspenders, in
    // case that selector rule is ever violated by hand.
    //
    // Tom Select is an optional peerDependency, loaded on demand via
    // peer-loader.
    class TomSelectField extends Component {
        tomSelect;
        ready;
        _dependsOnEl = null;
        /** Popup whose scrolling must keep a body-mounted menu aligned. */
        _dropdownScrollParent = null;
        constructor(el, options) {
            super(el, options, TomSelectField);
            this.el.M_TomSelectField = this;
            FormSelect.getInstance(this.el)?.destroy();
            this.options = {
                remote: readRemoteSpec(this.el),
                ...TomSelectField.defaults,
                ...options
            };
            this.ready = this._setup();
        }
        static get defaults() {
            return _defaults$5;
        }
        static init(els, options = {}) {
            return super.init(els, options, TomSelectField);
        }
        static getInstance(el) {
            return el.M_TomSelectField;
        }
        /** Release the widget and its dependency and popup listeners. */
        destroy() {
            // Release the popup scroll listener before removing the dropdown.
            this._dropdownScrollParent?.removeEventListener('scroll', this._handlePopupScroll, true);
            // Release the retained popup after teardown.
            this._dropdownScrollParent = null;
            // Remove the dependency listener when the field owns one.
            if (this._dependsOnEl) {
                // Stop reloading choices after destruction.
                this._dependsOnEl.removeEventListener('change', this._handleDependencyChange);
            }
            // Remove the enhanced control and any body-mounted menu.
            this.tomSelect?.destroy();
            // Release the component reference from its native select.
            this.el.M_TomSelectField = undefined;
        }
        _handleDependencyChange = () => {
            this.tomSelect?.clear();
            this.tomSelect?.clearOptions();
            this.tomSelect?.load?.('');
        };
        /** Keep portalled menus aligned with controls inside scrolling popups. */
        _handlePopupScroll = () => {
            // Reposition only while the enhanced select menu is visible.
            if (this.tomSelect?.isOpen) {
                // Use Tom Select's body-relative position calculation.
                this.tomSelect.positionDropdown();
            }
        };
        /** Let popup menus escape clipped content without overriding authored settings. */
        _setupPopupDropdown(settings) {
            // Locate the popup that owns this field.
            const popup = this.el.closest('.swal2-popup');
            // Keep ordinary form fields and explicit dropdown parents unchanged.
            if (popup) {
                // Portal popup menus only when the caller did not choose a parent.
                if (settings.dropdownParent === undefined) {
                    // Render beyond the popup content's scrolling boundary.
                    settings.dropdownParent = 'body';
                }
                // Track popup scrolling for both default and explicitly portalled menus.
                if (settings.dropdownParent === 'body') {
                    // Retain the event target for deterministic teardown.
                    this._dropdownScrollParent = popup;
                    // Capture nested scroll events that do not bubble to the window.
                    popup.addEventListener('scroll', this._handlePopupScroll, true);
                }
            }
        }
        /** Load the optional peer and enhance the native select. */
        async _setup() {
            // Resolve the optional Tom Select dependency.
            const TomSelect = await loadPeer({
                specifier: 'tom-select',
                globalName: 'TomSelect',
                feature: 'Select (Tom Select) enhancement',
                cdnHint: '<script src="path/to/tom-select.complete.min.js"></script> (self-hosted - copy from node_modules/tom-select/dist/js/, or a CDN of your choice)'
            }, () => import('tom-select'));
            // Read the native field's enhancement flags.
            const dataset = this.el.dataset;
            // Merge authored settings over the shared defaults.
            const settings = {
                persist: false,
                createOnBlur: true,
                create: 'selectTag' in dataset,
                plugins: {},
                ...this.options.settings
            };
            // Enable the optional clear action.
            if ('selectClear' in dataset) {
                // Use the authored clear label when supplied.
                settings.plugins.clear_button = { title: dataset.selectClear || 'Clear' };
            }
            // Enable editing and reordering for tag and multiple selectors.
            if ('selectTag' in dataset || this.el.multiple) {
                // Allow positioning the text cursor between selected items.
                settings.plugins.caret_position = {};
                // Allow reordering selected items.
                settings.plugins.drag_drop = {};
            }
            // Preserve icon rendering for native icon selects.
            if (this.el.classList.contains('icons')) {
                // Render escaped option text and an optional icon.
                const renderWithIcon = (data, escape) => {
                    // Prepare result.
                    let result = '';
                    // Escape the optional image source.
                    const icon = data.icon ? `<img src="${escape(String(data.icon))}" alt="" />` : '';
                    // Combine the icon with the escaped label.
                    result = `<div class="ts-option-content">${icon}<span>${escape(String(data.text ?? ''))}</span></div>`;
                    // Return result.
                    return result;
                };
                // Apply the same markup to choices and selected values.
                settings.render = { ...settings.render, option: renderWithIcon, item: renderWithIcon };
            }
            // Read the optional remote source.
            const remote = this.options.remote;
            // Configure remote choices when a source is provided.
            if (remote) {
                // Use the remote identifier field.
                settings.valueField = remote.value;
                // Apply an authored search field when present.
                if (remote.search) {
                    // Search the configured remote property.
                    settings.searchField = [remote.search];
                }
                // Resolve template labels separately from plain property names.
                if (remote.label && remote.label.includes('{{') && remote.label.includes('}}')) {
                    // Escape substituted remote values in the option template.
                    const renderTemplate = (data, escape) => `<div>${remote.label.replace(/\{\{(.*?)\}\}/g, (_m, key) => escape(String(data[key] ?? '')))}</div>`;
                    // Share the label template between choices and selected items.
                    settings.render = { option: renderTemplate, item: renderTemplate };
                }
                else {
                    // Use the configured label property directly.
                    settings.labelField = remote.label;
                }
                // Load choices through the optional remote endpoint.
                settings.load = (query, callback) => {
                    // Read the remote response without changing the caller's source.
                    fetch(remote.url)
                        .then(response => response.json())
                        .then(value => {
                        // Resolve the requested envelope or the conventional results property.
                        const results = remote.dataKey
                            ? remote.dataKey.split('.').reduce((acc, key) => acc && acc[key], value)
                            : value?.results ?? value;
                        // Supply only array responses to Tom Select.
                        callback(Array.isArray(results) ? results : []);
                    })
                        .catch(() => callback([]));
                };
            }
            // Configure popup positioning before Tom Select mounts its dropdown.
            this._setupPopupDropdown(settings);
            // Enhance the native field using the resolved dropdown parent.
            this.tomSelect = new TomSelect(this.el, settings);
            // Preserve authored validation context on the control that receives focus.
            for (const name of ['aria-invalid', 'aria-describedby', 'aria-errormessage']) {
                // Read the native field's validation attribute.
                const value = this.el.getAttribute(name);
                // Copy only explicitly authored attributes.
                if (value !== null) {
                    // Expose validation context on the focusable text control.
                    this.tomSelect.control_input.setAttribute(name, value);
                }
            }
            // Watch the configured dependency after the widget is ready.
            if (dataset.depends) {
                // Locate the dependent field.
                this._dependsOnEl = document.querySelector(dataset.depends);
                // Reload choices when the dependent field changes.
                this._dependsOnEl?.addEventListener('change', this._handleDependencyChange);
            }
        }
    }

    const _defaults$4 = {
        onOpen: null,
        onClose: null
    };
    class TapTarget extends Component {
        /**
         * If the tap target is open.
         */
        isOpen;
        static _taptargets;
        wrapper;
        // private _origin: HTMLElement;
        originEl;
        waveEl;
        contentEl;
        constructor(el, options) {
            super(el, options, TapTarget);
            this.el['M_TapTarget'] = this;
            this.options = {
                ...TapTarget.defaults,
                ...options
            };
            this.isOpen = false;
            // setup
            this.originEl = document.querySelector(`#${el.dataset.target}`);
            this.originEl.tabIndex = 0;
            this._setup();
            this._calculatePositioning();
            this._setupEventHandlers();
            TapTarget._taptargets.push(this);
        }
        static get defaults() {
            return _defaults$4;
        }
        /**
         * Initializes instances of TapTarget.
         * @param els HTML elements.
         * @param options Component options.
         */
        static init(els, options = {}) {
            return super.init(els, options, TapTarget);
        }
        static getInstance(el) {
            return el['M_TapTarget'];
        }
        destroy() {
            this._removeEventHandlers();
            this.el['M_TapTarget'] = undefined;
            const index = TapTarget._taptargets.indexOf(this);
            if (index >= 0) {
                TapTarget._taptargets.splice(index, 1);
            }
        }
        _setupEventHandlers() {
            this.originEl.addEventListener('click', this._handleTargetToggle);
            this.originEl.addEventListener('keypress', this._handleKeyboardInteraction, true);
            // this.originEl.addEventListener('click', this._handleOriginClick);
            // Resize
            window.addEventListener('resize', this._handleThrottledResize);
        }
        _removeEventHandlers() {
            this.originEl.removeEventListener('click', this._handleTargetToggle);
            this.originEl.removeEventListener('keypress', this._handleKeyboardInteraction, true);
            // this.originEl.removeEventListener('click', this._handleOriginClick);
            window.removeEventListener('resize', this._handleThrottledResize);
        }
        _handleThrottledResize = () => Utils.throttle(this._handleResize, 200).bind(this);
        _handleKeyboardInteraction = (e) => {
            if (Utils.keys.ENTER.includes(e.key)) {
                this._handleTargetToggle();
            }
        };
        _handleTargetToggle = () => {
            if (!this.isOpen)
                this.open();
            else
                this.close();
        };
        /*_handleOriginClick = () => {
          this.close();
        }*/
        _handleResize = () => {
            this._calculatePositioning();
        };
        _handleDocumentClick = (e) => {
            if (e.target.closest(`#${this.el.dataset.target}`) !== this.originEl &&
                !e.target.closest('.tap-target-wrapper')) {
                this.close();
                // e.preventDefault();
                // e.stopPropagation();
            }
        };
        _setup() {
            // Creating tap target
            this.wrapper = this.el.parentElement;
            this.waveEl = this.wrapper.querySelector('.tap-target-wave');
            this.el.parentElement.ariaExpanded = 'false';
            this.originEl.style.zIndex = '1002';
            // this.originEl = this.wrapper.querySelector('.tap-target-origin');
            this.contentEl = this.el.querySelector('.tap-target-content');
            // Creating wrapper
            if (!this.wrapper.classList.contains('.tap-target-wrapper')) {
                this.wrapper = document.createElement('div');
                this.wrapper.classList.add('tap-target-wrapper');
                this.el.before(this.wrapper);
                this.wrapper.append(this.el);
            }
            // Creating content
            if (!this.contentEl) {
                this.contentEl = document.createElement('div');
                this.contentEl.classList.add('tap-target-content');
                this.el.append(this.contentEl);
            }
            // Creating foreground wave
            if (!this.waveEl) {
                this.waveEl = document.createElement('div');
                this.waveEl.classList.add('tap-target-wave');
                // Creating origin
                /*if (!this.originEl) {
                  this.originEl = <HTMLElement>this._origin.cloneNode(true); // .clone(true, true);
                  this.originEl.classList.add('tap-target-origin');
                  this.originEl.removeAttribute('id');
                  this.originEl.removeAttribute('style');
                  this.waveEl.append(this.originEl);
                }*/
                this.wrapper.append(this.waveEl);
            }
        }
        _offset(el) {
            const box = el.getBoundingClientRect();
            const docElem = document.documentElement;
            return {
                top: box.top + window.pageYOffset - docElem.clientTop,
                left: box.left + window.pageXOffset - docElem.clientLeft
            };
        }
        _calculatePositioning() {
            // Element or parent is fixed position?
            let isFixed = getComputedStyle(this.originEl).position === 'fixed';
            if (!isFixed) {
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                let currentElem = this.originEl;
                const parents = [];
                while ((currentElem = currentElem.parentNode) && currentElem !== document)
                    parents.push(currentElem);
                for (let i = 0; i < parents.length; i++) {
                    isFixed = getComputedStyle(parents[i]).position === 'fixed';
                    if (isFixed)
                        break;
                }
            }
            // Calculating origin
            const originWidth = this.originEl.offsetWidth;
            const originHeight = this.originEl.offsetHeight;
            const originTop = isFixed
                ? this._offset(this.originEl).top - Utils.getDocumentScrollTop()
                : this._offset(this.originEl).top;
            const originLeft = isFixed
                ? this._offset(this.originEl).left - Utils.getDocumentScrollLeft()
                : this._offset(this.originEl).left;
            // Calculating screen
            const windowWidth = window.innerWidth;
            const windowHeight = window.innerHeight;
            const scrollBarWidth = windowWidth - document.documentElement.clientWidth;
            const centerX = windowWidth / 2;
            const centerY = windowHeight / 2;
            const isLeft = originLeft <= centerX;
            const isRight = originLeft > centerX;
            const isTop = originTop <= centerY;
            const isBottom = originTop > centerY;
            const isCenterX = originLeft >= windowWidth * 0.25 && originLeft <= windowWidth * 0.75;
            // Calculating tap target
            const tapTargetWidth = this.el.offsetWidth;
            const tapTargetHeight = this.el.offsetHeight;
            const tapTargetTop = originTop + originHeight / 2 - tapTargetHeight / 2;
            const tapTargetLeft = originLeft + originWidth / 2 - tapTargetWidth / 2;
            const tapTargetPosition = isFixed ? 'fixed' : 'absolute';
            // Calculating content
            const tapTargetTextWidth = isCenterX ? tapTargetWidth : tapTargetWidth / 2 + originWidth;
            const tapTargetTextHeight = tapTargetHeight / 2;
            const tapTargetTextTop = isTop ? tapTargetHeight / 2 : 0;
            const tapTargetTextBottom = 0;
            const tapTargetTextLeft = isLeft && !isCenterX ? tapTargetWidth / 2 - originWidth : 0;
            const tapTargetTextRight = 0;
            const tapTargetTextPadding = originWidth;
            const tapTargetTextAlign = isBottom ? 'bottom' : 'top';
            // Calculating wave
            const tapTargetWaveWidth = originWidth > originHeight ? originWidth * 2 : originWidth * 2;
            const tapTargetWaveHeight = tapTargetWaveWidth;
            const tapTargetWaveTop = tapTargetHeight / 2 - tapTargetWaveHeight / 2;
            const tapTargetWaveLeft = tapTargetWidth / 2 - tapTargetWaveWidth / 2;
            // Setting tap target
            this.wrapper.style.top = isTop ? tapTargetTop + 'px' : '';
            this.wrapper.style.right = isRight
                ? windowWidth - tapTargetLeft - tapTargetWidth - scrollBarWidth + 'px'
                : '';
            this.wrapper.style.bottom = isBottom
                ? windowHeight - tapTargetTop - tapTargetHeight + 'px'
                : '';
            this.wrapper.style.left = isLeft ? tapTargetLeft + 'px' : '';
            this.wrapper.style.position = tapTargetPosition;
            // Setting content
            this.contentEl.style.width = tapTargetTextWidth + 'px';
            this.contentEl.style.height = tapTargetTextHeight + 'px';
            this.contentEl.style.top = tapTargetTextTop + 'px';
            this.contentEl.style.right = tapTargetTextRight + 'px';
            this.contentEl.style.bottom = tapTargetTextBottom + 'px';
            this.contentEl.style.left = tapTargetTextLeft + 'px';
            this.contentEl.style.padding = tapTargetTextPadding + 'px';
            this.contentEl.style.verticalAlign = tapTargetTextAlign;
            // Setting wave
            this.waveEl.style.top = tapTargetWaveTop + 'px';
            this.waveEl.style.left = tapTargetWaveLeft + 'px';
            this.waveEl.style.width = tapTargetWaveWidth + 'px';
            this.waveEl.style.height = tapTargetWaveHeight + 'px';
        }
        /**
         * Open Tap Target.
         */
        open = () => {
            if (this.isOpen)
                return;
            // onOpen callback
            if (typeof this.options.onOpen === 'function') {
                this.options.onOpen.call(this, this.originEl);
            }
            this.isOpen = true;
            this.wrapper.classList.add('open');
            this.wrapper.ariaExpanded = 'true';
            document.body.addEventListener('click', this._handleDocumentClick, true);
            document.body.addEventListener('keypress', this._handleDocumentClick, true);
            document.body.addEventListener('touchend', this._handleDocumentClick);
        };
        /**
         * Close Tap Target.
         */
        close = () => {
            if (!this.isOpen)
                return;
            // onClose callback
            if (typeof this.options.onClose === 'function') {
                this.options.onClose.call(this, this.originEl);
            }
            this.isOpen = false;
            this.wrapper.classList.remove('open');
            this.wrapper.ariaExpanded = 'false';
            document.body.removeEventListener('click', this._handleDocumentClick, true);
            document.body.removeEventListener('keypress', this._handleDocumentClick, true);
            document.body.removeEventListener('touchend', this._handleDocumentClick);
        };
        static {
            TapTarget._taptargets = [];
        }
    }

    const _defaults$3 = Object.freeze({});
    class CharacterCounter extends Component {
        /** Stores the reference to the counter HTML element. */
        counterEl;
        /** Specifies whether the input is valid or not. */
        isInvalid;
        /** Specifies whether the input text has valid length or not. */
        isValidLength;
        constructor(el, options) {
            super(el, {}, CharacterCounter);
            this.el['M_CharacterCounter'] = this;
            this.options = {
                ...CharacterCounter.defaults,
                ...options
            };
            this.isInvalid = false;
            this.isValidLength = false;
            this._setupCounter();
            this._setupEventHandlers();
        }
        static get defaults() {
            return _defaults$3;
        }
        /**
         * Initializes instances of CharacterCounter.
         * @param els HTML elements.
         * @param options Component options.
         */
        static init(els, options = {}) {
            return super.init(els, options, CharacterCounter);
        }
        static getInstance(el) {
            return el['M_CharacterCounter'];
        }
        destroy() {
            this._removeEventHandlers();
            this.el['CharacterCounter'] = undefined;
            this._removeCounter();
        }
        _setupEventHandlers() {
            this.el.addEventListener('focus', this.updateCounter, true);
            this.el.addEventListener('input', this.updateCounter, true);
        }
        _removeEventHandlers() {
            this.el.removeEventListener('focus', this.updateCounter, true);
            this.el.removeEventListener('input', this.updateCounter, true);
        }
        _setupCounter() {
            this.counterEl = document.createElement('span');
            this.counterEl.classList.add('character-counter');
            this.counterEl.style.float = 'right';
            this.counterEl.style.fontSize = '12px';
            this.counterEl.style.height = '1';
            this.el.parentElement.appendChild(this.counterEl);
        }
        _removeCounter() {
            this.counterEl.remove();
        }
        updateCounter = () => {
            const maxLength = parseInt(this.el.getAttribute('maxlength')), actualLength = this.el.value.length;
            this.isValidLength = actualLength <= maxLength;
            let counterString = actualLength.toString();
            if (maxLength) {
                counterString += '/' + maxLength;
                this._validateInput();
            }
            this.counterEl.innerHTML = counterString;
        };
        _validateInput() {
            if (this.isValidLength && this.isInvalid) {
                this.isInvalid = false;
                this.el.classList.remove('invalid');
            }
            else if (!this.isValidLength && !this.isInvalid) {
                this.isInvalid = true;
                this.el.classList.remove('valid');
                this.el.classList.add('invalid');
            }
        }
    }

    const _defaults$2 = {
        responsiveThreshold: 0 // breakpoint for swipeable
    };
    class Parallax extends Component {
        _enabled;
        _img;
        static _parallaxes = [];
        static _handleScrollThrottled;
        static _handleWindowResizeThrottled;
        constructor(el, options) {
            super(el, options, Parallax);
            this.el['M_Parallax'] = this;
            this.options = {
                ...Parallax.defaults,
                ...options
            };
            this._enabled = window.innerWidth > this.options.responsiveThreshold;
            this._img = this.el.querySelector('img');
            this._updateParallax();
            this._setupEventHandlers();
            this._setupStyles();
            Parallax._parallaxes.push(this);
        }
        static get defaults() {
            return _defaults$2;
        }
        /**
         * Initializes instances of Parallax.
         * @param els HTML elements.
         * @param options Component options.
         */
        static init(els, options = {}) {
            return super.init(els, options, Parallax);
        }
        static getInstance(el) {
            return el['M_Parallax'];
        }
        destroy() {
            Parallax._parallaxes.splice(Parallax._parallaxes.indexOf(this), 1);
            this._img.style.transform = '';
            this._removeEventHandlers();
            this.el['M_Parallax'] = undefined;
        }
        static _handleScroll() {
            for (let i = 0; i < Parallax._parallaxes.length; i++) {
                const parallaxInstance = Parallax._parallaxes[i];
                parallaxInstance._updateParallax.call(parallaxInstance);
            }
        }
        static _handleWindowResize() {
            for (let i = 0; i < Parallax._parallaxes.length; i++) {
                const parallaxInstance = Parallax._parallaxes[i];
                parallaxInstance._enabled = window.innerWidth > parallaxInstance.options.responsiveThreshold;
            }
        }
        _setupEventHandlers() {
            this._img.addEventListener('load', this._handleImageLoad);
            if (Parallax._parallaxes.length === 0) {
                if (!Parallax._handleScrollThrottled) {
                    Parallax._handleScrollThrottled = Utils.throttle(Parallax._handleScroll, 5);
                }
                if (!Parallax._handleWindowResizeThrottled) {
                    Parallax._handleWindowResizeThrottled = Utils.throttle(Parallax._handleWindowResize, 5);
                }
                window.addEventListener('scroll', Parallax._handleScrollThrottled);
                window.addEventListener('resize', Parallax._handleWindowResizeThrottled);
            }
        }
        _removeEventHandlers() {
            this._img.removeEventListener('load', this._handleImageLoad);
            if (Parallax._parallaxes.length === 0) {
                window.removeEventListener('scroll', Parallax._handleScrollThrottled);
                window.removeEventListener('resize', Parallax._handleWindowResizeThrottled);
            }
        }
        _setupStyles() {
            this._img.style.opacity = '1';
        }
        _handleImageLoad = () => {
            this._updateParallax();
        };
        _offset(el) {
            const box = el.getBoundingClientRect();
            const docElem = document.documentElement;
            return {
                top: box.top + window.scrollY - docElem.clientTop,
                left: box.left + window.scrollX - docElem.clientLeft
            };
        }
        _updateParallax() {
            const containerHeight = this.el.getBoundingClientRect().height > 0 ? this.el.parentElement.offsetHeight : 500;
            const imgHeight = this._img.offsetHeight;
            const parallaxDist = imgHeight - containerHeight;
            const bottom = this._offset(this.el).top + containerHeight;
            const top = this._offset(this.el).top;
            const scrollTop = Utils.getDocumentScrollTop();
            const windowHeight = window.innerHeight;
            const windowBottom = scrollTop + windowHeight;
            const percentScrolled = (windowBottom - top) / (containerHeight + windowHeight);
            const parallax = parallaxDist * percentScrolled;
            if (!this._enabled) {
                this._img.style.transform = '';
            }
            else if (bottom > scrollTop && top < scrollTop + windowHeight) {
                this._img.style.transform = `translate3D(-50%, ${parallax}px, 0)`;
            }
        }
    }

    const _defaults$1 = {
        top: 0,
        bottom: Infinity,
        offset: 0,
        onPositionChange: null
    };
    class Pushpin extends Component {
        static _pushpins;
        originalOffset;
        constructor(el, options) {
            super(el, options, Pushpin);
            this.el['M_Pushpin'] = this;
            this.options = {
                ...Pushpin.defaults,
                ...options
            };
            this.originalOffset = this.el.offsetTop;
            Pushpin._pushpins.push(this);
            this._setupEventHandlers();
            this._updatePosition();
        }
        static get defaults() {
            return _defaults$1;
        }
        /**
         * Initializes instances of Pushpin.
         * @param els HTML elements.
         * @param options Component options.
         */
        static init(els, options = {}) {
            return super.init(els, options, Pushpin);
        }
        static getInstance(el) {
            return el['M_Pushpin'];
        }
        destroy() {
            this.el.style.top = null;
            this._removePinClasses();
            // Remove pushpin Inst
            const index = Pushpin._pushpins.indexOf(this);
            Pushpin._pushpins.splice(index, 1);
            if (Pushpin._pushpins.length === 0) {
                this._removeEventHandlers();
            }
            this.el['M_Pushpin'] = undefined;
        }
        static _updateElements() {
            for (const elIndex in Pushpin._pushpins) {
                const pInstance = Pushpin._pushpins[elIndex];
                pInstance._updatePosition();
            }
        }
        _setupEventHandlers() {
            document.addEventListener('scroll', Pushpin._updateElements);
        }
        _removeEventHandlers() {
            document.removeEventListener('scroll', Pushpin._updateElements);
        }
        _updatePosition() {
            const scrolled = Utils.getDocumentScrollTop() + this.options.offset;
            if (this.options.top <= scrolled &&
                this.options.bottom >= scrolled &&
                !this.el.classList.contains('pinned')) {
                this._removePinClasses();
                this.el.style.top = `${this.options.offset}px`;
                this.el.classList.add('pinned');
                // onPositionChange callback
                if (typeof this.options.onPositionChange === 'function') {
                    this.options.onPositionChange.call(this, 'pinned');
                }
            }
            // Add pin-top (when scrolled position is above top)
            if (scrolled < this.options.top && !this.el.classList.contains('pin-top')) {
                this._removePinClasses();
                this.el.style.top = '0';
                this.el.classList.add('pin-top');
                // onPositionChange callback
                if (typeof this.options.onPositionChange === 'function') {
                    this.options.onPositionChange.call(this, 'pin-top');
                }
            }
            // Add pin-bottom (when scrolled position is below bottom)
            if (scrolled > this.options.bottom && !this.el.classList.contains('pin-bottom')) {
                this._removePinClasses();
                this.el.classList.add('pin-bottom');
                this.el.style.top = `${this.options.bottom - this.originalOffset}px`;
                // onPositionChange callback
                if (typeof this.options.onPositionChange === 'function') {
                    this.options.onPositionChange.call(this, 'pin-bottom');
                }
            }
        }
        _removePinClasses() {
            // IE 11 bug (can't remove multiple classes in one line)
            this.el.classList.remove('pin-top');
            this.el.classList.remove('pinned');
            this.el.classList.remove('pin-bottom');
        }
        static {
            Pushpin._pushpins = [];
        }
    }

    const _defaults = {
        throttle: 100,
        scrollOffset: 200, // offset - 200 allows elements near bottom of page to scroll
        activeClass: 'active',
        getActiveElement: (id) => {
            return 'a[href="#' + id + '"]';
        },
        keepTopElementActive: false,
        animationDuration: null
    };
    class ScrollSpy extends Component {
        static _elements;
        static _count;
        static _increment;
        static _elementsInView;
        static _visibleElements;
        static _ticks;
        static _keptTopActiveElement = null;
        tickId;
        id;
        constructor(el, options) {
            super(el, options, ScrollSpy);
            this.el['M_ScrollSpy'] = this;
            this.options = {
                ...ScrollSpy.defaults,
                ...options
            };
            ScrollSpy._elements.push(this);
            ScrollSpy._count++;
            ScrollSpy._increment++;
            this.tickId = -1;
            this.id = ScrollSpy._increment.toString();
            this._setupEventHandlers();
            this._handleWindowScroll();
        }
        static get defaults() {
            return _defaults;
        }
        /**
         * Initializes instances of ScrollSpy.
         * @param els HTML elements.
         * @param options Component options.
         */
        static init(els, options = {}) {
            return super.init(els, options, ScrollSpy);
        }
        static getInstance(el) {
            return el['M_ScrollSpy'];
        }
        destroy() {
            ScrollSpy._elements.splice(ScrollSpy._elements.indexOf(this), 1);
            ScrollSpy._elementsInView.splice(ScrollSpy._elementsInView.indexOf(this), 1);
            ScrollSpy._visibleElements.splice(ScrollSpy._visibleElements.indexOf(this.el), 1);
            ScrollSpy._count--;
            this._removeEventHandlers();
            const actElem = document.querySelector(this.options.getActiveElement(this.el.id));
            actElem.classList.remove(this.options.activeClass);
            this.el['M_ScrollSpy'] = undefined;
        }
        _setupEventHandlers() {
            if (ScrollSpy._count === 1) {
                window.addEventListener('scroll', this._handleWindowScroll);
                window.addEventListener('resize', this._handleThrottledResize);
                document.body.addEventListener('click', this._handleTriggerClick);
            }
        }
        _removeEventHandlers() {
            if (ScrollSpy._count === 0) {
                window.removeEventListener('scroll', this._handleWindowScroll);
                window.removeEventListener('resize', this._handleThrottledResize);
                document.body.removeEventListener('click', this._handleTriggerClick);
            }
        }
        _handleThrottledResize = () => Utils.throttle(this._handleWindowScroll, 200).bind(this);
        _handleTriggerClick = (e) => {
            const trigger = e.target;
            for (let i = ScrollSpy._elements.length - 1; i >= 0; i--) {
                const scrollspy = ScrollSpy._elements[i];
                const x = document.querySelector('a[href="#' + scrollspy.el.id + '"]');
                if (trigger === x) {
                    e.preventDefault();
                    if (scrollspy.el['M_ScrollSpy'].options.animationDuration) {
                        ScrollSpy._smoothScrollIntoView(scrollspy.el, scrollspy.el['M_ScrollSpy'].options.animationDuration);
                    }
                    else {
                        scrollspy.el.scrollIntoView({ behavior: 'smooth' });
                    }
                    break;
                }
            }
        };
        _handleWindowScroll = () => {
            // unique tick id
            ScrollSpy._ticks++;
            // viewport rectangle
            const top = Utils.getDocumentScrollTop(), left = Utils.getDocumentScrollLeft(), right = left + window.innerWidth, bottom = top + window.innerHeight;
            // determine which elements are in view
            const intersections = ScrollSpy._findElements(top, right, bottom, left);
            for (let i = 0; i < intersections.length; i++) {
                const scrollspy = intersections[i];
                const lastTick = scrollspy.tickId;
                if (lastTick < 0) {
                    // entered into view
                    scrollspy._enter();
                }
                // update tick id
                scrollspy.tickId = ScrollSpy._ticks;
            }
            for (let i = 0; i < ScrollSpy._elementsInView.length; i++) {
                const scrollspy = ScrollSpy._elementsInView[i];
                const lastTick = scrollspy.tickId;
                if (lastTick >= 0 && lastTick !== ScrollSpy._ticks) {
                    // exited from view
                    scrollspy._exit();
                    scrollspy.tickId = -1;
                }
            }
            // remember elements in view for next tick
            ScrollSpy._elementsInView = intersections;
            if (ScrollSpy._elements.length) {
                const options = ScrollSpy._elements[0].el['M_ScrollSpy'].options;
                if (options.keepTopElementActive && ScrollSpy._visibleElements.length === 0) {
                    this._resetKeptTopActiveElementIfNeeded();
                    const topElements = ScrollSpy._elements
                        .filter((value) => ScrollSpy._getDistanceToViewport(value.el) <= 0)
                        .sort((a, b) => {
                        const distanceA = ScrollSpy._getDistanceToViewport(a.el);
                        const distanceB = ScrollSpy._getDistanceToViewport(b.el);
                        if (distanceA < distanceB)
                            return -1;
                        if (distanceA > distanceB)
                            return 1;
                        return 0;
                    });
                    const nearestTopElement = topElements.length
                        ? topElements[topElements.length - 1]
                        : ScrollSpy._elements[0];
                    const actElem = document.querySelector(options.getActiveElement(nearestTopElement.el.id));
                    actElem?.classList.add(options.activeClass);
                    ScrollSpy._keptTopActiveElement = actElem;
                }
            }
        };
        static _offset(el) {
            const box = el.getBoundingClientRect();
            const docElem = document.documentElement;
            return {
                top: box.top + window.pageYOffset - docElem.clientTop,
                left: box.left + window.pageXOffset - docElem.clientLeft
            };
        }
        static _findElements(top, right, bottom, left) {
            const hits = [];
            for (let i = 0; i < ScrollSpy._elements.length; i++) {
                const scrollspy = ScrollSpy._elements[i];
                const currTop = top + scrollspy.options.scrollOffset || 200;
                if (scrollspy.el.getBoundingClientRect().height > 0) {
                    const elTop = ScrollSpy._offset(scrollspy.el).top, elLeft = ScrollSpy._offset(scrollspy.el).left, elRight = elLeft + scrollspy.el.getBoundingClientRect().width, elBottom = elTop + scrollspy.el.getBoundingClientRect().height;
                    const isIntersect = !(elLeft > right ||
                        elRight < left ||
                        elTop > bottom ||
                        elBottom < currTop);
                    if (isIntersect) {
                        hits.push(scrollspy);
                    }
                }
            }
            return hits;
        }
        _enter() {
            ScrollSpy._visibleElements = ScrollSpy._visibleElements.filter((value) => value.getBoundingClientRect().height !== 0);
            if (ScrollSpy._visibleElements[0]) {
                const actElem = document.querySelector(this.options.getActiveElement(ScrollSpy._visibleElements[0].id));
                actElem?.classList.remove(this.options.activeClass);
                if (ScrollSpy._visibleElements[0]['M_ScrollSpy'] &&
                    this.id < ScrollSpy._visibleElements[0]['M_ScrollSpy'].id) {
                    ScrollSpy._visibleElements.unshift(this.el);
                }
                else {
                    ScrollSpy._visibleElements.push(this.el);
                }
            }
            else {
                ScrollSpy._visibleElements.push(this.el);
            }
            this._resetKeptTopActiveElementIfNeeded();
            const selector = this.options.getActiveElement(ScrollSpy._visibleElements[0].id);
            document.querySelector(selector)?.classList.add(this.options.activeClass);
        }
        _exit() {
            ScrollSpy._visibleElements = ScrollSpy._visibleElements.filter((value) => value.getBoundingClientRect().height !== 0);
            if (ScrollSpy._visibleElements[0]) {
                const actElem = document.querySelector(this.options.getActiveElement(ScrollSpy._visibleElements[0].id));
                actElem?.classList.remove(this.options.activeClass);
                ScrollSpy._visibleElements = ScrollSpy._visibleElements.filter((x) => x.id != this.el.id);
                if (ScrollSpy._visibleElements[0]) {
                    // Check if empty
                    const selector = this.options.getActiveElement(ScrollSpy._visibleElements[0].id);
                    document.querySelector(selector)?.classList.add(this.options.activeClass);
                    this._resetKeptTopActiveElementIfNeeded();
                }
            }
        }
        _resetKeptTopActiveElementIfNeeded() {
            if (ScrollSpy._keptTopActiveElement) {
                ScrollSpy._keptTopActiveElement.classList.remove(this.options.activeClass);
                ScrollSpy._keptTopActiveElement = null;
            }
        }
        static _getDistanceToViewport(element) {
            const rect = element.getBoundingClientRect();
            const distance = rect.top;
            return distance;
        }
        static _smoothScrollIntoView(element, duration = 300) {
            const targetPosition = element.getBoundingClientRect().top + (window.scrollY || window.pageYOffset);
            const startPosition = window.scrollY || window.pageYOffset;
            const distance = targetPosition - startPosition;
            const startTime = performance.now();
            function scrollStep(currentTime) {
                const elapsed = currentTime - startTime;
                const progress = Math.min(elapsed / duration, 1);
                const scrollY = startPosition + distance * progress;
                if (progress < 1) {
                    window.scrollTo(0, scrollY);
                    requestAnimationFrame(scrollStep);
                }
                else {
                    window.scrollTo(0, targetPosition);
                }
            }
            requestAnimationFrame(scrollStep);
        }
        static {
            ScrollSpy._elements = [];
            ScrollSpy._elementsInView = [];
            ScrollSpy._visibleElements = []; // Array.<cash>
            ScrollSpy._count = 0;
            ScrollSpy._increment = 0;
            ScrollSpy._ticks = 0;
        }
    }

    // type RGBColor = {
    //   r: number;
    //   g: number;
    //   b: number;
    // };

    // type Position = {
    //   x: number;
    //   y: number;
    // };

    class Waves {
      /**
       *
       * @param {HTMLElement} el
       * @returns
       */
      static #offset(el) {
        const box = el.getBoundingClientRect();
        const docElem = document.documentElement;
        return {
          top: box.top + window.pageYOffset - docElem.clientTop,
          left: box.left + window.pageXOffset - docElem.clientLeft
        };
      }

      // https://phoenix-dx.com/css-techniques-for-material-ripple-effect/

      /**
       *
       * @param {HTMLElement} targetElement
       * @param position
       * @param color
       */
      static renderWaveEffect(targetElement, position = null, color = null) {
        const isCentered = position === null;
        const duration = 500;
        let animationFrame, animationStart;

        const animationStep = (timestamp) => {
          if (!animationStart) animationStart = timestamp;
          const frame = timestamp - animationStart;
          if (frame < duration) {
            const easing = (frame / duration) * (2 - frame / duration);
            const circle = isCentered
              ? 'circle at 50% 50%'
              : `circle at ${position.x}px ${position.y}px`;
            const waveColor = `rgba(${color?.r || 0}, ${color?.g || 0}, ${color?.b || 0}, ${0.3 * (1 - easing)})`;
            const stop = 90 * easing + '%';
            targetElement.style.backgroundImage =
              'radial-gradient(' +
              circle +
              ', ' +
              waveColor +
              ' ' +
              stop +
              ', transparent ' +
              stop +
              ')';
            animationFrame = window.requestAnimationFrame(animationStep);
          } else {
            targetElement.style.backgroundImage = 'none';
            window.cancelAnimationFrame(animationFrame);
          }
        };

        animationFrame = window.requestAnimationFrame(animationStep);
      }

      static Init() {
        if (typeof document !== 'undefined')
          document?.addEventListener('DOMContentLoaded', () => {
            document.body.addEventListener('click', (e) => {
              const trigger = e.target;
              const el = trigger.closest('.waves-effect');
              if (el && el.contains(trigger)) {
                const isCircular = el.classList.contains('waves-circle');
                const x = e.pageX - this.#offset(el).left;
                const y = e.pageY - this.#offset(el).top;
                let color = null;
                if (el.classList.contains('waves-light')) color = { r: 255, g: 255, b: 255 };
                this.renderWaveEffect(el, isCircular ? null : { x, y }, color);
              }
            });
          });
      }
    }

    /** Initialize Materialize dropdowns and the additional button selection states. */
    function initMaterialButtons(root) {
        const events = new AbortController();
        const triggers = Array.from(root.querySelectorAll(".dropdown-trigger"));
        // Remember ownership before Dropdown moves a FAB menu into document.body.
        const menus = new Set(triggers.map((trigger) => document.getElementById(trigger.dataset.target)));
        const owns = (element) => root.contains(element) ||
            Array.from(menus).some((menu) => menu.contains(element));
        const dropdowns = triggers.map((trigger) => Dropdown.init(trigger, {
            alignment: "right",
            constrainWidth: false,
            coverTrigger: false,
            closeOnClick: true,
            // FAB popups escape their demo container; split menus keep their default parent.
            ...(trigger.closest(".btn-fab-menu") ? { container: document.body } : {}),
        }));
        // Dropdown activates its focused item on Enter. Suppress the native follow-up
        // click when focus returns to a button trigger, which would reopen the menu.
        document.addEventListener("keydown", (event) => {
            if (event.key === "Enter" &&
                owns(event.target) &&
                event.target.closest(".dropdown-content")) {
                event.preventDefault();
            }
        }, { capture: true, signal: events.signal });
        document.addEventListener("click", (event) => {
            const action = event.target.closest("[data-action], .btn-toggle");
            if (!action || !owns(action) || action.matches(":disabled"))
                return;
            // Demo menu actions are links, following the standard dropdown markup.
            if (action.matches("a[data-action]"))
                event.preventDefault();
            if (action.classList.contains("btn-toggle")) {
                const group = action.closest("[data-selection]");
                const selected = action.getAttribute("aria-pressed") === "true";
                if (group?.dataset.selection === "single") {
                    group.querySelectorAll(".btn-toggle").forEach((item) => {
                        item.setAttribute("aria-pressed", String(item === action));
                    });
                }
                else {
                    action.setAttribute("aria-pressed", String(!selected));
                }
            }
            // Keep application behavior separate from selection and dropdown behavior.
            if (action.dataset.action) {
                root.dispatchEvent(new CustomEvent("buttonaction", {
                    bubbles: true,
                    detail: {
                        action: action.dataset.action,
                        pressed: action.getAttribute("aria-pressed"),
                    },
                }));
            }
        }, { signal: events.signal });
        return () => {
            dropdowns.forEach((dropdown) => dropdown.destroy());
            events.abort();
        };
    }

    /** Enhance a submission-style checklist. Ordinary lists need no initialization. */
    function initListChecklist(root) {
        const events = new AbortController();
        const controls = () => Array.from(root.querySelectorAll('.list-control[type="checkbox"]'));
        function updateProgress() {
            const items = controls();
            const completed = items.filter((item) => item.checked).length;
            const label = root.querySelector("[data-list-progress-label]");
            const progress = root.querySelector("progress");
            if (label)
                label.textContent = `${completed} / ${items.length} completed`;
            if (progress) {
                progress.max = Math.max(items.length, 1);
                progress.value = completed;
            }
            return { completed, total: items.length };
        }
        root.addEventListener("change", (event) => {
            const control = event.target;
            if (!(control instanceof HTMLInputElement) ||
                !control.matches('.list-control[type="checkbox"]'))
                return;
            const stamp = control
                .closest(".list-item")
                ?.querySelector("[data-list-stamp]");
            if (stamp) {
                stamp.hidden = !control.checked;
                const name = stamp.querySelector("[data-list-checker]");
                const time = stamp.querySelector("time");
                if (control.checked) {
                    if (name)
                        name.textContent = root.dataset.checker || "You";
                    if (time) {
                        const now = new Date();
                        time.dateTime = now.toISOString();
                        time.textContent = now.toLocaleString(undefined, {
                            dateStyle: "medium",
                            timeStyle: "short",
                        });
                    }
                }
                else {
                    if (name)
                        name.textContent = "";
                    if (time) {
                        time.textContent = "";
                        time.removeAttribute("datetime");
                    }
                }
            }
            root.dispatchEvent(new CustomEvent("listchange", {
                bubbles: true,
                detail: {
                    value: control.value,
                    checked: control.checked,
                    ...updateProgress(),
                },
            }));
        }, { signal: events.signal });
        // Preserve supplied author/time data for items checked before initialization.
        controls().forEach((control) => {
            const stamp = control
                .closest(".list-item")
                ?.querySelector("[data-list-stamp]");
            if (stamp)
                stamp.hidden = !control.checked;
        });
        updateProgress();
        return () => events.abort();
    }

    /** Pointer-based handles keep ordinary swipes available for page scrolling. */
    function enableCardHandles(root, options) {
        const events = new AbortController();
        const handles = [];
        let drag;
        let frame = 0;
        const targets = () => Array.from(root.querySelectorAll(options.dropSelector));
        const cards = (parent) => Array.from(parent.querySelectorAll(options.cardSelector)).filter(card => card !== drag?.card);
        root.addEventListener('carddragcancel', () => end(false), { signal: events.signal });
        function locate() {
            if (!drag)
                return;
            drag.ghost.style.left = `${drag.x + 12}px`;
            drag.ghost.style.top = `${drag.y + 12}px`;
            const target = document.elementFromPoint(drag.x, drag.y)?.closest(options.dropSelector);
            if (!target || !root.contains(target)) {
                drag.placeholder.remove();
                return;
            }
            const before = cards(target).find(card => {
                const box = card.getBoundingClientRect();
                return drag.y < box.top + box.height / 2;
            });
            target.insertBefore(drag.placeholder, before || null);
        }
        function scroll() {
            if (!drag)
                return;
            const box = root.getBoundingClientRect();
            const velocity = (value, start, end) => value < start + 40 ? -8 : value > end - 40 ? 8 : 0;
            root.scrollLeft += velocity(drag.x, box.left, Math.min(box.right, innerWidth));
            root.scrollTop += velocity(drag.y, Math.max(box.top, 0), Math.min(box.bottom, innerHeight));
            window.scrollBy(0, velocity(drag.y, 0, innerHeight));
            locate();
            frame = requestAnimationFrame(scroll);
        }
        function end(commit) {
            if (!drag)
                return;
            const current = drag;
            drag = undefined;
            cancelAnimationFrame(frame);
            const to = current.placeholder.parentElement;
            const oldNext = current.card.nextElementSibling;
            if (commit && to)
                to.insertBefore(current.card, current.placeholder);
            current.placeholder.remove();
            current.ghost.remove();
            current.card.classList.remove('card-handle-dragging');
            if (current.handle.hasPointerCapture(current.pointer))
                current.handle.releasePointerCapture(current.pointer);
            current.handle.focus({ preventScroll: true });
            if (commit && to && (to !== current.from || current.card.nextElementSibling !== oldNext))
                options.onMove(current.card, current.from, to);
        }
        root.querySelectorAll(options.cardSelector).forEach(card => {
            if (!options.enabled(card))
                return;
            const handle = document.createElement('button');
            handle.type = 'button';
            handle.className = 'card-drag-handle';
            handle.setAttribute('aria-label', `Move ${card.querySelector('strong, h4')?.textContent || 'card'}. Drag, or use arrow keys.`);
            const icon = document.createElement('i');
            icon.className = 'material-icons';
            icon.textContent = 'drag_indicator';
            icon.setAttribute('aria-hidden', 'true');
            handle.append(icon);
            card.prepend(handle);
            handles.push(handle);
            handle.addEventListener('pointerdown', event => {
                if (event.button !== 0 || drag || !options.enabled(card))
                    return;
                event.preventDefault();
                event.stopPropagation();
                handle.focus({ preventScroll: true });
                const ghost = card.cloneNode(true);
                ghost.removeAttribute('id');
                ghost.querySelectorAll('[id]').forEach(el => el.removeAttribute('id'));
                ghost.classList.add('card-drag-ghost');
                ghost.setAttribute('aria-hidden', 'true');
                ghost.inert = true;
                // The ghost lives outside the zoomed board; the placeholder stays inside.
                const scale = card.getBoundingClientRect().width / card.offsetWidth;
                ghost.style.width = `${card.offsetWidth}px`;
                ghost.style.transform = `scale(${scale})`;
                ghost.style.transformOrigin = 'top left';
                document.body.append(ghost);
                const placeholder = document.createElement('div');
                placeholder.className = 'card-drag-placeholder';
                placeholder.setAttribute('aria-hidden', 'true');
                placeholder.style.height = `${card.offsetHeight}px`;
                drag = { card, from: card.parentElement, handle, pointer: event.pointerId, ghost, placeholder, x: event.clientX, y: event.clientY };
                card.classList.add('card-handle-dragging');
                handle.setPointerCapture(event.pointerId);
                locate();
                scroll();
            }, { signal: events.signal });
            handle.addEventListener('pointermove', event => {
                if (!drag || drag.pointer !== event.pointerId)
                    return;
                drag.x = event.clientX;
                drag.y = event.clientY;
                locate();
            }, { signal: events.signal });
            handle.addEventListener('pointerup', event => { if (drag?.pointer === event.pointerId)
                end(true); }, { signal: events.signal });
            handle.addEventListener('pointercancel', event => { if (drag?.pointer === event.pointerId)
                end(false); }, { signal: events.signal });
            handle.addEventListener('lostpointercapture', () => end(false), { signal: events.signal });
            handle.addEventListener('keydown', event => {
                if (event.key === 'Escape') {
                    end(false);
                    return;
                }
                if (!options.enabled(card) || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key))
                    return;
                event.preventDefault();
                event.stopPropagation();
                const from = card.parentElement;
                const columns = targets();
                if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
                    const to = columns[columns.indexOf(from) + (event.key === 'ArrowLeft' ? -1 : 1)];
                    if (!to)
                        return;
                    to.append(card);
                    options.onMove(card, from, to);
                }
                else {
                    const siblings = cards(from);
                    const index = siblings.indexOf(card);
                    const adjacent = siblings[index + (event.key === 'ArrowUp' ? -1 : 1)];
                    if (!adjacent)
                        return;
                    from.insertBefore(card, event.key === 'ArrowUp' ? adjacent : adjacent.nextSibling);
                    options.onMove(card, from, from);
                }
                if (handle.isConnected)
                    handle.focus();
            }, { signal: events.signal });
        });
        // The rest of a Kanban card retains its native desktop drag behavior.
        root.addEventListener('dragstart', event => {
            if (drag || event.target.closest('.card-drag-handle'))
                event.preventDefault();
        }, { capture: true, signal: events.signal });
        return () => { end(false); events.abort(); handles.forEach(handle => handle.remove()); };
    }

    const paperSizes = {
        A0: [841, 1189], A1: [594, 841], A2: [420, 594], A3: [297, 420],
        A4: [210, 297], A5: [148, 210], A6: [105, 148],
        letter: [215.9, 279.4], legal: [215.9, 355.6], tabloid: [279.4, 431.8]
    };
    function chartPrintLayout(width, height, options = {}) {
        const format = options.format ?? 'A3';
        const orientation = options.orientation ?? 'landscape';
        if (!Object.prototype.hasOwnProperty.call(paperSizes, format))
            throw new TypeError('Invalid PDF paper format.');
        if (orientation !== 'portrait' && orientation !== 'landscape')
            throw new TypeError('Invalid PDF orientation.');
        const [short, long] = paperSizes[format];
        const pageWidth = orientation === 'landscape' ? long : short;
        const pageHeight = orientation === 'landscape' ? short : long;
        const printableWidth = (pageWidth - 20) * 96 / 25.4;
        const printableHeight = (pageHeight - 20) * 96 / 25.4;
        const scale = Math.min(1, printableWidth / Math.max(1, width), printableHeight / Math.max(1, height));
        return { format, orientation, scale, printableWidth, printableHeight,
            left: (printableWidth - width * scale) / 2,
            top: (printableHeight - height * scale) / 2 };
    }
    /** Print a full-size snapshot, without changing the live chart or its zoom. */
    async function printChart(stage, title, options = {}) {
        const theme = options.theme ?? 'light';
        if (theme !== 'light' && theme !== 'dark')
            throw new TypeError('Invalid PDF theme.');
        const width = stage.offsetWidth, height = stage.offsetHeight;
        const { format, orientation } = chartPrintLayout(width, height, options);
        // Open synchronously from the button click so popup blockers allow the preview.
        const preview = window.open('', '_blank');
        if (!preview)
            throw new Error('Allow popups to open the PDF print preview.');
        const doc = preview.document;
        doc.title = title;
        doc.documentElement.setAttribute('theme', theme);
        doc.documentElement.style.colorScheme = theme;
        doc.documentElement.style.fontSize = getComputedStyle(document.documentElement).fontSize;
        const snapshot = stage.cloneNode(true);
        const sourceStyle = getComputedStyle(stage);
        // Keep both Materialize palettes, then select the requested one in the preview.
        // Do not freeze computed card colors: that would bake in the screen's dark mode.
        for (const property of Array.from(sourceStyle)) {
            if (!property.startsWith('--md-'))
                continue;
            doc.body.style.setProperty(property, sourceStyle.getPropertyValue(property));
        }
        for (const property of Array.from(sourceStyle)) {
            if (property.startsWith('--md-sys-color-') && property.endsWith(`-${theme}`)) {
                doc.body.style.setProperty(property.slice(0, -theme.length - 1), sourceStyle.getPropertyValue(property));
            }
        }
        doc.body.style.fontFamily = sourceStyle.fontFamily;
        doc.body.style.fontSize = sourceStyle.fontSize;
        doc.body.style.lineHeight = sourceStyle.lineHeight;
        // Inline item overrides remain on the clone; theme-based colors resolve afresh.
        [snapshot, ...snapshot.querySelectorAll('*')].forEach(node => node.removeAttribute('id'));
        // Keep stylesheets for pseudo-elements (edge accents) and web fonts.
        const resources = Array.from(document.querySelectorAll('style, link[rel="stylesheet"]')).map(node => {
            const clone = node.cloneNode(true);
            if (clone instanceof HTMLLinkElement)
                clone.href = node.href;
            const ready = clone instanceof HTMLLinkElement
                ? new Promise(resolve => { clone.onload = () => resolve(); clone.onerror = () => resolve(); })
                : Promise.resolve();
            doc.head.append(clone);
            return ready;
        });
        const style = doc.createElement('style');
        style.textContent = `@page { size: ${format} ${orientation}; margin: 10mm; } html, body { margin: 0; padding: 0; } body { background: ${theme === 'light' ? 'white' : 'var(--md-sys-color-surface)'}; color: var(--md-sys-color-on-surface); } * { print-color-adjust: exact; -webkit-print-color-adjust: exact; }`;
        doc.head.append(style);
        snapshot.style.setProperty('zoom', '1');
        snapshot.style.transform = 'none';
        snapshot.style.transformOrigin = 'top left';
        snapshot.style.position = 'absolute';
        snapshot.style.left = '0';
        snapshot.style.top = '0';
        snapshot.querySelectorAll('.card-drag-handle, .org-chart-drag-icon, .org-chart-connect-port, .org-chart-link-remove, .org-chart-connection-preview').forEach(handle => {
            // Opacity hides descendants too, even with their copied visibility styles.
            handle.style.opacity = '0';
        });
        const page = doc.createElement('div');
        page.style.cssText = `position:relative;width:${width}px;height:${height}px;overflow:hidden`;
        page.append(snapshot);
        doc.body.replaceChildren(page);
        await Promise.all(resources);
        await doc.fonts.ready;
        if (!preview.closed) {
            // Center the actual cards and connectors, excluding unused canvas space.
            const boxes = Array.from(snapshot.querySelectorAll('.org-chart-team')).map(panel => ({
                x: panel.offsetLeft, y: panel.offsetTop, width: panel.offsetWidth, height: panel.offsetHeight
            }));
            const links = snapshot.querySelector('.org-chart-links');
            if (links?.childElementCount) {
                const box = links.getBBox();
                if (box.width > 0 || box.height > 0)
                    boxes.push(box);
            }
            const left = boxes.length ? Math.min(...boxes.map(box => box.x)) - 8 : 0;
            const top = boxes.length ? Math.min(...boxes.map(box => box.y)) - 8 : 0;
            const contentWidth = boxes.length ? Math.max(...boxes.map(box => box.x + box.width)) - left + 8 : width;
            const contentHeight = boxes.length ? Math.max(...boxes.map(box => box.y + box.height)) - top + 8 : height;
            const layout = chartPrintLayout(contentWidth, contentHeight, options);
            // Round down very slightly to avoid a blank second page from print rounding.
            page.style.width = `${Math.floor(layout.printableWidth * 100) / 100}px`;
            page.style.height = `${Math.floor(layout.printableHeight * 100) / 100}px`;
            snapshot.style.transform = `scale(${layout.scale})`;
            snapshot.style.left = `${layout.left - left * layout.scale}px`;
            snapshot.style.top = `${layout.top - top * layout.scale}px`;
            preview.focus();
            preview.print();
        }
    }

    /** Two-finger pinch and Ctrl/trackpad wheel zoom; ordinary wheel keeps scrolling. */
    function enableChartGestures(root, getZoom, setZoom, cancelDrag) {
        const events = new AbortController();
        const signal = events.signal;
        const oldTouchAction = root.style.touchAction;
        root.style.touchAction = 'none';
        let previous;
        let panning = false;
        const position = (touches) => {
            const first = touches[0], second = touches[1] || first;
            return { x: (first.clientX + second.clientX) / 2, y: (first.clientY + second.clientY) / 2,
                distance: Math.hypot(first.clientX - second.clientX, first.clientY - second.clientY) };
        };
        const zoomAt = (value, x, y, oldX = x, oldY = y) => {
            const rect = root.getBoundingClientRect();
            const localX = x - rect.left - root.clientLeft, localY = y - rect.top - root.clientTop;
            const worldX = (root.scrollLeft + oldX - rect.left - root.clientLeft) / getZoom();
            const worldY = (root.scrollTop + oldY - rect.top - root.clientTop) / getZoom();
            setZoom(value);
            root.scrollLeft = worldX * getZoom() - localX;
            root.scrollTop = worldY * getZoom() - localY;
        };
        root.addEventListener('wheel', event => {
            if (!event.ctrlKey && !event.metaKey)
                return;
            event.preventDefault();
            cancelDrag();
            const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? root.clientHeight : 1);
            zoomAt(getZoom() * Math.exp(-delta * 0.01), event.clientX, event.clientY);
        }, { passive: false, signal });
        root.addEventListener('touchstart', event => {
            previous = position(event.touches);
            panning = event.touches.length > 1 || !event.target.closest('.card-drag-handle, [data-team], button, input, a, .org-chart-link-label, .org-chart-link-remove');
            if (event.touches.length > 1) {
                event.preventDefault();
                cancelDrag();
            }
        }, { passive: false, capture: true, signal });
        root.addEventListener('touchmove', event => {
            if (!previous || !panning)
                return;
            event.preventDefault();
            const next = position(event.touches);
            if (event.touches.length > 1 && previous.distance > 0) {
                zoomAt(getZoom() * next.distance / previous.distance, next.x, next.y, previous.x, previous.y);
            }
            else {
                root.scrollLeft += previous.x - next.x;
                root.scrollTop += previous.y - next.y;
            }
            previous = next;
        }, { passive: false, signal });
        const end = (event) => {
            previous = event.touches.length ? position(event.touches) : undefined;
            if (!previous)
                panning = false;
        };
        root.addEventListener('touchend', end, { signal });
        root.addEventListener('touchcancel', end, { signal });
        return () => { events.abort(); root.style.touchAction = oldTouchAction; };
    }

    /** Drag a connection port without moving the underlying card or team. */
    function enableChartConnections(root, stage, getZoom, canConnect, connect) {
        const events = new AbortController();
        const signal = events.signal;
        const ns = 'http://www.w3.org/2000/svg';
        let active;
        const endpoint = (node) => node.dataset.orgPerson !== undefined
            ? { id: node.dataset.orgPerson, type: 'person' }
            : { id: node.dataset.orgTeam, type: 'team' };
        const cancel = () => {
            if (!active)
                return;
            const previous = active;
            active = undefined;
            previous.target?.classList.remove('org-chart-connect-target');
            previous.svg.remove();
            if (previous.handle.hasPointerCapture(previous.pointer))
                previous.handle.releasePointerCapture(previous.pointer);
        };
        const move = (event) => {
            if (!active || event.pointerId !== active.pointer)
                return;
            event.preventDefault();
            event.stopPropagation();
            active.target?.classList.remove('org-chart-connect-target');
            const target = document.elementFromPoint(event.clientX, event.clientY)?.closest('[data-org-person], [data-org-team]');
            const to = target && root.contains(target) ? endpoint(target) : undefined;
            active.to = to && canConnect(active.from, to) ? to : undefined;
            active.target = active.to ? target : undefined;
            active.target?.classList.add('org-chart-connect-target');
            const origin = stage.getBoundingClientRect(), port = active.handle.getBoundingClientRect();
            const zoom = getZoom();
            const x = (port.left + port.width / 2 - origin.left) / zoom;
            const y = (port.top + port.height / 2 - origin.top) / zoom;
            const endX = (event.clientX - origin.left) / zoom, endY = (event.clientY - origin.top) / zoom;
            const bend = Math.max(40, Math.abs(endX - x) / 2);
            active.path.setAttribute('d', `M ${x} ${y} C ${x + bend} ${y}, ${endX - bend} ${endY}, ${endX} ${endY}`);
        };
        root.addEventListener('pointerdown', event => {
            const handle = event.target.closest('.org-chart-connect-port');
            if (!handle || event.button !== 0 || active)
                return;
            event.preventDefault();
            event.stopPropagation();
            root.dispatchEvent(new Event('carddragcancel'));
            const node = handle.closest('[data-org-person], [data-org-team]');
            const svg = document.createElementNS(ns, 'svg'), path = document.createElementNS(ns, 'path');
            svg.classList.add('org-chart-connection-preview');
            svg.setAttribute('aria-hidden', 'true');
            svg.append(path);
            stage.append(svg);
            active = { pointer: event.pointerId, handle, from: endpoint(node), svg, path };
            handle.focus({ preventScroll: true });
            handle.setPointerCapture(event.pointerId);
            move(event);
        }, { capture: true, signal });
        root.addEventListener('pointermove', move, { capture: true, signal });
        root.addEventListener('pointerup', event => {
            if (!active || event.pointerId !== active.pointer)
                return;
            move(event);
            const { from, to } = active;
            cancel();
            if (to)
                connect(from, to);
        }, { capture: true, signal });
        const lost = (event) => { if (event.pointerId === active?.pointer)
            cancel(); };
        root.addEventListener('pointercancel', lost, { capture: true, signal });
        root.addEventListener('lostpointercapture', lost, { capture: true, signal });
        document.addEventListener('keydown', event => {
            if (active && event.key === 'Escape') {
                event.preventDefault();
                cancel();
            }
        }, { signal });
        return { cancel, destroy: () => { cancel(); events.abort(); } };
    }

    const svgNS = "http://www.w3.org/2000/svg";
    const copy = (data) => {
        const result = JSON.parse(JSON.stringify(data));
        result.teams.forEach((team) => { team.x ??= 24; team.y ??= 24; });
        return result;
    };
    const element = (tag, className, text) => {
        const el = document.createElement(tag);
        el.className = className;
        if (text !== undefined)
            el.textContent = text;
        return el;
    };
    /** Materialize organization chart; no graph dependency. */
    class OrgChart {
        el;
        options;
        get canDragTeams() { return this.options.draggableTeams ?? this.options.draggable ?? true; }
        get canDragPeople() { return this.options.draggablePeople ?? this.options.draggable ?? true; }
        zoom = 1;
        labelEditor;
        static instances = new WeakMap();
        data;
        autoPositions = new Map();
        stage = element("div", "org-chart-stage");
        svg = document.createElementNS(svgNS, "svg");
        summary = element("div", "org-chart-summary");
        people = new Map();
        panels = new Map();
        events = new AbortController();
        observer;
        drag;
        frame = 0;
        removeCardHandles;
        originalNodes;
        hadClass;
        removeGestures;
        connections;
        static init(el, options) {
            return new OrgChart(el, options);
        }
        static getInstance(el) { return this.instances.get(el); }
        constructor(el, options) {
            this.el = el;
            this.options = options;
            this.validate(options.data);
            this.zoom = this.clampZoom(options.zoom ?? 1);
            OrgChart.getInstance(el)?.destroy();
            this.rememberMissingPositions(options.data);
            this.data = copy(options.data);
            this.originalNodes = Array.from(el.childNodes);
            this.hadClass = el.classList.contains("org-chart");
            el.classList.add("org-chart");
            this.svg.classList.add("org-chart-links");
            this.svg.setAttribute("aria-hidden", options.editable === true ? "false" : "true");
            el.replaceChildren(this.stage, this.summary);
            OrgChart.instances.set(el, this);
            const signal = this.events.signal;
            this.stage.addEventListener("pointerdown", this.startDrag, { signal });
            this.stage.addEventListener("pointermove", this.moveDrag, { signal });
            this.stage.addEventListener("pointerup", this.endDrag, { signal });
            this.stage.addEventListener("pointercancel", this.endDrag, { signal });
            this.stage.addEventListener("lostpointercapture", this.endDrag, { signal });
            this.stage.addEventListener("keydown", this.moveWithKeyboard, { signal });
            this.observer = new ResizeObserver(() => this.scheduleDraw());
            this.render();
            this.setZoom(this.zoom);
            if (options.connectable !== false)
                this.connections = enableChartConnections(el, this.stage, () => this.zoom, (from, to) => !(from.id === to.id && from.type === to.type) && !this.data.links.some(link => link.from === from.id && (link.fromType || 'person') === from.type && link.to === to.id && (link.toType || 'person') === to.type), (from, to) => {
                    const link = { from: from.id, fromType: from.type, to: to.id, toType: to.type, label: "New link" };
                    // Consumers may intercept insertion; labels can be edited on the canvas.
                    if (el.dispatchEvent(new CustomEvent('orgconnect', { detail: link, cancelable: true }))) {
                        this.setData({ ...this.getData(), links: [...this.data.links, link] });
                    }
                });
            this.removeGestures = enableChartGestures(el, () => this.getZoom(), value => this.setZoom(value), () => {
                this.endDrag();
                this.connections?.cancel();
                el.dispatchEvent(new Event('carddragcancel'));
            });
        }
        getData() { return copy(this.data); }
        /** Set the canvas scale, clamped to the configured limits. */
        setZoom(value) {
            if (!Number.isFinite(value))
                throw new TypeError("Zoom must be finite.");
            this.connections?.cancel();
            this.zoom = this.clampZoom(value);
            this.stage.style.setProperty('zoom', String(this.zoom));
            this.el.dataset.zoom = String(this.zoom);
            this.draw();
            this.el.dispatchEvent(new CustomEvent('zoomchange', { detail: this.zoom }));
            this.options.onZoomChange?.(this.zoom);
        }
        /** Return the current canvas scale multiplier. */
        getZoom() { return this.zoom; }
        /** Restore the canvas to 100% scale. */
        resetZoom() { this.setZoom(1); }
        /** Open a full-chart print preview; select Save as PDF in the browser. */
        exportPdf(title = 'Org chart', options = {}) {
            this.connections?.cancel();
            this.draw();
            return printChart(this.stage, title, options);
        }
        clampZoom(value) {
            if (!Number.isFinite(value))
                throw new TypeError('Zoom must be finite.');
            const min = this.options.minZoom ?? 0.5;
            const max = this.options.maxZoom ?? 2;
            if (!Number.isFinite(min) || !Number.isFinite(max) || min <= 0 || max < min)
                throw new TypeError("Invalid zoom limits.");
            return Math.min(max, Math.max(min, value));
        }
        setData(data) {
            this.validate(data);
            this.endDrag();
            this.rememberMissingPositions(data);
            this.data = copy(data);
            this.render();
            this.options.onChange?.(this.getData());
        }
        destroy() {
            this.finishLabelEdit(false);
            this.connections?.destroy();
            this.removeGestures();
            this.removeCardHandles?.();
            this.events.abort();
            this.endDrag();
            this.observer.disconnect();
            cancelAnimationFrame(this.frame);
            this.el.replaceChildren(...this.originalNodes);
            if (!this.hadClass)
                this.el.classList.remove("org-chart");
            OrgChart.instances.delete(this.el);
        }
        validate(data) {
            const teams = new Set();
            const people = new Set();
            const groups = new Map();
            data.teams.forEach((team, index) => {
                const group = groups.get(team.id) || [];
                group.push({ name: team.name, index });
                groups.set(team.id, group);
            });
            const duplicates = [...groups].filter(([, group]) => group.length > 1);
            if (duplicates.length) {
                throw new Error('Duplicate team IDs: ' + duplicates.map(([id, group]) => `${JSON.stringify(id)}: ${group.map(team => `${JSON.stringify(team.name)} (teams[${team.index}])`).join(', ')}`).join('; ') + '. Each team must have a unique ID.');
            }
            for (const [index, team] of data.teams.entries()) {
                if (!team.id || typeof team.name !== 'string' || !team.name.trim())
                    throw new Error(`Invalid team at teams[${index}] (id=${JSON.stringify(team.id)}): a non-empty ID and name are required.`);
                for (const axis of ['x', 'y']) {
                    if (team[axis] != null && (!Number.isFinite(team[axis]) || team[axis] < 0))
                        throw new Error(`Invalid ${axis} for team ${JSON.stringify(team.name)} (id=${JSON.stringify(team.id)}, teams[${index}]): ${String(team[axis])}. Supply a finite, non-negative coordinate or omit it for automatic placement.`);
                }
                teams.add(team.id);
            }
            for (const person of data.people) {
                if (!person.id || people.has(person.id) || !teams.has(person.teamId) || !person.name.trim())
                    throw new Error("People need unique IDs, a name, and an existing team.");
                people.add(person.id);
            }
            for (const link of data.links) {
                if (!(link.fromType === "team" ? teams : people).has(link.from) || !(link.toType === "team" ? teams : people).has(link.to) || (link.from === link.to && (link.fromType || "person") === (link.toType || "person")))
                    throw new Error("Relationships must connect two different, existing people or teams.");
            }
        }
        applyAppearance(el, appearance) {
            if (appearance.color) {
                el.style.setProperty("--org-item-color", appearance.color);
                el.classList.add("org-chart-tinted");
            }
            if (appearance.textColor)
                el.style.setProperty("--org-item-text", appearance.textColor);
            if (appearance.borderColor)
                el.style.border = `2px solid ${appearance.borderColor}`;
            if (appearance.accent) {
                el.style.setProperty("--org-item-accent", appearance.accent);
                el.dataset.accent = appearance.accentPosition || "bottom";
            }
        }
        render() {
            this.finishLabelEdit(false);
            this.connections?.cancel();
            this.removeCardHandles?.();
            this.observer.disconnect();
            this.people.clear();
            this.panels.clear();
            this.stage.replaceChildren(this.svg);
            for (const team of this.data.teams) {
                const panel = element("section", "org-chart-team");
                this.applyAppearance(panel, team);
                panel.style.left = `${team.x}px`;
                panel.style.top = `${team.y}px`;
                panel.setAttribute("aria-label", team.name);
                panel.dataset.orgTeam = team.id;
                const members = this.data.people.filter(person => person.teamId === team.id);
                const header = element("button", "org-chart-team-handle");
                header.type = "button";
                header.dataset.team = team.id;
                header.disabled = !this.canDragTeams;
                header.setAttribute("aria-label", `${team.name}, ${members.length} people. Drag or use arrow keys to move; Shift moves faster.`);
                header.append(element("span", "org-chart-team-name", team.name), element("span", "org-chart-count", String(members.length)));
                if (this.canDragTeams) {
                    const icon = element("i", "material-icons org-chart-drag-icon", "drag_indicator");
                    icon.setAttribute("aria-hidden", "true");
                    header.prepend(icon);
                }
                panel.append(header);
                if (this.options.connectable !== false)
                    panel.append(this.connectionPort(team.name));
                for (const person of members) {
                    const card = element("article", "org-chart-person");
                    this.applyAppearance(card, person);
                    card.dataset.orgPerson = person.id;
                    const initials = person.name.trim().split(/\s+/).slice(0, 2).map(part => Array.from(part)[0]).join("");
                    const avatarText = person.avatarText ?? initials;
                    const avatar = element("span", "org-chart-avatar", avatarText);
                    avatar.setAttribute("aria-hidden", "true");
                    if (person.avatarImage) {
                        const image = document.createElement('img');
                        image.alt = '';
                        image.draggable = false;
                        image.style.objectFit = person.avatarFit ?? 'cover';
                        image.addEventListener('error', () => avatar.replaceChildren(document.createTextNode(avatarText)), { once: true });
                        image.src = person.avatarImage;
                        avatar.replaceChildren(image);
                    }
                    const details = element("div", "org-chart-person-details");
                    details.append(element("strong", "org-chart-person-name", person.name));
                    if (person.role)
                        details.append(element("span", "org-chart-person-role", person.role));
                    card.append(avatar, details);
                    if (this.options.connectable !== false)
                        card.append(this.connectionPort(person.name));
                    panel.append(card);
                    this.people.set(person.id, card);
                }
                if (!members.length)
                    panel.append(element("p", "org-chart-empty", "Ready for your people"));
                this.panels.set(team.id, panel);
                this.stage.append(panel);
                this.observer.observe(panel);
            }
            if (!this.data.teams.length)
                this.stage.append(element("p", "org-chart-empty", "Add a team to start your org chart."));
            // Relationships remain available as plain text to assistive technology.
            this.summary.replaceChildren();
            const list = document.createElement("ul");
            for (const link of this.data.links) {
                const from = (link.fromType === "team" ? this.data.teams : this.data.people).find(item => item.id === link.from);
                const to = (link.toType === "team" ? this.data.teams : this.data.people).find(item => item.id === link.to);
                list.append(element("li", "", `${from.name} → ${to.name}: ${link.label || "Connected to"}`));
            }
            this.summary.append(element("h2", "", "Relationships"), list);
            this.removeCardHandles = !this.canDragPeople ? undefined : enableCardHandles(this.el, {
                cardSelector: '.org-chart-person', dropSelector: '.org-chart-team',
                enabled: () => this.canDragPeople,
                onMove: (card, _from, to) => {
                    const person = this.data.people.find(person => person.id === card.dataset.orgPerson);
                    person.teamId = to.dataset.orgTeam;
                    const order = Array.from(this.stage.querySelectorAll('.org-chart-person')).map(card => card.dataset.orgPerson);
                    this.data.people.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
                    this.render();
                    this.people.get(person.id)?.querySelector('.card-drag-handle')?.focus({ preventScroll: true });
                    this.options.onChange?.(this.getData());
                },
            });
            this.draw();
        }
        scheduleDraw() {
            cancelAnimationFrame(this.frame);
            this.frame = requestAnimationFrame(() => this.draw());
        }
        connectionPort(name) {
            const port = element('button', 'org-chart-connect-port');
            const icon = element('i', 'material-icons', 'add');
            icon.setAttribute('aria-hidden', 'true');
            port.append(icon);
            port.type = 'button';
            port.title = `Drag to connect ${name} to a card or group`;
            port.setAttribute('aria-label', port.title);
            return port;
        }
        rememberMissingPositions(data) {
            this.autoPositions.clear();
            for (const team of data.teams) {
                if (team.x == null || team.y == null)
                    this.autoPositions.set(team.id, { x: team.x == null, y: team.y == null });
            }
        }
        placeAutomaticTeams() {
            const placed = this.data.teams.filter(team => !this.autoPositions.has(team.id));
            for (const team of this.data.teams) {
                const missing = this.autoPositions.get(team.id);
                if (!missing)
                    continue;
                // Place beyond occupied bounds; measured dimensions include all team members.
                // Keep any authored coordinate, including zero.
                if (missing.x)
                    team.x = missing.y ? 24 : Math.max(24, ...placed.map(other => other.x + this.panels.get(other.id).offsetWidth + 48));
                if (missing.y)
                    team.y = Math.max(24, ...placed.map(other => other.y + this.panels.get(other.id).offsetHeight + 48));
                const panel = this.panels.get(team.id);
                panel.style.left = `${team.x}px`;
                panel.style.top = `${team.y}px`;
                placed.push(team);
            }
        }
        draw() {
            this.placeAutomaticTeams();
            const vertical = this.options.orientation === "vertical";
            const width = Math.max(vertical ? 0 : 900, ...this.data.teams.map(team => team.x + this.panels.get(team.id).offsetWidth + 80));
            const height = Math.max(560, ...this.data.teams.map(team => team.y + this.panels.get(team.id).offsetHeight + 80));
            this.stage.style.width = `${width}px`;
            this.stage.style.height = `${height}px`;
            this.svg.setAttribute("width", String(width));
            this.svg.setAttribute("height", String(height));
            this.svg.replaceChildren();
            const origin = this.stage.getBoundingClientRect();
            for (const link of this.data.links) {
                // Project vertical layouts onto the same routing axes, then rotate back.
                const project = (box) => {
                    // DOM bounds are screen pixels; SVG paths use unzoomed canvas units.
                    const rect = new DOMRect((box.x - origin.x) / this.zoom, (box.y - origin.y) / this.zoom, box.width / this.zoom, box.height / this.zoom);
                    return vertical
                        ? { left: rect.top, right: rect.bottom, top: rect.left, height: rect.width }
                        : rect;
                };
                const from = project((link.fromType === "team" ? this.panels : this.people).get(link.from).getBoundingClientRect());
                const to = project((link.toType === "team" ? this.panels : this.people).get(link.to).getBoundingClientRect());
                const originX = 0;
                const originY = 0;
                const point = (x, y) => vertical ? [y, x] : [x, y];
                // Overlapping endpoints route around the outer edge of their panels.
                const sameSide = from.left < to.right && to.left < from.right;
                const direction = to.left >= from.left ? 1 : -1;
                const x1 = (sameSide || direction > 0 ? from.right : from.left) - originX;
                const x2 = (sameSide || direction < 0 ? to.right : to.left) - originX;
                const y1 = from.top + (link.fromType === "team" && !vertical ? 28 : from.height / 2) - originY;
                const y2 = to.top + (link.toType === "team" && !vertical ? 28 : to.height / 2) - originY;
                const bend = sameSide ? 72 : Math.max(48, Math.abs(x2 - x1) * 0.5);
                const c1 = sameSide ? Math.max(x1, x2) + bend : x1 + bend * direction;
                const c2 = sameSide ? Math.max(x1, x2) + bend : x2 - bend * direction;
                const group = document.createElementNS(svgNS, "g");
                group.classList.add("org-chart-link");
                this.svg.append(group);
                const path = document.createElementNS(svgNS, "path");
                path.setAttribute("d", `M ${point(x1, y1).join(" ")} C ${point(c1, y1).join(" ")}, ${point(c2, y2).join(" ")}, ${point(x2, y2).join(" ")}`);
                group.append(path);
                if (this.options.editable === true) {
                    const hit = path.cloneNode();
                    hit.classList.add('org-chart-link-hit');
                    group.append(hit);
                }
                for (const [x, y] of [point(x1, y1), point(x2, y2)]) {
                    const dot = document.createElementNS(svgNS, "circle");
                    dot.setAttribute("cx", String(x));
                    dot.setAttribute("cy", String(y));
                    dot.setAttribute("r", "3");
                    group.append(dot);
                }
                if (link.label || this.options.editable === true) {
                    const text = document.createElementNS(svgNS, "text");
                    text.textContent = link.label || "Add label";
                    if (!link.label)
                        text.classList.add("org-chart-link-label-empty");
                    const [labelX, labelY] = point((x1 + 3 * c1 + 3 * c2 + x2) / 8, (y1 + y2) / 2);
                    text.setAttribute("x", String(labelX));
                    text.setAttribute("y", String(labelY - 9));
                    if (this.options.editable === true) {
                        const index = this.data.links.indexOf(link);
                        text.classList.add('org-chart-link-label');
                        text.dataset.linkIndex = String(index);
                        text.setAttribute('tabindex', '0');
                        text.setAttribute('role', 'button');
                        text.setAttribute('aria-label', link.label ? `Edit relationship name: ${link.label}` : 'Add relationship name');
                        text.addEventListener('click', () => this.editLabel(index, labelX, labelY));
                        text.addEventListener('keydown', event => {
                            if (event.key === 'Enter' || event.key === ' ') {
                                event.preventDefault();
                                this.editLabel(index, labelX, labelY);
                            }
                        });
                        if (this.labelEditor?.index === index)
                            this.positionLabelEditor(labelX, labelY);
                    }
                    group.append(text);
                    if (this.options.editable === true) {
                        const remove = document.createElementNS(svgNS, 'g');
                        remove.classList.add('org-chart-link-remove');
                        const removePoint = path.getPointAtLength(path.getTotalLength() * 0.72);
                        const restingTransform = `translate(${removePoint.x}, ${removePoint.y})`;
                        remove.dataset.restingTransform = restingTransform;
                        remove.setAttribute('transform', this.labelEditor?.index === this.data.links.indexOf(link)
                            ? `translate(${parseFloat(this.labelEditor.input.style.left) + 240}, ${parseFloat(this.labelEditor.input.style.top) + 18})`
                            : restingTransform);
                        remove.setAttribute('tabindex', '0');
                        remove.setAttribute('role', 'button');
                        remove.setAttribute('aria-label', `Remove relationship: ${link.label || 'Unnamed link'}`);
                        const hitArea = document.createElementNS(svgNS, 'rect');
                        hitArea.setAttribute('x', '-16');
                        hitArea.setAttribute('y', '-16');
                        hitArea.setAttribute('width', '32');
                        hitArea.setAttribute('height', '32');
                        hitArea.setAttribute('rx', '16');
                        const icon = document.createElementNS(svgNS, 'text');
                        icon.textContent = '×';
                        icon.setAttribute('y', '5');
                        icon.setAttribute('aria-hidden', 'true');
                        remove.append(hitArea, icon);
                        const deleteLink = () => {
                            const index = this.data.links.indexOf(link);
                            if (index < 0)
                                return;
                            this.finishLabelEdit(false);
                            const data = this.getData();
                            data.links.splice(index, 1);
                            this.setData(data);
                            const next = this.svg.querySelector(`[data-link-index="${Math.min(index, data.links.length - 1)}"]`);
                            (next || this.el).focus({ preventScroll: true });
                        };
                        // Keep a label editor's blur handler from replacing this control mid-click.
                        remove.addEventListener('pointerdown', event => event.preventDefault());
                        remove.addEventListener('click', deleteLink);
                        remove.addEventListener('keydown', event => {
                            if (event.key === 'Enter' || event.key === ' ') {
                                event.preventDefault();
                                event.stopPropagation();
                                deleteLink();
                            }
                        });
                        group.append(remove);
                    }
                }
            }
        }
        positionLabelEditor(x, y) {
            const input = this.labelEditor.input;
            input.style.left = `${Math.max(0, x - 110)}px`;
            input.style.top = `${Math.max(0, y - 28)}px`;
        }
        editLabel(index, x, y) {
            if (this.options.editable !== true)
                return;
            this.finishLabelEdit(true);
            const input = element('input', 'org-chart-link-editor');
            input.type = 'text';
            input.value = this.data.links[index].label || '';
            input.maxLength = 80;
            input.setAttribute('aria-label', 'Relationship name');
            this.labelEditor = { index, input };
            this.positionLabelEditor(x, y);
            input.addEventListener('keydown', event => {
                event.stopPropagation();
                if (event.isComposing)
                    return;
                if (event.key === 'Enter' || event.key === 'Escape') {
                    event.preventDefault();
                    this.finishLabelEdit(event.key === 'Enter');
                    this.svg.querySelector(`[data-link-index="${index}"]`)?.focus();
                }
            });
            input.addEventListener('blur', () => this.finishLabelEdit(true));
            this.stage.append(input);
            input.focus({ preventScroll: true });
            input.select();
            this.draw();
        }
        finishLabelEdit(save) {
            if (!this.labelEditor)
                return;
            const { index, input } = this.labelEditor;
            this.labelEditor = undefined;
            const value = input.value.trim();
            input.remove();
            this.svg.querySelectorAll('.org-chart-link-remove').forEach(control => control.setAttribute('transform', control.dataset.restingTransform));
            if (save && this.data.links[index].label !== value) {
                this.data.links[index].label = value;
                this.render();
                this.options.onChange?.(this.getData());
            }
        }
        startDrag = (event) => {
            if (!this.canDragTeams || event.button !== 0 || this.drag)
                return;
            const handle = event.target.closest("[data-team]");
            if (!handle)
                return;
            const team = this.data.teams.find(team => team.id === handle.dataset.team);
            this.drag = { id: team.id, pointer: event.pointerId, x: event.clientX, y: event.clientY, left: team.x, top: team.y, handle };
            handle.setPointerCapture(event.pointerId);
            handle.classList.add("is-dragging");
        };
        moveDrag = (event) => {
            if (!this.drag || event.pointerId !== this.drag.pointer)
                return;
            this.move(this.drag.id, this.drag.left + (event.clientX - this.drag.x) / this.zoom, this.drag.top + (event.clientY - this.drag.y) / this.zoom);
        };
        endDrag = () => {
            if (!this.drag)
                return;
            const { handle, pointer } = this.drag;
            this.drag = undefined;
            handle.classList.remove("is-dragging");
            if (handle.hasPointerCapture(pointer))
                handle.releasePointerCapture(pointer);
            this.options.onChange?.(this.getData());
        };
        moveWithKeyboard = (event) => {
            if (!this.canDragTeams)
                return;
            const handle = event.target.closest("[data-team]");
            const directions = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
            if (!handle || !directions[event.key])
                return;
            event.preventDefault();
            const team = this.data.teams.find(team => team.id === handle.dataset.team);
            const [dx, dy] = directions[event.key];
            const step = event.shiftKey ? 40 : 10;
            this.move(team.id, team.x + dx * step, team.y + dy * step);
            this.options.onChange?.(this.getData());
        };
        move(id, x, y) {
            this.autoPositions.delete(id);
            const team = this.data.teams.find(team => team.id === id);
            team.x = Math.max(24, Math.round(x));
            team.y = Math.max(24, Math.round(y));
            const panel = this.panels.get(id);
            panel.style.left = `${team.x}px`;
            panel.style.top = `${team.y}px`;
            this.scheduleDraw();
        }
    }

    const string = (value = '', select) => ({ type: 'string', default: value, select });
    const escape = (value) => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
    /** Reactive Loading wrapper. Styles and behavior belong to the existing Loading component. */
    class CrazyLoading extends Kmcomponent {
        static properties = {
            active: { type: 'boolean', default: true, reflect: true },
            size: { ...string('normal', ['small', 'normal', 'large']), reflect: true },
            label: string('Loading…'),
            'complete-label': string('Ready'),
            'aria-label': string(),
            image: string(),
            'icon-text': string(),
            'icon-class': string('material-icons'),
        };
        get isActive() { return this.getProperty('active'); }
        /** Show the ring. Await updateComplete when reading the rendered status. */
        start(label) {
            if (label !== undefined)
                this.setProperty('label', label);
            this.setProperty('active', true);
        }
        /** Hide the ring while retaining the logo or projected content. */
        stop(label) {
            if (label !== undefined)
                this.setProperty('complete-label', label);
            this.setProperty('active', false);
        }
        render() {
            const a = this.prepareContext().attributes;
            const content = a.image
                ? `<img class="loading-screen-btn-logo" src="${escape(a.image)}" alt="">`
                : a['icon-text'] ? `<i class="${escape(a['icon-class'])}" aria-hidden="true">${escape(a['icon-text'])}</i>` : '';
            return `<div part="indicator" class="loading no-autoinit loading-screen-btn-container">
      <span part="content" class="loading-content loading-screen-btn-logo-container" aria-hidden="true"><slot>${content}</slot></span>
    </div>`;
        }
        postRender() {
            const a = this.prepareContext().attributes;
            const indicator = this.querySelector('[part="indicator"]');
            const loading = Loading.init(indicator, {
                active: this.isActive,
                label: String(a['aria-label'] || a.label),
                completeLabel: String(a['complete-label']),
            });
            indicator.querySelector('.preloader-wrapper').classList.add('loading-screen-btn-preloader');
            this.onCleanup(() => loading.destroy());
        }
    }
    /** Original no-attribute markup retains its 10rem size and application favicon. */
    class LoadingScreenBtn extends CrazyLoading {
        static properties = {
            ...CrazyLoading.properties,
            size: { ...string('large', ['small', 'normal', 'large']), reflect: true },
            image: string('/asset/favicon/android-chrome-192x192.png'),
        };
    }
    if (typeof customElements !== 'undefined') {
        if (!customElements.get('crazy-loading'))
            customElements.define('crazy-loading', CrazyLoading);
        if (!customElements.get('loading-screen-btn'))
            customElements.define('loading-screen-btn', LoadingScreenBtn);
    }

    const instances = new WeakMap();
    /** Initialize navbar overflow fades. Returns cleanup; safe to reinitialize. */
    function initNavbarScroll(navbar) {
        instances.get(navbar)?.();
        const row = navbar.querySelector(':scope > .nav-wrapper');
        if (!row)
            return () => { };
        const left = document.createElement('span');
        const right = document.createElement('span');
        left.className = 'navbar-scroll-fade navbar-scroll-fade-left';
        right.className = 'navbar-scroll-fade navbar-scroll-fade-right';
        left.setAttribute('aria-hidden', 'true');
        right.setAttribute('aria-hidden', 'true');
        navbar.append(left, right);
        const previous = ['--scroll-left-fade', '--scroll-right-fade'].map(name => ({
            name, value: navbar.style.getPropertyValue(name), priority: navbar.style.getPropertyPriority(name)
        }));
        const start = navbar.classList.contains('is-scroll-start');
        const end = navbar.classList.contains('is-scroll-end');
        let disposed = false;
        const update = () => {
            if (disposed)
                return;
            const max = Math.max(0, row.scrollWidth - row.clientWidth);
            const rtl = getComputedStyle(row).direction === 'rtl';
            const offset = Math.min(max, Math.max(0, rtl ? -row.scrollLeft : row.scrollLeft));
            const atLeft = max <= 1 || (rtl ? offset >= max - 1 : offset <= 1);
            const atRight = max <= 1 || (rtl ? offset <= 1 : offset >= max - 1);
            navbar.classList.toggle('is-scroll-start', atLeft);
            navbar.classList.toggle('is-scroll-end', atRight);
            navbar.style.setProperty('--scroll-left-fade', atLeft ? '0' : '1');
            navbar.style.setProperty('--scroll-right-fade', atRight ? '0' : '1');
            left.classList.toggle('is-hidden', atLeft);
            right.classList.toggle('is-hidden', atRight);
        };
        const resize = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(update);
        const observeSizes = () => {
            resize?.disconnect();
            resize?.observe(row);
            Array.from(row.children).forEach(child => resize?.observe(child));
            update();
        };
        const mutation = new MutationObserver(observeSizes);
        mutation.observe(row, { childList: true, subtree: true, characterData: true });
        row.addEventListener('scroll', update, { passive: true });
        window.addEventListener('resize', update);
        document.fonts?.ready.then(update);
        observeSizes();
        const dispose = () => {
            if (disposed)
                return;
            disposed = true;
            row.removeEventListener('scroll', update);
            window.removeEventListener('resize', update);
            resize?.disconnect();
            mutation.disconnect();
            left.remove();
            right.remove();
            navbar.classList.toggle('is-scroll-start', start);
            navbar.classList.toggle('is-scroll-end', end);
            previous.forEach(({ name, value, priority }) => {
                if (value)
                    navbar.style.setProperty(name, value, priority);
                else
                    navbar.style.removeProperty(name);
            });
            if (instances.get(navbar) === dispose)
                instances.delete(navbar);
        };
        instances.set(navbar, dispose);
        return dispose;
    }

    function parseColumns(template) {
        const columns = JSON.parse(template);
        if (!Array.isArray(columns) || !columns.length || columns.length > 100 || columns.some(column => !column || typeof column.header !== 'string' || typeof column.value !== 'string' ||
            (column.type !== undefined && !['text', 'numeric', 'checkbox'].includes(column.type)) ||
            (column.width !== undefined && (typeof column.width !== 'number' || !Number.isFinite(column.width) || column.width < 40)))) {
            throw new TypeError('Spreadsheet templates require 1–100 columns with header and value strings.');
        }
        return columns.map(({ header, value, type, width }) => ({ header, value, ...(type ? { type } : {}), ...(width ? { width } : {}) }));
    }
    /** Mapping-table view and the real kspreadsheet preview; shared Editor owns tokens, history and selectors. */
    class SpreadsheetView {
        readOnly;
        callbacks;
        mapping = document.createElement('div');
        preview = document.createElement('div');
        grid = document.createElement('div');
        scroller = document.createElement('div');
        table = document.createElement('table');
        columns = [];
        inputs = [];
        headers = [];
        activeInput;
        spreadsheet;
        worksheet;
        signature = '';
        compiled;
        observer;
        destroyed = false;
        rowController = new AbortController();
        result = { headers: [], rows: [] };
        constructor(readOnly, callbacks, signal) {
            this.readOnly = readOnly;
            this.callbacks = callbacks;
            this.mapping.className = 'editor-mapping';
            this.scroller.className = 'editor-mapping-scroll';
            this.table.className = 'editor-mapping-table';
            this.table.setAttribute('aria-label', 'Spreadsheet template: headers and row values');
            this.scroller.append(this.table);
            const actions = document.createElement('div');
            actions.className = 'editor-mapping-actions';
            const add = document.createElement('button');
            add.type = 'button';
            add.className = 'btn text btn-small';
            add.textContent = 'Add column';
            add.disabled = readOnly;
            add.addEventListener('click', () => {
                if (this.columns.length >= 100)
                    return;
                this.callbacks.beforeInput(new InputEvent('beforeinput'));
                this.setColumns([...this.getColumns(), { header: `Column ${this.columns.length + 1}`, value: '' }]);
                this.activeInput = this.inputs[this.inputs.length - 1];
                this.activeInput.focus();
                this.callbacks.input();
            }, { signal });
            const help = document.createElement('span');
            help.textContent = 'One output row per data item.';
            actions.append(add, help);
            this.mapping.append(this.scroller, actions);
            this.preview.className = 'editor-sheet-preview';
            this.grid.className = 'editor-sheet-grid';
            this.preview.append(this.grid);
            this.mapping.addEventListener('beforeinput', event => callbacks.beforeInput(event), { signal });
            this.mapping.addEventListener('input', event => callbacks.input(event), { signal });
            this.mapping.addEventListener('keydown', event => callbacks.keydown(event), { signal });
            this.mapping.addEventListener('compositionstart', () => callbacks.compositionStart(), { signal });
            this.mapping.addEventListener('compositionend', () => callbacks.compositionEnd(), { signal });
            this.observer = new ResizeObserver(() => {
                const content = this.grid.querySelector('.jss_content');
                if (content)
                    content.style.height = `${Math.max(100, this.preview.clientHeight - 4)}px`;
            });
            this.observer.observe(this.preview);
        }
        async initialize() {
            this.spreadsheet = await loadPeer({
                specifier: 'kspreadsheet', globalName: 'jspreadsheet', feature: 'Spreadsheet Editor',
                cdnHint: '<script src="path/to/jsuites.js"></script><script src="path/to/kspreadsheet/dist/index.js"></script>'
            }, () => import('kspreadsheet'));
        }
        getColumns() {
            return this.columns.map((column, index) => ({ ...column, header: this.headers[index].value, value: this.inputs[index].value }));
        }
        getSelection() {
            if (!this.activeInput)
                return;
            return { column: this.inputs.indexOf(this.activeInput), start: this.activeInput.selectionStart, end: this.activeInput.selectionEnd };
        }
        restoreSelection(selection) {
            this.activeInput = this.inputs[selection?.column ?? 0] ?? this.inputs[0];
            this.activeInput?.focus({ preventScroll: true });
            this.activeInput?.setSelectionRange(selection?.start ?? 0, selection?.end ?? 0);
        }
        setColumns(columns) {
            this.rowController.abort();
            this.rowController = new AbortController();
            this.columns = columns.map(column => ({ ...column }));
            this.inputs = [];
            this.headers = [];
            const head = document.createElement('thead'), body = document.createElement('tbody');
            const titles = document.createElement('tr'), values = document.createElement('tr');
            const titleLabel = document.createElement('th');
            titleLabel.scope = 'row';
            titleLabel.textContent = 'Header';
            const valueLabel = document.createElement('th');
            valueLabel.scope = 'row';
            valueLabel.textContent = 'Value';
            titles.append(titleLabel);
            values.append(valueLabel);
            columns.forEach((column, index) => {
                const heading = document.createElement('th');
                heading.scope = 'col';
                const header = document.createElement('input');
                header.type = 'text';
                header.value = column.header;
                header.setAttribute('aria-label', `Column ${index + 1} header`);
                header.readOnly = this.readOnly;
                const remove = document.createElement('button');
                remove.type = 'button';
                remove.className = 'editor-column-remove';
                remove.textContent = '×';
                remove.setAttribute('aria-label', `Remove column ${index + 1}`);
                remove.disabled = this.readOnly || columns.length <= 1;
                remove.addEventListener('click', () => {
                    this.callbacks.beforeInput(new InputEvent('beforeinput'));
                    this.setColumns(this.getColumns().filter((_, position) => position !== index));
                    this.callbacks.input();
                }, { signal: this.rowController.signal });
                heading.append(header, remove);
                titles.append(heading);
                this.headers.push(header);
                const cell = document.createElement('td');
                const input = document.createElement('textarea');
                input.className = 'editor-mapping-value';
                input.value = column.value;
                input.setAttribute('aria-label', `Column ${index + 1} value expression`);
                input.placeholder = 'Drop a token or function';
                input.spellcheck = false;
                input.wrap = 'off';
                input.readOnly = this.readOnly;
                input.addEventListener('focus', () => { this.activeInput = input; }, { signal: this.rowController.signal });
                const caret = document.createElement('span');
                caret.className = 'editor-drop-caret';
                caret.hidden = true;
                caret.setAttribute('aria-hidden', 'true');
                input.addEventListener('dragover', event => {
                    const position = this.callbacks.drag(event, input);
                    if (!position)
                        return;
                    this.activeInput = input;
                    caret.hidden = false;
                    caret.style.left = `${position.left}px`;
                    caret.style.top = `${position.top}px`;
                    caret.style.height = `${position.height}px`;
                    cell.classList.add('is-drop-target');
                }, { signal: this.rowController.signal });
                const clear = () => { caret.hidden = true; cell.classList.remove('is-drop-target'); };
                input.addEventListener('dragleave', clear, { signal: this.rowController.signal });
                input.addEventListener('drop', event => { clear(); this.activeInput = input; this.callbacks.drop(event, input); }, { signal: this.rowController.signal });
                cell.append(input, caret);
                values.append(cell);
                this.inputs.push(input);
            });
            head.append(titles);
            body.append(values);
            this.table.replaceChildren(head, body);
            this.activeInput = this.inputs[0];
            this.scroller.scrollTop = this.scroller.scrollLeft = 0;
        }
        render(columns, data, engine, helpers) {
            const signature = JSON.stringify(columns);
            if (this.compiled?.signature !== signature)
                this.compiled = { signature, render: columns.map(column => engine.compile(column.value, { noEscape: true })) };
            const rows = data.map((item, row) => columns.map((column, index) => {
                try {
                    const value = this.compiled.render[index](item, { helpers });
                    if (column.type === 'numeric') {
                        if (!value.trim())
                            return null;
                        const number = Number(value);
                        if (!Number.isFinite(number))
                            throw new TypeError(`Expected a number, got "${value}".`);
                        return number;
                    }
                    if (column.type === 'checkbox') {
                        if (/^(true|1)$/i.test(value.trim()))
                            return true;
                        if (/^(false|0)?$/i.test(value.trim()))
                            return false;
                        throw new TypeError(`Expected true or false, got "${value}".`);
                    }
                    return value;
                }
                catch (reason) {
                    throw new Error(`Row ${row + 1}, ${column.header || `column ${index + 1}`}: ${reason instanceof Error ? reason.message : String(reason)}`);
                }
            }));
            // Compilers may parse lazily; validate empty-data templates without invoking application helpers.
            if (!data.length)
                columns.forEach((column, index) => {
                    const safeHelpers = Object.fromEntries(Object.keys(helpers).map(name => [name, () => '']));
                    this.compiled.render[index]({}, { helpers: safeHelpers });
                });
            if (!this.spreadsheet || this.destroyed)
                return this.result;
            const layout = JSON.stringify(columns.map(({ header, type, width }) => ({ header, type, width })));
            if (!this.worksheet || this.signature !== layout) {
                if (this.worksheet)
                    this.spreadsheet.destroy(this.worksheet.parent.el);
                this.grid.replaceChildren();
                this.worksheet = this.spreadsheet(this.grid, {
                    tabs: false, toolbar: false, parseHTML: false, parseFormulas: false, contextMenu: () => [],
                    worksheets: [{
                            worksheetName: 'Generated spreadsheet', data: rows.map(row => [...row]),
                            columns: columns.map(column => ({ type: column.type ?? 'text', title: column.header, width: column.width ?? 160, readOnly: true })),
                            editable: false, allowInsertColumn: false, allowDeleteColumn: false, allowRenameColumn: false,
                            allowInsertRow: false, allowDeleteRow: false, allowManualInsertColumn: false, allowManualInsertRow: false,
                            columnSorting: false, columnDrag: false, rowDrag: false, tableOverflow: true,
                            tableWidth: '100%', tableHeight: `${Math.max(100, this.preview.clientHeight - 4)}px`,
                            minDimensions: [columns.length, 1]
                        }]
                })[0];
                this.signature = layout;
            }
            else
                this.worksheet.setData(rows.map(row => [...row]));
            this.result = { headers: columns.map(column => column.header), rows };
            return this.result;
        }
        clearDropCarets() {
            this.mapping.querySelectorAll('.editor-drop-caret').forEach(caret => { caret.hidden = true; });
            this.mapping.querySelectorAll('.is-drop-target').forEach(cell => cell.classList.remove('is-drop-target'));
        }
        destroy() {
            this.destroyed = true;
            this.rowController.abort();
            this.observer.disconnect();
            if (this.worksheet)
                this.spreadsheet?.destroy(this.worksheet.parent.el);
        }
    }

    const blockedKeys = new Set(['__proto__', 'constructor', 'prototype']);
    const tokenMime = 'application/x-kmaterialize-editor-token';
    const helperMime = 'application/x-kmaterialize-editor-helper';
    let sequence$1 = 0;
    const make = (tag, cls, text) => {
        const el = document.createElement(tag);
        el.className = cls;
        if (text !== undefined)
            el.textContent = text;
        return el;
    };
    /** Handlebars template workspace with a data browser and isolated HTML preview. */
    class Editor {
        el;
        options;
        static instances = new WeakMap();
        ready;
        engine;
        spreadsheetView;
        downloadQueue = Promise.resolve();
        source = make('textarea', 'editor-source');
        lines = make('pre', 'editor-lines');
        highlight = make('pre', 'editor-highlight');
        highlightCode = make('code', 'editor-highlight-code');
        prism;
        dropCaret = make('span', 'editor-drop-caret');
        dragPoint;
        _dragScroll;
        _dragScrollFrame;
        helpers;
        undoStack = [];
        redoStack = [];
        currentSnapshot;
        pendingInput;
        composition;
        lastTyping;
        tree = make('div', 'editor-token-tree');
        search = make('input', 'editor-token-search');
        selector = make('select', 'editor-source-select tomselected no-autoinit');
        templateSelector = make('select', 'editor-template-select tomselected no-autoinit');
        sourceField;
        templateField;
        templates;
        activeTemplate;
        drafts = new Map();
        templateRequest;
        dataRequest;
        listRequests = new Map();
        status = make('span', 'editor-status', 'Loading Handlebars…');
        error = make('div', 'editor-error');
        frame = make('iframe', 'editor-preview');
        wrapper = make('div', 'editor-workspace');
        controller = new AbortController();
        originalNodes;
        hadClass;
        sources;
        activeSource;
        html = '';
        timer;
        destroyed = false;
        resizeObserver;
        version = 0;
        tokens = new Map();
        compiled;
        constructor(el, options = {}) {
            this.el = el;
            this.options = options;
            if (options.variant && !['handlebars', 'spreadsheet'].includes(options.variant))
                throw new TypeError('Unsupported Editor variant.');
            this.helpers = { ...options.helpers };
            this.sources = options.sources?.length ? options.sources.map(source => ({ ...source })) : [{ id: 'data', label: 'Template data', data: options.data ?? (options.variant === 'spreadsheet' ? [] : {}) }];
            const ids = this.sources.map(source => source.id);
            if (new Set(ids).size !== ids.length)
                throw new TypeError('Editor source IDs must be unique.');
            this.activeSource = this.sources.find(source => source.id === (options.sourceId ?? ids[0]));
            if (!this.activeSource)
                throw new TypeError('Unknown Editor source ID.');
            this.templates = options.templates?.length ? options.templates.map(template => ({ ...template, ...(template.columns ? { template: JSON.stringify(template.columns) } : {}) })) : [{ id: 'template', label: 'Template', template: options.template ?? (options.variant === 'spreadsheet' ? JSON.stringify(options.columns ?? [{ header: 'Column 1', value: '' }]) : '') }];
            if (options.variant === 'spreadsheet') {
                this.templates.forEach(template => { if (template.template !== undefined)
                    parseColumns(template.template); });
                this.sources.forEach(source => { if (source.data !== undefined)
                    this.validateData(source.data); });
            }
            if (new Set(this.templates.map(template => template.id)).size !== this.templates.length)
                throw new TypeError('Editor template IDs must be unique.');
            if ([...this.templates, ...this.sources].some(entry => !entry.id || blockedKeys.has(entry.id)))
                throw new TypeError('Invalid Editor entry ID.');
            this.activeTemplate = this.templates.find(template => template.id === (options.templateId ?? this.templates[0].id));
            if (!this.activeTemplate)
                throw new TypeError('Unknown Editor template ID.');
            Editor.getInstance(el)?.destroy();
            this.originalNodes = Array.from(el.childNodes);
            this.hadClass = el.classList.contains('editor');
            el.classList.add('editor');
            Editor.instances.set(el, this);
            this.build();
            this.ready = this.initialize();
            // Also surface failures in the workspace for consumers who do not await ready.
            void this.ready.catch(() => { });
        }
        static init(el, options = {}) { return new Editor(el, options); }
        static getInstance(el) { return this.instances.get(el); }
        validateData(data) {
            if (this.options.variant === 'spreadsheet') {
                if (!Array.isArray(data) || data.some(item => !item || typeof item !== 'object' || Array.isArray(item)))
                    throw new TypeError('Spreadsheet Editor data must be an array of objects.');
            }
            else if (!data || typeof data !== 'object' || Array.isArray(data))
                throw new TypeError('Editor data must be an object.');
        }
        async initialize() {
            try {
                this.engine = this.options.engine ?? await loadPeer({
                    specifier: 'handlebars', globalName: 'Handlebars', feature: 'Editor',
                    cdnHint: '<script src="path/to/handlebars.js"></script>'
                }, () => import('handlebars'));
                await this.initializeSelectors();
                if (this.spreadsheetView)
                    await this.spreadsheetView.initialize();
                if (this.destroyed)
                    return;
                await Promise.all([this.selectTemplate(this.activeTemplate.id), this.setSource(this.activeSource.id)]);
                if (this.destroyed)
                    return;
                if (!this.spreadsheetView && this.options.highlight !== false) {
                    this.prism = await loadPeer({
                        specifier: 'prismjs', globalName: 'Prism', feature: 'Editor syntax highlighting',
                        cdnHint: '<script src="path/to/prism.js" data-manual></script> (include markup, CSS, markup-templating and Handlebars grammars)'
                    }, async () => {
                        // Opt a newly loaded Prism instance out of document-wide highlighting.
                        // The Editor owns only its mirror; surrounding docs may use another highlighter.
                        const scope = window;
                        const placeholder = { manual: true };
                        const created = !scope.Prism;
                        if (created)
                            scope.Prism = placeholder;
                        try {
                            return await import('prismjs');
                        }
                        catch (reason) {
                            if (created && scope.Prism === placeholder)
                                delete scope.Prism;
                            throw reason;
                        }
                    });
                    if (!this.prism.languages.handlebars) {
                        await import('prismjs/components/prism-markup-templating.js');
                        await import('prismjs/components/prism-handlebars.js');
                    }
                }
            }
            catch (reason) {
                if (!this.destroyed)
                    this.showError(reason);
                throw reason;
            }
            if (!this.destroyed) {
                this.source.parentElement.classList.toggle('is-highlighted', !!this.prism);
                this.updateHighlight();
                this.renderNow();
            }
        }
        build() {
            const id = `m-editor-${++sequence$1}`;
            const left = make('div', 'editor-input-pane');
            const sourcePanel = make('section', 'editor-source-panel');
            const header = make('div', 'editor-pane-header');
            const label = make('label', 'editor-pane-title', this.options.variant === 'spreadsheet' ? 'Spreadsheet' : 'Handlebars');
            label.htmlFor = this.source.id = `${id}-source`;
            header.append(label);
            this.templateSelector.id = `${id}-template`;
            this.templateSelector.setAttribute('aria-label', 'Template');
            if (this.options.templateSelect !== false && (this.options.templates?.length || this.options.loadTemplates)) {
                this.addSelectOptions(this.templateSelector, this.templates, this.activeTemplate.id);
                header.append(this.templateSelector);
            }
            else
                header.append(make('span', 'editor-language', 'HTML + Handlebars'));
            const code = make('div', 'editor-code');
            this.lines.setAttribute('aria-hidden', 'true');
            this.source.value = this.activeTemplate.template ?? (this.options.variant === 'spreadsheet' ? '[{"header":"Column 1","value":""}]' : '');
            this.currentSnapshot = this.snapshot();
            this.source.spellcheck = false;
            this.source.wrap = 'off';
            this.source.readOnly = this.options.readOnly ?? false;
            this.source.setAttribute('autocapitalize', 'off');
            this.source.setAttribute('autocomplete', 'off');
            this.source.setAttribute('aria-describedby', `${id}-help ${id}-error`);
            this.source.placeholder = 'Write an HTML template, then insert tokens from your data.';
            this.dropCaret.hidden = true;
            this.dropCaret.setAttribute('aria-hidden', 'true');
            this.highlight.hidden = true;
            this.highlight.setAttribute('aria-hidden', 'true');
            this.highlight.append(this.highlightCode);
            code.append(this.lines, this.highlight, this.source, this.dropCaret);
            sourcePanel.append(header, code);
            if (this.options.variant === 'spreadsheet') {
                label.removeAttribute('for');
                code.hidden = true;
                this.el.classList.add('editor-spreadsheet');
                this.spreadsheetView = new SpreadsheetView(this.source.readOnly, {
                    beforeInput: event => {
                        if (event.inputType === 'historyUndo' || event.inputType === 'historyRedo') {
                            event.preventDefault();
                            if (event.inputType === 'historyUndo')
                                this.undo();
                            else
                                this.redo();
                        }
                        else
                            this.pendingInput = this.snapshot();
                    },
                    input: event => this.commitSpreadsheet(event?.inputType),
                    keydown: event => {
                        if (event.isComposing || this.composition || event.altKey)
                            return;
                        const key = event.key.toLowerCase();
                        if ((event.ctrlKey || event.metaKey) && (key === 'z' || (key === 'y' && !event.shiftKey))) {
                            event.preventDefault();
                            if (key === 'y' || event.shiftKey)
                                this.redo();
                            else
                                this.undo();
                        }
                        else if (event.key.startsWith('Arrow') || ['Home', 'End', 'Tab'].includes(event.key))
                            this.lastTyping = undefined;
                    },
                    compositionStart: () => { this.lastTyping = undefined; this.composition = this.snapshot(); },
                    compositionEnd: () => { if (this.composition)
                        this.recordEdit(this.composition); this.composition = this.pendingInput = undefined; },
                    drag: (event, input) => {
                        if (this.source.readOnly || !event.dataTransfer?.types.some(type => type === tokenMime || type === helperMime))
                            return;
                        event.preventDefault();
                        event.dataTransfer.dropEffect = 'copy';
                        return this.positionAt(event.clientX, event.clientY, input);
                    },
                    drop: (event, input) => this.dropSpreadsheetToken(event, input)
                }, this.controller.signal);
                this.spreadsheetView.setColumns(parseColumns(this.source.value || '[{"header":"Column 1","value":""}]'));
                sourcePanel.append(this.spreadsheetView.mapping);
            }
            const tokenPanel = make('section', 'editor-tokens');
            const tokenHeader = make('div', 'editor-pane-header');
            const sourceLabel = make('label', 'editor-pane-title', 'Tokens');
            sourceLabel.htmlFor = this.selector.id = `${id}-data`;
            this.selector.setAttribute('aria-label', 'Token data source');
            this.addSelectOptions(this.selector, this.sources, this.activeSource.id);
            tokenHeader.append(sourceLabel);
            if (this.options.sourceSelect !== false && (this.options.sources?.length || this.options.loadSources))
                tokenHeader.append(this.selector);
            else
                sourceLabel.removeAttribute('for');
            this.search.type = 'search';
            this.search.placeholder = 'Search tokens…';
            this.search.setAttribute('aria-label', 'Search tokens');
            const help = make('p', 'editor-token-help', this.options.readOnly ? 'Browse the data used by this template.' : (this.spreadsheetView ? 'Fields from the first data item. Drop into a Value cell to apply to every row.' : 'Drag a token into the template, or click to insert at the cursor.'));
            help.id = `${id}-help`;
            tokenPanel.append(tokenHeader, this.search, help, this.tree);
            left.append(sourcePanel, tokenPanel);
            const preview = make('section', 'editor-preview-pane');
            const previewHeader = make('div', 'editor-pane-header');
            this.status.setAttribute('role', 'status');
            previewHeader.append(make('span', 'editor-pane-title', 'Preview'), this.status);
            this.frame.title = 'Rendered template preview';
            this.frame.setAttribute('sandbox', '');
            this.frame.referrerPolicy = 'no-referrer';
            this.error.id = `${id}-error`;
            this.error.hidden = true;
            this.error.setAttribute('role', 'alert');
            preview.append(previewHeader, this.error, this.spreadsheetView?.preview ?? this.frame);
            this.wrapper.append(left, preview);
            this.el.replaceChildren(this.wrapper);
            const signal = this.controller.signal;
            this.source.addEventListener('beforeinput', event => {
                if (event.inputType === 'historyUndo' || event.inputType === 'historyRedo') {
                    event.preventDefault();
                    if (event.inputType === 'historyUndo')
                        this.undo();
                    else
                        this.redo();
                    return;
                }
                this.pendingInput = this.snapshot();
            }, { signal });
            this.source.addEventListener('input', event => {
                if (!this.composition)
                    this.recordEdit(this.pendingInput ?? this.currentSnapshot, event.inputType);
                this.pendingInput = undefined;
                this.changed();
            }, { signal });
            this.source.addEventListener('compositionstart', () => {
                this.lastTyping = undefined;
                this.composition = this.snapshot();
            }, { signal });
            this.source.addEventListener('compositionend', () => {
                if (this.composition)
                    this.recordEdit(this.composition);
                this.composition = this.pendingInput = undefined;
            }, { signal });
            this.source.addEventListener('blur', () => { this.lastTyping = undefined; }, { signal });
            this.source.addEventListener('keydown', event => {
                if (event.isComposing || this.composition || event.altKey)
                    return;
                const key = event.key.toLowerCase();
                if ((event.ctrlKey || event.metaKey) && (key === 'z' || (key === 'y' && !event.shiftKey))) {
                    event.preventDefault();
                    if (key === 'y' || event.shiftKey)
                        this.redo();
                    else
                        this.undo();
                }
                else if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'PageUp', 'PageDown'].includes(event.key)) {
                    this.lastTyping = undefined;
                }
            }, { signal });
            this.source.addEventListener('scroll', () => {
                // Native textarea drag scrolling must not bypass the controlled edge scroll.
                if (this._dragScroll) {
                    this.source.scrollTop = this._dragScroll.top;
                    this.source.scrollLeft = this._dragScroll.left;
                }
                this.lines.scrollTop = this.source.scrollTop;
                this.syncHighlight();
                if (this.dragPoint)
                    this.showDropCaret();
            }, { signal });
            this.selector.addEventListener('change', () => { void this.setSource(this.selector.value || this.activeSource.id).catch(() => { }); }, { signal });
            this.templateSelector.addEventListener('change', () => { void this.selectTemplate(this.templateSelector.value || this.activeTemplate.id).catch(() => { }); }, { signal });
            this.search.addEventListener('input', () => this.renderTokens(), { signal });
            this.tree.addEventListener('click', event => {
                const token = event.target.closest('[data-editor-token]');
                if (token && !token.disabled)
                    this.insertToken(this.tokens.get(token.dataset.editorToken));
                const helper = event.target.closest('[data-editor-helper]');
                if (helper && !helper.disabled)
                    this.insertHelper(helper.dataset.editorHelper);
            }, { signal });
            this.tree.addEventListener('dragstart', event => {
                const token = event.target.closest('[data-editor-token]');
                const helper = event.target.closest('[data-editor-helper]');
                if (helper && !helper.disabled && event.dataTransfer) {
                    event.dataTransfer.setData(helperMime, helper.dataset.editorHelper);
                    event.dataTransfer.setData('text/plain', `{{${helper.dataset.editorHelper} }}`);
                    event.dataTransfer.effectAllowed = 'copy';
                    this._startDragScroll();
                    return;
                }
                if (!token || token.disabled || !event.dataTransfer)
                    return;
                const path = this.tokens.get(token.dataset.editorToken);
                event.dataTransfer.setData(tokenMime, JSON.stringify(path));
                event.dataTransfer.setData('text/plain', this.expression(path));
                event.dataTransfer.effectAllowed = 'copy';
                this._startDragScroll();
            }, { signal });
            this.source.addEventListener('dragenter', event => {
                if (!this.source.readOnly && event.dataTransfer?.types.some(type => type === tokenMime || type === helperMime))
                    this._startDragScroll();
            }, { signal });
            this.source.addEventListener('dragover', event => {
                if (!this.source.readOnly && event.dataTransfer?.types.some(type => type === tokenMime || type === helperMime)) {
                    event.preventDefault();
                    event.dataTransfer.dropEffect = 'copy';
                    code.classList.add('is-drop-target');
                    this.dragPoint = { x: event.clientX, y: event.clientY };
                    this._updateDragScroll(event.clientX, event.clientY);
                    this.showDropCaret();
                }
            }, { signal });
            const clearDrop = () => {
                this._stopDragScroll();
                this.spreadsheetView?.clearDropCarets();
                code.classList.remove('is-drop-target');
                this.dropCaret.hidden = true;
                this.dragPoint = undefined;
            };
            this.source.addEventListener('dragleave', clearDrop, { signal });
            document.addEventListener('dragend', clearDrop, { signal });
            document.addEventListener('drop', clearDrop, { signal });
            document.addEventListener('keydown', event => { if (event.key === 'Escape')
                clearDrop(); }, { signal });
            this.source.addEventListener('drop', event => {
                clearDrop();
                const payload = event.dataTransfer?.getData(tokenMime);
                const helper = event.dataTransfer?.getData(helperMime);
                if ((!payload && !helper) || this.source.readOnly)
                    return;
                event.preventDefault();
                let path;
                if (helper) {
                    if (!Object.prototype.hasOwnProperty.call(this.helpers, helper) || typeof this.helpers[helper] !== 'function')
                        return;
                }
                else {
                    try {
                        path = JSON.parse(payload);
                    }
                    catch {
                        return;
                    }
                    if (!Array.isArray(path) || !path.length || !path.every(key => typeof key === 'string' && !blockedKeys.has(key)))
                        return;
                }
                if (event.clientX || event.clientY) {
                    const offset = this.positionAt(event.clientX, event.clientY).offset;
                    this.source.setSelectionRange(offset, offset);
                }
                if (helper)
                    this.insertHelper(helper);
                else
                    this.insertToken(path);
            }, { signal });
            this.resizeObserver = new ResizeObserver(() => this.updateHighlight());
            this.resizeObserver.observe(this.source);
            this.updateLines();
            this.renderTokens();
        }
        /** Freeze native scrolling until movement inside the source requests edge scrolling. */
        _startDragScroll() {
            if (this._dragScroll || this.spreadsheetView || this.source.readOnly)
                return;
            const state = this._dragScroll = {
                top: this.source.scrollTop, left: this.source.scrollLeft, anchorY: undefined,
                direction: 0, speed: 0
            };
            let previous = performance.now();
            const step = (time) => {
                if (this._dragScroll !== state)
                    return;
                const elapsed = Math.min(32, Math.max(0, time - previous));
                previous = time;
                // Retain fractional pixels so slow movement also works on high-refresh displays.
                state.top = Math.max(0, Math.min(this.source.scrollHeight - this.source.clientHeight, state.top + state.speed * elapsed / 1000));
                this.source.scrollTop = state.top;
                this.source.scrollLeft = state.left;
                if (this.dragPoint)
                    this.showDropCaret();
                this._dragScrollFrame = requestAnimationFrame(step);
            };
            this._dragScrollFrame = requestAnimationFrame(step);
        }
        _updateDragScroll(x, y) {
            this._startDragScroll();
            const state = this._dragScroll;
            if (!state)
                return;
            const bounds = this.source.getBoundingClientRect();
            if (x < bounds.left || x > bounds.right || y < bounds.top || y > bounds.bottom) {
                state.speed = state.direction = 0;
                state.anchorY = undefined;
                return;
            }
            // The first point establishes entry; small pointer jitter does not enable scrolling.
            if (state.anchorY === undefined)
                state.anchorY = y;
            const movement = y - state.anchorY;
            if (Math.abs(movement) >= 6) {
                state.direction = Math.sign(movement);
                state.anchorY = y;
            }
            const edge = Math.min(32, bounds.height / 4);
            const depth = state.direction < 0 ? bounds.top + edge - y : y - (bounds.bottom - edge);
            state.speed = edge > 0 && state.direction && depth > 0
                ? state.direction * 120 * Math.min(1, depth / edge) : 0;
        }
        _stopDragScroll() {
            if (this._dragScrollFrame !== undefined)
                cancelAnimationFrame(this._dragScrollFrame);
            this._dragScrollFrame = undefined;
            this._dragScroll = undefined;
        }
        expression(path) {
            // Segment literals preserve dotted keys and numeric array indices.
            if (path.some(key => key.includes(']') || key.includes('[') || key === '')) {
                let value = 'this';
                path.forEach(key => { value = `(lookup ${value} ${JSON.stringify(key)})`; });
                return `{{${value.slice(1, -1)}}}`;
            }
            return '{{' + path.map(key => /^[A-Za-z_$][\w$]*$/.test(key) && !['true', 'false', 'null', 'undefined', 'this'].includes(key) ? key : `[${key}]`).join('.') + '}}';
        }
        renderTokens() {
            const filter = this.search.value.trim().toLowerCase();
            const open = new Set(Array.from(this.tree.querySelectorAll('details[open]')).map(el => el.dataset.path));
            this.tokens.clear();
            const ancestors = new Set();
            let count = 0;
            const visit = (value, path, depth) => {
                if (count >= 1000 || depth > 12)
                    return null;
                count++;
                const object = value !== null && typeof value === 'object';
                const circular = object && ancestors.has(value);
                const label = path[path.length - 1];
                const type = value === null ? 'null' : Array.isArray(value) ? `[array] · ${value.length}` : object ? '[object]' : typeof value;
                const preview = object ? type : String(value);
                const matches = `${path.join('.')} ${preview}`.toLowerCase().includes(filter);
                const children = [];
                if (object && !circular) {
                    ancestors.add(value);
                    for (const key of Object.keys(value)) {
                        if (blockedKeys.has(key))
                            continue;
                        const child = visit(value[key], [...path, key], depth + 1);
                        if (child) {
                            if (Array.isArray(value))
                                child.classList.add('editor-array-item');
                            children.push(child);
                        }
                        if (count >= 1000)
                            break;
                    }
                    ancestors.delete(value);
                }
                if (filter && !matches && !children.length)
                    return null;
                const row = make('div', 'editor-token-row');
                const button = make('button', 'editor-token', label);
                button.type = 'button';
                button.draggable = !this.source.readOnly;
                button.disabled = this.source.readOnly || circular;
                const key = JSON.stringify(path);
                button.dataset.editorToken = key;
                button.title = `Insert ${this.expression(path)}`;
                button.setAttribute('aria-label', `Insert ${path.join('.')}`);
                this.tokens.set(key, path);
                const sample = make(object && !circular ? 'em' : 'span', 'editor-token-value', circular ? 'Circular reference' : preview);
                sample.title = preview;
                row.append(button, sample);
                if (children.length) {
                    const details = make('details', 'editor-token-branch');
                    details.dataset.path = key;
                    details.open = !!filter || open.has(key) || (depth === 0 && !this.tree.childElementCount);
                    const summary = make('summary', 'editor-token-summary');
                    summary.append(make('span', '', label), make(object ? 'em' : 'span', 'editor-token-type', type));
                    details.append(summary, row, ...children);
                    return details;
                }
                return row;
            };
            const nodes = [];
            const tokenData = this.spreadsheetView ? this.activeSource.data?.[0] ?? {} : this.activeSource.data ?? {};
            for (const key of Object.keys(tokenData)) {
                if (blockedKeys.has(key))
                    continue;
                const node = visit(tokenData[key], [key], 0);
                if (node)
                    nodes.push(node);
            }
            if (!nodes.length)
                nodes.push(make('p', 'editor-empty', filter ? 'No matching tokens.' : 'No tokens yet. Add template data to get started.'));
            if (count >= 1000)
                nodes.push(make('p', 'editor-empty', 'Showing the first 1,000 data entries. Use a smaller data source to explore more.'));
            const functions = Object.keys(this.helpers).filter(name => !blockedKeys.has(name) && /^[A-Za-z_$][\w$-]*$/.test(name) && typeof this.helpers[name] === 'function');
            const functionRows = functions.filter(name => name.toLowerCase().includes(filter)).map(name => {
                const row = make('div', 'editor-token-row');
                const button = make('button', 'editor-token editor-helper', `${name}()`);
                button.type = 'button';
                button.disabled = this.source.readOnly;
                button.draggable = !this.source.readOnly;
                button.dataset.editorHelper = name;
                button.setAttribute('aria-label', `Insert function ${name}`);
                button.title = `Insert {{${name} }}`;
                row.append(button, make('em', 'editor-token-value', '[function]'));
                return row;
            });
            if (functionRows.length)
                nodes.push(make('h4', 'editor-token-heading', 'Functions'), ...functionRows);
            this.tree.replaceChildren(...nodes);
        }
        /** Resolve a drop point in the unwrapped, monospace textarea, including scroll offset. */
        positionAt(x, y, input = this.source) {
            const style = getComputedStyle(input), bounds = input.getBoundingClientRect();
            const lines = input.value.split('\n');
            const row = Math.max(0, Math.min(lines.length - 1, Math.floor((y - bounds.top - parseFloat(style.paddingTop) + input.scrollTop) / parseFloat(style.lineHeight))));
            const target = Math.max(0, x - bounds.left - parseFloat(style.paddingLeft) + input.scrollLeft);
            const context = document.createElement('canvas').getContext('2d');
            context.font = `${style.fontSize} ${style.fontFamily}`;
            let column = 0, visualColumn = 0, width = 0;
            for (const character of lines[row]) {
                const cells = character === '\t' ? 4 - (visualColumn % 4) : 1;
                const next = context.measureText(character === '\t' ? ' '.repeat(cells) : character).width;
                if (width + next / 2 > target)
                    break;
                width += next;
                column += character.length;
                visualColumn += cells;
            }
            const parent = input.parentElement.getBoundingClientRect();
            return {
                offset: lines.slice(0, row).reduce((sum, line) => sum + line.length + 1, 0) + column,
                left: bounds.left - parent.left + parseFloat(style.paddingLeft) + width - input.scrollLeft,
                top: bounds.top - parent.top + parseFloat(style.paddingTop) + row * parseFloat(style.lineHeight) - input.scrollTop,
                height: parseFloat(style.lineHeight)
            };
        }
        showDropCaret() {
            if (!this.dragPoint)
                return;
            const position = this.positionAt(this.dragPoint.x, this.dragPoint.y);
            this.dropCaret.hidden = false;
            this.dropCaret.style.left = `${Math.max(this.source.offsetLeft, position.left)}px`;
            this.dropCaret.style.top = `${position.top}px`;
            this.dropCaret.style.height = `${position.height}px`;
        }
        syncHighlight() {
            this.highlight.scrollTop = this.source.scrollTop;
            this.highlight.scrollLeft = this.source.scrollLeft;
        }
        updateHighlight() {
            if (!this.prism?.languages.handlebars)
                return;
            this.highlightCode.innerHTML = this.prism.highlight(this.source.value + '\n', this.prism.languages.handlebars, 'handlebars');
            this.highlight.hidden = false;
            // Match the textarea's visible area, excluding native scrollbar gutters.
            this.highlight.style.left = `${this.source.offsetLeft}px`;
            this.highlight.style.width = `${this.source.clientWidth}px`;
            this.highlight.style.height = `${this.source.clientHeight}px`;
            this.syncHighlight();
        }
        updateLines() {
            this.lines.textContent = this.source.value.split('\n').map((_, index) => index + 1).join('\n');
            this.lines.scrollTop = this.source.scrollTop;
        }
        snapshot() {
            return { mapping: this.spreadsheetView?.getSelection(), value: this.source.value, start: this.source.selectionStart, end: this.source.selectionEnd,
                direction: this.source.selectionDirection, top: this.source.scrollTop, left: this.source.scrollLeft };
        }
        recordEdit(before, inputType) {
            const after = this.snapshot();
            if (before.value === after.value)
                return;
            const previous = this.undoStack[this.undoStack.length - 1];
            const time = Date.now();
            const typing = ['insertText', 'deleteContentBackward', 'deleteContentForward'].includes(inputType);
            const merge = typing && this.lastTyping?.type === inputType && time - this.lastTyping.time < 750 &&
                previous?.after.mapping?.column === before.mapping?.column && previous?.after.value === before.value && previous.after.start === before.start && previous.after.end === before.end && before.start === before.end;
            if (merge)
                previous.after = after;
            else {
                this.undoStack.push({ before, after });
                if (this.undoStack.length > 100)
                    this.undoStack.shift();
            }
            this.redoStack = [];
            this.currentSnapshot = after;
            this.lastTyping = typing ? { type: inputType, time } : undefined;
        }
        restoreSnapshot(snapshot) {
            this.lastTyping = this.pendingInput = undefined;
            this.source.value = snapshot.value;
            if (this.spreadsheetView) {
                this.spreadsheetView.setColumns(parseColumns(snapshot.value));
                this.spreadsheetView.restoreSelection(snapshot.mapping);
            }
            else
                this.source.focus({ preventScroll: true });
            this.source.setSelectionRange(snapshot.start, snapshot.end, snapshot.direction);
            this.source.scrollTop = snapshot.top;
            this.source.scrollLeft = snapshot.left;
            this.currentSnapshot = this.snapshot();
            this.changed();
        }
        /** Undo the latest source edit. Returns false when there is nothing to undo or editing is disabled. */
        undo() {
            if (this.destroyed || this.source.readOnly || this.composition)
                return false;
            const edit = this.undoStack.pop();
            if (!edit)
                return false;
            this.redoStack.push(edit);
            this.restoreSnapshot(edit.before);
            return true;
        }
        /** Restore the latest undone source edit. A new source edit clears redo history. */
        redo() {
            if (this.destroyed || this.source.readOnly || this.composition)
                return false;
            const edit = this.redoStack.pop();
            if (!edit)
                return false;
            this.undoStack.push(edit);
            this.restoreSnapshot(edit.after);
            return true;
        }
        changed() {
            this.activeTemplate.template = this.source.value;
            if (this.spreadsheetView)
                this.options.onColumnsChange?.(this.getColumns());
            this.updateLines();
            this.updateHighlight();
            this.status.textContent = 'Updating…';
            this.version++;
            clearTimeout(this.timer);
            this.timer = setTimeout(() => { void this.render(); }, Math.max(0, this.options.debounce ?? 180));
            this.options.onChange?.(this.source.value);
            this.el.dispatchEvent(new CustomEvent('editorchange', { bubbles: true, detail: { template: this.source.value } }));
        }
        showError(reason) {
            const error = reason instanceof Error ? reason : new Error(String(reason));
            this.error.textContent = error.message;
            this.error.hidden = false;
            this.source.setAttribute('aria-invalid', 'true');
            this.status.textContent = 'Template error · showing last valid preview';
            this.options.onError?.(error);
        }
        renderNow() {
            try {
                if (this.spreadsheetView) {
                    const result = this.spreadsheetView.render(this.getColumns(), this.activeSource.data ?? [], this.engine, this.helpers);
                    this.error.hidden = true;
                    this.source.removeAttribute('aria-invalid');
                    this.status.textContent = `${result.rows.length} ${result.rows.length === 1 ? 'row' : 'rows'} · ${result.headers.length} columns`;
                    this.options.onSpreadsheetRender?.(result);
                    return '';
                }
                const source = this.source.value;
                if (this.compiled?.source !== source)
                    this.compiled = { source, render: this.engine.compile(source) };
                const html = this.compiled.render(this.activeSource.data ?? {}, { helpers: this.helpers });
                // The policy precedes all authored content; scripts and remote requests are blocked.
                this.frame.srcdoc = `<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; form-action 'none'; base-uri 'none'"><style>html{color-scheme:light}body{margin:24px;font:15px/1.6 system-ui,sans-serif;color:#202124;background:#fff;overflow-wrap:anywhere}img{max-width:100%}</style></head><body>${html}</body></html>`;
                this.html = html;
                this.error.hidden = true;
                this.source.removeAttribute('aria-invalid');
                this.status.textContent = 'Up to date';
                this.options.onRender?.(html);
                return html;
            }
            catch (reason) {
                this.showError(reason);
                return this.html;
            }
        }
        /** Spreadsheet column definitions; use setColumns to update them. */
        getColumns() {
            if (!this.spreadsheetView)
                throw new TypeError('Columns are available only in the spreadsheet variant.');
            return parseColumns(this.source.value);
        }
        setColumns(columns) {
            if (!this.spreadsheetView)
                throw new TypeError('Columns are available only in the spreadsheet variant.');
            this.setTemplate(JSON.stringify(columns));
        }
        getSpreadsheetData() {
            const result = this.spreadsheetView?.result;
            if (!result)
                throw new TypeError('Spreadsheet data is available only in the spreadsheet variant.');
            return { headers: [...result.headers], rows: result.rows.map(row => [...row]) };
        }
        getWorksheet() { return this.spreadsheetView?.worksheet; }
        /** Refresh and download the generated worksheet, including column headers. */
        download(format = 'csv', filename) {
            if (!this.spreadsheetView)
                return Promise.reject(new TypeError('Downloads are available only in the spreadsheet variant.'));
            if (format !== 'csv' && format !== 'xlsx')
                return Promise.reject(new TypeError('Editor download format must be csv or xlsx.'));
            const run = this.downloadQueue.catch(() => { }).then(async () => {
                await this.ready;
                if (this.destroyed)
                    throw new Error('Cannot download from a destroyed Editor.');
                await this.render();
                if (this.destroyed)
                    throw new Error('Cannot download from a destroyed Editor.');
                if (!this.error.hidden)
                    throw new Error(this.error.textContent || 'Fix the template before downloading.');
                const worksheet = this.spreadsheetView.worksheet;
                if (!worksheet)
                    throw new Error('The spreadsheet preview is not ready.');
                if (worksheet.parent.config.allowExport === false)
                    throw new Error('Spreadsheet export is disabled.');
                const name = (filename ?? this.activeTemplate.label).replace(/\.(csv|xlsx)$/i, '').replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').trim() || 'spreadsheet';
                if (format === 'csv') {
                    // kspreadsheet's CSV exporter does not escape headers and defaults to tab separators.
                    const { headers, rows } = this.getSpreadsheetData();
                    const csv = [headers, ...rows].map(row => row.map(value => {
                        const text = String(value ?? '');
                        return /[",\r\n]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
                    }).join(',')).join('\r\n');
                    const url = URL.createObjectURL(new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' }));
                    const link = document.createElement('a');
                    link.href = url;
                    link.download = `${name}.csv`;
                    link.hidden = true;
                    try {
                        document.body.append(link);
                        link.click();
                    }
                    finally {
                        link.remove();
                        URL.revokeObjectURL(url);
                    }
                    return;
                }
                const originalName = worksheet.options.csvFileName;
                worksheet.options.csvFileName = name;
                try {
                    await worksheet.download(true, false, format);
                }
                finally {
                    worksheet.options.csvFileName = originalName;
                }
            });
            this.downloadQueue = run;
            return run;
        }
        commitSpreadsheet(inputType) {
            const before = this.pendingInput ?? this.currentSnapshot;
            this.source.value = JSON.stringify(this.spreadsheetView.getColumns());
            if (!this.composition)
                this.recordEdit(before, inputType);
            this.pendingInput = undefined;
            this.changed();
        }
        dropSpreadsheetToken(event, input) {
            if (this.source.readOnly)
                return;
            const helper = event.dataTransfer?.getData(helperMime), payload = event.dataTransfer?.getData(tokenMime);
            if (!helper && !payload)
                return;
            event.preventDefault();
            let path;
            if (helper) {
                if (!Object.prototype.hasOwnProperty.call(this.helpers, helper) || typeof this.helpers[helper] !== 'function')
                    return;
            }
            else {
                try {
                    path = JSON.parse(payload);
                }
                catch {
                    return;
                }
                if (!Array.isArray(path) || !path.length || !path.every(key => typeof key === 'string' && !blockedKeys.has(key)))
                    return;
            }
            if (event.clientX || event.clientY) {
                const offset = this.positionAt(event.clientX, event.clientY, input).offset;
                input.setSelectionRange(offset, offset);
            }
            if (helper)
                this.insertHelper(helper);
            else
                this.insertToken(path);
        }
        editingSource() { return this.spreadsheetView?.activeInput ?? this.source; }
        getTemplateId() { return this.activeTemplate.id; }
        getTemplate() { return this.source.value; }
        getHtml() { return this.html; }
        getSource() { return this.activeSource.id; }
        setTemplate(template) {
            if (this.destroyed)
                return;
            const columns = this.spreadsheetView ? parseColumns(template) : undefined;
            const before = this.snapshot();
            this.source.value = template;
            if (columns)
                this.spreadsheetView.setColumns(columns);
            this.recordEdit(before);
            this.changed();
        }
        /** Replace this editor's helpers and refresh the preview. */
        setHelpers(helpers) {
            if (this.destroyed)
                return;
            this.helpers = { ...helpers };
            this.renderTokens();
            void this.render();
        }
        setData(data) {
            if (this.destroyed)
                return;
            this.validateData(data);
            this.dataRequest?.abort();
            this.setLoading(this.sourceField, false);
            this.activeSource.data = data;
            this.renderTokens();
            void this.render();
        }
        /** Select a data source, loading its content once when omitted from the entry. */
        async setSource(id) {
            if (this.destroyed)
                return;
            const source = this.sources.find(source => source.id === id);
            if (!source)
                throw new TypeError(`Unknown Editor source: ${id}`);
            this.dataRequest?.abort();
            const request = this.dataRequest = new AbortController();
            try {
                if (source.data === undefined) {
                    if (!this.options.loadData)
                        throw new TypeError('Provide data or an Editor loadData callback.');
                    this.setLoading(this.sourceField, true);
                    const data = await this.options.loadData(id, request.signal);
                    if (request.signal.aborted || this.destroyed)
                        return;
                    this.validateData(data);
                    source.data = data;
                }
                if (request.signal.aborted || this.destroyed)
                    return;
                this.validateData(source.data);
                const changed = this.activeSource.id !== id;
                this.activeSource = source;
                this.selector.value = id;
                this.sourceField?.tomSelect?.setValue(id, true);
                this.renderTokens();
                if (this.engine)
                    void this.render();
                if (changed)
                    this.options.onSourceChange?.(id);
            }
            catch (reason) {
                if (request.signal.aborted || this.destroyed)
                    return;
                this.sourceField?.tomSelect?.setValue(this.activeSource.id, true);
                this.selector.value = this.activeSource.id;
                this.showLoadError(reason);
                throw reason;
            }
            finally {
                if (this.dataRequest === request)
                    this.setLoading(this.sourceField, false);
            }
        }
        /** Switch templates at the start of the document, retaining each template's local edits and undo history. */
        async selectTemplate(id) {
            if (this.destroyed)
                return;
            const template = this.templates.find(template => template.id === id);
            if (!template)
                throw new TypeError(`Unknown Editor template: ${id}`);
            this.templateRequest?.abort();
            const request = this.templateRequest = new AbortController();
            try {
                if (template.template === undefined) {
                    if (!this.options.loadTemplate)
                        throw new TypeError('Provide template content or an Editor loadTemplate callback.');
                    this.setLoading(this.templateField, true);
                    const content = await this.options.loadTemplate(id, request.signal);
                    if (request.signal.aborted || this.destroyed)
                        return;
                    const text = Array.isArray(content) && this.spreadsheetView ? JSON.stringify(content) : content;
                    if (typeof text !== 'string')
                        throw new TypeError('Editor template content must be a string (or spreadsheet columns).');
                    if (this.spreadsheetView)
                        parseColumns(text);
                    if (template.template === undefined)
                        template.template = text;
                }
                if (request.signal.aborted || this.destroyed)
                    return;
                if (this.spreadsheetView)
                    parseColumns(template.template);
                const changed = this.activeTemplate.id !== id;
                if (changed)
                    this.drafts.set(this.activeTemplate.id, { snapshot: this.snapshot(), undo: this.undoStack, redo: this.redoStack });
                this.activeTemplate = template;
                this.templateSelector.value = id;
                this.templateField?.tomSelect?.setValue(id, true);
                if (changed || this.source.value !== template.template) {
                    const draft = this.drafts.get(id);
                    this.undoStack = draft?.undo ?? [];
                    this.redoStack = draft?.redo ?? [];
                    this.pendingInput = this.composition = this.lastTyping = undefined;
                    this.source.value = draft?.snapshot.value ?? template.template;
                    if (this.spreadsheetView)
                        this.spreadsheetView.setColumns(parseColumns(this.source.value));
                    this.source.setSelectionRange(0, 0);
                    this.source.scrollTop = 0;
                    this.source.scrollLeft = 0;
                    this.currentSnapshot = this.snapshot();
                    this.changed();
                }
                if (changed)
                    this.options.onTemplateChange?.(id);
            }
            catch (reason) {
                if (request.signal.aborted || this.destroyed)
                    return;
                this.templateField?.tomSelect?.setValue(this.activeTemplate.id, true);
                this.templateSelector.value = this.activeTemplate.id;
                this.showLoadError(reason);
                throw reason;
            }
            finally {
                if (this.templateRequest === request)
                    this.setLoading(this.templateField, false);
            }
        }
        addSelectOptions(select, entries, selected) {
            for (const entry of entries)
                select.add(new Option(entry.label, entry.id));
            select.value = selected;
        }
        async initializeSelectors() {
            const setup = async (kind) => {
                const select = kind === 'template' ? this.templateSelector : this.selector;
                if (!select.isConnected || this.destroyed)
                    return;
                const custom = (kind === 'template' ? this.options.templateSelect : this.options.sourceSelect) || {};
                const loader = kind === 'template' ? this.options.loadTemplates : this.options.loadSources;
                const entries = kind === 'template' ? this.templates : this.sources;
                const field = TomSelectField.init(select, { settings: {
                        preload: !!loader, ...custom,
                        valueField: 'id', labelField: 'label', searchField: custom.searchField ?? ['label'], maxItems: 1, create: false,
                        options: entries, dropdownParent: 'body',
                        ...(loader ? { load: (query, callback) => {
                                this.listRequests.get(kind)?.abort();
                                const request = new AbortController();
                                this.listRequests.set(kind, request);
                                Promise.resolve().then(() => loader(query, request.signal)).then(results => {
                                    if (request.signal.aborted || this.destroyed) {
                                        callback();
                                        return;
                                    }
                                    if (!Array.isArray(results) || results.some(entry => !entry || typeof entry.id !== 'string' || !entry.id || blockedKeys.has(entry.id) || typeof entry.label !== 'string'))
                                        throw new TypeError('Editor list entries require an id and label.');
                                    for (const entry of results) {
                                        // Retain cached content and local edits when a search returns an existing ID.
                                        if (!entries.some(existing => existing.id === entry.id))
                                            entries.push({ ...entry, ...('columns' in entry && entry.columns ? { template: JSON.stringify(entry.columns) } : {}) });
                                    }
                                    callback(results);
                                }).catch(reason => {
                                    callback();
                                    if (!request.signal.aborted && !this.destroyed)
                                        this.showLoadError(reason);
                                });
                            } } : {})
                    } });
                if (kind === 'template')
                    this.templateField = field;
                else
                    this.sourceField = field;
                await field.ready;
                if (this.destroyed) {
                    field.destroy();
                    return;
                }
                field.tomSelect.dropdown.classList.add('editor-select-dropdown');
                field.tomSelect.control_input.setAttribute('aria-label', kind === 'template' ? 'Template' : 'Token data source');
            };
            await Promise.all([setup('template'), setup('source')]);
        }
        setLoading(field, loading) {
            field?.tomSelect?.wrapper.setAttribute('aria-busy', String(loading));
            field?.tomSelect?.wrapper.classList.toggle('loading', loading);
        }
        showLoadError(reason) {
            const error = reason instanceof Error ? reason : new Error(String(reason));
            this.error.textContent = error.message;
            this.error.hidden = false;
            this.status.textContent = 'Could not load selection';
            this.options.onError?.(error);
        }
        /** Find the expression around the selection, ignoring braces inside quoted arguments. */
        expressionContext() {
            const input = this.editingSource();
            const source = input.value, selection = input.selectionStart;
            let opening, start = -1;
            const pattern = /\{\{\{?/g;
            while ((opening = pattern.exec(source)) && opening.index < selection)
                start = opening.index + opening[0].length;
            if (start < 0 || /^[!/>]/.test(source.slice(start).trimStart()))
                return;
            let quote = '', bracket = false;
            for (let index = start; index < source.length; index++) {
                const character = source[index];
                if (quote) {
                    if (character === '\\')
                        index++;
                    else if (character === quote)
                        quote = '';
                }
                else if (bracket) {
                    if (character === ']')
                        bracket = false;
                }
                else if (character === '"' || character === "'")
                    quote = character;
                else if (character === '[')
                    bracket = true;
                else if (source.startsWith('}}', index)) {
                    if (selection >= start && input.selectionEnd <= index)
                        return { start, end: index };
                    return;
                }
            }
        }
        /** Replace an argument under the pointer, or add a space-delimited argument. */
        argumentInsertion(value, context) {
            const input = this.editingSource();
            const source = input.value;
            let start = input.selectionStart, end = input.selectionEnd;
            const body = source.slice(context.start, context.end);
            const operands = [...body.matchAll(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|(?:\[[^\]]*\]|[^\s()\[\]])+/g)];
            const first = operands[0];
            const helper = first && (Object.prototype.hasOwnProperty.call(this.helpers, first[0]) || first[0].startsWith('#') || operands.length > 1);
            if (helper && start <= context.start + first.index + first[0].length) {
                start = end = context.start + first.index + first[0].length;
            }
            else if (start === end) {
                const operand = operands.find(operand => start >= context.start + operand.index && start <= context.start + operand.index + operand[0].length);
                if (operand) {
                    start = context.start + operand.index;
                    end = start + operand[0].length;
                }
            }
            const before = start > context.start && !/[\s(]/.test(source[start - 1]) ? ' ' : '';
            const after = end < context.end && !/[\s)]/.test(source[end]) ? ' ' : '';
            return { value: before + value + after, start, end };
        }
        insertToken(path) {
            if (this.destroyed || this.source.readOnly)
                return;
            const input = this.editingSource();
            const parts = typeof path === 'string' ? path.split('.') : path;
            if (!parts.length || parts.some(key => blockedKeys.has(key)))
                throw new TypeError('Invalid token path.');
            const token = this.expression(parts), context = this.expressionContext();
            let insertion = { value: token, start: input.selectionStart, end: input.selectionEnd };
            if (context) {
                const pathExpression = token.slice(2, -2);
                insertion = this.argumentInsertion(pathExpression.startsWith('lookup ') ? `(${pathExpression})` : pathExpression, context);
            }
            const before = this.snapshot();
            input.focus({ preventScroll: true });
            input.setRangeText(insertion.value, insertion.start, insertion.end, 'end');
            if (this.spreadsheetView)
                this.source.value = JSON.stringify(this.spreadsheetView.getColumns());
            this.recordEdit(before);
            this.changed();
        }
        /** Insert a configured helper and leave the caret in its argument slot. */
        insertHelper(name) {
            if (this.destroyed || this.source.readOnly)
                return;
            const input = this.editingSource();
            if (!/^[A-Za-z_$][\w$-]*$/.test(name) || !Object.prototype.hasOwnProperty.call(this.helpers, name) || typeof this.helpers[name] !== 'function')
                throw new TypeError('Unknown or invalid Editor helper.');
            const context = this.expressionContext();
            const insertion = context ? this.argumentInsertion(`(${name} )`, context) : {
                value: `{{${name} }}`, start: input.selectionStart, end: input.selectionEnd
            };
            const before = this.snapshot();
            input.focus({ preventScroll: true });
            input.setRangeText(insertion.value, insertion.start, insertion.end, 'end');
            const slot = insertion.start + insertion.value.indexOf(name) + name.length + 1;
            input.setSelectionRange(slot, slot);
            if (this.spreadsheetView)
                this.source.value = JSON.stringify(this.spreadsheetView.getColumns());
            this.recordEdit(before);
            this.changed();
        }
        async render() {
            clearTimeout(this.timer);
            const version = ++this.version;
            try {
                await this.ready;
            }
            catch {
                return this.html;
            }
            return this.destroyed || version !== this.version ? this.html : this.renderNow();
        }
        destroy() {
            if (this.destroyed)
                return;
            this.destroyed = true;
            this.version++;
            this._stopDragScroll();
            this.templateRequest?.abort();
            this.dataRequest?.abort();
            this.listRequests.forEach(request => request.abort());
            this.listRequests.clear();
            this.spreadsheetView?.destroy();
            this.el.classList.remove('editor-spreadsheet');
            this.templateField?.destroy();
            this.sourceField?.destroy();
            this.drafts.clear();
            this.undoStack = [];
            this.redoStack = [];
            this.pendingInput = this.composition = this.lastTyping = undefined;
            clearTimeout(this.timer);
            this.controller.abort();
            this.resizeObserver?.disconnect();
            this.el.replaceChildren(...this.originalNodes);
            if (!this.hadClass)
                this.el.classList.remove('editor');
            Editor.instances.delete(this.el);
        }
    }

    /** Bind public commands without taking ownership of the Toolbar instance. */
    function bindEditorToolbar(host, toolbar, execute, enabled) {
        // Resolve the toolbar's element.
        const element = toolbar instanceof HTMLElement ? toolbar : toolbar.el;
        // Remember authored states for disconnection.
        const controls = Array.from(element.querySelectorAll("[data-editor-command]"));
        // Preserve attributes owned by this binding.
        const original = controls.map(control => ({ control, disabled: control.hasAttribute("disabled") }));
        // Scope all listeners to this connection.
        const controller = new AbortController();
        // Keep command availability synchronized.
        const update = () => {
            // Refresh each authored control.
            for (const item of original)
                // Respect application-disabled controls.
                item.control.toggleAttribute("disabled", item.disabled || !enabled(item.control.dataset.editorCommand || ""));
        };
        // Route button and select interactions.
        const handle = (event) => {
            // Locate the command control.
            const control = event.target.closest("[data-editor-command]");
            // Distinguish native clicks, custom button events, and select changes.
            const valid = control && element.contains(control) && !control.hasAttribute("disabled") &&
                (event.type === "buttonaction" || (event.type === "change" && control instanceof HTMLSelectElement) ||
                    (event.type === "click" && control.tagName !== "CRAZY-BUTTON" && !(control instanceof HTMLSelectElement)));
            // Execute supported controls once.
            if (valid) {
                // Prevent navigation or form submission.
                event.preventDefault();
                // Invoke the component's public command dispatcher.
                execute(control.dataset.editorCommand || "", control instanceof HTMLSelectElement ? control.value : control.dataset.editorValue || "");
                // Refresh button availability after the command.
                update();
            }
        };
        // Subscribe to each supported interaction.
        for (const name of ["click", "change", "buttonaction"])
            // Register the delegated listener.
            element.addEventListener(name, handle, { signal: controller.signal });
        // React to editing and selection changes.
        host.addEventListener("editorstatechange", update, { signal: controller.signal });
        // Initialize command availability.
        update();
        // Prepare the disconnect operation.
        const result = () => {
            // Remove the connection's listeners.
            controller.abort();
            // Restore authored control states.
            for (const item of original)
                // Restore the original disabled attribute.
                item.control.toggleAttribute("disabled", item.disabled);
        };
        // Return result.
        return result;
    }

    /** Bounded, detached history for serializable editor documents. */
    class EditorHistory {
        _limit;
        _entries = [];
        _index = -1;
        constructor(initial, _limit = 101) {
            this._limit = _limit;
            // Keep a detached initial state.
            this.commit(initial);
        }
        get canUndo() {
            // Prepare result.
            const result = this._index > 0;
            // Return result.
            return result;
        }
        get canRedo() {
            // Prepare result.
            const result = this._index < this._entries.length - 1;
            // Return result.
            return result;
        }
        commit(value) {
            // Ignore duplicate document states.
            if (JSON.stringify(value) !== JSON.stringify(this._entries[this._index])) {
                // Discard the redo branch.
                this._entries.splice(this._index + 1);
                // Store a detached snapshot.
                this._entries.push(structuredClone(value));
                // Enforce the history bound.
                if (this._entries.length > this._limit)
                    // Release the oldest state.
                    this._entries.shift();
                // Select the newest state.
                this._index = this._entries.length - 1;
            }
        }
        /** Update selection metadata without creating a document edit. */
        replaceCurrent(value) {
            // Replace the current detached snapshot in place.
            this._entries[this._index] = structuredClone(value);
        }
        undo() {
            // Prepare result.
            let result;
            // Restore the previous snapshot when available.
            if (this.canUndo) {
                // Move the cursor.
                this._index--;
                // Copy the selected snapshot.
                result = structuredClone(this._entries[this._index]);
            }
            // Return result.
            return result;
        }
        redo() {
            // Prepare result.
            let result;
            // Restore the next snapshot when available.
            if (this.canRedo) {
                // Move the cursor.
                this._index++;
                // Copy the selected snapshot.
                result = structuredClone(this._entries[this._index]);
            }
            // Return result.
            return result;
        }
    }

    /** Editable source text with a Prism presentation layer and native selection. */
    /** Code editor. Source is highlighted as text and is never executed. */
    class ScriptEditor extends Component {
        ready;
        textarea;
        _pre;
        _code;
        _gutter;
        _status;
        _prism;
        _history;
        _originalNodes;
        _addedClass;
        _controller = new AbortController();
        _disconnect = null;
        _destroyed = false;
        _composing = false;
        constructor(el, options = {}) {
            // Initialize component ownership.
            super(el, options, ScriptEditor);
            // Resolve authored source and explicit options.
            this.options = { ...ScriptEditor.defaults, value: el.querySelector("textarea, code")?.textContent || "", language: el.dataset.language || "javascript", ...options };
            // Clamp indentation to a usable width.
            this.options.tabSize = Math.max(1, Math.min(8, Math.trunc(this.options.tabSize) || 4));
            // Preserve authored content.
            this._originalNodes = Array.from(el.childNodes);
            // Track the component-owned class.
            this._addedClass = !el.classList.contains("script-editor");
            // Apply the component root.
            el.classList.add("script-editor");
            // Register the instance.
            el["M_ScriptEditor"] = this;
            // Create line numbers.
            this._gutter = document.createElement("pre");
            // Mark decorative line numbers.
            this._gutter.setAttribute("aria-hidden", "true");
            // Style the gutter.
            this._gutter.className = "script-editor-gutter";
            // Create the editing viewport.
            const viewport = document.createElement("div");
            // Style the viewport.
            viewport.className = "script-editor-viewport";
            // Create the highlighting layer.
            this._pre = document.createElement("pre");
            // Hide decorative highlighting from assistive technology.
            this._pre.setAttribute("aria-hidden", "true");
            // Style the highlighting layer.
            this._pre.className = "script-editor-highlight";
            // Create the highlighted source container.
            this._code = document.createElement("code");
            // Attach the source container.
            this._pre.append(this._code);
            // Create the native editing control.
            this.textarea = document.createElement("textarea");
            // Style the editing control.
            this.textarea.className = "script-editor-input";
            // Name the editor accessibly.
            this.textarea.setAttribute("aria-label", this.options.label);
            // Explain keyboard escape from indentation mode.
            this.textarea.title = "Tab indents. Press Escape, then Tab to leave the editor.";
            // Keep long source lines horizontally scrollable.
            this.textarea.wrap = "off";
            // Disable prose correction for source code.
            this.textarea.spellcheck = false;
            // Disable autocapitalization.
            this.textarea.setAttribute("autocapitalize", "off");
            // Load the initial source.
            this.textarea.value = this.options.value.replace(/\r\n?/g, "\n");
            // Apply read-only mode.
            this.textarea.readOnly = this.options.readOnly;
            // Layer native editing over the decorative source.
            viewport.append(this._pre, this.textarea);
            // Create a visible cursor/language readout.
            this._status = document.createElement("div");
            // Style the readout without announcing every keystroke.
            this._status.className = "script-editor-status";
            // Install the editor structure.
            el.replaceChildren(this._gutter, viewport, this._status);
            // Initialize undo history.
            this._history = new EditorHistory(this._snapshot());
            // Subscribe to text edits.
            this.textarea.addEventListener("input", this._onInput, { signal: this._controller.signal });
            // Subscribe to keyboard commands.
            this.textarea.addEventListener("keydown", this._onKeydown, { signal: this._controller.signal });
            // Synchronize scrolling without rerendering source.
            this.textarea.addEventListener("scroll", this._syncScroll, { signal: this._controller.signal });
            // Update cursor state after selection changes.
            this.textarea.addEventListener("select", this._onSelection, { signal: this._controller.signal });
            // Update cursor state after pointer interactions.
            this.textarea.addEventListener("click", this._onSelection, { signal: this._controller.signal });
            // Update cursor state after arrow keys.
            this.textarea.addEventListener("keyup", this._onSelection, { signal: this._controller.signal });
            // Preserve IME composition as one history operation.
            this.textarea.addEventListener("compositionstart", this._onCompositionStart, { signal: this._controller.signal });
            // Commit the completed composition.
            this.textarea.addEventListener("compositionend", this._onCompositionEnd, { signal: this._controller.signal });
            // Route native undo requests through the same history.
            this.textarea.addEventListener("beforeinput", this._onBeforeInput, { signal: this._controller.signal });
            // Render readable plain text immediately.
            this._render();
            // Load Prism only when an editor is created.
            this.ready = this._loadPrism();
        }
        static get defaults() {
            // Prepare result.
            const result = { value: "", language: "javascript", label: "Script editor", readOnly: false, tabSize: 4, lineNumbers: true, onChange: null };
            // Return result.
            return result;
        }
        static init(els, options = {}) {
            // Prepare result.
            const result = super.init(els, options, ScriptEditor);
            // Return result.
            return result;
        }
        static getInstance(el) {
            // Prepare result.
            const result = el["M_ScriptEditor"];
            // Return result.
            return result;
        }
        getValue() {
            // Prepare result.
            const result = this.textarea.value;
            // Return result.
            return result;
        }
        /** Programmatic loads remain available in read-only mode and are undoable. */
        setValue(value) {
            // Update a live editor only.
            if (!this._destroyed) {
                // Preserve the pre-edit selection for undo.
                this._history.replaceCurrent(this._snapshot());
                // Normalize platform line endings.
                this.textarea.value = String(value).replace(/\r\n?/g, "\n");
                // Record the replacement.
                this._commit();
            }
        }
        getSelection() {
            // Prepare result.
            const result = { start: this.textarea.selectionStart, end: this.textarea.selectionEnd };
            // Return result.
            return result;
        }
        setSelection(start, end = start) {
            // Update a live control only.
            if (!this._destroyed) {
                // Focus without moving the page.
                this.textarea.focus({ preventScroll: true });
                // Apply native clamping and selection behavior.
                this.textarea.setSelectionRange(start, end);
                // Update cursor state.
                this._onSelection();
            }
        }
        replaceSelection(text) {
            // Respect read-only mode.
            if (!this._destroyed && !this.options.readOnly) {
                // Preserve the pre-edit selection for undo.
                this._history.replaceCurrent(this._snapshot());
                // Replace the native selection.
                this.textarea.setRangeText(text, this.textarea.selectionStart, this.textarea.selectionEnd, "end");
                // Record the change.
                this._commit();
                // Return focus to the source.
                this.focus();
            }
        }
        /** Indent or outdent all selected lines, preserving their selection. */
        indent(outdent = false) {
            // Respect read-only mode.
            if (!this._destroyed && !this.options.readOnly) {
                // Preserve the pre-edit selection for undo.
                this._history.replaceCurrent(this._snapshot());
                // Read the current selection.
                const { start, end } = this.getSelection();
                // Find the first selected line.
                const from = this.getValue().slice(0, start).lastIndexOf("\n") + 1;
                // Exclude a following line selected only at column zero.
                const to = end > start && this.getValue()[end - 1] === "\n" ? end - 1 : end;
                // Build transformed lines.
                const lines = this.getValue().slice(from, to).split("\n");
                // Prepare indentation text.
                const pad = " ".repeat(this.options.tabSize);
                // Track the first-line selection offset.
                let firstDelta = 0;
                // Transform each line independently.
                const replacement = lines.map((line, index) => {
                    // Prepare result.
                    let result = pad + line;
                    // Remove one indentation level when requested.
                    if (outdent)
                        // Accept either a tab or up to tabSize spaces.
                        result = line.replace(new RegExp(`^(\\t| {1,${this.options.tabSize}})`), "");
                    // Track the caret's first-line displacement.
                    if (index === 0)
                        // Save the signed character difference.
                        firstDelta = result.length - line.length;
                    // Return result.
                    return result;
                }).join("\n");
                // Apply the transformed text.
                this.textarea.setRangeText(replacement, from, to, "preserve");
                // Preserve the user's selection within transformed lines.
                this.textarea.setSelectionRange(Math.max(from, start + firstDelta), Math.max(from, end + replacement.length - (to - from)));
                // Record the change.
                this._commit();
                // Restore editing focus.
                this.focus();
            }
        }
        undo() {
            // Respect editor lifecycle and read-only mode.
            if (!this._destroyed && !this.options.readOnly)
                // Restore the preceding snapshot.
                this._restore(this._history.undo());
        }
        redo() {
            // Respect editor lifecycle and read-only mode.
            if (!this._destroyed && !this.options.readOnly)
                // Restore the following snapshot.
                this._restore(this._history.redo());
        }
        /** Additional grammars must be loaded by the application before this call. */
        setLanguage(language) {
            // Update a live editor only.
            if (!this._destroyed) {
                // Store the requested grammar identifier.
                this.options.language = language.toLowerCase();
                // Highlight with the current grammar or readable plain text.
                this._render();
            }
        }
        setReadOnly(value) {
            // Update a live editor only.
            if (!this._destroyed) {
                // Store interaction mode.
                this.options.readOnly = value;
                // Apply native read-only behavior.
                this.textarea.readOnly = value;
                // Refresh command state.
                this._onSelection();
            }
        }
        focus() {
            // Focus a live control only.
            if (!this._destroyed)
                // Preserve the page's scroll position.
                this.textarea.focus({ preventScroll: true });
        }
        canExecute(command) {
            // Prepare result.
            const result = !this._destroyed && !this.options.readOnly &&
                ({ undo: this._history.canUndo, redo: this._history.canRedo, indent: true, outdent: true }[command] ?? false);
            // Return result.
            return result;
        }
        execute(command) {
            // Define the public toolbar command set.
            const commands = { undo: () => this.undo(), redo: () => this.redo(), indent: () => this.indent(), outdent: () => this.indent(true) };
            // Execute supported commands only.
            if (this.canExecute(command))
                // Invoke the selected method.
                commands[command]();
        }
        connectToolbar(toolbar) {
            // Prepare result.
            let result = () => { };
            // Bind a live editor only.
            if (!this._destroyed) {
                // Disconnect any previous toolbar.
                this._disconnect?.();
                // Bind commands and history availability.
                result = bindEditorToolbar(this.el, toolbar, command => this.execute(command), command => this.canExecute(command));
                // Retain cleanup for destruction.
                this._disconnect = result;
            }
            // Return result.
            return result;
        }
        destroy() {
            // Restore the authored element once.
            if (!this._destroyed) {
                // Prevent pending asynchronous rendering.
                this._destroyed = true;
                // Remove all control listeners.
                this._controller.abort();
                // Release external toolbar listeners.
                this._disconnect?.();
                // Restore authored nodes.
                this.el.replaceChildren(...this._originalNodes);
                // Remove the component-owned class.
                if (this._addedClass)
                    // Preserve classes supplied by the application.
                    this.el.classList.remove("script-editor");
                // Remove temporary composition state.
                this.el.classList.remove("is-composing");
                // Release the instance reference.
                delete this.el["M_ScriptEditor"];
            }
        }
        async _loadPrism() {
            // Load the optional peer using the shared framework loader.
            this._prism = await loadPeer({ specifier: "prismjs", globalName: "Prism", feature: "ScriptEditor", cdnHint: '<script src="prism.js" data-manual></script>' }, async () => {
                // Prepare the manual-highlighting global before Prism loads.
                const scope = window;
                // Prepare result.
                let result;
                // Track ownership of the loader configuration.
                const created = !scope.Prism;
                // Disable Prism's whole-document automatic scan.
                if (created)
                    // Create only the loader configuration.
                    scope.Prism = { manual: true };
                // Remove an unfulfilled configuration before the global fallback.
                try {
                    // Import the installed optional peer.
                    result = await import('prismjs');
                }
                catch (error) {
                    // Remove only the configuration created by this loader.
                    if (created)
                        // Prevent a configuration object from masquerading as Prism.
                        delete scope.Prism;
                    // Let the shared loader report the missing dependency.
                    throw error;
                }
                // Return result.
                return result;
            });
            // Avoid rendering into a destroyed or reinitialized host.
            if (!this._destroyed)
                // Apply the now-available highlighting.
                this._render();
        }
        _snapshot() {
            // Prepare result.
            const result = { value: this.getValue(), ...this.getSelection() };
            // Return result.
            return result;
        }
        _commit() {
            // Record a new undo step.
            this._history.commit(this._snapshot());
            // Redraw the decorative source.
            this._render();
            // Announce the changed value.
            this._emitChange();
        }
        _restore(snapshot) {
            // Apply available history only.
            if (snapshot) {
                // Restore source text.
                this.textarea.value = snapshot.value;
                // Restore the associated selection.
                this.setSelection(snapshot.start, snapshot.end);
                // Refresh highlighting and command state.
                this._render();
                // Notify consumers without creating another history entry.
                this._emitChange();
            }
        }
        _emitChange() {
            // Keep options aligned with the current document.
            this.options.value = this.getValue();
            // Dispatch the public change event.
            this.el.dispatchEvent(new CustomEvent("scriptchange", { bubbles: true, detail: { value: this.getValue(), language: this.options.language } }));
            // Notify the optional callback.
            this.options.onChange?.(this.getValue());
        }
        _render() {
            // Normalize common grammar aliases.
            const aliases = { js: "javascript", html: "markup", xml: "markup", ts: "typescript", text: "plain" };
            // Resolve the requested grammar.
            const language = aliases[this.options.language] || this.options.language;
            // Read a loaded Prism grammar.
            const grammar = this._prism?.languages?.[language];
            // Preserve the final empty line in the decorative layer.
            const value = this.getValue() + "\n";
            // Use Prism's escaped output only for known grammars.
            if (grammar)
                // Render highlighted source without evaluating it.
                this._code.innerHTML = this._prism.highlight(value, grammar, language);
            else
                // Keep unsupported languages safely readable.
                this._code.textContent = value;
            // Render matching line numbers.
            this._gutter.textContent = this.getValue().split("\n").map((_, index) => String(index + 1)).join("\n");
            // Apply optional gutter visibility.
            this._gutter.hidden = !this.options.lineNumbers;
            // Match tab widths in both rendering layers.
            this.textarea.style.tabSize = String(this.options.tabSize);
            // Match highlighted tab width.
            this._pre.style.tabSize = String(this.options.tabSize);
            // Synchronize scrolling after source size changes.
            this._syncScroll();
            // Update cursor and toolbar state.
            this._onSelection();
        }
        _onSelection = () => {
            // Read text before the caret.
            const before = this.getValue().slice(0, this.textarea.selectionStart).split("\n");
            // Show the current language and cursor location.
            this._status.textContent = `${this.options.language} · Ln ${before.length}, Col ${before[before.length - 1].length + 1}${this.options.readOnly ? " · Read only" : ""}`;
            // Refresh connected toolbar controls.
            this.el.dispatchEvent(new CustomEvent("editorstatechange"));
        };
        _syncScroll = () => {
            // Align the highlighted vertical viewport.
            this._pre.scrollTop = this.textarea.scrollTop;
            // Align the highlighted horizontal viewport.
            this._pre.scrollLeft = this.textarea.scrollLeft;
            // Align the line-number viewport.
            this._gutter.scrollTop = this.textarea.scrollTop;
        };
        _onInput = () => {
            // Commit completed input only.
            if (!this._composing)
                // Store the new source.
                this._commit();
        };
        _onCompositionStart = () => {
            // Defer history until the composition finishes.
            this._composing = true;
            // Show native composition text.
            this.el.classList.add("is-composing");
        };
        _onCompositionEnd = () => {
            // Resume normal history recording.
            this._composing = false;
            // Restore syntax highlighting.
            this.el.classList.remove("is-composing");
            // Record the composed text.
            this._commit();
        };
        _onBeforeInput = (event) => {
            // Route browser undo gestures through component history.
            if (event.inputType === "historyUndo" || event.inputType === "historyRedo") {
                // Prevent divergent native history.
                event.preventDefault();
                // Execute the corresponding public method.
                this.execute(event.inputType === "historyUndo" ? "undo" : "redo");
            }
            else if (!this._composing) {
                // Preserve the native selection before ordinary edits.
                this._history.replaceCurrent(this._snapshot());
            }
        };
        _escapeTab = false;
        _onKeydown = (event) => {
            // Leave IME candidate selection untouched.
            if (!event.isComposing && !this._composing) {
                // Allow the next Tab to leave the editor.
                if (event.key === "Escape")
                    // Arm the keyboard escape path.
                    this._escapeTab = true;
                else if (event.key === "Tab" && this._escapeTab)
                    // Restore indentation for later keypresses.
                    this._escapeTab = false;
                else if (!this.options.readOnly) {
                    // Handle platform undo and redo shortcuts.
                    if ((event.ctrlKey || event.metaKey) && ["z", "y"].includes(event.key.toLowerCase())) {
                        // Prevent the textarea's independent history.
                        event.preventDefault();
                        // Execute the requested history operation.
                        this.execute(event.shiftKey || event.key.toLowerCase() === "y" ? "redo" : "undo");
                    }
                    else if (event.key === "Tab") {
                        // Use Tab for code indentation.
                        event.preventDefault();
                        // Indent or outdent the current lines.
                        this.indent(event.shiftKey);
                    }
                    else if (event.key === "Enter") {
                        // Preserve leading whitespace on a new line.
                        event.preventDefault();
                        // Read the line prefix before the selection.
                        const prefix = this.getValue().slice(0, this.textarea.selectionStart).split("\n").pop() || "";
                        // Insert a new line with matching indentation.
                        this.replaceSelection("\n" + (prefix.match(/^[\t ]*/) || [""])[0]);
                    }
                }
            }
        };
    }

    /** Create editor UI without interpreting document content as HTML. */
    function editorElement(tag, className = "", text = "") {
        // Prepare result.
        const result = document.createElement(tag);
        // Set the component class.
        result.className = className;
        // Insert literal text only.
        result.textContent = text;
        // Return result.
        return result;
    }
    /** Monotonic identifiers do not require a secure browsing context. */
    let sequence = 0;
    function editorId(prefix) {
        // Advance the shared sequence.
        sequence++;
        // Prepare result.
        const result = `${prefix}-${Date.now().toString(36)}-${sequence}`;
        // Return result.
        return result;
    }

    /** Structured screenplay writing, independent of the application's toolbar. */
    /** Supported block types, in keyboard cycling order. */
    const TYPES = ["scene", "action", "character", "dialogue", "parenthetical", "transition"];
    class ScreenplayEditor extends Component {
        _document;
        _history;
        _activeId;
        _originalNodes;
        _addedClass;
        _controller = new AbortController();
        _resize;
        _resizeFrame = 0;
        _width = 0;
        _disconnect = null;
        _destroyed = false;
        _composing = false;
        _focusedTitle = false;
        _paper;
        _pages;
        _draggedBlock = "";
        _dropIndex = -1;
        _title;
        _cursor = null;
        constructor(el, options = {}) {
            // Initialize component ownership.
            super(el, options, ScreenplayEditor);
            // Resolve component options.
            this.options = { ...ScreenplayEditor.defaults, ...options };
            // Validate preview sizing before modifying the host.
            this._validateZoom(this.options.zoom);
            // Validate and detach the initial document.
            this._document = this._normalize(this.options.document);
            // Initialize bounded history.
            this._history = new EditorHistory(this._document);
            // Select the first block.
            this._activeId = this._document.blocks[0].id;
            // Preserve authored content.
            this._originalNodes = Array.from(el.childNodes);
            // Track class ownership.
            this._addedClass = !el.classList.contains("screenplay-editor");
            // Apply the component root.
            el.classList.add("screenplay-editor");
            // Register the instance.
            el["M_ScreenplayEditor"] = this;
            // Create the title control.
            this._title = editorElement("input", "screenplay-title");
            // Name the title control accessibly.
            this._title.setAttribute("aria-label", "Screenplay title");
            // Set an empty-title hint.
            this._title.placeholder = "Untitled screenplay";
            // Create the screenplay page.
            this._paper = editorElement("div", "screenplay-paper");
            // Name the document region.
            this._paper.setAttribute("aria-label", this.options.label);
            // Identify the document region.
            this._paper.setAttribute("role", "group");
            // Create the page stack inside the fixed scrollable canvas.
            this._pages = editorElement("div", "screenplay-pages");
            // Keep page content independent of the viewport's dimensions.
            this._paper.append(this._pages);
            // Allow keyboard users to scroll the canvas directly.
            this._paper.tabIndex = 0;
            // Install the component UI.
            el.replaceChildren(this._title, this._paper);
            // Start block sorting from dedicated grips only.
            el.addEventListener("dragstart", this._onDragStart, { signal: this._controller.signal });
            // Preview semantic insertion positions.
            el.addEventListener("dragover", this._onDragOver, { signal: this._controller.signal });
            // Commit a completed block reorder.
            el.addEventListener("drop", this._onDrop, { signal: this._controller.signal });
            // Clear feedback after native cancellation or an external drop.
            el.addEventListener("dragend", this._clearDrag, { signal: this._controller.signal });
            // Clear stale insertion feedback when leaving the canvas.
            el.addEventListener("dragleave", this._onDragLeave, { signal: this._controller.signal });
            // Route text changes.
            el.addEventListener("input", this._onInput, { signal: this._controller.signal });
            // Route native undo gestures through document history.
            el.addEventListener("beforeinput", this._onBeforeInput, { signal: this._controller.signal });
            // Track the active block.
            el.addEventListener("focusin", this._onFocus, { signal: this._controller.signal });
            // Preserve full-block selection when focus moves to an external toolbar.
            el.addEventListener("focusout", this._rememberSelection, { signal: this._controller.signal });
            // Handle screenplay-specific keyboard commands.
            el.addEventListener("keydown", this._onKeydown, { signal: this._controller.signal });
            // Preserve IME entry without rebuilding the active control.
            el.addEventListener("compositionstart", this._onCompositionStart, { signal: this._controller.signal });
            // Commit a completed composition.
            el.addEventListener("compositionend", this._onCompositionEnd, { signal: this._controller.signal });
            // Reflow text when the paper width changes.
            this._resize = new ResizeObserver(this._onResize);
            // Observe the root width.
            this._resize.observe(el);
            // Render the initial document.
            this._render();
            // Track width independently of the page stack's changing height.
            this._width = el.clientWidth;
        }
        static get defaults() {
            // Prepare result.
            const result = { document: { title: "", blocks: [] }, readOnly: false, zoom: "fit-parent", label: "Screenplay", onChange: null };
            // Return result.
            return result;
        }
        static init(els, options = {}) {
            // Prepare result.
            const result = super.init(els, options, ScreenplayEditor);
            // Return result.
            return result;
        }
        static getInstance(el) {
            // Prepare result.
            const result = el["M_ScreenplayEditor"];
            // Return result.
            return result;
        }
        getDocument() {
            // Prepare result.
            const result = structuredClone(this._document);
            // Return result.
            return result;
        }
        /** Validate before replacing; programmatic loads are allowed in read-only mode. */
        setDocument(document) {
            // Load into a live component only.
            if (!this._destroyed) {
                // Validate the entire replacement before mutation.
                const normalized = this._normalize(document);
                // Replace the document.
                this._document = normalized;
                // Select its first block.
                this._activeId = normalized.blocks[0].id;
                // Record the replacement without stealing focus.
                this._commit(true);
            }
        }
        getActiveBlock() {
            // Prepare result.
            const result = structuredClone(this._document.blocks.find(block => block.id === this._activeId) || this._document.blocks[0]);
            // Return result.
            return result;
        }
        insertBlock(type = "action", text = "", afterId = this._activeId) {
            // Prepare result.
            let result = "";
            // Respect read-only mode and validate the requested type.
            if (this._editable() && TYPES.includes(type)) {
                // Resolve the insertion location.
                const index = this._document.blocks.findIndex(block => block.id === afterId);
                // Create a stable block identifier.
                result = editorId("block");
                // Insert the new block after the selected one.
                this._document.blocks.splice(index < 0 ? this._document.blocks.length : index + 1, 0, { id: result, type, text: String(text) });
                // Select the new block.
                this._activeId = result;
                // Record and render the edit.
                this._commit(true);
                // Focus the new block.
                this.focus(result);
            }
            // Return result.
            return result;
        }
        updateBlock(id, patch) {
            // Locate the requested block.
            const block = this._document.blocks.find(item => item.id === id);
            // Apply valid editable updates only.
            if (this._editable() && block && (!patch.type || TYPES.includes(patch.type))) {
                // Apply the block type when supplied.
                if (patch.type)
                    // Store the new screenplay role.
                    block.type = patch.type;
                // Apply text when supplied.
                if (typeof patch.text === "string")
                    // Store literal text without HTML interpretation.
                    block.text = patch.text;
                // Select the updated block.
                this._activeId = id;
                // Record and rerender the document.
                this._commit(true);
            }
        }
        setBlockType(type) {
            // Preserve the active textarea selection across formatting changes.
            const input = document.activeElement instanceof HTMLTextAreaElement && this._paper.contains(document.activeElement) ? document.activeElement : this._input(this._activeId);
            // Capture its selection.
            const selection = document.activeElement === input || this._cursor?.id !== this._activeId ? [Number(input?.dataset.blockStart || 0) + (input?.selectionStart || 0), Number(input?.dataset.blockStart || 0) + (input?.selectionEnd || 0)] : [this._cursor.start, this._cursor.end];
            // Update through the public mutation method.
            this.updateBlock(this._activeId, { type });
            // Restore the editing selection.
            this.focus(this._activeId, selection[0], selection[1]);
        }
        removeBlock(id = this._activeId) {
            // Locate the selected block.
            const index = this._document.blocks.findIndex(block => block.id === id);
            // Remove an editable block only.
            if (this._editable() && index >= 0) {
                // Remove the requested block.
                this._document.blocks.splice(index, 1);
                // Keep an empty document editable.
                if (!this._document.blocks.length)
                    // Insert a blank action block.
                    this._document.blocks.push({ id: editorId("block"), type: "action", text: "" });
                // Select the nearest surviving block.
                this._activeId = this._document.blocks[Math.max(0, index - 1)].id;
                // Record the deletion.
                this._commit(true);
                // Restore editing focus.
                this.focus();
            }
        }
        moveBlock(id, index) {
            // Find the original position.
            const from = this._document.blocks.findIndex(block => block.id === id);
            // Validate the destination.
            const to = Math.max(0, Math.min(this._document.blocks.length - 1, Math.trunc(index)));
            // Move valid editable blocks only.
            if (this._editable() && from >= 0 && Number.isFinite(to) && from !== to) {
                // Remove the block from its old position.
                const [block] = this._document.blocks.splice(from, 1);
                // Insert at the final destination index.
                this._document.blocks.splice(to, 0, block);
                // Keep the moved block active.
                this._activeId = id;
                // Record the reorder.
                this._commit(true);
                // Focus the moved block.
                this.focus();
            }
        }
        toJSON() {
            // Prepare result.
            const result = JSON.stringify(this.getDocument(), null, 2);
            // Return result.
            return result;
        }
        fromJSON(json) {
            // Parse and validate through the document setter.
            this.setDocument(JSON.parse(json));
        }
        /** Export readable plain text; this is not a Fountain or PDF serializer. */
        toText() {
            // Prepare result.
            const result = [this._document.title, ...this._document.blocks.map(block => ["scene", "character", "transition"].includes(block.type) ? block.text.toUpperCase() : block.text)].join("\n\n");
            // Return result.
            return result;
        }
        undo() {
            // Respect read-only mode.
            if (this._editable())
                // Restore the preceding document.
                this._restore(this._history.undo());
        }
        redo() {
            // Respect read-only mode.
            if (this._editable())
                // Restore the following document.
                this._restore(this._history.redo());
        }
        setReadOnly(value) {
            // Update a live editor only.
            if (!this._destroyed) {
                // Store interaction mode.
                this.options.readOnly = value;
                // Apply it to all native controls.
                this._render();
            }
        }
        focus(id = this._activeId, start, end = start) {
            // Locate a live editing control.
            const input = !this._destroyed && this._input(id, start || 0);
            // Focus an existing block.
            if (input) {
                // Select the requested block.
                this._activeId = id;
                // Restore focus without jumping the page.
                input.focus({ preventScroll: true });
                // Restore an explicitly supplied range.
                if (start !== undefined)
                    // Apply the native selection.
                    input.setSelectionRange(start - Number(input.dataset.blockStart), end - Number(input.dataset.blockStart));
                // Reveal a block that has flowed onto another page.
                input.scrollIntoView({ block: "nearest", inline: "nearest" });
                // Refresh toolbar state.
                this._state();
            }
        }
        canExecute(command) {
            // Find the active position.
            const index = this._document.blocks.findIndex(block => block.id === this._activeId);
            // Prepare result.
            const result = this._editable() && ({ undo: this._history.canUndo, redo: this._history.canRedo, type: true, insert: true, remove: true, up: index > 0, down: index < this._document.blocks.length - 1 }[command] ?? false);
            // Return result.
            return result;
        }
        execute(command, value = "action") {
            // Find the active position.
            const index = this._document.blocks.findIndex(block => block.id === this._activeId);
            // Map toolbar commands to public methods.
            const commands = { undo: () => this.undo(), redo: () => this.redo(), type: () => this.setBlockType(value), insert: () => this.insertBlock(value), remove: () => this.removeBlock(), up: () => this.moveBlock(this._activeId, index - 1), down: () => this.moveBlock(this._activeId, index + 1) };
            // Run available commands only.
            if (this.canExecute(command))
                // Invoke the requested method.
                commands[command]();
        }
        connectToolbar(toolbar) {
            // Prepare result.
            let result = () => { };
            // Bind a live editor only.
            if (!this._destroyed) {
                // Release any prior binding.
                this._disconnect?.();
                // Connect the public command API.
                result = bindEditorToolbar(this.el, toolbar, (command, value) => this.execute(command, value), command => this.canExecute(command));
                // Retain the disconnect operation.
                this._disconnect = result;
            }
            // Return result.
            return result;
        }
        destroy() {
            // Restore the host exactly once.
            if (!this._destroyed) {
                // Release any unfinished block drag.
                this._clearDrag();
                // Mark the editor inactive.
                this._destroyed = true;
                // Release delegated listeners.
                this._controller.abort();
                // Stop layout observation.
                this._resize.disconnect();
                // Cancel any deferred responsive preview update.
                cancelAnimationFrame(this._resizeFrame);
                // Release external toolbar listeners.
                this._disconnect?.();
                // Restore authored nodes.
                this.el.replaceChildren(...this._originalNodes);
                // Remove the component-owned class.
                if (this._addedClass)
                    // Preserve application classes.
                    this.el.classList.remove("screenplay-editor");
                // Remove the instance reference.
                delete this.el["M_ScreenplayEditor"];
            }
        }
        _normalize(value) {
            // Prepare result.
            const result = { title: "", blocks: [] };
            // Reject malformed documents before changing state.
            if (!value || typeof value.title !== "string" || !Array.isArray(value.blocks) || value.blocks.some(block => !block || !TYPES.includes(block.type) || typeof block.text !== "string"))
                // Explain the required document shape.
                throw new TypeError("Screenplay documents require a title and blocks with a valid type and text.");
            // Track identifiers already used in this document.
            const ids = new Set();
            // Copy and normalize each block.
            const blocks = value.blocks.map(block => {
                // Prepare result.
                const result = { id: typeof block.id === "string" && block.id && !ids.has(block.id) ? block.id : editorId("block"), type: block.type, text: block.text.replace(/\r\n?/g, "\n") };
                // Reserve the identifier.
                ids.add(result.id);
                // Return result.
                return result;
            });
            // Keep empty documents writable.
            if (!blocks.length)
                // Add the first action block.
                blocks.push({ id: editorId("block"), type: "action", text: "" });
            // Create the detached result.
            Object.assign(result, { title: value.title, blocks });
            // Return result.
            return result;
        }
        _editable() {
            // Prepare result.
            const result = !this._destroyed && !this.options.readOnly;
            // Return result.
            return result;
        }
        /** Change preview size without changing physical screenplay formatting. */
        setZoom(zoom) {
            // Validate before changing the current preview.
            this._validateZoom(zoom);
            // Apply preview changes to live editors only.
            if (!this._destroyed && this.options.zoom !== zoom) {
                // Capture the old preview scale and reading position.
                const previous = Number(this._paper.style.getPropertyValue("--screenplay-page-scale")) || 1;
                // Preserve the approximate position within the writing pages.
                const scroll = { top: this._paper.scrollTop, left: this._paper.scrollLeft };
                // Store the requested fixed zoom or responsive mode.
                this.options.zoom = zoom;
                // Resize previews without rebuilding native text controls.
                this._scalePages();
                // Resolve the relative change in display size.
                const ratio = Number(this._paper.style.getPropertyValue("--screenplay-page-scale")) / previous;
                // Preserve the vertical reading position at the new scale.
                this._paper.scrollTop = scroll.top * ratio;
                // Return to the left edge when fitting the parent width.
                this._paper.scrollLeft = zoom === "fit-parent" ? 0 : scroll.left * ratio;
                // Notify external zoom controls without creating a document edit.
                this.el.dispatchEvent(new CustomEvent("screenplayzoomchange", { bubbles: true, detail: { zoom: this.getZoom() } }));
            }
        }
        getZoom() {
            // Prepare result.
            const result = this.options.zoom;
            // Return result.
            return result;
        }
        _validateZoom(zoom) {
            // Accept responsive sizing or a finite scale from 25% to 200%.
            if (zoom !== "fit-parent" && (typeof zoom !== "number" || !Number.isFinite(zoom) || zoom < 0.25 || zoom > 2))
                // Reject invalid sizes before altering the layout.
                throw new RangeError("Screenplay zoom must be fit-parent or a number from 0.25 to 2.");
        }
        /** Read the number of complete A4 sheets in the writing layout. */
        getPageCount() {
            // Prepare result.
            const result = this._paper.querySelectorAll(".screenplay-page").length;
            // Return result.
            return result;
        }
        _input(id, offset = 0) {
            // Collect the visual continuations of the requested semantic block.
            const inputs = Array.from(this._paper.querySelectorAll("textarea[data-block-id]")).filter(input => input.dataset.blockId === id);
            // Prefer the continuation containing the requested document offset.
            const result = inputs.find(input => Number(input.dataset.blockEnd) > offset) || inputs[inputs.length - 1];
            // Return result.
            return result;
        }
        _render() {
            // Synchronize the title outside the screenplay page count.
            this._title.value = this._document.title;
            // Apply read-only mode to the title.
            this._title.readOnly = this.options.readOnly;
            // Lay out the document on fixed-size writing sheets.
            this._fitText();
            // Synchronize selected block and toolbar availability.
            this._state();
        }
        /** Paginate at the same physical width at every screen size. */
        _fitText() {
            // Preserve the canvas position while rebuilding visual continuations.
            const scroll = { top: this._paper.scrollTop, left: this._paper.scrollLeft };
            // Preserve the current native text selection before replacing page fragments.
            const focused = document.activeElement;
            // Capture offsets in the complete semantic block, not its visual fragment.
            const selection = this._paper.contains(focused) && focused.matches("textarea[data-block-id]") && focused.dataset.blockId === this._activeId ? {
                id: focused.dataset.blockId || "",
                start: Number(focused.dataset.blockStart) + focused.selectionStart,
                end: Number(focused.dataset.blockStart) + focused.selectionEnd,
                direction: focused.selectionDirection,
                page: focused.closest(".screenplay-page")?.getAttribute("aria-label"),
            } : null;
            // Avoid replacing an active IME composition.
            if (!this._composing) {
                // Cancel stale drag feedback before replacing block fragments.
                this._clearDrag();
                // Retain the previous page count for layout notifications.
                const previousCount = this.getPageCount();
                // Create the fixed-size first sheet used for layout measurements.
                const first = this._createPage(1);
                // Install the first writing page.
                this._pages.replaceChildren(first);
                // Track the current sheet's writing area.
                let body = first.querySelector(".screenplay-page-body");
                // Read the physical content height independently of preview scaling.
                const capacity = body.clientHeight || (297 - 50.8) * 96 / 25.4;
                // Measure using the same native wrapping as the visible text fields.
                const measure = editorElement("textarea", "screenplay-block-input screenplay-measure");
                // Hide the transient measurement control from keyboard and accessibility navigation.
                measure.tabIndex = -1;
                // Exclude the measurement field from screen readers.
                measure.setAttribute("aria-hidden", "true");
                // Attach the measurement field at the real page width.
                body.append(measure);
                // Read the fixed screenplay line height.
                const lineHeight = parseFloat(getComputedStyle(measure).lineHeight);
                // Reserve complete lines inside the physical writing area.
                const pageHeight = Math.floor(capacity / lineHeight) * lineHeight;
                // Track used vertical space on the current page.
                let used = 0;
                // Track the preceding role for dialogue spacing.
                let previousType = null;
                // Render each semantic block without changing document data.
                for (const [index, block] of this._document.blocks.entries()) {
                    // Resolve standard screenplay indentation in physical inches.
                    const indent = { scene: [0, 0], action: [0, 0], character: [2, 0], dialogue: [1, 1], parenthetical: [1.5, 1], transition: [0, 0] }[block.type];
                    // Match the native measurement width to this role's writing area.
                    measure.style.width = `calc(100% - ${indent[0] + indent[1]}in)`;
                    // Track the source offset of each visual continuation.
                    let start = 0;
                    // Render one field even for an empty block.
                    let pending = true;
                    // Keep a speech group tight while separating other screenplay elements.
                    let gap = used && !((block.type === "dialogue" || block.type === "parenthetical") && (previousType === "character" || previousType === "parenthetical")) ? lineHeight : 0;
                    // Split unusually long blocks across sheets without inserting document blocks.
                    while (pending) {
                        // Avoid leaving headings or character cues alone at the foot of a page.
                        const reserve = ["scene", "character", "parenthetical"].includes(block.type) && index < this._document.blocks.length - 1 ? lineHeight * 3 : lineHeight;
                        // Start a new page when the next fragment cannot fit.
                        if (used && pageHeight - used - gap < reserve) {
                            // Create the next numbered A4 sheet.
                            const page = this._createPage(this.getPageCount() + 1);
                            // Append it in reading order.
                            this._pages.append(page);
                            // Continue writing in the new page body.
                            body = page.querySelector(".screenplay-page-body");
                            // Reset the used height.
                            used = 0;
                            // Omit leading space on a fresh page.
                            gap = 0;
                        }
                        // Measure the remaining source text.
                        measure.value = block.text.slice(start);
                        // Release the previous measured height.
                        measure.style.height = "0px";
                        // Calculate the usable height for this fragment.
                        const available = pageHeight - used - gap;
                        // Assume the remaining text fits until measured otherwise.
                        let length = block.text.length - start;
                        // Find the largest source prefix that fits this sheet.
                        if (measure.scrollHeight > available) {
                            // Begin the fitting range with a single character.
                            let low = 1;
                            // Bound the search by the remaining text length.
                            let high = length;
                            // Search monotonically by native wrapped height.
                            while (low < high) {
                                // Test the upper midpoint.
                                const middle = Math.ceil((low + high) / 2);
                                // Measure the candidate prefix.
                                measure.value = block.text.slice(start, start + middle);
                                // Keep the prefix when it fits the remaining lines.
                                if (measure.scrollHeight <= available)
                                    // Search the longer half.
                                    low = middle;
                                else
                                    // Search the shorter half.
                                    high = middle - 1;
                            }
                            // Preserve the fitting prefix.
                            length = low;
                            // Prefer a word boundary when the split would cut a word.
                            if (/\S/.test(block.text[start + length - 1] || "") && /\S/.test(block.text[start + length] || "")) {
                                // Find the most recent whitespace in the fitting prefix.
                                const boundary = block.text.slice(start, start + length).search(/\s\S*$/);
                                // Keep long unbroken words splittable when no boundary exists.
                                if (boundary >= 0)
                                    // Include the separator in the previous fragment.
                                    length = boundary + 1;
                            }
                        }
                        // Create the semantic fragment wrapper.
                        const wrapper = editorElement("div", `screenplay-block screenplay-${block.type}`);
                        // Preserve block identity across visual page breaks.
                        wrapper.dataset.blockId = block.id;
                        // Retain the active block's marker after reflow.
                        wrapper.classList.toggle("is-active", block.id === this._activeId);
                        // Set the inter-element spacing outside the text field.
                        wrapper.style.marginTop = `${gap}px`;
                        // Create the native writing control.
                        const input = editorElement("textarea", "screenplay-block-input");
                        // Store the source block identity.
                        input.dataset.blockId = block.id;
                        // Store this fragment's start offset.
                        input.dataset.blockStart = String(start);
                        // Store this fragment's exclusive end offset.
                        input.dataset.blockEnd = String(start + length);
                        // Name the role without consuming screenplay lines with visible labels.
                        input.setAttribute("aria-label", `${block.type === "scene" ? "Scene heading" : block.type} ${index + 1}${start ? " continued" : ""}`);
                        // Use a one-line minimum.
                        input.rows = 1;
                        // Preserve the exact source text in this continuation.
                        input.value = block.text.slice(start, start + length);
                        // Provide an empty-field hint.
                        input.placeholder = block.type === "scene" ? "INT. LOCATION — DAY" : `Write ${block.type}…`;
                        // Apply read-only mode to every continuation.
                        input.readOnly = this.options.readOnly;
                        // Measure the final fragment at its fixed writing width.
                        measure.value = input.value;
                        // Allocate whole lines without overflow into the page margin.
                        const height = Math.min(available, Math.max(lineHeight, measure.scrollHeight));
                        // Set the native field height.
                        input.style.height = `${height}px`;
                        // Create a grip outside the writing area.
                        const handle = editorElement("button", "screenplay-block-handle");
                        // Prevent surrounding form submission.
                        handle.type = "button";
                        // Associate the grip with its complete semantic block.
                        handle.dataset.blockId = block.id;
                        // Enable native dragging only in editable mode.
                        handle.draggable = !this.options.readOnly;
                        // Disable keyboard sorting in read-only mode.
                        handle.disabled = this.options.readOnly;
                        // Describe pointer and keyboard sorting accessibly.
                        handle.setAttribute("aria-label", `Move ${block.type} block ${index + 1}: drag or use arrow keys`);
                        // Add the familiar six-dot Material grip.
                        const icon = editorElement("i", "material-icons", "drag_indicator");
                        // Hide the decorative icon from screen readers.
                        icon.setAttribute("aria-hidden", "true");
                        // Compose the sorting grip.
                        handle.append(icon);
                        // Keep the grip outside the native textarea and its page measurements.
                        wrapper.append(handle, input);
                        // Add it to the current sheet.
                        body.append(wrapper);
                        // Advance the page's occupied height.
                        used += gap + height;
                        // Advance the source range.
                        start += length;
                        // Continue until every source character is displayed.
                        pending = start < block.text.length;
                        // Continuations do not introduce extra paragraph spacing.
                        gap = 0;
                    }
                    // Retain the preceding role for speech spacing.
                    previousType = block.type;
                }
                // Remove the transient measurement control.
                measure.remove();
                // Fit the complete sheets to the available screen width.
                this._scalePages();
                // Keep ordinary typing on the same visible part of the page stack.
                this._paper.scrollTop = scroll.top;
                // Preserve horizontal scrolling at fixed zoom levels.
                this._paper.scrollLeft = scroll.left;
                // Restore the selected source position after pagination.
                if (selection) {
                    // Locate the fragment containing the caret.
                    const input = this._input(selection.id, selection.start);
                    // Restore native focus and selection without scrolling the document.
                    if (input) {
                        // Read the new fragment's source offset.
                        const offset = Number(input.dataset.blockStart);
                        // Focus the new native continuation.
                        input.focus({ preventScroll: true });
                        // Restore the selection within this native field.
                        input.setSelectionRange(selection.start - offset, selection.end - offset, selection.direction);
                        // Keep the caret visible when typing crosses a physical page break.
                        if (input.closest(".screenplay-page")?.getAttribute("aria-label") !== selection.page)
                            // Scroll the outer document instead of clipping the writing sheet.
                            input.scrollIntoView({ block: "nearest", inline: "nearest" });
                    }
                }
                // Notify integrations only when the page count changes.
                if (previousCount !== this.getPageCount())
                    // Expose physical page count independently of document edits.
                    this.el.dispatchEvent(new CustomEvent("screenplaylayoutchange", { bubbles: true, detail: { pages: this.getPageCount() } }));
            }
        }
        _createPage(number) {
            // Prepare the scaled preview frame.
            const result = editorElement("div", "screenplay-page-frame");
            // Create an actual A4 sheet inside the preview frame.
            const page = editorElement("section", "screenplay-page");
            // Name the page accessibly.
            page.setAttribute("aria-label", `Screenplay page ${number}`);
            // Create the fixed-margin writing area.
            const body = editorElement("div", "screenplay-page-body");
            // Create a page number outside the writing area.
            const label = editorElement("span", "screenplay-page-number", `${number}.`);
            // Hide the redundant visual page number from assistive technology.
            label.setAttribute("aria-hidden", "true");
            // Compose the physical sheet.
            page.append(label, body);
            // Wrap the sheet for proportional screen scaling.
            result.append(page);
            // Return result.
            return result;
        }
        _onResize = () => {
            // Read only the width that controls proportional preview scaling.
            const width = this.el.clientWidth;
            // Ignore height notifications caused by the page stack itself.
            if (width !== this._width) {
                // Detect initialization in a hidden container.
                const wasHidden = this._width === 0;
                // Remember the latest width.
                this._width = width;
                // Coalesce pending responsive updates.
                cancelAnimationFrame(this._resizeFrame);
                // Change layout outside the resize-observer delivery phase.
                this._resizeFrame = requestAnimationFrame(() => {
                    // Ignore work queued before destruction.
                    if (!this._destroyed) {
                        // Measure text once a previously hidden editor becomes visible.
                        if (wasHidden && width > 0)
                            // Build real pages after physical dimensions become measurable.
                            this._fitText();
                        else
                            // Resize the preview without repaginating fixed-width text.
                            this._scalePages();
                    }
                });
            }
        };
        _scalePages() {
            // Measure the fixed A4 width without its preview transform.
            const page = this._paper.querySelector(".screenplay-page");
            // Scale previews without changing text wrapping or pagination.
            if (page && page.offsetWidth > 0) {
                // Read the available canvas width excluding its padding.
                const available = this._paper.clientWidth - 48;
                // Fit the parent width by default or use the selected fixed display size.
                const scale = this.options.zoom === "fit-parent" ? Math.max(0.1, available / page.offsetWidth) : this.options.zoom;
                // Share the scale between the sheet and its flow frame.
                this._paper.style.setProperty("--screenplay-page-scale", String(scale));
            }
        }
        _state() {
            // Mark the active block visually.
            for (const block of this._paper.querySelectorAll(".screenplay-block"))
                // Keep selection state scoped to this editor.
                block.classList.toggle("is-active", block.dataset.blockId === this._activeId);
            // Notify integrations of the selected block.
            this.el.dispatchEvent(new CustomEvent("screenplayselectionchange", { bubbles: true, detail: { block: this.getActiveBlock() } }));
            // Update connected toolbar state.
            this.el.dispatchEvent(new CustomEvent("editorstatechange"));
        }
        _commit(render) {
            // Record the changed document.
            this._history.commit(this._document);
            // Rebuild semantic structure only when necessary.
            if (render)
                // Preserve native caret state during ordinary typing.
                this._render();
            else
                // Refresh command availability without replacing text controls.
                this._state();
            // Notify consumers with a detached document.
            this._emitChange();
        }
        _emitChange() {
            // Synchronize options for programmatic inspection.
            this.options.document = this.getDocument();
            // Dispatch the public change event.
            this.el.dispatchEvent(new CustomEvent("screenplaychange", { bubbles: true, detail: { document: this.getDocument() } }));
            // Notify the optional callback.
            this.options.onChange?.(this.getDocument());
        }
        _restore(value) {
            // Restore available history only.
            if (value) {
                // Preserve the active visual continuation when possible.
                const active = document.activeElement;
                // Locate the last native writing control.
                const input = this._focusedTitle ? this._title : active instanceof HTMLTextAreaElement && this._paper.contains(active) ? active : this._input(this._activeId);
                // Read its offset within the complete block.
                const offset = Number(input?.dataset.blockStart || 0);
                // Capture selection in document coordinates.
                const selection = { start: offset + (input?.selectionStart || 0), end: offset + (input?.selectionEnd || 0), length: this._focusedTitle ? this._document.title.length : this.getActiveBlock().text.length };
                // Restore the last source selection when undo was invoked from the toolbar.
                if (!this._focusedTitle && active !== input && this._cursor?.id === this._activeId)
                    // Reuse full-block offsets captured on blur.
                    Object.assign(selection, { start: this._cursor.start, end: this._cursor.end });
                // Restore the detached history snapshot.
                this._document = value;
                // Keep the active block valid after structural changes.
                if (!value.blocks.some(block => block.id === this._activeId))
                    // Select the first restored block.
                    this._activeId = value.blocks[0].id;
                // Rebuild the physical pages.
                this._render();
                // Notify consumers without creating a history entry.
                this._emitChange();
                // Adjust the caret for the restored text length.
                const delta = (this._focusedTitle ? value.title.length : this.getActiveBlock().text.length) - selection.length;
                // Restore title focus independently of screenplay pagination.
                if (this._focusedTitle) {
                    // Focus the document title.
                    this._title.focus({ preventScroll: true });
                    // Restore the title's native selection.
                    this._title.setSelectionRange(Math.max(0, selection.start + delta), Math.max(0, selection.end + delta));
                }
                else
                    // Focus the correct continuation using full-block offsets.
                    this.focus(this._activeId, Math.max(0, selection.start + delta), Math.max(0, selection.end + delta));
            }
        }
        _onDragStart = (event) => {
            // Resolve a dedicated screenplay grip.
            const handle = event.target.closest(".screenplay-block-handle");
            // Resolve its complete semantic block.
            const block = handle?.closest(".screenplay-block");
            // Sort only editable blocks through their handles.
            if (this._editable() && block && this._paper.contains(block) && event.dataTransfer) {
                // Retain local drag ownership without trusting external payloads.
                this._draggedBlock = block.dataset.blockId || "";
                // Select the dragged semantic block.
                this._activeId = this._draggedBlock;
                // Reflect selection in the writing toolbar.
                this._state();
                // Advertise native move behavior.
                event.dataTransfer.effectAllowed = "move";
                // Supply drag data required by native browsers.
                event.dataTransfer.setData("text/plain", this._draggedBlock);
                // Preview the writing block rather than only its small grip.
                event.dataTransfer.setDragImage(block, 0, 0);
                // Dim every visual continuation of the dragged block.
                for (const item of this._paper.querySelectorAll(".screenplay-block"))
                    // Keep drag feedback attached to the semantic block.
                    item.classList.toggle("is-dragging", item.dataset.blockId === this._draggedBlock);
            }
            else
                // Keep selected text from initiating a block reorder.
                event.preventDefault();
        };
        _onDragOver = (event) => {
            // Resolve the sheet under the pointer, including its blank margins.
            const page = event.target.closest(".screenplay-page");
            // Remove the previous full-width insertion marker.
            this._clearDrop();
            // Accept only a local drag inside this editor's physical pages.
            if (this._editable() && this._draggedBlock && page && this._paper.contains(page)) {
                // Locate potential semantic destinations on the current sheet.
                const blocks = Array.from(page.querySelectorAll(".screenplay-block")).filter(block => block.dataset.blockId !== this._draggedBlock);
                // Pick the next block by vertical position without requiring a hit on its text.
                const following = blocks.find(block => {
                    // Measure the visible vertical center of this fragment.
                    const bounds = block.getBoundingClientRect();
                    // Prepare result.
                    const result = event.clientY <= bounds.top + bounds.height / 2;
                    // Return result.
                    return result;
                });
                // Fall back to insertion after the final block on the sheet.
                const target = following || blocks[blocks.length - 1];
                // Preview only destinations with a valid semantic neighbor.
                if (target) {
                    // Allow drops across the complete row, including blank page space.
                    event.preventDefault();
                    // Show native move feedback.
                    if (event.dataTransfer)
                        // Advertise the local move operation.
                        event.dataTransfer.dropEffect = "move";
                    // Distinguish insertion before the next block from after the last one.
                    const after = !following;
                    // Resolve the source's semantic index.
                    const from = this._document.blocks.findIndex(block => block.id === this._draggedBlock);
                    // Resolve the chosen semantic insertion boundary.
                    const insertion = this._document.blocks.findIndex(block => block.id === target.dataset.blockId) + (after ? 1 : 0);
                    // Convert the boundary to a final index after removing the source.
                    this._dropIndex = insertion - (from < insertion ? 1 : 0);
                    // Track the selected insertion side for integrations and cleanup.
                    target.classList.add(after ? "is-drop-after" : "is-drop-before");
                    // Create feedback independent of the target block's indentation.
                    const marker = editorElement("div", "screenplay-drop-indicator");
                    // Exclude transient visual feedback from accessibility navigation.
                    marker.setAttribute("aria-hidden", "true");
                    // Position the marker at the selected block boundary in physical page units.
                    marker.style.top = `${target.offsetTop + (after ? target.offsetHeight : 0)}px`;
                    // Span the complete writing area rather than the short text field.
                    target.parentElement.append(marker);
                }
            }
        };
        _onDrop = (event) => {
            // Commit only a valid local drag destination.
            if (this._editable() && this._draggedBlock && this._dropIndex >= 0) {
                // Prevent native textarea text insertion.
                event.preventDefault();
                // Capture the source before clearing transient state.
                const id = this._draggedBlock;
                // Capture the final position.
                const index = this._dropIndex;
                // Clear feedback before rendering the new document order.
                this._clearDrag();
                // Record one undoable semantic block move.
                this.moveBlock(id, index);
            }
        };
        _onDragLeave = (event) => {
            // Clear stale destinations when leaving the writing canvas.
            if (!(event.relatedTarget instanceof Node) || !this._paper.contains(event.relatedTarget))
                // Keep the local drag active without retaining an old target.
                this._clearDrop();
        };
        _clearDrop() {
            // Remove insertion feedback from all visual fragments.
            for (const block of this._paper.querySelectorAll(".is-drop-before, .is-drop-after"))
                // Restore the ordinary writing appearance.
                block.classList.remove("is-drop-before", "is-drop-after");
            // Remove full-width insertion feedback from the page bodies.
            for (const marker of this._paper.querySelectorAll(".screenplay-drop-indicator"))
                // Release transient drag overlays.
                marker.remove();
            // Invalidate the old insertion position.
            this._dropIndex = -1;
        }
        _clearDrag = () => {
            // Remove insertion feedback.
            this._clearDrop();
            // Restore dragged fragment opacity.
            for (const block of this._paper.querySelectorAll(".is-dragging"))
                // Clear transient drag styling.
                block.classList.remove("is-dragging");
            // Release local drag ownership.
            this._draggedBlock = "";
        };
        _rememberSelection = (event) => {
            // Capture only semantic screenplay text controls.
            const input = event.target;
            // Preserve source offsets before an external control takes focus.
            if (input instanceof HTMLTextAreaElement && input.dataset.blockId)
                // Retain the selection independently of visual page fragments.
                this._cursor = { id: input.dataset.blockId, start: Number(input.dataset.blockStart) + input.selectionStart, end: Number(input.dataset.blockStart) + input.selectionEnd };
        };
        _onFocus = (event) => {
            // Resolve the focused block control.
            const input = event.target;
            // Remember whether history should return to the title field.
            this._focusedTitle = event.target === this._title;
            // Track semantic block selection only.
            if (input.dataset.blockId) {
                // Select the focused block.
                this._activeId = input.dataset.blockId;
                // Refresh toolbar state.
                this._state();
            }
        };
        _onInput = (event) => {
            // Read the edited native control.
            const input = event.target;
            // Ignore synthetic edits in read-only mode.
            if (this._editable()) {
                // Update the title independently of semantic blocks.
                if (input === this._title)
                    // Store the new title.
                    this._document.title = input.value;
                else {
                    // Find the edited block.
                    const block = this._document.blocks.find(item => item.id === input.dataset.blockId);
                    // Apply text to a known block.
                    if (block) {
                        // Read this visual continuation's original source range.
                        const start = Number(input.dataset.blockStart);
                        // Replace only the edited continuation in the semantic block.
                        block.text = block.text.slice(0, start) + input.value + block.text.slice(Number(input.dataset.blockEnd));
                        // Keep the range current during a multi-event IME composition.
                        input.dataset.blockEnd = String(start + input.value.length);
                    }
                }
                // Resize without rebuilding the focused control.
                this._fitText();
                // Defer a composed edit until it completes.
                if (!this._composing)
                    // Record the edit.
                    this._commit(false);
            }
        };
        _onBeforeInput = (event) => {
            // Keep context-menu and mobile undo consistent with keyboard commands.
            if (event.inputType === "historyUndo" || event.inputType === "historyRedo") {
                // Prevent independent native control history.
                event.preventDefault();
                // Restore the requested document snapshot.
                this.execute(event.inputType === "historyUndo" ? "undo" : "redo");
            }
        };
        _onCompositionStart = () => {
            // Defer history and keyboard formatting during IME composition.
            this._composing = true;
        };
        _onCompositionEnd = () => {
            // Resume history recording.
            this._composing = false;
            // Record the completed composition.
            if (this._editable()) {
                // Reflow the completed composition into A4 continuations.
                this._fitText();
                // Commit the completed input as one document edit.
                this._commit(false);
            }
        };
        _onKeydown = (event) => {
            // Resolve keyboard sorting from a dedicated grip.
            const handle = event.target.closest(".screenplay-block-handle");
            // Provide keyboard reordering equivalent to dragging.
            if (this._editable() && handle && ["ArrowUp", "ArrowDown"].includes(event.key)) {
                // Prevent canvas scrolling while sorting a block.
                event.preventDefault();
                // Capture the semantic source identity.
                const id = handle.dataset.blockId || "";
                // Resolve its current document position.
                const index = this._document.blocks.findIndex(block => block.id === id);
                // Reorder through the public history method.
                this.moveBlock(id, index + (event.key === "ArrowUp" ? -1 : 1));
                // Locate the moved block's new grip.
                const moved = Array.from(this._paper.querySelectorAll(".screenplay-block-handle")).find(button => button.dataset.blockId === id);
                // Keep repeated arrow-key moves on the same block.
                moved?.focus({ preventScroll: true });
            }
            // Preserve IME candidate navigation and read-only controls.
            if (this._editable() && !event.isComposing && !this._composing) {
                // Route undo and redo through document history.
                if ((event.ctrlKey || event.metaKey) && ["z", "y"].includes(event.key.toLowerCase())) {
                    // Prevent independent native textarea history.
                    event.preventDefault();
                    // Restore the requested document state.
                    this.execute(event.shiftKey || event.key.toLowerCase() === "y" ? "redo" : "undo");
                }
                else if (event.target instanceof HTMLTextAreaElement) {
                    // Resolve the active semantic block.
                    const block = this._document.blocks.find(item => item.id === event.target["dataset"].blockId);
                    // Handle semantic editing only for known blocks.
                    if (block) {
                        // Read the native textarea.
                        const input = event.target;
                        // Read the caret in complete-block coordinates.
                        const offset = Number(input.dataset.blockStart) + input.selectionStart;
                        // Detect a collapsed caret at a visual page boundary.
                        const collapsed = input.selectionStart === input.selectionEnd;
                        // Delete seamlessly across visual continuations.
                        if (collapsed && ((event.key === "Backspace" && input.selectionStart === 0 && offset > 0) || (event.key === "Delete" && input.selectionEnd === input.value.length && offset < block.text.length))) {
                            // Prevent the native field from stopping at its fragment edge.
                            event.preventDefault();
                            // Select the adjacent source character to remove.
                            const position = event.key === "Backspace" ? offset - 1 : offset;
                            // Remove the character without altering semantic block structure.
                            block.text = block.text.slice(0, position) + block.text.slice(position + 1);
                            // Record and reflow the edit.
                            this._commit(true);
                            // Restore the source caret after deletion.
                            this.focus(block.id, position);
                        }
                        else if (collapsed && !event.shiftKey && ((event.key === "ArrowLeft" && input.selectionStart === 0 && offset > 0) || (event.key === "ArrowRight" && input.selectionEnd === input.value.length && offset < block.text.length))) {
                            // Move across a physical page boundary within the same block.
                            event.preventDefault();
                            // Focus the adjacent source position.
                            this.focus(block.id, offset + (event.key === "ArrowLeft" ? -1 : 1));
                        }
                        else if (event.key === "Enter" && !event.shiftKey) {
                            // Replace the native newline with a semantic split.
                            event.preventDefault();
                            // Preserve text after the selected range.
                            const tail = block.text.slice(Number(input.dataset.blockStart) + input.selectionEnd);
                            // Keep text before the selected range.
                            block.text = block.text.slice(0, Number(input.dataset.blockStart) + input.selectionStart);
                            // Choose the natural next screenplay role.
                            const next = block.type === "character" || block.type === "parenthetical" ? "dialogue" : "action";
                            // Insert and focus the following block in one history step.
                            this.insertBlock(next, tail, block.id);
                        }
                        else if (event.altKey && ["ArrowUp", "ArrowDown"].includes(event.key)) {
                            // Keep ordinary Tab available for accessible navigation.
                            event.preventDefault();
                            // Cycle block roles with Alt+ArrowUp or Alt+ArrowDown.
                            this.setBlockType(TYPES[(TYPES.indexOf(block.type) + (event.key === "ArrowUp" ? TYPES.length - 1 : 1)) % TYPES.length]);
                        }
                        else if (event.key === "Backspace" && !block.text && this._document.blocks.length > 1) {
                            // Remove empty blocks without affecting text in neighboring blocks.
                            event.preventDefault();
                            // Delete the active empty block.
                            this.removeBlock(block.id);
                        }
                    }
                }
            }
        };
    }

    /** Visual shot planning with editable cards and serializable document data. */
    /** A storyboard owns data and editing; image storage remains application-owned. */
    class Storyboard extends Component {
        _shots;
        _selectedId = "";
        _history;
        _originalNodes;
        _addedClass;
        _controller = new AbortController();
        _disconnect = null;
        _destroyed = false;
        _grid;
        _status;
        _draggedId = "";
        _dropIndex = -1;
        constructor(el, options = {}) {
            // Initialize component ownership.
            super(el, options, Storyboard);
            // Resolve options.
            this.options = { ...Storyboard.defaults, ...options };
            // Validate initial data.
            this._shots = this._normalize(this.options.shots);
            // Select the first available shot.
            this._selectedId = this._shots[0]?.id || "";
            // Initialize history.
            this._history = new EditorHistory(this._shots);
            // Preserve authored content.
            this._originalNodes = Array.from(el.childNodes);
            // Track class ownership.
            this._addedClass = !el.classList.contains("storyboard");
            // Apply component styling.
            el.classList.add("storyboard");
            // Register the instance.
            el["M_Storyboard"] = this;
            // Create the responsive shot grid.
            this._grid = editorElement("div", "storyboard-grid");
            // Identify the collection accessibly.
            this._grid.setAttribute("role", "group");
            // Name the collection.
            this._grid.setAttribute("aria-label", this.options.label);
            // Create the shot-count and duration readout.
            this._status = editorElement("p", "storyboard-status");
            // Announce completed shot reorders without interrupting editing.
            this._status.setAttribute("aria-live", "polite");
            // Install the component UI.
            el.replaceChildren(this._grid, this._status);
            // Route native undo requests through board history.
            el.addEventListener("beforeinput", this._onBeforeInput, { signal: this._controller.signal });
            // Track card selection.
            el.addEventListener("focusin", this._onFocus, { signal: this._controller.signal });
            // Handle card commands.
            el.addEventListener("click", this._onClick, { signal: this._controller.signal });
            // Route rounded card actions without executing their native click twice.
            el.addEventListener("buttonaction", this._onClick, { signal: this._controller.signal });
            // Begin sorting only from the six-dot handle.
            el.addEventListener("dragstart", this._onDragStart, { signal: this._controller.signal });
            // Preview the destination between cards.
            el.addEventListener("dragover", this._onDragOver, { signal: this._controller.signal });
            // Commit a completed reorder through the public history API.
            el.addEventListener("drop", this._onDrop, { signal: this._controller.signal });
            // Remove drag feedback after cancellation or an external drop.
            el.addEventListener("dragend", this._clearDrag, { signal: this._controller.signal });
            // Clear insertion feedback when leaving the board.
            el.addEventListener("dragleave", this._onDragLeave, { signal: this._controller.signal });
            // Record editable shot metadata.
            el.addEventListener("input", this._onInput, { signal: this._controller.signal });
            // Apply frame URLs after editing completes.
            el.addEventListener("change", this._onChange, { signal: this._controller.signal });
            // Support document history shortcuts.
            el.addEventListener("keydown", this._onKeydown, { signal: this._controller.signal });
            // Render the initial cards.
            this._render();
        }
        static get defaults() {
            // Prepare result.
            const result = { shots: [], readOnly: false, label: "Storyboard", onChange: null };
            // Return result.
            return result;
        }
        static init(els, options = {}) {
            // Prepare result.
            const result = super.init(els, options, Storyboard);
            // Return result.
            return result;
        }
        static getInstance(el) {
            // Prepare result.
            const result = el["M_Storyboard"];
            // Return result.
            return result;
        }
        getShots() {
            // Prepare result.
            const result = structuredClone(this._shots);
            // Return result.
            return result;
        }
        setShots(shots) {
            // Update live components only.
            if (!this._destroyed) {
                // Validate the complete replacement before mutation.
                const normalized = this._normalize(shots);
                // Replace shot data.
                this._shots = normalized;
                // Select the first available shot.
                this._selectedId = normalized[0]?.id || "";
                // Record and render the replacement.
                this._commit(true);
            }
        }
        getSelectedShot() {
            // Prepare result.
            const result = structuredClone(this._shots.find(shot => shot.id === this._selectedId) || null);
            // Return result.
            return result;
        }
        selectShot(id) {
            // Select existing shots only.
            if (!this._destroyed && this._shots.some(shot => shot.id === id)) {
                // Store selection independently of undo history.
                this._selectedId = id;
                // Refresh active styling and toolbar availability.
                this._state();
            }
        }
        addShot(shot = {}, index = this._shots.length) {
            // Prepare result.
            let result = "";
            // Respect read-only mode.
            if (this._editable()) {
                // Validate new shot fields.
                const [entry] = this._normalize([{ title: "Untitled shot", image: "", description: "", camera: "", duration: 0, ...shot, id: editorId("shot") }]);
                // Capture the created identifier.
                result = entry.id;
                // Insert at a clamped position.
                this._shots.splice(Number.isFinite(index) ? Math.max(0, Math.min(this._shots.length, Math.trunc(index))) : this._shots.length, 0, entry);
                // Select the new shot.
                this._selectedId = result;
                // Record and render the insertion.
                this._commit(true);
                // Focus the new card's selection control.
                this._focusSelected();
            }
            // Return result.
            return result;
        }
        updateShot(id, patch) {
            // Locate the requested shot.
            const index = this._shots.findIndex(shot => shot.id === id);
            // Update editable shots only.
            if (this._editable() && index >= 0) {
                // Validate the update before applying it.
                const [shot] = this._normalize([{ ...this._shots[index], ...patch, id }]);
                // Replace the selected shot.
                this._shots[index] = shot;
                // Record and render the change.
                this._commit(true);
            }
        }
        duplicateShot(id = this._selectedId) {
            // Prepare result.
            let result = "";
            // Locate the requested shot.
            const index = this._shots.findIndex(shot => shot.id === id);
            // Duplicate existing shots only.
            if (index >= 0) {
                // Copy metadata without reusing the stable identifier.
                const copy = this._shots[index];
                // Insert a detached copy immediately after the original.
                result = this.addShot({ title: `${copy.title} (copy)`, image: copy.image, description: copy.description, camera: copy.camera, duration: copy.duration }, index + 1);
            }
            // Return result.
            return result;
        }
        removeShot(id = this._selectedId) {
            // Find the requested shot.
            const index = this._shots.findIndex(shot => shot.id === id);
            // Remove editable shots only.
            if (this._editable() && index >= 0) {
                // Remove the selected entry.
                this._shots.splice(index, 1);
                // Select the nearest surviving shot.
                this._selectedId = this._shots[Math.min(index, this._shots.length - 1)]?.id || "";
                // Record and render the removal.
                this._commit(true);
                // Restore a predictable keyboard focus location.
                this._focusSelected();
            }
        }
        moveShot(id, index) {
            // Find the original position.
            const from = this._shots.findIndex(shot => shot.id === id);
            // Clamp the target position.
            const to = Math.max(0, Math.min(this._shots.length - 1, Math.trunc(index)));
            // Reorder valid editable shots only.
            if (this._editable() && from >= 0 && Number.isFinite(to) && from !== to) {
                // Remove the original entry.
                const [shot] = this._shots.splice(from, 1);
                // Insert at its final position.
                this._shots.splice(to, 0, shot);
                // Preserve selection.
                this._selectedId = id;
                // Record and render the new order.
                this._commit(true);
                // Restore keyboard focus after reordering.
                this._focusSelected();
            }
        }
        getTotalDuration() {
            // Prepare result.
            const result = this._shots.reduce((total, shot) => total + shot.duration, 0);
            // Return result.
            return result;
        }
        toJSON() {
            // Prepare result.
            const result = JSON.stringify({ version: 1, shots: this.getShots() }, null, 2);
            // Return result.
            return result;
        }
        fromJSON(json) {
            // Parse the serialized storyboard.
            const value = JSON.parse(json);
            // Validate its schema version.
            if (value?.version !== 1)
                // Reject unsupported formats without changing the board.
                throw new TypeError("Expected a version 1 storyboard document.");
            // Validate and replace shots atomically.
            this.setShots(value.shots);
        }
        undo() {
            // Respect read-only mode.
            if (this._editable())
                // Restore the previous board.
                this._restore(this._history.undo());
        }
        redo() {
            // Respect read-only mode.
            if (this._editable())
                // Restore the next board.
                this._restore(this._history.redo());
        }
        setReadOnly(value) {
            // Update live components only.
            if (!this._destroyed) {
                // Store the interaction mode.
                this.options.readOnly = value;
                // Apply native control states.
                this._render();
            }
        }
        canExecute(command) {
            // Find the selected position.
            const index = this._shots.findIndex(shot => shot.id === this._selectedId);
            // Prepare result.
            const result = this._editable() && ({ add: true, duplicate: index >= 0, remove: index >= 0, up: index > 0, down: index >= 0 && index < this._shots.length - 1, undo: this._history.canUndo, redo: this._history.canRedo }[command] ?? false);
            // Return result.
            return result;
        }
        execute(command) {
            // Find the selected position.
            const index = this._shots.findIndex(shot => shot.id === this._selectedId);
            // Connect commands to the public API.
            const commands = { add: () => this.addShot(), duplicate: () => this.duplicateShot(), remove: () => this.removeShot(), up: () => this.moveShot(this._selectedId, index - 1), down: () => this.moveShot(this._selectedId, index + 1), undo: () => this.undo(), redo: () => this.redo() };
            // Invoke available commands only.
            if (this.canExecute(command))
                // Execute the requested operation.
                commands[command]();
        }
        connectToolbar(toolbar) {
            // Prepare result.
            let result = () => { };
            // Bind live components only.
            if (!this._destroyed) {
                // Release any prior binding.
                this._disconnect?.();
                // Connect public commands and selection state.
                result = bindEditorToolbar(this.el, toolbar, command => this.execute(command), command => this.canExecute(command));
                // Retain cleanup for destruction.
                this._disconnect = result;
            }
            // Return result.
            return result;
        }
        destroy() {
            // Restore authored content once.
            if (!this._destroyed) {
                // Clear any unfinished drag preview.
                this._clearDrag();
                // Prevent further edits.
                this._destroyed = true;
                // Remove all delegated listeners.
                this._controller.abort();
                // Release the external toolbar connection.
                this._disconnect?.();
                // Restore authored nodes.
                this.el.replaceChildren(...this._originalNodes);
                // Remove the component-owned class.
                if (this._addedClass)
                    // Preserve classes supplied by the application.
                    this.el.classList.remove("storyboard");
                // Release the instance reference.
                delete this.el["M_Storyboard"];
            }
        }
        _editable() {
            // Prepare result.
            const result = !this._destroyed && !this.options.readOnly;
            // Return result.
            return result;
        }
        _normalize(value) {
            // Prepare result.
            const result = [];
            // Validate the collection shape.
            if (!Array.isArray(value))
                // Reject malformed imports before mutation.
                throw new TypeError("Storyboard shots must be an array.");
            // Track unique identifiers.
            const ids = new Set();
            // Validate each shot.
            for (const shot of value) {
                // Validate the required text and timing fields.
                if (!shot || [shot.title, shot.image, shot.description, shot.camera].some(field => typeof field !== "string") || !Number.isFinite(shot.duration) || shot.duration < 0)
                    // Explain the accepted shot schema.
                    throw new TypeError("Each shot needs title, image, description, camera, and a non-negative duration in seconds.");
                // Resolve non-empty image URLs for scheme validation.
                const url = shot.image ? new URL(shot.image, document.baseURI) : null;
                // Accept ordinary image URLs and raster data URLs only.
                if (url && !["http:", "https:", "blob:"].includes(url.protocol) && !/^data:image\/(png|jpe?g|gif|webp|avif);base64,/i.test(shot.image))
                    // Reject executable and unsupported URL schemes.
                    throw new TypeError("Frame images require an HTTP(S), relative, blob, or raster data URL.");
                // Preserve unique caller identifiers.
                const id = typeof shot.id === "string" && shot.id && !ids.has(shot.id) ? shot.id : editorId("shot");
                // Reserve the identifier.
                ids.add(id);
                // Copy only supported fields.
                result.push({ id, title: shot.title, image: shot.image, description: shot.description, camera: shot.camera, duration: shot.duration });
            }
            // Return result.
            return result;
        }
        _render() {
            // Cancel stale drag state before replacing card nodes.
            this._clearDrag();
            // Create each card from literal document fields.
            const cards = this._shots.map((shot, index) => {
                // Prepare result.
                const result = editorElement("article", "storyboard-shot");
                // Associate the card with its stable identifier.
                result.dataset.shotId = shot.id;
                // Create an accessible selection button.
                const select = editorElement("button", "storyboard-shot-select", `Shot ${String(index + 1).padStart(2, "0")}`);
                // Prevent accidental form submission.
                select.type = "button";
                // Mark its selection command.
                select.dataset.shotCommand = "select";
                // Group selection and drag controls in the card header.
                const header = editorElement("div", "storyboard-shot-header");
                // Create a dedicated drag handle so text stays selectable.
                const handle = editorElement("button", "storyboard-drag-handle");
                // Avoid submitting the surrounding form.
                handle.type = "button";
                // Allow dragging only while the board is editable.
                handle.draggable = !this.options.readOnly;
                // Disable the keyboard handle in read-only mode.
                handle.disabled = this.options.readOnly;
                // Explain pointer and keyboard sorting.
                handle.setAttribute("aria-label", `Reorder shot ${index + 1}: drag or use arrow keys`);
                // Add a visible six-dot Material icon.
                const grip = editorElement("i", "material-icons", "drag_indicator");
                // Hide the decorative icon from screen readers.
                grip.setAttribute("aria-hidden", "true");
                // Attach the grip to its handle.
                handle.append(grip);
                // Compose the card header.
                header.append(select, handle);
                // Create a consistent frame area.
                const frame = editorElement("div", "storyboard-frame");
                // Render a frame image when supplied.
                if (shot.image) {
                    // Create a native image element.
                    const image = editorElement("img");
                    // Assign the validated image URL.
                    image.src = shot.image;
                    // Describe the frame accessibly.
                    image.alt = shot.title || `Shot ${index + 1}`;
                    // Avoid loading offscreen images immediately.
                    image.loading = "lazy";
                    // Show failed image requests without hiding editable metadata.
                    image.addEventListener("error", () => frame.replaceChildren(editorElement("span", "storyboard-image-placeholder", "Frame unavailable")), { once: true });
                    // Attach the frame image.
                    frame.append(image);
                }
                else
                    // Explain the empty frame state.
                    frame.append(editorElement("span", "storyboard-image-placeholder", "Add a frame in shot details"));
                // Create editable shot content.
                const content = editorElement("div", "storyboard-shot-content");
                // Add the primary writing fields.
                content.append(this._field(shot, "title", "Shot title"), this._field(shot, "description", "Action / dialogue", true));
                // Create optional shot metadata controls.
                const details = editorElement("details", "storyboard-details");
                // Add an accessible disclosure summary.
                details.append(editorElement("summary", "", "Frame & camera"));
                // Add image, camera, and timing fields.
                details.append(this._field(shot, "image", "Frame image URL"), this._field(shot, "camera", "Camera / framing"), this._field(shot, "duration", "Duration (seconds)"));
                // Add a compact timing summary.
                const duration = editorElement("span", "storyboard-duration", `${shot.duration}s`);
                // Add reorder and duplicate controls usable without dragging.
                const actions = editorElement("div", "storyboard-shot-actions");
                // Create rounded, labeled icon actions using the shared component.
                for (const [command, label, icon] of [["up", "Earlier", "arrow_back"], ["down", "Later", "arrow_forward"], ["duplicate", "Duplicate", "content_copy"], ["remove", "Delete", "delete_outline"]]) {
                    // Create the library button component.
                    const button = new CrazyButton();
                    // Configure the same visual treatment as the toolbar.
                    for (const [name, value] of Object.entries({ type: "floating", label, size: "small", shape: "round", depth: "flat", "icon-text": icon, "icon-position": "left", variant: "tonal", "color-secondary": "var(--md-sys-color-primary)" }))
                        // Apply each public button option.
                        button.setAttribute(name, value);
                    // Store the delegated card command.
                    button.dataset.shotCommand = command;
                    // Disable unavailable movements and read-only actions.
                    button.toggleAttribute("disabled", this.options.readOnly || (command === "up" && index === 0) || (command === "down" && index === this._shots.length - 1));
                    // Add the action to the footer.
                    actions.append(button);
                }
                // Compose the card content.
                content.append(duration, details);
                // Compose the complete card.
                result.append(header, frame, content, actions);
                // Return result.
                return result;
            });
            // Replace the grid content or show an empty state.
            this._grid.replaceChildren(...(cards.length ? cards : [editorElement("p", "storyboard-empty", "No shots yet. Add a shot to start your storyboard.")]));
            // Refresh selection and command availability.
            this._state();
        }
        _field(shot, field, label, multiline = false) {
            // Prepare result.
            const result = editorElement("label", "storyboard-field");
            // Add a visible field label.
            result.append(editorElement("span", "", label));
            // Create a native editable control.
            const input = multiline ? editorElement("textarea", "storyboard-input") : editorElement("input", "storyboard-input");
            // Identify the field for delegated editing.
            input.dataset.shotField = field;
            // Set literal field content.
            input.value = String(shot[field]);
            // Apply read-only interaction.
            input.readOnly = this.options.readOnly;
            // Configure timing validation.
            if (field === "duration" && input instanceof HTMLInputElement) {
                // Use native numeric validation.
                input.type = "number";
                // Prevent negative durations.
                input.min = "0";
                // Allow fractional seconds.
                input.step = "any";
            }
            // Add the labeled control.
            result.append(input);
            // Return result.
            return result;
        }
        _state() {
            // Refresh card selection without replacing focused controls.
            for (const card of this._grid.querySelectorAll(".storyboard-shot")) {
                // Resolve selected state.
                const active = card.dataset.shotId === this._selectedId;
                // Apply visual selection.
                card.classList.toggle("is-selected", active);
                // Expose selection on the corresponding toggle button.
                card.querySelector(".storyboard-shot-select")?.setAttribute("aria-pressed", String(active));
            }
            // Show shot count and duration.
            this._status.textContent = `${this._shots.length} shots · ${Number(this.getTotalDuration().toFixed(2))} seconds${this.options.readOnly ? " · Read only" : ""}`;
            // Notify selection listeners with detached data.
            this.el.dispatchEvent(new CustomEvent("storyboardselectionchange", { bubbles: true, detail: { shot: this.getSelectedShot() } }));
            // Update connected toolbar controls.
            this.el.dispatchEvent(new CustomEvent("editorstatechange"));
        }
        _commit(render) {
            // Record the document change.
            this._history.commit(this._shots);
            // Rebuild cards only when structure or frame images change.
            if (render)
                // Render the new structure.
                this._render();
            else
                // Keep the active native input and caret intact.
                this._state();
            // Notify persistence integrations.
            this._emitChange();
        }
        _emitChange() {
            // Keep public options synchronized.
            this.options.shots = this.getShots();
            // Dispatch detached document data.
            this.el.dispatchEvent(new CustomEvent("storyboardchange", { bubbles: true, detail: { shots: this.getShots() } }));
            // Notify the optional callback.
            this.options.onChange?.(this.getShots());
        }
        _restore(shots) {
            // Apply available history only.
            if (shots) {
                // Restore the detached document.
                this._shots = shots;
                // Keep selection valid.
                if (!shots.some(shot => shot.id === this._selectedId))
                    // Select the first available shot.
                    this._selectedId = shots[0]?.id || "";
                // Render restored cards.
                this._render();
                // Notify consumers without creating history.
                this._emitChange();
                // Restore keyboard focus after undo or redo.
                this._focusSelected();
            }
        }
        _focusSelected() {
            // Locate the selected card without using document IDs as selectors.
            const card = Array.from(this._grid.querySelectorAll(".storyboard-shot")).find(item => item.dataset.shotId === this._selectedId);
            // Focus the selected card's control.
            card?.querySelector(".storyboard-shot-select")?.focus({ preventScroll: true });
        }
        _onFocus = (event) => {
            // Resolve the containing shot.
            const card = event.target.closest(".storyboard-shot");
            // Select focused shots.
            if (card)
                // Keep toolbar actions bound to the current card.
                this.selectShot(card.dataset.shotId || "");
        };
        _onClick = (event) => {
            // Resolve a card action.
            const button = event.target.closest("[data-shot-command]");
            // Execute enabled actions only.
            if (button && !button.hasAttribute("disabled") && (event.type === "buttonaction" || button.tagName !== "CRAZY-BUTTON")) {
                // Prevent default form behavior.
                event.preventDefault();
                // Select the action's card first.
                this.selectShot(button.closest(".storyboard-shot")?.dataset.shotId || "");
                // Route editing commands through the public API.
                if (button.dataset.shotCommand !== "select")
                    // Apply the selected command.
                    this.execute(button.dataset.shotCommand || "");
            }
        };
        _onDragStart = (event) => {
            // Resolve a dedicated handle inside this board.
            const handle = event.target.closest(".storyboard-drag-handle");
            // Resolve the source card.
            const card = handle?.closest(".storyboard-shot");
            // Start only editable, handle-initiated drags.
            if (this._editable() && card && this._grid.contains(card) && event.dataTransfer) {
                // Record ownership without trusting external drop payloads.
                this._draggedId = card.dataset.shotId || "";
                // Select the card being moved.
                this.selectShot(this._draggedId);
                // Advertise a local move operation.
                event.dataTransfer.effectAllowed = "move";
                // Supply native drag data for browsers that require it.
                event.dataTransfer.setData("text/plain", this._draggedId);
                // Show the whole card under the pointer while sorting.
                event.dataTransfer.setDragImage(card, Math.min(card.offsetWidth / 2, 100), 24);
                // Dim the source while preserving the grid layout.
                card.classList.add("is-dragging");
            }
            else
                // Keep images and editable text from becoming sortable cards.
                event.preventDefault();
        };
        _onDragOver = (event) => {
            // Resolve the card under the pointer.
            const card = event.target.closest(".storyboard-shot");
            // Reset the previous insertion preview.
            this._clearDrop();
            // Accept only a drag owned by this editable board.
            if (this._editable() && this._draggedId && card && this._grid.contains(card) && card.dataset.shotId !== this._draggedId) {
                // Allow a native drop at this destination.
                event.preventDefault();
                // Show a move cursor.
                if (event.dataTransfer)
                    // Advertise the allowed operation.
                    event.dataTransfer.dropEffect = "move";
                // Measure the target card and responsive grid.
                const bounds = card.getBoundingClientRect();
                // Detect whether cards are laid out in one or several columns.
                const columns = getComputedStyle(this._grid).gridTemplateColumns.split(" ").length;
                // Use vertical halves for one column and horizontal halves for a grid.
                const after = columns === 1 ? event.clientY > bounds.top + bounds.height / 2 : event.clientX > bounds.left + bounds.width / 2;
                // Find the source document index.
                const from = this._shots.findIndex(shot => shot.id === this._draggedId);
                // Find the insertion boundary around the target.
                const insertion = this._shots.findIndex(shot => shot.id === card.dataset.shotId) + (after ? 1 : 0);
                // Convert the boundary into a final index after removing the source.
                this._dropIndex = insertion - (from < insertion ? 1 : 0);
                // Orient insertion feedback to the actual responsive grid.
                card.classList.toggle("is-drop-vertical", columns === 1);
                // Mark the insertion side without shifting editable controls.
                card.classList.add(after ? "is-drop-after" : "is-drop-before");
            }
        };
        _onDrop = (event) => {
            // Accept only a valid local insertion preview.
            if (this._editable() && this._draggedId && this._dropIndex >= 0) {
                // Prevent native text insertion or navigation.
                event.preventDefault();
                // Capture the source before clearing the preview.
                const id = this._draggedId;
                // Capture the final destination.
                const index = this._dropIndex;
                // Clear visual state before rendering the reordered board.
                this._clearDrag();
                // Commit a single undoable move through the public API.
                this.moveShot(id, index);
                // Announce the completed destination.
                this._status.textContent = `Moved shot to position ${index + 1} of ${this._shots.length}.`;
            }
        };
        _onDragLeave = (event) => {
            // Clear stale destinations when the pointer leaves the board.
            if (!(event.relatedTarget instanceof Node) || !this.el.contains(event.relatedTarget))
                // Preserve the active drag while removing its old preview.
                this._clearDrop();
        };
        _clearDrop() {
            // Remove insertion previews from every card.
            for (const card of this._grid.querySelectorAll(".is-drop-before, .is-drop-after"))
                // Restore the card's ordinary border treatment.
                card.classList.remove("is-drop-before", "is-drop-after", "is-drop-vertical");
            // Invalidate the previous destination.
            this._dropIndex = -1;
        }
        _clearDrag = () => {
            // Remove insertion feedback.
            this._clearDrop();
            // Restore the source card's appearance.
            for (const card of this._grid.querySelectorAll(".is-dragging"))
                // Remove transient opacity.
                card.classList.remove("is-dragging");
            // Release local drag ownership.
            this._draggedId = "";
        };
        _onInput = (event) => {
            // Resolve the edited control.
            const input = event.target;
            // Locate its document entry.
            const shot = this._shots.find(item => item.id === input.closest(".storyboard-shot")?.dataset.shotId);
            // Update metadata without replacing the focused native control.
            if (this._editable() && shot && input.dataset.shotField !== "image") {
                // Read the metadata key.
                const field = input.dataset.shotField;
                // Update literal text fields.
                if (["title", "description", "camera"].includes(field || ""))
                    // Store the current input text.
                    shot[field] = input.value;
                else if (field === "duration" && input.value !== "" && Number.isFinite(Number(input.value)) && Number(input.value) >= 0)
                    // Store valid numeric duration.
                    shot.duration = Number(input.value);
                // Update the visible duration label.
                input.closest(".storyboard-shot")?.querySelector(".storyboard-duration")?.replaceChildren(`${shot.duration}s`);
                // Record the edit.
                this._commit(false);
            }
        };
        _onChange = (event) => {
            // Resolve an edited image URL.
            const input = event.target;
            // Apply image changes after the user completes the field.
            if (this._editable() && input.dataset.shotField === "image") {
                // Validate before rebuilding the image card.
                try {
                    // Clear previous browser validation feedback.
                    input.setCustomValidity("");
                    // Apply the public validated mutation.
                    this.updateShot(input.closest(".storyboard-shot")?.dataset.shotId || "", { image: input.value });
                }
                catch (error) {
                    // Explain rejected image schemes without changing shot data.
                    input.setCustomValidity(error instanceof Error ? error.message : "Invalid image URL");
                    // Display native validation feedback.
                    input.reportValidity();
                }
            }
        };
        _onBeforeInput = (event) => {
            // Keep native undo gestures synchronized with board history.
            if (event.inputType === "historyUndo" || event.inputType === "historyRedo") {
                // Prevent a separate history inside each input.
                event.preventDefault();
                // Restore the requested board snapshot.
                this.execute(event.inputType === "historyUndo" ? "undo" : "redo");
            }
        };
        _onKeydown = (event) => {
            // Resolve keyboard sorting from a dedicated grip only.
            const handle = event.target.closest(".storyboard-drag-handle");
            // Let keyboard users move cards without a pointer.
            if (this._editable() && handle && ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.key)) {
                // Prevent the arrow from scrolling the page.
                event.preventDefault();
                // Capture the handle's card identity.
                const id = handle.closest(".storyboard-shot")?.dataset.shotId || "";
                // Find its current document position.
                const index = this._shots.findIndex(shot => shot.id === id);
                // Reorder through the shared history method.
                this.moveShot(id, index + (["ArrowUp", "ArrowLeft"].includes(event.key) ? -1 : 1));
                // Locate the moved card after rendering.
                const card = Array.from(this._grid.querySelectorAll(".storyboard-shot")).find(item => item.dataset.shotId === id);
                // Keep repeated arrow moves on the grip.
                card?.querySelector(".storyboard-drag-handle")?.focus();
            }
            // Preserve IME composition while sharing document history shortcuts.
            if (this._editable() && !event.isComposing && (event.ctrlKey || event.metaKey) && ["z", "y"].includes(event.key.toLowerCase())) {
                // Prevent independent native input history.
                event.preventDefault();
                // Restore the requested document state.
                this.execute(event.shiftKey || event.key.toLowerCase() === "y" ? "redo" : "undo");
            }
        };
    }

    const version = '2.3.3';
    /**
     * Convenience helper matching v1's `M.toast({...})` call, since Toast is a
     * class in v2 with no bare functional equivalent of its own.
     */
    function toast(options) {
        return new Toast(options);
    }
    /**
     * Automatically initialize components.
     * @param context Root element to initialize. Defaults to `document.body`.
     * @param options Options for each component.
     */
    function AutoInit(context = document.body, options) {
        // Collect eligible component elements
        const registry = {
            TinyNavbar: context.querySelectorAll('.navbar-tiny:not(.no-autoinit)'),
            NavbarAutoHide: context.querySelectorAll('.navbar-hide-on-scroll:not(.no-autoinit)'),
            OtpInput: context.querySelectorAll('input[data-otp]:not(.no-autoinit)'),
            MaskitoInput: context.querySelectorAll('input[data-maskito]:not([data-otp]):not(.no-autoinit)'),
            RichTextarea: context.querySelectorAll('textarea[data-editor="quill"]:not(.no-autoinit)'),
            CodeCard: context.querySelectorAll('.code-card:not(.no-autoinit)'),
            Loading: context.querySelectorAll('.loading:not(.no-autoinit)'),
            Alert: context.querySelectorAll('.alert:not(.no-autoinit)'),
            Kanban: context.querySelectorAll('.kanban-board:not(.no-autoinit)'),
            Gantt: context.querySelectorAll('.gantt:not(.no-autoinit)'),
            Autocomplete: context.querySelectorAll('.autocomplete:not(.no-autoinit)'),
            Cards: context.querySelectorAll('.cards:not(.no-autoinit)'),
            Carousel: context.querySelectorAll('.carousel:not(.no-autoinit)'),
            Chips: context.querySelectorAll('.chips:not(.no-autoinit)'),
            Collapsible: context.querySelectorAll('.collapsible:not(.no-autoinit)'),
            Datepicker: context.querySelectorAll('.datepicker:not(.no-autoinit)'),
            Dropdown: context.querySelectorAll('.dropdown-trigger:not(.no-autoinit)'),
            Materialbox: context.querySelectorAll('.materialboxed:not(.no-autoinit)'),
            Modal: context.querySelectorAll('.modal:not(.no-autoinit)'),
            Parallax: context.querySelectorAll('.parallax:not(.no-autoinit)'),
            Pushpin: context.querySelectorAll('.pushpin:not(.no-autoinit)'),
            ScrollSpy: context.querySelectorAll('.scrollspy:not(.no-autoinit)'),
            // Excludes .tomselected - a select opted into TomSelectField instead
            // (see below), never eligible for FormSelect regardless of ordering.
            FormSelect: context.querySelectorAll('select:not(.no-autoinit):not(.tomselected)'),
            Sidenav: context.querySelectorAll('.sidenav:not(.no-autoinit)'),
            Tabs: context.querySelectorAll('.tabs:not(.no-autoinit)'),
            TapTarget: context.querySelectorAll('.tap-target:not(.no-autoinit)'),
            Timepicker: context.querySelectorAll('.timepicker:not(.no-autoinit)'),
            Tooltip: context.querySelectorAll('.tooltipped:not(.no-autoinit)'),
            FloatingActionButton: context.querySelectorAll('.fixed-action-btn:not(.no-autoinit)'),
            // Excludes .fixed-action-btn.toolbar - that's an unrelated FAB display
            // mode reusing the same class name, not this component.
            Toolbar: context.querySelectorAll('.toolbar:not(.fixed-action-btn):not(.no-autoinit)'),
            SearchInput: context.querySelectorAll('input[data-search-input]:not(.no-autoinit), input.toolbar-search-input:not(.no-autoinit)'),
            PasswordInput: context.querySelectorAll('input[data-password-toggle]:not(.no-autoinit)'),
            NumberInput: context.querySelectorAll('input[data-type="number"]:not([data-otp]):not([data-maskito]):not(.no-autoinit)'),
            ColorInput: context.querySelectorAll('input[type="color"][data-color-picker="pickr"]:not(.no-autoinit)'),
            AirDatepickerField: context.querySelectorAll('input[data-date-picker="air-datepicker"]:not(.no-autoinit)'),
            FileInput: context.querySelectorAll('.file-field[data-file-picker="filepond"]:not(.no-autoinit)'),
            TomSelectField: context.querySelectorAll('select.tomselected:not(.no-autoinit)')
        };
        // Initialize TinyNavbar components
        TinyNavbar.init(registry.TinyNavbar, options?.TinyNavbar ?? {});
        // Initialize NavbarAutoHide components
        NavbarAutoHide.init(registry.NavbarAutoHide, options?.NavbarAutoHide ?? {});
        // Initialize OtpInput components
        OtpInput.init(registry.OtpInput, options?.OtpInput ?? {});
        // Initialize MaskitoInput components
        MaskitoInput.init(registry.MaskitoInput, options?.MaskitoInput ?? {});
        // Initialize RichTextarea components
        RichTextarea.init(registry.RichTextarea, options?.RichTextarea ?? {});
        // Initialize CodeCard components
        CodeCard.init(registry.CodeCard, options?.CodeCard ?? {});
        // Initialize Autocomplete components
        Autocomplete.init(registry.Autocomplete, options?.Autocomplete ?? {});
        // Initialize Loading components
        Loading.init(registry.Loading, options?.Loading ?? {});
        // Initialize Alert components
        Alert.init(registry.Alert, options?.Alert ?? {});
        // Initialize Kanban components
        Kanban.init(registry.Kanban, options?.Kanban ?? {});
        // Initialize Gantt components
        Gantt.init(registry.Gantt, options?.Gantt ?? {});
        // Initialize Cards components
        Cards.init(registry.Cards, options?.Cards ?? {});
        // Initialize Carousel components
        Carousel.init(registry.Carousel, options?.Carousel ?? {});
        // Initialize Chips components
        Chips.init(registry.Chips, options?.Chips ?? {});
        // Initialize Collapsible components
        Collapsible.init(registry.Collapsible, options?.Collapsible ?? {});
        // Initialize Datepicker components
        Datepicker.init(registry.Datepicker, options?.Datepicker ?? {});
        // Initialize Dropdown components
        Dropdown.init(registry.Dropdown, options?.Dropdown ?? {});
        // Initialize Materialbox components
        Materialbox.init(registry.Materialbox, options?.Materialbox ?? {});
        // Initialize Modal components
        Modal.init(registry.Modal, options?.Modal ?? {});
        // Initialize Parallax components
        Parallax.init(registry.Parallax, options?.Parallax ?? {});
        // Initialize Pushpin components
        Pushpin.init(registry.Pushpin, options?.Pushpin ?? {});
        // Initialize ScrollSpy components
        ScrollSpy.init(registry.ScrollSpy, options?.ScrollSpy ?? {});
        // Initialize FormSelect components
        FormSelect.init(registry.FormSelect, options?.FormSelect ?? {});
        // Initialize Sidenav components
        Sidenav.init(registry.Sidenav, options?.Sidenav ?? {});
        // Initialize Tabs components
        Tabs.init(registry.Tabs, options?.Tabs ?? {});
        // Initialize TapTarget components
        TapTarget.init(registry.TapTarget, options?.TapTarget ?? {});
        // Initialize Timepicker components
        Timepicker.init(registry.Timepicker, options?.Timepicker ?? {});
        // Initialize Tooltip components
        Tooltip.init(registry.Tooltip, options?.Tooltip ?? {});
        // Initialize FloatingActionButton components
        FloatingActionButton.init(registry.FloatingActionButton, options?.FloatingActionButton ?? {});
        // Initialize shared search fields before toolbars adopt uninitialized inputs
        SearchInput.init(registry.SearchInput, options?.SearchInput ?? {});
        // Initialize Toolbar components without replacing configured search instances
        Toolbar.init(registry.Toolbar, options?.Toolbar ?? {});
        // Initialize PasswordInput components
        PasswordInput.init(registry.PasswordInput, options?.PasswordInput ?? {});
        // Initialize NumberInput components
        NumberInput.init(registry.NumberInput, options?.NumberInput ?? {});
        // Initialize ColorInput components
        ColorInput.init(registry.ColorInput, options?.ColorInput ?? {});
        // Initialize AirDatepickerField components
        AirDatepickerField.init(registry.AirDatepickerField, options?.AirDatepickerField ?? {});
        // Initialize FileInput components
        FileInput.init(registry.FileInput, options?.FileInput ?? {});
        // Initialize TomSelectField components
        TomSelectField.init(registry.TomSelectField, options?.TomSelectField ?? {});
    }
    // Init
    if (typeof document !== 'undefined') {
        document.addEventListener('keydown', Utils.docHandleKeydown, true);
        document.addEventListener('keyup', Utils.docHandleKeyup, true);
        document.addEventListener('focus', Utils.docHandleFocus, true);
        document.addEventListener('blur', Utils.docHandleBlur, true);
    }
    Forms.Init();
    Chips.Init();
    Waves.Init();
    Range.Init();
    Cards.Init();

    exports.AirDatepickerField = AirDatepickerField;
    exports.Alert = Alert;
    exports.AutoInit = AutoInit;
    exports.Autocomplete = Autocomplete;
    exports.Cards = Cards;
    exports.Carousel = Carousel;
    exports.CharacterCounter = CharacterCounter;
    exports.Chips = Chips;
    exports.CodeCard = CodeCard;
    exports.Collapsible = Collapsible;
    exports.ColorInput = ColorInput;
    exports.CrazyButton = CrazyButton;
    exports.CrazyLoading = CrazyLoading;
    exports.Datepicker = Datepicker;
    exports.Dropdown = Dropdown;
    exports.Editor = Editor;
    exports.FileInput = FileInput;
    exports.FloatingActionButton = FloatingActionButton;
    exports.FormSelect = FormSelect;
    exports.Forms = Forms;
    exports.Gantt = Gantt;
    exports.Kanban = Kanban;
    exports.Kmcomponent = Kmcomponent;
    exports.Loading = Loading;
    exports.LoadingScreenBtn = LoadingScreenBtn;
    exports.MaskitoInput = MaskitoInput;
    exports.Materialbox = Materialbox;
    exports.Modal = Modal;
    exports.NavbarAutoHide = NavbarAutoHide;
    exports.NumberInput = NumberInput;
    exports.OrgChart = OrgChart;
    exports.OtpInput = OtpInput;
    exports.Parallax = Parallax;
    exports.PasswordInput = PasswordInput;
    exports.Popup = Popup;
    exports.Pushpin = Pushpin;
    exports.Range = Range;
    exports.RangeInterval = RangeInterval;
    exports.RichTextarea = RichTextarea;
    exports.ScreenplayEditor = ScreenplayEditor;
    exports.ScriptEditor = ScriptEditor;
    exports.ScrollSpy = ScrollSpy;
    exports.SearchInput = SearchInput;
    exports.Sidenav = Sidenav;
    exports.Slider = Slider;
    exports.Storyboard = Storyboard;
    exports.Tabs = Tabs;
    exports.TapTarget = TapTarget;
    exports.Timepicker = Timepicker;
    exports.TinyNavbar = TinyNavbar;
    exports.Toast = Toast;
    exports.TomSelectField = TomSelectField;
    exports.Toolbar = Toolbar;
    exports.Tooltip = Tooltip;
    exports.Waves = Waves;
    exports.chartPrintLayout = chartPrintLayout;
    exports.enableCardHandles = enableCardHandles;
    exports.enableChartConnections = enableChartConnections;
    exports.enableChartGestures = enableChartGestures;
    exports.initListChecklist = initListChecklist;
    exports.initMaterialButtons = initMaterialButtons;
    exports.initNavbarScroll = initNavbarScroll;
    exports.printChart = printChart;
    exports.toast = toast;
    exports.version = version;

    return exports;

})({});
