from fastapi import FastAPI,BackgroundTasks,HTTPException
import logging
from app.graph.state import ApprovalRequest, IncidentState
from app.graph.nodes import approval_node
from app.schemas import AlertPayload
from app.tools.prometheus_tool import collect_metrics
from app.tools.loki_tool import collect_logs
from app.tools.docker_tool import inspect_container
from app.graph.workflow import workflow
from app.tools.docker_tool import execute_remediation
from langgraph.types import Command
from contextlib import asynccontextmanager
from app.database.connection import init_db
from fastapi.middleware.cors import CORSMiddleware
import asyncio
import time

from app.database.repository import (
    save_incident,
    get_incident,
    get_all_incidents
)

@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    yield

app=FastAPI(title='Opsagent backend ',lifespan=lifespan)
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)s | %(message)s"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=False,
    allow_methods=["GET", "POST"],
    allow_headers=["*"]
)

logger = logging.getLogger("opsagent")
approval_lock=asyncio.Lock()

@app.get('/')
def home():
    return {
        'service':'OpsAgent',
        'state':'running'
    }

@app.get('/healthy')
def healthy():
    return{
        'status':'Healthy'
    }





 

async def process_incident(initial_state: dict):
    try:
        config = {
            'configurable': {
                'thread_id': initial_state['thread_id']
            }
        }

        await asyncio.to_thread(
            save_incident, initial_state
        )

        result = await workflow.ainvoke(
            initial_state,
            config=config
        )

        await asyncio.to_thread(
            save_incident, result
        )

        logger.info(result)

    except Exception:
        logger.exception("Incident processing failed")
        

processed_alerts=set()
@app.post("/webhook/alerts")
async def receive_alerts(payload: AlertPayload,background_tasks: BackgroundTasks):

    for alert in payload.alerts :
        incident_id=(alert.fingerprint,alert.startsAt)
        thread_id=f"{alert.fingerprint}_{alert.startsAt.isoformat()}"
        if alert.status=='firing' and incident_id not in processed_alerts:

            processed_alerts.add(incident_id)

            
            initial_state={
                "alert_name": alert.labels.get("alertname"),
                "thread_id":thread_id,
                "service": alert.labels.get("service"),
                "severity": alert.labels.get("severity"),
                "description": alert.annotations.get("description", ""),
                "retry_count": 0,
                'incident_status': 'investigating'
            }

        

        

            background_tasks.add_task(
                process_incident,
                initial_state
            )

        elif alert.status == "resolved":
            logger.info("Alert resolved")

    return {
        "status": "received",
        "alert_count": len(payload.alerts)
    }

@app.post('/incident/approval')
async def incident_approval(payload:ApprovalRequest):
    config={'configurable':{'thread_id':payload.thread_id}}
    
    async with approval_lock:
        
        snapshot=await workflow.aget_state(config) 
        requested_at = snapshot.values.get('approval_requested_at')
        if ('human_approval' not in snapshot.next or not any(task.interrupts for task in snapshot.tasks)):
            raise HTTPException(
                status_code=409,
                detail="Incident is not awaiting approval"
            )
        if payload.approved is True:
            if requested_at is None or time.time() - requested_at > 300:
                raise HTTPException(
                    status_code=409,
                    detail="Approval request has expired"
                )

        if snapshot.values.get('approval_id') != payload.approval_id:
            raise HTTPException(
                status_code=409,
                detail="Invalid or outdated approval ID"
            )

        result=await workflow.ainvoke(
            Command(resume=payload.approved),
            config=config
        )
        await asyncio.to_thread(save_incident, result)

        return {
            'thread_id':payload.thread_id,
            'approved':payload.approved,
            'execution_result':result.get('execution_result'),
            'resolved':result.get('resolved'),
            'verification_result':result.get('verification_result'),
            'incident_status': result.get('incident_status'),
            'interrupts': [
                    item.value
                    for item in result.get('__interrupt__', [])
                ],

            'retry_count': result.get('retry_count', 0),
            'attempt_history': result.get('attempt_history', []),
            'remediation_plan': result.get('remediation_plan'),
            'safety_reason': result.get('safety_reason'),
        }

@app.get('/incidents')
async def incidents():
    records = await asyncio.to_thread(
        get_all_incidents
    )

    return {
        'total': len(records),
        'incidents': records
    }

@app.get('/incidents/{thread_id}')
async def incident_details(thread_id: str):

    record = await asyncio.to_thread(
        get_incident, thread_id
    )

    if record is None:
        raise HTTPException(
            status_code=404,
            detail="Incident not found"
        )

    return record

@app.get('/incidents/{thread_id}/approval')
async def pending_approval(thread_id: str):

    config = {
        'configurable': {
            'thread_id': thread_id
        }
    }

    snapshot = await workflow.aget_state(config)

    if 'human_approval' not in snapshot.next:
        raise HTTPException(
            status_code=404,
            detail="No pending approval"
        )

    for task in snapshot.tasks:
        for item in task.interrupts:
            return {
                **item.value,
                "approval_id": snapshot.values.get("approval_id"),
                "approval_requested_at": snapshot.values.get("approval_requested_at"),
                "approval_expires_at": (
                    snapshot.values["approval_requested_at"] + 300
                    if snapshot.values.get("approval_requested_at") is not None
                    else None
                ),
            }

    raise HTTPException(
        status_code=404,
        detail="No pending approval"
    )



