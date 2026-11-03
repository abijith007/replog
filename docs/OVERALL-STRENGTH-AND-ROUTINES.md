# Overall strength and routine refinements

Release: `c2cf6d18-45fb-4aa0-845b-297242259959` (October 29, 2026).

## Progress

The weight and strength card appears first beneath the shared period control. **Log weight** opens inline kg/lbs entry; **Edit weight history** opens corrections. The graph combines daily mean bodyweight with a normalized overall strength index. It has no exercise selector.

The strength basket consists of weighted lifts observed on at least two dates in the selected period and observed within 28 days of the latest strength log. It uses each day's best Epley estimate from completed working sets of 1–12 reps. Warm-ups, samples, cardio, timed, bodyweight and assisted movements are excluded. Each lift is normalized to its own estimate at the earliest shared baseline; individual ratios are averaged equally. Estimates are never carried forward more than 28 days or taken from future observations. Additional sets and unlike heavier lifts cannot inflate the index by themselves.

A directional overall comparison requires at least two repeated lifts and two index points. The combined weight conclusion additionally requires two matched seven-day weight averages with at least three logged days each, at least seven days apart. Strength changes within 1% and weight changes within 0.5% are treated as steady. Insufficient data stays a baseline. Bodyweight change is not a body-fat estimate. Weight-only users see no waist prompt here.

## Routines and sessions

- **View all N exercises** reveals the entire lineup and targets.
- The picker prioritizes pinned swap alternatives, then recently completed movements. Samples, future logs and unperformed rows do not influence recency.
- **More options → Version history** restores a previous base lineup, including targets and notes. Current training days, name, description, color, variations, workout history and active draft are preserved. Restoring captures the current lineup too. History begins with subsequent saved edits; past versions are not invented.
- Snapshots are bounded to ten per routine, fifty total and a 512 KiB budget further reduced to fit under the existing request limit. Optional older snapshots are pruned before actual training records. Independent offline revisions merge; competing routine edits retain the normal conflict review.
- **More options → Short workout** offers 30- and 45-minute estimates. It keeps the first two movements, protects every entered/completed row (including legacy rows), trims blank accessory sets before removing empty accessories, and leaves the saved routine intact. Protected entries can keep an estimate above the selected budget. No rest timer starts or reps are prefilled.
- Dumbbell loads say **Weight per dumbbell** and **each**. Stored values are not doubled or rescaled.

## Validation

- 309 unit tests across 33 files and TypeScript checks passed.
- Six focused workflows passed in Chromium and six in WebKit: weight entry/editing, overall comparison, full lineups, version restore/reload, recents and short-session planning.
- Light/dark layouts and accessibility checked at phone/tablet/desktop widths, including 320 px.
- WebKit cold launch with the server stopped, cached access and recovery merge passed.
- Production build passed; a verified local SQLite backup preceded activation.
- Release, health and twelve static assets verified through localhost, Wi-Fi, the Tailscale backend and Tailscale HTTPS. All three managed servers are running.

These checks do not constitute a physical-iPhone or exhaustive end-to-end acceptance claim.
