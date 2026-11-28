use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use ftp_client_lib::terminal::Terminal;

struct Running {
    terminal: Terminal,
    output: Arc<Mutex<Vec<u8>>>,
    exited: Arc<Mutex<bool>>,
}

fn start(folder: &std::path::Path) -> Running {
    let output = Arc::new(Mutex::new(Vec::new()));
    let exited = Arc::new(Mutex::new(false));
    let sink = Arc::clone(&output);
    let flag = Arc::clone(&exited);
    let terminal = Terminal::start(
        folder,
        100,
        30,
        move |bytes| sink.lock().expect("lock").extend(bytes),
        move || *flag.lock().expect("lock") = true,
    )
    .expect("terminal");
    Running {
        terminal,
        output,
        exited,
    }
}

/// Windows' pseudo-console asks where the cursor is before it shows anything
/// and waits for the terminal emulator to answer. xterm.js does that in the
/// app, so the tests answer here.
fn wait_for_text(running: &mut Running, wanted: &str) -> String {
    const CURSOR_QUERY: &str = "\u{1b}[6n";
    const CURSOR_REPLY: &[u8] = b"\x1b[1;1R";
    let deadline = Instant::now() + Duration::from_secs(30);
    let mut answered = 0;
    loop {
        let text = String::from_utf8_lossy(&running.output.lock().expect("lock")).into_owned();
        let asked = text.matches(CURSOR_QUERY).count();
        while answered < asked {
            running.terminal.write(CURSOR_REPLY).expect("answer");
            answered += 1;
        }
        if text.contains(wanted) {
            return text;
        }
        assert!(
            Instant::now() < deadline,
            "never saw {wanted:?}; output so far: {text:?}"
        );
        std::thread::sleep(Duration::from_millis(50));
    }
}

#[test]
fn runs_commands_in_the_chosen_folder() {
    let folder = tempfile::tempdir().expect("tempdir");
    std::fs::write(folder.path().join("marker-file.txt"), b"x").expect("write");
    let mut running = start(folder.path());

    running
        .terminal
        .write(b"Get-ChildItem | ForEach-Object { 'seen:' + $_.Name }\r")
        .expect("write");

    wait_for_text(&mut running, "seen:marker-file.txt");
    running.terminal.kill();
}

#[test]
fn interactive_programs_receive_typed_input() {
    let folder = tempfile::tempdir().expect("tempdir");
    let mut running = start(folder.path());

    running
        .terminal
        .write(b"$answer = Read-Host 'name'; 'hello-' + $answer\r")
        .expect("write");
    wait_for_text(&mut running, "name: ");
    running.terminal.write(b"ferris\r").expect("write");

    wait_for_text(&mut running, "hello-ferris");
    running.terminal.kill();
}

#[test]
fn resizing_does_not_disturb_the_shell() {
    let folder = tempfile::tempdir().expect("tempdir");
    let mut running = start(folder.path());

    running.terminal.resize(120, 40).expect("resize");
    running
        .terminal
        .write(b"'width:' + $Host.UI.RawUI.WindowSize.Width\r")
        .expect("write");

    wait_for_text(&mut running, "width:120");
    running.terminal.kill();
}

#[test]
fn killing_the_terminal_ends_the_shell() {
    let folder = tempfile::tempdir().expect("tempdir");
    let mut running = start(folder.path());
    wait_for_text(&mut running, "PS ");

    running.terminal.kill();

    let deadline = Instant::now() + Duration::from_secs(10);
    while !*running.exited.lock().expect("lock") {
        assert!(Instant::now() < deadline, "shell did not end");
        std::thread::sleep(Duration::from_millis(50));
    }
}

#[test]
fn refuses_to_start_in_a_folder_that_does_not_exist() {
    let missing = std::path::Path::new("C:/definitely/not/here");
    let result = Terminal::start(missing, 80, 24, |_| {}, || {});
    assert!(result.is_err());
}
