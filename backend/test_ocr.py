import httpx
import base64
import json
import os

API_URL = "http://localhost:8002/ocr/prescription"
IMAGE_PATH = "C:/Users/PMR/.gemini/antigravity/brain/f07d9936-6ced-45f2-b046-17718fe948ec/sample_prescription_real_1767243624574.png"

# meta-llama/llama-4-scout-17b-16e-instruct is identified as a multimodal model
NEW_MODEL = "meta-llama/llama-4-scout-17b-16e-instruct"

def test_ocr():
    if not os.path.exists(IMAGE_PATH):
        print(f"Error: Image not found at {IMAGE_PATH}")
        return

    with open(IMAGE_PATH, "rb") as f:
        files = {"file": ("prescription.png", f, "image/png")}
        try:
            print(f"Sending request to {API_URL} with model {NEW_MODEL}...")
            # We need to update the backend first, or pass the model name if the backend supported it.
            # But the backend has it hardcoded. I will update the backend first.
            response = httpx.post(API_URL, files=files, timeout=60.0)
            print("Status Code:", response.status_code)
            if response.status_code == 200:
                print("Response Data:", json.dumps(response.json(), indent=2))
            else:
                print("Error Response:", response.text)
        except Exception as e:
            print("Connection Error:", str(e))

if __name__ == "__main__":
    test_ocr()
