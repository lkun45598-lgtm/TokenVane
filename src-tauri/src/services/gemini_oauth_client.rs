//! Read the installed Gemini CLI's OAuth client configuration without executing it.
use std::path::Path;

pub(super) struct OAuthClient {
    pub client_id: String,
    pub client_secret: String,
}

fn quoted_assignment(source: &str, name: &str) -> Option<String> {
    for (offset, _) in source.match_indices(name) {
        if offset > 0 && source.as_bytes()[offset - 1].is_ascii_alphanumeric() {
            continue;
        }
        let tail = source[offset + name.len()..].trim_start();
        let Some(value) = tail.strip_prefix('=').map(str::trim_start) else {
            continue;
        };
        let quote = value.chars().next()?;
        if quote != '\'' && quote != '"' {
            continue;
        }
        let Some(end) = value[1..].find(quote) else {
            continue;
        };
        let literal = &value[1..end + 1];
        if !literal.is_empty()
            && !literal.contains(['\\', '\n', '\r'])
            && value[end + 2..].trim_start().starts_with(';')
        {
            return Some(literal.to_string());
        }
    }
    None
}

fn parse_client(source: &str) -> Option<OAuthClient> {
    Some(OAuthClient {
        client_id: quoted_assignment(source, "OAUTH_CLIENT_ID")?,
        client_secret: quoted_assignment(source, "OAUTH_CLIENT_SECRET")?,
    })
}

fn read_client(path: &Path) -> Option<OAuthClient> {
    if std::fs::metadata(path).ok()?.len() > 32 * 1024 * 1024 {
        return None;
    }
    parse_client(&std::fs::read_to_string(path).ok()?)
}

fn from_package(package: &Path) -> Option<OAuthClient> {
    for relative in [
        "node_modules/@google/gemini-cli-core/dist/src/code_assist/oauth2.js",
        "../gemini-cli-core/dist/src/code_assist/oauth2.js",
    ] {
        if let Some(client) = read_client(&package.join(relative)) {
            return Some(client);
        }
    }
    let mut bundles: Vec<_> = std::fs::read_dir(package.join("bundle"))
        .ok()?
        .flatten()
        .map(|entry| entry.path())
        .filter(|path| path.extension().is_some_and(|ext| ext == "js"))
        .collect();
    bundles.sort();
    bundles.iter().find_map(|path| read_client(path))
}

fn from_installation(launcher: &Path) -> Option<OAuthClient> {
    let canonical = std::fs::canonicalize(launcher).ok();
    for executable in std::iter::once(launcher).chain(canonical.as_deref()) {
        for parent in executable.ancestors().skip(1).take(5) {
            if parent.file_name().is_some_and(|name| name == "gemini-cli") {
                if let Some(client) = from_package(parent) {
                    return Some(client);
                }
            }
            for relative in [
                "node_modules/@google/gemini-cli",
                "lib/node_modules/@google/gemini-cli",
            ] {
                if let Some(client) = from_package(&parent.join(relative)) {
                    return Some(client);
                }
            }
            for relative in ["global", "tools/image/packages/@google/gemini-cli"] {
                let Ok(entries) = std::fs::read_dir(parent.join(relative)) else {
                    continue;
                };
                for version in entries.flatten().take(32) {
                    let package = version.path().join("node_modules/@google/gemini-cli");
                    if let Some(client) = from_package(&package) {
                        return Some(client);
                    }
                }
            }
        }
    }
    None
}

/// Never bundle a third party's OAuth client credentials in TokenVane.
/// An explicit pair overrides discovery; partial overrides are not mixed with CLI values.
pub(super) fn resolve(launcher: Option<&Path>) -> Option<OAuthClient> {
    let client_id = std::env::var("GEMINI_OAUTH_CLIENT_ID").ok();
    let client_secret = std::env::var("GEMINI_OAUTH_CLIENT_SECRET").ok();
    if client_id.is_some() || client_secret.is_some() {
        return Some(OAuthClient {
            client_id: client_id.filter(|value| !value.trim().is_empty())?,
            client_secret: client_secret.filter(|value| !value.trim().is_empty())?,
        });
    }
    from_installation(launcher?)
}

#[cfg(test)]
mod tokenvane_tests {
    use super::*;

    #[test]
    fn reads_both_source_and_bundled_declarations() {
        for source in [
            "const OAUTH_CLIENT_ID =\n 'test-client'; const OAUTH_CLIENT_SECRET = 'test-secret';",
            "var OAUTH_CLIENT_ID = \"test-client\";\nvar OAUTH_CLIENT_SECRET = \"test-secret\";",
        ] {
            let client = parse_client(source).expect("client pair");
            assert_eq!(client.client_id, "test-client");
            assert_eq!(client.client_secret, "test-secret");
        }
    }

    #[test]
    fn rejects_partial_or_computed_client_configuration() {
        for source in [
            "const OAUTH_CLIENT_ID = 'test-client';",
            "OAUTH_CLIENT_ID = process.env.CLIENT; OAUTH_CLIENT_SECRET = 'test-secret';",
            "OAUTH_CLIENT_ID_OTHER = 'wrong'; OAUTH_CLIENT_SECRET = 'test-secret';",
            "OAUTH_CLIENT_ID = ''; OAUTH_CLIENT_SECRET = 'test-secret';",
        ] {
            assert!(parse_client(source).is_none());
        }
    }

    #[test]
    fn finds_npm_bundle_without_executing_cli_or_reading_auth_files() {
        let root = std::env::temp_dir().join(format!("tokenvane-oauth-test-{}", std::process::id()));
        let bundle = root.join("node_modules/@google/gemini-cli/bundle");
        std::fs::create_dir_all(&bundle).unwrap();
        let launcher = root.join("gemini.cmd");
        std::fs::write(&launcher, "exit 99").unwrap();
        std::fs::write(bundle.join("chunk-test.js"), "var OAUTH_CLIENT_ID = 'test-client'; var OAUTH_CLIENT_SECRET = 'test-secret';").unwrap();
        let client = from_installation(&launcher);
        std::fs::remove_dir_all(&root).unwrap();
        assert_eq!(client.expect("installed bundle").client_id, "test-client");
        assert!(from_installation(&root.join("missing")).is_none());
    }

    #[test]
    fn finds_package_manager_global_installations_behind_regular_shims() {
        for (name, relative) in [
            ("pnpm", "global/5/node_modules/@google/gemini-cli"),
            ("volta", "tools/image/packages/@google/gemini-cli/1.2.3/node_modules/@google/gemini-cli"),
        ] {
            let root = std::env::temp_dir().join(format!("tokenvane-oauth-{name}-{}", std::process::id()));
            let bundle = root.join(relative).join("bundle");
            std::fs::create_dir_all(&bundle).unwrap();
            std::fs::create_dir_all(root.join("bin")).unwrap();
            let launcher = root.join("bin/gemini");
            std::fs::write(&launcher, "exit 99").unwrap();
            std::fs::write(bundle.join("chunk-test.js"), "var OAUTH_CLIENT_ID = 'test-client'; var OAUTH_CLIENT_SECRET = 'test-secret';").unwrap();
            let client = from_installation(&launcher);
            std::fs::remove_dir_all(&root).unwrap();
            assert!(client.is_some(), "{name} installation must be discoverable");
        }
    }
}
