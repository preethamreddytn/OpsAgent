import time
import threading
from datetime import timezone,datetime

from fastapi import FastAPI,HTTPException
import asyncio
import logging

from .database import get_db_connection
from mysql.connector import Error

from prometheus_fastapi_instrumentator import Instrumentator


from prometheus_fastapi_instrumentator import Instrumentator, metrics

app=FastAPI(title='OpsAgent')




Instrumentator().add(
    metrics.default(
        latency_lowr_buckets=(0.1, 0.5, 1, 2, 5, 10, 15, 30)
    )
).instrument(app).expose(app)

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)s | %(name)s | %(message)s"
)

app_state = {
    "failed": False
}

logger=logging.getLogger("target-app")

@app.get("/")
def home():

    if app_state["failed"]:

        logger.error("Request failed: Application unhealthy")

        raise HTTPException(
            status_code=500,
            detail="Application processing failed"
        )

    logger.info("Home endpoint accessed")

    return {
        "message": "Target application is running"
    }

@app.get("/health")
def health():

    if app_state["failed"]:

        logger.error("Health check failed: Application unhealthy")

        raise HTTPException(
            status_code=503,
            detail="Application is unhealthy"
        )

    logger.info("Health check successful")

    return {
        "status": "healthy",
        "service": "target-app",
        "timestamp": datetime.now(timezone.utc).isoformat()
    }

@app.post('/simulate/app-error')
def app_error():
    logger.error('Application failure: Internal processing error')
    raise HTTPException(
        status_code=500,
        detail='Internal Server Error'
    )

@app.post('/simulate/slow-api')
async def slow_api():
    logger.warning('High latency detected in API processing')

    await asyncio.sleep(10)

    logger.info('delayed request response')

    return{
        'status':'completed',
        'delay':10
    }

def cpu_load(duration):
    end_time=time.monotonic()+ duration

    while time.monotonic() < end_time:
        sum(i*i for i in range(1000))

    logger.info('CPU spike completed')


@app.post('/simulate/cpu-spike')
def cpu_spike():
    logger.info('CPU spike simulation started')

    thread=threading.Thread(
        target=cpu_load,
        args=(60,),
        daemon=True
    )

    thread.start()

    return {
        'status':'completed',
        'duration':60
    }


def memory_load(duration):
    logger.warning("Memory allocation started")

    data = bytearray(200 * 1024 * 1024)

    # Touch each memory page to ensure actual allocation
    for i in range(0, len(data), 4096):
        data[i] = 1

    time.sleep(duration)

    del data

    logger.info("Memory spike completed")


@app.post("/simulate/memory-spike")
def simulate_memory_spike():

    logger.warning("Memory spike simulation started")

    thread = threading.Thread(
        target=memory_load,
        args=(60,),
        daemon=True
    )

    thread.start()

    return {
        "status": "started",
        "memory_mb": 200,
        "duration": 60
    }

@app.post("/simulate/persistent-failure")
def persistent_failure():

    app_state["failed"] = True

    logger.error("Critical failure: Application entered unhealthy state")

    return {
        "status": "failure_injected",
        "recovery_required": True
    }

@app.get("/health/db")
def database_health():

    connection = None

    try:
        connection = get_db_connection()

        if connection.is_connected():
            logger.info("Database health check successful")

            return {
                "status": "healthy",
                "database": "connected"
            }

        raise HTTPException(
            status_code=503,
            detail="Database disconnected"
        )

    except Error as e:

        logger.error(f"Database connection failed: {e}")

        raise HTTPException(
            status_code=503,
            detail="Database unavailable"
        )

    finally:
        if connection is not None:
            connection.close()