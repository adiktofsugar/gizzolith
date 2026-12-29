import { DEFAULT_FETCH_TIMEOUT_MS, type PostDetails } from "@feed-reader/core";
import { Alert, Anchor, Button, Container, Group, Loader, NumberInput, Stack, Switch, Text, Title } from "@mantine/core";
import { IconAlertTriangle, IconArrowUpRight } from "@tabler/icons-react";
import { observer } from "mobx-react-lite";
import { type FormEvent, lazy, Suspense, useEffect, useState } from "react";
import { Link, useLocation, useParams } from "react-router";
import { NewTabOpener } from "../platform/NewTabOpener.ts";
import { useReportedAction, useService } from "../ui/hooks.ts";
import { type DisplayStore, DisplayStoreFactory } from "./DisplayStore.ts";
import { NativeArticle } from "./NativeArticle.tsx";

// MuPDF is a 10 MB download that most posts don't need.
const PdfArticle = lazy(async () => {
  const module = await import("./PdfArticle.tsx");
  return { default: module.PdfArticle };
});

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "long" });

const FETCH_PROBLEM_TITLE = "Couldn't load the site version";

const ModeSwitch = observer(function ModeSwitch({ store }: { store: DisplayStore }) {
  if (!store.canSwitch) return null;
  const hasProblem = store.fetchProblem !== null;
  const problemIcon = hasProblem && <IconAlertTriangle size={10} color="var(--mantine-color-orange-7)" />;
  return (
    <Switch
      size="xs"
      label={hasProblem ? FETCH_PROBLEM_TITLE : "Site version"}
      thumbIcon={store.isFetching ? <Loader size={8} /> : problemIcon}
      disabled={store.isFetching}
      checked={store.mode === "remote"}
      onChange={(event) => store.show(event.currentTarget.checked ? "remote" : "embedded")}
    />
  );
});

function PostHeading({ post, store }: { post: PostDetails; store: DisplayStore }) {
  const external = useService(NewTabOpener);
  const { url } = post;
  return (
    <div>
      <Title order={1}>{post.title}</Title>
      <Group gap="xs">
        <Anchor component={Link} to={`/feeds/${post.feedId}`} size="sm" c="dimmed">
          {post.feedTitle}
        </Anchor>
        {post.author && (
          <Text size="sm" c="dimmed">
            {post.author}
          </Text>
        )}
        <Text size="sm" c="dimmed" component="time" dateTime={new Date(post.date).toISOString()}>
          {dateFormat.format(post.date)}
        </Text>
        {url && (
          <Anchor
            href={url}
            size="sm"
            onClick={(event) => {
              event.preventDefault();
              external.open(url);
            }}
          >
            View on site <IconArrowUpRight size={14} style={{ verticalAlign: "middle" }} />
          </Anchor>
        )}
        <ModeSwitch store={store} />
      </Group>
    </div>
  );
}

const MAX_TIMEOUT_SECONDS = 600;

const FetchProblem = observer(function FetchProblem({ store }: { store: DisplayStore }) {
  const [timeoutSeconds, setTimeoutSeconds] = useState<number | string>(DEFAULT_FETCH_TIMEOUT_MS / 1000);
  const retry = useReportedAction((timeoutMs: number) => store.fetchRemote(timeoutMs));

  function submit(event: FormEvent) {
    event.preventDefault();
    retry.run(Number(timeoutSeconds) * 1000);
  }

  return (
    <Alert color="yellow" title={FETCH_PROBLEM_TITLE}>
      <Stack gap="xs">
        {store.fetchProblem}
        <form onSubmit={submit}>
          <Group align="end" gap="xs">
            <NumberInput
              label="Timeout (seconds)"
              size="xs"
              w={130}
              min={1}
              max={MAX_TIMEOUT_SECONDS}
              allowDecimal={false}
              required
              withAsterisk={false}
              value={timeoutSeconds}
              onChange={setTimeoutSeconds}
            />
            <Button type="submit" variant="default" size="xs" loading={store.isFetching}>
              Retry
            </Button>
          </Group>
        </form>
      </Stack>
    </Alert>
  );
});

const EndOfEmbedded = observer(function EndOfEmbedded({ store }: { store: DisplayStore }) {
  if (store.mode !== "embedded" || !store.canSwitch) return null;
  const hasProblem = store.fetchProblem !== null;
  return (
    <Group justify="center">
      <Button
        variant="default"
        size="compact-sm"
        leftSection={hasProblem && <IconAlertTriangle size={14} />}
        loading={store.isFetching}
        onClick={() => store.show("remote")}
      >
        {hasProblem ? FETCH_PROBLEM_TITLE : "Show site version"}
      </Button>
    </Group>
  );
});

const Article = observer(function Article({ store }: { store: DisplayStore }) {
  const { content, mode } = store;
  if (mode === "remote" && store.fetchProblem !== null) return <FetchProblem store={store} />;
  if (!content && store.isFetching) return <Text c="dimmed">Loading...</Text>;
  if (!content) return <Text c="dimmed">This post has no text to show here.</Text>;
  if (content.kind === "pdf") {
    return (
      <Suspense>
        <PdfArticle contents={content.contents} />
      </Suspense>
    );
  }
  return <NativeArticle key={mode} html={content.html} />;
});

const Display = observer(function Display({ feedId, postId }: { feedId: number; postId: number }) {
  const stores = useService(DisplayStoreFactory);
  const [store] = useState(() => stores.create());
  const { run: open } = useReportedAction(() => store.open(feedId, postId));
  useEffect(() => {
    open();
    // `open` is a new function each render.
  }, [store, feedId, postId]);

  const { post, isLoaded } = store;
  if (!post) return isLoaded ? <Text>This post doesn't exist.</Text> : null;
  return (
    <Stack>
      <PostHeading post={post} store={store} />
      {isLoaded ? (
        <>
          <Article store={store} />
          <EndOfEmbedded store={store} />
        </>
      ) : (
        <Text c="dimmed">Loading...</Text>
      )}
    </Stack>
  );
});

export function DisplayPage() {
  const params = useParams();
  const feedId = Number(params.feedId);
  const postId = Number(params.postId);
  const location = useLocation();
  // Following a footnote replaces the location state, so the address is read once.
  const [listAddress] = useState(() => (location.state as { listAddress?: string } | null)?.listAddress ?? "/");

  return (
    <Container size="md" py="md">
      <Stack>
        <Anchor component={Link} to={listAddress}>
          Back to posts
        </Anchor>
        <Display key={`${feedId}/${postId}`} feedId={feedId} postId={postId} />
      </Stack>
    </Container>
  );
}
