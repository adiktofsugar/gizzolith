import { Progress, Text } from "@mantine/core";
import classes from "./PostTable.module.css";

export function ReadProgress({ percent }: { percent: number }) {
  return (
    <div className={classes.progress}>
      <Text size="sm" fw={600} ta="right">
        {percent}% read
      </Text>
      <Progress value={percent} size="sm" aria-hidden />
    </div>
  );
}
