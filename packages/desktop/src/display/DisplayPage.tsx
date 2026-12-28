import { EXTERNAL_OPENER, type PostDetails } from "@feed-reader/core";
import { Alert, Anchor, Button, Container, Group, SegmentedControl, Stack, Text, Title } from "@mantine/core";
import { useLocalStorage } from "@mantine/hooks";
import { observer } from "mobx-react-lite";
import { lazy, Suspense, useEffect, useState } from "react";
import { Link, useLocation, useParams, useSearchParams } from "react-router";
import { useService } from "../ui/service-context.ts";
import { useReportedAction } from "../ui/use-reported-action.ts";
import { type DisplayStore, DisplayStoreFactory } from "./DisplayStore.ts";
import { NativeArticle } from "./NativeArticle.tsx";

// MuPDF is a 10 MB download that most posts don't need.
const PdfArticle = lazy(async () => {
  const module = await import("./PdfArticle.tsx");
  return { default: module.PdfArticle };
});

const BookArticle = lazy(async () => {
  const module = await import("./BookArticle.tsx");
  return { default: module.BookArticle };
});

const VIEWS = [
  { value: "native", label: "Native" },
  { value: "koreader", label: "KOReader" },
];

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

const FullArticleButton = observer(function FullArticleButton({ store }: { store: DisplayStore }) {
  const load = useReportedAction(() => store.loadFullArticle());
  if (!store.post?.url || store.hasFetchedPage) return null;
  return (
    <Button variant="default" size="compact-sm" loading={load.isRunning} onClick={load.run}>
      Load full article
    </Button>
  );
});

function HtmlArticle({ html }: { html: string }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [lastView, setLastView] = useLocalStorage({
    key: "article-view",
    defaultValue: "native",
    getInitialValueInEffect: false,
  });
  const view = searchParams.get("view") ?? lastView;

  function changeView(next: string): void {
    setLastView(next);
    setSearchParams({ view: next }, { replace: true });
  }

  return (
    <Stack>
      <Group justify="center">
        <SegmentedControl aria-label="View" data={VIEWS} value={view} onChange={changeView} />
      </Group>
      {view === "koreader" ? <BookArticle html={html} /> : <NativeArticle html={html} />}
    </Stack>
  );
}

const Article = observer(function Article({ store }: { store: DisplayStore }) {
  const { content } = store;
  if (!content) return <Text c="dimmed">This post has no text to show here.</Text>;
  if (content.kind === "pdf") return <PdfArticle contents={content.contents} />;
  return <HtmlArticle html={content.html} />;
});

const Display = observer(function Display({ feedId, postId }: { feedId: number; postId: number }) {
  const stores = useService(DisplayStoreFactory);
  const [store] = useState(() => stores.create());
  const { run: open } = useReportedAction(() => store.open(feedId, postId));
  useEffect(() => {
    open();
    // `open` is a new function each render.
  }, [store, feedId, postId]);

  const { post, isLoaded, fetchProblem } = store;
  if (!post) return isLoaded ? <Text>This post doesn't exist.</Text> : null;
  return (
    <Stack>
      <PostHeading post={post} />
      {fetchProblem && (
        <Alert color="yellow" title="Couldn't load the full article">
          {fetchProblem}
        </Alert>
      )}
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
