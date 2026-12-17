# OpsAgent Evaluation

## Dataset

Evaluation records are stored in `evaluation/results.jsonl`. The repository contains 10 JSON Lines records collected from a local synthetic fault environment.

The evaluation script:

1. captures existing incident thread IDs;
2. injects a selected fault;
3. polls `/incidents` until a new matching alert appears;
4. instructs the operator to approve remediation through the dashboard;
5. polls for a terminal incident status;
6. appends a JSON record containing timing and outcome fields.

The script includes interactive scenarios for application down, database down, persistent failure, high CPU, high memory, high latency, and application errors.

## Metric Definitions

- **Detection-to-record latency:** elapsed time from starting fault injection to detecting and recording a new matching incident. It includes injection duration and the evaluation script's two-second polling overhead.
- **Completion time:** elapsed time from starting fault injection until the incident reaches a terminal status in SQLite. It includes evidence collection, model calls, human approval where applicable, execution, and verification.
- **Verified resolution:** `resolved == true` in the record.
- **Successful remediation execution:** `execution_result.success == true`.
- **No action required:** final status `no_action_required`.
- **Manual intervention:** final status `manual_intervention`.
- **Unresolved:** final status `unresolved`.

## Recorded Results

| Fault scenario | Detection-to-record latency | Completion time | Remediation decision | Execution | Final status |
|---|---:|---:|---|---|---|
| application_down | 26.98 s | 57.47 s | `start_container` / `target-app` | Verified healthy | resolved |
| application_down | 35.23 s | 57.66 s | `start_container` / `target-app` | Verified healthy | resolved |
| high_cpu | 56.86 s | 62.94 s | `no_action` | None | unresolved |
| persistent_failure | 18.36 s | 44.84 s | `restart_container` / `target-app` | Verified healthy | resolved |
| high_memory | 32.76 s | 38.89 s | `no_action` | None | unresolved |
| high_latency | 50.42 s | 56.58 s | `no_action` | None | unresolved |
| application_error | 16.33 s | 38.69 s | `no_action` | None | unresolved |
| high_cpu | 52.88 s | 54.91 s | `manual_intervention` | None | manual_intervention |
| high_memory | 32.69 s | 42.84 s | `no_action` | None | no_action_required |
| high_cpu | 52.77 s | 58.89 s | `no_action` | None | no_action_required |

## Aggregate Summary

- 10 records
- 3 verified resolutions
- 3 successful remediation executions
- 2 current no-action-required incidents
- 1 manual-intervention incident
- 4 unresolved incidents
- 6 no-action remediation plans, including 4 historical records currently labeled unresolved

The 3 successful executions correspond to two application-down starts and one persistent-failure restart. Each record reports a healthy verification result after one attempt.

## Historical Classification

Four high CPU, memory, latency, or application-error records contain `no_action` plans but remain final status `unresolved`. These are historical records collected before the incident classification was improved to return `no_action_required` for no-action plans outside application-down/database-unavailable alerts.

They should be treated as evidence of the historical no-action decision, not rewritten or changed after the fact. The original JSONL data is retained exactly as recorded.
