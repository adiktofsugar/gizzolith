import { type Priority, PRIORITIES, PrioritizingStore } from "@feed-reader/core";
import { UnstyledButton } from "@mantine/core";
import { useReportedAction, useService } from "../ui/hooks.ts";
import { PRIORITY_NAMES } from "./priority-names.ts";
import classes from "./prioritizing.module.css";

export function PriorityChoices() {
  const store = useService(PrioritizingStore);
  const choose = useReportedAction((priority: Priority) => store.choose(priority));
  return (
    <div role="group" aria-label="Priority" className={classes.choices}>
      <div className={classes.center}>Priority</div>
      {PRIORITIES.map((priority) => (
        <UnstyledButton
          key={priority}
          className={`${classes.choice} ${classes[priority]}`}
          // The page's own keys reach every choice, and with a focused button, Space would repeat its choice.
          tabIndex={-1}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => choose.run(priority)}
        >
          {PRIORITY_NAMES[priority]}
        </UnstyledButton>
      ))}
    </div>
  );
}
