//! Guards the settings that keep the window narrow: few permissions, a strict
//! content security policy, and no plugins that reach the system or network.

use std::path::PathBuf;

fn manifest_path(relative: &str) -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join(relative)
}

fn read_json(relative: &str) -> serde_json::Value {
    let text = std::fs::read_to_string(manifest_path(relative)).expect("read file");
    serde_json::from_str(&text).expect("valid json")
}

#[test]
fn the_window_only_gets_the_core_permissions() {
    let capability = read_json("capabilities/default.json");
    assert_eq!(
        capability["permissions"],
        serde_json::json!(["core:default"])
    );
    assert_eq!(capability["windows"], serde_json::json!(["main"]));
}

#[test]
fn only_one_capability_file_exists() {
    let files: Vec<_> = std::fs::read_dir(manifest_path("capabilities"))
        .expect("capabilities folder")
        .filter_map(Result::ok)
        .collect();
    assert_eq!(files.len(), 1);
}

#[test]
fn the_content_security_policy_is_strict() {
    let config = read_json("tauri.conf.json");
    let policy = config["app"]["security"]["csp"]
        .as_str()
        .expect("a CSP is configured");

    assert!(policy.contains("default-src 'self'"));
    assert!(!policy.contains("unsafe-eval"));
    assert!(!policy.contains('*'));
    assert!(!policy.contains("script-src 'unsafe-inline'"));
    for source in policy.split_whitespace() {
        let remote = source.starts_with("http://") || source.starts_with("https://");
        assert!(
            !remote || source == "http://ipc.localhost",
            "unexpected remote source {source}"
        );
    }
}

#[test]
fn no_plugin_gives_the_page_files_shell_or_network_access() {
    let manifest = std::fs::read_to_string(manifest_path("Cargo.toml")).expect("Cargo.toml");
    for forbidden in [
        "tauri-plugin-shell",
        "tauri-plugin-fs",
        "tauri-plugin-http",
        "tauri-plugin-opener",
        "tauri-plugin-process",
    ] {
        assert!(!manifest.contains(forbidden), "{forbidden} is a dependency");
    }
}

#[test]
fn nothing_reports_usage_back() {
    let manifest = std::fs::read_to_string(manifest_path("Cargo.toml")).expect("Cargo.toml");
    for telemetry in ["sentry", "analytics", "telemetry", "posthog", "mixpanel"] {
        assert!(!manifest.contains(telemetry), "{telemetry} is a dependency");
    }
}

#[test]
fn certificate_checking_is_not_switched_off() {
    let source = std::fs::read_to_string(manifest_path("src/ftp/tls.rs")).expect("tls.rs");
    assert!(source.contains("WebPkiServerVerifier"));
    assert!(!source.contains("NoCertificateVerification"));
    assert!(!source.contains("danger_accept_invalid"));
}

#[test]
fn updates_come_only_from_signed_releases_of_this_repository() {
    let config = read_json("tauri.conf.json");
    let updater = &config["plugins"]["updater"];

    let public_key = updater["pubkey"].as_str().expect("a public key");
    assert!(public_key.len() > 40, "the updater needs a signature key");

    let endpoints = updater["endpoints"].as_array().expect("endpoints");
    assert!(!endpoints.is_empty());
    for endpoint in endpoints {
        let url = endpoint.as_str().expect("a string");
        assert!(
            url.starts_with("https://github.com/neol1no/L-FTP/releases/"),
            "unexpected update source {url}"
        );
    }
    assert_eq!(config["bundle"]["createUpdaterArtifacts"], true);
}

#[test]
fn the_window_cannot_call_the_updater_plugin_directly() {
    // The app checks for and installs updates through its own commands, so the
    // page needs no updater permission.
    let capability = read_json("capabilities/default.json");
    let permissions = capability["permissions"].as_array().expect("permissions");
    assert!(permissions
        .iter()
        .all(|permission| !permission.as_str().unwrap_or("").starts_with("updater:")));
}
