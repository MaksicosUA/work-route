//! The user profile file (profile.json). The contract is docs/profile/profile.schema.json;
//! `validate` checks the same rules, so an invalid file is neither saved nor used.
use serde_json::{Map, Value};
use std::{collections::HashSet, fs, io::Write, path::Path};

const MAX_BYTES: usize = 64 * 1024;
type Check = Result<(), String>;

fn object<'a>(v: &'a Value, at: &str, allowed: &[&str]) -> Result<&'a Map<String, Value>, String> {
    let map = v.as_object().ok_or(format!("{at}: expected an object"))?;
    match map.keys().find(|k| !allowed.contains(&k.as_str())) {
        Some(k) => Err(format!("{at}: unknown field \"{k}\"")),
        None => Ok(map),
    }
}
fn text(v: &Value, at: &str, max: usize) -> Check {
    match v.as_str() {
        Some(s) if !s.trim().is_empty() && s.chars().count() <= max => no_contacts(s, at),
        _ => Err(format!("{at}: expected 1 to {max} characters")),
    }
}
/// The profile must not hold contacts: e-mail addresses, links or phone numbers.
fn no_contacts(s: &str, at: &str) -> Check {
    let lower = s.to_lowercase();
    let email = lower.split_whitespace().any(|w| {
        w.split_once('@')
            .is_some_and(|(a, b)| !a.is_empty() && b.contains('.'))
    });
    let link = ["http://", "https://", "www.", "t.me/", "linkedin.com/"]
        .iter()
        .any(|p| lower.contains(p));
    let mut digits = 0;
    let mut phone = false;
    for c in s.chars() {
        if c.is_ascii_digit() {
            digits += 1;
            phone |= digits >= 10;
        } else if !matches!(c, ' ' | '-' | '(' | ')' | '+') {
            digits = 0;
        }
    }
    if email || link || phone {
        return Err(format!("{at}: remove the e-mail, link or phone number"));
    }
    Ok(())
}
fn one_of(v: &Value, at: &str, keys: &[&str]) -> Check {
    match v.as_str() {
        Some(s) if keys.contains(&s) => Ok(()),
        _ => Err(format!("{at}: expected one of {}", keys.join(", "))),
    }
}
fn items<'a>(v: &'a Value, at: &str, min: usize, max: usize) -> Result<&'a Vec<Value>, String> {
    v.as_array()
        .filter(|a| (min..=max).contains(&a.len()))
        .ok_or(format!("{at}: expected {min} to {max} items"))
}
fn unique(list: &[Value], at: &str) -> Check {
    let mut seen = HashSet::new();
    if list.iter().all(|v| seen.insert(v.to_string())) {
        Ok(())
    } else {
        Err(format!("{at}: repeated items"))
    }
}
/// RFC 3339 date-time with an offset: 2026-12-22T10:15:00+01:00
fn datetime(v: &Value, at: &str) -> Check {
    let fits = |s: &str, mask: &str| {
        s.len() == mask.len()
            && s.bytes().zip(mask.bytes()).all(|(c, m)| {
                if m == b'0' {
                    c.is_ascii_digit()
                } else {
                    c == m
                }
            })
    };
    let ok = v.as_str().is_some_and(|s| {
        let Some((head, tail)) = s.split_at_checked(19) else {
            return false;
        };
        let zone = match tail.strip_prefix('.') {
            Some(rest) => {
                let zone = rest.trim_start_matches(|c: char| c.is_ascii_digit());
                if zone.len() == rest.len() {
                    return false;
                }
                zone
            }
            None => tail,
        };
        fits(head, "0000-00-00T00:00:00")
            && (zone == "Z" || fits(zone, "+00:00") || fits(zone, "-00:00"))
    });
    ok.then_some(())
        .ok_or(format!("{at}: expected a date and time with an offset"))
}
fn skill_name(v: &Value, at: &str) -> Check {
    text(v, at, 60)?;
    match v.as_str() {
        Some(s) if !s.contains(|c| "[]{}<>|#\\`\r\n".contains(c)) => Ok(()),
        _ => Err(format!("{at}: characters [ ] {{ }} < > | # \\ ` are not allowed")),
    }
}
pub fn validate(v: &Value) -> Check {
    let p = object(
        v,
        "profile",
        &[
            "schema_version",
            "updated_at",
            "source",
            "headline",
            "target_roles",
            "summary",
            "experience_years",
            "skills",
            "languages",
            "location",
            "formats",
            "levels",
            "salary_floor",
        ],
    )?;
    if v["schema_version"] != 1 {
        return Err("schema_version: only version 1 is supported".into());
    }
    datetime(&v["updated_at"], "updated_at")?;
    if let Some(source) = p.get("source") {
        let map = object(source, "source", &["kind", "file_name", "parsed_at", "model"])?;
        one_of(&source["kind"], "source.kind", &["cv_pdf", "manual", "vault_seed"])?;
        if let Some(name) = map.get("file_name") {
            if !name.as_str().is_some_and(|s| {
                !s.is_empty() && s.chars().count() <= 200 && !s.contains(['/', '\\'])
            }) {
                return Err("source.file_name: expected a bare file name".into());
            }
        }
        if let Some(at) = map.get("parsed_at") {
            datetime(at, "source.parsed_at")?;
        }
        if let Some(model) = map.get("model") {
            text(model, "source.model", 100)?;
        }
    }
    text(&v["headline"], "headline", 120)?;
    let roles = items(&v["target_roles"], "target_roles", 1, 8)?;
    unique(roles, "target_roles")?;
    for role in roles {
        text(role, "target_roles", 80)?;
    }
    match v["summary"].as_str() {
        Some(s) if s.chars().count() <= 1500 => no_contacts(s, "summary")?,
        _ => return Err("summary: expected up to 1500 characters".into()),
    }
    if let Some(years) = p.get("experience_years").filter(|y| !y.is_null()) {
        if !years
            .as_f64()
            .is_some_and(|y| (0.0..=60.0).contains(&y) && (y * 2.0).fract() == 0.0)
        {
            return Err("experience_years: expected 0 to 60 in steps of 0.5".into());
        }
    }
    let mut names = HashSet::new();
    for skill in items(&v["skills"], "skills", 0, 100)? {
        let map = object(skill, "skills", &["name", "level", "aliases"])?;
        skill_name(&skill["name"], "skills.name")?;
        let name = skill["name"].as_str().unwrap_or_default().to_lowercase();
        if !names.insert(name.trim().to_string()) {
            return Err(format!("skills: \"{}\" is listed twice", name.trim()));
        }
        one_of(&skill["level"], "skills.level", &["основний", "робочий", "базовий"])?;
        if let Some(aliases) = map.get("aliases") {
            let aliases = items(aliases, "skills.aliases", 0, 8)?;
            unique(aliases, "skills.aliases")?;
            for alias in aliases {
                skill_name(alias, "skills.aliases")?;
            }
        }
    }
    for language in items(&v["languages"], "languages", 0, 10)? {
        object(language, "languages", &["name", "level"])?;
        text(&language["name"], "languages.name", 40)?;
        one_of(
            &language["level"],
            "languages.level",
            &["native", "C2", "C1", "B2", "B1", "A2", "A1"],
        )?;
    }
    let location = object(&v["location"], "location", &["country", "country_code", "city"])?;
    text(&v["location"]["country"], "location.country", 60)?;
    if let Some(code) = location.get("country_code") {
        if !code
            .as_str()
            .is_some_and(|s| s.len() == 2 && s.bytes().all(|b| b.is_ascii_uppercase()))
        {
            return Err("location.country_code: expected two capital letters".into());
        }
    }
    if let Some(city) = location.get("city").filter(|c| !c.is_null()) {
        text(city, "location.city", 60)?;
    }
    for (key, max, keys) in [
        ("formats", 3, &["remote", "hybrid", "office"][..]),
        ("levels", 5, &["intern", "junior", "middle", "senior", "lead"][..]),
    ] {
        let list = items(&v[key], key, 1, max)?;
        unique(list, key)?;
        for item in list {
            one_of(item, key, keys)?;
        }
    }
    if let Some(floor) = p.get("salary_floor").filter(|f| !f.is_null()) {
        object(floor, "salary_floor", &["amount", "currency", "period"])?;
        if !floor["amount"].as_f64().is_some_and(|a| a >= 0.0) {
            return Err("salary_floor.amount: expected a number from 0".into());
        }
        if !floor["currency"]
            .as_str()
            .is_some_and(|s| s.len() == 3 && s.bytes().all(|b| b.is_ascii_uppercase()))
        {
            return Err("salary_floor.currency: expected a code such as EUR".into());
        }
        one_of(&floor["period"], "salary_floor.period", &["hour", "month", "year"])?;
    }
    Ok(())
}
/// No file means that the user has not filled in the profile yet.
pub fn load(path: &Path) -> Result<Option<Value>, String> {
    match fs::metadata(path) {
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(None),
        Err(e) => return Err(e.to_string()),
        Ok(m) if m.len() > MAX_BYTES as u64 => return Err("the file is larger than 64 KB".into()),
        Ok(_) => {}
    }
    let data = fs::read_to_string(path).map_err(|e| e.to_string())?;
    let value: Value = serde_json::from_str(&data).map_err(|e| e.to_string())?;
    validate(&value)?;
    Ok(Some(value))
}
/// Writes the whole file through a temporary one, so a reader never sees half of it.
/// The previous version stays next to it as profile.json.bak.
pub fn save(path: &Path, profile: &Value) -> Check {
    validate(profile)?;
    let mut data = serde_json::to_string_pretty(profile).map_err(|e| e.to_string())?;
    data.push('\n');
    if data.len() > MAX_BYTES {
        return Err("the profile is larger than 64 KB".into());
    }
    let dir = path.parent().ok_or("no folder for the profile")?;
    fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    if path.exists() {
        fs::copy(path, path.with_extension("json.bak")).map_err(|e| e.to_string())?;
    }
    let temp = path.with_extension("json.tmp");
    let mut file = fs::File::create(&temp).map_err(|e| e.to_string())?;
    file.write_all(data.as_bytes())
        .and_then(|_| file.sync_all())
        .and_then(|_| fs::rename(&temp, path))
        .map_err(|e| e.to_string())
}
#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    fn example() -> Value {
        serde_json::from_str(include_str!("../../docs/profile/profile.example.json")).unwrap()
    }
    fn with(pointer: &str, value: Value) -> Value {
        let (parent, key) = pointer.rsplit_once('/').unwrap();
        let mut p = example();
        p.pointer_mut(parent).unwrap()[key] = value;
        p
    }
    #[test]
    fn saves_loads_and_keeps_the_previous_version() {
        let d = tempfile::tempdir().unwrap();
        let path = d.path().join("data").join("profile.json");
        assert_eq!(load(&path).unwrap(), None);
        save(&path, &example()).unwrap();
        assert_eq!(load(&path).unwrap(), Some(example()));
        let changed = with("/headline", json!("Nurse"));
        save(&path, &changed).unwrap();
        assert_eq!(load(&path).unwrap(), Some(changed));
        assert_eq!(
            load(&path.with_extension("json.bak")).unwrap(),
            Some(example())
        );
        assert!(!path.with_extension("json.tmp").exists());
    }
    #[test]
    fn an_invalid_profile_does_not_replace_the_file() {
        let d = tempfile::tempdir().unwrap();
        let path = d.path().join("profile.json");
        save(&path, &example()).unwrap();
        assert!(save(&path, &with("/formats", json!([]))).is_err());
        assert_eq!(load(&path).unwrap(), Some(example()));
        fs::write(&path, "{").unwrap();
        assert!(load(&path).is_err());
    }
    #[test]
    fn rejects_what_the_schema_rejects() {
        for (pointer, value) in [
            ("/schema_version", json!(2)),
            ("/updated_at", json!("2026-12-22")),
            ("/updated_at", json!("2026-12-22T10:15:00")),
            ("/extra", json!("x")),
            ("/headline", json!("  ")),
            ("/target_roles", json!([])),
            ("/target_roles", json!(["A", "A"])),
            ("/experience_years", json!(1.3)),
            ("/skills/0/name", json!("a|b")),
            ("/skills/0/level", json!("expert")),
            ("/skills/1/name", json!("python")),
            ("/languages/0/level", json!("fluent")),
            ("/location/country_code", json!("pl")),
            ("/formats", json!(["moon"])),
            ("/levels", json!(["junior", "junior"])),
            ("/salary_floor/currency", json!("euro")),
            ("/source/file_name", json!("a/b.pdf")),
        ] {
            assert!(
                validate(&with(pointer, value.clone())).is_err(),
                "{pointer} = {value}"
            );
        }
        for at in ["2026-12-22T10:15:00Z", "2026-12-22T10:15:00.123Z"] {
            validate(&with("/updated_at", json!(at))).unwrap();
        }
    }
    #[test]
    fn rejects_contacts() {
        for s in ["me@example.org", "https://example.org/cv", "+00 000 000 00 00"] {
            assert!(validate(&with("/summary", json!(s))).is_err(), "{s}");
        }
        validate(&with("/summary", json!("2019-2024: hit@1, 1000 tests"))).unwrap();
    }
}
