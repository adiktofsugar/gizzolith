# Display a Post

`/display/<feedId>/<postId>` shows a post. The browser lays out HTML posts, and PDFs go through k2pdfopt, which reflows them into one long scroll. Tapping a PDF opens the original page at that spot.

## Next

Decide which of these matter:

- Articles fetched from a post's page aren't saved, so they're downloaded again each time.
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
