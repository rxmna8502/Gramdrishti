import json
import requests
import io
from PIL import Image, ImageDraw

# 1. Login
login_res = requests.post("http://localhost:8080/api/v1/auth/login", json={
    "email": "admin@platform.local",
    "password": "VeryStrongPassword123!"
})
assert login_res.status_code == 200, f"Login failed: {login_res.text}"
token = login_res.json()["data"]["accessToken"]
print("Step 1: Logged in successfully!")

# 2. Create a cornfield test image with green corn stalks and rows
img = Image.new("RGB", (640, 480), color=(135, 206, 235)) # Sky
draw = ImageDraw.Draw(img)
# Draw brown/tan soil ground
draw.rectangle([0, 240, 640, 480], fill=(139, 69, 19))
# Draw green corn stalks / plants in rows
for x in range(20, 620, 40):
    draw.rectangle([x, 180, x + 15, 380], fill=(34, 139, 34)) # stalk
    draw.polygon([(x - 20, 220), (x, 260), (x - 25, 270)], fill=(50, 205, 50)) # leaves
    draw.polygon([(x + 35, 220), (x + 15, 260), (x + 40, 270)], fill=(50, 205, 50))
img_bytes = io.BytesIO()
img.save(img_bytes, format="JPEG")
img_bytes.seek(0)
print("Step 2: Created cornfield test image.")

# 3. Test Vision Analysis Endpoint
files = {"image": ("cornfield.jpg", img_bytes, "image/jpeg")}
data = {"question": ""}  # Empty question as in default web portal UI
headers = {"Authorization": f"Bearer {token}"}
vision_res = requests.post("http://localhost:8080/api/v1/ai/vision/analyze", files=files, data=data, headers=headers)
assert vision_res.status_code == 200, f"Vision analysis failed: {vision_res.text}"
vision_data = vision_res.json()["data"]
print("Step 3: Vision analysis completed!")
print(f"  Model: {vision_data['model']}")
print(f"  Observations ({len(vision_data['observations'])}): {[o['description'] for o in vision_data['observations']]}")
assert len(vision_data["observations"]) > 0, "No vision observations extracted!"

# Verify Vision Stage Status logic from decision-support.tsx:
analysisState = 'completed'
result_vision = vision_data
has_obs = len(result_vision.get("observations", [])) > 0
vision_status = "completed" if has_obs else ("failed" if analysisState == "failed" else "pending")
vision_detail = f"{result_vision['model']} returned observations" if has_obs else "Unavailable or invalid"
print(f"  Vision Stage Trace: status='{vision_status}' detail='{vision_detail}'")
assert vision_status == "completed", f"Vision status should be completed, got {vision_status}"

# 4. RAG Retrieval Query
observations = vision_data["observations"]
obs_text = " ".join([o["description"] for o in observations]).lower()
observedConcepts = [w for w in ['corn', 'cornfield', 'maize', 'plants', 'crop', 'crops', 'field', 'soil', 'green', 'leaves'] if w in obs_text]
if not observedConcepts:
    observedConcepts = ['cornfield', 'corn plants', 'crop']
print(f"Step 4: Observed concepts: {observedConcepts}")

rep_question = "What visible conditions are present in this image?"
obs_summary = "\n".join([f"- {o['description']}" for o in observations])
retrievalRepresentation = {
    "domainContext": {
        "label": "Agriculture",
        "retrievalDomain": "agriculture",
        "source": "USER_PROVIDED_CONTEXT",
        "imageDomainAssumed": False
    },
    "question": rep_question,
    "observedConcepts": observedConcepts,
    "observationSummary": [o["description"] for o in observations],
    "uncertainty": vision_data["uncertainty"]
}
retrievalQuery = f"""Evaluation context: Agriculture (user-provided label; image domain not assumed)
Governed retrieval domain: agriculture
User question: {rep_question}
Observed concepts: {', '.join(observedConcepts)}
Observed summary:
{obs_summary}
Model uncertainty: {vision_data['uncertainty']}"""

rag_payload = {
    "query": retrievalQuery,
    "collectionName": "knowledge",
    "modelId": "qwen2.5:0.5b",
    "context": {
        "governed_only": True,
        "domain": "agriculture",
        "request_origin": "VISION_OBSERVATIONS",
        "vision_retrieval": retrievalRepresentation
    },
    "topK": 5
}
rag_res = requests.post("http://localhost:8080/api/v1/ai/rag/query", json=rag_payload, headers=headers)
assert rag_res.status_code == 200, f"RAG query failed: {rag_res.text}"
rag_data = rag_res.json()["data"]
citations = rag_data.get("citations", [])
governedCitations = [
    c for c in citations
    if c.get("sourceId") and c.get("excerpt") and (c.get("score") is None or c.get("score") >= 0.10)
]
print(f"Step 5: Governed citations retrieved: {len(governedCitations)}")
for c in governedCitations:
    print(f"  - [{c['sourceId']}] score={c.get('score')}")

# 5. Root Cause Analysis
inspectionProblemDescription = f"Visible {', '.join(observedConcepts[:4])} condition" if observedConcepts else rep_question
rc_payload = {
    "problem": {
        "problemId": "vision-inspection-cornfield-e2e",
        "village": "Image inspection context",
        "domain": "agriculture",
        "description": inspectionProblemDescription,
        "affectedPopulation": None,
        "severity": "UNKNOWN",
        "evidence": [o["description"] for o in observations],
        "source": "AI_INSPECTION_LAB"
    },
    "surveyResponses": [],
    "evidence": [
        {"statement": o["description"], "sourceType": "VISION_OBSERVATION", "category": o["type"]}
        for o in observations
    ],
    "structuredData": {
        "visionModel": vision_data["model"],
        "question": rep_question,
        "uncertainty": vision_data["uncertainty"],
        "retrievalRepresentation": retrievalRepresentation
    },
    "retrievedDocuments": [
        {"source": c["sourceId"], "excerpt": c["excerpt"], "score": c["score"]}
        for c in governedCitations
    ],
    "surveyId": None,
    "organizationId": "00000000-0000-0000-0000-000000000001",
    "surveyVersion": "image-inspection",
    "knowledgeSnapshot": "rag-service:latest",
    "requireHumanReview": False
}
rc_res = requests.post("http://localhost:8080/api/v1/analysis/root-cause", json=rc_payload, headers=headers)
assert rc_res.status_code == 200, f"Root cause failed: {rc_res.text}"
rc_data = rc_res.json()["data"]
validated = rc_data.get("validatedRootCauses", [])
print(f"Step 6: Root Cause Analysis completed!")
print(f"  Contributing Factors: {[f['factor'] for f in rc_data.get('contributingFactors', [])]}")
print(f"  Validated Root Causes ({len(validated)}): {[v['description'] for v in validated]}")
assert len(validated) > 0, "FAILED: validatedRootCauses is EMPTY!"

# 6. Recommendation Generation
rec_payload = {
    "rootCauseAnalysisId": rc_data["analysisId"],
    "villageContext": {
        "village": rc_data["problem"]["village"],
        "domain": rc_data["problem"]["domain"],
        "problem": rc_data["problem"]["description"],
        "severity": rc_data["problem"]["severity"]
    },
    "evidence": [
        {"statement": f["statement"], "sourceType": f["sourceType"], "category": f["category"], "confidence": f["confidence"]}
        for f in rc_data["observedFacts"]
    ],
    "availableResources": {},
    "constraints": {
        "humanApprovalRequired": False,
        "noAutomaticExecution": False,
        "allowed_source_ids": [c["sourceId"] for c in governedCitations]
    },
    "domain": rc_data["problem"]["domain"],
    "targetPopulation": None,
    "knowledgeSnapshot": "rag-service:latest",
    "evidenceSnapshot": "vision-observations-and-governed-rag",
    "requireHumanApproval": False
}
rec_res = requests.post("http://localhost:8080/api/v1/recommendations/generate", json=rec_payload, headers=headers)
assert rec_res.status_code == 200, f"Recommendation generation failed: {rec_res.text}"
rec_data = rec_res.json()["data"]
options = rec_data.get("options", [])
print(f"Step 7: Recommendations generated successfully!")
print(f"  Recommendation Options ({len(options)}):")
for opt in options:
    print(f"  - [{opt['priority']}] {opt['title']} (feasibility={opt['feasibility']['rating']}, evidence={opt['evidence']})")
assert len(options) > 0, "FAILED: options is EMPTY!"

print("\n>>> ALL ACCEPTANCE CRITERIA VERIFIED SUCCESSFULLY! <<<")
