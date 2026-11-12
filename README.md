# RepLog

A standalone, self-hosted strength training app built with Next.js, React, TypeScript, and SQLite. No Sites hosting, external database, or paid service is required. The interface uses charcoal, orange, and light surfaces, with a dedicated phone layout.

## Run locally

Use Node.js 24 and pnpm 10.33.0:

```sh
pnpm install
pnpm dev
```

Open **http://127.0.0.1:3005**. Create the first account. Registration then closes by default; set `ALLOW_SIGNUP=true` if you want additional users. Each account has private training data. The development server listens only on this computer.

You can use the app immediately with four editable upper/lower routines. Workout history starts empty. Optional sample sessions are explicitly labeled and can be removed from Settings without removing your own workouts.

## What works

- Private email/password accounts, database-backed sessions, sign-out, password changes, and revocation of other device sessions.
- Routine creation, saved variations, duplication, editing, deletion, customizable weekly rest days, weekly scheduling, exercise ordering, set counts, rep ranges, individual rest times, and exercise notes.
- A searchable exercise library with primary-muscle and equipment filters, movement guidance, and custom exercises. Search also matches muscle names and common calf/forearm spellings. Six calf variations and six forearm movements cover multiple equipment options; Forearms has its own filter, custom-exercise category, and muscle-map regions.
- Routine-based or freestyle workouts, previous performance, sets/reps/load, warm-up/drop/failure set types, exercise ordering, session notes, automatic completion of filled sets, native weight/rep dropdowns, and completed-exercise accordions.
- Automatic draft saving, session resumption after reload, completed workout history, repeat workout, save workout as routine, and a workout calendar.
- Read-only last-session sets and notes, saved exercise-specific weight steps, and pinned swap alternatives that preserve completed sets.
- Linked human and spider muscle charts support direct tapping to open completed exercises, actual sets, weights/reps and timed holds within the selected period.
- A compact weekly check-in combines bodyweight, waist, comparable strength and steps, with coverage-aware comparisons and one focus.
- Editable per-set progression targets, strength and weekly goals, a configurable bar/plate calculator, weekly volume, per-muscle set counts, an interactive front/back muscle map, exercise records, estimated one-rep-max trends, bodyweight entries, and kg/lb conversion.
- Additive Hevy/Strong/generic CSV history import with preview, exercise mapping, and duplicate checks.
- Gym profiles with equipment/inventory switching; finite training blocks with variation rotation and user-configured lighter weeks.
- Editable workout history, independently saved edit drafts, and recovery of the twenty most recently deleted sessions.
- PNG workout/lift cards with privacy choices, cm/inches body measurements, and authenticated progress photo storage/comparison.
- Daily step totals with past-date entry, corrections, a customizable goal, and calendar-based weekly/monthly/quarterly/yearly insights. A direct View insights action opens charts with period navigation, monthly averages in yearly views, and matched period-to-date comparisons. Rolling 7/30/90-day views, offline saving, and backup export remain available.
- Backup export/import with validation and a replacement confirmation, plus verified SQLite backups for the entire installation.
- Mobile bottom navigation, large set controls, numeric inputs, workspace search, keyboard navigation, chart data tables, and a home-screen manifest.

See [Training tools](docs/TRAINING-TOOLS.md) for variations, reviewed progression, Focus mode, plate inventory, goals, and supported CSV formats. See [Gyms, programs and body progress](docs/LIFESTYLE-TOOLS.md) for gym profiles, multiweek programs, saved-workout edits/recovery, PNG share cards, body measurements and private photos.

When correcting an exercise in an already completed workout, **Swap** keeps the recorded sets, weights, reps and notes, including when creating a custom replacement. Movements with incompatible measurement types must be added separately. The corrected movement has its own exercise history; load values are not converted between machines and free weights.

Use **Injury / pain** while logging or in **History → Edit workout** to record a pain-limited session. Exclusion from performance is on by default: recorded activity stays intact, but the session does not set strength benchmarks, records or progression targets. **Cut short** labels the session, and area/notes are searchable in History. This records training context rather than diagnosing an injury.

## Routine visibility and session planning

Use **View all N exercises** on a routine card to expand every exercise and target. Recently completed movements appear first in the exercise picker; pinned alternatives keep priority during swaps. **More options → Version history** opens previous saved lineups, with exercises, targets and notes. Restoring a lineup preserves current training days, variations and completed workouts. History is retained locally and synced with the account, with bounded recent snapshots.

**More options → Short workout** starts a session with a 30- or 45-minute planning option. Review the proposed lineup before applying it. It preserves the first two movements and every entered/completed row, trims blank accessories first, and leaves the saved routine intact. Timing is approximate and no rest timer starts. Dumbbell workout loads are labelled **per dumbbell** / **each**; historical values are not doubled or rescaled.

## Flexible training calendar

Use **Overview → This week → Edit weekly plan** to choose rest days and assign routines. Calendar weeks run Sunday–Saturday. The Monday/Thursday preset keeps those days for rest; automatic arrangement fills the remaining days in Sunday-first order. You can choose any other combination.

Automatic catch-up carries unfinished sessions to the next available training day, preserving order and using one automatic session per day. It respects preferred rest days and shifts later sessions rather than stacking them. Turn it off for manual catch-up. Planning starts when you first use this version, so past dates are not backfilled with invented missed workouts.

Tap a calendar day to **Move** an individual session, **Skip this session**, undo a skip, or add a one-off workout. An explicit move can use a rest day without changing the repeating week. Previous/next week controls support moves across week boundaries. Explicitly scheduling multiple one-off sessions on one day is allowed; automatic catch-up still uses one available slot per day.

For today or a future date, choose a routine under **Plan for this day** and use **Replace plan** to replace unfinished occurrences, or **Add session** to schedule another. **Remove from calendar** cancels one occurrence and supports Undo. Skipped and removed entries are grouped in a collapsed section with Restore controls; moved skips appear only on their effective date. Completed workouts are listed separately and retain their actual history. Open a logged workout for its edit/delete actions.

Starting a planned session links its workout to the original occurrence, even after a move. Completed workouts remain on their actual training dates; exercise history and progressive overload still use recorded sets. Weekly template edits apply from today and preserve unfinished earlier occurrences, active drafts, saved one-off changes, and completed history. Deleting a routine removes its calendar exceptions while keeping completed workout history.

## Log a workout without live tracking

Choose **History → Log completed workout**, use the Overview shortcut, or tap the phone's **Start / log** button and select **Log completed workout**. Start with a routine or choose your own exercises. Enter the date and finish time, actual weights/reps, optional notes, and an optional duration. Every row is included when you save, so remove any sets you did not perform. There are no set completion checkboxes, elapsed clocks, or rest timers in this mode.

The manual entry autosaves independently of a live workout. **Save & close** leaves it as an unfinished entry; **Save workout** adds it to history and clears only that manual draft. Leaving duration blank records it as unknown, rather than showing an invented duration. A supplied duration determines the start time from the finish time, including workouts crossing midnight.

Past sessions contribute to volume, records, exercise history, and progressive overload. Eligible planned occurrences are linked on save, so logging an earlier completed session removes its catch-up requirement. Sessions being tracked live are kept separate. You can also log from a past calendar day; an existing unfinished entry resumes rather than being overwritten. Future completed dates/times and invalid set inputs are rejected.

## Flexible Push / Pull / Legs / Upper / Lower split

From **Routines → Set up five-day split**, review the five routine names and the Monday/Thursday rest schedule. New templates start empty so you can use your actual exercise lineup. Existing routines with matching names keep their exercises, and other routines remain under **Other routines** with repeating days cleared. Weekly planning and automatic catch-up still work normally.

In a workout, **Swap** chooses another exercise, initially filtered to the same muscle. It loads that movement's own previous weights and uses the slot's set/rep/rest targets. It never transfers a load from a different movement. If you've already logged sets, those stay under the original exercise and the replacement appears below. Swap changes the current workout only; you can also add, remove or reorder exercises. Removing an exercise with completed sets asks for confirmation.

After finishing, **Review & update routine** lets you inspect and edit the performed lineup before saving it as the routine's new default. This keeps the routine's identity and weekly schedule. Skip that step to leave the base routine unchanged. Exercise history and overload calculations follow the actual movement across routines and weeks.

## Weight units and workout controls

Switch **kg / lbs** once at the top of a workout to convert the whole session. Every lifting exercise, previous load, suggested load, and plate-calculator entry follows this selection. Older exercise-specific display overrides are cleared when opening the logger; recorded weights stay unchanged. The selection is saved with live/manual drafts and completed workouts. Settings retains independent default units for new workouts, charts/reports, and bodyweight.

Open **Settings** using the gear in the top bar. **Units & display** provides independent preferences for new workouts, charts/reports, and bodyweight entry. Dashboard volume, strength charts, personal records, and history use the report preference. Bodyweight entry and its trend use the bodyweight preference. Changing the default workout unit leaves your current session alone. Workout details also allow a temporary display switch.

Workout controls stay near the top while scrolling. **Save & close** keeps your draft; **Discard workout** asks before deleting it. Entering a complete set logs it automatically. Rest timers and alerts are removed. Phone rows keep previous performance below the inputs to give converted weights room.

Each lifting card explains its weight convention: **Per dumbbell**, **Bar + plates**, **Machine load**, or **Added weight**. Tap that label for entry guidance. Values remain external load; body mass is never added automatically. **Undo edit** in the sticky controls reverses recent input changes; **Undo removal** restores a removed set or exercise while preserving later entries. After saving a workout correction, the confirmation offers **Undo edit** for 12 seconds. Undo never overwrites a newer correction.

Tap the sync icon (or workout autosave status) for **Sync details**: the last confirmed sync, changed records waiting to upload, device-copy status, and **Sync now**. Offline changes remain on the device. A successful sync time is retained across launches on that device.

## Mobile Home, Workout and Profile

The phone navigation has five tabs: **Home**, **History**, **Workout**, **Progress**, and **Profile**. Home keeps today’s completed session (or the next session) prominent, with direct logging shortcuts. Next-session focus guidance sits inside the upcoming-session card; completed-workout recaps keep their own priority. On phones, **Start empty** and **Log completed** share one launcher row. Routine Start actions use a quieter treatment, and Settings remains available from the global top-right control. Workout brings together saved routines, **Start empty workout**, **Log completed workout**, and the exercise library. Routine cards preview the lineup and keep **Start** and **Edit** visible; **More options** includes Delete, and **Routine tools** contains imports, programs, and split setup.

Profile shows your photo, username, real workout/training-day counts, and weekly streak. Sample workouts never inflate those numbers. Duration, external-load volume, sets and reps share one activity chart with a visible colour legend and exact values on selecting a period. Each series has its own scale, so heights compare trends within a metric, not magnitudes across units. On Progress, the front/back human diagram and linked radar chart share the selected activity period. Home’s compact muscle summary covers Sunday through today. It includes calves and forearms and counts primary strength working sets, excluding warm-ups, samples and future logs. Daily steps use a compact summary; **View insights** opens the detailed weekly/monthly/yearly charts.

Profile shortcuts open History, Statistics & goals, Measurements, Calendar, Steps & trends, and Training focus. Recent workout cards lead with one result: pain/shortened-session context, a comparable lift improvement, or the number of sessions recorded that week. Totals and exercise lineups expand on tap. Open a workout to edit, repeat, or share it.

The live workout header shows **Workout in progress**. A single **Finish** action stays in the compact bottom completion bar. Workout units and **Add exercise** remain available near the top; **Workout controls** holds session notes, focus mode, Save & close, and discard. On phones, Focus mode shows one exercise with stable **Previous** and **Next** controls. Per-exercise **Notes, cues & tools** holds progression targets and supersets. Filled sets log automatically, completed movements collapse, and recorded sets remain editable. Rest timers and set checkmarks remain removed. Navigating between the five tabs preserves live and manual drafts.

## Appearance and workout entry

Choose **Settings → Appearance → Light, Dark, or System**. The preference saves with your account; System follows the device appearance. The last choice is cached on the device so the app opens in the matching theme.

In a workout, use **Add exercise** to select several movements across searches and muscle filters. **Add N exercises** adds the selected lineup in selection order and autosaves it. Enter weight and reps as usual; completed sets log automatically. Live workouts, manual entries, and saved-workout edits share compact, aligned set controls.

After finishing, **Start another workout** is available in the saved-workout dialog and today's recap. Each session remains a separate History entry, and today's recap combines completed sessions.

## Profile photos

Open **Settings → Account → Upload photo**, choose a picture, review the centered square preview, and select **Save photo**. Use **Change photo** to replace it or **Remove photo** to return to your initial. Your avatar appears in the top-right Settings button and sidebar across devices. Photos are saved as 512-pixel JPEGs in the account’s SQLite storage, included in local database backups, and accessible only through your signed-in account. Workout exports keep photo files separate.

## Today’s workout recap

After a real workout is completed today, the Overview lead card shows today’s exercises, working sets, lifting volume, recorded duration, and cardio time. A lift improvement is shown only when load and reps both meet or exceed the last session and at least one improves. Multiple workouts are combined; **View latest workout** opens the newest. Sample workouts are excluded, and local finish dates include sessions that cross midnight. An unfinished live workout remains resumable. On days without a completed workout, the card returns to the next session or current live draft.

## Email and username sign-in

Sign in with either your email address or username and your existing password. Both are case-insensitive. Set or change your username in **Settings → Account → Edit profile**; use 3–30 letters, numbers, or underscores. Usernames are unique. Existing accounts keep email sign-in, and adding a username preserves workouts and signed-in devices. New accounts can optionally choose a username during registration.

## Progression and load conventions

Each routine exercise defines a set count and rep range. If the latest session has at least that many completed working sets, all use the same positive load, all reach the upper rep target, and none is marked as a failure set, the next session suggests the configured increase and the lower rep bound. Otherwise it keeps your load while you build reps. Warm-ups and sample workouts are excluded. No automatic load is invented for a new movement.

Open **Progress → Log weight** to add weigh-ins. The weight/strength card is the first card on Progress; **Edit weight history** opens corrections and deletion. Choose **kg** or **lbs** directly on the form; it remembers the selection and converts an entered value when switching units.

The **Weight & strength** graph shows recorded-set strength estimates as dots and an equal-weight average as a separate line. Each exercise and gym is compared with its own first qualifying training date. Each date uses the best completed, positive-load set of 1–12 reps. Warm-ups and drop sets do not establish strength estimates; drop sets still count toward work capacity. Sample, future, unfinished, pain-excluded, cardio, timed-hold, bodyweight and assisted entries do not establish strength estimates.

The **3-date avg** line averages each lift’s latest three qualifying training dates within 28 days, then combines the comparable lift changes. One date counts once, even if it contains several sets or sessions. With fewer than three dates it uses the available observations at equal weight. The chart shows the available date count, and **Dates used in the average** lists the exact dates per lift. No future observations enter earlier points, and untrained days do not count as extra observations. The headline score and dot details retain the recorded-set estimates.

The overall index compares matched lift changes with equal influence for represented regions, so a heavier new exercise does not automatically raise the score. Different exercises and gyms stay separate. Comparisons expire after 28 days without an overlapping observation; the line breaks across gaps. The shared Progress period crops the graph without resetting baselines. Saved-workout corrections recalculate both dots and averages. Tap near a dot for the nearest recorded result, or use **Previous recorded date** / **Next recorded date** in the details. Keyboard users can focus and activate individual points.

The directional weight/strength conclusion needs recent push, pull and leg comparisons, plus seven-day bodyweight means with at least three logged days each and at least two weeks between endpoints. Changes within ±3% are described as broadly steady; this is an app heuristic, not a validated strength test. The graph’s weight reference uses the seven days ending at the first strength date, or explicitly shows a separate weight baseline when no weigh-in exists there. Missing evidence stays a baseline. Weight change does not estimate body fat; unmeasured waist data stays hidden.

For **Bodyweight** exercises, the workout table labels the load as **Added kg/lbs**. Select **Bodyweight only** for no extra load, or choose an added load such as **+20 lbs added**. Entering reps at zero added weight logs that set; untouched suggestions remain unlogged. Previous sets use **BW** for bodyweight only, and saved details and share cards show **Bodyweight** or **Bodyweight + added load**. Bodyweight measurements stay separate from exercise loads.

Use a consistent external-load convention: total or per-hand for dumbbells, reps per side for unilateral exercises, and added load only for bodyweight exercises. Training volume is external load × reps across completed working sets, excluding warm-ups. Estimated 1RM uses the Epley formula for 1–12 reps and does not replace a tested maximum. These are transparent tracking heuristics, not an individualized coaching prescription.

## Deploy on your server

### Docker Compose

```sh
# Use your actual browser URL. HTTPS is required for remote access.
APP_URL=https://workout.example.com docker compose up -d --build
```

Put your existing HTTPS reverse proxy in front of `127.0.0.1:3005`. The compose configuration exposes the app on the server's loopback interface only and keeps SQLite and backups in named volumes. Create your first account before making the server publicly reachable. `APP_URL` must exactly match the browser origin; it controls origin checks and secure cookies. `ALLOW_SIGNUP=false` is the default.

For a local Docker preview, use `APP_URL=http://localhost:3005` and open that exact address. No TLS is needed on localhost.

### Node.js

For this Mac, managed login startup and crash recovery are installed. Use `pnpm server:status` to inspect them. See [logging tools and server recovery](docs/LOGGING-CHECKIN-SERVER-RECOVERY.md) for release activation and removal instructions.

```sh
pnpm install --frozen-lockfile
pnpm build
APP_URL=https://workout.example.com DATABASE_PATH=/var/lib/forma/forma.db pnpm start
```

Run under a process manager, with a writable database directory and an HTTPS reverse proxy. Port 3005 is used by default; override it with `PORT` and the binding address with `FORMA_HOST`. The start script prepares the static assets and launches the standalone server. For the minimal deployment artifact, copy `public/` and `.next/static/` into `.next/standalone/` as described by Next.js, and run its `server.js` with `PORT=3005 HOSTNAME=0.0.0.0`.

The health endpoint is `/api/health`. Run one app instance with a local persistent disk. SQLite is not designed for multiple app instances writing to a shared network filesystem. Docker files are supplied; a container runtime is required to build and test the image.

## Phone access

For an online preview on the same trusted Wi-Fi, build the app and start it with your computer’s local IPv4 address for both the binding and browser origin:

```sh
pnpm build
APP_URL=http://YOUR_LAN_IP:3005 FORMA_HOST=YOUR_LAN_IP ALLOW_SIGNUP=false pnpm start
```

Open **http://YOUR_LAN_IP:3005/** on both the phone and computer. Use `http`, not `https`, for this preview. Sign in with the same account. Keep the computer awake and connected to that Wi-Fi; allow incoming Node.js connections if macOS asks. If the address changes, restart with the new address. Local HTTP supports connected workout logging and device copies, but offline reopening, installation support, and browser notifications need HTTPS. HTTP is unencrypted; use an HTTPS reverse proxy or private HTTPS VPN endpoint for ongoing use. No router port forwarding is needed for same-Wi-Fi access.


Open your server’s HTTPS URL in Safari or Chrome. On iPhone: Share → Add to Home Screen. On Android: menu → Add to home screen / Install app. On a private network, you can use an HTTPS reverse proxy or a private VPN endpoint. The development server is loopback-only until you configure network access.

Open the production app online once and wait for **Ready for offline workouts** in Settings. A service worker stores the public app shell; IndexedDB stores account-specific training recovery copies, separately for each tab. Changes survive offline reload and sync on reconnect, focus, or a foreground server-recovery check every 15 seconds. Independent changes on the phone and server merge against the last acknowledged copy. Concurrent edits open **Review unsynced changes**, with a separate choice for each record and one **Save choices** action. Changed values are shown directly; unrelated entries are kept automatically. Suspected repeat workout saves require choosing the correct copy, or explicitly keeping them as separate sessions. Unselected copies move to Recently deleted. A recovery copy of both original documents is saved on the device before applying choices, available from **Sync details**. Older copies without a baseline combine independent records conservatively; incompatible related changes require choosing a complete copy. APIs, credentials and passwords are not cached by the service worker. Online sign-out clears recovery copies across tabs, with an export option if other tabs still have unsynced changes. Browser storage can be cleared or evicted, so device copies supplement regular backups. Offline reload is tested on the production build; Next.js development mode requires a live development connection. See [Offline sync](docs/OFFLINE-SYNC.md) for setup, merge rules and verification scope.

Sessions stay signed in for 30 days on the same browser and address. Opening RepLog online renews the session after its first day, extending both the cookie and server expiry by another 30 days. Signing out or changing account credentials still revokes sessions. Wi-Fi and Tailscale addresses have separate browser cookies, so sign in once on each address you use.

Workout exercises, valid weights/reps, and notes autosave as you enter them, including before leaving an input. The logger shows **Autosaved**, **Saving…**, or **Saved on this device**; the global sync control shows **Saved**, **Saved on device**, or a compact error state. Switching away from the app also starts a save immediately; small background requests use browser keepalive. Offline edits retain a device copy and sync when connected. Live workouts and manual entries remain resumable drafts until **Finish workout** or **Save workout** is chosen.

## Backups and recovery

Settings exports your current account’s training data as JSON. Measurements, daily steps, and workout recovery/edit drafts are included; photo image files are excluded. Download photos individually, or use a full SQLite backup to preserve images alongside accounts. JSON restoration leaves stored photos in place. Import validates it and asks before replacing your current account’s training state. JSON does not include passwords or other users.

History opens on the current month; choose another month to browse older workouts, or **All months** (inside **•••** on phones). The compact phone header keeps **Log workout** visible and puts import, live-session, and recovery actions in **•••**. **History → Step history** opens the latest five step totals, with pagination for earlier days. Tap a date or its pencil to bring that day's total into the entry form, edit it, and choose **Update steps**. This replaces the total for that date without adding a duplicate.

Back up the whole SQLite database, including accounts, with:

```sh
pnpm backup
# Custom paths:
DATABASE_PATH=/var/lib/forma/forma.db BACKUP_DIR=/safe/local/backups pnpm backup
# Docker:
docker compose exec forma node scripts/backup.mjs
```

The backup uses SQLite's online backup API and verifies integrity and foreign keys. Snapshots remain local and contain private data. Choose your own retention and off-device copy policy. To restore an installation, stop RepLog, preserve the current database, copy a verified backup to a **new** database path, set `DATABASE_PATH` to it, and restart. Preserve corresponding account credentials; backup restoration does not reset passwords.

## Verification

```sh
pnpm typecheck
pnpm test
pnpm test:integration
pnpm test:e2e
pnpm audit:ui
pnpm build
```

Domain tests cover progression, warm-up/incomplete-set exclusion, unit conversion, data validation, and sample-data behavior. Integration checks launch an isolated server on port 3106 with a disposable database; they verify authentication, account isolation, origin protection, persistence, revision conflicts, password/session revocation, and database integrity. They never touch the main `data/forma.db`. Playwright checks use a separate browser context, temporary account/database, and server on port 3109. They cover phone widths of 320/390 pixels and desktop, mixed-unit entry, decimals, unit persistence, chart conversion, automatic completion, accordion reopening, and validation of incomplete sets. Manual-entry coverage checks past dates, optional durations, reload recovery, independent live/manual drafts, calendar entry points, and saved history. Install the test browser once with `pnpm exec playwright install chromium`.

## Current boundaries

This is a functional first release, not a complete clone of Hevy. Social features, video demonstrations, wearable integrations, email delivery/password recovery, and remotely scheduled push notifications are not implemented. Rest timers and alerts are intentionally omitted. Strength uses load-and-rep tracking; cardio uses time and optional distance. Session supersets, portable routine files, and offline recovery/synchronization are implemented. Invitations and public-profile sharing are not yet available. Removing an exercise during logging offers undo. Saved workout deletion offers immediate undo and a twenty-session Recently deleted recovery list. Progress photo deletion is permanent after confirmation. The app stores each user’s validated training document transactionally in SQLite with optimistic revision checks; the current request limit is 5 MB.

## RepLog interface and exercise creation

The app is called **RepLog**. Its wordmark, tab icon, Apple home-screen icon, and install manifest share the same dumbbell mark. Fonts are served by the app. Regenerate icon sizes from `public/app-mark.svg` with `pnpm icons`. Existing account sessions, database paths, and older Forma backups remain compatible.

In any exercise picker, search for your movement. If it is missing, select **Create “name”**, choose the muscle/equipment, and use **Create & add** (or **Create & swap**). It is added to your workout and library together. The same workflow works in manual workout entries and unsaved routine editors without losing the surrounding form.

Each routine card has visible **Start**, **Edit**, and **Delete** controls. **Edit** opens the exercise lineup: use **Add exercise** above the list, change sets/reps, **Swap** a movement, reorder with the arrows, or remove it with **×**, then **Save routine**. Deleting a routine asks for confirmation and preserves completed workouts and existing live/manual drafts.

`pnpm audit:ui` launches its own server on port 3108, uses disposable accounts, and writes screenshots plus an accessibility/layout report to `artifacts/ui-audit/`. It checks populated and empty screens, modal forms, the exercise picker, mobile navigation, and small phone/tablet/landscape/desktop viewports. It exits unsuccessfully on detected accessibility violations, page overflow, clipped dialogs, or runtime errors.

## Pattern analysis and next-session previews

Open **Overview → Training insights** for **Where to focus**: up to three priorities from your last 4, 8, or 12 weeks, plus wins and expandable training-day and primary-muscle coverage charts. Focus cards identify comparable rep trends, saved rep targets met, unlogged primary muscle groups from your base routines, absent recent workout logs, and step-goal consistency. Each explains its evidence and opens a session, workout preview, weekly plan or step insights. Reading insights does not change your training data. Sparse histories get a factual baseline instead of an invented trend; optional routine variations are not treated as mandatory muscle work.

Choose **Next workout** or **Patterns & trends** for more detail. RepLog combines your existing calendar with your actual completed history: preview your saved routine or the movements you did last time, including swaps, then start that lineup once. Suggested increases use each movement's own history and your configured increment. You can edit the session after starting; the base routine, manual entry, and completed logs stay intact. An active live workout is resumed rather than replaced.

The patterns panel shows reps building, repeating or trending down across three comparable training days within 90 days, four complete weeks of workout counts, and primary-muscle set coverage over 14 days. Lighter program weeks are excluded from rep comparisons. Evidence links open the relevant logs. Real manual entries count; sample, unfinished and future entries do not. The next-session preview uses workout units; historical evidence and focus cards use report units. The in-app method explains the exact rules and missing context. No external AI service receives your logs.

See [Sharing RepLog](docs/SHARING.md) for the friends-beta deployment path, remaining public-launch gaps, and proposed product priorities.


## Logging, cardio and sharing

Reps start blank in new live/manual entries and added sets. Enter weight and reps to log a live set automatically; weight alone never accepts suggested reps. Completed history and explicitly entered draft values are preserved. No checkmarks or confirmation preference are required. Untouched targets remain unlogged, and clearing a field reopens the set. The first weight dropdown uses the same exercise’s last six completed training sessions, in the selected kg/lb unit. After you enter a weight, following sets offer nearby loads anchored on the latest edited set: 15 below it to 50 above in lbs, or 25 above in kg. Editing a weight updates those ranges without changing any entered weights or filling reps. Choose **Show full range…** and reopen the picker for the full list, or **Type a custom value…** for any supported load. Reps also support native dropdowns and custom entry. **Add exercise** is available in the top workout controls. Completed exercises collapse and can be reopened to edit. Rest timers and alerts are removed. A routine's suggestion tray appears under the lineup, uses your history and gym equipment, and offers an add button plus a dismiss control. Removing an exercise affects the current session; removing completed sets asks first. Routines and completed history stay separate.

**Superset with…** groups session movements, labels them A1/A2, and keeps their grouping for this session. To retain that grouping in the routine, use the existing review/save-lineup flow after finishing. **Settings → Equipment at my gym** filters suggestions and same-primary-muscle swaps. Alternatives are candidates to review, not a claim that movements are mechanically identical. Each movement retains its own load history.

The library includes treadmill, running, walking, indoor/outdoor cycling, rowing, elliptical, stair climber and jump rope. Cardio entries require minutes and optionally record distance. Distances are stored in kilometers and displayed in km or miles using your preference. Cardio contributes to workout counts and its own duration charts, never to lifting volume or estimated 1RM. You can create custom cardio movements too. Routine cardio time targets are plans; actual durations start empty.


In **Routines**, use **Share** to preview and download a `.replog.json` file. History, weights, account details and scheduled days are excluded; descriptions and cues are optional and excluded by default. **Import routine** previews the file before adding a new, unscheduled routine, resolving its custom exercise identities without changing existing workouts or plans. Mobile browsers that support file sharing can use the system share sheet.

Browser checks now build and run an isolated production server (`scripts/e2e-server.mjs`) so offline reload and deployed behavior are tested directly. The normal development preview remains useful for code iteration, but production is the offline acceptance path.


## Before pushing source changes

Stage the complete source change, including newly added components, styles and tests. Run `pnpm check:package` against the staged snapshot before committing. It rejects private database/data directories, environment files (except `.env.example`), preview/build artifacts and recognizable credential formats without printing their values. This focused check is not a comprehensive security audit or a substitute for rotating exposed credentials.

Build and run the important calculation and workout-saving checks from a clean checkout with `pnpm install --frozen-lockfile`. Local SQLite files, uploaded photos stored in the database, backups, `.env` files and `artifacts/` stay outside the Git package. Preview screenshots and temporary accounts are not release data. Keep the existing production database when activating a build.
