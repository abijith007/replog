# Gyms, programs, workout editing and body progress

## Gym profiles

Open **Settings → Your gyms → Add gym**. Name a profile and choose its available equipment. A new profile copies the current bar and plate inventory. Select it, then use **Configure bar & plates** to customize that inventory. Equipment and inventory edits remain with the selected gym.

Use **Current gym** in Settings or at the top of a workout to switch profiles. Suggestions and swap candidates use that gym's equipment. Existing exercises, completed sets, workout units and reports do not change. New workouts remember the selected gym; switching during a workout records the new profile on that session. **Custom setup** leaves the current equipment/inventory in place without linking future changes to a saved profile.

Deleting a gym leaves training history intact. A historical workout whose gym was removed displays “Previous gym.” Up to twelve profiles can be saved.

## Multiweek training programs

Open **Routines → Programs → Build a program**. Choose a start date, one to 24 weeks, and a routine for each training weekday. Preferred rest days remain governed by your weekly plan. Each routine can use its original lineup, a specific variation, or rotate the original plus saved variations each week.

Expand a week to name it and set load/set percentages. At 100%, normal progression and set counts apply. A lighter week scales suggested loads and rounds the set count up, with at least one set. Cardio intervals remain unchanged. These are user-configured percentages, not a readiness assessment or automatic coaching prescription. You can adjust actual weights and sets during the workout.

The calendar uses program assignments during the block, then resumes the original recurring week. Routine templates are not rewritten. Moved/missed sessions keep their original program week and variation; existing carry-forward and explicit moves still work. Starting the planned routine or its training-insight preview applies the reviewed program targets and preserves its occurrence identity.

Lighter-week logs stay in charts, goals and history. When a regular-load history exists for an exercise, lighter program sessions do not become the baseline for future load progression. Without a regular-load history, only the actual logged history is available; the app does not infer an unrecorded baseline. Scaling rounds a suggested load in the logging unit, while 100% targets preserve the original canonical mass.

Upcoming programs can be edited or removed. An active block can be stopped after today, retaining its past calendar and actual workouts. Copy it to prepare another block. Blocks cannot overlap. The library holds up to 24 blocks.

## Correct a saved workout

Open **History → a workout → Edit workout**. Correct exercises, sets, weights, reps, cardio entries, notes, date, finish time or duration in the normal logger. **Save changes** updates that workout rather than creating another session. Routine, workout and original calendar-occurrence identities remain intact. Changing an actual date moves the completed record to that date; it does not invent a new planned occurrence.

Saved workout details use compact exercise cards, arranged in two columns on wider screens. Consecutive identical sets share a row with their original set numbers; different set types stay separate. The weight display toggle and **Edit workout** stay at the top. Use **More workout actions** (the three dots) for sharing, repeating, saving a routine or deleting a workout.

Edits autosave as a separate draft. **Save & close**, reload, then **History → Resume workout edit** continues them without changing the original workout. The live workout and manual-entry drafts remain separate. Use the discard control to remove unfinished edits. Only one saved-workout edit can be pending at once.

Unchanged timestamps and exact durations are preserved rather than being rounded to the minute. Clearing duration records it as unknown. Actual saved corrections update charts, goals and future suggestions.

Deleting a workout offers **Undo deletion** immediately. **History → Recently deleted** keeps up to the twenty most recently deleted sessions across reloads; **Restore** returns the exact session, including calendar linkage. Older deleted items fall out of that recovery list as new ones are added. Account JSON and full database backups include the recovery list.

## Rest timer alerts

Open **Settings → Rest timer alerts** to opt into sound, vibration and/or browser notifications. **Test alert sound** enables audio for the current tab. **Allow notifications** requests permission only when pressed. Blocked notification permissions must be changed in the browser's site settings. Vibration is disabled where the browser does not expose it.

Alerts follow the live workout's persisted rest clock across navigation. Paused/skipped timers do not alert, an expiry is deduplicated within the tab, and old expired timers are not replayed. An in-app completion notice can be dismissed. Notification text is generic rather than exposing workout details.

Keep RepLog open for reliable timing. Closing the browser stops its timer; operating-system and background-browser restrictions can delay delivery. These are browser alerts, not remotely scheduled push notifications. Test sound once in each new tab because browsers can block audio until a user interaction.

## Workout share cards

Open **History → a workout → More workout actions → Share card**. Choose a workout summary or a lift highlight and toggle title, date, duration, exercise names and actual weights/distance. Dates and actual weights/distance are off by default. Account identity, session/exercise notes and progress photos are never included.

The preview is the exported 1080 × 1350 PNG. Export waits for the current privacy choices to be rendered. A lift receives a personal-record label only when its actual completed working performance exceeds comparable earlier logs; otherwise it is a lift highlight. Sample sessions are labeled as samples.

**Download image** saves the file. **Share image** uses the device's native file-sharing dialog when supported, with download as the fallback. The app does not publish an image or send it to anyone automatically.

## Measurements and private progress photos

Open **Progress → Measurements & photos**. Measurements include waist, chest, hips, left/right arms, left/right thighs, calf, shoulders and neck. Choose cm or inches, a date and optional note. Values are stored in centimetres, so changing display units does not rewrite measurements. Each type has a trend chart and entries that can be removed. Bodyweight retains its existing independent logging/chart controls.

Switch to **Photos** to add front/side/back/other photos. Files are resized in the browser and re-encoded on your server as JPEG, stripping embedded metadata. Select two images for a side-by-side comparison. Each image can be downloaded; photo deletion requires confirmation and is permanent.

Photos require a connection and authenticated account access. The service worker does not cache the photo APIs. Every read/delete is constrained to the signed-in owner; uploads also check the account expected by the client. No photos are placed in public assets, sent to external storage or included in share-card exports. Limits are 100 photos and 50 MB per account, with a 1 MB stored-image limit after processing.

Account JSON backups contain measurements but exclude image blobs. Restoring a JSON training backup does not replace or remove stored photos. Download individual photos or use `pnpm backup` for a verified full SQLite backup that includes all accounts and their photo blobs. Protect full database backups as private data. The gallery displays this distinction before upload.

## Account details

Open Settings → Account. **Edit profile** updates the display name and sign-in email; there is no separate username. Changing the email requires the current password, rejects an address already in use, and signs out other devices. The current device receives a fresh session. Workouts, routines, photos, and measurements keep the same account ID. Name-only changes keep existing sessions valid. Changes require a connection to the server; the current device copy receives the updated profile without replacing pending training edits.

**Change password** is available in the same section. Use the current password and a new password of at least 12 characters. Other devices are signed out after saving.

## Daily steps

Overview and Progress both include **Daily steps**. Open **Log steps** (or **Edit steps**), choose a date, and enter that day's total from your phone or watch. Save again to replace that date's total. The editor supports past dates, an adjustable daily goal, and editing or deleting older totals. Zero counts as a recorded day; blank days remain unlogged.

The seven-day view ends today using your device's calendar date. Its average includes only logged days, including explicitly recorded zero totals. Goal days are evaluated against your current goal. The initial editable goal is 8,000 steps. Changing the goal never changes historical totals.

Step data is private to your account, saved on this device for offline use, synced with the rest of your training, and included in JSON backups. Logging steps does not create a workout or modify your calendar. Entry is manual; RepLog does not currently read Apple Health, Health Connect, or watch sensors automatically.
