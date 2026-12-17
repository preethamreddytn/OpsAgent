import os
from dotenv import load_dotenv

load_dotenv()

PROMETHEUS_URL = os.getenv("PROMETHEUS_URL")
LOKI_URL = os.getenv("LOKI_URL")