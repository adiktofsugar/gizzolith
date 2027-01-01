import "@fontsource/love-ya-like-a-sister/400.css";
import { useInterval } from "@mantine/hooks";
import { useState } from "react";
import logo from "../../src-tauri/icons/128x128@2x.png";
import { AddFeedButton } from "./AddFeedButton.tsx";
import classes from "./Masthead.module.css";

const DAY_CHECK_MS = 60_000;
const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "full" });

function describeToday(): string {
  return dateFormat.format(new Date());
}

export function Masthead() {
  const [today, setToday] = useState(describeToday);
  useInterval(() => setToday(describeToday()), DAY_CHECK_MS, { autoInvoke: true });
  return (
    <div className={classes.masthead}>
      <img src={logo} alt="" className={classes.logo} />
      <h1 className={classes.name}>Gizzolith</h1>
      <div className={classes.action}>
        <AddFeedButton />
      </div>
      <p className={classes.date}>{today}</p>
    </div>
  );
}
