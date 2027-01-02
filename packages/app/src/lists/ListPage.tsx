import { Anchor, Stack, Text, Title } from "@mantine/core";
import { observer } from "mobx-react-lite";
import { Link, useParams } from "react-router";
import { LoadStatus } from "../ui/LoadStatus.tsx";
import { PostTable } from "../ui/PostTable.tsx";
import { useSavedLists } from "./use-saved-lists.ts";

export const ListPage = observer(function ListPage() {
  const listId = Number(useParams().listId);
  const store = useSavedLists();
  const list = store.lists.find((candidate) => candidate.id === listId);
  const { load } = store.asyncStates;

  return (
    <Stack>
      <Anchor component={Link} to="/lists" size="sm">
        All lists
      </Anchor>
      <LoadStatus
        errorTitle="Couldn't load this list"
        error={load.error}
        isLoaded={store.isLoaded}
        onRetry={() => void store.load()}
      />
      {store.isLoaded && !list && <Text>This list doesn't exist.</Text>}
      {list && (
        <>
          <Title order={2}>{list.name}</Title>
          <PostTable filter={{ listId }} emptyMessage="Nothing here yet. You can add a post at its end." />
        </>
      )}
    </Stack>
  );
});
