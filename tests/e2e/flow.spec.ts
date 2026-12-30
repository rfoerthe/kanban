import { expect, test, type Page } from "@playwright/test";
import { signIn } from "./login";

test.afterEach(async ({ page }) => {
  expect((await page.pageErrors()).map((e) => e.message)).toEqual([]);
});

async function board(page: Page, title: string) {
  await signIn(page);
  await page.getByRole("button", { name: "New board" }).click();
  const d = page.getByRole("dialog");
  await d.getByLabel("Name", { exact: true }).fill(title);
  await d.getByRole("button", { name: "Create", exact: true }).click();
  await expect(page.getByRole("heading", { name: title })).toBeVisible();
  return new URL(page.url()).pathname;
}
async function create(page: Page, title: string, column = "To Do") {
  await page
    .getByRole("region", { name: column, exact: true })
    .getByRole("button", { name: "Add task" })
    .click();
  const d = page.getByRole("dialog");
  await d.getByLabel("Title").fill(title);
  await d.getByRole("button", { name: "Create task" }).click();
  await expect(page.getByRole("link", { name: title, exact: true })).toBeVisible();
}

test("limits, filters, swimlanes, saved views and the card side panel", async ({ page }) => {
  const path = await board(page, "Dispatch");
  const dialog = page.getByRole("dialog");
  await page.getByRole("button", { name: "Board options" }).click();
  await page.getByRole("menuitem", { name: "Workflow settings" }).click();
  await dialog.getByLabel("WIP limit").fill("3");
  await dialog.getByLabel("Expected days").fill("7");
  await dialog.getByLabel("Definition of done").fill("Peer approval");
  await dialog.getByRole("button", { name: "Save workflow" }).click();
  await expect(page.getByText("WIP 0 / 3")).toBeVisible();
  await page.getByRole("button", { name: "Options for In Progress" }).click();
  await page.getByRole("menuitem", { name: "Edit column" }).click();
  await dialog.getByLabel("WIP limit").fill("1");
  await dialog.getByLabel("Enforce limit").check();
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await create(page, "Dispatch A", "In Progress");
  await expect(page.getByText("WIP limit reached")).toBeVisible();
  await expect(
    page.getByRole("region", { name: "In Progress" }).getByRole("button", { name: "Add task" })
  ).toBeDisabled();
  await create(page, "Dispatch B");
  await page.getByLabel("Search board").fill("Dispatch A");
  await expect(page.getByRole("link", { name: "Dispatch B" })).toHaveCount(0);
  await page.getByLabel("Swimlanes").selectOption("priority");
  await page.getByRole("button", { name: "Save view" }).click();
  await dialog.getByLabel("View name").fill("Release lane");
  await dialog.getByLabel("Share with this board").check();
  await dialog.getByRole("button", { name: "Save view" }).click();
  await expect(dialog).toHaveCount(0);
  await page.reload();
  await page.getByLabel("Saved views").selectOption({ label: "Release lane · Team" });
  await expect(page.getByLabel("Search board")).toHaveValue("Dispatch A");
  await page.getByRole("link", { name: /Quick view KAN/ }).click();
  await expect(dialog.getByRole("heading", { name: "Dispatch A" })).toBeVisible();
  await dialog.getByLabel("New checklist item").fill("Test release");
  await dialog.getByRole("button", { name: "Add checklist item" }).click();
  await dialog.getByRole("checkbox", { name: "Test release" }).check();
  await expect(dialog.getByText("Checklist · 1/1")).toBeVisible();
  await dialog.getByRole("button", { name: "Close", exact: true }).click();
  await expect(page).toHaveURL(new URL(path, page.url()).toString());
  await expect(page.getByText("1/1")).toBeVisible();
});

test("extended fields, markdown, file download, time log, blocking and trash", async ({ page }) => {
  await signIn(page, "editor", "/tasks/item11");
  await page.getByText("Planning, recurrence and custom fields", { exact: true }).click();
  await page.getByLabel("Project", { exact: true }).fill("Trial");
  await page.getByLabel("Estimate (min)").fill("60");
  await page.getByRole("button", { name: "Custom field", exact: true }).click();
  await page.getByLabel("Field name").fill("Release");
  await page.getByLabel("Value", { exact: true }).fill("January");
  await page.getByRole("button", { name: "Save details" }).click();
  await expect(page.getByText("Release · January")).toBeVisible();
  await page.getByText(/Time log ·/).click();
  await page.getByLabel("Minutes").fill("15");
  await page.getByRole("button", { name: "Log time", exact: true }).click();
  await expect(page.getByText("Time log · 15 / 60 min")).toBeVisible();
  await page.getByText(/Attachments ·/).click();
  await page
    .getByLabel("Choose file")
    .setInputFiles({ name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("proof") });
  await page.getByRole("button", { name: "Upload", exact: true }).click();
  const file = page.getByRole("link", { name: /notes.txt/ });
  await expect(file).toBeVisible();
  const downloaded = await page.request.get((await file.getAttribute("href"))!);
  expect(await downloaded.text()).toBe("proof");
  const comments = page.getByRole("region", { name: "Comments" });
  await comments.getByLabel("New comment").fill("**Reviewed** @admin");
  await comments.getByRole("button", { name: "Post comment" }).click();
  await expect(comments.locator("strong")).toHaveText("Reviewed");
  await page.getByRole("button", { name: /Actions for List item 11/ }).click();
  await page.getByRole("menuitem", { name: "Block task" }).click();
  await page.getByLabel("Reason").fill("Waiting on legal");
  await page.getByRole("button", { name: "Block", exact: true }).click();
  await expect(page.getByText(/Blocked · .*Waiting on legal/)).toBeVisible();
  await page.getByRole("button", { name: /Actions for List item 11/ }).click();
  await page.getByRole("menuitem", { name: "Delete task" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete" }).click();
  await page.getByRole("link", { name: "Trash" }).click();
  await page.getByRole("button", { name: "Restore List item 11" }).click();
  await expect(page.getByText("No tasks match this view.")).toBeVisible();
});

test("live board changes reach another signed-in browser without reloading", async ({
  page,
  browser,
}) => {
  const path = await board(page, "Live team");
  const colleague = await browser.newPage();
  try {
    await signIn(colleague, "editor", path);
    await expect(colleague.getByRole("heading", { name: "Live team" })).toBeVisible();
    await create(page, "Synced task");
    await expect(colleague.getByRole("link", { name: "Synced task" })).toBeVisible({
      timeout: 12000,
    });
    expect(await colleague.pageErrors()).toEqual([]);
  } finally {
    await colleague.close();
  }
});

test("German language preference survives reload and navigation on a small screen", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signIn(page, "reader", "/settings");
  await page.getByLabel("Language").selectOption("de");
  await expect(page.getByRole("heading", { name: "Passwort ändern" })).toBeVisible();
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("lang", "de");
  await page.getByRole("button", { name: "Navigation öffnen" }).click();
  await page.getByRole("link", { name: "Übersicht" }).click();
  await expect(page.getByRole("heading", { name: "Meine Arbeit" })).toBeVisible();
  for (const path of [
    "/boards/project",
    "/tasks",
    "/planning",
    "/analytics",
    "/integrations",
    "/inbox",
    "/search",
  ]) {
    await page.goto(path);
    await expect(page.locator("main h1").first()).toBeVisible();
    await page.evaluate(async () => {
      await document.fonts.ready;
    });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
      path
    ).toBeLessThanOrEqual(390);
  }
});

test("rule creation and authenticated exports work in production", async ({ page }) => {
  const path = await board(page, "Rule board");
  const id = path.split("/").at(-1);
  await page.goto("/automation?board=" + id);
  await page.getByLabel("Then", { exact: true }).selectOption("LABEL");
  await page.getByLabel("Value", { exact: true }).fill("Incoming");
  await page.getByRole("button", { name: "Add rule" }).click();
  await expect(page.getByText("Rule added")).toBeVisible();
  await page.getByRole("link", { name: "Open board ↗" }).click();
  await create(page, "Automated task");
  await expect(page.getByText("Incoming", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Board analytics" }).click();
  await expect(page.getByRole("heading", { name: "Cumulative flow" })).toBeVisible();
  for (const fmt of ["csv", "xlsx", "ics"]) {
    const response = await page.request.get("/api/export/" + fmt + "?board=" + id);
    expect(response.status(), fmt).toBe(200);
    expect(response.headers()["content-disposition"]).toContain("kanban." + fmt);
    if (fmt === "xlsx") expect((await response.body()).subarray(0, 2).toString()).toBe("PK");
  }
});

test("uses a chosen target column, creates a child, and prevents unready transitions", async ({
  page,
}) => {
  const path = await board(page, "Packing");
  await page.getByRole("button", { name: "Options for Done" }).click();
  await page.getByRole("menuitem", { name: "Edit column" }).click();
  const d = page.getByRole("dialog");
  await d.getByLabel(/Require resolved/).check();
  await d.getByRole("button", { name: "Save", exact: true }).click();
  await expect(d).toHaveCount(0);
  await page.goto("/tasks?view=backlog");
  await page.getByRole("button", { name: "New task" }).click();
  await d.getByLabel("Title").fill("Pack and send");
  await d.getByRole("button", { name: "Create task" }).click();
  await expect(d).toHaveCount(0);
  await page.getByRole("link", { name: "All tasks" }).click();
  await page.getByRole("button", { name: "Actions for Pack and send" }).click();
  await page.getByRole("menuitem", { name: "Move to column" }).click();
  await d.getByLabel("Target board").selectOption({ label: "Packing" });
  await d.getByLabel("Target column").selectOption({ label: "In Progress · 0" });
  await d.getByRole("button", { name: "Move task" }).click();
  await expect(d).toHaveCount(0);
  await page.goto(path);
  await page
    .getByRole("region", { name: "In Progress" })
    .getByRole("link", { name: "Pack and send" })
    .click();
  await page.getByText(/Subtasks and dependencies ·/).click();
  await page.getByLabel("Subtask title").fill("Print shipping label");
  await page.getByRole("button", { name: "Create subtask" }).click();
  await expect(page.getByRole("link", { name: /Print shipping label/ })).toBeVisible();
  await page.getByRole("button", { name: "Actions for Pack and send" }).click();
  await page.getByRole("menuitem", { name: "Move to column" }).click();
  await d.getByLabel("Target column").selectOption({ label: "Done · 0" });
  await d.getByRole("button", { name: "Move task" }).click();
  await expect(d.getByRole("alert")).toBeVisible();
  await page.goto(path);
  await expect(
    page.getByRole("region", { name: "To Do" }).getByRole("link", { name: "Print shipping label" })
  ).toBeVisible();
  await expect(
    page.getByRole("region", { name: "In Progress" }).getByRole("link", { name: "Pack and send" })
  ).toBeVisible();
});

test("creates a scoped token, follows the REST lifecycle and revokes access", async ({ page }) => {
  await signIn(page, "editor", "/integrations");
  await page.getByLabel("Token name").fill("Client");
  await page.getByRole("checkbox", { name: "Allow task changes" }).check();
  await page.getByRole("button", { name: "Create token" }).click();
  const secret = await page.locator("code").innerText();
  const headers = { authorization: "Bearer " + secret };
  const saved = await page.request.post("/api/v1/tasks", {
    headers,
    data: { title: "Example from API", columnId: "todo" },
  });
  expect(saved.status()).toBe(201);
  const item = await saved.json();
  const path = "/api/v1/tasks/" + item.id;
  const patched = await page.request.patch(path, {
    headers,
    data: { version: item.version, patch: { description: "New description" } },
  });
  expect(patched.status()).toBe(200);
  const remove = await page.request.delete(path, {
    headers,
    data: { version: (await patched.json()).version },
  });
  expect(remove.status()).toBe(200);
  expect((await remove.json()).trashedAt).not.toBeNull();
  await page.getByRole("button", { name: "Revoke" }).click();
  await expect(page.getByRole("button", { name: "Revoke" })).toHaveCount(0);
  expect((await page.request.get(path, { headers })).status()).toBe(401);
  await page.goto("/tasks?view=trash");
  await page.getByRole("button", { name: "Restore Example from API" }).click();
  await expect(page.getByRole("link", { name: "Example from API" })).toHaveCount(0);
});

test("creates a board template and imports a private copy", async ({ page }) => {
  const path = await board(page, "Library original");
  await create(page, "Retained on import");
  await page.goto("/boards");
  await page.getByRole("button", { name: "Board library" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel(/Source board/).selectOption({ label: "Library original" });
  await dialog.getByLabel("Template name").fill("Library template");
  await dialog.getByRole("button", { name: "Save template" }).click();
  await expect(dialog.getByText("Template saved")).toBeVisible();
  const data = await page.request.get("/api/boards/transfer?board=" + path.split("/").at(-1));
  expect(data.status()).toBe(200);
  await dialog
    .getByLabel("Import JSON")
    .setInputFiles({ name: "board.json", mimeType: "application/json", buffer: await data.body() });
  await dialog.getByRole("button", { name: "Import board" }).click();
  await expect(page).toHaveURL(/\/boards\/.+/);
  expect(new URL(page.url()).pathname).not.toBe(path);
  await expect(page.getByRole("link", { name: "Retained on import" })).toBeVisible();
  await page.getByRole("button", { name: "Board options" }).click();
  await page.getByRole("menuitem", { name: "Board access" }).click();
  await expect(dialog.getByLabel("Visibility")).toHaveValue("RESTRICTED");
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await page.goto("/boards");
  await page.getByRole("button", { name: "New board" }).click();
  await dialog.getByLabel("Name", { exact: true }).fill("Template copy");
  await dialog.getByLabel(/Board template/).selectOption({ label: "Library template" });
  await dialog.getByRole("button", { name: "Create", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Template copy" })).toBeVisible();
  await expect(page.getByRole("region", { name: "In Progress" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Retained on import" })).toHaveCount(0);
});

test("workspace admins can grant team access and issue a one-time invitation link", async ({
  page,
  browser,
}) => {
  await signIn(page, "admin", "/admin/workspace");
  await page.getByLabel("Team name").fill("Support");
  await page.getByRole("checkbox", { name: /editor Tester/ }).check();
  await page.getByRole("button", { name: "Save team" }).click();
  await expect(page.getByLabel("Choose team")).not.toHaveValue("");
  await page.getByLabel("Email", { exact: true }).fill("invited@example.org");
  await page.getByRole("button", { name: "Create invitation" }).click();
  const url = await page.locator("code").innerText();
  const member = await browser.newPage();
  try {
    await member.goto(url);
    await member.getByLabel("First name").fill("New");
    await member.getByLabel("Last name").fill("Reader");
    await member.getByLabel("Username").fill("invited");
    await member.getByLabel("Password").fill("a unique invitation test password");
    await member.getByRole("button", { name: "Accept invitation" }).click();
    await expect(member).toHaveURL(/\/boards\/.+/);
    await expect(member.getByRole("button", { name: "Add task" })).toHaveCount(0);
    await member.goto(url);
    await member.getByRole("button", { name: "Accept invitation" }).click();
    await expect(member.getByRole("alert")).toBeVisible();
  } finally {
    await member.close();
  }
});

test("suggests eligible mentions, persists duplicate checklists, and limits calendar feed access", async ({
  page,
}) => {
  const path = await board(page, "Template workflow");
  await create(page, "Publish news");
  await page.getByRole("link", { name: "Publish news", exact: true }).click();
  const discussion = page.getByRole("region", { name: "Comments" });
  await discussion.getByLabel("New comment").fill("Ready @ed");
  await discussion.getByRole("button", { name: "@editor", exact: true }).click();
  await expect(discussion.getByLabel("New comment")).toHaveValue("Ready @editor ");
  await discussion.getByRole("button", { name: "Post comment" }).click();
  await expect(discussion.getByText("Ready @editor")).toBeVisible();
  await page.getByLabel("New checklist item").fill("Review copy");
  await page.getByRole("button", { name: "Add checklist item" }).click();
  await expect(page.getByRole("checkbox", { name: "Review copy" })).toBeVisible();
  await page.getByRole("button", { name: "Actions for Publish news" }).click();
  await page.getByRole("menuitem", { name: "Duplicate task" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Title").fill("Publish news copy");
  await dialog.getByLabel("Target column").selectOption({ label: "In Progress" });
  await dialog.getByRole("button", { name: "Duplicate", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Publish news copy" })).toBeVisible();
  await expect(page.getByRole("checkbox", { name: "Review copy" })).not.toBeChecked();
  await page.goto(path);
  await expect(
    page
      .getByRole("region", { name: "In Progress" })
      .getByRole("link", { name: "Publish news copy" })
  ).toBeVisible();
  await page.goto("/integrations");
  await page.getByText("Subscribe to my tasks").click();
  await page.getByRole("button", { name: "Generate private link" }).click();
  const url = await page.locator("code").innerText();
  const response = await page.request.get(url);
  expect(await response.text()).toContain("BEGIN:VCALENDAR");
  await page.getByRole("button", { name: "Revoke", exact: true }).click();
  await expect(page.getByRole("button", { name: "Revoke", exact: true })).toHaveCount(0);
  expect((await page.request.get(url)).status()).toBe(404);
});
