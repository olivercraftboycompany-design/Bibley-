// Bibley Desktop: a window around Bibley's own web app, bundled with the app so it works offline.
use tauri::webview::{DownloadEvent, NewWindowResponse};
use tauri::window::Color;
use tauri::{AppHandle, Url, WebviewUrl, WebviewWindowBuilder};
use tauri_plugin_opener::OpenerExt;

#[cfg(target_os = "linux")]
mod linux_webkit;

/// Runs before Bibley's scripts on every page load (service worker off, external links, no native dialogs).
const SHIM: &str = include_str!("../shim.js");

/// Pages that belong to the app itself: Tauri's bundled-file origin on each platform
/// (tauri://localhost on macOS and Linux, http://tauri.localhost on Windows), plus in-page URLs.
fn is_app_url(url: &Url) -> bool {
    match url.scheme() {
        "tauri" | "about" | "data" | "blob" => true,
        "http" | "https" => matches!(
            url.host_str(),
            Some("tauri.localhost") | Some("localhost") | Some("127.0.0.1")
        ),
        _ => false,
    }
}

/// Links that may leave the app for the system browser or mail app. Everything else is refused.
fn may_open_outside(url: &Url) -> bool {
    matches!(url.scheme(), "http" | "https" | "mailto" | "tel")
}

fn open_outside(app: &AppHandle, url: &Url) {
    if !may_open_outside(url) {
        return;
    }
    if let Err(err) = app.opener().open_url(url.as_str(), None::<&str>) {
        eprintln!("Bibley: could not open {url}: {err}");
    }
}

/// Called by shim.js when someone clicks a link to another site.
#[tauri::command]
fn open_external(app: AppHandle, url: String) -> Result<(), String> {
    let parsed = Url::parse(&url).map_err(|e| e.to_string())?;
    if is_app_url(&parsed) || !may_open_outside(&parsed) {
        return Err("This link can't be opened outside Bibley.".into());
    }
    app.opener()
        .open_url(parsed.as_str(), None::<&str>)
        .map_err(|e| e.to_string())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    // Linux: WebKitGTK reports the page as cross-origin isolated (COOP/COEP below) but only exposes SharedArrayBuffer
    // when this JavaScriptCore option is on. Offline AI (wllama) needs it to run on several CPU threads.
    #[cfg(target_os = "linux")]
    if std::env::var_os("JSC_useSharedArrayBuffer").is_none() {
        std::env::set_var("JSC_useSharedArrayBuffer", "1");
    }

    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![open_external])
        .setup(|app| {
            let nav_handle = app.handle().clone();
            let popup_handle = app.handle().clone();

            let window = WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()))
                .title("Bibley")
                .inner_size(1280.0, 860.0)
                .min_inner_size(380.0, 520.0)
                .center()
                // Bibley's own dark background, so the window never flashes white while it loads.
                .background_color(Color(0x14, 0x1b, 0x2e, 0xff))
                .initialization_script(SHIM)
                // Let the page handle drag and drop itself (Tauri's file-drop handler would swallow HTML drag events).
                .disable_drag_drop_handler()
                .zoom_hotkeys_enabled(true)
                .on_navigation(move |url| {
                    if is_app_url(url) {
                        return true;
                    }
                    open_outside(&nav_handle, url);
                    false
                })
                .on_new_window(move |url, _features| {
                    if !is_app_url(&url) {
                        open_outside(&popup_handle, &url);
                    }
                    NewWindowResponse::Deny
                })
                // Exports and backups save to the Downloads folder (the default path), then Bibley shows a toast.
                .on_download(|webview, event| {
                    if let DownloadEvent::Finished { success, .. } = event {
                        let msg = if success {
                            "Saved to your Downloads folder"
                        } else {
                            "The file couldn't be saved"
                        };
                        let _ = webview.eval(format!(
                            "try{{var m={msg:?};if(window.BibleyToast)window.BibleyToast.show(m);else if(window.bibleyToast)window.bibleyToast(m);}}catch(e){{}}"
                        ));
                    }
                    true
                })
                .build()?;

            // Linux: switch on WebKitGTK's storage features (OPFS for offline AI models), then reload so the page sees them.
            #[cfg(target_os = "linux")]
            window.with_webview(|webview| {
                let view = webview.inner();
                if linux_webkit::enable_features(&view) {
                    use webkit2gtk::WebViewExt;
                    view.reload();
                }
            })?;
            #[cfg(not(target_os = "linux"))]
            let _ = window;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running Bibley");
}
