import os
from groq import Groq

client = Groq(api_key=os.environ.get("GROQ_API_KEY") or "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")

try:
    models = client.models.list()
    print("Available Models:")
    for m in models.data:
        print(f"- {m.id}")
except Exception as e:
    print(e)
