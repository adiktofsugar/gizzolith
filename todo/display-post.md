# Display a Post

`/display/<feedId>/<postId>` shows a post. HTML posts have two views to compare, and PDFs go through the reflow engine.

## Next: choose a view for HTML posts

- **Native**: the browser lays out the cleaned HTML, and the page scrolls.
- **KOReader**: CREngine, KOReader's engine for HTML and EPUB, draws pages.

Read real posts in both, on the tablet, then remove the one that loses. If native wins, CREngine is still the way to show EPUBs.

Known gaps in the KOReader view:

- The page is a picture, so there's no selecting text, finding in page or screen reader support.
- Nothing shows until every image has downloaded.
- Text in an SVG that brings its own font is drawn in another font, and can be cut off.
- It's always black on white, even in dark mode.

## After that

Decide which of these matter:

- Articles fetched from a post's page aren't saved, so they're downloaded again each time.
- xkcd's hover text can't be read on a tablet.
- The first load is slow. The dev server sends the whole icon library for three icons, and nothing is compressed.
- On the tablet, the page can scroll past its end, which throws off tap positions. Not reproduced in an emulated tablet.
- In PDFs, the engine guesses words from the gaps between letters, which splits URLs and some words. Try giving it the word positions from the PDF's own text.
- Figures in PDFs get cut up and rearranged, especially with large text.
- Footnotes in PDFs aren't clickable.
