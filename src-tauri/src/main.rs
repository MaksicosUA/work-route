#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
mod db;
mod profile;
use serde_json::Value;
use std::{
    fs,
    io::Write,
    path::PathBuf,
    time::{SystemTime, UNIX_EPOCH},
};
use tauri::Manager;
fn connection(app: &tauri::AppHandle) -> Result<rusqlite::Connection, String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    db::open(&dir.join("work-route.sqlite3"))
}
#[tauri::command]
fn list_positions(app: tauri::AppHandle) -> Result<Vec<Value>, String> {
    db::list(&connection(&app)?)
}
#[tauri::command]
fn save_position(app: tauri::AppHandle, position: Value) -> Result<(), String> {
    db::save(&connection(&app)?, &position)
}
#[tauri::command]
fn delete_position(app: tauri::AppHandle, id: String) -> Result<(), String> {
    db::delete(&connection(&app)?, &id)
}
#[tauri::command]
fn import_positions(app: tauri::AppHandle, json: String) -> Result<usize, String> {
    db::import(&mut connection(&app)?, &json)
}
#[tauri::command]
fn list_checks(app: tauri::AppHandle) -> Result<Value, String> {
    db::checks(&connection(&app)?)
}
#[tauri::command]
fn request_checks(app: tauri::AppHandle, ids: Vec<String>) -> Result<(), String> {
    db::request_checks(&connection(&app)?, &ids)
}
#[tauri::command]
fn request_employer_checks(app: tauri::AppHandle, ids: Vec<String>) -> Result<(), String> {
    db::request_employer_checks(&connection(&app)?, &ids)
}
#[tauri::command]
fn keep_position(app: tauri::AppHandle, id: String) -> Result<(), String> {
    db::keep(&connection(&app)?, &id)
}
fn profile_path(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    Ok(dir.join("profile.json"))
}
#[tauri::command]
fn load_profile(app: tauri::AppHandle) -> Result<Option<Value>, String> {
    profile::load(&profile_path(&app)?)
}
#[tauri::command]
fn save_profile(app: tauri::AppHandle, profile: Value) -> Result<(), String> {
    profile::save(&profile_path(&app)?, &profile)
}
#[tauri::command]
fn export_backup(app: tauri::AppHandle) -> Result<String, String> {
    let data = db::list(&connection(&app)?)?;
    let dir = app
        .path()
        .download_dir()
        .or_else(|_| app.path().document_dir())
        .map_err(|e| e.to_string())?;
    write_backup(&dir, &data)
}
fn write_backup(dir: &std::path::Path, data: &[Value]) -> Result<String, String> {
    fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    let stamp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_err(|e| e.to_string())?
        .as_nanos();
    let path: PathBuf = dir.join(format!("work-route-backup-{stamp}.json"));
    let bytes = serde_json::to_vec_pretty(data).map_err(|e| e.to_string())?;
    let mut file = fs::OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(&path)
        .map_err(|e| e.to_string())?;
    file.write_all(&bytes)
        .and_then(|_| file.sync_all())
        .map_err(|e| e.to_string())?;
    Ok(path.to_string_lossy().into_owned())
}
#[tauri::command]
fn open_source(url: String) -> Result<(), String> {
    let parsed = url::Url::parse(&url).map_err(|_| "Invalid link")?;
    if !["https", "http"].contains(&parsed.scheme())
        || parsed.host_str().is_none()
        || !parsed.username().is_empty()
        || parsed.password().is_some()
    {
        return Err("Only http/https links without passwords are allowed".into());
    }
    std::process::Command::new("xdg-open")
        .arg(parsed.as_str())
        .spawn()
        .map_err(|e| e.to_string())?;
    Ok(())
}
fn main() {
    tauri::Builder::default()
        .setup(|app| {
            let dir = app.path().app_data_dir()?;
            db::open(&dir.join("work-route.sqlite3")).map_err(std::io::Error::other)?;
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            list_positions,
            save_position,
            delete_position,
            import_positions,
            list_checks,
            request_checks,
            request_employer_checks,
            keep_position,
            load_profile,
            save_profile,
            export_backup,
            open_source
        ])
        .run(tauri::generate_context!())
        .expect("Could not start Work Route");
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn backup_roundtrip() {
        let d = tempfile::tempdir().unwrap();
        let rows = vec![serde_json::json!({"id":"1","title":"Робота"})];
        let path = write_backup(d.path(), &rows).unwrap();
        assert_eq!(
            serde_json::from_str::<Vec<Value>>(&fs::read_to_string(path).unwrap()).unwrap(),
            rows
        );
    }
}
