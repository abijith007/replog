# Sunday–Saturday calendar weeks

Calendar weeks now begin Sunday at local midnight and end Saturday. The shared `weekStart` helper governs the Home week strip, weekly muscle coverage, weekly goals, volume buckets, profile streaks and weekly check-ins. The weekly step-insight bounds use the same helper. History month headings/leading empty cells, weekly editing, routine days and program day controls all display Sunday first.

This is a display and aggregation change. Saved workout dates, recurring weekday numbers, routines and calendar exceptions are unchanged. Explicit rolling ranges, such as Last 7 days, remain rolling ranges; Progress muscle diagrams still follow the shared selected period.

The Home diagram includes completed working sets from Sunday through now and excludes future logs, samples and warm-ups. Its redundant Explore a muscle control remains removed.

Validation includes Saturday/Sunday rollover, local year and daylight-saving boundaries, matched step/check-in comparisons, month-grid alignment, automatic today positioning and preserving calendar edits.

## Verification

313 unit tests passed in both America/Denver and UTC. TypeScript and the production build passed. Five focused browser workflows passed in Chromium and five in WebKit, including Sunday rollover, History column alignment, muscle counts, phone layout/accessibility and calendar edits.
