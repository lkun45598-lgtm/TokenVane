# Desktop dashboard UI

The dashboard uses a quiet analytics layout with a blue accent, neutral surfaces, and clear numeric hierarchy. Labels remain localized through i18next. Data calculation, account switching, exports, and native commands keep the existing implementation.

## Structure

- A compact status header carries sync state and the rescan action.
- The overview heading carries the date range and export menu.
- Four separate cards show estimated cost, total tokens, daily average, and cache hit rate. Estimated cost has a solid blue surface and is explicitly labelled as an estimate.
- The trend chart and cost-driver ranking use separate panels. The chart keeps its cost/quota modes, interactive legends, tooltips, and fullscreen control.
- Account and credit information sits in a separate compact row.
- Live quota controls remain in the collapsible, resizable sidebar.

## Color

Light: background `#F5F7FA`, surface `#FFFFFF`, text `#1B2638`, secondary text `#6D7A8E`, border `#E2E8F0`, primary `#4160E0`.

Dark: background `#0E131D`, surface `#151C29`, sidebar `#111824`, text `#E7EDF7`, secondary text `#94A3B8`, border `#2B374B`, primary `#8BA3FF`.

The featured cost card uses `#263D89` with light text in both themes. Green, amber, and red retain their status meanings. Chart series retain separate colors so inputs, cached inputs, outputs, and estimated cost can be distinguished.

## Typography and spacing

Use local Segoe UI Variable / Segoe UI, with Microsoft YaHei UI for Chinese. Code and tabular values use Cascadia Code / Consolas. Do not load fonts over the network.

Use 4px spacing increments, 16–20px panel gaps, 20–22px panel padding, and 10–12px panel corners. Key values use tabular numerals and 30–34px type. Labels remain 11–14px. Static panels stay stationary on hover; buttons and navigation communicate state through color and borders.

## Responsive behavior and accessibility

Layouts depend on the available content width, accounting for sidebar resizing. Key metrics use four columns at content widths of at least 768px, and two columns below that. The chart and ranking sit side by side at content widths of at least 900px; narrower content stacks the panels.

Preserve keyboard navigation, visible focus rings, native tooltips, and reduced-motion behavior. Both themes follow the system preference. Confirm the native UI at 1100, 1280, and 1440px window widths; screenshots and isolated fixture data belong in ignored directories.

## Native visual verification

`wdio.ui.conf.ts` runs `e2e/dashboard-ui.spec.ts` against a prebuilt GNU Windows test binary. It isolates Codex logs and cache in `.ui-e2e/`, uses the real Rust scanner for usage, supplies only remote quota values as fixtures, and writes screenshots to `docs/design/`. The delivered application must be built without the `e2e` feature and without the frontend `e2e` mode.
