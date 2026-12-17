# OpsAgent Agent Workflow

## Overview

OpsAgent uses LangGraph to represent incident handling as a stateful graph. The graph is compiled with `InMemorySaver`, allowing a thread to pause at a human approval interrupt and resume with `Command(resume=decision)`.

## Incoming State

Alert ingestion initializes:

- `alert_name`
- `thread_id`
- `service`
- `severity`
- `description`
- `retry_count`
- `incident_status`

The graph can additionally populate metrics, logs, container status, diagnosis, remediation plan, approval fields, execution and verification results, attempt history, and final status.

## Graph Nodes

| Node | Responsibility |
|---|---|
| `metrics` | Query Prometheus for CPU, memory, HTTP errors, P95 latency, and target availability |
| `logs` | Query Loki for the last five minutes of logs for the alert service |
| `container` | Inspect the named Docker container, including status, exit code, OOM state, restart count, and health |
| `diagnosis` | Produce a structured root cause and confidence between 0 and 1 |
| `remediation` | Produce a structured action, target, reason, expected outcome, and risk level |
| `safety` | Apply deterministic allowed-action, target, confidence, retry, and risk checks |
| `human_approval` | Pause the graph and expose the plan through a LangGraph interrupt |
| `execution` | Re-check health and execute an approved supported Docker action |
| `verification` | Poll the target's HTTP health endpoint five times at three-second intervals |
| `retry` | Store the previous attempt and increment `retry_count` |
| `finalization` | Assign a terminal status and persistable outcome |

## Conditional Routing

### Safety

`safety_check` routes to `human_approval` only when `safety_passed` is true. Otherwise it routes to finalization.

Safety blocks include:

- action outside `restart_container` / `start_container`;
- unsupported target;
- confidence below `0.75`;
- `retry_count >= 3`;
- `risk_level == "high"`;
- no-action or manual-intervention decisions.

No-action and manual-intervention are represented in the plan but are not permitted remediation actions, so the current safety node routes them to finalization.

### Human approval

`approval_check` returns true only when the resume value is exactly `True`. Rejection (`False`) routes directly to finalization.

The approval endpoint validates:

- the human-approval node is live;
- the approval interruption is current;
- the approval ID matches the stored request;
- the approval is less than 300 seconds old when approving.

Rejection does not require the five-minute expiration check, but it still requires a live interrupt and matching approval ID.

### Execution

Before Docker execution, `execution_node` calls the target health endpoint.

- `start_container` is executed only when the health check is not healthy.
- `restart_container` is executed only when the health check is explicitly unhealthy.
- If health already indicates no remediation is needed, execution is skipped.

The Docker tool also verifies supported action and container status before calling Docker.

### Verification

A successful execution enters verification. The implementation performs five checks at three-second intervals and marks resolved on the first healthy result.

If remediation did not execute successfully, verification skips polling and marks the verification result unresolved.

### Retry

`verification_check` routes as follows:

- resolved -> finalization;
- successful execution but unresolved and `retry_count < 2` -> retry;
- unsuccessful execution -> manual intervention;
- retry budget exhausted -> manual intervention.

The retry node records the prior diagnosis, plan, execution result, and verification result, increments `retry_count`, clears approval and execution fields, and marks the incident as investigating. It then returns to metrics, logs, and container nodes in parallel.

Safety separately blocks retry counts at 3, though normal verification routing moves to manual intervention after two retry transitions.

## Finalization

Finalization assigns:

- `resolved` after successful health verification or a no-action decision for `ApplicationDown`/`DatabaseUnavailable` that has a healthy result;
- `no_action_required` for no-action plans on other alerts;
- `manual_intervention` for insufficient evidence or exhausted retry;
- `rejected` after a false approval decision;
- `safety_blocked` for failed safety validation;
- `unresolved` for remaining non-recovery paths.

The `process_incident` task saves initial and final state to SQLite. Approval processing also saves the resumed graph result.

## In-Memory Checkpoint Limitation

`InMemorySaver` keeps active workflow checkpoints in process memory. Backend restart, process loss, or checkpoint eviction can remove a live approval interrupt even if SQLite still shows `awaiting_approval`. The dashboard detects this condition through the live approval endpoint and disables decisions until the backend state is reconciled.
