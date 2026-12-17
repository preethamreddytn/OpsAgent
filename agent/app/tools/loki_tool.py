import httpx
from datetime import datetime, timedelta, timezone
from app.config import LOKI_URL


async def collect_logs(container: str = "target-app"):

    end = datetime.now(timezone.utc)
    start = end - timedelta(minutes=5)

    async with httpx.AsyncClient(timeout=10.0) as client:

        response = await client.get(
            f"{LOKI_URL}/loki/api/v1/query_range",
            params={
                "query": f'{{container="{container}"}} != "GET /metrics"',
                "start": int(start.timestamp() * 1e9),
                "end": int(end.timestamp() * 1e9),
                "limit": 50,
                "direction": "backward"
            }
        )

        response.raise_for_status()

        data = response.json()

        logs = []

        for stream in data["data"]["result"]:
            for timestamp, message in stream["values"]:
                logs.append({
                    "timestamp": timestamp,
                    "message": message
                })

        return logs