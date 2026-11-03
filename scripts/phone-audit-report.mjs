import { readFile, writeFile } from "node:fs/promises";
const sizes = [
  [320, 700],
  [390, 844],
  [430, 932],
  [667, 375],
  [844, 390],
  [768, 1024],
  [1440, 1000],
];
const configurations = [];
for (const engine of ["chromium", "webkit"]) {
  for (const [width, height] of sizes)
    for (const theme of ["light", "dark"]) {
      const path = `artifacts/mobile-polish/${engine}/${width}-${height}-${theme}-audit.json`;
      const screens = JSON.parse(await readFile(path, "utf8"));
      if (screens.length !== 12)
        throw new Error(
          `Incomplete audit: ${path} (${screens.length}/12 screens)`,
        );
      const findings = screens.filter(
        (s) =>
          s.accessibility.length ||
          s.oversizedActions.length ||
          s.smallInputs?.length ||
          s.overflowingTitles?.length,
      );
      if (findings.length)
        throw new Error(
          `Unresolved findings: ${path}\n${JSON.stringify(findings)}`,
        );
      configurations.push({
        engine,
        width,
        height,
        theme,
        screens: screens.length,
      });
    }
}
const checks = configurations.reduce((sum, row) => sum + row.screens, 0);
const report = `# RepLog phone UI audit — October 25, 2026

${configurations.length} browser/size/theme configurations completed, covering ${checks} screen checks with no remaining recorded accessibility, oversized-action or small-form-text findings.

## Coverage

| Viewport | Coverage |
| --- | --- |
${sizes.map(([w, h]) => `| ${w} × ${h} | Chromium and WebKit; light and dark |`).join("\n")}

Every configuration visits Overview, Routines, the routine editor, Exercises, History, Progress, Settings, account editing, a live workout, the exercise picker, filtered exercise results, and manual workout entry. The run checks document overflow, dialog bounds, dialog overflow, WCAG A/AA findings, phone action heights above 56px, and form text below 16px. It also checks 44px workout-row targets, unit conversion, entering a set, notes, draft saving, and simulated keyboard resizing.

Additional focused browser checks cover the uploaded avatar, the combined four-metric activity chart, the visible weekly muscle diagram, blank reps and completion after both fields, custom weights, multi-selection, manual-workout saving, step corrections and detailed insights. iPhone-sized mobile contexts check portrait/landscape search and simulated visual viewport scrolling/resizing.

## Changes

- Compact workout toolbar: a 76 × 44px unit selector, Add exercise, and a 44px controls menu. Secondary actions and notes use that menu.
- New strength rows start with blank reps, including manual entries, routine starts, swapped exercises and added sets. Weight alone does not confirm reps. Entering both fields logs a live set automatically; completed records keep their actual values.
- Duration, volume, sets and reps appear together on one chart. Colours use separate relative scales, clearly labelled; selecting a period shows exact values in their real units.
- The human diagram is visible in a separate weekly card, with front/back views, calves, forearms and a muscle chooser. Its Monday-to-today coverage is independent of the activity period and excludes samples, warm-ups and future logs.
- Daily steps uses a small today/average/goal summary; View insights opens detailed period charts. Existing logging and history editing remain available.
- Phone form text stays at least 16px. Set-number targets now match the 44px input rows. Header actions align, and selected Settings has sufficient contrast in dark mode.

## Evidence and limits

JSON findings and screenshots are saved under \`artifacts/mobile-polish/\`. Focused chart/map screenshots are in \`artifacts/phone-audit/\`; step-card screenshots are in \`artifacts/daily-steps/\`. Regenerate this summary with \`node scripts/phone-audit-report.mjs\` after running both engine matrices.

All audit accounts use disposable databases. This audit does not write fixture data into the user's real account. Browser emulation and simulated viewport events do not replace a physical iPhone software-keyboard check.
`;
await writeFile("docs/PHONE-UI-AUDIT.md", report);
console.log(
  JSON.stringify({
    configurations: configurations.length,
    screenChecks: checks,
    remainingFindings: 0,
    report: "docs/PHONE-UI-AUDIT.md",
  }),
);
