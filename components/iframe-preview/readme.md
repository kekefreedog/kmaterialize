# IframePreview

Use `IframePreview` for a trusted HTML fragment such as an email or report. The toolbar sits above the document. By default it offers **Copy content**, **Open in new tab** and **Download HTML**.

## HTML

Load Kmaterialize and the Material Icons font. Call `AutoInit()` after the markup is in the document.

```html
<div class="iframe-preview" data-title="Report" data-filename="report.html">
  <template>
    <p>Review <strong>three bookings</strong> this week.</p>
  </template>
</div>
```

Set `--iframe-preview-height` on the host to change the default height of `24rem`.

## Custom actions

Give the host the `no-autoinit` class when initializing it yourself. List built-in action names and custom button objects in the desired order. Omit an action to hide it. Pass an empty array for a read-only preview without buttons.

```html
<div class="iframe-preview no-autoinit" id="report"></div>
<output id="report-count"></output>
```

```ts
import { IframePreview } from 'kmaterialize';

// Add a word count action between the copy and open controls
const preview = IframePreview.init(document.querySelector<HTMLElement>('#report')!, {
  title: 'Report',
  filename: 'report.html',
  html: '<p>Review <strong>three bookings</strong> this week.</p>',
  buttons: [
    'copy',
    {
      id: 'count',
      label: 'Count words',
      icon: 'calculate',
      onClick: ({ frame }) => {
        // Count words in the rendered document
        const words = frame.contentDocument?.body.innerText.match(/\S+/g) ?? [];

        // Update the host page
        document.querySelector('#report-count')!.textContent = String(words.length);
      }
    },
    'open',
    'download'
  ]
});
```

Custom callbacks receive `frame`, `button` and an `AbortSignal` named `signal`. Return a promise to disable the button while work is pending. Call `preview.destroy()` when removing the view. This cancels the signal, removes the tooltips and restores the original nodes.

Each action emits a bubbling `iframeaction` event on the host with `detail.action` and `detail.success`. For open and download, success means the browser received the request. Browser settings determine whether the user gets a new tab or saves the file.

## Content and clipboard

Set `allowDataImages: true` to display embedded images such as a chart from `canvas.toDataURL('image/png')`. Images are disabled by default. Remote images remain blocked, and the same policy applies to the separate tab and downloaded file.

Supply trusted local HTML. Escape dynamic values before interpolation. The component uses a sandboxed `srcdoc` and restricts scripts, forms and remote assets. It does not sanitize arbitrary HTML or read third-party pages.

Copy uses the shared `copyContent` helper. Its default `html` format offers formatted HTML and plain text together in one clipboard item. Set `copyFormat: 'text'` or `data-copy-format="text"` on the host for plain text only. Browsers with only `writeText` receive plain text. Clipboard access requires browser permission and a secure context. Open and download use the original HTML document with a temporary local object URL. Toolbar controls are excluded from all three actions.

## Copy buttons outside the preview

Use `data-copy-target` with a rendered HTML element, a readable iframe or the preview host. Inputs and textareas always copy their current literal value, including angle brackets. The button dispatches `inputcopy` with `detail.success`.

```html
<div id="message"><b>Dates</b> <mark>12–16 May</mark></div>
<button type="button" data-copy-target="#message" data-copy-format="html">Copy formatted</button>
<button type="button" data-copy-target="#message" data-copy-format="text">Copy as text</button>
```

For custom controls, call `await copyContent(element, 'html')` or `await copyContent(element, 'text')` from the click handler. The exported helper rejects when clipboard access fails or a document is inaccessible.
