# Saved-workout movement corrections

Correcting a completed workout now changes the movement identity while preserving its recorded set count, IDs, weights, reps, notes, units, set kinds and target. Both selecting an existing library exercise and creating a custom movement use this correction path. The picker explains that recorded values are kept. Saving retains workout identity, original timestamps/duration when unchanged, routine/calendar association, other exercises, routines and independent active drafts.

Corrections between incompatible tracking formats (reps, timed holds, cardio) are refused without changing the source rows. Live-workout swaps and new manual-workout replacement behavior keep their existing separate handling of movement history; correcting a past record is not a recommendation to transfer a load to a different machine.

Completed workouts and saved routine templates use separate movement identities. Correcting an exercise in a saved workout does not rewrite its routine template.

Validation: 317 domain tests and TypeScript checks passed. Focused browser regressions cover library selection and custom creation, all three weights/reps, server persistence, reload, timestamps and independent draft/routine preservation.

Browser validation passed: two correction workflows in Chromium; both correction workflows plus the existing saved-workout edit workflow in WebKit.
