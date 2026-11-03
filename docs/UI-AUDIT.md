# RepLog UI audit

The application is now branded RepLog, with a matching dumbbell favicon, install icon, and Apple home-screen icon. Existing accounts, database paths, sessions, routine history and older backups remain compatible.

## Scope and results

`pnpm audit:ui` checked **182 screen states** using isolated accounts and a disposable database. Viewports: **320 × 844, 390 × 844, 768 × 1000, 844 × 440 landscape, and 1440 × 1000**.

The final run detected:

- 0 WCAG 2 A/AA and WCAG 2.1 A/AA violations from axe.
- 0 pages with horizontal overflow.
- 0 clipped dialogs.
- 0 runtime errors.

The checks cover sign-in/registration, populated and empty overview/routines/history/progress, library filters and exercise details, routine forms, weekly planning, calendar days, settings, password/bodyweight dialogs, live logging, manual logging, exercise search, missing-exercise creation, workspace search, mobile navigation, and populated/empty training insights with expanded method details.

## Changes

- Replaced the native-looking dropdowns with consistent height, padding, borders, and chevrons across filters and forms.
- Raised small text sizes and corrected contrast throughout the interface.
- Improved narrow-screen calendar actions, full-width routine selectors, readable two-column set/rep configuration, and separate routine color controls.
- Kept dialogs inside the viewport, stopped background scrolling while open, and preserved keyboard focus. Mobile navigation supports Escape, traps focus while open, and removes hidden navigation from the tab order.
- Used local fonts for consistent standalone rendering.
- Matched the overview's routine and action to the active workout; clearer section labels and training-volume units.
- Added in-picker custom exercise creation for live workouts, manual entries, and unsaved routines. Creating and referencing the movement is one state update; unrelated entries and existing sets stay intact.
- Added duplicate-name checks and retained older backup import compatibility.

## Training insight checks

The history analysis and session-preview update passed 135 domain tests. Browser coverage includes the seven new insight scenarios alongside the 15 existing scenarios: source-log navigation, swapped lineups, saved-template choice, canonical kg/lbs loads, preservation of independent drafts, sample exclusion, and 320-pixel/landscape/desktop keyboard and accessibility checks.

The broad visual audit includes training insight states plus portable routine sharing/import, gym equipment, cardio entry. It uses separate accounts and does not inject sample history into the user's account.

The production browser suite passed 32 scenarios, including offline reload, finishing while offline, reconnect synchronization, both conflict-resolution choices, independent recovery copies in two tabs, cross-tab sign-out, automatic set entry, supersets, routine export/import, and live/manual cardio. The API suite passed 24 checks, including owner-bound offline writes and cardio validation. Next.js development-mode reload depends on its live development connection; offline acceptance uses the production bundle.

## Reproduce

```sh
pnpm test
pnpm test:integration
pnpm test:e2e
pnpm audit:ui
pnpm build
```

The visual audit saves its JSON report and screenshots to `artifacts/ui-audit/` (generated and ignored by Git). It does not alter the main account database. `AUDIT_OUTPUT` selects another output directory; `AUDIT_ALLOW_FINDINGS=1` allows collecting a failing baseline without a failure exit code.


## Logger design and cardio

Suggestion cards use compact rows with aligned add/dismiss actions and remain below the active lineup. Entering a weight accepts the displayed reps and logs a strength set immediately; reps remain editable. Cardio commits an entered duration. Untouched prefills stay incomplete. Weight pickers use recent completed working sets for the same exercise, with full-range and custom-entry options. X removes a session exercise; completed-set removal asks first.

Superset labels and round-aware rest avoid adding more controls to the set grid. Equipment options and portable routine previews use the same touch targets and modal sizing as existing forms. Cardio uses a separate time/distance form and duration reports, with no lifting-volume or estimated-1RM record.

## Six training tools update

The production browser coverage now includes nine additional scenarios for saved variations and manual entry, editable progression targets, removal undo, persistent bar/plate inventory, goals after reload, additive CSV import with duplicate detection, and four responsive/accessibility scenarios. All 41 browser scenarios have been verified, including a targeted rerun of the goal test after correcting its reload-navigation wait. The 169 unit/domain tests pass.

The new responsive scenarios capture 36 screen states at 320, 390, 768 and 1440 pixels: Focus mode, the active set, target review, plate configuration, goals, goal editing, variation management, and CSV previews before/after exercise classification. Checks cover page and modal-body horizontal overflow, dialog bounds and axe WCAG 2/2.1 A/AA rules. No findings remain. Screenshots are in `artifacts/training-upgrades/`.

Visual inspection additionally corrected the plate-unit control’s intrinsic flex width, stacked import labels, and reduced the controls above the active set in Focus mode. Font files are served locally. The earlier 182-state broad audit remains the baseline; these 36 new states specifically cover the six training additions.

## Gyms, programs, history editing and body progress

The final production regression run passed **51 browser scenarios**, and all **188 unit/domain tests** passed. Ten new browser cases cover gym/inventory switching, program start prescriptions, persistent edit drafts, immediate and persistent deletion undo, opt-in rest alerts, full-size PNG export, cm/inches measurements and authenticated photo uploads/access/deletion.

The new responsive cases check **28 screen states** at 320, 390, 768 and 1440 pixels: settings, gym editing, program editing, share previews, saved-workout editing, body measurements and photos. Axe WCAG 2/2.1 A/AA, viewport/dialog bounds, page/modal horizontal overflow and runtime-error checks found no remaining issues. Screenshots and a generated share-card fixture are in `artifacts/lifestyle-tools/`. The earlier broad and training-tool audit artifacts remain the baseline for their respective features.

Photo checks use synthetic images and disposable accounts. They verify re-encoding without EXIF, no-store responses, no anonymous access, owner-only read/delete and rejection of uploads targeting another signed-in account. Tests never upload fixtures or add workout history to the main account. Share-card tests verify the 1080 × 1350 PNG and explicit hidden-date/weight defaults. Program tests also verify that lighter weeks do not reset regular progression and that unscaled pounds-based targets retain their canonical mass.

## Daily steps follow-up

Daily step totals, editing/backdating/deletion, adjustable goals, and the seven-day summary were checked at 320, 390, 768, and 1440 pixels. All eight card/editor states passed WCAG A/AA checks with no horizontal overflow; screenshots are in `artifacts/daily-steps/`. Browser acceptance also covers explicit zero versus unlogged days, correction without duplication, JSON export with step totals, offline reload and reconnection, and preservation of existing workouts/routines. The backup-export callback was corrected so a click event cannot be mistaken for an exported state snapshot. The focused six-test account/steps production browser run passed, as did all 193 domain tests.

## Mobile UX redesign

The follow-up in `docs/MOBILE-UX.md` covers a compact phone header and safe-area navigation, shorter routine covers with Start above the preview, clearer workout inputs with 44px touch controls, session preferences/notes in a disclosure, exercise tools below sets, and bottom-sheet dialogs with a scrolling body. Idle rest controls and unrelated banners no longer crowd the active workout. Visual viewport changes constrain dialogs above the keyboard and hide floating controls while typing. Page changes on phones reset scrolling immediately.

The full production browser suite passed **64 tests**. The dedicated responsive checks passed across **320×700, 390×844, 430×932, 667×375, 768×1024, and 1440×1000** in Chromium and WebKit. Across the dedicated audit there are 12 primary states per viewport/engine, plus reduced-keyboard viewport checks on the three portrait phone sizes. Accessibility, horizontal overflow, dialog bounds, unit conversion, set entry, notes, and draft saving are checked. Screenshots are under `artifacts/mobile-polish/{chromium,webkit}`. All **195 domain tests** passed. A simulated visual viewport and WebKit engine run are recorded separately from physical phone acceptance.

## Shorter overview and lists

The default Overview now contains the session shortcut, weekly plan, compact steps, and recent sessions. Training totals, charts, muscle balance, and records expand under Training summary. Routine cards expand exercise previews and secondary actions under Details & options. The exercise library and workout history use responsive pagination with search across the entire collection. Calendar policy text and the phone History calendar also expand on demand. Duplicate overview draft banners and decorative routine covers were removed.

The full production browser suite passed **67 tests**, including the new disclosure/pagination workflow and the existing sharing, variations, calendar, offline, logging, account, and import flows. The new test verifies that UI navigation and paging leave stored training state unchanged. Full-page screenshots and measured page heights for the disposable 390px fixture are in `artifacts/clean-layout/`. Responsive screenshots remain in `artifacts/mobile-polish/`.

## Step trends and five-entry history

Daily steps now provides 7/30/90-day bar charts, logged-day averages, totals, current-goal consistency, best days, adjacent-period comparisons, and a current goal streak. The day slider and previous/next buttons provide exact values on touch and keyboard. The Log & history / Trends & insights tabs preserve unsaved input, and history uses five entries per page without discarding older records.

All **198 domain tests** passed. The focused production browser run passed **10 scenarios** covering steps, offline recovery, trends/paging, and six Chromium viewport sizes; the clean-layout preservation test also passed. A final seven-scenario follow-up passed the four step scenarios and WebKit at 320, 390, and 1440 pixels. Responsive checks cover overflow and WCAG A/AA; screenshots are under `artifacts/step-trends/` and `artifacts/daily-steps/`. Calculations distinguish unlogged dates from zero, avoid percentage changes from a zero baseline, and require at least three logged dates in both comparison periods. Physical phone acceptance remains separate from these browser-engine checks.

## Calves, search and muscle anatomy

The catalog includes six calf movements, retaining the standing/seated IDs and adding bodyweight, dumbbell, single-leg, and leg-press options. Shared picker/library search includes primary muscle and equipment, recognizes calf/calves/calfs, and preserves ad-hoc creation for unmatched hyphenated names.

The former static, pre-colored figure is replaced by front/back muscle regions with contours for all ten strength groups. Weekly working-set counts drive intensity; selection exposes exact counts, including untrained muscles. The map supports SVG keyboard/touch interaction and a native select. Zero-set ranked bars are omitted. No saved training records or routine references are migrated.

All **200 domain tests** passed. The final **17-scenario** production browser run passed, covering calf discovery/filtering/addition, real weekly calf counts excluding warm-ups, unlogged sets and older weeks, map selection, custom exercises in live/manual/routine contexts, draft preservation, pagination, and six responsive WebKit viewports. The map itself passed overflow and WCAG A/AA checks at 320, 390, 768 and 1440 pixels in WebKit; the earlier Chromium responsive/map checks also passed. Screenshots are in `artifacts/muscle-map/`. Physical device acceptance remains separate.

## Forearms

Forearms adds an eleventh strength group, six built-in movements, front/back map regions, and inclusion in Pull/Upper suggestions. Library/picker/custom-exercise controls inherit the category from the schema. No existing exercise IDs or classifications are changed. All **202 domain tests** passed, including category/backup parsing, search aliases and eligible forearm suggestions. A focused **nine-scenario** production browser run passed forearm and calf discovery, a completed forearm set saved through reload, weekly counts on both map views, custom exercise flows, and layout preservation. Forearm screenshots and overflow/WCAG A/AA checks cover 320, 390 and 1440 pixels in WebKit under `artifacts/muscle-map/`.

## Calendar step insights and overview actions

The compact steps card's View insights button opens analytics directly. Calendar week/month/quarter/year views support previous/next navigation and return-to-current; rolling 7/30/90-day ranges remain selectable. Current periods compare the matching calendar portion of the previous period and exclude future dates. Yearly and quarterly charts use monthly/weekly daily averages, with selected-bucket totals and logging coverage. All averages retain explicit zeroes and exclude missing days. Overview actions now use one grid row; the date is below the heading rather than forcing action buttons to stack.

All **208 domain tests** passed, covering partial-period comparisons, historical month lengths, leap-year boundaries, weighted yearly averages, clipped quarter buckets, rolling-range compatibility, and zero baselines. A **12-scenario Chromium** run passed steps, offline recovery, period navigation, state preservation, disclosures, and six responsive viewport sizes. A **four-scenario WebKit** follow-up passed the insights flow and overview controls at 320, 390 and 1440 pixels. Responsive tests check that the two overview actions share a vertical position, alongside overflow/WCAG checks. Screenshots are in `artifacts/step-insights/` and `artifacts/mobile-polish/`. These are browser-engine checks, separate from physical phone acceptance.
