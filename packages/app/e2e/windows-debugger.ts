import { WINDOWS_DEBUGGING_PORT } from "./windows-app.ts";
import { openWindowsTunnel } from "./windows-tunnel.ts";

export const APP_ORIGIN = "http://tauri.localhost";
const LOCAL_DEBUGGING_PORT = 9334;

interface WindowsDebugger {
  debuggingOrigin: string;
  listPages: () => Promise<string>;
}

export async function connectToDebugger(): Promise<WindowsDebugger> {
  await openWindowsTunnel(WINDOWS_DEBUGGING_PORT, LOCAL_DEBUGGING_PORT);
  const debuggingOrigin = `http://127.0.0.1:${LOCAL_DEBUGGING_PORT}`;
  const listPages = async () => {
    const response = await fetch(`${debuggingOrigin}/json/list`, { signal: AbortSignal.timeout(5_000) });
    return response.text();
  };
  return { debuggingOrigin, listPages };
}
