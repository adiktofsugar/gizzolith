import { Menu } from "@mantine/core";
import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { MockServiceProvider } from "../../../test-support/MockServiceProvider.tsx";
import { ContentMenuItems } from "../ContentMenuItems.tsx";
import type { DisplayStore } from "../DisplayStore.ts";

it.each([
  ["the feed's version is shown", "feed", ["feed", "site"], [true, false]],
  ["the site's version is shown", "site", ["feed", "site"], [false, true]],
  ["the post has no site version", "feed", ["feed"], [true, true]],
  ["getting the post failed", null, ["feed", "site"], [false, false]],
])("disables what can't be chosen when %s", async (_description, source, sources, disabled) => {
  const store = { state: { source }, sources } as unknown as DisplayStore;
  render(
    <MockServiceProvider services={new Map()}>
      <Menu opened>
        <Menu.Dropdown>
          <ContentMenuItems store={store} />
        </Menu.Dropdown>
      </Menu>
    </MockServiceProvider>,
  );
  const feedItem = await screen.findByRole("menuitem", { name: "Use feed content" });
  const siteItem = screen.getByRole("menuitem", { name: "Use site content" });
  expect([feedItem, siteItem].map((item) => item.hasAttribute("disabled"))).toEqual(disabled);
});
