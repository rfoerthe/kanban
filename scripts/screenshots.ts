import { spawn } from "node:child_process";
import type { ChildProcess } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { mkdir, readFile } from "node:fs/promises";
import { createServer } from "node:net";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout } from "node:timers/promises";
import { parseArgs } from "node:util";
import { createClient } from "@libsql/client";
import { chromium } from "@playwright/test";
import type { Browser, Page } from "@playwright/test";
import sharp from "sharp";
import { hashPassword } from "../src/features/auth/password";
import { build } from "./demo/build";
import { day } from "./demo/calendar";
import { people, readContent } from "./demo/content";
import { load } from "./demo/store";
import { migrate } from "./migrations";

// Takes the pictures for README.md and doc/ from the demo data. The built app runs with a
// temporary database, so neither the database in .env nor the passwords in .env.dev are used.

interface Shot {
  user: string;
  path: string;
  size: [width: number, height: number];
  // Width of the file. Without it the picture keeps two pixels per CSS pixel.
  width?: number;
  dark?: boolean;
  phone?: boolean;
  // Limits the picture to this part of the page.
  area?: "main" | "dialog";
  steps?: (page: Page) => Promise<void>;
}

const phone = { size: [390, 800], phone: true } satisfies Partial<Shot>;
// Two weeks ahead, because most due dates of the demo data lie in the near future.
const month = new Date(Date.now() + 14 * day).toISOString().slice(0, 7);

const shots: Record<string, Shot> = {
  board: {
    user: "jonas.reuter",
    path: "/boards/crm-demo-frontend",
    size: [1660, 960],
    width: 2000,
  },
  "board-dark": {
    user: "jonas.reuter",
    path: "/boards/crm-demo-frontend",
    size: [1660, 960],
    width: 2000,
    dark: true,
  },
  workflow: {
    user: "jonas.reuter",
    path: "/boards/crm-demo-frontend",
    size: [1280, 1100],
    area: "dialog",
    async steps(page) {
      await page.getByRole("button", { name: "Board options" }).click();
      await page.getByRole("menuitem", { name: "Workflow settings" }).click();
      await page.getByRole("dialog").getByText("Capacity groups").click();
    },
  },
  column: {
    user: "sabine.krueger",
    path: "/boards/crm-demo-release",
    size: [1280, 1100],
    area: "dialog",
    async steps(page) {
      await page.getByRole("button", { name: "Options for Ausgeliefert" }).click();
      await page.getByRole("menuitem", { name: "Edit column" }).click();
      await page.getByRole("dialog").getByText("Transition rules and policies").click();
    },
  },
  swimlanes: {
    user: "andreas.falk",
    path: "/boards/crm-demo-backend",
    size: [1440, 900],
    width: 1760,
    async steps(page) {
      await page.getByLabel("Swimlanes").selectOption("project");
    },
  },
  task: {
    user: "sabine.krueger",
    path: "/tasks/crm-demo-release-card-sicherheitspruefung",
    size: [1280, 980],
    width: 1760,
  },
  tasks: {
    user: "theresa.boehm",
    path: "/tasks?assignee=me",
    size: [1280, 830],
    width: 1760,
    async steps(page) {
      for (const row of [1, 2, 3]) await page.getByRole("checkbox").nth(row).check();
    },
  },
  dashboard: { user: "theresa.boehm", path: "/dashboard", size: [1280, 860], width: 1760 },
  planning: {
    user: "nadine.weiss",
    path: `/planning?month=${month}&view=timeline&board=crm-demo-release`,
    size: [1280, 740],
    width: 1760,
  },
  analytics: {
    user: "jonas.reuter",
    path: "/analytics?board=crm-demo-frontend&days=90",
    size: [1440, 960],
    width: 1760,
    dark: true,
  },
  automation: {
    user: "nadine.weiss",
    path: "/automation?board=crm-demo-wartung",
    size: [1280, 540],
    width: 1760,
    area: "main",
  },
  integrations: {
    user: "admin",
    path: "/integrations",
    size: [1280, 880],
    width: 1760,
    area: "main",
  },
  access: {
    user: "admin",
    path: "/admin/workspace",
    size: [1280, 745],
    width: 1760,
    area: "main",
    async steps(page) {
      await page.getByLabel("Choose team").selectOption({ label: "Frontend" });
    },
  },
  "phone-board": { ...phone, user: "lea.hoffmann", path: "/boards/crm-demo-frontend" },
  "phone-task": {
    ...phone,
    user: "lea.hoffmann",
    path: "/tasks/crm-demo-frontend-card-regeln-editor",
  },
  "phone-dashboard": { ...phone, user: "theresa.boehm", path: "/dashboard" },
  "phone-planning": { ...phone, user: "lea.hoffmann", path: `/planning?month=${month}` },
};

const password = randomUUID();

async function fill(url: string) {
  const db = createClient({ url });
  try {
    await migrate(db);
    const hash = await hashPassword(password);
    await db.execute({
      sql: `INSERT INTO User (id,username,firstName,lastName,role,passwordHash)
        VALUES ('admin','admin','Kanban','Admin','ADMIN',?)`,
      args: [hash],
    });
    const content = await readContent();
    const hashes = new Map(people(content).map(({ username }) => [username, hash]));
    await load(db, build(content, hashes));
  } finally {
    db.close();
  }
}

async function freePort() {
  const probe = createServer().listen(0, "127.0.0.1");
  await once(probe, "listening");
  const { port } = probe.address() as AddressInfo;
  probe.close();
  return port;
}

async function start(url: string, port: number) {
  // Next.js also reads .env. Empty values keep the services configured there out of the pictures.
  const names = (await readFile(".env.example", "utf8")).match(/[A-Z_]+(?==)/g) ?? [];
  return spawn(
    process.execPath,
    ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", String(port)],
    {
      stdio: ["ignore", "ignore", "inherit"],
      env: {
        ...process.env,
        ...Object.fromEntries(names.map((name) => [name, ""])),
        NODE_ENV: "production",
        TURSO_DATABASE_URL: url,
      },
    }
  );
}

async function ready(app: ChildProcess, address: string) {
  for (let attempt = 0; attempt < 100 && app.exitCode === null; attempt++) {
    const answered = await fetch(address).then(
      (response) => response.ok,
      () => false
    );
    if (answered) return;
    await setTimeout(200);
  }
  throw new Error("The app did not start. Build it first with npm run build.");
}

// Rounded corners and a thin line set the picture apart from light and dark pages.
async function frame(picture: Buffer, radius: number) {
  const { width, height } = await sharp(picture).metadata();
  const shape = (attributes: string) =>
    Buffer.from(`<svg width="${width}" height="${height}"><rect ${attributes}/></svg>`);
  return sharp(picture)
    .ensureAlpha()
    .composite([
      { input: shape(`width="${width}" height="${height}" rx="${radius}"`), blend: "dest-in" },
      {
        input: shape(
          `x="1" y="1" width="${width - 2}" height="${height - 2}" rx="${radius - 1}"
            fill="none" stroke="#808080" stroke-opacity=".45" stroke-width="2"`
        ),
      },
    ])
    .png()
    .toBuffer();
}

async function take(browser: Browser, baseURL: string, shot: Shot) {
  const [width, height] = shot.size;
  const context = await browser.newContext({
    baseURL,
    // The app follows the language and the color scheme of the browser.
    locale: "en-GB",
    colorScheme: shot.dark ? "dark" : "light",
    viewport: { width, height },
    deviceScaleFactor: 2,
    isMobile: shot.phone,
    hasTouch: shot.phone,
  });
  context.setDefaultTimeout(10_000);
  const login = await context.newPage();
  await login.goto("/login");
  await login.getByLabel("Username").fill(shot.user);
  await login.getByLabel("Password", { exact: true }).fill(password);
  await login.getByRole("button", { name: "Sign In" }).click();
  await login.waitForURL("**/boards");
  await login.close();

  const page = await context.newPage();
  // The app opens this stream as soon as it reacts to input.
  await Promise.all([page.waitForRequest("**/api/live"), page.goto(shot.path)]);
  // The views for errors and missing records answer with 200 too, but have no title bar.
  if (!(await page.getByRole("main").locator("header").isVisible()))
    throw new Error(`${shot.path} does not show the expected page.`);
  await shot.steps?.(page);
  await page.mouse.move(0, 0);
  const picture = await (shot.area ? page.getByRole(shot.area) : page).screenshot({
    animations: "disabled",
  });
  const [error] = await page.pageErrors();
  if (error) throw error;
  await context.close();
  return frame(picture, 2 * (shot.phone ? 24 : shot.area === "dialog" ? 14 : 12));
}

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { out: { type: "string", default: "doc/assets" } },
  });
  const unknown = positionals.filter((name) => !Object.hasOwn(shots, name));
  if (unknown.length)
    throw new Error(
      `Unknown picture: ${unknown.join(", ")}. Choose from ${Object.keys(shots).join(", ")}.`
    );
  const queue = positionals.length ? positionals : Object.keys(shots);
  await mkdir(values.out, { recursive: true });

  const directory = mkdtempSync(join(tmpdir(), "kanban-screenshots-"));
  process.on("exit", () => rmSync(directory, { recursive: true, force: true }));
  process.once("SIGINT", () => process.exit(130));
  const url = "file:" + join(directory, "demo.db");
  await fill(url);

  const port = await freePort();
  const address = `http://127.0.0.1:${port}`;
  const app = await start(url, port);
  try {
    await ready(app, address + "/login");
    const browser = await chromium.launch();
    const worker = async () => {
      for (let name = queue.shift(); name; name = queue.shift()) {
        const picture = await take(browser, address, shots[name]).catch((error: unknown) => {
          throw new Error(`${name}: ${error instanceof Error ? error.message : String(error)}`);
        });
        const file = join(values.out, name + ".png");
        const { width, height, size } = await sharp(picture)
          .resize({ width: shots[name].width })
          .png({ palette: true, dither: 0, effort: 10, compressionLevel: 9 })
          .toFile(file);
        console.log(`${file} (${width} × ${height}, ${Math.round(size / 1024)} KB)`);
      }
    };
    try {
      // The app allows five sign-in attempts at a time for each account.
      await Promise.all(Array.from({ length: 4 }, worker));
    } finally {
      await browser.close();
    }
  } finally {
    app.kill();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
