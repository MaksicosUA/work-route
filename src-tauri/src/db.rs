use rusqlite::{params, Connection, OptionalExtension};
use serde_json::{json, Value};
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
    check_tables(&conn)?;
    Ok(conn)
}
// The tables of the posting check (docs/vacancy-check). The agent runner writes `checks`,
// `posting_texts` and `employer_checks` and removes requests; everything else is written here.
fn check_tables(conn: &Connection) -> Result<(), String> {
    conn.execute_batch(
        "CREATE TABLE IF NOT EXISTS check_requests(position_id TEXT PRIMARY KEY NOT NULL, requested_at TEXT NOT NULL);
         CREATE TABLE IF NOT EXISTS checks(id INTEGER PRIMARY KEY AUTOINCREMENT, position_id TEXT NOT NULL, first_at TEXT NOT NULL, checked_at TEXT NOT NULL, data TEXT NOT NULL);
         CREATE INDEX IF NOT EXISTS checks_by_position ON checks(position_id, id);
         CREATE TABLE IF NOT EXISTS posting_texts(position_id TEXT NOT NULL, url TEXT NOT NULL, saved_at TEXT NOT NULL, text TEXT NOT NULL, PRIMARY KEY(position_id, url));
         CREATE TABLE IF NOT EXISTS kept(position_id TEXT PRIMARY KEY NOT NULL);
         CREATE TABLE IF NOT EXISTS status_log(id INTEGER PRIMARY KEY AUTOINCREMENT, position_id TEXT NOT NULL, previous TEXT, status TEXT NOT NULL, changed_at TEXT NOT NULL);
         CREATE TABLE IF NOT EXISTS employer_requests(position_id TEXT PRIMARY KEY NOT NULL, requested_at TEXT NOT NULL);
         CREATE TABLE IF NOT EXISTS employer_checks(id INTEGER PRIMARY KEY AUTOINCREMENT, position_id TEXT NOT NULL, checked_at TEXT NOT NULL, data TEXT NOT NULL);
         CREATE INDEX IF NOT EXISTS employer_checks_by_position ON employer_checks(position_id, id);",
    )
    .map_err(|e| e.to_string())
}
const NOW: &str = "strftime('%Y-%m-%dT%H:%M:%SZ','now')";
fn log_status(
    conn: &Connection,
    id: &str,
    previous: Option<&str>,
    p: &Value,
) -> Result<(), String> {
    let status = p["status"].as_str().unwrap_or("");
    if status.is_empty() || previous == Some(status) {
        return Ok(());
    }
    conn.execute(
        &format!("INSERT INTO status_log(position_id,previous,status,changed_at) VALUES(?1,?2,?3,{NOW})"),
        params![id, previous, status],
    )
    .map_err(|e| e.to_string())?;
    Ok(())
}
pub fn validate(p: &Value) -> Result<&str, String> {
    let obj = p.as_object().ok_or("A card must be a JSON object")?;
    if obj.values().any(|v| !v.is_string()) {
        return Err("All card fields must be strings".into());
    }
    let id = p["id"]
        .as_str()
        .filter(|s| !s.is_empty() && s.len() <= 128)
        .ok_or("Invalid ID")?;
    if p["title"]
        .as_str()
        .is_none_or(|s| s.trim().is_empty() || s.len() > 2000)
    {
        return Err("A title is required (up to 2000 characters)".into());
    }
    if p.to_string().len() > 60000 {
        return Err("The card is too large (60 KB at most)".into());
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
    check_tables(conn)?;
    let tx = conn.unchecked_transaction().map_err(|e| e.to_string())?;
    let before: Option<String> = tx
        .query_row("SELECT data FROM positions WHERE id=?1", [id], |r| r.get(0))
        .optional()
        .map_err(|e| e.to_string())?;
    let before: Option<Value> = before.and_then(|s| serde_json::from_str(&s).ok());
    tx.execute("INSERT INTO positions(id,data) VALUES(?1,?2) ON CONFLICT(id) DO UPDATE SET data=excluded.data",params![id,p.to_string()]).map_err(|e|e.to_string())?;
    log_status(
        &tx,
        id,
        before.as_ref().and_then(|b| b["status"].as_str()),
        p,
    )?;
    tx.commit().map_err(|e| e.to_string())
}
pub fn delete(conn: &Connection, id: &str) -> Result<(), String> {
    check_tables(conn)?;
    let tx = conn.unchecked_transaction().map_err(|e| e.to_string())?;
    tx.execute("DELETE FROM positions WHERE id=?1", [id])
        .map_err(|e| e.to_string())?;
    for table in [
        "check_requests",
        "checks",
        "posting_texts",
        "kept",
        "status_log",
        "employer_requests",
        "employer_checks",
    ] {
        tx.execute(&format!("DELETE FROM {table} WHERE position_id=?1"), [id])
            .map_err(|e| e.to_string())?;
    }
    tx.commit().map_err(|e| e.to_string())
}
/// The latest results of both checks, the cards that wait for one and the cards kept out of the archive.
pub fn checks(conn: &Connection) -> Result<Value, String> {
    let mut stmt = conn
        .prepare("SELECT position_id FROM kept")
        .map_err(|e| e.to_string())?;
    let kept: Vec<String> = stmt
        .query_map([], |r| r.get(0))
        .and_then(|rows| rows.collect())
        .map_err(|e| e.to_string())?;
    Ok(json!({
        "latest": latest(conn, "checks")?,
        "pending": pending(conn, "check_requests")?,
        "kept": kept,
        "employers": latest(conn, "employer_checks")?,
        "employer_pending": pending(conn, "employer_requests")?,
    }))
}
fn latest(conn: &Connection, table: &str) -> Result<Value, String> {
    let mut stmt = conn
        .prepare(&format!("SELECT position_id, checked_at, data FROM {table} WHERE id IN (SELECT max(id) FROM {table} GROUP BY position_id)"))
        .map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map([], |r| {
            Ok((
                r.get::<_, String>(0)?,
                r.get::<_, String>(1)?,
                r.get::<_, String>(2)?,
            ))
        })
        .map_err(|e| e.to_string())?;
    let mut found = serde_json::Map::new();
    for row in rows {
        let (id, at, data) = row.map_err(|e| e.to_string())?;
        // A row this version cannot read is left out: the card is then shown as not checked.
        if let Ok(result @ Value::Object(_)) = serde_json::from_str::<Value>(&data) {
            found.insert(id, json!({"checked_at": at, "result": result}));
        }
    }
    Ok(found.into())
}
fn pending(conn: &Connection, table: &str) -> Result<Value, String> {
    let mut stmt = conn
        .prepare(&format!(
            "SELECT position_id, requested_at FROM {table}"
        ))
        .map_err(|e| e.to_string())?;
    let mut found = serde_json::Map::new();
    for row in stmt
        .query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?)))
        .map_err(|e| e.to_string())?
    {
        let (id, at) = row.map_err(|e| e.to_string())?;
        found.insert(id, at.into());
    }
    Ok(found.into())
}
pub fn request_checks(conn: &Connection, ids: &[String]) -> Result<(), String> {
    request(conn, "check_requests", ids)
}
pub fn request_employer_checks(conn: &Connection, ids: &[String]) -> Result<(), String> {
    request(conn, "employer_requests", ids)
}
fn request(conn: &Connection, table: &str, ids: &[String]) -> Result<(), String> {
    let tx = conn.unchecked_transaction().map_err(|e| e.to_string())?;
    for id in ids {
        tx.execute(
            &format!("INSERT OR REPLACE INTO {table}(position_id,requested_at) SELECT id,{NOW} FROM positions WHERE id=?1"),
            [id],
        )
        .map_err(|e| e.to_string())?;
    }
    tx.commit().map_err(|e| e.to_string())
}
pub fn keep(conn: &Connection, id: &str) -> Result<(), String> {
    conn.execute(
        "INSERT OR IGNORE INTO kept(position_id) SELECT id FROM positions WHERE id=?1",
        [id],
    )
    .map_err(|e| e.to_string())?;
    Ok(())
}
pub fn import(conn: &mut Connection, json: &str) -> Result<usize, String> {
    if json.len() > 10 * 1024 * 1024 {
        return Err("The file is larger than 10 MB".into());
    }
    let items: Vec<Value> =
        serde_json::from_str(json).map_err(|_| "Expected a JSON array of cards")?;
    if items.len() > 10000 {
        return Err("Too many cards (10000 at most)".into());
    }
    for p in &items {
        validate(p)?;
    }
    check_tables(conn)?;
    let tx = conn.transaction().map_err(|e| e.to_string())?;
    let mut count = 0;
    for p in &items {
        let id = p["id"].as_str().unwrap_or_default();
        let added = tx
            .execute(
                "INSERT OR IGNORE INTO positions(id,data) VALUES(?1,?2)",
                params![id, p.to_string()],
            )
            .map_err(|e| e.to_string())?;
        if added > 0 {
            log_status(&tx, id, None, p)?;
        }
        count += added;
    }
    tx.commit().map_err(|e| e.to_string())?;
    Ok(count)
}
#[cfg(test)]
mod tests {
    use super::*;
    fn count(c: &Connection, table: &str) -> i64 {
        c.query_row(&format!("SELECT count(*) FROM {table}"), [], |r| r.get(0))
            .unwrap()
    }
    // A row as the agent runner writes it.
    fn runner_check(c: &Connection, id: &str, at: &str, data: &str) {
        c.execute(
            "INSERT INTO checks(position_id,first_at,checked_at,data) VALUES(?1,?2,?2,?3)",
            [id, at, data],
        )
        .unwrap();
    }
    #[test]
    fn an_older_database_gets_the_new_tables_and_keeps_its_cards() {
        let d = tempfile::tempdir().unwrap();
        let path = d.path().join("old.db");
        let data = r#"{"id":"1","title":"Python","status":"Новые"}"#;
        {
            let c = Connection::open(&path).unwrap();
            c.execute_batch("CREATE TABLE positions(id TEXT PRIMARY KEY NOT NULL, data TEXT NOT NULL)")
                .unwrap();
            c.execute("INSERT INTO positions VALUES('1',?1)", [data]).unwrap();
        }
        for _ in 0..2 {
            let c = open(&path).unwrap();
            let kept: String = c
                .query_row("SELECT data FROM positions", [], |r| r.get(0))
                .unwrap();
            assert_eq!(kept, data);
            assert_eq!(count(&c, "status_log"), 0);
            assert_eq!(checks(&c).unwrap(), json!({"latest":{},"pending":{},"kept":[],"employers":{},"employer_pending":{}}));
        }
    }
    #[test]
    fn status_changes_are_recorded() {
        let d = tempfile::tempdir().unwrap();
        let mut c = open(&d.path().join("a.db")).unwrap();
        let card = |status: &str, notes: &str| json!({"id":"1","title":"Python","status":status,"notes":notes});
        save(&c, &card("Новые", "")).unwrap();
        save(&c, &card("Новые", "edited")).unwrap();
        save(&c, &card("Созвон", "edited")).unwrap();
        import(&mut c, r#"[{"id":"1","title":"X","status":"Отказ"},{"id":"2","title":"Y","status":"Новые"}]"#).unwrap();
        let mut stmt = c
            .prepare("SELECT position_id, previous, status, changed_at FROM status_log ORDER BY id")
            .unwrap();
        let rows: Vec<(String, Option<String>, String, String)> = stmt
            .query_map([], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)))
            .unwrap()
            .map(|r| r.unwrap())
            .collect();
        let short: Vec<_> = rows
            .iter()
            .map(|(i, p, s, _)| (i.as_str(), p.as_deref(), s.as_str()))
            .collect();
        assert_eq!(
            short,
            [
                ("1", None, "Новые"),
                ("1", Some("Новые"), "Созвон"),
                ("2", None, "Новые")
            ]
        );
        assert!(rows.iter().all(|r| r.3.len() == 20 && r.3.ends_with('Z')));
    }
    #[test]
    fn the_latest_readable_check_is_listed() {
        let d = tempfile::tempdir().unwrap();
        let c = open(&d.path().join("a.db")).unwrap();
        runner_check(&c, "1", "2026-12-28T10:00:00Z", r#"{"verdict":"open"}"#);
        runner_check(&c, "2", "2026-12-28T10:00:00Z", "broken");
        runner_check(&c, "1", "2026-12-29T10:00:00Z", r#"{"verdict":"closed"}"#);
        assert_eq!(
            checks(&c).unwrap()["latest"],
            json!({"1":{"checked_at":"2026-12-29T10:00:00Z","result":{"verdict":"closed"}}})
        );
    }
    #[test]
    fn employer_checks_are_kept_apart_from_page_checks() {
        let d = tempfile::tempdir().unwrap();
        let c = open(&d.path().join("a.db")).unwrap();
        save(&c, &json!({"id":"1","title":"Python"})).unwrap();
        request_employer_checks(&c, &["1".into(), "none".into()]).unwrap();
        for (at, data) in [("a", r#"{"outcome":"not_found"}"#), ("b", r#"{"outcome":"confirmed"}"#)] {
            c.execute("INSERT INTO employer_checks(position_id,checked_at,data) VALUES('1',?1,?2)", [at, data])
                .unwrap();
        }
        let all = checks(&c).unwrap();
        assert_eq!((&all["latest"], &all["pending"]), (&json!({}), &json!({})));
        assert_eq!(all["employers"], json!({"1":{"checked_at":"b","result":{"outcome":"confirmed"}}}));
        assert_eq!(all["employer_pending"].as_object().unwrap().len(), 1);
    }
    #[test]
    fn requests_and_kept_cards_need_a_card() {
        let d = tempfile::tempdir().unwrap();
        let c = open(&d.path().join("a.db")).unwrap();
        save(&c, &json!({"id":"1","title":"Python"})).unwrap();
        request_checks(&c, &["1".into(), "1".into(), "none".into()]).unwrap();
        keep(&c, "1").unwrap();
        keep(&c, "1").unwrap();
        keep(&c, "none").unwrap();
        let all = checks(&c).unwrap();
        assert_eq!(all["pending"].as_object().unwrap().len(), 1);
        assert!(all["pending"]["1"].as_str().unwrap().ends_with('Z'));
        assert_eq!(all["kept"], json!(["1"]));
    }
    #[test]
    fn deleting_a_card_removes_everything_about_it_and_nothing_else() {
        let d = tempfile::tempdir().unwrap();
        let c = open(&d.path().join("a.db")).unwrap();
        for id in ["1", "2"] {
            save(&c, &json!({"id":id,"title":"Python","status":"Новые"})).unwrap();
            runner_check(&c, id, "2026-12-29T10:00:00Z", "{}");
            keep(&c, id).unwrap();
            c.execute("INSERT INTO posting_texts VALUES(?1,'u','t','text')", [id])
                .unwrap();
        }
        request_checks(&c, &["1".into(), "2".into()]).unwrap();
        request_employer_checks(&c, &["1".into(), "2".into()]).unwrap();
        for id in ["1", "2"] {
            c.execute("INSERT INTO employer_checks(position_id,checked_at,data) VALUES(?1,'t','{}')", [id])
                .unwrap();
        }
        delete(&c, "1").unwrap();
        for table in [
            "positions",
            "check_requests",
            "checks",
            "posting_texts",
            "kept",
            "status_log",
            "employer_requests",
            "employer_checks",
        ] {
            assert_eq!(count(&c, table), 1, "{table}");
        }
    }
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
