import { inject, injectable } from "@needle-di/core";
import { Library, type Post } from "./library.ts";
import { EXTERNAL_OPENER } from "./platform.ts";

@injectable()
export class PostOpener {
  constructor(
    private readonly library = inject(Library),
    private readonly external = inject(EXTERNAL_OPENER),
  ) {}

  async open(post: Post): Promise<void> {
    if (!post.url) return;
    this.external.open(post.url);
    await this.library.recordOpened(post.id);
  }
}
