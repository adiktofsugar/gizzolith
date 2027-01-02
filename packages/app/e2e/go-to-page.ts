import { expect, type Page } from "@playwright/test";

/** Narrow screens have the links in a drawer. */
export async function goToPage(page: Page, name: "Home" | "Lists" | "History" | "Feeds" | "Storage"): Promise<void> {
  const navigation = page.getByRole("navigation");
  const link = navigation.getByRole("link", { name, exact: true });
  const menuButton = navigation.getByRole("button", { name: "Pages" });
  await link.or(menuButton).waitFor();
  if (await menuButton.isVisible()) {
    await menuButton.click();
    const drawer = page.getByRole("dialog", { name: "Pages" });
    await drawer.getByRole("link", { name, exact: true }).click();
    await expect(drawer).toBeHidden();
  } else {
    await link.click();
  }
}
