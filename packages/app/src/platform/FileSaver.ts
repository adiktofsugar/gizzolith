import { injectable } from "@needle-di/core";
import { save } from "@tauri-apps/plugin-dialog";
import { writeTextFile } from "@tauri-apps/plugin-fs";

/** Gives the user a file to keep. */
@injectable()
export class FileSaver {
  async saveText(suggestedName: string, text: string): Promise<void> {
    const chosenPath = await save({ defaultPath: suggestedName });
    if (chosenPath !== null) await writeTextFile(chosenPath, text);
  }
}
