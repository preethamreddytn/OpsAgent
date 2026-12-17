from langgraph.graph import StateGraph, START, END
from app.graph.state import IncidentState
from langgraph.checkpoint.memory import InMemorySaver
from app.graph.nodes import metrics_node,logs_node,container_node,diagnosis_node,remediation_node, retry_node,safety_node,approval_node,safety_check,execution_node,approval_check,verification_node,retry_node,verification_check,finalization_node

checkpointer=InMemorySaver()

graph=StateGraph(IncidentState)

graph.add_node('metrics',metrics_node)
graph.add_node('logs',logs_node)
graph.add_node('container',container_node)
graph.add_node('diagnosis',diagnosis_node)
graph.add_node('remediation',remediation_node)
graph.add_node('safety',safety_node)
graph.add_node('human_approval',approval_node)
graph.add_node('execution',execution_node)
graph.add_node('verification',verification_node)
graph.add_node('retry',retry_node)
graph.add_node('finalization',finalization_node)

graph.add_edge(START,'metrics')
graph.add_edge(START,'logs')
graph.add_edge(START,'container')
graph.add_edge(['metrics','logs','container'],'diagnosis')
graph.add_edge('diagnosis','remediation')
graph.add_edge('remediation','safety')
graph.add_conditional_edges('safety',safety_check,{True:'human_approval',False: 'finalization'})
graph.add_conditional_edges('human_approval',approval_check,{True:'execution',False:'finalization'})
graph.add_edge('execution','verification')
graph.add_conditional_edges('verification',verification_check,{'resolved':'finalization','retry':'retry','manual_intervention':'finalization'})
graph.add_edge('retry','metrics')
graph.add_edge('retry','logs')
graph.add_edge('retry','container')
graph.add_edge('finalization',END)

workflow=graph.compile(checkpointer=checkpointer)
