//! What Tauri leaves to Windows itself: where a window was, its keys and its menu.

use crate::answers::App;
use serde_json::Value;
use std::mem::size_of;
use tauri::{Manager, WebviewWindow};
use webview2_com::{
    AcceleratorKeyPressedEventHandler, ContextMenuRequestedEventHandler,
    Microsoft::Web::WebView2::Win32::{
        COREWEBVIEW2_KEY_EVENT_KIND, COREWEBVIEW2_KEY_EVENT_KIND_KEY_DOWN, COREWEBVIEW2_PROCESS_FAILED_KIND,
        COREWEBVIEW2_PROCESS_FAILED_KIND_BROWSER_PROCESS_EXITED, COREWEBVIEW2_PROCESS_FAILED_KIND_RENDER_PROCESS_EXITED, ICoreWebView2_11,
        ICoreWebView2AcceleratorKeyPressedEventArgs2,
    },
    ProcessFailedEventHandler, take_pwstr,
};
use windows::{
    Win32::{
        Foundation::RECT,
        UI::{
            Input::KeyboardAndMouse::{GetKeyState, VK_0, VK_ADD, VK_CONTROL, VK_F11, VK_NUMPAD0, VK_OEM_MINUS, VK_OEM_PLUS, VK_SUBTRACT},
            WindowsAndMessaging::{GetWindowPlacement, SW_MAXIMIZE, SW_SHOWMAXIMIZED, SW_SHOWNORMAL, SetWindowPlacement, WINDOWPLACEMENT},
        },
    },
    core::{Interface, PWSTR},
};

/// The only shortcuts that belong to the window. Reloading isn't among them, because it would break off a check-up.
fn is_zoom(key: u32) -> bool {
    [VK_OEM_PLUS, VK_ADD, VK_OEM_MINUS, VK_SUBTRACT, VK_0, VK_NUMPAD0].iter().any(|one| u32::from(one.0) == key) && is_down(VK_CONTROL.0)
}
fn is_down(key: u16) -> bool {
    // SAFETY: It only reads the state of a key.
    unsafe { GetKeyState(key.into()) < 0 }
}

/// What somebody can do in a menu of the right mouse button: everything else is for web pages.
const MENU: [&str; 3] = ["cut", "copy", "paste"];

/// While the window is minimized the page draws nothing, as in a browser.
pub fn rest(window: &WebviewWindow, is_minimized: bool) {
    let _ = window.with_webview(move |webview| {
        // SAFETY: It runs in the thread the window belongs to.
        let _ = unsafe { webview.controller().SetIsVisible(!is_minimized) };
    });
}

pub fn set_up(window: &WebviewWindow) -> tauri::Result<()> {
    let (owner, app) = (window.clone(), window.app_handle().clone());
    let main = window.label() == crate::window::MAIN;
    window.with_webview(move |webview| {
        let controller = webview.controller();
        let mut token = 0;
        // SAFETY: All of it runs in the thread the window belongs to, and `with_webview` keeps it alive.
        let done = unsafe {
            (|| -> windows::core::Result<()> {
                controller.add_AcceleratorKeyPressed(
                    &AcceleratorKeyPressedEventHandler::create(Box::new(move |_, args| {
                        let Some(args) = args else { return Ok(()) };
                        let (mut key, mut kind) = (0, COREWEBVIEW2_KEY_EVENT_KIND::default());
                        args.VirtualKey(&mut key)?;
                        args.KeyEventKind(&mut kind)?;
                        args.cast::<ICoreWebView2AcceleratorKeyPressedEventArgs2>()?.SetIsBrowserAcceleratorKeyEnabled(is_zoom(key))?;
                        if key == u32::from(VK_F11.0) && kind == COREWEBVIEW2_KEY_EVENT_KIND_KEY_DOWN {
                            let _ = owner.set_fullscreen(!owner.is_fullscreen().unwrap_or(false));
                        }
                        Ok(())
                    })),
                    &mut token,
                )?;
                let page = controller.CoreWebView2()?;
                page.add_ProcessFailed(
                    &ProcessFailedEventHandler::create(Box::new(move |_, args| {
                        let mut kind = COREWEBVIEW2_PROCESS_FAILED_KIND::default();
                        if let Some(args) = args {
                            args.ProcessFailedKind(&mut kind)?;
                        }
                        if main
                            && [COREWEBVIEW2_PROCESS_FAILED_KIND_RENDER_PROCESS_EXITED, COREWEBVIEW2_PROCESS_FAILED_KIND_BROWSER_PROCESS_EXITED].contains(&kind)
                        {
                            app.state::<App>().page_is_gone();
                        }
                        Ok(())
                    })),
                    &mut token,
                )?;
                page.cast::<ICoreWebView2_11>()?.add_ContextMenuRequested(
                    &ContextMenuRequestedEventHandler::create(Box::new(|_, args| {
                        let Some(args) = args else { return Ok(()) };
                        let items = args.MenuItems()?;
                        let mut count = 0;
                        items.Count(&mut count)?;
                        for at in (0..count).rev() {
                            let mut name = PWSTR::null();
                            items.GetValueAtIndex(at)?.Name(&mut name)?;
                            if !MENU.contains(&take_pwstr(name).as_str()) {
                                items.RemoveValueAtIndex(at)?;
                            }
                        }
                        items.Count(&mut count)?;
                        args.SetHandled(count == 0)
                    })),
                    &mut token,
                )
            })()
        };
        debug_assert!(done.is_ok(), "{done:?}");
    })
}

/// Where the window is when it isn't maximized, and whether it is.
pub fn place_of(window: &WebviewWindow) -> Option<([i32; 4], bool)> {
    let mut place = WINDOWPLACEMENT { length: size_of::<WINDOWPLACEMENT>() as u32, ..Default::default() };
    // SAFETY: The window is there, and `length` is right.
    unsafe { GetWindowPlacement(window.hwnd().ok()?, &mut place).ok()? };
    let RECT { left, top, right, bottom } = place.rcNormalPosition;
    Some(([left, top, right, bottom], place.showCmd == SW_SHOWMAXIMIZED.0 as u32))
}

/// Shows it there. Windows brings it back into view if that screen is gone by now.
pub fn set_place(window: &WebviewWindow, at: &Value, is_maximized: bool) -> Option<()> {
    let [left, top, right, bottom] = serde_json::from_value(at.clone()).ok()?;
    let place = WINDOWPLACEMENT {
        length: size_of::<WINDOWPLACEMENT>() as u32,
        showCmd: if is_maximized { SW_MAXIMIZE } else { SW_SHOWNORMAL }.0 as u32,
        rcNormalPosition: RECT { left, top, right, bottom },
        ..Default::default()
    };
    // SAFETY: The window is there, and `length` is right.
    unsafe { SetWindowPlacement(window.hwnd().ok()?, &place).ok() }
}
