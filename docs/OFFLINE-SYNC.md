# Offline workouts and server recovery

RepLog can reopen on a prepared phone, log and finish workouts, edit routines,
log steps, and retain other training-document changes while the server is
unavailable. It stores the training document and its last acknowledged server
baseline in IndexedDB. No training or authentication API response is cached by
the service worker.

## Setup on a phone

1. Use the same Tailscale **HTTPS** address each time. Different hosts or ports
   have separate browser storage.
2. Sign in while the server and Tailscale are available. In Settings, use
   **Prepare offline access** or **Check offline access**, then wait for **Ready
   for offline workouts**. This checks both cached app files and saved training
   data. Open online once after an update to prepare its assets.
3. Optionally use Safari's Share → Add to Home Screen. Open that home-screen
   app online once too, and check readiness there.
4. When the Mac sleeps or the network is unavailable, keep using the app. The
   header status shows **Saved on this device** after a durable local save. A
   compact **Server offline · Sync now** row replaces the longer offline banner.
   Storage failures, authentication problems and conflicts retain their own
   actionable messages.
5. Open or return to RepLog when the server returns. Keep it open until
   **Synced** appears.

Sync checks on reconnect, focus, returning to the app, and every 15 seconds
while visible. Server fetches have bounded timeouts, so Wi-Fi staying connected
while the Mac is unavailable does not prevent recovery. Sync is not guaranteed
while iOS suspends or closes the app.

Workout completion is idempotent by session ID. Late field/effect callbacks
cannot restore a finished or discarded draft. On reopening, an older device
snapshot containing repeated workout IDs is repaired before validation: identical
work is kept once (ignoring repeated live-finish clock changes), while copies
with different entries receive stable recovery identities and require review before upload. Shared start times and set identities identify likely repeated saves; date or routine names alone never identify duplicates. Users can explicitly confirm separate sessions. Other
pending records still participate in synchronization and conflict review.
Different sessions on the same date remain separate workouts.

Weight choices follow the latest explicitly edited set for each exercise, including
edits to earlier rows, and retain that anchor in saved drafts. Full-range and
custom entry remain available; reps are never prefilled by the picker.

A fully prepared page opens from cache before attempting the network, including
when a VPN route or DNS lookup hangs. Public app updates prepare in the
background. A new page replaces the cached page only after its scripts, styles,
fonts and core icons have been saved. A failed update retains the prior complete
page. Removed files referenced only by an older open tab do not block the new
release. Each production build has an explicit release identifier. When the
app opens or returns to the foreground, it checks for a newer release; checks
also run on reconnect and periodically. A fully prepared release opens
automatically after a short idle pause, with no update prompt or button. The
current training snapshot must first be saved durably on the device. An active
logger, settings page, open form or dialog defers the reload until a safe screen.
Typing or navigation during persistence also cancels that attempt. Failed device
saves and unresolved sync conflicts keep the current app open; a later safe
attempt retries automatically. Offline launches continue using the complete
cached release.

Older Home Screen releases receive the new cached shell on a subsequent open
while connected to the server. Do not clear site data or reinstall to update:
that could remove device-only entries.

The shell caches only allowlisted public assets. Profile changes, passwords,
avatar/photo uploads and fetching uncached images still require the server.
Signing out online clears device training copies. Clearing browser/site data
also removes offline copies. A session that expires does not erase pending
entries. When a saved device copy exists, a missing session cookie opens that
copy with a **Sign in to sync** action instead of blocking the workout logger.
Uploads remain blocked until the account signs in again. A Home Screen app
without its own saved copy explains that it must be opened and signed in online.

## Merge policy

A three-way comparison uses the device state, latest server state, and last
acknowledged baseline. Independent workouts, step dates, routine records,
measurements and settings merge automatically. The same workout ID is never
duplicated. Workout removals and restores are compared with edits as one
history record, avoiding accidental resurrection.

Concurrent edits to the same record require a choice. The review shows the
changed values directly and lets each record use a different source. One **Save choices** action applies the selection while retaining independent changes from both sides. Daily step totals on the same
date need review; totals are not added together. Live drafts and weekly plans
are compared as complete records, rather than combining incompatible sessions
or calendar adjustments.

Merged documents are schema- and reference-validated. Related changes that
cannot be safely combined use an explicit complete-copy choice. Older copies without a baseline conservatively combine unique records and review overlapping edits; absence alone is not treated as a deletion. The app does not
silently replace the server version in these cases. Optimistic server revisions
still protect against edits arriving while a merge is being uploaded.

## Save review and repeat protection (November 2, 2026)

A retry of an already-accepted snapshot acknowledges its current revision instead of creating another save. Recovery IDs are deterministic. The server rejects unreviewed completed-workout copies that share a start clock and set identities; the client then presents their actual differing values. Choosing one copy moves the others to Recently deleted. **Keep as separate sessions** persists explicit confirmation, preserving intentional multiple daily sessions without recurring duplicate warnings.

Before applying any review, both input documents are saved to the account's device-local recovery record. If that write fails, no choices are applied. Sync details offers downloads of the last review's device and online originals. A completed workout also retires its matching unchanged stale draft, preventing another finish of that acknowledged draft. Distinct pending inputs remain reviewable.

Focused verification: 26 sync/recovery unit checks and two WebKit phone recovery workflows, including a 320px layout, mixed record choices, duplicate rejection, recovery-copy persistence, repeat acknowledgement and reload without extra sessions. These use disposable accounts/databases and do not edit production workouts.

## Verification (October 27, 2026)

- Typecheck and all 277 unit tests passed. The initial sync checks passed 13
  Chromium and four WebKit cases. The subsequent startup-hardening checks
  cover stopped and hanging servers in both engines, including the explicit
  offline-readiness check and merging on recovery.
- Browser-process restart checks retain only the temporary profile's on-disk
  service worker, cache and IndexedDB before reopening against the stopped or
  hanging origin. Separate regressions remove the session cookie and verify
  that cached workouts still open, remain editable and survive reauthentication.
  All four restart/session cases passed in both Chromium and WebKit.
- Release-update checks in Chromium and WebKit verify that a prepared update
  does not reload an active logger, refuses to reload after a device-write
  failure, and preserves pending weight/reps through automatic updates. Cached
  launches and foreground returns open prepared releases without an update action;
  the current release does not trigger repeated reloads.
  Worker tests retain the prior shell after missing required assets and allow
  an update when only an obsolete open-tab chunk has disappeared.
- Unit tests cover independent additions, same-date step conflicts,
  delete-versus-edit, routine ordering, reference validation, conservative
  fallback, and lost-response reconciliation.
- Browser regressions cover offline draft/finish/reload/reconnect, automatic
  retry with Wi-Fi still connected, independent additions, both conflict
  choices, and reauthentication without losing pending entries.
- The real-outage test uses a controllable local HTTP gateway to the disposable
  test backend. It either closes the origin listener or accepts connections
  without responding while the browser remains online, reopens the cached shell,
  finishes a workout, then restores the origin and verifies automatic merging
  with an independent server workout and setting. Unit regressions additionally
  cover incomplete-update rollback, missing cached fonts, hanging startup, and
  online operation when browser storage is unavailable or cache writes fail.
- WebKit's protocol-level offline navigation has a reported automation failure
  ([Playwright issue 42775](https://github.com/microsoft/playwright/issues/42775)).
  The real-outage gateway test avoids that protocol switch and service-worker
  routing mocks. It passed in WebKit.

These checks do not constitute physical iPhone, background-sync, storage-eviction,
or remote Tailscale acceptance. All browser tests use temporary databases on
port 3109; production workout data is not edited by the tests.
