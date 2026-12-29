import { TinyNavbar, TinyNavbarOptions } from '../components/appbar/navbar-tiny';
export type { TinyNavbarOptions, TinyNavbarPosition } from '../components/appbar/navbar-tiny';
import { NavbarAutoHide, NavbarAutoHideOptions } from '../components/appbar/navbar-auto-hide';
export type { NavbarAutoHideOptions } from '../components/appbar/navbar-auto-hide';
import { OtpInput, type OtpInputOptions } from '../components/otp-input/otp-input';
import { MaskitoInput, type MaskitoInputOptions } from '../components/maskito-input/maskito-input';
import { RichTextarea, type RichTextareaOptions } from '../components/rich-textarea/rich-textarea';
import { IframePreview, type IframePreviewOptions } from '../components/iframe-preview/iframe-preview';
export type {
  IframePreviewAction,
  IframePreviewButton,
  IframePreviewOptions
} from '../components/iframe-preview/iframe-preview';
import { CodeCard, type CodeCardOptions } from '../components/code-card/code-card';
export type { CodeCardOptions } from '../components/code-card/code-card';
/* eslint-disable @typescript-eslint/no-unused-vars */
import { Autocomplete, AutocompleteOptions } from '../components/search/autocomplete';
import { Popup } from '../components/popup/popup';
export { ImageViewer } from '../components/image-viewer/image-viewer';
export type {
  ImageViewerContext,
  ImageViewerItem,
  ImageViewerOptions
} from '../components/image-viewer/image-viewer';
export { CookieConsent } from '../components/cookie-consent/cookie-consent';
export type {
  CookieCategory,
  CookieCloseReason,
  CookieConsentStorage,
  CookieFallbackReason,
  CookieTranslation,
  CookieConsentLabels,
  CookieConsentOptions,
  CookiePreferences
} from '../components/cookie-consent/cookie-consent';
import { Loading, LoadingOptions } from '../components/loading/loading';
import { Alert, AlertOptions } from '../components/alert/alert';
import { Gantt, GanttOptions } from '../components/gantt/gantt';
export type { GanttOptions, GanttTask, GanttView, GanttTone, GanttEditAction, GanttTaskChange, GanttProgressMeter, GanttDependencyChange } from '../components/gantt/gantt';
import { Kanban, KanbanOptions } from '../components/kanban/kanban';
import { FloatingActionButton, FloatingActionButtonOptions } from '../components/button/buttons';
import { Cards, CardsOptions } from '../components/card/cards';
import { Carousel, CarouselOptions } from '../components/carousel/carousel';
import { Chips, ChipsOptions } from '../components/chip/chips';
import { Collapsible, CollapsibleOptions } from '../components/collapsible/collapsible';
import { Datepicker, DatepickerOptions } from '../components/datepicker/datepicker';
import { Dropdown, DropdownOptions } from '../components/dropdown/dropdown';
import { Forms } from '../components/textfield/forms';
export { copyContent, type CopyFormat } from '../components/textfield/input-copy';
import { Materialbox, MaterialboxOptions } from '../components/dialog/materialbox';
import { Modal, ModalOptions } from '../components/dialog/modal';
import { FormSelect, FormSelectOptions } from '../components/textfield/select';
import { Sidenav, SidenavOptions } from '../components/navigation-drawer/sidenav';
import { Slider, SliderOptions } from '../components/carousel/slider';
import { Tabs, TabsOptions } from '../components/tabs/tabs';
import { Timepicker, TimepickerOptions } from '../components/timepicker/timepicker';
import { Toast, ToastOptions } from '../components/snackbar/toasts';
import { Tooltip, TooltipOptions } from '../components/tooltip/tooltip';
import { Range, RangeInterval } from '../components/slider/range';
import { Toolbar, ToolbarOptions } from '../components/toolbar/toolbar';
export type { ToolbarOptions } from '../components/toolbar/toolbar';
import { SearchInput, type SearchInputOptions } from '../components/search-input/search-input';
export type { SearchInputOptions } from '../components/search-input/search-input';
import { PasswordInput, PasswordInputOptions } from '../components/password-input/password-input';
import { NumberInput, NumberInputOptions } from '../components/number-input/number-input';
import { ColorInput, ColorInputOptions } from '../components/color-input/color-input';
import { AirDatepickerField, AirDatepickerFieldOptions } from '../components/air-datepicker/air-datepicker';
import { FileInput, FileInputOptions } from '../components/file-input/file-input';
import { TomSelectField, TomSelectFieldOptions } from '../components/tom-select/tom-select-field';

import { TapTarget, TapTargetOptions } from './tapTarget';
import { CharacterCounter /*, CharacterCounterOptions*/ } from './characterCounter';
import { Parallax, ParallaxOptions } from './parallax';
import { Pushpin, PushpinOptions } from './pushpin';
import { ScrollSpy, ScrollSpyOptions } from './scrollspy';
import { Waves } from './waves';
import { Utils } from './utils';
import { Component } from './component';
/* eslint-enable @typescript-eslint/no-unused-vars */

export type { FloatingPopupOptions, PopupBounds } from '../components/popup/popup-floating';
export type { PopupOptions, PopupResult } from '../components/popup/popup';
export type { ToastOptions } from '../components/snackbar/toasts';

export {
  TinyNavbar,
  NavbarAutoHide,
  OtpInput,
  MaskitoInput,
  RichTextarea,
  CodeCard,
  IframePreview,
  Popup,
  Loading,
  Alert,
  Kanban,
  Gantt,
  Autocomplete,
  FloatingActionButton,
  Cards,
  Carousel,
  CharacterCounter,
  Chips,
  Collapsible,
  Datepicker,
  Dropdown,
  Forms,
  Materialbox,
  Modal,
  Parallax,
  Pushpin,
  ScrollSpy,
  FormSelect,
  Sidenav,
  Slider,
  Tabs,
  TapTarget,
  Timepicker,
  Toast,
  Tooltip,
  Waves,
  Range,
  RangeInterval,
  Toolbar,
  SearchInput,
  PasswordInput,
  NumberInput,
  ColorInput,
  AirDatepickerField,
  FileInput,
  TomSelectField
};

export const version = '2.3.3';

/**
 * Convenience helper matching v1's `M.toast({...})` call, since Toast is a
 * class in v2 with no bare functional equivalent of its own.
 */
export function toast(options: Partial<ToastOptions>): Toast {
  return new Toast(options as ToastOptions);
}

export interface AutoInitOptions {
  TinyNavbar?: Partial<TinyNavbarOptions>;
  NavbarAutoHide?: Partial<NavbarAutoHideOptions>;
  OtpInput?: Partial<OtpInputOptions>;
  MaskitoInput?: Partial<MaskitoInputOptions>;
  RichTextarea?: Partial<RichTextareaOptions>;
  CodeCard?: Partial<CodeCardOptions>;
  IframePreview?: Partial<IframePreviewOptions>;
  Loading?: Partial<LoadingOptions>;
  Alert?: Partial<AlertOptions>;
  Kanban?: Partial<KanbanOptions>;
  Gantt?: Partial<GanttOptions>;
  Autocomplete?: Partial<AutocompleteOptions>;
  Cards?: Partial<CardsOptions>;
  Carousel?: Partial<CarouselOptions>;
  Chips?: Partial<ChipsOptions>;
  Collapsible?: Partial<CollapsibleOptions>;
  Datepicker?: Partial<DatepickerOptions>;
  Dropdown?: Partial<DropdownOptions>;
  Materialbox?: Partial<MaterialboxOptions>;
  Modal?: Partial<ModalOptions>;
  Parallax?: Partial<ParallaxOptions>;
  Pushpin?: Partial<PushpinOptions>;
  ScrollSpy?: Partial<ScrollSpyOptions>;
  FormSelect?: Partial<FormSelectOptions>;
  Sidenav?: Partial<SidenavOptions>;
  Tabs?: Partial<TabsOptions>;
  TapTarget?: Partial<TapTargetOptions>;
  Timepicker?: Partial<TimepickerOptions>;
  Tooltip?: Partial<TooltipOptions>;
  FloatingActionButton?: Partial<FloatingActionButtonOptions>;
  Toolbar?: Partial<ToolbarOptions>;
  SearchInput?: Partial<SearchInputOptions>;
  PasswordInput?: Partial<PasswordInputOptions>;
  NumberInput?: Partial<NumberInputOptions>;
  ColorInput?: Partial<ColorInputOptions>;
  AirDatepickerField?: Partial<AirDatepickerFieldOptions>;
  FileInput?: Partial<FileInputOptions>;
  TomSelectField?: Partial<TomSelectFieldOptions>;
}

/**
 * Automatically initialize components.
 * @param context Root element to initialize. Defaults to `document.body`.
 * @param options Options for each component.
 */
export function AutoInit(context: HTMLElement = document.body, options?: Partial<AutoInitOptions>) {
  // Collect eligible component elements
  const registry = {
    TinyNavbar: context.querySelectorAll('.navbar-tiny:not(.no-autoinit)'),
    NavbarAutoHide: context.querySelectorAll('.navbar-hide-on-scroll:not(.no-autoinit)'),
    OtpInput: context.querySelectorAll('input[data-otp]:not(.no-autoinit)'),
    MaskitoInput: context.querySelectorAll('input[data-maskito]:not([data-otp]):not(.no-autoinit)'),
    RichTextarea: context.querySelectorAll('textarea[data-editor="quill"]:not(.no-autoinit)'),
    CodeCard: context.querySelectorAll('.code-card:not(.no-autoinit)'),
    IframePreview: context.querySelectorAll('.iframe-preview:not(.no-autoinit)'),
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

  // Keep an explicitly configured preview and its custom actions intact
  registry.IframePreview.forEach((element: HTMLElement) => {
    // Enhance only previews without an active instance
    if (!IframePreview.getInstance(element)) {
      // Read the local template and any configured controls
      IframePreview.init(element, options?.IframePreview ?? {});
    }
  });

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

// Reusable components formerly hosted in the documentation project.
export * from '../components/extensions/material-buttons';
export * from '../components/extensions/list';
export * from '../components/extensions/org-chart';
export * from '../components/extensions/card-drag-handles';
export * from '../components/extensions/chart-connections';
export * from '../components/extensions/chart-gestures';
export * from '../components/extensions/chart-print';
export { default as Kmcomponent } from '../components/extensions/web/kmcomponent';
export * from '../components/extensions/web/kmcomponent';
export { default as CrazyButton } from '../components/extensions/web/crazy-button';

export { default as CrazyLoading, LoadingScreenBtn } from '../components/extensions/web/crazy-loading';

export { initNavbarScroll } from '../components/appbar/navbar-scroll';

export type { PopupStep, PopupStepContext, PopupStepConfirmationOptions, PopupStepsOptions } from '../components/popup/popup-stepper';

export type { RangeOptions, RangeIntervalOptions } from '../components/slider/range';

export type { RichTextareaOptions } from '../components/rich-textarea/rich-textarea';

export type { MaskitoInputOptions } from '../components/maskito-input/maskito-input';

export type { OtpInputOptions } from '../components/otp-input/otp-input';

export { Editor } from '../components/editor/editor';
export type { EditorData, EditorDataSource, EditorTemplate, EditorSelectSettings, EditorEngine, EditorHelpers, EditorOptions } from '../components/editor/editor';

export type { EditorSpreadsheetColumn, EditorSpreadsheetResult } from '../components/editor/spreadsheet-view';

// Specialized writing and visual planning components.
export { ScriptEditor } from '../components/script-editor/script-editor';
export type { ScriptEditorOptions, ScriptEditorSelection } from '../components/script-editor/script-editor';
export { ScreenplayEditor } from '../components/screenplay-editor/screenplay-editor';
export type { ScreenplayEditorOptions, ScreenplayDocument, ScreenplayBlock, ScreenplayBlockType, ScreenplayZoom } from '../components/screenplay-editor/screenplay-editor';
export { Storyboard } from '../components/storyboard/storyboard';
export type { StoryboardOptions, StoryboardShot } from '../components/storyboard/storyboard';
export type { EditorToolbar } from '../components/editor-common/toolbar';
