# Injury and pain-limited sessions

Every live, manually entered or edited saved workout has a compact **Injury / pain** section. Enable it to enter an affected area and notes, mark a session cut short, and choose whether to exclude it from performance. No diagnosis is inferred. The workout date supplies the event date. History search includes the area and notes.

Exclusion is on by default. The completed session remains in History, attendance, activity totals, volume and primary-muscle working-set counts. It is excluded from estimated strength comparisons, records, strength-goal evidence, rep patterns and historical load baselines. The latest limited entry pauses automatic progression targets for its recorded movements; an earlier normal result does not trigger an increase past the limitation. Other workout types are not treated as a rehabilitation plan. New unflagged logs or an explicit inclusion choice can change comparison eligibility; this is not a clinical clearance assessment.

Notes appear in Home, History and saved-workout details, and the calendar identifies cut-short sessions. Progress explains why activity totals may be lower while the strength comparison omits limited sessions. Injured sessions are excluded when selecting the last normal session for a suggested lineup. Completed work is never deleted or rewritten to manufacture a normal session.

The optional nullable schema field works in drafts, completed workouts, local snapshots, account sync and JSON backups. New clients use explicit null to clear it. The server preserves an existing note when an older cached client omits the field, without resurrecting a deleted workout. Both manual completion and saved-workout editing retain the context.

Validation was limited to essential checks: four new domain cases plus relevant existing persistence/strength checks (39 tests), TypeScript, one WebKit workflow for entry/save/reload/older-client protection/explicit clearing and narrow phone-width containment checks. No physical-iPhone or closed-app acceptance is claimed.

The Weight & strength chart also marks recorded injury/pain sessions with dated flags and dashed context lines. Events follow the selected period, exclude sample/future workouts, and can extend the timeline beyond the latest comparable strength result. They add no performance value. Tap/keyboard-activate a flag for session details, notes and exclusion status; nearby dates group to retain 44-pixel touch targets. The annotation still appears when there are no weight/strength points.
