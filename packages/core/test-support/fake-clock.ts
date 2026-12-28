import type { Clock } from "../src/platform.ts";

export class FakeClock implements Clock {
  time = Date.parse("2026-12-20T12:00:00Z");

  now(): number {
    return this.time;
  }
}
