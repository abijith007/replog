import { chromium } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { spawn } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { randomUUID } from "node:crypto";
const base = "http://127.0.0.1:3108";
const out = resolve(process.env.AUDIT_OUTPUT ?? "artifacts/ui-audit");
const temporary = await mkdtemp(join(tmpdir(), "workout-ui-audit-"));
await mkdir(out, { recursive: true });
const server = spawn(
  process.execPath,
  [
    "node_modules/next/dist/bin/next",
    "dev",
    "--webpack",
    "--hostname",
    "127.0.0.1",
    "-p",
    "3108",
  ],
  {
    env: {
      ...process.env,
      APP_URL: base,
      NEXT_DIST_DIR: ".next-audit",
      DATABASE_PATH: join(temporary, "audit.db"),
      ALLOW_SIGNUP: "true",
    },
    stdio: ["ignore", "pipe", "pipe"],
  },
);
let logs = "";
server.stdout.on("data", (b) => (logs += b));
server.stderr.on("data", (b) => (logs += b));
const results = [];
let browser;
function date(days = 0) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
async function seed(context, empty = false) {
  const response = await context.request.post(base + "/api/auth/signup", {
    headers: { origin: base },
    data: {
      email: `audit-${randomUUID()}@workout.test`,
      password: "Visual-audit-password-2026",
      name: "Alex Morgan",
    },
  });
  if (!response.ok()) throw new Error("Audit account failed.");
  const initial = await (await context.request.get(base + "/api/state")).json();
  const s = initial.state;
  s.settings = {
    ...s.settings,
    unit: "kg",
    reportUnit: "kg",
    bodyweightUnit: "kg",
    weeklyGoal: 5,
  };
  s.routines = s.routines.slice(0, 3).map((r, i) => ({
    ...r,
    id: ["push", "pull", "legs"][i],
    name: ["Push", "Pull", "Legs"][i],
    days: [[2], [3], [5]][i],
    exercises: r.exercises.slice(0, 3),
  }));
  s.routines.push(
    {
      ...structuredClone(s.routines[0]),
      id: "upper",
      name: "Upper",
      days: [6],
    },
    {
      ...structuredClone(s.routines[2]),
      id: "lower",
      name: "Lower",
      days: [0],
    },
  );
  s.planning = {
    restDays: [1, 4],
    carryForward: true,
    startsOn: date(-21),
    exceptions: [],
  };
  s.workouts = Array.from({ length: 16 }, (_, i) => {
    const r = s.routines[i % 5],
      day = date(-32 + i * 2);
    return {
      id: randomUUID(),
      name: r.name,
      routineId: r.id,
      unit: "kg",
      startedAt: new Date(day + "T17:00:00").toISOString(),
      completedAt: new Date(day + "T18:00:00").toISOString(),
      duration: 3600,
      notes: "Felt strong. Controlled reps throughout.",
      exercises: r.exercises.map((e) => ({
        exerciseId: e.exerciseId,
        notes: e.notes,
        target: {
          sets: e.sets,
          repMin: e.repMin,
          repMax: e.repMax,
          rest: e.rest,
        },
        sets: Array.from({ length: e.sets }, () => ({
          id: randomUUID(),
          weight: 40 + i * 2.5,
          reps: 8,
          rpe: 8,
          kind: "normal",
          done: true,
        })),
      })),
    };
  });
  s.measurements = Array.from({ length: 8 }, (_, i) => ({
    id: randomUUID(),
    date: date(-28 + i * 3),
    weight: 78 - i * 0.3,
    note: "",
  }));
  const r = s.routines[0];
  const exercises = r.exercises.map((e) => ({
    exerciseId: e.exerciseId,
    notes: "",
    target: { sets: e.sets, repMin: e.repMin, repMax: e.repMax, rest: e.rest },
    sets: Array.from({ length: e.sets }, () => ({
      id: randomUUID(),
      weight: 60,
      reps: 8,
      rpe: null,
      kind: "normal",
      done: false,
    })),
  }));
  s.draft = {
    id: randomUUID(),
    name: "Push",
    routineId: r.id,
    unit: "kg",
    startedAt: new Date().toISOString(),
    notes: "",
    exercises,
  };
  s.manualDraft = {
    ...structuredClone(s.draft),
    id: randomUUID(),
    performedOn: date(-1),
    finishedAt: "18:00",
    durationMinutes: 45,
  };
  if (empty) {
    s.routines = s.routines.map((r) => ({ ...r, exercises: [] }));
    s.workouts = [];
    s.measurements = [];
    s.draft = null;
    s.manualDraft = null;
    s.planning.startsOn = date();
  }
  const saved = await context.request.put(base + "/api/state", {
    headers: { origin: base },
    data: { state: s, version: initial.version },
  });
  if (!saved.ok()) throw new Error(await saved.text());
}
async function capture(page, width, name, { axe = true } = {}) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    window.scrollTo({ top: 0, behavior: "instant" });
  });
  await page.screenshot({
    path: join(out, `${width}-${name}.png`),
    fullPage: true,
  });
  if (name === "exercises")
    await page
      .locator(".exercise-filters")
      .screenshot({ path: join(out, `${width}-exercise-filters.png`) });
  if (name === "exercise-picker")
    await page
      .getByRole("dialog")
      .screenshot({ path: join(out, `${width}-picker-dialog.png`) });
  const geometry = await page.evaluate(() => {
    const modal = document.querySelector("dialog[open]");
    const m = modal?.getBoundingClientRect();
    return {
      viewport: innerWidth,
      documentWidth: document.documentElement.scrollWidth,
      overflow: document.documentElement.scrollWidth > innerWidth,
      modal: m
        ? {
            x: m.x,
            y: m.y,
            width: m.width,
            height: m.height,
            clipped:
              m.x < 7 ||
              m.y < 7 ||
              m.right > innerWidth - 7 ||
              m.bottom > innerHeight - 7,
          }
        : null,
      smallText: [
        ...document.querySelectorAll(
          "main p, .modal p, main button, .modal button",
        ),
      ]
        .filter(
          (e) =>
            e.getClientRects().length &&
            parseFloat(getComputedStyle(e).fontSize) < 11,
        )
        .slice(0, 15)
        .map((e) => ({
          text: e.textContent.trim().slice(0, 60),
          size: getComputedStyle(e).fontSize,
        })),
    };
  });
  const a = axe
    ? await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
        .analyze()
    : { violations: [] };
  const violations = a.violations.map((v) => ({
    id: v.id,
    impact: v.impact,
    description: v.help,
    nodes: v.nodes.map((n) => ({
      target: n.target,
      summary: n.failureSummary,
    })),
  }));
  results.push({ width, name, ...geometry, violations });
  await writeFile(
    join(out, "report.json"),
    JSON.stringify({ generatedAt: new Date().toISOString(), results }, null, 2),
  );
  console.log(
    `${width} ${name}: ${geometry.overflow ? "OVERFLOW " : ""}${geometry.modal?.clipped ? "DIALOG CLIPPED " : ""}${violations.map((v) => `${v.id}(${v.nodes.length})`).join(", ") || "no accessibility violations"}`,
  );
}
async function close(page) {
  if (await page.getByRole("dialog").count())
    await page
      .getByRole("button", { name: "Close dialog", exact: true })
      .click();
}
async function nav(page, name) {
  const mobile = await page.locator(".bottom-nav").isVisible();
  const bottom = page
    .locator(".bottom-nav")
    .getByRole("button", { name, exact: true });
  if (mobile && (await bottom.count())) await bottom.click();
  else {
    if (mobile)
      await page
        .getByRole("button", { name: "Open navigation", exact: true })
        .click();
    await page
      .locator(".sidebar nav")
      .getByRole("button", { name, exact: true })
      .click();
  }
}
async function scene(page, width, name, fn) {
  try {
    await fn();
    await capture(page, width, name);
  } catch (e) {
    results.push({ width, name, error: e.message });
    console.log(`${width} ${name}: ERROR ${e.message.slice(0, 180)}`);
    await page
      .screenshot({
        path: join(out, `${width}-${name}-error.png`),
        fullPage: true,
      })
      .catch(() => {});
    await close(page).catch(() => {});
  }
}
try {
  for (let i = 0; i < 120; i++) {
    try {
      if ((await fetch(base + "/api/health")).ok) break;
    } catch {}
    if (server.exitCode !== null) throw new Error("Audit server exited.");
    await new Promise((r) => setTimeout(r, 500));
  }
  browser = await chromium.launch({ headless: true });
  for (const width of [320, 390, 768, 844, 1440]) {
    const context = await browser.newContext({
      viewport: {
        width,
        height: width === 844 ? 440 : width < 768 ? 844 : 1000,
      },
      reducedMotion: "reduce",
    });
    const page = await context.newPage();
    page.setDefaultTimeout(8000);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(base);
    await page.getByLabel("Email address").waitFor();
    await capture(page, width, "auth");
    await seed(context);
    await page.reload();
    await page
      .getByRole("button", { name: "Open settings", exact: true })
      .waitFor();
    await capture(page, width, "overview");
    await scene(page, width, "training-insights", async () => {
      await page
        .getByRole("button", { name: "Training insights", exact: true })
        .click();
    });
    await scene(page, width, "insight-patterns", async () => {
      await page
        .getByRole("button", { name: "Patterns & trends", exact: true })
        .click();
    });
    await scene(page, width, "insights-method", async () => {
      await page
        .getByText("How these suggestions work", { exact: true })
        .click();
    });
    await close(page);
    await scene(page, width, "weekly-plan", async () => {
      await page
        .getByRole("button", { name: "Edit weekly plan", exact: true })
        .click();
    });
    await close(page);
    await scene(page, width, "calendar-day", async () => {
      await page.locator(".week-day.today").click();
    });
    await close(page);
    await nav(page, "Routines");
    await capture(page, width, "routines");
    await scene(page, width, "routine-sharing", async () => {
      await page.locator(".routine-options > summary").first().click();
      await page
        .getByRole("button", { name: "Share Push", exact: true })
        .click();
    });
    await close(page);
    await scene(page, width, "routine-import-preview", async () => {
      const file = {
        format: "replog-routine",
        version: 1,
        name: "Shared Push",
        description: "",
        color: "#f4dacb",
        exercises: [
          {
            definition: {
              id: "bench",
              name: "Bench Press",
              muscle: "Chest",
              equipment: "Barbell",
              instructions: "",
            },
            prescription: {
              sets: 3,
              repMin: 8,
              repMax: 12,
              rest: 90,
              notes: "",
            },
          },
        ],
      };
      await page.getByLabel("Routine file", { exact: true }).setInputFiles({
        name: "push.replog.json",
        mimeType: "application/json",
        buffer: Buffer.from(JSON.stringify(file)),
      });
    });
    await close(page);
    await scene(page, width, "routine-editor", async () => {
      await page
        .getByRole("button", { name: "Edit Push", exact: true })
        .click();
    });
    await close(page);
    await nav(page, "Exercises");
    await capture(page, width, "exercises");
    await scene(page, width, "exercise-detail", async () => {
      await page.locator(".library-exercise").first().click();
    });
    await close(page);
    await scene(page, width, "custom-exercise", async () => {
      await page
        .getByRole("button", { name: "Custom exercise", exact: true })
        .click();
    });
    await close(page);
    await nav(page, "History");
    await capture(page, width, "history");
    await scene(page, width, "workout-detail", async () => {
      await page.locator(".history-item").first().click();
    });
    await close(page);
    await nav(page, "Progress");
    await capture(page, width, "progress");
    await scene(page, width, "measurement", async () => {
      await page
        .getByRole("button", { name: "Log bodyweight", exact: true })
        .click();
    });
    await close(page);
    await page
      .getByRole("button", { name: "Open settings", exact: true })
      .click();
    await capture(page, width, "settings");
    if (width < 768) {
      await scene(page, width, "mobile-navigation", async () => {
        await page
          .getByRole("button", { name: "Open navigation", exact: true })
          .click();
      });
      await page.keyboard.press("Escape");
    }
    await scene(page, width, "password", async () => {
      await page.getByRole("button", { name: "Change", exact: true }).click();
    });
    await close(page);
    await page.locator(".resume-banner").click();
    await capture(page, width, "live-workout");
    await scene(page, width, "exercise-picker", async () => {
      await page
        .getByRole("button", { name: "Swap Bench Press", exact: true })
        .click();
    });
    await page.getByLabel("Search exercises", { exact: true }).fill("V-s");
    await capture(page, width, "missing-exercise");
    await page
      .getByRole("button", { name: "Create “V-s”", exact: true })
      .click();
    await capture(page, width, "inline-create-exercise");
    await close(page);
    await close(page);
    await page
      .getByRole("button", { name: "Open settings", exact: true })
      .click();
    await page.locator(".manual-entry-banner").click();
    await capture(page, width, "manual-workout");
    await scene(page, width, "search", async () => {
      await page
        .getByRole("button", { name: "Search workspace", exact: true })
        .click();
    });
    await close(page);
    await seed(context, true);
    await page.reload();
    await page
      .getByRole("button", { name: "Open settings", exact: true })
      .waitFor();
    await capture(page, width, "empty-overview");
    await scene(page, width, "empty-insights", async () => {
      await page
        .getByRole("button", { name: "Training insights", exact: true })
        .click();
    });
    await close(page);
    await scene(page, width, "empty-insight-patterns", async () => {
      await page
        .getByRole("button", { name: "Training insights", exact: true })
        .click();
      await page
        .getByRole("button", { name: "Patterns & trends", exact: true })
        .click();
    });
    await close(page);
    await nav(page, "Routines");
    await capture(page, width, "empty-routines");
    await page
      .locator(".routine-card")
      .filter({ has: page.getByRole("heading", { name: "Push", exact: true }) })
      .getByRole("button", { name: "Start routine", exact: true })
      .click();
    await capture(page, width, "empty-live-workout");
    await scene(page, width, "gym-equipment", async () => {
      await page
        .getByRole("button", { name: "Choose gym equipment", exact: true })
        .click();
    });
    await close(page);
    await scene(page, width, "cardio-live", async () => {
      await page
        .getByRole("button", { name: "Choose an exercise", exact: true })
        .click();
      await page
        .getByLabel("Search exercises", { exact: true })
        .fill("Treadmill");
      await page
        .getByRole("dialog")
        .getByRole("button", { name: /^Treadmill/ })
        .click();
      await page
        .getByLabel("Treadmill interval 1 minutes", { exact: true })
        .fill("25");
      await page
        .getByLabel("Treadmill interval 1 minutes", { exact: true })
        .blur();
    });
    await nav(page, "History");
    await capture(page, width, "empty-history");
    await nav(page, "Progress");
    await capture(page, width, "empty-progress");
    if (errors.length) results.push({ width, name: "runtime", errors });
    await context.close();
  }
  const summary = {
    screens: results.length,
    accessibilityViolations: results.reduce(
      (n, r) => n + (r.violations?.length ?? 0),
      0,
    ),
    overflow: results.filter((r) => r.overflow).length,
    clippedDialogs: results.filter((r) => r.modal?.clipped).length,
    errors: results.filter((r) => r.error || r.errors?.length).length,
  };
  await writeFile(
    join(out, "report.json"),
    JSON.stringify(
      { generatedAt: new Date().toISOString(), summary, results },
      null,
      2,
    ),
  );
  console.log(`Audit saved to ${out}; ${JSON.stringify(summary)}`);
  if (
    (summary.accessibilityViolations ||
      summary.overflow ||
      summary.clippedDialogs ||
      summary.errors) &&
    process.env.AUDIT_ALLOW_FINDINGS !== "1"
  )
    process.exitCode = 1;
} catch (e) {
  console.error(e);
  console.error(logs.slice(-5000));
  process.exitCode = 1;
} finally {
  await browser?.close();
  server.kill("SIGTERM");
  await new Promise((r) => {
    if (server.exitCode !== null) r();
    else {
      server.once("exit", r);
      setTimeout(() => {
        server.kill("SIGKILL");
        r();
      }, 3000).unref();
    }
  });
  await rm(temporary, { recursive: true, force: true });
}
