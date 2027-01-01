# Kagi Small Web

The app can search the blogs in [Kagi's Small Web list](https://github.com/kagisearch/smallweb) without asking a server.
Kagi only lists the feeds' addresses, so `pnpm update:small-web` also reads each feed. These files in `packages/core/src`
are committed and come with the app:

- **`small-web-feeds.tsv`** has a line for each feed: its address, title, description, and its site's address if that's on
  another host.
- **`small-web-vectors.bin`** has what each feed is about, as 256 bytes, in the same order as the lines. Don't edit the
  list by hand, because the vectors would no longer match it.
- **`small-web-word-vectors.bin`** and `small-web-word-vectors-tokenizer.json` are the model that made those vectors.

## Searching

A search merges two rankings. One has the feeds with the words that were typed, and the other has the feeds about the same
thing, so that "how to fix bikes" finds blogs about cycling. The second compares vectors: 256 numbers that are similar
for texts with similar meanings. A feed's vector comes from its title and description, and equally from the titles of its
latest 20 posts.

Only words that are in the title, address or description of at least 3 feeds are searched for by meaning. The model splits
the rest into fragments, and would compare how they're spelled.

The model is [potion-base-8M](https://huggingface.co/minishlab/potion-base-8M), which has a fixed vector for each word
and averages them. In a test with 20 searches, it did as well as small transformers and as versions 4 times its size.
Smaller ones did worse. `pnpm --filter @feed-reader/core update:small-web-word-vectors` downloads it again and makes it
4 times smaller, with a byte per number. Every feed has to be read again after changing the model.

## Updating it

Run `pnpm update:small-web`, then commit the files. It adds the feeds that are new in Kagi's list and removes the ones
that are gone. It doesn't read the others again, so their titles, descriptions and vectors stay as they were.

- **If it's interrupted,** run it again. It saves every 1000 feeds, and continues from there.
- **A feed that can't be read** is saved with only its address, after a second try. It can still be found by its host.
- **To try the ones that couldn't be read again,** run `pnpm update:small-web --retry-unread`.
- **To read every feed again,** delete `small-web-feeds.tsv` first. It takes about an hour.

About a tenth of the feeds can't be read. Most of those sites are gone, and some refuse automated requests.
