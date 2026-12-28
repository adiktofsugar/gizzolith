import { FeedStore } from "@feed-reader/core";
import { Group, Select, Stack, TextInput } from "@mantine/core";
import { useDebouncedValue } from "@mantine/hooks";
import { observer } from "mobx-react-lite";
import { useSearchParams } from "react-router";
import { PostTable } from "./PostTable.tsx";
import { useService } from "./service-context.ts";

const TYPING_PAUSE_MS = 150;

export const AllPostsPage = observer(function AllPostsPage() {
  const store = useService(FeedStore);
  // Kept in the address so going back from a feed page returns to the same filtered list.
  const [searchParams, setSearchParams] = useSearchParams();
  const text = searchParams.get("text") ?? "";
  const feedParam = searchParams.get("feed");
  const [settledText] = useDebouncedValue(text, TYPING_PAUSE_MS);

  function setFilter(name: "text" | "feed", value: string | null): void {
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (value) next.set(name, value);
        else next.delete(name);
        return next;
      },
      { replace: true },
    );
  }

  const feedOptions = store.feeds.map((feed) => ({ value: String(feed.id), label: feed.title }));
  const isFiltered = Boolean(text || feedParam);
  const hasFeeds = store.feeds.length > 0;
  const emptyMessage = !hasFeeds ? "Add a feed to get started." : isFiltered ? "No posts match." : "No posts yet.";

  return (
    <Stack>
      <Group grow preventGrowOverflow={false}>
        <TextInput
          type="search"
          aria-label="Filter posts"
          placeholder="Filter by title, author or feed"
          value={text}
          onChange={(event) => setFilter("text", event.currentTarget.value)}
        />
        <Select
          aria-label="Feed"
          placeholder="All feeds"
          searchable
          clearable
          data={feedOptions}
          value={feedParam}
          onChange={(value) => setFilter("feed", value)}
        />
      </Group>
      <PostTable
        filter={{ text: settledText, feedId: feedParam ? Number(feedParam) : undefined }}
        emptyMessage={emptyMessage}
      />
    </Stack>
  );
});
