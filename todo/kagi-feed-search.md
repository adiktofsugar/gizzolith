# Kagi feed search

Searching [Kagi's Small Web list](https://github.com/kagisearch/smallweb) works, by words and by meaning. `docs/small-web.md` describes it. This is what's left.

## Finish it

- [ ] Try it in the real app, on Windows and on the tablet. It's only been tried in a browser on a desktop computer, where the list took about a second to load and each letter 20-50 ms. If typing stutters on the tablet, wait for a pause before searching, or move the search to a web worker.
- [ ] Decide what to do with the source switch, which was only for comparing. Either keep it, choose one source, or show both. If both, give each a section of its own, because Feedly's terms require keeping its order, and leave out feeds that are in both, ignoring `http:` or `https:` as `AddFeedStore.isAdded` does.
- [ ] Show the licenses in the app. Kagi's list and the word vectors are both MIT, which requires including the notice. They're in the repository, as `small-web-feeds.LICENSE.txt` and `small-web-word-vectors.LICENSE.txt`, but not in what's installed.
- [ ] See if "ai" can find blogs about transformers. It mostly finds the ones that say "AI". "transformers" does find machine learning blogs.

## Keep it current

`pnpm update:small-web` only reads new feeds. The others keep the title, description and vector from when they were first read, even if the blog has changed. Reading a few thousand of the oldest each time would fix that, but needs the date each was read.

Someone has to run it, and the app only gets the result with its next version. A GitHub Actions workflow could do both instead, once a week:

1. Download the last list and vectors from a GitHub release with a fixed tag, and run the update script on them.
2. Upload both as one file, so that the app can't get a list with another version's vectors. Compressed, they're about 9 MB. Include the word vectors' version, because the app's own have to match. The update script already fails if Kagi's list is suddenly much shorter.
3. Run `gh workflow enable` on itself, even if an earlier step failed. GitHub turns off scheduled workflows in public repositories after 60 days without activity. Check its current documentation when building this.

The app would check for a new file at most once a week, when someone searches, and keep what it has if that fails. The one that comes with the app would still be there for the first search, and for when it's offline. `SMALL_WEB_FEEDS` and `SMALL_WEB_FEED_VECTOR_BYTES` are the only places that would have to change to use the download.

Git's history isn't a reason to hurry. It packs small changes to the vectors well, even though they're binary: in a test, each update that added 100 feeds and removed 50 took about 45 KB. Reading every feed again, or changing the model, would add about 7 MB for good.
