import { type Excitement, EXCITEMENTS, LabelingStore } from "@feed-reader/core";
import { UnstyledButton } from "@mantine/core";
import { useReportedAction, useService } from "../ui/hooks.ts";
import { EXCITEMENT_NAMES } from "./excitement-names.ts";
import classes from "./labeling.module.css";

export function ExcitementChoices() {
  const store = useService(LabelingStore);
  const choose = useReportedAction((excitement: Excitement) => store.choose(excitement));
  return (
    <div role="group" aria-label="Excitement" className={classes.choices}>
      <div className={classes.center}>Excitement</div>
      {EXCITEMENTS.map((excitement) => (
        <UnstyledButton
          key={excitement}
          className={`${classes.choice} ${classes[excitement]}`}
          // The page's own keys reach every choice, and a focused button would take Space, which skips.
          tabIndex={-1}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => choose.run(excitement)}
        >
          {EXCITEMENT_NAMES[excitement]}
        </UnstyledButton>
      ))}
    </div>
  );
}
