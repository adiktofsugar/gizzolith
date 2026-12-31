import { test } from "@playwright/test";
import { startAndroidApp } from "./android-app.ts";

test("start the app on Android", () => startAndroidApp());
