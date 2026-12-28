# Display a Post (next)

Turn the reader trial into the page that renders a feed post, and have the home page link to it. Whatever the top level list page becomes, it will link here, so this shouldn't depend on how that page is designed.

- Route: `display/<feed>`, which renders an entry from that feed. It also needs something to say which entry, e.g. `display/<feedId>/<postId>`.
- Clicking a post on the home page or a feed's page opens it here instead of in a new tab. Keep a link to the original page, and keep recording that the post was opened.
- PDF posts go through the reflow engine, as in the reader trial.
- Most posts are HTML, which the reflow engine can't take directly because it works on pictures of pages. Decide between letting the browser lay them out and rendering them to pages first.
- Some feeds only include a summary, so the full article has to be fetched from the post's page.
- The reader trial page and its link go away once this works. Its file picker and side-by-side view may still be useful for debugging reflow.

## After that

Get this working on real feeds first, then decide which of these matter:

- The first load is slow. The dev server sends the whole icon library for three icons, and nothing is compressed.
- On the tablet, the page can scroll past its end, which throws off tap positions. Not reproduced in an emulated tablet.
- The engine guesses words from the gaps between letters, which splits URLs and some words. Try giving it the word positions from the PDF's own text.
- Figures get cut up and rearranged, especially with large text.
- Footnotes aren't clickable.
