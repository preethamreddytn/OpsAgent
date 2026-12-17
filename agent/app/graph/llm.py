from langchain_google_genai import ChatGoogleGenerativeAI
from app.graph.state import RootCauseAnalysis,RemediationPlan
from dotenv import load_dotenv
load_dotenv()

llm=ChatGoogleGenerativeAI(
    model='gemini-3.1-flash-lite',
    temperature=0
)

structured_llm=llm.with_structured_output(RootCauseAnalysis)

remediation_llm=llm.with_structured_output(RemediationPlan)