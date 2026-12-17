import requests
import subprocess
import time
import json
from datetime import datetime, timezone

AGENT_URL = "http://localhost:8001"
TARGET_URL = "http://localhost:8000"


def get_incidents():
    response = requests.get(
        f"{AGENT_URL}/incidents",
        timeout=10
    )
    response.raise_for_status()
    return response.json()["incidents"]


def inject_fault(scenario):

    if scenario == "application_down":
        subprocess.run(
            ["docker", "stop", "target-app"],
            check=True
        )

    elif scenario == "database_down":
        subprocess.run(
            ["docker", "stop", "target-db"],
            check=True
        )
        requests.get(f"{TARGET_URL}/health/db", timeout=15)

    elif scenario == "persistent_failure":
        requests.post(f"{TARGET_URL}/simulate/persistent-failure")
        requests.get(f"{TARGET_URL}/health")

    elif scenario == "high_cpu":
        requests.post(f"{TARGET_URL}/simulate/cpu-spike")

    elif scenario == "high_memory":
        requests.post(f"{TARGET_URL}/simulate/memory-spike")

    elif scenario == "high_latency":

        from concurrent.futures import ThreadPoolExecutor

        def slow_request():
            response = requests.post(
                f"{TARGET_URL}/simulate/slow-api",
                timeout=30
            )
            response.raise_for_status()
            print("Response time:", response.elapsed.total_seconds())

        with ThreadPoolExecutor(max_workers=5) as executor:
            list(executor.map(lambda _: slow_request(), range(15)))

    elif scenario == "application_error":
        requests.post(f"{TARGET_URL}/simulate/app-error")

    else:
        raise ValueError("Unsupported scenario")

def wait_for_incident(existing_ids, alert_name, timeout=120):

    start = time.monotonic()

    while time.monotonic() - start < timeout:

        incidents = get_incidents()

        for incident in incidents:
            if (
                incident["thread_id"] not in existing_ids
                and incident["alert_name"] == alert_name
            ):
                return incident

        time.sleep(2)

    return None

def wait_for_completion(thread_id, timeout=600):

    terminal_statuses = {
        "resolved",
        "unresolved",
        "rejected",
        "safety_blocked",
        "manual_intervention",
        "no_action_required"
    }

    start = time.monotonic()

    while time.monotonic() - start < timeout:

        for incident in get_incidents():

            if incident["thread_id"] == thread_id:

                if incident["incident_status"] in terminal_statuses:
                    return incident

        time.sleep(2)

    return None

def evaluate(scenario, alert_name):

    existing_ids = {
        incident["thread_id"]
        for incident in get_incidents()
    }

    start = time.monotonic()

    inject_fault(scenario)

    incident = wait_for_incident(
        existing_ids,
        alert_name
    )

    if incident is None:
        print("Incident detection timed out")
        return

    latency = time.monotonic() - start

    print("Incident detected")
    print("Detection-to-record latency:", round(latency, 2), "seconds")
    print("Thread ID:", incident["thread_id"])
    print("Status:", incident["incident_status"])

    print("Waiting for incident completion...")
    print("Approve remediation through the dashboard.")

    result = wait_for_completion(incident["thread_id"])

    if result is None:
        print("Evaluation timed out")
        return

    recovery_time = time.monotonic() - start

    report = {
        "scenario": scenario,
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "detection_latency_seconds": round(latency, 2),
        "completion_time_seconds": round(recovery_time, 2),
        "root_cause": result.get("root_cause"),
        "confidence": result.get("confidence"),
        "remediation_plan": result.get("remediation_plan"),
        "execution_result": result.get("execution_result"),
        "verification_result": result.get("verification_result"),
        "resolved": result.get("resolved"),
        "retry_count": result.get("retry_count"),
        "final_status": result.get("incident_status")
    }

    print(json.dumps(report, indent=4))

    with open("evaluation/results.jsonl", "a") as file:
        file.write(json.dumps(report) + "\n")


SCENARIOS = {
    "1": ("application_down", "ApplicationDown"),
    "2": ("database_down", "DatabaseUnavailable"),
    "3": ("persistent_failure", "ApplicationErrors"),
    "4": ("high_cpu", "HighCPUUsage"),
    "5": ("high_memory", "HighMemoryUsage"),
    "6": ("high_latency", "HighAPILatency"),
    "7": ("application_error", "ApplicationErrors")
}

if __name__ == "__main__":

    for key, value in SCENARIOS.items():
        print(f"{key}. {value[0]}")

    choice = input("Select scenario: ")

    if choice in SCENARIOS:
        scenario, alert_name = SCENARIOS[choice]
        evaluate(scenario, alert_name)
    else:
        print("Invalid choice")