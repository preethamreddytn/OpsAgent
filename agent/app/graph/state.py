from email.policy import strict
from typing import TypedDict, Any
from xmlrpc.client import Boolean
from pydantic import BaseModel,Field, StrictBool
from typing import Literal


class IncidentState(TypedDict, total=False):

    # Incoming incident
    alert_name: str
    service: str
    severity: str
    description: str

    # Collected evidence
    metrics: dict[str, Any]
    logs: list[dict]
    container_status: dict

    # AI analysis
    root_cause: str
    confidence: float

    # Remediation
    remediation_plan: dict
    approved: bool
    execution_result: dict

    # Recovery
    resolved: bool
    retry_count: int

    #approval
    safety_passed:bool
    saftey_reason:str
    approval_requested_at: float | None 
    #memory
    thread_id:str

    verification_result:dict

    attempt_history:list[dict]

    approval_id: str | None

    incident_status: str

class RootCauseAnalysis(BaseModel):

    root_cause:str=Field(description='Description of the probable cause')

    confidence:float=Field(
        ge=0,
        le=1,
        description='Between 0-1'
    )

class RemediationPlan(BaseModel):
    action:Literal['restart_container','start_container','no_action','manual_intervention']
    target_container:str | None=None
    reason:str=Field(description='reason to choose these action and target container')
    expected_outcome:str=Field(description='what are all the outcomes of these action and action on target container'),
    risk_level:Literal['low','medium','high']

class ApprovalRequest(BaseModel):
    thread_id:str
    approved:StrictBool
    approval_id: str