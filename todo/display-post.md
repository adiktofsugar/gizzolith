# Display a Post

`/display/<feedId>/<postId>` shows a post. Each post has one main content: what its feed embeds, or what it links to. `MainContent` in core decides which, and `ContentQueue` prepares it in the background after a refresh, so opening a post downloads nothing. The feed's version is used when the site adds nothing to it. The post's menu can switch to the other version, or decide again. The browser lays out HTML posts, and PDFs go through k2pdfopt, which reflows them into one long scroll. While "Peek at original" is on, tapping a PDF opens the original page at that spot. Otherwise, tapping a citation, a footnote's marker or a mention of a figure shows what it refers to. Zotero's document-worker finds those, and our own `footnotes.ts` adds footnotes it misses.

## Next

Decide which of these matter:

- Sites that add a little boilerplate to a short post are preferred over the feed, because it's more than 2% new words. The result is the same post with a few stray lines.
- Posts for paying subscribers show the site's notice about that, when their feed has only a title.
- `DisplayStore` could move to core, now that it doesn't depend on the browser.
- In articles, footnotes and citations only work when the page links them. A plain "[12]" with a list of references at the end can't be tapped.
- xkcd's hover text can't be read on a tablet.
- The first load is slow. The dev server sends the whole icon library for three icons, and nothing is compressed.
- On the tablet, the page can scroll past its end, which throws off tap positions. Not reproduced in an emulated tablet.
- links to feeds we've subscribed to can be rewritten to go to our version?

In PDFs:

- Drawing a page blocks scrolling for 100-200 ms on a desktop computer. If that stutters on the tablet, move the engine to a web worker.
- Sentences break where the original page ended, since pages are reflowed one at a time.
- The engine guesses words from the gaps between letters, which splits URLs and some words. Try giving it the word positions from the PDF's own text.
- Joining lines drops the hyphen at a line's end, even from words that need it, like "parameter-free".
- Text in the margin, like arXiv's sideways stamp, gets mixed into the lines beside it.
- Figures and tables get cut up and rearranged, especially with large text.
- Citations with letters, like "[HHP93]", aren't found unless the PDF links them. Zotero's worker recognizes the entries but not that kind of key, so matching keys to entry labels in our adapter may be enough.
- Mentions of tables with Roman numerals, like "Table II", aren't found either. In some papers, most mentions of figures are missed too: 1 was found in the BERT paper, which has at least 12.
- A few citations are wrong. "September 2024" in a report was taken for one, and so was a "(33)" in a figure's caption.
- Pages set in a fixed-width font are taken for code, so nothing on them is found.
- Links inside a PDF that go to a section or anything else besides a citation, footnote or figure can't be tapped.
- Tapping a mention of a figure shows its caption, but not the figure.
- A web address split between lines isn't a link when it's unclear whether the next line belongs to it.
- Footnotes that only our own matcher finds are cut off where they continue in another column or on the next page.
- References are found again each time a PDF is opened, which takes a second or two on a desktop computer. The result is plain JSON, so it could be saved. Time and memory haven't been checked on the tablet.
- The production build includes Zotero's worker and its models, but finding references has only been tried with the dev server.
- Pages are always black on white, even in dark mode.

## Open posts where reading stopped

Open a post at the percentage it's been read to, instead of at the top.

- The percentage is the furthest point that reached the bottom of the window, so scroll until that point is at the bottom again.
- One jump isn't enough. Images and PDF pages change height as they load, so the place has to be found again each time until the reader scrolls.
- Scrolling there shouldn't count as reading, or the percentage could creep up each time a post is opened.
- A post that's been read to the end opens at the end. The Reset button is how to start over.
