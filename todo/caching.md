# Caching

Each post has a folder with its content: `feed.html` from the feed, and `site.html` or `site.pdf` from the page it links to. Site files are removed when they take up too much space: posts marked as done first, then the least recently used. Files over 20 MB have a limit of their own. `cache.db` lists the files, and holds the plain text of each post.

## Next

- Download images into each post's folder. Until then they load from the web, so they're missing offline, and sites can see when a post is read. It also makes display depend less on a browser. Images should count toward the space limits.
- On a phone, choose where content goes: the system's cache folder, which may be emptied when space is low, or a persistent folder with our own "Delete downloads" button.
- Very large PDFs are loaded into memory whole, both to download and to open. Stream them if that becomes a problem.
- Drop the `post_body` table, which is empty once existing posts have moved to files.
- A post that was never opened counts as used when it was saved. The first run prepares the newest posts first, so if it goes over the limit, those are also the first to go.
