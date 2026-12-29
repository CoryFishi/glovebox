//! What only Windows can do: its dialogs, its programs, its Recycle Bin.

pub use crate::radio::Radio;

use std::{
    net::IpAddr,
    os::windows::ffi::OsStrExt,
    path::{Path, PathBuf},
    thread,
};
use tauri::Window;
use windows::{
    Win32::{
        Foundation::{E_ABORT, ERROR_CANCELLED},
        System::Com::{CLSCTX_ALL, COINIT_APARTMENTTHREADED, CoCreateInstance, CoInitializeEx, CoTaskMemFree, CoUninitialize},
        UI::{
            Controls::{TASKDIALOG_BUTTON, TASKDIALOGCONFIG, TASKDIALOGCONFIG_0, TD_INFORMATION_ICON, TDF_ALLOW_DIALOG_CANCELLATION, TaskDialogIndirect},
            Shell::{
                ASSOCF_IS_PROTOCOL, ASSOCSTR_FRIENDLYAPPNAME, AssocQueryStringW, Common::COMDLG_FILTERSPEC, FOF_NO_UI, FOFX_EARLYFAILURE, FOFX_RECYCLEONDELETE,
                FOS_DONTADDTORECENT, FOS_FORCEFILESYSTEM, FOS_OVERWRITEPROMPT, FOS_PICKFOLDERS, FileOpenDialog, FileOperation, FileSaveDialog, IFileDialog,
                IFileOperation, IFileOperationProgressSink, IFileOperationProgressSink_Impl, IShellItem, SHCreateItemFromParsingName, SIGDN_FILESYSPATH,
                ShellExecuteW, TSF_DELETE_RECYCLE_IF_POSSIBLE,
            },
            WindowsAndMessaging::{IDCANCEL, SW_SHOWNORMAL},
        },
    },
    core::{HRESULT, HSTRING, PCWSTR, PWSTR, Ref, implement, w},
};

/// Everywhere in the home network.
pub const fn phone_host() -> Option<IpAddr> {
    None
}

/// In Explorer, or in the program Windows has for such a file.
pub fn open_path(path: &Path) -> Result<(), String> {
    execute(&wide(path)).map_err(|code| match code {
        2 | 3 => "The file isn’t there any more.".into(),
        31 => "Windows has no program for this file.".into(),
        _ => format!("Windows couldn’t open it ({code})."),
    })
}

/// In the owner's browser, or in the program such an address belongs to.
pub fn open_address(address: &str) -> Result<(), isize> {
    execute(&wide(Path::new(address)))
}

/// The code of what went wrong is 32 or less.
fn execute(what: &[u16]) -> Result<(), isize> {
    // A registered program may use a shell extension to open it.
    let _apartment = Apartment::enter();
    // SAFETY: Both texts end with a zero.
    let code = unsafe { ShellExecuteW(None, w!("open"), PCWSTR(what.as_ptr()), None, None, SW_SHOWNORMAL) }.0 as isize;
    if code > 32 { Ok(()) } else { Err(code) }
}

fn wide(path: &Path) -> Vec<u16> {
    path.as_os_str().encode_wide().chain([0]).collect()
}

/// Whether a program on this computer takes the questions for Claude Code.
pub fn has_claude() -> bool {
    let (mut name, mut length) = ([0; 512], 512);
    // SAFETY: `length` says how much fits in.
    let found = unsafe { AssocQueryStringW(ASSOCF_IS_PROTOCOL, ASSOCSTR_FRIENDLYAPPNAME, w!("claude-cli"), None, Some(PWSTR(name.as_mut_ptr())), &mut length) };
    found.is_ok() && length > 1
}

/// Where to keep the cars from now on. `None` if it was closed without a choice.
pub fn choose_folder(window: &Window, now: &Path) -> Result<Option<PathBuf>, String> {
    choose(window, &FileOpenDialog, |dialog| {
        // SAFETY: It belongs to this thread, as all dialogs here.
        unsafe {
            dialog.SetOptions(FOS_PICKFOLDERS | FOS_FORCEFILESYSTEM | FOS_DONTADDTORECENT)?;
            dialog.SetTitle(w!("Where to keep your cars"))?;
            dialog.SetOkButtonLabel(w!("Use this folder"))?;
            // It can be gone.
            if let Ok(now) = item(now) {
                dialog.SetFolder(&now)?;
            }
            Ok(())
        }
    })
}

/// Where to save a copy of everything.
pub fn choose_copy(window: &Window, name: &str) -> Result<Option<PathBuf>, String> {
    let ending = HSTRING::from(Path::new(name).extension().unwrap_or_default());
    let pattern = HSTRING::from(format!("*.{ending}"));
    choose(window, &FileSaveDialog, |dialog| {
        // SAFETY: As above. The texts live until it is closed.
        unsafe {
            dialog.SetOptions(FOS_OVERWRITEPROMPT | FOS_FORCEFILESYSTEM)?;
            dialog.SetTitle(w!("Save a copy"))?;
            dialog.SetFileName(&HSTRING::from(name))?;
            dialog.SetDefaultExtension(&ending)?;
            dialog.SetFileTypes(&[COMDLG_FILTERSPEC { pszName: w!("Glovebox copy"), pszSpec: PCWSTR(pattern.as_ptr()) }])
        }
    })
}

fn choose(
    window: &Window,
    kind: &windows::core::GUID,
    prepare: impl FnOnce(&IFileDialog) -> windows::core::Result<()> + Send,
) -> Result<Option<PathBuf>, String> {
    const FAILED: &str = "Windows couldn’t show the file picker. Close Glovebox and try again.";
    let owner = window.hwnd().map_err(|_| FAILED)?.0 as isize;
    // The shared worker may already belong to a different COM apartment.
    let show = move || -> windows::core::Result<PathBuf> {
        let _apartment = Apartment::enter()?;
        // SAFETY: The dialog stays on this thread. Windows borrows the owner handle and gives us the path to free.
        unsafe {
            let dialog: IFileDialog = CoCreateInstance(kind, None, CLSCTX_ALL)?;
            prepare(&dialog)?;
            dialog.Show(Some(windows::Win32::Foundation::HWND(owner as _)))?;
            let path = dialog.GetResult()?.GetDisplayName(SIGDN_FILESYSPATH)?;
            let chosen = path.to_string().map(PathBuf::from);
            CoTaskMemFree(Some(path.0.cast()));
            Ok(chosen?)
        }
    };
    match thread::scope(|scope| scope.spawn(show).join()) {
        Ok(Ok(path)) => Ok(Some(path)),
        Ok(Err(error)) if error.code() == HRESULT::from_win32(ERROR_CANCELLED.0) => Ok(None),
        _ => Err(FAILED.into()),
    }
}

/// Dialogs and the Recycle Bin want a thread that belongs to them.
struct Apartment;
impl Apartment {
    fn enter() -> windows::core::Result<Self> {
        // SAFETY: It is left again when this is dropped, in the same thread.
        unsafe { CoInitializeEx(None, COINIT_APARTMENTTHREADED) }.ok()?;
        Ok(Self)
    }
}
impl Drop for Apartment {
    fn drop(&mut self) {
        // SAFETY: `enter` was in this thread.
        unsafe { CoUninitialize() }
    }
}

fn item(path: &Path) -> windows::core::Result<IShellItem> {
    // SAFETY: The path ends with a zero.
    unsafe { SHCreateItemFromParsingName(PCWSTR(wide(path).as_ptr()), None) }
}

/// Puts it into the Recycle Bin. If this drive has none, it stays where it is.
pub fn to_bin(path: &Path) -> Result<(), String> {
    // SAFETY: Everything in here belongs to this thread.
    let in_bin = || unsafe {
        let _apartment = Apartment::enter()?;
        let operation: IFileOperation = CoCreateInstance(&FileOperation, None, CLSCTX_ALL)?;
        operation.SetOperationFlags(FOF_NO_UI | FOFX_EARLYFAILURE | FOFX_RECYCLEONDELETE)?;
        let only: IFileOperationProgressSink = OnlyToBin.into();
        operation.DeleteItem(&item(path)?, &only)?;
        operation.PerformOperations()?;
        if operation.GetAnyOperationsAborted()?.as_bool() { Err(E_ABORT.into()) } else { Ok(()) }
    };
    thread::scope(|scope| scope.spawn(in_bin).join()).map_err(|_| String::new())?.map_err(|error: windows::core::Error| error.to_string())
}

#[test]
fn failed_apartment_entry_does_not_leave_somebody_elses_apartment() {
    use windows::Win32::System::Com::COINIT_MULTITHREADED;
    thread::spawn(|| {
        // SAFETY: This fresh thread owns one successful initialization, balanced below.
        unsafe { CoInitializeEx(None, COINIT_MULTITHREADED) }.ok().unwrap();
        assert!(Apartment::enter().is_err());
        assert!(Apartment::enter().is_err());
        unsafe { CoUninitialize() };
    })
    .join()
    .unwrap();
}

/// Windows deletes for good what doesn't fit into the bin. This says no to that.
#[implement(IFileOperationProgressSink)]
struct OnlyToBin;
#[allow(non_snake_case)]
impl IFileOperationProgressSink_Impl for OnlyToBin_Impl {
    fn PreDeleteItem(&self, flags: u32, _: Ref<IShellItem>) -> windows::core::Result<()> {
        if flags & TSF_DELETE_RECYCLE_IF_POSSIBLE.0 as u32 == 0 { Err(E_ABORT.into()) } else { Ok(()) }
    }
    fn StartOperations(&self) -> windows::core::Result<()> {
        Ok(())
    }
    fn FinishOperations(&self, _: HRESULT) -> windows::core::Result<()> {
        Ok(())
    }
    fn PreRenameItem(&self, _: u32, _: Ref<IShellItem>, _: &PCWSTR) -> windows::core::Result<()> {
        Ok(())
    }
    fn PostRenameItem(&self, _: u32, _: Ref<IShellItem>, _: &PCWSTR, _: HRESULT, _: Ref<IShellItem>) -> windows::core::Result<()> {
        Ok(())
    }
    fn PreMoveItem(&self, _: u32, _: Ref<IShellItem>, _: Ref<IShellItem>, _: &PCWSTR) -> windows::core::Result<()> {
        Ok(())
    }
    fn PostMoveItem(&self, _: u32, _: Ref<IShellItem>, _: Ref<IShellItem>, _: &PCWSTR, _: HRESULT, _: Ref<IShellItem>) -> windows::core::Result<()> {
        Ok(())
    }
    fn PreCopyItem(&self, _: u32, _: Ref<IShellItem>, _: Ref<IShellItem>, _: &PCWSTR) -> windows::core::Result<()> {
        Ok(())
    }
    fn PostCopyItem(&self, _: u32, _: Ref<IShellItem>, _: Ref<IShellItem>, _: &PCWSTR, _: HRESULT, _: Ref<IShellItem>) -> windows::core::Result<()> {
        Ok(())
    }
    fn PostDeleteItem(&self, _: u32, _: Ref<IShellItem>, _: HRESULT, _: Ref<IShellItem>) -> windows::core::Result<()> {
        Ok(())
    }
    fn PreNewItem(&self, _: u32, _: Ref<IShellItem>, _: &PCWSTR) -> windows::core::Result<()> {
        Ok(())
    }
    fn PostNewItem(&self, _: u32, _: Ref<IShellItem>, _: &PCWSTR, _: &PCWSTR, _: u32, _: HRESULT, _: Ref<IShellItem>) -> windows::core::Result<()> {
        Ok(())
    }
    fn UpdateProgress(&self, _: u32, _: u32) -> windows::core::Result<()> {
        Ok(())
    }
    fn ResetTimer(&self) -> windows::core::Result<()> {
        Ok(())
    }
    fn PauseTimer(&self) -> windows::core::Result<()> {
        Ok(())
    }
    fn ResumeTimer(&self) -> windows::core::Result<()> {
        Ok(())
    }
}

/// A question in a small window of its own. Whether the owner pressed the first button.
pub fn ask_owner(message: &str, detail: &str, yes: &str, no: &str) -> bool {
    const YES: i32 = 100;
    let texts = [message, detail, yes, no].map(HSTRING::from);
    let [message, detail, yes, no] = texts.each_ref().map(|text| PCWSTR(text.as_ptr()));
    let buttons = [TASKDIALOG_BUTTON { nButtonID: YES, pszButtonText: yes }, TASKDIALOG_BUTTON { nButtonID: IDCANCEL.0, pszButtonText: no }];
    let dialog = TASKDIALOGCONFIG {
        cbSize: size_of::<TASKDIALOGCONFIG>() as u32,
        dwFlags: TDF_ALLOW_DIALOG_CANCELLATION,
        pszWindowTitle: w!("Glovebox"),
        Anonymous1: TASKDIALOGCONFIG_0 { pszMainIcon: TD_INFORMATION_ICON },
        pszMainInstruction: message,
        pszContent: detail,
        cButtons: buttons.len() as u32,
        pButtons: buttons.as_ptr(),
        ..Default::default()
    };
    let mut pressed = 0;
    // SAFETY: All texts and buttons live until it is closed.
    unsafe { TaskDialogIndirect(&dialog, Some(&mut pressed), None, None) }.is_ok() && pressed == YES
}
