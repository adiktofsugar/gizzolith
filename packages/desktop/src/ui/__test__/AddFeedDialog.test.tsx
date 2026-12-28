import { FeedStore } from "@feed-reader/core";
import { render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MockServiceProvider } from "../../../test-support/MockServiceProvider.tsx";
import { AddFeedDialog } from "../AddFeedDialog.tsx";

describe("AddFeedDialog", () => {
  const addFeed = vi.fn();
  const onClose = vi.fn();

  beforeEach(() => {
    addFeed.mockReset();
    onClose.mockReset();
    render(
      <MockServiceProvider services={new Map([[FeedStore, { addFeed }]])}>
        <AddFeedDialog opened onClose={onClose} />
      </MockServiceProvider>,
    );
  });

  async function submit(address: string): Promise<void> {
    await userEvent.type(screen.getByLabelText("Feed or website address"), address);
    await userEvent.click(screen.getByRole("button", { name: "Add" }));
  }

  it("adds the address and closes", async () => {
    addFeed.mockResolvedValue({ title: "Alpha" });
    await submit("a.example");
    expect(addFeed).toHaveBeenCalledExactlyOnceWith("a.example");
    expect(await screen.findByText("Added Alpha")).toBeTruthy();
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("stays open and keeps the address when adding fails", async () => {
    addFeed.mockRejectedValue(new Error("No feed found"));
    await submit("a.example");
    expect(await screen.findByText("No feed found")).toBeTruthy();
    expect(screen.getByLabelText("Feed or website address")).toHaveProperty("value", "a.example");
    expect(onClose).not.toHaveBeenCalled();
  });
});
