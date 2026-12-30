import { test } from "@playwright/test";
import { stopWindowsApp } from "./windows-app.ts";

test("stop the app on Windows", () => stopWindowsApp());
