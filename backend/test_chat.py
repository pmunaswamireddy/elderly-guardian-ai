import httpx
import json

API_URL = "http://localhost:8002/api/chat/send"

def test_chat():
    payload = {
        "user_id": 1,
        "message": "Hello World"
    }
    
    try:
        print(f"Sending request to {API_URL}...")
        response = httpx.post(API_URL, json=payload, timeout=10.0)
        print("Status Code:", response.status_code)
        if response.status_code == 200:
            print("Success!", response.json())
        else:
            print("Error Response:", response.text)
    except Exception as e:
        print("Connection Error:", str(e))

if __name__ == "__main__":
    test_chat()
