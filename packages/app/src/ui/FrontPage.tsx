import { ContentQueue, layOutFrontPage, PostOpeningStore, type Post, type PostFilter, type StoryArea } from "@feed-reader/core";
import { observer } from "mobx-react-lite";
import { type CSSProperties, useEffect } from "react";
import { ErrorAlert } from "./ErrorAlert.tsx";
import classes from "./FrontPage.module.css";
import { PostList } from "./PostList.tsx";
import { FrontPageStory } from "./FrontPageStory.tsx";
import { useService } from "./hooks.ts";
import { useClearedErrors } from "./use-cleared-errors.ts";

const READING_LIST: PostFilter = { prioritized: true, unfinished: true };

/** Only CSS knows how many columns there are, so it picks one of these. */
function describeAreas(posts: Post[]): CSSProperties[] {
  const priorities = posts.map((post) => post.priority ?? "low");
  const inTwoColumns = layOutFrontPage(priorities, 2);
  const inFourColumns = layOutFrontPage(priorities, 4);
  const describe = ({ column, row, columns, rows }: StoryArea) => `${row} / ${column} / span ${rows} / span ${columns}`;
  return posts.map((_post, index) => {
    const areas = {
      "--area-in-2": describe(inTwoColumns[index]!),
      "--area-in-4": describe(inFourColumns[index]!),
    };
    return areas as CSSProperties;
  });
}

const StoryGrid = observer(function StoryGrid({ posts }: { posts: Post[] }) {
  const store = useService(PostOpeningStore);
  const { finishedCount } = useService(ContentQueue);
  const { load } = store.asyncStates;
  useClearedErrors([load]);

  useEffect(() => {
    const topStories = posts.filter((post) => post.priority === "high");
    void store.load(topStories);
  }, [store, posts, finishedCount]);

  const areas = describeAreas(posts);
  return (
    <div className={classes.container}>
      <ErrorAlert title="Couldn't load the opening lines" error={load.error} />
      <ul className={classes.grid}>
        {posts.map((post, index) => {
          const postOpening = post.priority === "high" ? store.postOpenings.get(post.id) : undefined;
          return <FrontPageStory key={post.id} post={post} postOpening={postOpening} style={areas[index]} />;
        })}
      </ul>
    </div>
  );
});

/** Posts with a priority that are still to be read, newest first. The higher the priority, the larger the story. */
export function FrontPage() {
  return (
    <section aria-label="Reading list">
      <PostList filter={READING_LIST} emptyMessage="Posts you prioritize are listed here.">
        {(posts) => <StoryGrid posts={posts} />}
      </PostList>
    </section>
  );
}
