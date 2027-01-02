import type { Post } from "@feed-reader/core";
import { ActionIcon, Anchor, Group, Text, Tooltip, VisuallyHidden } from "@mantine/core";
import { IconChevronDown, IconDots } from "@tabler/icons-react";
import { type CSSProperties, useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import "@fontsource/noto-serif/400.css";
import { PostContentState } from "../content/PostContentState.tsx";
import { PRIORITY_NAMES } from "../prioritizing/priority-names.ts";
import { DoneButton } from "./DoneButton.tsx";
import { PriorityArrows } from "./PriorityArrows.tsx";
import { ReadProgress } from "./ReadProgress.tsx";
import classes from "./FrontPageStory.module.css";
import { pickHeadlineFace } from "./headline-faces.ts";

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });

interface FrontPageStoryProps {
  post: Post;
  /** The first lines of its text, if they should be shown. */
  postOpening?: string;
  /** Where its box goes. */
  style?: CSSProperties;
}

/** A post on the front page. What can be done with it slides up over the bottom of its box. */
export function FrontPageStory({ post, postOpening, style }: FrontPageStoryProps) {
  const [isOpen, setIsOpen] = useState(false);
  const showButton = useRef<HTMLButtonElement>(null);
  const hideButton = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(isOpen);

  useEffect(() => {
    if (wasOpen.current === isOpen) return;
    wasOpen.current = isOpen;
    const visibleButton = isOpen ? hideButton.current : showButton.current;
    // The button is still sliding into view, and scrolling to where it was would make the page jump.
    visibleButton?.focus({ preventScroll: true });
  }, [isOpen]);

  return (
    <li className={classes.story} style={style} data-priority={post.priority}>
      <article className={classes.content}>
        <h3 className={classes.headline} style={pickHeadlineFace(post.id)}>
          <Anchor
            component={Link}
            to={`/display/${post.feedId}/${post.id}`}
            state={{ listAddress: "/" }}
            inherit
            c="inherit"
          >
            {post.title}
          </Anchor>
        </h3>
        {post.priority && <VisuallyHidden>{PRIORITY_NAMES[post.priority]} priority</VisuallyHidden>}
        <Group gap="0 var(--mantine-spacing-xs)">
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
          {post.doneAt !== null && (
            <Text size="sm" c="dimmed" fw={700}>
              Done
            </Text>
          )}
        </Group>
        {postOpening && <p className={classes.postOpening}>{postOpening}</p>}
        <div className={classes.footer} inert={isOpen}>
          <div className={classes.length}>
            <PostContentState post={post} />
            {post.readPercent !== null && <ReadProgress percent={post.readPercent} />}
          </div>
          <Tooltip label="Show actions">
            <ActionIcon
              ref={showButton}
              variant="subtle"
              color="gray"
              className={classes.toggle}
              aria-label={`Show actions: ${post.title}`}
              onClick={() => setIsOpen(true)}
            >
              <IconDots size={18} />
            </ActionIcon>
          </Tooltip>
        </div>
      </article>
      <div
        className={classes.actions}
        data-open={isOpen || undefined}
        inert={!isOpen}
        role="group"
        aria-label={`Actions: ${post.title}`}
      >
        <div className={classes.done}>
          <DoneButton post={post} size="compact-sm" />
        </div>
        <PriorityArrows post={post} size={28} />
        <Tooltip label="Hide actions">
          <ActionIcon
            ref={hideButton}
            variant="transparent"
            color="inherit"
            className={classes.toggle}
            aria-label={`Hide actions: ${post.title}`}
            onClick={() => setIsOpen(false)}
          >
            <IconChevronDown size={18} />
          </ActionIcon>
        </Tooltip>
      </div>
    </li>
  );
}
