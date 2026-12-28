/** Supplied by the app that hosts core. */
export abstract class LibrarySnapshots {
  /** Takes at most one snapshot per day. */
  abstract takeDaily(): Promise<void>;
  abstract takeBeforeMigration(fromVersion: number): Promise<void>;
}
