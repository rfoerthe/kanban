import { expect, test } from "@playwright/test";
import { signIn } from "./login";

test.afterEach(async ({ page }) => {
  expect((await page.pageErrors()).map((error) => error.message)).toEqual([]);
});

test("deep link, read-only view, navigation and logout", async ({ page }) => {
  await signIn(page, "reader", "/tasks/card");
  await expect(page.getByRole("heading", { name: "First card" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Edit" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Users" })).toHaveCount(0);
  await page.goto("/admin/users");
  await expect(page.getByText("Page unavailable")).toBeVisible();
  await page.goto("/boards/project");
  await expect(page.getByRole("link", { name: "First card" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Add task" })).toHaveCount(0);
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login/);
  await page.goto("/tasks");
  await expect(page).toHaveURL(/\/login/);
});

test("theme selection survives reload and can follow the system again", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await signIn(page);
  const toggle = page.getByRole("button", { name: "Choose theme" });
  const icon = toggle.locator("svg");
  const root = page.locator("html");
  await toggle.click();
  await page.getByRole("menuitem", { name: "Dark" }).click();
  await expect(root).toContainClass("dark");
  await page.reload();
  await expect(root).toContainClass("dark");
  await expect(icon).toContainClass("lucide-moon");
  await toggle.click();
  await page.getByRole("menuitem", { name: "System" }).click();
  await expect(root).toContainClass("light");
  await expect(icon).toContainClass("lucide-monitor");
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(root).toContainClass("dark");
});

test("task filters and paging survive reload and browser navigation", async ({ page }) => {
  await signIn(page, "editor", "/tasks");
  await page.getByRole("textbox", { name: "Search tasks" }).fill("List item");
  await page.getByRole("button", { name: "Apply" }).click();
  await expect(page.getByText("22 tasks", { exact: true })).toBeVisible();
  await expect(page.locator("tbody tr")).toHaveCount(20);
  await page.getByRole("link", { name: "Next" }).click();
  await expect(page.locator("tbody tr")).toHaveCount(2);
  await page.reload();
  await expect(page.getByText("Page 2 of 2")).toBeVisible();
  await page.goBack();
  await expect(page.getByText("Page 1 of 2")).toBeVisible();
});

test("creates, assigns and edits the same task across routes", async ({ page }) => {
  await signIn(page, "editor", "/tasks");
  await page.getByRole("button", { name: "New task" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Title").fill("Cross-view test");
  await dialog.getByLabel("Due date").fill("2027-02-01");
  await dialog.getByLabel("Assignee").selectOption("editor");
  await dialog.getByRole("button", { name: "Create task" }).click();
  await expect(dialog).toHaveCount(0);
  await page.getByLabel("Board for Cross-view test").selectOption("project");
  await expect(page.getByLabel("Board for Cross-view test")).toHaveValue("project");
  await page.getByRole("link", { name: "Project Board" }).click();
  await page.getByRole("link", { name: "Cross-view test" }).click();
  await expect(page.getByText("1 Feb 2027")).toBeVisible();
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  await dialog.getByLabel("Title").fill("Edited across routes");
  await dialog.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("heading", { name: "Edited across routes" })).toBeVisible();
  await page.reload();
  await expect(page.getByText(/Title changed/)).toBeVisible();
  await page.getByRole("link", { name: "Tasks", exact: true }).click();
  await expect(page.getByRole("link", { name: "Edited across routes" })).toBeVisible();
});

test("admins create a board, configure its workflow and retain tasks on deletion", async ({
  page,
}) => {
  await signIn(page);
  await page.getByRole("button", { name: "New board" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Name").fill("Temporary board");
  await dialog.getByRole("button", { name: "Create" }).click();
  await expect(page.getByRole("heading", { name: "Temporary board" })).toBeVisible();
  await page.getByRole("button", { name: "Add column" }).click();
  await dialog.getByLabel("Name").fill("Released");
  await dialog.getByLabel("Workflow stage").selectOption("DONE");
  await dialog.getByRole("button", { name: "Add column" }).click();
  await page
    .getByRole("region", { name: "Released" })
    .getByRole("button", { name: "Add task" })
    .click();
  await dialog.getByLabel("Title").fill("Retain on delete");
  await dialog.getByRole("button", { name: "Create task" }).click();
  await expect(page.getByRole("link", { name: "Retain on delete" })).toBeVisible();
  await page.getByRole("button", { name: "Board options" }).click();
  await page.getByRole("menuitem", { name: "Delete board" }).click();
  await dialog.getByRole("button", { name: "Delete" }).click();
  await expect(page).toHaveURL(/\/boards$/);
  await page.getByRole("link", { name: "Tasks", exact: true }).click();
  const row = page.getByRole("row").filter({ hasText: "Retain on delete" });
  await expect(row.getByText("Done", { exact: true })).toBeVisible();
  await expect(row.getByRole("combobox")).toHaveValue("");
});

test("mobile navigation and the real settings page work with a narrow viewport", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signIn(page);
  await page.getByRole("button", { name: "Open navigation" }).click();
  await page.getByRole("link", { name: "Settings" }).click();
  await expect(page).toHaveURL(/\/settings$/);
  await expect(page.getByRole("heading", { name: "Change password" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test("dragging across columns can be cancelled or committed and survives reload", async ({
  page,
}) => {
  await signIn(page, "editor", "/boards/project");
  const source = page.getByRole("region", { name: "To Do" });
  const target = page.getByRole("region", { name: "Done" });
  const handle = page.getByRole("button", { name: "Move task First card" });
  const card = page.getByRole("link", { name: "First card" });
  async function drag() {
    await handle.hover();
    await page.mouse.down();
    const box = await target.boundingBox();
    if (!box) throw new Error("Missing drop target");
    await page.mouse.move(box.x + box.width / 2, box.y + 100, { steps: 15 });
    await expect(target.locator(card)).toBeVisible();
  }
  await drag();
  await page.keyboard.press("Escape");
  await page.mouse.up();
  await expect(source.locator(card)).toBeVisible();
  await drag();
  const response = page.waitForResponse(
    (response) =>
      response.request().method() === "POST" && response.url().endsWith("/boards/project")
  );
  await page.mouse.up();
  await response;
  await expect(target.locator(card)).toBeVisible();
  await page.reload();
  await expect(target.locator(card)).toBeVisible();
  await card.click();
  await expect(page.getByText("Done", { exact: true }).first()).toBeVisible();
  await expect(page.getByText(/Task moved/)).toBeVisible();
});

test("admin user management supports creating, changing and removing accounts", async ({
  page,
}) => {
  await signIn(page, "admin", "/admin/users");
  await page.getByRole("button", { name: "New user" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("First name").fill("Test");
  await dialog.getByLabel("Last name").fill("Account");
  await dialog.getByLabel("Username").fill("temporary");
  await dialog.getByLabel("Password", { exact: true }).fill("temporary browser test account");
  await dialog.getByRole("button", { name: "Create user" }).click();
  await page.getByRole("button", { name: "Edit temporary" }).click();
  await dialog.getByLabel("Role").selectOption("VIEWER");
  await dialog.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "@temporary" })).toContainText(
    "Viewer"
  );
  await page.getByRole("button", { name: "Delete temporary" }).click();
  await dialog.getByRole("button", { name: "Delete user" }).click();
  await expect(page.getByText("@temporary")).toHaveCount(0);
});
