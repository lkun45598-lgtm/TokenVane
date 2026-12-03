# TokenVane 8 integration

Base: CC Switch 4.0.46, revision 5637b12ec3161be8c61927b29ecec1a44f76cd2d.
Original project: ../codex-usage-desktop, revision 1d8bb5b.

## Build

Install Node dependencies with `pnpm install --frozen-lockfile`.
Run `pnpm typecheck` and `pnpm exec vitest run src/tokenvane/lib`.
Build the frontend with `pnpm run build:renderer` and the native application with
`pnpm tauri build --no-bundle` using the platform's supported Rust/C++ toolchain.
The local GNU build helper is ../.tools/build-tokenvane-next.ps1.
The verified local Windows release uses `CARGO_PROFILE_RELEASE_LTO=false` and
`CARGO_PROFILE_RELEASE_CODEGEN_UNITS=256` to limit linking and code generation
memory. It retains the release profile's `opt-level=s` and symbol stripping.

## Native regression

Build frontend resources with `pnpm run build:renderer --mode e2e --outDir ../dist-e2e`,
then compile native features `e2e,tauri/custom-protocol` with frontendDist set to
`../dist-e2e`. Run `pnpm exec wdio run e2e/wdio.conf.ts`.
The fixture uses CC_SWITCH_TEST_HOME and CODEX_USAGE_TEST_DATA_DIR, a local mock
upstream and isolated client configuration. Artifacts are saved in artifacts/.

## Data and capabilities

The application-owned configuration is ~/.tokenvane; the Tauri identifier is
com.tokenvane.desktop. Usage metadata is copied once from the original TokenVane
data directory; existing destination files and original files are preserved.
Automatic server synchronization defaults to off in the new application.
CC Switch data files and its registered URI handler are not reused.

Cross-device analytics retain TokenVane's original deduplication and model-rate
definitions. The separate Requests & performance page retains CC Switch's proxy
request and session-log analysis. These two totals are not added together.

Upstream self-update is disabled: upstream installers do not include this fork's
analytics. CC Switch's MIT license and TokenVane's notices are distributed together.

## 8.0.0 release verification, 2026-12-03

- Node.js 22, pnpm 10.12.3 and Rust 1.95 are used by the release workflows.
- Complete application and E2E TypeScript checks and 120 focused frontend tests pass.
- The final Windows EXE passes native account import/switch/restart tests,
  workbench navigation and scope checks, light/dark themes, all 18 client logos,
  shortcut icons and keyboard navigation. ZIP CRC, PE architecture and SHA-256
  are checked against the exact executable used by those tests.
- Each Mac architecture passes 16 scoped native tests and five embedded Tauri
  UI scenarios: usage/filtering, persisted themes, real local proxy forwarding
  and restoration, MCP/Skill writes, and native Codex login switching.
- Final Mac distribution checks verify bundle identity, CPU architecture,
  license resources, ad-hoc signature, DMG integrity and application startup
  using isolated application storage. These packages are not notarized.
- Native fixtures use synthetic accounts and local mock services. They do not
  establish online authentication compatibility with every real provider.
- macOS build and verification evidence:
  https://github.com/lkun45598-lgtm/TokenVane/actions/runs/47052868077

Original saved Codex accounts are merged once at startup. Existing managed credentials are preserved, with identity deduplication by workspace and JWT subject. The accounts page exposes native login switching separately from proxy defaults. Current local file-based sign-ins are preserved before replacement; unsupported backends stop the switch.

## Daily activity

`src/tokenvane/lib/daily-activity.test.ts` covers calendar alignment and leap
years, daily aggregation after deduplication and scope filters, partial pricing,
annual peaks, streaks across New Year, invalid/future dates and empty records.
Run `pnpm exec vitest run src/tokenvane/lib` for all 31 focused analytics checks.
The calendar shares the overview's device/client/project/model scope. It uses a
separate full-year range; clicking a day sets the overview's natural-day range.
Current streak includes today when active, otherwise ends yesterday, and may
span years. Longest streak and the other summaries use the selected year.

Local native WebView smoke evidence is saved as
`artifacts/heatmap-release-verification.json` and
`artifacts/heatmap-real-release-verification.json`. A report with `bridge: true`
checks the new renderer on the existing native backend during development;
delivery checks require `bridge: false` against the actual packaged executable.

## macOS 8 release validation

`.github/workflows/tokenvane-macos.yml` builds Apple Silicon and Intel separately. It runs complete frontend/E2E type checks, focused usage/account tests, native account/metadata tests and five embedded Tauri UI scenarios. The final packaged app is launched with an isolated home; its bundle identity, architecture, resources and ad-hoc signature are checked. DMG and ZIP assets carry SHA-256 checksums. These packages are not notarized.

`e2e/wdio.conf.ts` accepts `TOKENVANE_E2E_BINARY`. Optional Tauri mock tests currently require `python3 scripts/prepare-native-tests.py` after `cargo fetch --locked`, to fill two default fields missing from Tauri 2.10.3's mock constructor when used with tauri-utils 2.11. Production runtime code is unchanged by that preparation.
