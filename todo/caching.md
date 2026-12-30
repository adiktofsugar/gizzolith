# Caching

Each post has a folder with its content: `feed.html` from the feed, `site.html` or `site.pdf` from the page it links to, and an `image-<hash>` for each image, named by a hash of its web address. The HTML keeps the original addresses, and saved images are swapped in when a post is shown. One that's missing loads from the web, and is saved for next time. An image that links to another size of itself opens the saved one. Video and audio stay online, and load nothing until they're played.

Everything but `feed.html` is removed when it takes up too much space, a whole post at a time: posts marked as done first, then the least recently used. A post that was never opened counts as used on its own date. Files over 20 MB have a limit of their own. `cache.db` lists the files, and holds the plain text of each post.

## Next

- On a phone, choose where content goes: the system's cache folder, which may be emptied when space is low, or a persistent folder with our own "Delete downloads" button.
- Very large PDFs are loaded into memory whole, both to download and to open. Stream them if that becomes a problem.
