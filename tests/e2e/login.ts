import { expect, type Page } from "@playwright/test";
import { testPassword } from "./test-data";

export async function signIn(page: Page, username = "admin", path = "/boards") {
  await page.goto(path);
  await expect(page).toHaveURL(/\/login/);
  await page.getByLabel("Username").fill(username);
  await page.getByLabel("Password", { exact: true }).fill(testPassword);
  await page.getByRole("button", { name: "Sign In" }).click();
  await expect(page).toHaveURL(new URL(path, page.url()).toString());
}
