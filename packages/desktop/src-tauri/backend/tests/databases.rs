use std::{fs, path::Path, sync::Arc};

use backend::{SnapshotFolder, SqlStatement, SqliteFile};
use chrono::{DateTime, Utc};
use serde_json::{Value, json};
use tempfile::tempdir;

fn statement(sql: &str, params: Vec<Value>) -> SqlStatement {
    SqlStatement { sql: sql.to_owned(), params }
}

fn open_with_table(folder: &Path) -> SqliteFile {
    let database = SqliteFile::open(&folder.join("library.db")).unwrap();
    database.query(&statement("CREATE TABLE a (x)", vec![])).unwrap();
    database
}

#[test]
fn runs_a_batch_in_one_transaction_and_returns_each_statements_rows() {
    let folder = tempdir().unwrap();
    let database = open_with_table(folder.path());
    let insert = || statement("INSERT INTO a VALUES (?) RETURNING x", vec![json!(1)]);

    let results = database.batch(&[statement("SELECT x FROM a", vec![]), insert()]).unwrap();
    assert_eq!(json!(results), json!([[], [[1]]]));

    let failure = database.batch(&[insert(), statement("nonsense", vec![])]).unwrap_err();
    assert!(failure.to_string().contains("syntax error"));

    let rows = database.query(&statement("SELECT x FROM a", vec![])).unwrap();
    assert_eq!(json!(rows), json!([[1]]));
}

#[test]
fn keeps_the_values_it_was_given() {
    let folder = tempdir().unwrap();
    let database = open_with_table(folder.path());
    let values = [json!(null), json!("text"), json!(1_798_412_032_091_i64), json!(0.25)];
    for value in values {
        let rows = database.query(&statement("SELECT ?", vec![value.clone()])).unwrap();
        assert_eq!(rows, [[value]]);
    }
    assert!(database.query(&statement("SELECT ?", vec![json!([1])])).is_err());
}

fn time(text: &str) -> DateTime<Utc> {
    text.parse().unwrap()
}

#[test]
fn takes_one_snapshot_a_day_and_keeps_a_week_of_them_and_every_pre_migration_one() {
    let folder = tempdir().unwrap();
    let library = Arc::new(open_with_table(folder.path()));
    library.query(&statement("INSERT INTO a VALUES ('kept')", vec![])).unwrap();
    let snapshot_folder = folder.path().join("snapshots");
    let snapshots = SnapshotFolder::create(snapshot_folder.clone(), library).unwrap();

    snapshots.take_before_migration(1, time("2026-11-30T09:00:00Z")).unwrap();
    for day in 1..=9 {
        snapshots.take_daily(time(&format!("2026-12-0{day}T08:00:00Z"))).unwrap();
        snapshots.take_daily(time(&format!("2026-12-0{day}T20:00:00Z"))).unwrap();
    }

    let entries = fs::read_dir(&snapshot_folder).unwrap();
    let mut names: Vec<_> = entries.map(|entry| entry.unwrap().file_name().into_string().unwrap()).collect();
    names.sort();
    assert_eq!(names.len(), 8);
    assert_eq!(names[0], "library-2026-12-03.db");
    assert_eq!(names[7], "library-before-v2-2026-11-30T09-00-00-000Z.db");

    let copy = SqliteFile::open(&snapshot_folder.join(&names[0])).unwrap();
    let rows = copy.query(&statement("SELECT x FROM a", vec![])).unwrap();
    assert_eq!(json!(rows), json!([["kept"]]));
}
