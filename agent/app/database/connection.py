import sqlite3
import os

DB_PATH = os.getenv(
    "SQLITE_DB_PATH",
    "/app/data/opsagent.db"
)


def get_db_connection():
    os.makedirs(
        os.path.dirname(DB_PATH),
        exist_ok=True
    )

    connection = sqlite3.connect(DB_PATH)
    connection.row_factory = sqlite3.Row

    return connection

def init_db():
    connection = get_db_connection()

    try:
        connection.execute("""
            CREATE TABLE IF NOT EXISTS incidents (
                thread_id TEXT PRIMARY KEY,
                alert_name TEXT NOT NULL,
                service TEXT NOT NULL,
                severity TEXT,
                incident_status TEXT NOT NULL,
                root_cause TEXT,
                confidence REAL,
                remediation_plan TEXT,
                approved INTEGER,
                execution_result TEXT,
                verification_result TEXT,
                retry_count INTEGER DEFAULT 0,
                attempt_history TEXT,
                resolved INTEGER DEFAULT 0,
                safety_reason TEXT,
                created_at TEXT DEFAULT CURRENT_TIMESTAMP,
                updated_at TEXT DEFAULT CURRENT_TIMESTAMP
            )
        """)

        connection.commit()

    finally:
        connection.close()