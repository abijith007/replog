# RepLog UI refinement pass — October 28, 2026

The pass keeps the five phone navigation destinations and reduces the space and actions needed for routine tasks.

- **Today:** session recap or next session first, daily step and bodyweight shortcuts, smaller weekly goal and calendar. Completed sessions offer another workout and viewing the saved workout in one action row.
- **Phone logging:** focus mode defaults on when no explicit preference exists. A scrollable session lineup shows progress and switches movements. New reps remain blank; entered complete rows log automatically. Removed sets and exercises offer inline Undo without rolling back later edits.
- **Quick entries:** steps and bodyweight open compact entry sheets. History and step goals use disclosures; a deliberate Entries/history action opens the relevant disclosure. Pounds remain inside the bodyweight control. Steps retain comma formatting, zero-day support, correction and five-entry pagination.
- **Routines:** Start and Edit stay visible; secondary actions live under Options. Exercise targets are inline, notes expand, and reordering supports pointer gestures, keyboard arrows and arrow buttons. Editor actions remain fixed to the dialog footer.
- **Progress:** one range applies to findings, training activity, the linked human/radar muscle charts, and the weight/strength trend. General Training insights links open Progress; detailed plan/evidence review remains a contextual dialog.
- **Feedback:** Synced/Saved on device use consistent labels. Workout logging has one save-status location. One dismissible, inline message replaces overlapping success notifications.

Verification uses disposable accounts and databases. Phone-sized Chromium/WebKit checks cover entry, correction, units, logging, finishing, Undo after subsequent edits, routine targets/reordering, shared periods, light/dark accessibility and overflow. The server-outage tests cover cached cold launches and recovery against stopped and unresponsive test servers. Browser keyboard-viewport events simulate keyboard bounds; physical iPhone acceptance remains separate.

Evidence is in `artifacts/refined-experience/`, with additional regression captures in `artifacts/daily-steps/`, `artifacts/phone-workout/` and `artifacts/routines/`.

## Release verification

Released as `08647269-2775-4215-8ec9-a4779bb34f1a` from `.next-preview-tidy`.

- 290 unit tests across 31 files passed.
- The final six refinement workflows passed in both Chromium and WebKit, including narrow Home layouts, keyboard bounds, drag/keyboard reordering, Undo after later edits and shared date ranges.
- Additional targeted WebKit checks passed for saving/finishing, step corrections, focus evidence navigation, and stopped/hanging-server recovery. Broader Chromium regressions passed for bodyweight, step history/trends, routines and phone logging.
- Health, release metadata and all 12 referenced static assets passed on localhost:3005, the LAN address on port 3005, backend localhost:3006 and Tailscale HTTPS port 8443.
- Existing production data was retained; test accounts used disposable databases.
