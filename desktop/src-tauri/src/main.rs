//! PairLock Vault desktop app.
//!
//! It shows the same dashboard as the website (app/, staged into desktop/dist) in the system webview.
//! The only native capability it adds is saving a record file through the OS save dialog. It never
//! holds or sees a private key: transactions are signed by an external signer.

// No console window on Windows release builds.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use tauri_plugin_dialog::DialogExt;

/// Asks where to save a record and writes it. Returns the path, or None if the user cancelled.
/// The dashboard refuses to send the deposit unless this returns a path.
#[tauri::command]
async fn save_record(
    app: tauri::AppHandle,
    name: String,
    contents: String,
) -> Result<Option<String>, String> {
    if name.contains(['/', '\\']) || !name.ends_with(".json") {
        return Err("invalid record file name".into());
    }
    serde_json_check(&contents)?;
    let Some(file) = app
        .dialog()
        .file()
        .set_title("Save your PairLock record (back it up offline)")
        .set_file_name(&name)
        .add_filter("PairLock record", &["json"])
        .blocking_save_file()
    else {
        return Ok(None);
    };
    let path = file.into_path().map_err(|e| e.to_string())?;
    if path.exists() {
        // The OS dialog already asked to replace; refuse anyway: a record must never be overwritten.
        return Err(format!(
            "{} already exists; choose another name",
            path.display()
        ));
    }
    std::fs::write(&path, contents.as_bytes())
        .map_err(|e| format!("cannot write {}: {e}", path.display()))?;
    // read back: the deposit only goes out once the record is really on disk
    let back =
        std::fs::read(&path).map_err(|e| format!("cannot read back {}: {e}", path.display()))?;
    if back != contents.as_bytes() {
        return Err(format!("{} did not read back correctly", path.display()));
    }
    Ok(Some(path.display().to_string()))
}

/// Cheap structural check so the command only ever writes a version 2 record.
fn serde_json_check(s: &str) -> Result<(), String> {
    let t = s.trim_start();
    if !t.starts_with('{') || !s.contains("\"version\": 2") || !s.contains("\"commitment\"") {
        return Err("not a PairLock record".into());
    }
    Ok(())
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![save_record])
        .run(tauri::generate_context!())
        .expect("error while running PairLock Vault");
}
