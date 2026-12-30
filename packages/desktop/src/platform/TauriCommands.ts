import { injectable } from "@needle-di/core";
import { invoke, type InvokeArgs } from "@tauri-apps/api/core";

const LENGTH_BYTES = 4;

export interface Framed<Details> {
  details: Details;
  contents: Uint8Array;
}

/** Runs the commands of the app's Rust side, in `src-tauri/src/commands.rs`. */
@injectable()
export class TauriCommands {
  async run<Result = void>(command: string, args?: InvokeArgs): Promise<Result> {
    try {
      return await invoke<Result>(command, args);
    } catch (cause) {
      // Rust's errors arrive as plain text.
      throw cause instanceof Error ? cause : new Error(String(cause), { cause });
    }
  }

  /** For commands that answer with JSON details followed by binary contents. */
  async runFramed<Details>(command: string, args: InvokeArgs): Promise<Framed<Details>> {
    const frame = await this.run<ArrayBuffer>(command, args);
    const detailsLength = new DataView(frame).getUint32(0, true);
    const contentsStart = LENGTH_BYTES + detailsLength;
    const json = new TextDecoder().decode(new Uint8Array(frame, LENGTH_BYTES, detailsLength));
    return { details: JSON.parse(json) as Details, contents: new Uint8Array(frame, contentsStart) };
  }
}
