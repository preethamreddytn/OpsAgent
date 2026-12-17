import httpx
from app.config import PROMETHEUS_URL


async def query_prometheus(query: str):

    async with httpx.AsyncClient(timeout=10.0) as client:

        response = await client.get(
            f"{PROMETHEUS_URL}/api/v1/query",
            params={"query": query}
        )

        response.raise_for_status()

        data = response.json()

        return data["data"]["result"]


async def collect_metrics():

    queries = {
        "cpu_usage_percent":
            'sum(rate(container_cpu_usage_seconds_total{name="target-app"}[30s])) * 100',

        "memory_usage_mib":
            'container_memory_working_set_bytes{name="target-app"} / 1024 / 1024',

        "http_errors_per_second":
            'sum(rate(http_requests_total{job="target-app",status="5xx"}[1m]))',

        "api_latency_p95":
            'histogram_quantile(0.95, sum by (le) (rate(http_request_duration_seconds_bucket{job="target-app"}[1m])))',

        "application_availability":
            'up{job="target-app"}'
    }

    metrics = {}

    for name, query in queries.items():

        try:
            result = await query_prometheus(query)

            metrics[name] = (
                float(result[0]["value"][1])
                if result else None
            )

        except Exception as e:
            metrics[name] = {"error": str(e)}

    return metrics