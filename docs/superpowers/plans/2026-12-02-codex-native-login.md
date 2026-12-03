# Restore native Codex account switching

Request: restore the old account-row action that changes Codex's actual ChatGPT sign-in. Base: `b477088`.

Implementation: keep one managed OAuth account list for quotas, proxy bindings and native sign-in. Add a separate native status query, current-account badge and switch action. Match native identity by workspace plus JWT subject; proxy default is not the native current account.

Native publication uses the existing app/mode transaction engine, Codex auth sidecar locks, an expected-state fingerprint, complete managed token bundles and a lease holding the target account's refresh/lifecycle guards. Publish auth and ownership marker together. Rebind the active official provider through recoverable pending metadata so startup cannot restore the old account. Preserve model/MCP configuration. Reject unsupported credential backends, forced login/workspace policies, unreadable files and stale contexts.

Legacy import runs once at startup, as explicitly authorized by the user, and remains available as an accounts-page retry action. Test homes resolve only their isolated legacy fixture. Merge the old five-account store without changing it or replacing newer managed credentials. Deduplicate by workspace and user identity. The import marker lives in the same atomic store as the account list and survives deletion/logout, preventing removed accounts from being resurrected. Save the store using per-user file permissions and atomic replacement. No sign-in switch is performed during migration or startup. If the current native ChatGPT login is not already managed, save it first before replacing it; unsupported current credentials stop the switch.

Validation: first reproduce the missing row action with a failing UI regression; run the account-group and navigation suites plus full app/E2E TypeScript checks. Native tests cover real file content, unchanged config, binding update, stale-context rejection, workspace/backend rejection, identity matching, refresh leases and non-destructive import. Run a production EXE with isolated synthetic credentials; verify switch A→B and restart, current badge, import and repeat-import behavior, failure paths, and unchanged real credential/legacy hashes. Package a new release and update the existing latest shortcut.

Limit: direct native switching initially supports local file-based Codex credentials. Keyring, ephemeral and WSL configurations produce an explicit unsupported message; they are not silently converted. Existing provider and proxy controls remain available.
