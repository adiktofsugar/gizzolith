# Display a Post

`/display/<feedId>/<postId>` shows a post. It starts with the content embedded in the feed, and the post's own web page is fetched in the background. A switch under the title changes between them. Without embedded content, it goes straight to the web page. The browser lays out HTML posts, and PDFs go through k2pdfopt, which reflows them into one long scroll. Tapping a PDF opens the original page at that spot.

## Next

Decide which of these matter:

- Articles fetched from a post's page aren't saved, so they're downloaded again each time.
- Move the parts of displaying a post that aren't UI into core, most likely when fetched articles get saved:
  - `ArticleFetcher` and `DisplayStore` move. `DisplayStore` reads `URL.pathname`, which core's `web-globals.d.ts` would need.
  - `ArticleCleaner` stays in desktop because it needs a DOM. Core gets an abstract class for it, like `HttpFetcher`.
  - `footnotes.ts` and `NativeArticle` stay, since they work on the displayed page.
- xkcd's hover text can't be read on a tablet.
- The first load is slow. The dev server sends the whole icon library for three icons, and nothing is compressed.
- On the tablet, the page can scroll past its end, which throws off tap positions. Not reproduced in an emulated tablet.

In PDFs:

- Drawing a page blocks scrolling for 100-200 ms on a desktop computer. If that stutters on the tablet, move the engine to a web worker.
- Sentences break where the original page ended, since pages are reflowed one at a time.
- The engine guesses words from the gaps between letters, which splits URLs and some words. Try giving it the word positions from the PDF's own text.
- Joining lines drops the hyphen at a line's end, even from words that need it, like "parameter-free".
- Text in the margin, like arXiv's sideways stamp, gets mixed into the lines beside it.
- Figures and tables get cut up and rearranged, especially with large text.
- Footnotes aren't clickable.
- Pages are always black on white, even in dark mode.
