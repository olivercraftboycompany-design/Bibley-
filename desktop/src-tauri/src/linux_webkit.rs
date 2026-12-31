// Linux only. WebKitGTK ships some web platform features switched off that Safari (and Bibley) rely on:
// navigator.storage and the origin private file system (OPFS), where Bibley's offline AI keeps its downloaded models.
// This turns them on for the app's own window. The feature API exists in WebKitGTK 2.42 and later; it's looked up at
// run time, so the app still starts (without these features) on older systems.
use std::ffi::{c_char, c_int, c_void, CStr};
use webkit2gtk::glib::object::ObjectType;
use webkit2gtk::WebViewExt;

const FEATURES: &[&str] = &[
    "StorageAPI",
    "StorageAPIEstimate",
    "FileSystem",
    "FileSystemWritableStream",
];

type GetAll = unsafe extern "C" fn() -> *mut c_void;
type ListLen = unsafe extern "C" fn(*mut c_void) -> usize;
type ListGet = unsafe extern "C" fn(*mut c_void, usize) -> *mut c_void;
type Ident = unsafe extern "C" fn(*mut c_void) -> *const c_char;
type GetEnabled = unsafe extern "C" fn(*mut c_void, *mut c_void) -> c_int;
type SetEnabled = unsafe extern "C" fn(*mut c_void, *mut c_void, c_int);
type ListUnref = unsafe extern "C" fn(*mut c_void);

unsafe fn sym<T: Copy>(name: &CStr) -> Option<T> {
    let p = libc::dlsym(libc::RTLD_DEFAULT, name.as_ptr());
    if p.is_null() {
        None
    } else {
        Some(std::mem::transmute_copy::<*mut c_void, T>(&p))
    }
}

/// Turns the features on. Returns true when anything changed (the page then needs a reload to see them).
pub fn enable_features(webview: &webkit2gtk::WebView) -> bool {
    let Some(settings) = webview.settings() else {
        return false;
    };
    unsafe {
        let (Some(get_all), Some(len), Some(get), Some(ident), Some(is_on), Some(set), Some(unref)) = (
            sym::<GetAll>(c"webkit_settings_get_all_features"),
            sym::<ListLen>(c"webkit_feature_list_get_length"),
            sym::<ListGet>(c"webkit_feature_list_get"),
            sym::<Ident>(c"webkit_feature_get_identifier"),
            sym::<GetEnabled>(c"webkit_settings_get_feature_enabled"),
            sym::<SetEnabled>(c"webkit_settings_set_feature_enabled"),
            sym::<ListUnref>(c"webkit_feature_list_unref"),
        ) else {
            return false;
        };
        let s = settings.as_ptr() as *mut c_void;
        let list = get_all();
        if list.is_null() {
            return false;
        }
        let mut changed = false;
        for i in 0..len(list) {
            let f = get(list, i);
            if f.is_null() {
                continue;
            }
            let id = ident(f);
            if id.is_null() {
                continue;
            }
            let id = CStr::from_ptr(id).to_string_lossy();
            if FEATURES.contains(&id.as_ref()) && is_on(s, f) == 0 {
                set(s, f, 1);
                changed = true;
            }
        }
        unref(list);
        changed
    }
}
