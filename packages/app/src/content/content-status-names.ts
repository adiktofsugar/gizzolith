import type { ContentState } from "@feed-reader/core";

export const CONTENT_STATUS_NAMES: Record<ContentState["status"], string> = {
  pending: "Pending",
  downloading: "Downloading",
  preparing: "Preparing",
  ready: "Ready",
  failed: "Failed",
};
