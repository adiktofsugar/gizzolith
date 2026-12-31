# Search

The plain text of every post's main content, including PDFs, is in `content_text` in `cache.db`. Search can be built from that alone, without opening the posts again.

- Full-text search with SQLite's FTS5.
- Similarity search with embeddings, stored beside the text. Needs a choice of model, and of whether it runs on the device.
- Filter by tag, feed, title and author. Tags and the list of all posts have no page of their own, so this is the only way to them.
- OCR for scans without a text layer, which have no word count and can't be searched.
- Languages written without spaces, such as Chinese, are undercounted, and FTS5's default tokenizer has the same problem. `Intl.Segmenter` may help with counting.
