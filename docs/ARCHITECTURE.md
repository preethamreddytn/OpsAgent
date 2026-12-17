# OpsAgent System Architecture

## Scope

OpsAgent is a Docker Compose-based incident investigation system. It combines an instrumented FastAPI target, Prometheus/cAdvisor/Alloy monitoring, Loki log storage, Alertmanager webhook delivery, a LangGraph agent, SQLite persistence, and a React dashboard.

## Component Communication

```mermaid
flowchart LR
  Target["target-app<br/>FastAPI"] -->|MySQL connection| DB["target-db<br/>MySQL 8.4"]
  Target -->|GET /metrics every 5s| Prometheus["Prometheus"]
  CAdvisor["cAdvisor"] -->|container metrics| Prometheus
  Target -->|Docker stdout/stderr| Alloy["Grafana Alloy"]
  DB -->|Docker stdout/stderr| Alloy
  Alloy -->|push| Loki["Loki"]
  Prometheus -->|alert rules| Alertmanager["Alertmanager"]
  Alertmanager -->|POST /webhook/alerts| Backend["OpsAgent backend<br/>FastAPI"]
  Backend -->|workflow.invoke| Graph["LangGraph"]
  Graph -->|PromQL| Prometheus
  Graph -->|LogQL| Loki
  Graph -->|Docker API| Docker["Docker Engine"]
  Graph -->|diagnosis and plan| Gemini["Gemini LLM"]
  Graph -->|health HTTP| Target
  Graph -->|incident state| SQLite["SQLite /app/data/opsagent.db"]
  Backend -->|incident APIs| Dashboard["React dashboard"]
  Dashboard -->|POST approval| Backend
```

## Monitoring Plane

- **FastAPI target:** exposes `/health`, `/health/db`, `/metrics`, and fault simulation endpoints.
- **MySQL:** stores target-service data and is represented as `target-db`; Compose waits for MySQL health before starting `target-app`.
- **Prometheus:** scrapes `target-app:8000/metrics` and cAdvisor every five seconds and evaluates rules for CPU, memory, latency, application errors, application availability, and database health.
- **cAdvisor:** reports container resource and lifecycle metrics, exposed on port 8081.
- **Grafana:** runs on port 3000 as the operational metrics UI.
- **Grafana Alloy:** discovers Docker containers through the Docker socket and forwards Docker logs to Loki.
- **Loki:** stores logs in its filesystem-backed TSDB setup.
- **Alertmanager:** groups alerts and sends firing/resolved webhooks to `opsagent:8001/webhook/alerts`.

## Agent Plane

The OpsAgent backend receives alert payloads, creates a thread ID from the Alertmanager fingerprint and start time, deduplicates firing alerts in process, and starts `process_incident` as a FastAPI background task.

Inside LangGraph:

1. Metrics, Loki logs, and Docker container inspection execute as parallel branches.
2. Diagnosis combines these sources and asks Gemini for a root cause and confidence.
3. Remediation planning asks Gemini for an allowed action and target.
4. Safety validation applies deterministic checks.
5. Approval pauses the graph through LangGraph `interrupt()`.
6. Execution uses the Docker SDK after a fresh HTTP health check.
7. Verification retries HTTP health up to five attempts.
8. Retry branches return to all three evidence collectors.
9. Finalization returns a terminal incident status.

## Persistence

Incident records use SQLite at `/app/data/opsagent.db` inside the OpsAgent container. Compose mounts `opsagent-data` at `/app/data`, providing persistence across container recreation.

The SQLite table stores alert metadata, diagnosis, confidence, plan, approval, execution, verification, retry count, attempt history, resolved state, safety reason, and timestamps.

LangGraph itself uses `InMemorySaver`, so active approval checkpoints and graph state are process-local. The incident database is an outcome/state snapshot, not a durable LangGraph checkpoint store.

## Remediation Plane

The Docker SDK can address only `target-app` and `target-db`; the implementation permits `start_container` and `restart_container`.

Before execution, the agent checks:

- remediation action is supported;
- target container is allowed;
- diagnosis confidence is at least 0.75;
- retry count is below 3;
- risk level is not `high`;
- the human approved;
- a fresh health check indicates that the selected action is appropriate.

Docker socket access is mounted into both OpsAgent and Alloy. It is read-only in Alloy, while the OpsAgent mount enables container operations. In Compose, both mounts expose privileged host container control or discovery capabilities.

## Presentation Plane

The React application has no direct monitoring database access. It polls the OpsAgent incident API every seven seconds and retrieves live approval details from the backend.

Routes are:

- `/` overview;
- `/incidents` history;
- `/incidents/:threadId` incident details;
- `/approvals` pending approvals;
- `/analytics` stored-record analytics.
