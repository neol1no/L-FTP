//! Finds the folder under the mouse pointer when files are dropped outside the
//! window, so a download can go to an Explorer window or the Desktop.

use std::path::{Path, PathBuf};

/// The folder under the pointer, if it is an Explorer window or the Desktop.
#[cfg(windows)]
pub fn folder_under_cursor() -> Option<PathBuf> {
    native::folder_under_cursor()
}

#[cfg(not(windows))]
pub fn folder_under_cursor() -> Option<PathBuf> {
    None
}

/// Shell views such as This PC have no path, so only real folders pass.
fn existing_folder(path: &Path) -> Option<PathBuf> {
    (path.is_absolute() && path.is_dir()).then(|| path.to_path_buf())
}

#[cfg(windows)]
mod native {
    use std::path::PathBuf;

    use windows::core::{Interface, PCWSTR, PWSTR};
    use windows::Win32::Foundation::{HWND, POINT};
    use windows::Win32::System::Com::{
        CoCreateInstance, CoInitializeEx, CoTaskMemFree, CoUninitialize, CLSCTX_ALL,
        COINIT_APARTMENTTHREADED,
    };
    use windows::Win32::System::Variant::VARIANT;
    use windows::Win32::UI::Shell::{
        FOLDERID_Desktop, IShellWindows, IWebBrowser2, PathCreateFromUrlW, SHGetKnownFolderPath,
        ShellWindows, KF_FLAG_DEFAULT,
    };
    use windows::Win32::UI::WindowsAndMessaging::{
        GetAncestor, GetClassNameW, GetCursorPos, WindowFromPoint, GA_ROOT,
    };

    use super::existing_folder;

    const EXPLORER_CLASS: &str = "CabinetWClass";
    const DESKTOP_CLASSES: [&str; 2] = ["Progman", "WorkerW"];
    const PATH_CAPACITY: usize = 1024;

    pub fn folder_under_cursor() -> Option<PathBuf> {
        let window = window_under_cursor()?;
        let class = class_name(window);
        if DESKTOP_CLASSES.contains(&class.as_str()) {
            desktop_folder()
        } else if class == EXPLORER_CLASS {
            explorer_folder(window)
        } else {
            None
        }
    }

    fn window_under_cursor() -> Option<HWND> {
        let mut point = POINT::default();
        // SAFETY: plain Win32 calls with valid pointers; a null handle is checked.
        let top = unsafe {
            GetCursorPos(&mut point).ok()?;
            GetAncestor(WindowFromPoint(point), GA_ROOT)
        };
        (!top.is_invalid()).then_some(top)
    }

    fn class_name(window: HWND) -> String {
        let mut buffer = [0_u16; 256];
        let length = unsafe { GetClassNameW(window, &mut buffer) };
        String::from_utf16_lossy(&buffer[..usize::try_from(length).unwrap_or(0)])
    }

    fn desktop_folder() -> Option<PathBuf> {
        // SAFETY: the shell allocates the string, and it is freed once after copying.
        let text = unsafe {
            let raw = SHGetKnownFolderPath(&FOLDERID_Desktop, KF_FLAG_DEFAULT, None).ok()?;
            let text = raw.to_string().ok();
            CoTaskMemFree(Some(raw.as_ptr().cast()));
            text?
        };
        existing_folder(&PathBuf::from(text))
    }

    fn explorer_folder(window: HWND) -> Option<PathBuf> {
        let initialised = unsafe { CoInitializeEx(None, COINIT_APARTMENTTHREADED) }.is_ok();
        let folder = location_of(window);
        if initialised {
            unsafe { CoUninitialize() };
        }
        folder
    }

    /// Finds the open Explorer window with this handle and reads the folder it shows.
    fn location_of(window: HWND) -> Option<PathBuf> {
        // SAFETY: COM is initialised by the caller.
        let url = unsafe {
            let open: IShellWindows = CoCreateInstance(&ShellWindows, None, CLSCTX_ALL).ok()?;
            let mut found = None;
            for index in 0..open.Count().ok()? {
                let Ok(item) = open.Item(&VARIANT::from(index)) else {
                    continue;
                };
                let Ok(browser) = item.cast::<IWebBrowser2>() else {
                    continue;
                };
                if browser.HWND().ok()?.0 == window.0 as isize {
                    found = browser.LocationURL().ok();
                    break;
                }
            }
            found?.to_string()
        };
        existing_folder(&path_from_url(&url)?)
    }

    fn path_from_url(url: &str) -> Option<PathBuf> {
        let wide: Vec<u16> = url.encode_utf16().chain(std::iter::once(0)).collect();
        let mut buffer = [0_u16; PATH_CAPACITY];
        let mut length = u32::try_from(PATH_CAPACITY).ok()?;
        unsafe {
            PathCreateFromUrlW(
                PCWSTR(wide.as_ptr()),
                PWSTR(buffer.as_mut_ptr()),
                &mut length,
                0,
            )
            .ok()?;
        }
        let length = usize::try_from(length).ok()?.min(PATH_CAPACITY);
        Some(PathBuf::from(String::from_utf16_lossy(&buffer[..length])))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn accepts_an_existing_folder() {
        let folder = tempfile::tempdir().expect("tempdir");
        assert_eq!(
            existing_folder(folder.path()),
            Some(folder.path().to_path_buf())
        );
    }

    #[test]
    fn rejects_missing_and_relative_paths() {
        assert_eq!(existing_folder(Path::new("relative")), None);
        assert_eq!(existing_folder(Path::new("")), None);
        assert_eq!(existing_folder(Path::new(r"C:\no\such\folder\12345")), None);
    }

    #[test]
    fn rejects_a_file() {
        let folder = tempfile::tempdir().expect("tempdir");
        let file = folder.path().join("a.txt");
        std::fs::write(&file, b"x").expect("write");
        assert_eq!(existing_folder(&file), None);
    }

    #[cfg(windows)]
    #[test]
    fn any_folder_found_under_the_pointer_exists() {
        if let Some(folder) = folder_under_cursor() {
            println!("under the pointer: {}", folder.display());
            assert!(folder.is_dir());
        }
    }
}
