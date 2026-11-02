import json
import requests

login_res = requests.post("http://localhost:8080/api/v1/auth/login", json={
    "email": "admin@platform.local",
    "password": "VeryStrongPassword123!"
})
token = login_res.json()["data"]["accessToken"]

def test_scenario(scenario_name, question_input, observation_text):
    print(f"\n=======================================================")
    print(f"Scenario: {scenario_name}")
    print(f"Question input: {repr(question_input)}")
    print(f"Observation text: {observation_text}")
    
    # 1. Simulate vision
    vision_obs = [{"description": observation_text, "type": "visual_observation"}]
    uncertainty = "The image does not establish a diagnosis or cause."
    
    # Observed concepts logic from page.tsx:
    observedText = observation_text.lower()
    VISION_GROUNDING_TERMS = set([
      'agriculture', 'crop', 'crops', 'leaf', 'leaves', 'plant', 'plants', 'field',
      'soil', 'irrigation', 'pest', 'pests', 'disease', 'diseases', 'damage', 'stress',
      'spot', 'spots', 'brown', 'yellow', 'discoloration', 'wilting', 'corn', 'cornfield', 'maize',
      'green'
    ])
    VISION_GROUNDING_PHRASES = [
      'dry soil', 'brown leaves', 'yellow plants', 'green plants', 'corn field', 'corn plants'
    ]
    phrases = [p for p in VISION_GROUNDING_PHRASES if p in observedText]
    words = [w for w in observedText.split() if len(w) >= 3]
    terms = [t for t in words if t.rstrip("s") in VISION_GROUNDING_TERMS or t in VISION_GROUNDING_TERMS]
    observedConcepts = list(set(phrases + terms))
    
    rep_question = question_input.strip() if question_input.strip() else 'What visible conditions are present in this image?'
    
    retrievalRepresentation = {
        "domainContext": {
            "label": "Agriculture",
            "retrievalDomain": "agriculture",
            "source": "USER_PROVIDED_CONTEXT",
            "imageDomainAssumed": False
        },
        "question": rep_question,
        "observedConcepts": observedConcepts,
        "observationSummary": [observation_text],
        "uncertainty": uncertainty
    }
    
    retrievalQuery = f"""Evaluation context: Agriculture (user-provided label; image domain not assumed)
Governed retrieval domain: agriculture
User question: {rep_question}
Observed concepts: {', '.join(observedConcepts)}
Observed summary:
- {observation_text}
Model uncertainty: {uncertainty}"""

    # RAG query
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
    rag_res = requests.post("http://localhost:8080/api/v1/ai/rag/query", json=rag_payload, headers={"Authorization": f"Bearer {token}"})
    rag_data = rag_res.json().get("data", {})
    citations = rag_data.get("citations", [])
    governedCitations = [
        c for c in citations
        if c.get("sourceId") and c.get("excerpt") and (c.get("score") is None or c.get("score") >= 0.10)
    ]
    print(f"Governed Citations count: {len(governedCitations)}")
    for c in governedCitations:
        print(f"  [{c.get('sourceId')}] (score={c.get('score')}): {c.get('excerpt')[:70]}...")
        
    # Root Cause
    description = question_input.strip() if question_input.strip() else retrievalQuery
    rc_payload = {
        "problem": {
            "problemId": f"vision-inspection-test",
            "village": "Image inspection context",
            "domain": "agriculture",
            "description": description,
            "affectedPopulation": None,
            "severity": "UNKNOWN",
            "evidence": [observation_text],
            "source": "AI_INSPECTION_LAB"
        },
        "surveyResponses": [],
        "evidence": [{"statement": observation_text, "sourceType": "VISION_OBSERVATION", "category": "visual_observation"}],
        "structuredData": {
            "visionModel": "moondream:1.8b",
            "question": rep_question,
            "uncertainty": uncertainty,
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
    rc_res = requests.post("http://localhost:8080/api/v1/analysis/root-cause", json=rc_payload, headers={"Authorization": f"Bearer {token}"})
    rc_data = rc_res.json().get("data", {})
    validated = rc_data.get("validatedRootCauses", [])
    contributing = rc_data.get("contributingFactors", [])
    candidates = rc_data.get("candidateRootCauses", [])
    print(f"Root Cause Status: {rc_res.status_code}")
    print(f"Contributing Factors ({len(contributing)}): {[f['factor'] for f in contributing]}")
    print(f"Candidate Causes ({len(candidates)}): {[c['description'] for c in candidates]}")
    print(f"Validated Root Causes ({len(validated)}): {[v['description'] for v in validated]}")
    if not validated:
        print(">>> BLOCKED: validatedRootCauses is EMPTY!")
    else:
        # Recommendations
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
        rec_res = requests.post("http://localhost:8080/api/v1/recommendations/generate", json=rec_payload, headers={"Authorization": f"Bearer {token}"})
        print(f"Recommendations Status: {rec_res.status_code}")
        if rec_res.status_code == 200:
            rec_data = rec_res.json().get("data", {})
            options = rec_data.get("options", [])
            print(f"Recommendations Options count: {len(options)}")
            for o in options:
                print(f"  Option: {o['title']}")
        else:
            print("Recommendations Error:", rec_res.text)

# Test 1: Empty question, typical cornfield vision observation
test_scenario(
    "Empty question, typical cornfield vision observation",
    "",
    "The image shows a large cornfield with rows of green corn plants under a bright sky with dry soil visible between the rows."
)

# Test 2: User question 'What visible crop condition is present?', typical cornfield observation
test_scenario(
    "User question, typical cornfield vision observation",
    "What visible crop condition is present in this cornfield?",
    "The image shows a large cornfield with rows of green corn plants under a bright sky with dry soil visible between the rows."
)

# Test 3: What if observation is from moondream about a cornfield with yellowing or leaf spot?
test_scenario(
    "Observation with corn leaves chlorosis",
    "What visible crop condition is present in this cornfield?",
    "The image shows corn plants in a field with yellowing leaves and visible signs of drought stress or soil nutrient deficiency."
)

# Test 4: Empty question with leaves chlorosis
test_scenario(
    "Empty question with leaves chlorosis",
    "",
    "The image shows corn plants in a field with yellowing leaves and visible signs of drought stress or soil nutrient deficiency."
)
