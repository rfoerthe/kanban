import { expect, test } from "@playwright/test";
import { signIn } from "./login";

test.afterEach(async ({ page }) => {
  expect((await page.pageErrors()).map((error) => error.message)).toEqual([]);
});

test("comments, labels, filtering and archive round-trip through task details", async ({
  page,
}) => {
  await signIn(page, "editor", "/tasks/item8");
  const discussion = page.getByRole("region", { name: "Comments" });
  await discussion.getByLabel("New comment").fill("Ready to review");
  await discussion.getByRole("button", { name: "Post comment" }).click();
  await expect(discussion.getByText("Ready to review")).toBeVisible();
  await discussion.getByRole("button", { name: "Edit comment" }).click();
  await discussion.getByRole("textbox", { name: "Edit comment" }).fill("Review complete");
  await discussion.getByRole("button", { name: "Save comment" }).click();
  await expect(discussion.getByText("Review complete")).toBeVisible();
  const labels = page.getByRole("region", { name: "Labels" });
  await labels.getByLabel("Label name").fill("Tested");
  await labels.getByLabel("Label color").selectOption("GREEN");
  await labels.getByRole("button", { name: "Add label" }).click();
  await expect(labels.getByRole("button", { name: "Remove label Tested" })).toBeVisible();
  await page.getByRole("link", { name: "All tasks" }).click();
  await page.getByLabel("Filter by label").selectOption({ label: "Tested" });
  await page.getByRole("button", { name: "Apply" }).click();
  await expect(page.locator("tbody tr")).toHaveCount(1);
  await page.getByRole("button", { name: "Actions for List item 8" }).click();
  await page.getByRole("menuitem", { name: "Archive task" }).click();
  await expect(page.getByText("No tasks match this view.")).toBeVisible();
  await page.getByRole("link", { name: "Archive" }).click();
  await page.getByRole("link", { name: "List item 8" }).click();
  await expect(page.getByText(/Archived on/)).toBeVisible();
  await expect(discussion.getByRole("textbox")).toHaveCount(0);
  await page.getByRole("button", { name: "Restore List item 8" }).click();
  await expect(discussion.getByLabel("New comment")).toBeVisible();
  await page.reload();
  await expect(discussion.getByText("Review complete")).toBeVisible();
  await labels.getByRole("button", { name: "Remove label Tested" }).click();
  await expect(labels.getByRole("button", { name: "Remove label Tested" })).toHaveCount(0);
  await discussion.getByRole("button", { name: "Delete comment" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete" }).click();
  await expect(discussion.getByText("Review complete")).toHaveCount(0);
  await expect(page.getByText("Comment deleted", { exact: true })).toBeVisible();
});

test("restricted board visibility follows member roles and revocation", async ({ page }) => {
  await signIn(page);
  const dialog = page.getByRole("dialog");
  await page.getByRole("button", { name: "New board" }).click();
  await dialog.getByLabel("Name", { exact: true }).fill("Members only");
  await dialog.getByRole("checkbox").check();
  await dialog.getByRole("button", { name: "Create" }).click();
  await expect(page.getByRole("heading", { name: "Members only" })).toBeVisible();
  const path = new URL(page.url()).pathname;
  async function access() {
    await page.getByRole("button", { name: "Board options" }).click();
    await page.getByRole("menuitem", { name: "Board access" }).click();
    await expect(dialog.getByLabel("Visibility")).toHaveValue("RESTRICTED");
  }
  await access();
  await dialog.getByLabel("Access for editor").selectOption("EDITOR");
  await dialog.getByLabel("Access for reader").selectOption("VIEWER");
  await dialog.getByRole("button", { name: "Save access" }).click();
  await expect(dialog).toHaveCount(0);
  await page.context().clearCookies();
  await signIn(page, "editor", path);
  await page
    .getByRole("region", { name: "To Do" })
    .getByRole("button", { name: "Add task" })
    .click();
  await dialog.getByLabel("Title").fill("Member ticket");
  await dialog.getByRole("button", { name: "Create task" }).click();
  await page.getByRole("link", { name: "Member ticket" }).click();
  await expect(page.getByRole("heading", { name: "Member ticket" })).toBeVisible();
  const taskUrl = page.url();
  await page.context().clearCookies();
  await signIn(page, "reader", path);
  await expect(page.getByRole("link", { name: "Member ticket" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Add task" })).toHaveCount(0);
  await page.context().clearCookies();
  await signIn(page, "admin", path);
  await access();
  await dialog.getByLabel("Access for reader").selectOption("");
  await dialog.getByRole("button", { name: "Save access" }).click();
  await expect(dialog).toHaveCount(0);
  await page.context().clearCookies();
  await signIn(page, "reader", "/boards");
  await expect(page.getByRole("link", { name: "Members only" })).toHaveCount(0);
  await page.goto(taskUrl);
  await expect(page.getByText("Page unavailable")).toBeVisible();
  await expect(page.getByText("Member ticket")).toHaveCount(0);
});

test("keeps the archive and filter selection across sign-in", async ({ page }) => {
  await signIn(page, "reader", "/tasks?view=archive");
  await expect(page.getByRole("heading", { name: "Archive" })).toBeVisible();
  await expect(page.getByRole("button", { name: "New task" })).toHaveCount(0);
  await page.getByLabel("Filter by priority").selectOption("HIGH");
  await page.getByRole("button", { name: "Apply" }).click();
  await expect(page).toHaveURL(/priority=HIGH/);
  await expect(page).toHaveURL(/view=archive/);
});

test("a stale editor cannot overwrite another tab and receives recovery guidance", async ({
  page,
}) => {
  await signIn(page, "editor", "/tasks/item16");
  const second = await page.context().newPage();
  await second.goto("/tasks/item16");
  for (const tab of [page, second]) {
    await tab.getByRole("button", { name: "Edit", exact: true }).click();
    await expect(tab.getByRole("dialog").getByLabel("Title")).toHaveValue("List item 16");
  }
  const firstDialog = page.getByRole("dialog");
  await firstDialog.getByLabel("Title").fill("List item 16 confirmed");
  await firstDialog.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("heading", { name: "List item 16 confirmed" })).toBeVisible();
  const stale = second.getByRole("dialog");
  await stale.getByLabel("Title").fill("Obsolete change");
  await stale.getByRole("button", { name: "Save changes" }).click();
  await expect(stale.getByRole("alert")).toContainText("reopen");
  await expect(stale.getByLabel("Title")).toHaveValue("Obsolete change");
  await stale.getByRole("button", { name: "Cancel" }).click();
  await expect(second.getByRole("heading", { name: "List item 16 confirmed" })).toBeVisible();
  expect(await second.pageErrors()).toEqual([]);
  await second.close();
});
