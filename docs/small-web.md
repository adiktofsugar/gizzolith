# Kagi Small Web

The app can search the blogs in [Kagi's Small Web list](https://github.com/kagisearch/smallweb) without asking a server.
Kagi only lists the feeds' addresses, so `pnpm update:small-web` also reads each feed's title and description. The result
is `packages/core/src/small-web-feeds.tsv`, which is committed and comes with the app.

Each line is a feed: its address, title, description, and its site's address if that's on another host.

## Updating it

Run `pnpm update:small-web`, then commit the file. It adds the feeds that are new in Kagi's list and removes the ones
that are gone. It doesn't read the others again, so their titles and descriptions stay as they were.

- **If it's interrupted,** run it again. It saves every 1000 feeds, and continues from there.
- **A feed that can't be read** is saved with only its address, after a second try. It can still be found by its host.
- **To read a feed again,** delete its line first. This does it for every feed without a title:

  ```sh
  sed -i '/^[^\t]*\t\t/d' packages/core/src/small-web-feeds.tsv
  ```

About a tenth of the feeds can't be read. Most of those sites are gone, and some refuse automated requests.
