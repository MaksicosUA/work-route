use rusqlite::{params, Connection};
use serde_json::Value;
use std::{fs, path::Path, time::Duration};

pub fn open(path: &Path) -> Result<Connection, String> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    let conn = Connection::open(path).map_err(|e| e.to_string())?;
    conn.busy_timeout(Duration::from_secs(5))
        .map_err(|e| e.to_string())?;
    conn.execute_batch("PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; CREATE TABLE IF NOT EXISTS positions(id TEXT PRIMARY KEY NOT NULL, data TEXT NOT NULL);")
        .map_err(|e| e.to_string())?;
    Ok(conn)
}
pub fn validate(p: &Value) -> Result<&str, String> {
    let obj = p.as_object().ok_or("Карточка должна быть объектом")?;
    if obj.values().any(|v| !v.is_string()) {
        return Err("Поля карточки должны быть строками".into());
    }
    let id = p["id"]
        .as_str()
        .filter(|s| !s.is_empty() && s.len() <= 128)
        .ok_or("Некорректный ID")?;
    if p["title"]
        .as_str()
        .is_none_or(|s| s.trim().is_empty() || s.len() > 2000)
    {
        return Err("Укажите название (до 2000 символов)".into());
    }
    if p.to_string().len() > 60000 {
        return Err("Карточка слишком большая (максимум 60 КБ)".into());
    }
    Ok(id)
}
pub fn list(conn: &Connection) -> Result<Vec<Value>, String> {
    let mut stmt = conn
        .prepare("SELECT data FROM positions ORDER BY rowid DESC")
        .map_err(|e| e.to_string())?;
    let strings = stmt
        .query_map([], |row| row.get::<_, String>(0))
        .map_err(|e| e.to_string())?;
    strings
        .map(|s| serde_json::from_str(&s.map_err(|e| e.to_string())?).map_err(|e| e.to_string()))
        .collect()
}
pub fn save(conn: &Connection, p: &Value) -> Result<(), String> {
    let id = validate(p)?;
    conn.execute("INSERT INTO positions(id,data) VALUES(?1,?2) ON CONFLICT(id) DO UPDATE SET data=excluded.data",params![id,p.to_string()]).map_err(|e|e.to_string())?;
    Ok(())
}
pub fn delete(conn: &Connection, id: &str) -> Result<(), String> {
    conn.execute("DELETE FROM positions WHERE id=?1", [id])
        .map_err(|e| e.to_string())?;
    Ok(())
}
pub fn import(conn: &mut Connection, json: &str) -> Result<usize, String> {
    if json.len() > 10 * 1024 * 1024 {
        return Err("Файл больше 10 МБ".into());
    }
    let items: Vec<Value> =
        serde_json::from_str(json).map_err(|_| "Ожидается JSON-массив карточек")?;
    if items.len() > 10000 {
        return Err("Слишком много карточек (максимум 10000)".into());
    }
    for p in &items {
        validate(p)?;
    }
    let tx = conn.transaction().map_err(|e| e.to_string())?;
    let mut count = 0;
    for p in &items {
        count += tx
            .execute(
                "INSERT OR IGNORE INTO positions(id,data) VALUES(?1,?2)",
                params![p["id"].as_str(), p.to_string()],
            )
            .map_err(|e| e.to_string())?;
    }
    tx.commit().map_err(|e| e.to_string())?;
    Ok(count)
}
#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    #[test]
    fn survives_restart_and_updates() {
        let d = tempfile::tempdir().unwrap();
        let path = d.path().join("route.db");
        {
            let c = open(&path).unwrap();
            save(&c, &json!({"id":"1","title":"Python","status":"Новые"})).unwrap();
            save(&c, &json!({"id":"1","title":"Python","status":"Созвон"})).unwrap();
        }
        let c = open(&path).unwrap();
        let records = list(&c).unwrap();
        assert_eq!(records.len(), 1);
        assert_eq!(records[0]["status"], "Созвон");
        delete(&c, "1").unwrap();
        assert!(list(&c).unwrap().is_empty());
    }
    #[test]
    fn imports_legacy_without_overwriting() {
        let mut c = Connection::open_in_memory().unwrap();
        c.execute_batch("CREATE TABLE positions(id TEXT PRIMARY KEY,data TEXT NOT NULL)")
            .unwrap();
        save(
            &c,
            &json!({"id":"old","title":"Existing","status":"Созвон"}),
        )
        .unwrap();
        assert_eq!(
            import(
                &mut c,
                r#"[{"id":"old","title":"Changed"},{"id":"new","title":"RAG","notes":"Пример"}]"#
            )
            .unwrap(),
            1
        );
        assert_eq!(
            list(&c).unwrap().iter().find(|x| x["id"] == "old").unwrap()["title"],
            "Existing"
        );
    }
    #[test]
    fn rejects_invalid_batch_atomically() {
        let mut c = Connection::open_in_memory().unwrap();
        c.execute_batch("CREATE TABLE positions(id TEXT PRIMARY KEY,data TEXT NOT NULL)")
            .unwrap();
        assert!(import(
            &mut c,
            r#"[{"id":"ok","title":"OK"},{"id":"bad","title":""}]"#
        )
        .is_err());
        assert!(list(&c).unwrap().is_empty());
    }
    #[test]
    fn preserves_all_fields_and_unicode() {
        let d = tempfile::tempdir().unwrap();
        let c = open(&d.path().join("test.db")).unwrap();
        let p = json!({"id":"abc","title":"Інженер Python","notes":"' ; DROP TABLE positions; --","due":"2026-12-01","salary":"1000 €"});
        save(&c, &p).unwrap();
        assert_eq!(list(&c).unwrap()[0], p);
    }
}
