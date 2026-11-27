use ftp_client_lib::ftp::listing::{parse_listing, ListFormat};

const FIXTURE: &str = include_str!("fixtures/malicious_mlsd.txt");

#[test]
fn only_safe_names_survive_a_hostile_listing() {
    let lines: Vec<String> = FIXTURE.lines().map(ToString::to_string).collect();
    let listing = parse_listing(&lines, ListFormat::Mlsd);

    let names: Vec<&str> = listing.entries.iter().map(|e| e.name.as_str()).collect();
    assert_eq!(names, ["bell", "legit file.txt", "legit-folder"]);
    assert_eq!(listing.skipped, lines.len() - names.len());
}

#[test]
fn control_characters_in_a_name_are_rejected() {
    let lines = vec![
        "type=file;size=1; line\r\nDELE secret".to_string(),
        "type=file;size=1; esc\u{1b}[2Jname".to_string(),
        "type=file;size=1; nul\0name".to_string(),
    ];
    let listing = parse_listing(&lines, ListFormat::Mlsd);
    assert!(listing.entries.is_empty());
}
