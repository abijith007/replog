# Logging context, weekly review and managed server

The approved features are last-session previews, exercise-specific weight steps, pinned swap alternatives, a weekly check-in, and automatic server recovery. Machine setup fields were excluded.

## In the app

- **Last session:** expand the row above an exercise's set table. It shows actual working sets and notes from the previous real session before the workout being entered. Editing a historical workout excludes that workout and later sessions. The preview never fills or completes rows.
- **Weight increments:** open an exercise's **Notes, cues & tools → Weight increments**. The saved spacing applies to its weight menu and suggested progression. It retains its saved unit and converts when workout units change. **Use app defaults** clears only the increment. Menus follow the latest entered load; custom entry remains available, and expanded menus are bounded to keep phones responsive.
- **Preferred alternatives:** open **Swap** and pin an alternative. Up to eight preferences are saved for each original exercise. They appear first among results matching the current filters. Swapping retains the original exercise's completed sets and creates blank reps for the replacement.
- **Weekly check-in:** expand the compact Home card. It combines daily weight averages, comparable estimated strength and average logged steps, with one focus. Waist appears only when it was measured in the selected week; weight-only users see no empty waist card or prompts to track it. Current partial weeks compare the same elapsed weekdays in the previous week. Weight changes need three distinct weigh-in days in each period. Missing days aren't zero. Strength compares working sets of 1–12 reps for the same weighted exercise; samples, warm-ups, cardio, timed, assisted and bodyweight exercises are excluded from these estimates. These figures do not directly estimate body fat.

Preferences use the existing durable local state and server sync. Independent exercise preferences merge across devices; competing changes to the same increment require review so a unit/value pair cannot be mixed accidentally.

## macOS server management

Three user launch agents serve the existing exact app origins: localhost port 3005, the current LAN address port 3005, and localhost port 3006 behind the existing Tailscale HTTPS proxy on port 8443. FinTracker's default Tailscale port 443 is not changed.

`KeepAlive` starts these services when the user logs in and restarts them after process exit. Each process also checks its local health endpoint every 30 seconds and exits after three consecutive failures so launchd can restart it. The LAN service waits for a network address and restarts when that address changes. This does not keep the Mac awake or provide a service before the user logs in.

To prepare a built release without stopping the current server:

```sh
node scripts/manage-server.mjs prepare .next-preview-no-sparkles https://your-machine.your-tailnet.ts.net:8443
node scripts/manage-server.mjs stage
```

The staged property lists are reviewable under `artifacts/server-agents/`. Production config and logs are local under `data/server-config.json` and `data/server-logs/`. The existing `data/forma.db` is retained.

After the old manual servers have stopped, install the agents:

```sh
node scripts/manage-server.mjs install
pnpm server:status
```

For later releases, build an **inactive** dist directory first, then activate it:

```sh
NEXT_DIST_DIR=.next-preview-tidy pnpm build
pnpm server:activate .next-preview-tidy
```

Alternate the two dist directories; do not overwrite the build used by a running service. Activation stages public/static dependencies once, writes the active config atomically, and restarts the three owned services. It does not modify Tailscale configuration or the database.

To remove only these three agents:

```sh
node scripts/manage-server.mjs uninstall
```

Keep the current build directory and Node installation in place. A Node major-version upgrade may require rebuilding native dependencies and the production release.

## Verification

Released as `e5ae59fa-efa0-43e2-945a-a3edbca22bed` from `.next-preview-no-sparkles`.

- All 299 unit tests across 32 files passed, including independent offline preference merges, atomic increment conflicts, converted units, bounded menus, historical preview cutoffs, daily means and partial-week comparisons. Typecheck and the production build passed.
- Seven final Chromium checks and eight WebKit checks passed. These cover read-only previews, preference persistence after reload, pinned swaps retaining completed work, blank reps, latest-load anchors in both units, exercise search and phone layouts at 320/390/768/1440 pixels. Weekly-card Axe checks passed in light and dark themes at all four widths. Screenshots are in `artifacts/logging-context/`.
- All four existing origins passed health, release metadata and all 12 referenced static-asset checks after activation: localhost:3005, the LAN address on port 3005, backend localhost:3006 and Tailscale HTTPS port 8443.
- The three user launch agents are installed and running. Forced process exits verified automatic recovery for the local service and the released Tailscale backend; both restarted with different PIDs and healthy HTTP responses. Release activation also verified the launchd unload/reload retry path. The launcher uses CommonJS because the initial ESM background startup stalled on this machine.
- Existing workout data was retained. A verified local SQLite backup was created before activation at `backups/forma-2026-10-29T08-46-03-553Z.db`. Test accounts used a disposable database.

A physical iPhone test, a physical logout/reboot and the three-failure health-watchdog path remain separate acceptance checks. Login startup is configured through the macOS user launch agents; it was not verified by rebooting this computer.

## Weight-only refinement

Release `b6e87041-5b16-4130-a336-4c080f485ba8` hides unmeasured waist data and removes prompts to begin waist tracking from the weekly review and weight/strength details. Existing measurements are retained. The remaining weekly metrics reflow without an empty column. Nine focused unit checks, typecheck, the production build and two WebKit scenarios passed; both measured-waist and weight-only cards passed light/dark accessibility and overflow checks at 320, 390, 768 and 1440 pixels.

## Muscle-chart drill-down

Release `347a5f81-2dd2-4fbf-8cac-b6a9090589fb` removes the linked muscle-chart dropdown. Muscle labels, chart points, the web area and human-map regions support direct selection. The selected muscle stays highlighted in both diagrams, and an inline list shows the actual completed exercises, session dates, working sets and loads/reps for the shared period. Timed holds show seconds. The five most recent entries appear first, with a Show more action; empty muscles have an explicit empty state. Warm-ups, unfinished rows and sample workouts are excluded, matching the chart totals. Timed working holds now count in the chart totals as well.

All 300 unit tests, typecheck and the production build passed. The linked-chart workflow and empty-profile workflow passed in both Chromium and WebKit, including real touch taps inside the web, keyboard activation, filter changes, linked highlights, accessibility and overflow at 320/390/430/768/1440 pixels. A drill-down capture is in `artifacts/muscle-tap/chromium-chest.png`. Browser-engine checks do not substitute for physical iPhone acceptance.
