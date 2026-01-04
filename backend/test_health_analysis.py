import httpx
import json

API_URL = "http://localhost:8002/health/analyze"

def test_health():
    vitals = {
        "bp": {"systolic": 120, "diastolic": 80},
        "sugar": {"level": 95},
        "heart_rate": 72
    }
    
    try:
        print(f"Sending request to {API_URL}...")
        response = httpx.post(API_URL, json=vitals, timeout=30.0)
        print("Status Code:", response.status_code)
        if response.status_code == 200:
            print("Response:", json.dumps(response.json(), indent=2))
        else:
            print("Error Response:", response.text)
    except Exception as e:
        print("Connection Error:", str(e))

if __name__ == "__main__":
    test_health()
