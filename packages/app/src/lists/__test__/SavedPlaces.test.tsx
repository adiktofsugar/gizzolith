import { type PostDetails, PostEditor } from "@feed-reader/core";
import type { Token } from "@needle-di/core";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { MockServiceProvider } from "../../../test-support/MockServiceProvider.tsx";
import { SavedPlaces } from "../SavedPlaces.tsx";

it("shows the lists a post is in, with ways to change the note or take it out", async () => {
  const user = userEvent.setup();
  const saveToList = vi.fn();
  const removeFromList = vi.fn();
  const savedIn = [{ listId: 3, listName: "Recipes", note: "Salty" }, { listId: 4, listName: "Later", note: null }];
  const services = new Map<Token<unknown>, unknown>([[PostEditor, { saveToList, removeFromList }]]);
  render(
    <MockServiceProvider services={services}>
      <SavedPlaces post={{ id: 7, savedIn } as unknown as PostDetails} onChange={() => {}} />
    </MockServiceProvider>,
  );
  expect(screen.getByRole("link", { name: "Recipes" })).toHaveProperty("pathname", "/lists/3");

  await user.click(screen.getByRole("button", { name: "Edit note in Recipes" }));
  const note = screen.getByRole("textbox", { name: "Note in Recipes" });
  await user.clear(note);
  await user.type(note, "Less salt");
  await user.click(screen.getByRole("button", { name: "Save" }));
  expect(saveToList).toHaveBeenCalledExactlyOnceWith(7, "Recipes", "Less salt");

  await user.click(screen.getByRole("button", { name: "Remove from Later" }));
  expect(removeFromList).toHaveBeenCalledExactlyOnceWith(7, 4);
});
