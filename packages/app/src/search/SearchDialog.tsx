import { FeedStore, type SearchResult, SearchStore } from "@feed-reader/core";
import { Spotlight, useSpotlight } from "@mantine/spotlight";
import { IconArticle, IconRss, IconSearch } from "@tabler/icons-react";
import { observer } from "mobx-react-lite";
import { useEffect } from "react";
import { type Location, useLocation, useNavigate } from "react-router";
import { LoadStatus } from "../ui/LoadStatus.tsx";
import { useService } from "../ui/hooks.ts";
import { searchDialogStore } from "./search-dialog.ts";
import classes from "./SearchDialog.module.css";

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });

/** Where a post's "Back to posts" should lead. A post that was found from another post goes back to that one's list. */
function findListAddress({ pathname, search, state }: Location): string {
  const isPost = pathname.startsWith("/display/");
  if (!isPost) return `${pathname}${search}`;
  return (state as { listAddress?: string } | null)?.listAddress ?? "/";
}

function ResultRow({ result }: { result: SearchResult }) {
  const navigate = useNavigate();
  const location = useLocation();
  const classNames = { actionLabel: classes.label };

  if (result.type === "feed") {
    const { id, title } = result.feed;
    return (
      <Spotlight.Action
        classNames={classNames}
        leftSection={<IconRss size={20} />}
        label={title}
        rightSection="Feed"
        onClick={() => void navigate(`/feeds/${id}`)}
      />
    );
  }
  const { id, feedId, title, feedTitle, date } = result.post;
  const listAddress = findListAddress(location);
  return (
    <Spotlight.Action
      classNames={classNames}
      leftSection={<IconArticle size={20} />}
      label={title}
      description={`${feedTitle} · ${dateFormat.format(date)}`}
      rightSection="Post"
      onClick={() => void navigate(`/display/${feedId}/${id}`, { state: { listAddress } })}
    />
  );
}

function keyOf(result: SearchResult): string {
  return result.type === "feed" ? `feed-${result.feed.id}` : `post-${result.post.id}`;
}

const SearchResults = observer(function SearchResults() {
  const store = useService(SearchStore);
  const { query, results, isLoaded } = store;
  const { load } = store.asyncStates;

  if (!query.trim()) return null;
  return (
    <>
      <LoadStatus
        errorTitle="Couldn't load posts to search"
        error={load.error}
        isLoaded={isLoaded}
        onRetry={() => void store.load()}
      />
      {results.length > 0 && (
        <Spotlight.ActionsList aria-label="Search results">
          {results.map((result) => (
            <ResultRow key={keyOf(result)} result={result} />
          ))}
        </Spotlight.ActionsList>
      )}
      {results.length === 0 && isLoaded && (
        <Spotlight.Empty role="status">No feeds or posts match “{query.trim()}”</Spotlight.Empty>
      )}
    </>
  );
});

export const SearchDialog = observer(function SearchDialog() {
  const store = useService(SearchStore);
  const { revision } = useService(FeedStore);
  const { opened } = useSpotlight(searchDialogStore);

  useEffect(() => {
    if (opened) void store.load();
  }, [store, opened, revision]);

  return (
    <Spotlight.Root
      store={searchDialogStore}
      query={store.query}
      onQueryChange={(query) => store.setQuery(query)}
      scrollable
      maxHeight="70dvh"
    >
      <Spotlight.Search
        aria-label="Search feeds and post titles"
        placeholder="Search feeds and post titles"
        leftSection={<IconSearch size={20} />}
        autoCapitalize="none"
        autoCorrect="off"
      />
      <SearchResults />
    </Spotlight.Root>
  );
});
