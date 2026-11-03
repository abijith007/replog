# Mobile experience

The phone layout uses a compact 56px header and a bottom navigation bar with safe-area spacing. Home, History, Workout, Progress and Profile stay within thumb reach in five equal tabs. Workout resumes an unfinished live session when available; a small dot marks the saved draft. History and Progress open directly, and each screen has one active tab. Settings and the exercise library remain available from the header and navigation drawer. Switching screens resets scrolling immediately on phones.

## Workout logging

- Live logging has a single-line **Workout in progress** heading. A small kg/lbs selector and Add exercise stay near the top; **Workout controls** contains the session name and other options. One compact bottom banner shows logged-entry progress and autosave status, with a single **Finish** action available in either focus mode, including partially completed workouts. It sits above phone navigation and keeps a 44px touch target. Close saves the draft; the discard action keeps its confirmation.
- Valid entered weight and reps log immediately, with no checkmark or optional confirmation mode. Reps start blank, including new sets and manual entries; enter both weight and reps to complete a live set. Weight suggestions remain placeholders. Native dropdowns include custom numeric entry.
- Set type, weight, reps, and removal use at least 44px touch targets. Numeric input text is at least 16px to avoid the small-input zoom behavior on phones. Previous results appear below the row.
- Review targets, the plate calculator, supersets, and form notes sit below the set table. Session-wide notes and secondary session actions are under **Workout controls**. Add exercise stays in the top workout toolbar.
- Rest timers and their alerts are removed. Completed exercises collapse into accessible accordions and can be reopened; a field stays open while typing. Focus mode includes a next-set shortcut beside the exercise chooser; Finish stays in the same compact bottom banner in either mode.
- Manual entries retain their date, time, duration, and routine controls before the exercises. Live and manual drafts remain separate.

## Daily steps

Date, total steps and Save stay on one aligned row with 44px controls. The
compact date display opens the native date picker and keeps a visible keyboard
focus outline. On the narrowest phones the year stays in the picker rather than
crowding the row. The goal field and Save goal button share a height and baseline.
Alignment and non-overlap are checked at 320, 390, 430, 768 and 1440px in light
and dark layouts, with Chromium and WebKit coverage for saves and date changes.

## Bodyweight and strength

Progress → **Bodyweight** opens a weigh-in form and five-entry paginated history.
Entries can be added, edited or deleted. A compact Units selector on the form
switches between kg and lbs and remembers the bodyweight preference. Switching
an entered value converts it; it does not reinterpret or rewrite saved mass. Mass
stays stored in kg; existing weigh-ins, backups and offline sync use the same
measurement records. Date defaults to today and future entries are rejected.

The **Weight & strength** card stays near the top of Progress. It shows the latest
weigh-in, a logged-day seven-day average, an exercise's estimated strength and
strength relative to bodyweight. A 4/12/26-week filter covers both chart series;
the normalized lines use their own first recorded value in that period. The
comparison does not claim fat loss or a causal relationship. Exact values and
methods expand beneath the compact chart; waist/photos remain accessible there.

Epley estimates use real completed weighted working sets of 1–12 reps. Samples,
warm-ups, bodyweight/assisted exercises, cardio and timed holds are excluded.
Same-day sets use the highest estimate. Weigh-ins share one daily mean; unlogged
days are not zero. A ratio only uses a bodyweight from that date or up to 14 days
earlier; it never uses a future weigh-in or carries an old one indefinitely.
The absolute estimate remains visible so a higher ratio due only to lower
bodyweight is not labeled an absolute strength gain.

`tests/bodyweight-strength.test.ts` covers the calculations and exclusions.
`tests/e2e/bodyweight-strength.spec.ts` covers entry/edit/delete, persistence,
unit conversions, empty data and phone/desktop layouts in both themes.

## Other screens

Profile puts its compact shortcuts before the activity and muscle charts, so measurements, steps, calendar, and training focus are reachable near the top. Phones show these four actions in a two-by-two grid; History and Progress use their bottom tabs, while desktop retains those shortcuts too. Progress uses a single-row phone heading with bodyweight logging and a labeled measurements shortcut; desktop keeps the full title and descriptions.

History and the exercise library have explicit 44px clear-search buttons that return focus to the search field. Empty exercise results offer Reset exercise filters; empty filtered history offers Show all workouts, which clears both the query and month filter. These actions reset pagination and never change saved entries.

Routine cards have short covers and put **Start routine** above the exercise preview. Unrelated draft and sample banners no longer crowd the routine library or an active workout. Overview cards use compact spacing and readable values. Exercise filters, settings controls, and action buttons use larger touch areas.

Phone dialogs open near the bottom with a separate scrolling body and a persistent close control. The layout follows the visual viewport: when the keyboard reduces the usable height, dialogs move into the remaining area, while bottom navigation and floating workout controls hide. The exercise picker stays anchored to the visible viewport as Safari scrolls or resizes it for the keyboard. Its search and muscle filter use 16px text in portrait and landscape, and its close control and selection footer remain outside the scrolling results. Pinch zoom remains enabled.

## Verification

`tests/e2e/mobile-polish.spec.ts` checks Overview, Routines, routine editing, Exercises, History, Progress, Settings, profile editing, live logging, exercise selection/search, and manual logging at 320×700, 390×844, 430×932, 667×375, 768×1024, and 1440×1000. It checks page/dialog bounds, WCAG A/AA findings, numeric entry, automatic set completion, unit conversion, touch-target sizes, session notes, and draft saving. The three portrait-phone cases also simulate a reduced visual viewport to check keyboard/dialog placement and navigation visibility.

```sh
pnpm test:e2e tests/e2e/mobile-polish.spec.ts
# Safari engine; install once with pnpm exec playwright install webkit
MOBILE_ENGINE=webkit pnpm test:e2e tests/e2e/mobile-polish.spec.ts
```

Five-tab navigation is also checked in `tests/e2e/personal-training.spec.ts` at 320, 390, 430 and 667px, in light and dark themes. The checks cover direct destinations, a single active tab, draft resuming and preservation, control sizes, containment, and accessibility. Navigation screenshots are saved under `artifacts/mobile-navigation`.

Screenshots are saved under `artifacts/mobile-polish/chromium` and `artifacts/mobile-polish/webkit`. Browser-engine tests and a simulated keyboard do not replace physical phone acceptance.

## Workspace navigation

The desktop breadcrumb is interactive: **Your workspace** opens Overview, and manual workout entry and saved-workout editing include a **History** parent action. The current page is marked with `aria-current="page"`. On phones, the **RepLog** wordmark returns to Overview. These actions use in-app navigation and preserve unfinished live, manual, and saved-workout edit drafts. `tests/e2e/breadcrumbs.spec.ts` verifies mouse/keyboard navigation, the phone home action, and draft preservation.

## Shorter screens

Overview prioritizes the session shortcut, weekly plan, today's steps, and recent workouts. The resume action is part of the session card rather than a second banner. An unfinished manual entry continues from the header action. **Training insights** stays directly accessible; totals, charts, muscle balance, and records expand under **Training summary**. The compact steps card expands its seven-day trend separately.

The weekly calendar uses its own full-width row. On wider screens, Steps and Recent workouts share an aligned row below it, avoiding the empty area caused by pairing a short steps card with the taller calendar. On phones, Calendar → Steps → Recent workouts stays in one column.

Overview actions share a single row. The date sits below the heading on wider screens; phone buttons use shorter visible labels while keeping descriptive accessible names. Responsive browser checks verify that both buttons have the same vertical position.

Routine cards put the name, schedule, Edit, and Start actions first. **Details & options** expands the exercise preview, description, variations, sharing, duplication, and deletion. Decorative covers, the repeated explanation banner, and the duplicate Create tile were removed.

Exercises shows six results per page on phones and twelve on larger screens; History shows five or eight. Searching and filtering still cover the full collection and return to the first result page. The phone History calendar expands on request, and scheduling explanations are under **Scheduling rules**. These are presentation changes; training records and drafts retain their existing storage and sync behavior.

`tests/e2e/clean-layout.spec.ts` covers the disclosures, pagination, finding results beyond the current page, filter reset, and unchanged training state. Full-page screenshots and the isolated fixture's page-height measurements are saved in `artifacts/clean-layout/`.

## Step trends and history

The daily steps dialog separates **Log & history** from **Trends & insights**. Date, comma-formatted total, and Save share one row. History shows five entries per page, newest first, with older records available through Previous/Next. Switching tabs preserves unsaved input.

The compact card's **View insights** button opens **Trends & insights** directly. Select Weekly, Monthly, Quarterly, Yearly, or a rolling 7/30/90-day range. Previous/Next period controls browse history; Back to current returns to today. Calendar weeks start Monday. Current periods exclude future dates and compare the same calendar portion of the previous period; historical periods use their full calendar bounds. Leap years and month lengths are respected.

Daily charts show exact steps, quarterly charts group weekly daily averages, and yearly charts group monthly daily averages. The daily-goal reference stays comparable at every scale. A slider and Previous/Next chart controls expose a bucket's average, total, and logged-day coverage without hover. Summary cards show the logged-day average, total, goal consistency, and best day; the streak is the longest consecutive goal run inside the selected period. Comparisons require at least three logged dates in each period. Missing dates stay unlogged, explicit zero counts, and goal metrics use the current goal. The same component appears under Progress.

## Muscle map and calf discovery

Under Overview → Training summary, Muscle balance shows defined front/back figures for all eleven strength muscle groups, including rear calf regions and forearms on both views. Shading uses the current week's completed working sets by primary muscle; warm-ups and unfinished sets do not count. Select a region with touch or keyboard, or use **Explore a muscle**, to see its total even when it is outside the five most-trained groups. Untrained regions stay neutral, and the ranked list omits zero-set entries.

The exercise library and every exercise picker search names, muscles, and equipment. **Calf**, **calves**, and **calfs** find the six calf variations. Short hyphenated searches such as **V-s** still allow ad-hoc exercise creation when no matching movement exists. Existing standing/seated calf IDs and saved routines remain compatible.

**Forearms** is a primary-muscle category in the library, pickers, and custom-exercise form. The six built-in movements include dumbbell/barbell wrist curls and reverse wrist curls, cable wrist curls, and reverse barbell curls. Searches also accept **forearm**, **fore arm**, and **fore-arms**. Pull and Upper suggestions include eligible forearm movements without changing saved routines or reclassifying existing hammer curls.

Exercise-search checks in `tests/e2e/phone-workout.spec.ts` use mobile WebKit/Chromium contexts, verify focus-safe font sizing in portrait and landscape, simulate visual viewport resize and scroll events, and confirm multi-selection, autosave and scroll restoration. A simulated keyboard does not replace a physical iPhone keyboard check.
