use std::{
    path::Path,
    sync::{Mutex, MutexGuard, PoisonError},
};

use rusqlite::{Connection, TransactionBehavior, params_from_iter, types::Value as SqlValue, types::ValueRef};
use serde::Deserialize;
use serde_json::Value;

use crate::{Error, Result};

/// One value for each selected column, in order.
pub type SqlRow = Vec<Value>;

#[derive(Debug, Deserialize)]
pub struct SqlStatement {
    pub sql: String,
    #[serde(default)]
    pub params: Vec<Value>,
}

pub struct SqliteFile {
    connection: Mutex<Connection>,
}

impl SqliteFile {
    pub fn open(path: &Path) -> Result<Self> {
        let connection = Connection::open(path)?;
        connection.execute_batch(
            "PRAGMA journal_mode = WAL;
             PRAGMA foreign_keys = ON;
             PRAGMA busy_timeout = 5000;",
        )?;
        Ok(Self { connection: Mutex::new(connection) })
    }

    pub fn query(&self, statement: &SqlStatement) -> Result<Vec<SqlRow>> {
        run(&self.lock(), statement)
    }

    /// Runs every statement in one transaction: all of them apply, or none do.
    pub fn batch(&self, statements: &[SqlStatement]) -> Result<Vec<Vec<SqlRow>>> {
        let mut connection = self.lock();
        // Dropping it without a commit rolls it back.
        let transaction = connection.transaction_with_behavior(TransactionBehavior::Immediate)?;
        let results = statements.iter().map(|statement| run(&transaction, statement)).collect::<Result<_>>()?;
        transaction.commit()?;
        Ok(results)
    }

    pub fn copy_to(&self, path: &Path) -> Result<()> {
        self.lock().execute("VACUUM INTO ?", [path.to_string_lossy()])?;
        Ok(())
    }

    fn lock(&self) -> MutexGuard<'_, Connection> {
        // A panic can't leave a transaction half done, since unwinding rolls it back.
        self.connection.lock().unwrap_or_else(PoisonError::into_inner)
    }
}

fn run(connection: &Connection, SqlStatement { sql, params }: &SqlStatement) -> Result<Vec<SqlRow>> {
    let params = params.iter().map(to_sql).collect::<Result<Vec<_>>>()?;
    let mut statement = connection.prepare(sql)?;
    let column_count = statement.column_count();
    let mut rows = statement.query(params_from_iter(params))?;

    let mut results = Vec::new();
    while let Some(row) = rows.next()? {
        let values = (0..column_count).map(|column| from_sql(row.get_ref(column)?));
        results.push(values.collect::<Result<SqlRow>>()?);
    }
    Ok(results)
}

fn to_sql(value: &Value) -> Result<SqlValue> {
    let unsupported = || Error::UnsupportedValue(value.clone());
    match value {
        Value::Null => Ok(SqlValue::Null),
        Value::String(text) => Ok(SqlValue::Text(text.clone())),
        Value::Number(number) => match number.as_i64() {
            Some(integer) => Ok(SqlValue::Integer(integer)),
            None => number.as_f64().map(SqlValue::Real).ok_or_else(unsupported),
        },
        _ => Err(unsupported()),
    }
}

fn from_sql(value: ValueRef<'_>) -> Result<Value> {
    match value {
        ValueRef::Null => Ok(Value::Null),
        ValueRef::Integer(integer) => Ok(integer.into()),
        ValueRef::Real(real) => Ok(real.into()),
        ValueRef::Text(text) => Ok(String::from_utf8_lossy(text).into()),
        ValueRef::Blob(_) => Err(Error::BinaryColumn),
    }
}
