# Linked muscle diagrams — October 26, 2026

Progress cards now share one centered column width. Training activity and muscle balance use the same selected 7-, 28-, 84-, or 365-day analysis window. The human map and radar show the same 11 individual muscle groups, including calves and forearms. The radar also compares the preceding equal-length period.

Selection is shared between the body map, radar labels/tap areas, and muscle chooser. Selecting an untrained muscle highlights its location while retaining a zero count. Both diagrams remain visible; they sit beside each other when the content area is wide enough and stack when narrower than 600px.

Validation:

- 251 Vitest tests passed; TypeScript, formatting, and production build checks passed.
- Focused Chromium and WebKit browser tests cover all four periods, selection in either diagram, keyboard selection, native chooser, prior-period calf counts, empty histories, and unchanged saved state.
- Both chart cards were checked at 320, 390, 430, 768, and 1440px in light/dark themes, including Axe WCAG 2/2.1 A/AA, overflow, radar tap targets of at least 44px, and equal side-by-side panel dimensions.
- Progress activity, muscle balance, goals, and steps card edges were checked at 320, 390, 768, and 1440px.
- Screenshots are in `artifacts/phone-audit/` with engine, width and theme prefixes. The historical `weekly-muscles` filename now captures the selected-period linked diagrams.

The verified build is running on the existing localhost, Wi-Fi, and port-3006 backend listeners. All three health endpoints returned HTTP 200, and the live page serves the shared card and linked-diagram styles.

These checks use disposable test databases and browser emulation. Physical iPhone and remote-network acceptance are outside this focused check.
