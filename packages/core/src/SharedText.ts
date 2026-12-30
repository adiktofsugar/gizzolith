/** Text that other apps share with this one. Supplied by the app that hosts core. */
export abstract class SharedText {
  /** Each text is only given once, including any that arrived before the app was ready. */
  abstract take(): Promise<string[]>;
  /** Calls back whenever there's something new to take. */
  abstract onArrival(listener: () => void): Promise<void>;
}
