# Sharing RepLog

RepLog is a self-hosted app with private accounts. Workout suggestions use each signed-in account's own training history. There is no public profile, shared training feed or external AI processing.

## Small friends beta

Use the deployment instructions in README.md. Keep the database on a local persistent disk with one app instance, put an HTTPS reverse proxy in front, and set `APP_URL` to the exact browser origin. The local preview URL is accessible only on the developer's computer.

Before inviting people:

1. Change the temporary account password in Settings → Data & account → Change password. New passwords require at least 12 characters; changing a password revokes other sessions.
2. Create the owner's account before exposing an empty installation. First-account registration is open on an empty database.
3. Set `ALLOW_SIGNUP=true` only while you want registration open. Anyone who can reach that server can register while it is enabled. Return it to `false` and restart after your friends register; existing accounts can still sign in. There are no individual invitation codes yet.
4. Create a verified local database backup with `pnpm backup`, keep the database volume across deploys, and establish your own backup-copy and restore procedure. Each person can also export their account from Settings.
5. Test sign-in, a real workout save/reload, the phone Home Screen shortcut and backup restoration on the actual deployed server before relying on it. Prepare the production app online before testing offline logging and reload. Passwords cannot currently be recovered by email.

Node production builds and isolated browser/API checks are verified locally. The Docker configuration is provided, but must be built and smoke-tested on a host with Docker before treating the container deployment as verified. This is a friends-beta path; public signup operations still need invitation/recovery workflows and server monitoring.

## Training insights available now

Open Overview → Training insights. Switch between **Next workout** and **Patterns & trends**:

- Preview the next calendar session. Rest days, explicit moves and unfinished-session carry-forward remain governed by your existing calendar.
- Choose your saved exercise template or the actual movements from the last completed session of that routine, including substitutions.
- Review suggested loads from each movement's own history. Starting the selected calendar session early counts toward that occurrence on the actual training date. Starting the preview creates one session without changing the routine or a separate manual entry; an existing live session is resumed instead.
- See repetitions building or repeating over the last three comparable training days within 90 days. Comparable means equal set counts, the same positive load on every normal working set, and distinct training dates. This deliberately avoids treating exercise swaps, drop sets or different loads as the same progression pattern.
- See the last four complete weeks and primary-muscle set counts over 14 days. Reports use your report units; the next-session preview uses your default workout unit.
- See the latest three completed sessions directly in both Where to focus and Patterns & trends, with dates, duration, working sets, volume and links to their saved details. Focus cards follow the selected period; the patterns summary shows the last 14 days. Three different split sessions count immediately, even before an exercise has three comparable repeats.
- Open the underlying workout logs, then return to the selected routine/lineup. Read the in-app explanation of the rules.

Only real, completed, non-future workouts supply evidence; live and manual logs both count. Sample data does not personalize suggestions. No load is invented for a new movement. Missing sleep, soreness, readiness and equipment information is not inferred. Repeated reps are described as a log pattern, not diagnosed as a plateau or used to prescribe a deload.

## Implemented for the friends beta

- Portable routine sharing/import with a preview, fresh routine identity and no scheduled days. History, actual weights and account data are excluded. Notes and descriptions require an explicit export choice.
- Offline drafts and completed workouts, reload recovery, automatic reconnect sync, per-tab device copies and explicit server/device conflict resolution. The service worker caches the public app shell only; training lives in IndexedDB. Online sign-out clears device copies across tabs and offers exports before removing other unsynced copies.
- Gym-equipment filters for suggestions and same-primary-muscle substitution candidates. No load is transferred between different movements.
- Session supersets with round-aware rest, retained through the existing reviewed routine-update flow.
- Automatic logging of entered strength sets, a compact suggestion tray and visible removal controls.
- Built-in/custom cardio with actual duration, optional distance, km/miles, manual/live entry, history and duration trends.

Offline reload is verified against the production bundle. Next.js development mode depends on its live development connection. Browsers can evict local data; keep backups. Device copies contain private training data in this browser profile, so use a private device/profile and sign out online when finished on a shared device.

## Next product priorities

| Priority | Feature | What it should solve |
| --- | --- | --- |
| 1 | Invite-only registration and account recovery | Welcome specific people and let them regain access without leaving signup open. |
| 2 | Broader import formats | Extend the reviewed Hevy/Strong/CSV importer to additional localized exports and measurements. |
| 3 | Expanded exercise metrics | Support assisted loads, holds, steps/floors and machine-specific metrics alongside current strength/cardio entry. |
| 4 | Check-ins and richer reports | Extend measurements, private progress photos and image share cards with explicit readiness check-ins and printable reports. |
| 5 | Scheduled push reminders and wearable integrations | Extend the current open-app rest alerts with verified background delivery and device capture. |

These remaining priorities are proposed additions. Social feeds and public profiles can follow once account recovery and invitation management are dependable.

## Additional training tools

Saved routine variations, reviewed per-set progression targets, Focus mode, bar/plate inventory, training goals and additive CSV history import are implemented. See [Training tools](TRAINING-TOOLS.md) for controls and supported formats.

Gym profiles, multiweek blocks, persistent workout-edit drafts, deletion recovery, opt-in rest alerts, workout PNG cards, body measurements and account-owned progress photos are now available. See [Gyms, programs and body progress](LIFESTYLE-TOOLS.md). Photo blobs are included in full SQLite backups, not account JSON exports.
