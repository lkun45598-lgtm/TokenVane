# Home shortcut icon redesign

User request: redesign only the three icons below the home trend and quota panels.

Design call: use bespoke SVG duotone pictograms. Daily activity becomes a calendar with heatmap cells; sources becomes connected source nodes; project/model details becomes grouped data tiles. Remove the pale rounded background tile. Use the existing usage accent, one 32-unit canvas and 36px icon slot. Keep labels and navigation unchanged.

Alternatives considered: heavier outline icons would still resemble the rejected set; three unrelated colors would compete with quota states. Duotone keeps a consistent visual family while making each silhouette distinct. The optional style question remains open to correction; the user has already authorized this limited redesign.

Implementation (inline, existing isolated integration branch):

1. Add `HomeShortcutIcon` in `src/tokenvane/components/home-shortcut-icon.tsx`, with `kind: activity | sources | details`; SVG is decorative and cannot add an accessible name to its button.
2. Replace the three shortcut icon children in `HomePage.tsx`; retain `Database` for the separate empty-state guide. Remove only the obsolete icon imports. Adjust the existing icon CSS rule in `workspace.css`.
3. Run the existing home tests, complete application/E2E typecheck and production renderer build. No new tests for static SVG path geometry.
4. Inspect the actual components in native WebView in light/dark themes, then embed the final assets in a release EXE and verify all three shortcut destinations and existing brand icons. Package into a new directory, preserve previous versions, and update the previously created latest shortcut to the verified new EXE.

Review focus: small-size legibility, light/dark contrast, unchanged accessible button names and destinations, no external assets or duplicate SVG IDs, delivered binary matches verified binary.
