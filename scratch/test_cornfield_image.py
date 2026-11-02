import requests
import json

# Login to core backend
login_res = requests.post("http://localhost:8080/api/v1/auth/login", json={
    "email": "admin@platform.local",
    "password": "VeryStrongPassword123!"
})
token = login_res.json()["data"]["accessToken"]
print("Logged in!")

# Send rural-field-evidence-hero.png
image_path = "apps/web-portal/public/images/rural-field-evidence-hero.png"
with open(image_path, "rb") as f:
    files = {"image": ("rural-field-evidence-hero.png", f, "image/png")}
    data = {"question": "What visible crop condition is present in this cornfield?"}
    headers = {"Authorization": f"Bearer {token}"}
    res = requests.post("http://localhost:8080/api/v1/ai/vision/analyze", files=files, data=data, headers=headers)

print("Vision Status:", res.status_code)
print("Vision Response:", res.json())
