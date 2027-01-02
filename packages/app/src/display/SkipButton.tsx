import { DisplayStore } from "@feed-reader/core";
import { Button } from "@mantine/core";
import { IconArrowDown } from "@tabler/icons-react";
import { observer } from "mobx-react-lite";
import { useService } from "../ui/hooks.ts";
import classes from "./DisplayPage.module.css";

/** Floats above the text, so nothing moves when it goes away. */
export const SkipButton = observer(function SkipButton() {
  const store = useService(DisplayStore);
  const { skippablePercent } = store;
  if (skippablePercent === null) return null;
  return (
    <div className={classes.skip}>
      <Button radius="xl" leftSection={<IconArrowDown size={16} />} onClick={() => store.skipToFurthest()}>
        Go to furthest read ({skippablePercent}%)
      </Button>
    </div>
  );
});
