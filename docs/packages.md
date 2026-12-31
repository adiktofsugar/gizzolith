# Packages

| Package | |
|---|---|
| `core` | The app's logic: stores, the library, fetching and reading posts. It exports `App`, which starts everything. |
| `app` | The app for Windows, Android and Linux. It has the user interface, and connects core to Tauri. |
| `reader-engine` | A library that reads PDFs and reflows their pages |
| `pdf-references` | A library that finds a PDF's footnotes, citations and links |

`app` depends on `core`, and both use the two libraries. `core` never depends on `app`.

## What goes in core

Everything that isn't user interface, or a connection to Tauri or the browser.

Core compiles without the DOM's types, so using a browser API there is an error. When it needs one, or something from
Tauri, it declares an abstract class such as `HttpFetcher` or `ImageAddresses`. The app implements it, and binds it in
`packages/app/src/platform/tauri-providers.ts`.

## `@feed-reader/core/pdf`

Importing the PDF reader loads MuPDF, which is 10 MB. It has its own entry point so that the app can start without it.
Only import values from there in code that's loaded lazily, such as `PdfArticle.tsx`.
