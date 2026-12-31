# Kagi feed search

Search the blogs in [Kagi's Small Web list](https://github.com/kagisearch/smallweb) as well as Feedly. It's a public, MIT-licensed list of about 47,600 feeds, separate from Kagi's paid search, so it needs no account or key. Searches would run on the device, so they'd stay private and work offline or without Feedly.

`smallweb.txt` is only feed addresses. Matching those finds 2 feeds for "woodworking", and nothing for "julia evans", whose blog is `jvns.ca`. So a weekly job reads each feed's title and description, and publishes them as one file that the app downloads.

This needs the repository to be public, so that the app can download the file without logging in.

## What the feeds say

From one request each to 200 random feeds, in December 2026:

- 187 could be read. Of those, 186 have a title and 157 have a description.
- They took 12 seconds with 25 at once, so the whole list would take about 50 minutes, nearly all of it waiting for sites.
- They're 57 KB on average, because feeds include their posts. That would be about 2.6 GB for the whole list, but the title and description normally come before the posts, so the job can stop reading there. At 8 KB each it would be under 0.4 GB.

## The job

A GitHub Actions workflow that runs once a week, and by hand.

1. Download `smallweb.txt` and the last index.
2. Read the start of each feed, up to the first post, with a limit on size and time. Limit requests to the same host, since many blogs share one, such as `blogspot.com`. Use a user agent that links to a page about the job.
3. Save the address, title, description (shortened if it's long) and site address. If a feed can't be read, keep what the last index said.
4. Compress the index and upload it to a GitHub release with a fixed tag, replacing the last one. Its address then never changes, and nothing is committed. Fail instead if the index is much smaller than the last one.
5. Run `gh workflow enable` on itself, even if an earlier step failed. GitHub turns off scheduled workflows in public repositories after 60 days without activity, which seems to mean commits, and this should restart the countdown. It needs the `actions: write` permission. Check GitHub's current documentation for both when building this.

The index should be about 5 MB before compression.

If the job is turned off anyway, the app keeps working with the last index until someone turns it back on.

## In the app

1. Download the index the first time someone searches, then check for a new one at most once a week. Keep the old one if that fails.
2. Save it in `cache.db`, with an FTS5 table over the title, description and domain. Rank matches in the title highest. This needs a migration in `migrations.ts`.
3. Return `FoundFeed`s, the same as Feedly's but without subscribers. The dialog and adding a feed then work unchanged.
4. Rename today's `FeedSearch` to `FeedlySearch`, add `SmallWebSearch`, and make `FeedSearch` ask both. Only report an error if both fail.
5. Show these results in a section of their own, because Feedly's terms require keeping its order. Leave out feeds that Feedly also found, ignoring `http:` or `https:` as `AddFeedStore.isAdded` does.

All of this belongs in core. The job would be a package of its own that uses core's `FeedParser`, which may need a way to read a feed that's been cut short.
