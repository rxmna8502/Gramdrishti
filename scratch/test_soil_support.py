STOP_WORDS = set([
    "the", "and", "for", "with", "that", "this", "from", "into", "are", "was", "were", "will", "shall", "may",
    "image", "shows", "visible", "condition", "actual", "evidence", "source", "knowledge", "trusted", "rural",
    "support", "supports", "supported", "cause", "causal", "likely", "contribute", "contributes", "problem", "question",
    "user", "field", "scenario", "data", "information", "issue", "analysis", "recommendation", "recommendations",
    "intervention", "interventions", "required", "missing", "unknown", "uncertainty", "available", "need", "needs",
    "monitoring", "verification", "verify", "service", "access", "improve", "improvement", "gap"
])

def tokens(value):
    import re
    res = set()
    for raw in re.split(r'[^a-z0-9]+', value.lower()):
        if len(raw) <= 2 or raw in STOP_WORDS:
            continue
        token = raw[:-1] if raw.endswith('s') and len(raw) > 4 else raw
        if len(token) > 2 and token not in STOP_WORDS:
            res.add(token)
            if token == "cornfield":
                res.add("corn")
                res.add("crop")
            elif token in ("corn", "maize"):
                res.add("crop")
                res.add("maize")
                res.add("corn")
    return res

def shares(left, right):
    lt = tokens(left)
    rt = tokens(right)
    if not lt or not rt:
        return False, 0, lt, rt
    overlap = len(lt & rt)
    cond1 = overlap >= 2
    cond2 = (overlap == 1 and len(lt) <= 3 and len(rt) <= 8)
    return (cond1 or cond2), overlap, lt, rt

intervention = "Soil health and crop advisory support"
cause = "soil health constraints may contribute to Visible condition: cornfield, corn plants, dry soil"
citation_excerpt = "1. Incorporate 5 to 8 tonnes per hectare of well-matured compost or cattle manure (FYM) fortified with Trichoderma viride and Pseudomonas fluorescens. 2. Mandatory green manuring with Sesbania aculeata (Dhaincha) or Crotalaria juncea (Sunnhemp) incorporated into soil at 45 days before kharif sowing, fixing 60-80 kg atmospheric nitrogen per hectare. 3. Subsoiler chisel ploughing once every three years to 40 cm depth to shatter the subsurface hardpan and promote root aeration. 4. Soil Health Card-based precision fert"

cause_align, c_ov, _, _ = shares(intervention, cause)
rc_ev, r_ov, _, _ = shares(cause, citation_excerpt)
ev_align, e_ov, _, _ = shares(intervention, citation_excerpt)

print("causeAlignment:", cause_align, "overlap:", c_ov)
print("rootCauseEvidence:", rc_ev, "overlap:", r_ov)
print("evidenceAlignment:", ev_align, "overlap:", e_ov)
print("supportsRecommendation:", rc_ev and (cause_align or ev_align))
