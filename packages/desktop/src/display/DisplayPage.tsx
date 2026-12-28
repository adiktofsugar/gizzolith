import { DEFAULT_FETCH_TIMEOUT_MS, EXTERNAL_OPENER, type PostDetails } from "@feed-reader/core";
import { Alert, Anchor, Button, Container, Group, NumberInput, Stack, Text, Title } from "@mantine/core";
import { observer } from "mobx-react-lite";
import { type FormEvent, lazy, Suspense, useEffect, useState } from "react";
import { Link, useLocation, useParams } from "react-router";
import { useService } from "../ui/service-context.ts";
import { useReportedAction } from "../ui/use-reported-action.ts";
import { type DisplayStore, DisplayStoreFactory } from "./DisplayStore.ts";
import { NativeArticle } from "./NativeArticle.tsx";

// MuPDF is a 10 MB download that most posts don't need.
const PdfArticle = lazy(async () => {
  const module = await import("./PdfArticle.tsx");
  return { default: module.PdfArticle };
});

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "long" });

function PostHeading({ post }: { post: PostDetails }) {
  const external = useService(EXTERNAL_OPENER);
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
            Open original
          </Anchor>
        )}
      </Group>
    </div>
  );
}

const MAX_TIMEOUT_SECONDS = 600;

const FetchProblem = observer(function FetchProblem({ store }: { store: DisplayStore }) {
  const [timeoutSeconds, setTimeoutSeconds] = useState<number | string>(DEFAULT_FETCH_TIMEOUT_MS / 1000);
  const retry = useReportedAction((timeoutMs: number) => store.loadFullArticle(timeoutMs));
  if (store.fetchProblem === null) return null;

  function submit(event: FormEvent) {
    event.preventDefault();
    retry.run(Number(timeoutSeconds) * 1000);
  }

  return (
    <Alert color="yellow" title="Couldn't load the full article">
      <Stack gap="xs">
        {store.fetchProblem}
        {!store.hasFetchedPage && (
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
              <Button type="submit" variant="default" size="xs" loading={retry.isRunning}>
                Retry
              </Button>
            </Group>
          </form>
        )}
      </Stack>
    </Alert>
  );
});

const FullArticleButton = observer(function FullArticleButton({ store }: { store: DisplayStore }) {
  const load = useReportedAction(() => store.loadFullArticle());
  const isRetryShown = store.fetchProblem !== null;
  if (!store.post?.url || store.hasFetchedPage || isRetryShown) return null;
  return (
    <Button variant="default" size="compact-sm" loading={load.isRunning} onClick={load.run}>
      Load full article
    </Button>
  );
});

const Article = observer(function Article({ store }: { store: DisplayStore }) {
  const { content } = store;
  if (!content) return <Text c="dimmed">This post has no text to show here.</Text>;
  if (content.kind === "pdf") return <PdfArticle contents={content.contents} />;
  return <NativeArticle html={content.html} />;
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
      <PostHeading post={post} />
      <FetchProblem store={store} />
      {isLoaded ? (
        <Suspense>
          <Article store={store} />
          <Group justify="center">
            <FullArticleButton store={store} />
          </Group>
        </Suspense>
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
