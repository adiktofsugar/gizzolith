import { expect, type Page } from "@playwright/test";

export async function closeAddedFeed(page: Page): Promise<void> {
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText(/^Added /)).toBeVisible();
  await dialog.getByRole("button", { name: "Close" }).click();
  await expect(dialog).toBeHidden();
}

export async function addFeed(page: Page, address: string): Promise<void> {
  await page.getByRole("button", { name: "Add feed" }).click();
  await page.getByLabel("Feed or website address").fill(address);
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await closeAddedFeed(page);
}
