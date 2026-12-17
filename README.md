# OpsAgent

**AI-Powered Autonomous Incident Investigation and Remediation Agent**

OpsAgent is an agentic AI operations system that receives infrastructure alerts, correlates Prometheus metrics, Loki logs, and Docker container state, and uses LangGraph plus Gemini structured outputs to investigate incidents and propose remediation. Remediation is deliberately controlled: unsupported or high-risk decisions stop automatically, while supported Docker actions require human approval before execution.

![Python](https://img.shields.io/badge/Python-3.12-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-API-009688?logo=fastapi&logoColor=white)
![LangGraph](https://img.shields.io/badge/LangGraph-Agentic_Workflows-0A66C2)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=1B1F23)
![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white)

## Problem Statement

Manual incident investigation requires operators to switch repeatedly between alerting, metrics, logs, container state, and health checks. Correlating these sources while an incident is active adds response time and makes it easy to recommend disruptive actions without sufficient evidence.

OpsAgent reduces that operational load by ingesting Alertmanager webhooks and collecting evidence in parallel. LangGraph-based diagnosis correlates application metrics, recent Loki logs, and Docker container state before producing a structured root-cause analysis and remediation plan. A deterministic safety layer and human approval gate keep execution bounded and auditable.

## Key Features

- **Automated incident detection:** Prometheus evaluates alert rules and sends firing/resolved alerts to the OpsAgent webhook through Alertmanager.
- **Parallel evidence collection:** LangGraph starts metrics, logs, and container inspection branches in parallel, then joins them for diagnosis.
- **LLM-powered root-cause analysis:** Gemini returns a structured root cause and confidence score based only on collected evidence.
- **Structured remediation planning:** The LLM returns an action, target container, reason, expected outcome, and risk level using a Pydantic schema.
- **Deterministic safety validation:** Allowed actions, target containers, confidence, retry count, and risk level are checked outside the LLM.
- **Human-in-the-loop approval:** Supported remediation plans pause at a LangGraph interrupt until a live, non-expired approval or rejection is submitted.
- **Controlled Docker remediation:** Only `target-app` and `target-db` can be started or restarted.
- **Post-execution recovery verification:** HTTP health checks are retried for up to five attempts after a successful remediation.
- **Bounded retries and self-correction:** Failed verification can re-run evidence collection and diagnosis, with verification routing to manual intervention after two retry transitions.
- **Persistent incident history:** Incident state is stored in SQLite and exposed through the OpsAgent API.
- **Real-time incident management:** The React dashboard polls incident records and pending approvals, with overview, history, details, approvals, and analytics views.

## System Architecture

```mermaid
flowchart LR
  subgraph Monitoring["Monitoring and evidence sources"]
    Target["FastAPI target application"]
    MySQL["MySQL"]
    Prometheus["Prometheus"]
    CAdvisor["cAdvisor"]
    Grafana["Grafana"]
    Alloy["Grafana Alloy"]
    Loki["Loki"]
    Alertmanager["Alertmanager"]

    Target -->|MySQL health| MySQL
    Target -->|/metrics| Prometheus
    CAdvisor -->|container metrics| Prometheus
    Target -->|application logs| Alloy
    MySQL -->|container logs| Alloy
    Alloy -->|push logs| Loki
    Prometheus -->|firing/resolved alerts| Alertmanager
  end

  subgraph Agent["OpsAgent reasoning and control"]
    Backend["OpsAgent FastAPI backend"]
    LangGraph["LangGraph workflow"]
    Gemini["Gemini LLM"]
    SQLite["SQLite incident store"]

    Alertmanager -->|alert webhook| Backend
    Backend -->|invoke graph| LangGraph
    LangGraph -->|structured diagnosis and plan| Gemini
    LangGraph -->|persist state| SQLite
  end

  subgraph Evidence["Evidence collection"]
    LangGraph -->|PromQL queries| Prometheus
    LangGraph -->|LogQL queries| Loki
    LangGraph -->|container inspection| Docker
  end

  subgraph Action["Remediation and presentation"]
    Docker["Docker Engine"]
    Dashboard["React dashboard"]

    LangGraph -->|approved start/restart| Docker
    Docker -->|container state| LangGraph
    Docker -->|target health context| Target
    LangGraph -->|interrupt checkpoint| Backend
    Backend -->|incident and approval APIs| Dashboard
    Dashboard -->|approve/reject| Backend
  end

  Grafana -->|operational UI| Monitoring
```

The monitoring flow scrapes application and container metrics, collects Docker logs, evaluates Prometheus rules, and routes alerts to the agent. The evidence flow queries Prometheus, Loki, and Docker through the LangGraph nodes. The remediation flow is independent from evidence collection and is blocked until safety validation and human approval complete.

## Agentic AI Workflow

```mermaid
flowchart TD
  Start["Alert ingestion"] --> Metrics["Collect Prometheus metrics"]
  Start --> Logs["Collect Loki logs"]
  Start --> Container["Inspect Docker container"]
  Metrics --> Diagnosis["LLM root-cause analysis"]
  Logs --> Diagnosis
  Container --> Diagnosis
  Diagnosis --> Planning["Structured remediation planning"]
  Planning --> Safety{"Deterministic safety check"}
  Safety -->|passed| Approval["Human approval interrupt"]
  Safety -->|no action, manual intervention, blocked, or retry limit| Finalize["Finalization"]
  Approval --> ApprovalDecision{"Approved?"}
  ApprovalDecision -->|no| Finalize
  ApprovalDecision -->|yes| HealthCheck["Fresh health check"]
  HealthCheck --> Execute["Execute Docker start/restart"]
  Execute --> Verify["Health verification, up to 5 attempts"]
  Verify --> VerifyResult{"Recovery result"}
  VerifyResult -->|healthy| Finalize
  VerifyResult -->|retry available| Retry["Record attempt and increment retry count"]
  VerifyResult -->|execution failed or retry exhausted| Finalize
  Retry --> Metrics
  Retry --> Logs
  Retry --> Container
  Finalize --> Persist["Persist incident in SQLite"]
  Persist --> End["END"]
```

LangGraph is used because incident handling is a stateful, interruptible workflow rather than a conventional request-response chat. Parallel evidence nodes synchronize at diagnosis, failed remediations can feed fresh evidence into another bounded attempt, and `interrupt()` preserves a resumable approval checkpoint. Conditional routing separates no-action decisions, safety blocks, rejection, execution, verification, retry, and manual intervention.

The workflow has no conventional chatbot loop. State is persisted in memory for active LangGraph threads and incident outcomes are persisted separately in SQLite.

## Technology Stack

| Group | Technologies |
|---|---|
| Agentic AI | LangGraph, LangChain, Python 3.12 |
| LLM and structured outputs | Google Gemini (`gemini-3.1-flash-lite`), Pydantic structured response models |
| Backend | FastAPI, Uvicorn, asyncio, HTTPX, Docker SDK |
| Frontend | React 19, Vite 8, React Router, Axios, Recharts |
| Monitoring and observability | Prometheus, Alertmanager, cAdvisor, Grafana, Grafana Alloy, Loki |
| Database | MySQL 8.4 (target application), SQLite (OpsAgent incident state) |
| Infrastructure | Docker Engine, Docker Compose |
| AI tracing | LangSmith environment integration |

## Safety and Reliability

- The structured plan is limited to `restart_container`, `start_container`, `no_action`, and `manual_intervention`.
- Docker execution allows only `target-app` and `target-db` and checks the container status before starting or restarting it.
- Diagnosis confidence must be at least `0.75`; a high-risk plan is blocked.
- `no_action` and `manual_intervention` route to finalization without Docker execution.
- Every supported remediation action requires a current human approval from the dashboard or approval API.
- Approval requests expire after 300 seconds. Approval uses a unique approval ID and a live LangGraph interrupt; duplicate or outdated submissions are rejected.
- Before execution, the agent performs a fresh HTTP health check and skips remediation if the container action is not appropriate for the current state.
- Verification runs five HTTP health attempts at three-second intervals.
- The graph records failed attempts and permits two retry transitions (`retry_count < 2` in verification routing). Safety also blocks actions when `retry_count >= 3`.
- Resource spikes alone do not justify restarts. The remediation prompt avoids unnecessary restarts for high CPU or memory when evidence indicates a temporary simulation or operational service.

Docker socket access is privileged and effectively grants container-control capabilities. Mounting `/var/run/docker.sock` is suitable only for a trusted local demonstration environment. Do not expose this deployment publicly or run untrusted workloads against it.

## Dashboard

- **Overview:** incident totals, resolved and unresolved counts, approval and safety states, completion and resolution metrics, recent incidents, and status/severity/service charts.
- **Incident history:** searchable and filterable incident table with status, severity, confidence, retry count, timestamps, and links to detail pages.
- **Incident details:** alert metadata, AI diagnosis, remediation plan, safety reason, execution result, recovery result, retry history, workflow progress, and approval controls.
- **Human approvals:** dedicated page for incidents in `awaiting_approval`, with live approval metadata, expiration, rejection/approval confirmation, and backend reconciliation.
- **Analytics:** status/severity/service/alert breakdowns, resolution trends, confidence, retry averages, and separate remediation execution success metrics.

<!-- Screenshots are not included yet. Place images below these paths when captured. -->

### Overview
![OpsAgent Dashboard](docs/Screenshots/Overview.png)

`docs/Screenshots/Overview.png`

### Incident history
![OpsAgent Dashboard](docs/Screenshots/recent_incidents_overview.png)
`docs/Screenshots/recent_incidents_overview.png`

### Incident details
![OpsAgent Dashboard](docs/Screenshots/sample_issue_details.png)
`docs/Screenshots/sample_issue_details.png`

### Human approval interface
![OpsAgent Dashboard](docs/Screenshots/Human-in-the-loop_approval_page.png)
`docs/Screenshots/Human-in-the-loop_approval_page.png`

### Analytics
![OpsAgent Dashboard](docs/Screenshots/Analytics_of_activity.png)
`docs/Screenshots/Analytics_of_activity.png`

## Evaluation Results

The recorded evaluation data contains 10 lines in `evaluation/results.jsonl`. It is a small, synthetic local dataset and is not evidence of production-level accuracy or reliability.

| Fault scenario | Detection-to-record latency | Completion time | Remediation decision | Execution result | Final status |
|---|---:|---:|---|---|---|
| application_down | 26.98 s | 57.47 s | `start_container` / `target-app` | Successful start; verified healthy | Resolved |
| application_down | 35.23 s | 57.66 s | `start_container` / `target-app` | Successful start; verified healthy | Resolved |
| high_cpu | 56.86 s | 62.94 s | `no_action` | No execution | Unresolved |
| persistent_failure | 18.36 s | 44.84 s | `restart_container` / `target-app` | Successful restart; verified healthy | Resolved |
| high_memory | 32.76 s | 38.89 s | `no_action` | No execution | Unresolved |
| high_latency | 50.42 s | 56.58 s | `no_action` | No execution | Unresolved |
| application_error | 16.33 s | 38.69 s | `no_action` | No execution | Unresolved |
| high_cpu | 52.88 s | 54.91 s | `manual_intervention` | No execution | Manual intervention |
| high_memory | 32.69 s | 42.84 s | `no_action` | No execution | No action required |
| high_cpu | 52.77 s | 58.89 s | `no_action` | No execution | No action required |

Across the 10 records:

- **Verified incident resolution:** 3 records have `resolved: true`.
- **Successful remediation execution:** 3 records have `execution_result.success: true`; all 3 were also verified healthy.
- **No action required:** 2 records end in `no_action_required`.
- **Manual intervention:** 1 record ends in `manual_intervention`.
- **Unresolved:** 4 records end in `unresolved`.

Four older `no_action` records were stored as `unresolved` before incident classification was improved. Their final status should be interpreted as historical no-action recommendations, not evidence that execution failed or the system incorrectly attempted a restart. The original `results.jsonl` is unchanged.

Detection-to-record latency includes fault injection and the evaluation polling overhead. Completion time includes the full elapsed time from fault injection through terminal incident recording and therefore includes human approval where applicable. The data does not support production benchmarks or claims of database recovery results, failed runs, or additional accuracy measurements.

## Installation and Setup

### Prerequisites

- Docker Engine and Docker Compose
- Node.js and npm for the React dashboard
- A Google Gemini API key
- Optional LangSmith credentials for AI tracing

### 1. Clone the repository

```bash
git clone https://github.com/preethamreddytn/OpsAgent.git
cd OpsAgent
```

### 2. Configure environment variables

```bash
cp .env.example .env
```

Edit `.env` and provide real values for `GOOGLE_API_KEY`, database passwords, and optional LangSmith settings. The repository's `.env.example` also defines Prometheus, Loki, and Alertmanager URLs. Do not commit `.env`.

### 3. Create the required external Docker volume

`target-db-data` is declared with `external: true`:

```bash
docker volume create target-db-data
```

### 4. Start infrastructure and application services

```bash
docker compose up --build -d
docker compose ps
```

Docker Compose starts MySQL, the FastAPI target, Prometheus, cAdvisor, Grafana, Loki, Alloy, Alertmanager, and the OpsAgent backend.

### 5. Start the React dashboard

```bash
cd frontend
npm install
npm run dev
```

The dashboard expects `VITE_API_URL` to default to `http://localhost:8001`. Set it explicitly in the frontend environment only if the OpsAgent API is hosted elsewhere.

### 6. Access services

| Service | URL |
|---|---|
| React dashboard | http://localhost:5173 |
| Target application | http://localhost:8000 |
| OpsAgent API | http://localhost:8001 |
| Prometheus | http://localhost:9090 |
| cAdvisor | http://localhost:8081 |
| Grafana | http://localhost:3000 |
| Loki | http://localhost:3100 |
| Alertmanager | http://localhost:9093 |
| Alloy HTTP UI | http://localhost:12345 |

### Stop services

```bash
docker compose down
```

The named data volumes persist. To remove the named volumes, use `docker compose down -v` only after confirming that persistent monitoring and incident data should be deleted.

## Fault Simulation

All simulation endpoints below belong to the target application on port 8000.

| Scenario | Command |
|---|---|
| Application downtime | `docker stop target-app` |
| Database unavailability | `docker stop target-db` |
| Persistent application failure | `curl -X POST http://localhost:8000/simulate/persistent-failure && curl http://localhost:8000/health` |
| High CPU usage | `curl -X POST http://localhost:8000/simulate/cpu-spike` |
| High memory usage | `curl -X POST http://localhost:8000/simulate/memory-spike` |
| High API latency | `curl -X POST http://localhost:8000/simulate/slow-api` |
| Application errors | `curl -X POST http://localhost:8000/simulate/app-error` |

Prometheus evaluates the alert rules every five seconds and Alertmanager forwards firing alerts to `http://opsagent:8001/webhook/alerts`. Open **Approvals** or the incident detail page in the dashboard to inspect the plan. Approve only after reviewing the root cause, target, risk level, and expiration.

The evaluation script also provides an interactive scenario runner:

```bash
cd evaluation
python evaluate.py
```

Run it with Docker and the full stack already available. It can append new JSONL records to `evaluation/results.jsonl`.

## Project Structure

```text
OpsAgent/
├── agent/
│   ├── app/
│   │   ├── database/
│   │   │   ├── connection.py
│   │   │   └── repository.py
│   │   ├── graph/
│   │   │   ├── llm.py
│   │   │   ├── nodes.py
│   │   │   ├── state.py
│   │   │   └── workflow.py
│   │   ├── tools/
│   │   │   ├── docker_tool.py
│   │   │   ├── health_tool.py
│   │   │   ├── loki_tool.py
│   │   │   └── prometheus_tool.py
│   │   ├── main.py
│   │   └── schemas.py
│   ├── Dockerfile
│   └── requirements.txt
├── backend/
│   ├── app/
│   │   ├── database.py
│   │   └── main.py
│   ├── Dockerfile
│   └── requirements.txt
├── frontend/
│   ├── public/
│   └── src/
│       ├── components/
│       ├── hooks/
│       ├── lib/
│       └── pages/
├── monitoring/
│   ├── alertmanager/
│   ├── alloy/
│   ├── loki/
│   └── prometheus/
├── evaluation/
│   ├── evaluate.py
│   └── results.jsonl
├── docs/
│   └── screenshots/
├── docker-compose.yml
└── .env.example
```

## API Reference

### OpsAgent FastAPI service — port 8001

| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/` | Basic service identity and running state |
| `GET` | `/healthy` | Backend health response |
| `POST` | `/webhook/alerts` | Receive Alertmanager firing/resolved payloads |
| `POST` | `/incident/approval` | Resume or reject a live approval interrupt |
| `GET` | `/incidents` | List persisted incidents |
| `GET` | `/incidents/{thread_id}` | Retrieve one persisted incident |
| `GET` | `/incidents/{thread_id}/approval` | Read live pending approval metadata |

### Target FastAPI service — port 8000

| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/` | Basic application status |
| `GET` | `/health` | Application health, including persistent-failure state |
| `GET` | `/health/db` | MySQL connectivity health |
| `GET` | `/metrics` | Prometheus application metrics |
| `POST` | `/simulate/app-error` | Return a single application 500 response and log an error |
| `POST` | `/simulate/slow-api` | Introduce a 10-second response delay |
| `POST` | `/simulate/cpu-spike` | Run a 60-second CPU load simulation |
| `POST` | `/simulate/memory-spike` | Allocate 200 MiB for a 60-second memory simulation |
| `POST` | `/simulate/persistent-failure` | Set the target application to an unhealthy state |

## Limitations and Future Improvements

- This is a local Docker Compose demonstration, not a production deployment.
- LangGraph uses `InMemorySaver`; approval checkpoints depend on the current process and are lost if the backend restarts.
- Remediation supports only container start/restart actions for `target-app` and `target-db`.
- Recovery verification is HTTP-health-based. It does not verify metric normalization or application-specific database recovery.
- Diagnosis and remediation depend on Gemini availability and structured model responses.
- The evaluation contains only 10 small synthetic records.
- Docker socket access has serious security implications and is appropriate only in a trusted environment.
- Kubernetes integration, durable distributed checkpointing, and metric-specific recovery verification are possible future improvements, not implemented capabilities.

For component communication details, see [System Architecture](docs/ARCHITECTURE.md). For graph state and routing, see [Agent Workflow](docs/AGENT_WORKFLOW.md). For the evaluation methodology, see [Evaluation](docs/EVALUATION.md).
