import json
from app.database.connection import get_db_connection


def save_incident(state: dict):
    connection = get_db_connection()

    try:
        connection.execute("""
            INSERT INTO incidents (
                thread_id,
                alert_name,
                service,
                severity,
                incident_status,
                root_cause,
                confidence,
                remediation_plan,
                approved,
                execution_result,
                verification_result,
                retry_count,
                attempt_history,
                resolved,
                safety_reason
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)

            ON CONFLICT(thread_id) DO UPDATE SET
                incident_status = excluded.incident_status,
                root_cause = excluded.root_cause,
                confidence = excluded.confidence,
                remediation_plan = excluded.remediation_plan,
                approved = excluded.approved,
                execution_result = excluded.execution_result,
                verification_result = excluded.verification_result,
                retry_count = excluded.retry_count,
                attempt_history = excluded.attempt_history,
                resolved = excluded.resolved,
                safety_reason = excluded.safety_reason,
                updated_at = CURRENT_TIMESTAMP
        """, (
            state["thread_id"],
            state["alert_name"],
            state["service"],
            state.get("severity"),
            state.get("incident_status", "investigating"),
            state.get("root_cause"),
            state.get("confidence"),
            json.dumps(state.get("remediation_plan")),
            state.get("approved"),
            json.dumps(state.get("execution_result")),
            json.dumps(state.get("verification_result")),
            state.get("retry_count", 0),
            json.dumps(state.get("attempt_history", [])),
            state.get("resolved", False),
            state.get("safety_reason")
        ))

        connection.commit()

    finally:
        connection.close()

def deserialize_incident(row):
    incident = dict(row)

    json_fields = [
        "remediation_plan",
        "execution_result",
        "verification_result",
        "attempt_history"
    ]

    for field in json_fields:
        if incident.get(field) is not None:
            incident[field] = json.loads(incident[field])

    for field in ["approved", "resolved"]:
        if incident.get(field) is not None:
            incident[field] = bool(incident[field])

    return incident

def get_incident(thread_id: str):
    connection = get_db_connection()

    try:
        row = connection.execute(
            "SELECT * FROM incidents WHERE thread_id = ?",
            (thread_id,)
        ).fetchone()

        if row is None:
            return None

        return deserialize_incident(row)

    finally:
        connection.close()

def get_all_incidents():
    connection = get_db_connection()

    try:
        rows = connection.execute("""
            SELECT * FROM incidents
            ORDER BY created_at DESC
        """).fetchall()

        return [
            deserialize_incident(row)
            for row in rows
        ]

    finally:
        connection.close()