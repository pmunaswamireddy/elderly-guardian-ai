import requests
import json

URL = "http://localhost:8000/api/reports"

payload = {
    "reporter_id": 1,
    "reported_id": 2,
    "channel_id": "general",
    "reason": "DEBUG_TEST_REPORT"
}

try:
    print(f"Sending POST to {URL}...")
    res = requests.post(URL, json=payload)
    print(f"Status: {res.status_code}")
    print(f"Response: {res.text}")
except Exception as e:
    print(f"Request Error: {e}")
