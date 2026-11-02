import json
import requests

login_res = requests.post("http://localhost:8080/api/v1/auth/login", json={
    "email": "admin@platform.local",
    "password": "VeryStrongPassword123!"
})
token = login_res.json()["data"]["accessToken"]

STOP_WORDS = set([
    "the", "and", "for", "with", "that", "this", "from", "into", "are", "was", "were", "will", "shall", "may",
    "image", "shows", "visible", "condition", "actual", "evidence", "source", "knowledge", "trusted", "rural",
    "support", "supports", "supported", "cause", "causal", "likely", "contribute", "contributes", "problem", "question",
    "user", "field", "scenario", "data", "information", "issue", "analysis", "recommendation", "recommendations",
    "intervention", "interventions", "required", "missing", "unknown", "uncertainty", "available", "need", "needs",
    "monitoring", "verification", "verify", "service", "access", "improve", "improvement", "gap"
])

def tokens(text):
    import re
    res = set()
    for raw in re.split(r'[^a-z0-9]+', text.lower()):
        if len(raw) <= 2 or raw in STOP_WORDS:
            continue
        token = raw[:-1] if raw.endswith('s') and len(raw) > 4 else raw
        if len(token) > 2 and token not in STOP_WORDS:
            res.add(token)
    return res

def shares(left, right):
    lt = tokens(left)
    rt = tokens(right)
    overlap = len(lt & rt)
    cond1 = overlap >= 2
    cond2 = (overlap == 1 and len(lt) <= 3 and len(rt) <= 8)
    return (cond1 or cond2), overlap, lt, rt

# Let's inspect what RAG query in recommendation was returning for Scenario 1:
# In recommendation service:
# groundingQuery = ragQuestion(rootCauses, request)
# "Find trusted government or domain knowledge, scheme considerations, implementation risks, and evidence limits for interventions addressing: [soil health constraints may contribute to Evaluation context: Agriculture (user-provided label; image domain not assumed)\n...]. Village context: ..."

# Let's see what allowed_source_ids were passed from page.tsx:
# allowed_source_ids: [c['sourceId'] for c in governedCitations]
# In Scenario 1, governed citations were:
# ICAR_IIMR_MAIZE_DIAGNOSTICS_2025
# ICAR_CICR_COTTON_DIFFERENTIAL_DIAGNOSTICS_2025
# GOV_DACFW_SOIL_HEALTH_RECOVERY
# ICAR_IIMR_CORN_DIFFERENTIAL_DIAGNOSTICS_2025
# CRIDA_IMD_WEATHER_CONTINGENCY_GUIDELINES

# Let's call RAG with ragContext:
rag_res = requests.post("http://localhost:8080/api/v1/ai/rag/query", json={
    "query": "Find trusted government or domain knowledge, scheme considerations, implementation risks, and evidence limits for interventions addressing: soil health constraints. Village context: Image inspection context",
    "collectionName": "knowledge",
    "modelId": "qwen2.5-local",
    "context": {
        "domain": "AGRICULTURE",
        "governed_evaluation": True,
        "allowed_source_ids": [
            "ICAR_IIMR_MAIZE_DIAGNOSTICS_2025",
            "ICAR_CICR_COTTON_DIFFERENTIAL_DIAGNOSTICS_2025",
            "GOV_DACFW_SOIL_HEALTH_RECOVERY",
            "ICAR_IIMR_CORN_DIFFERENTIAL_DIAGNOSTICS_2025",
            "CRIDA_IMD_WEATHER_CONTINGENCY_GUIDELINES"
        ]
    },
    "topK": 5
}, headers={"Authorization": f"Bearer {token}"})

print("Recommendation RAG Status:", rag_res.status_code)
rag_citations = rag_res.json()["data"]["citations"]
print(f"Citations returned ({len(rag_citations)}):")
for c in rag_citations:
    print(f"  Source: {c['sourceId']}, score: {c['score']}")
    print(f"  Excerpt: {c['excerpt']}")

# Now let's test sharesMeaningfulTerm for each citation excerpt with the root cause:
cause = "soil health constraints may contribute to Evaluation context: Agriculture (user-provided label; image domain not assumed)\nGoverned retrieval domain: agriculture\nUser question: What visible conditions are present in this image?\nObserved concepts: cornfield, dry soil, corn plants, plants, soil, corn, green\nObserved summary:\n- The image shows a large cornfield with rows of green corn plants under a bright sky with dry soil visible between the rows.\nModel uncertainty: The image does not establish a diagnosis or cause."

print("\n--- Testing relevantCitations (context = cause) ---")
for c in rag_citations:
    ok, overlap, lt, rt = shares(cause, c["excerpt"])
    print(f"Citation {c['sourceId']}: match={ok}, overlap={overlap}, shared={tokens(cause) & tokens(c['excerpt'])}")

print("\n--- Testing interventions with cause & citations ---")
interventions = ["Irrigation access improvement", "Soil and crop advisory support", "Market-access support", "Input-cost planning support"]
for intervention in interventions:
    cause_align, c_overlap, _, _ = shares(intervention, cause)
    for c in rag_citations:
        rc_ev, _, _, _ = shares(cause, c["excerpt"])
        ev_align, e_overlap, _, _ = shares(intervention, c["excerpt"])
        supported = rc_ev and (cause_align or ev_align)
        print(f"Intervention: '{intervention}' with citation '{c['sourceId']}': supported={supported} (causeAlign={cause_align}, rcEv={rc_ev}, evAlign={ev_align})")
