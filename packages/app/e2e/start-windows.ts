import { test } from "@playwright/test";
import { startWindowsApp } from "./windows-app.ts";

test("start the app on Windows", () => startWindowsApp());
