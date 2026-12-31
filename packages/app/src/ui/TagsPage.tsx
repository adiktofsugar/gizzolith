import { Anchor, Group, Stack, Text, Title } from "@mantine/core";
import { observer } from "mobx-react-lite";
import { Link, useParams } from "react-router";
import { LoadStatus } from "./LoadStatus.tsx";
import { PostTable } from "./PostTable.tsx";
import { useTags } from "./use-tags.ts";

export const TagsPage = observer(function TagsPage() {
  const store = useTags();
  return (
    <Stack>
      <Title order={2}>Tags</Title>
      <LoadStatus
        errorTitle="Couldn't load your tags"
        error={store.asyncStates.load.error}
        isLoaded={store.isLoaded}
        onRetry={() => void store.load()}
      />
      {store.isLoaded && store.tags.length === 0 && <Text c="dimmed">Tags you add while reading a post are listed here.</Text>}
      <Group>
        {store.tags.map(({ name, postCount }) => (
          <Group key={name} gap={4}>
            <Anchor component={Link} to={`/tags/${encodeURIComponent(name)}`}>
              {name}
            </Anchor>
            <Text size="sm" c="dimmed">
              {postCount}
            </Text>
          </Group>
        ))}
      </Group>
    </Stack>
  );
});

export function TagPage() {
  const tag = useParams().tag ?? "";
  return (
    <Stack>
      <Anchor component={Link} to="/tags">
        All tags
      </Anchor>
      <Title order={2}>{tag}</Title>
      <PostTable filter={{ tag }} emptyMessage="No posts have this tag." />
    </Stack>
  );
}
