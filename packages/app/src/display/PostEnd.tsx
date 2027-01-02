import { DisplayStore, type PostDetails } from "@feed-reader/core";
import { Button, Group, Stack } from "@mantine/core";
import { IconRotate } from "@tabler/icons-react";
import { observer } from "mobx-react-lite";
import { useNavigate } from "react-router";
import { AddToList } from "../lists/AddToList.tsx";
import { SavedPlaces } from "../lists/SavedPlaces.tsx";
import { DoneButton } from "../ui/DoneButton.tsx";
import { ErrorAlert } from "../ui/ErrorAlert.tsx";
import { useService } from "../ui/hooks.ts";
import classes from "./DisplayPage.module.css";

const ResetButton = observer(function ResetButton() {
  const store = useService(DisplayStore);

  async function reset(): Promise<void> {
    const resetting = await store.resetReadPercent();
    if (resetting.isOk) window.scrollTo(0, 0);
  }

  return (
    <Button
      variant="default"
      size="md"
      leftSection={<IconRotate size={14} />}
      aria-label="Reset to 0% read"
      disabled={store.readPercent === 0}
      loading={store.asyncStates.resetReadPercent.isLoading}
      onClick={() => void reset()}
    >
      Reset
    </Button>
  );
});

/** What there is to do with a post after reading it. */
export const PostEnd = observer(function PostEnd({ post }: { post: PostDetails }) {
  const store = useService(DisplayStore);
  const navigate = useNavigate();
  const { refreshPost, resetReadPercent } = store.asyncStates;
  const refresh = () => store.refreshPost();
  return (
    <footer className={classes.end}>
      <Stack>
        <SavedPlaces post={post} onChange={refresh} />
        <AddToList post={post} onChange={refresh} />
        <Group>
          <DoneButton post={post} size="md" onDone={() => navigate("/")} onNotDone={refresh} />
          <ResetButton />
        </Group>
        <ErrorAlert title="Couldn't reset how much you've read" error={resetReadPercent.error} />
        <ErrorAlert title="Couldn't update this post" error={refreshPost.error} />
      </Stack>
    </footer>
  );
});
