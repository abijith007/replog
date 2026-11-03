# RepLog training tools

## Routine variations

Open **Routines → Create a variation** (or the saved-variation count). Create a lineup from the original, name it, and add/swap/remove exercises in the normal editor. Each routine supports twelve variations. Editing a variation never changes the base lineup or weekly assignments.

Starting a routine with variations opens a lineup chooser. The last completed variation is selected initially when it still exists. The workout keeps its base routine ID and planned occurrence, so a Push B workout satisfies the planned Push session. Loads follow each movement’s own history across variations. Historical names and sets remain intact if a variation is later renamed or removed.

Manual workout entries offer variations in the routine selector too. After finishing either kind of workout, **Save lineup as a variation** opens an editable review of the performed lineup. No recorded weights are saved as a new exercise’s starting load. The existing **Review & update routine** action is still an explicit way to change the base template.

## Reviewed progression

On any strength exercise in a live session, choose **Review targets**. RepLog explains the suggestion, displays weight/reps per working set, and lets you edit them before applying. It uses real, completed, non-sample history at or before now.

A load increase requires the planned working set count, equal positive loads, all sets at the upper rep bound, no failure set. Otherwise it builds reps within the target range while retaining each set’s own load. A failure-set session holds the target instead. These are transparent logging heuristics, not individualized coaching.

Applying targets changes only unlogged normal sets, clears their entry markers, and never completes them. Completed sets, warm-ups and other set types stay as recorded. Brand-new movements use an unset/zero load until the user chooses it. The usual auto-log rule still requires entering both weight and reps or explicitly confirming a set.

## Focus mode and mobile controls

Choose **Focus mode** in a live workout to show one movement at a time. The current-exercise selector can open any movement, including completed ones. Turn Focus mode off to review the whole session. The preference is saved with your account.

The bottom action bar points to the next unfinished set and scrolls/focuses its input. It also exposes the rest timer while running. On phones it sits above navigation and hides while an input is focused to make room for the keyboard. A removed exercise can be restored with **Undo removal**; logged-exercise removal still requires confirmation. Undo restores the exercise’s actual sets without reverting other edits.

## Bar and plate inventory

Use **Settings → Configure bar & plates**, or **Plates** on a barbell exercise. Enter the total load, including the bar. Configure bar weight, plate sizes, and the number of pairs available. One pair means one plate for each side.

Inventory has its own kg/lbs unit. Switching it loads an editable standard inventory, rather than pretending a 45 lb bar weighs 20 kg. Save after matching it to your gym. The calculator converts the workout load to inventory units, uses bounded change-making, and chooses the fewest plates for an exact solution. If the target cannot be loaded, it shows the nearest lower available total; a target below the bar prompts a lighter bar. The calculator never changes logged weight.

## Goals

Open **Progress → Your goals → Add goal**. A strength goal has an exercise, external load and rep target. It is reached by one completed, non-warm-up set meeting both targets. Estimated maxes, sample workouts, future entries and drafts do not count. Existing logged achievements can satisfy a new goal.

Weekly goals count completed sessions in the device’s current Monday–Sunday week, including manual entries and imported history. They reset each Monday. These are independent of the dashboard’s general weekly target setting. Goals can be edited or removed; deleting one leaves workout history intact. Strength goals display in the charts/reports weight preference.

## Import history from another tracker

Open **History → Import history** or **Settings → Import workout history**. Choose a CSV, confirm units for any unlabelled numbers, and select month/day or day/month ordering for slash dates. Explicit unit columns take priority. ISO timestamps with offsets retain the instant; timestamps without an offset use the importing device’s local timezone.

Choose **Review import**, then inspect exercise matches, timestamps, new-session counts, duplicate counts, and validation messages. Exact built-in name/equipment matches can be suggested; unknown movements require classification or an explicit existing exercise match. New exercise names, muscle groups and equipment can be edited. Strength and time/distance tracking cannot be mapped to one another.

Supported layouts:

- Hevy workout CSV: `title`, `start_time`, `end_time`, `exercise_title`, `set_index`, `set_type`, `weight_kg` or `weight_lbs`, `reps`, optional distance/time, exercise notes and workout description. English `5 Jan 2026, 18:00` dates and ISO dates are supported.
- Strong CSV: `Date`, `Workout Name`, `Exercise Name`, `Set Order`, `Weight`, optional `Weight Unit`, `Reps`, `Distance`, optional `Distance Unit`, `Seconds`, `Notes`, `Workout Notes`, and `Workout Duration` or `Duration`. Comma/semicolon/tab delimiters and quoted multiline cells are supported.
- Generic CSV: download **Example CSV** for a working layout. One row per performed set; weights use kg/lbs, distances km/mi/m, and timed sets need positive seconds.

Imports are additive and reviewed. Invalid rows block the entire import so a workout is never partially accepted. Repeated set numbers, missing dates, impossible/future times, conflicting units, unsupported combined rep/time rows, and account limits produce actionable errors. Fix the CSV or mappings and review again. Localized month names and exports outside the listed layouts may need conversion to the example format.

Duplicate checks compare start time, matched exercise identities, set types, loads, reps, time and distance; notes and workout titles do not create another copy. This detects repeated imports and identical sessions within one file. Changed start times or changed mappings can represent another session, so review the preview. Duplicate-only files add nothing.

Import does not attach old sessions to your current repeating calendar, replace routines, or alter a live/manual draft. Imported actual sets contribute to progression, charts and goals. The file is parsed in the browser and the accepted training state is synced to your own server. Limits: 5 MB CSV, 50,000 set rows, 20 sets per exercise, 40 exercises per workout, 300 custom movements, 5,000 workouts and the account request-size limit. Split oversized exports before importing.

Official export instructions: [Hevy](https://help.hevyapp.com/hc/en-us/articles/43708290987415-Exporting-Your-Data-from-Hevy), [Strong](https://help.strongapp.io/article/235-export-workout-data).
