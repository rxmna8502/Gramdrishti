"""
GramDristi Local Operational Record & Role Seeder
Tagline: Insight Beyond the Obvious.

Purpose:
  Restores realistic test users (across all 5 RBAC roles), spatial grievance clusters,
  lineman dispatches, official Gram Panchayat work orders, surveys, field evidence,
  governed datasets, and RAG vector documents after a clean Docker volume prune.

Usage:
  python scripts/seed_local_records.py
"""

from __future__ import annotations

import json
import os
import re
import subprocess
import sys
import time
import urllib.error
import urllib.request
import uuid
from typing import Any

BACKEND_URL = os.getenv("CORE_BACKEND_URL", "http://127.0.0.1:8080").rstrip("/")
RAG_URL = os.getenv("RAG_SERVICE_URL", "http://127.0.0.1:8102").rstrip("/")
MAILPIT_URL = os.getenv("MAILPIT_URL", "http://127.0.0.1:8025").rstrip("/")
DEFAULT_PASSWORD = os.getenv("SEED_ACCOUNT_PASSWORD", "GramDristi@2026!")
PLATFORM_ORG_ID = "00000000-0000-0000-0000-000000000001"
PLATFORM_ORG_CODE = "PLATFORM"

ROLE_ACCOUNTS = [
    {
        "email": "superadmin@platform.local",
        "username": "superadmin",
        "full_name": "Super Administrator",
        "password": "VeryStrongPassword123!",
        "roles": ["ADMINISTRATOR", "AI_OPERATOR", "ANALYST", "AUDITOR", "FIELD_SURVEYOR"],
    },
    {
        "email": "admin@platform.local",
        "username": "admin_lead",
        "full_name": "Sprint One Administrator",
        "roles": ["ADMINISTRATOR", "AI_OPERATOR"],
    },
    {
        "email": "surveyor@platform.local",
        "username": "field_ramesh",
        "full_name": "Ramesh Field Surveyor",
        "roles": ["FIELD_SURVEYOR"],
    },
    {
        "email": "analyst@platform.local",
        "username": "policy_analyst",
        "full_name": "Ananya District Analyst",
        "roles": ["ANALYST"],
    },
    {
        "email": "aioperator@platform.local",
        "username": "ai_operator",
        "full_name": "Vikram AI Operator",
        "roles": ["AI_OPERATOR"],
    },
    {
        "email": "auditor@platform.local",
        "username": "gov_auditor",
        "full_name": "Lakshmi Governance Auditor",
        "roles": ["AUDITOR"],
    },
]

OPERATIONAL_GRIEVANCES = [
    # Cluster 1: Vemulawada Water Supply & Overhead Tank Valve
    ("Srinivas Rao", "9440100101", "Vemulawada Rural", "Ward 01", "Rajanna Sircilla", "water", "OHT-03", "Overhead Tank Valve #3", "Jal Jeevan Mission (JJM)", "Main sluice valve stem sheared off on Overhead Tank #3 causing severe tail-end pressure drop across Ward 01 households.", 18.469100, 78.867200, "Emergency"),
    ("Padma Kumari", "9440100102", "Vemulawada Rural", "Ward 01", "Rajanna Sircilla", "water", "OHT-03", "Overhead Tank Valve #3", "Jal Jeevan Mission (JJM)", "Zero tap water flow for 36 hours in Ambedkar Nagar street connected to Overhead Tank #3 riser pipe.", 18.469450, 78.867520, "High"),
    ("Narsaiah Goud", "9440100103", "Vemulawada Rural", "Ward 01", "Rajanna Sircilla", "water", "PW-109", "HDPE Distribution Line 110mm", "Jal Jeevan Mission (JJM)", "Surface pooling along school lane after booster pump startup; electrofusion joint separation suspected.", 18.469780, 78.867900, "High"),
    ("Kavitha Devi", "9440100104", "Vemulawada Rural", "Ward 01", "Rajanna Sircilla", "water", "PW-110", "Ward 01 Standpost Chlorinator", "Jal Jeevan Mission (JJM)", "Turbid water and low residual chlorine (<0.1 mg/L) noted on FTK strip test near Overhead Tank #3 outlet.", 18.470020, 78.868120, "High"),
    # Cluster 2: Mustabad 11kV Distribution Transformer Feeder
    ("Raju Yadav", "9440100201", "Mustabad", "Ward 02", "Rajanna Sircilla", "energy", "TX-112", "Distribution Transformer Feeder Line 12", "PM-KUSUM Feeder Solarization", "25 kVA feeder transformer tripped repeatedly between 10:00 and 15:00 due to concurrent borewell inductive surges.", 18.395100, 78.790200, "Emergency"),
    ("Malleshwari B", "9440100202", "Mustabad", "Ward 02", "Rajanna Sircilla", "energy", "TX-112", "Distribution Transformer Feeder Line 12", "PM-KUSUM Feeder Solarization", "Low voltage (165V on R-phase) burning residential water coolers and damaging agricultural starter relays.", 18.395400, 78.790550, "High"),
    ("Venkatesh M", "9440100203", "Mustabad", "Ward 02", "Rajanna Sircilla", "energy", "TX-112", "Distribution Transformer Feeder Line 12", "PM-KUSUM Feeder Solarization", "Silica gel breather saturated pink and oil seepage visible around HT bushing on Feeder Line 12.", 18.395700, 78.790800, "High"),
    ("Bhaskar Reddy", "9440100204", "Mustabad", "Ward 02", "Rajanna Sircilla", "energy", "SOL-204", "Solar Microgrid Inverter Unit #2", "PM-KUSUM Feeder Solarization", "Microgrid inverter throwing grid-overvoltage fault E04 when feeder load drops mid-afternoon.", 18.396050, 78.791100, "Normal"),
    # Cluster 3: Konaraopet Gram Panchayat Drinking Water Borewell (Rajanna Sircilla)
    ("Anitha K", "9440100301", "Konaraopet Gram Panchayat", "Ward 03", "Rajanna Sircilla", "water", "BW-704", "Dual-Pump Borewell Standpost", "Jal Jeevan Mission (JJM)", "Elevated fluoride measurement (2.6 ppm on FTK) reported at handpump 120m east of primary school.", 18.486500, 78.765200, "Emergency"),
    ("Sathaiah P", "9440100302", "Konaraopet Gram Panchayat", "Ward 03", "Rajanna Sircilla", "water", "BW-705", "Activated Alumina Defluoridation Unit", "Jal Jeevan Mission (JJM)", "Media regeneration overdue past 6-month cycle; treated water taste turning metallic.", 18.486850, 78.765550, "High"),
    ("Latha S", "9440100303", "Konaraopet Gram Panchayat", "Ward 03", "Rajanna Sircilla", "water", "BW-704", "Dual-Pump Borewell Standpost", "Jal Jeevan Mission (JJM)", "Dry-run protection relay chattering intermittently after groundwater table drawdown.", 18.487150, 78.765850, "Normal"),
    # Cluster 4: Gollapalli PHC Cold Chain & Outbreak Monitoring
    ("Dr. Madhavi R", "9440100401", "Gollapalli", "Ward 06", "Rajanna Sircilla", "health", "PHC-601", "Gollapalli Sub-Center ILR Cold Chain", "National Health Mission (NHM)", "Ice-lined refrigerator compressor tripping during power changeover; ORS and Pediatric Zinc stock below reorder buffer.", 18.492100, 78.902200, "Emergency"),
    ("Sunitha G", "9440100402", "Gollapalli", "Ward 06", "Rajanna Sircilla", "health", "PHC-602", "Ward 06 Anganwadi Surveillance Desk", "National Health Mission (NHM)", "6 acute watery diarrhea cases logged in lower hamlet within 24 hours; point-source tap water testing urgently requested.", 18.492450, 78.902550, "Emergency"),
    ("Kiranmai V", "9440100403", "Gollapalli", "Ward 06", "Rajanna Sircilla", "health", "PHC-603", "Maternal Hemoglobin Diagnostic Kits", "National Health Mission (NHM)", "Hemocue cuvette supply exhausted at sub-center ahead of Friday antenatal clinic camp.", 18.492700, 78.902850, "High"),
    # Cluster 5: Boinpalli Road Culvert & Irrigation Canal
    ("Prabhakar N", "9440100501", "Boinpalli", "Ward 08", "Rajanna Sircilla", "roads", "RD-801", "Boinpalli-Mandal Box Culvert #144", "PMGSY Rural Connectivity", "Stormwater runoff scoured apron slab underneath box culvert creating shoulder sinkhole blocking school bus.", 18.554100, 78.821100, "High"),
    ("Harish Chandra", "9440100502", "Boinpalli", "Ward 08", "Rajanna Sircilla", "roads", "RD-801", "Boinpalli-Mandal Box Culvert #144", "PMGSY Rural Connectivity", "Guard stones uprooted and waterlogging covering 40m approach embankment.", 18.554400, 78.821450, "Normal"),
    ("Swamy T", "9440100503", "Boinpalli", "Ward 08", "Rajanna Sircilla", "irrigation", "SG-802", "Minor Tank Surplus Weir #08", "MGNREGS Minor Irrigation Desiltation", "Feeder channel silted up reducing ayacut command storage capacity by 35 percent.", 18.554800, 78.821800, "Normal"),
    # Cluster 6: Rampur & Yellareddypet Additional Operational Mix
    ("Nagaraju B", "9440100601", "Rampur Panchayat", "Ward 04", "Jagtial", "irrigation", "SG-405", "Canal Distributary Sluice Gate #04", "State Irrigation Ayacut Fund", "Tail-end regulator shutter leaking continuously due to worn neoprene rubber seal.", 18.614900, 78.791600, "Normal"),
    ("Maheshwari D", "9440100602", "Rampur Panchayat", "Ward 04", "Jagtial", "water", "BW-412", "Rampur Anganwadi Solar Dual-Pump", "Jal Jeevan Mission (JJM)", "Solar MPPT charge controller offline after lightning surge; manual handpump handles stiff.", 18.615200, 78.791950, "High"),
    ("Rameshwar P", "9440100603", "Yellareddypet", "Ward 05", "Rajanna Sircilla", "energy", "TX-509", "Yellareddypet 63 kVA Village Transformer", "PM-KUSUM Feeder Solarization", "Neutral earthing pit dry causing voltage asymmetry during evening household peak.", 18.431100, 78.812200, "High"),
    ("Sarojana M", "9440100604", "Yellareddypet", "Ward 05", "Rajanna Sircilla", "health", "PHC-502", "Yellareddypet Gramin Clinic Water Filter", "National Health Mission (NHM)", "UV sterilizer quartz sleeve cracked; drinking water point isolated pending spare replacement.", 18.431400, 78.812550, "Normal"),
    ("Gangadhar K", "9440100605", "Konaraopet Gram Panchayat", "Ward 04", "Rajanna Sircilla", "roads", "RD-402", "Konaraopet Agricultural Market Link Road", "PMGSY Rural Connectivity", "Pothole cluster damaged tractor trailer axle near paddy procurement center gate.", 18.487600, 78.766200, "Normal"),
]


def api_json(
    url: str,
    method: str = "GET",
    data: Any = None,
    token: str | None = None,
    timeout: int = 20,
    retries_429: int = 2,
) -> tuple[int, dict[str, Any]]:
    """Executes an HTTP JSON call using urllib and returns (status_code, parsed_body)."""
    headers: dict[str, str] = {"Accept": "application/json"}
    raw_data: bytes | None = None
    if data is not None:
        headers["Content-Type"] = "application/json"
        raw_data = json.dumps(data).encode("utf-8")
    if token:
        headers["Authorization"] = f"Bearer {token}"

    for attempt in range(retries_429 + 1):
        req = urllib.request.Request(url, data=raw_data, headers=headers, method=method)
        try:
            with urllib.request.urlopen(req, timeout=timeout) as res:
                body = res.read().decode("utf-8", errors="replace")
                return res.status, json.loads(body) if body else {}
        except urllib.error.HTTPError as exc:
            if exc.code == 429 and attempt < retries_429:
                try:
                    wait_s = min(max(int(exc.headers.get("Retry-After", "61")), 5), 70) + 1
                except ValueError:
                    wait_s = 62
                print(f"[WAIT] Rate limited (HTTP 429) on {url}; sleeping {wait_s}s before retry...")
                time.sleep(wait_s)
                continue
            body = exc.read().decode("utf-8", errors="replace")
            try:
                return exc.code, json.loads(body)
            except Exception:
                return exc.code, {"raw": body}
    return 429, {"error": "RATE_LIMIT_EXCEEDED"}


def api_multipart(url: str, fields: dict[str, str], filename: str, file_bytes: bytes, content_type: str, token: str) -> tuple[int, dict[str, Any]]:
    """Uploads a small multipart/form-data payload using stdlib urllib."""
    boundary = f"----GramDristiBoundary{uuid.uuid4().hex}"
    parts: list[bytes] = []
    for k, v in fields.items():
        parts.append(
            f"--{boundary}\r\nContent-Disposition: form-data; name=\"{k}\"\r\n\r\n{v}\r\n".encode("utf-8")
        )
    parts.append(
        (
            f"--{boundary}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"{filename}\"\r\n"
            f"Content-Type: {content_type}\r\n\r\n"
        ).encode("utf-8")
        + file_bytes
        + f"\r\n--{boundary}--\r\n".encode("utf-8")
    )
    payload = b"".join(parts)
    req = urllib.request.Request(
        url,
        data=payload,
        headers={
            "Authorization": f"Bearer {token}",
            "Content-Type": f"multipart/form-data; boundary={boundary}",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=20) as res:
            return res.status, json.loads(res.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        body = exc.read().decode("utf-8", errors="replace")
        try:
            return exc.code, json.loads(body)
        except Exception:
            return exc.code, {"raw": body}


def extract_otp_from_mailpit(email: str) -> str:
    """Reads the latest verification OTP code delivered to Mailpit for a specific address."""
    for _ in range(10):
        status, mail_data = api_json(f"{MAILPIT_URL}/api/v1/messages")
        if status == 200:
            for msg in mail_data.get("messages", []):
                to_addrs = [t.get("Address", "").lower() for t in msg.get("To", [])]
                if email.lower() in to_addrs:
                    match = re.search(r"code is:\s*(\d{6})", msg.get("Snippet", ""))
                    if match:
                        return match.group(1)
        time.sleep(0.4)
    raise RuntimeError(f"Verification code not received in Mailpit for {email}")


def grant_roles_sql(email: str, roles: list[str]) -> None:
    """Synchronizes exact RBAC roles for a user in PostgreSQL (removing unintended default roles)."""
    roles_sql = ", ".join(f"'{r}'" for r in roles)
    sql = (
        f"DELETE FROM identity.user_roles ur USING identity.users u, identity.roles r "
        f"WHERE ur.user_id = u.id AND ur.role_id = r.id "
        f"AND LOWER(u.email) = LOWER('{email}') AND r.name NOT IN ({roles_sql}); "
        f"INSERT INTO identity.user_roles (user_id, role_id) "
        f"SELECT u.id, r.id FROM identity.users u CROSS JOIN identity.roles r "
        f"WHERE LOWER(u.email) = LOWER('{email}') AND r.name IN ({roles_sql}) "
        f"ON CONFLICT DO NOTHING;"
    )
    subprocess.run(
        ["docker", "compose", "exec", "-T", "postgres", "psql", "-U", "airural", "-d", "airural", "-c", sql],
        check=True,
        capture_output=True,
        text=True,
    )


def ensure_accounts() -> dict[str, str]:
    """Creates all standard role accounts (including superadmin) if absent and returns {email: accessToken}."""
    tokens: dict[str, str] = {}
    for acct in ROLE_ACCOUNTS:
        email = acct["email"]
        acct_password = acct.get("password", DEFAULT_PASSWORD)
        st, body = api_json(
            f"{BACKEND_URL}/api/v1/auth/login",
            method="POST",
            data={"email": email, "password": acct_password},
        )
        if st == 200 and body.get("data", {}).get("accessToken"):
            grant_roles_sql(email, acct["roles"])
            # Refresh token after ensuring roles so claims stay synchronized
            _, body = api_json(
                f"{BACKEND_URL}/api/v1/auth/login",
                method="POST",
                data={"email": email, "password": acct_password},
            )
            tokens[email] = body["data"]["accessToken"]
            print(f"[OK] Account active: {email} -> roles={acct['roles']}")
            continue

        reg_st, reg_body = api_json(
            f"{BACKEND_URL}/api/v1/auth/email/register",
            method="POST",
            data={
                "email": email,
                "username": acct["username"],
                "fullName": acct["full_name"],
                "password": acct_password,
                "organizationCode": PLATFORM_ORG_CODE,
            },
        )
        if reg_st not in (200, 201):
            raise RuntimeError(f"Failed registration challenge for {email}: {reg_st} {reg_body}")

        challenge_id = reg_body["data"]["challengeId"]
        otp = extract_otp_from_mailpit(email)
        ver_st, ver_body = api_json(
            f"{BACKEND_URL}/api/v1/auth/email/verify",
            method="POST",
            data={"challengeId": challenge_id, "code": otp},
        )
        if ver_st != 200:
            raise RuntimeError(f"Failed email verification for {email}: {ver_st} {ver_body}")

        grant_roles_sql(email, acct["roles"])
        # Re-login via password so JWT captures updated role claims cleanly
        login_st, login_body = api_json(
            f"{BACKEND_URL}/api/v1/auth/login",
            method="POST",
            data={"email": email, "password": acct_password},
        )
        if login_st != 200:
            raise RuntimeError(f"Post-role login failed for {email}: {login_st} {login_body}")
        tokens[email] = login_body["data"]["accessToken"]
        print(f"[CREATED] Account seeded: {email} (password: {acct_password}) -> roles={acct['roles']}")
    return tokens


def ensure_rag_knowledge() -> None:
    """Ensures differential guidelines are ingested into Qdrant via rag-service."""
    st, body = api_json(f"{RAG_URL}/v1/documents")
    existing = len(body.get("documents", [])) if st == 200 else 0
    if existing >= 3:
        print(f"[OK] RAG Qdrant already holds {existing} guideline documents.")
        return
    print("[SEED] Ingesting differential diagnostic guidelines into Qdrant...")
    subprocess.run(
        [sys.executable, "scripts/ingest_differential_knowledge.py", "--no-notion"],
        check=True,
    )


def ensure_grievances_and_work_orders() -> None:
    """Seeds diverse civic grievances, lineman dispatches, and official work orders if count is low."""
    st, body = api_json(f"{BACKEND_URL}/api/v1/grievances?size=50")
    data_obj = body.get("data", {}) if st == 200 else {}
    existing = (
        data_obj.get("totalElements")
        or data_obj.get("page", {}).get("totalElements")
        or len(data_obj.get("content", []))
    )
    if existing >= 20:
        print(f"[OK] Citizen grievances already seeded ({existing} records).")
        return

    _, linemen_body = api_json(f"{BACKEND_URL}/api/v1/grievances/linemen")
    linemen = linemen_body.get("data", [])

    created_tickets: list[dict[str, Any]] = []
    for row in OPERATIONAL_GRIEVANCES:
        (name, phone, village, ward, district, cat, tag, title, scheme, desc, lat, lon, prio) = row
        g_st, g_body = api_json(
            f"{BACKEND_URL}/api/v1/grievances",
            method="POST",
            data={
                "citizenName": name,
                "citizenPhone": phone,
                "village": village,
                "ward": ward,
                "district": district,
                "category": cat,
                "assetTag": tag,
                "infraTitle": title,
                "scheme": scheme,
                "description": desc,
                "latitude": lat,
                "longitude": lon,
                "gpsAccuracy": 8,
                "priority": prio,
            },
        )
        if g_st in (200, 201) and g_body.get("success"):
            created_tickets.append(g_body["data"])

    print(f"[CREATED] Inserted {len(created_tickets)} operational grievances across 6 villages.")

    # Dispatch linemen on 6 tickets
    for idx, tkt in enumerate(created_tickets[:6]):
        lineman = linemen[idx % len(linemen)] if linemen else {"name": "Ramesh Naik", "phone": "+91 94401 23456"}
        api_json(
            f"{BACKEND_URL}/api/v1/grievances/{tkt['ticketId']}/dispatch",
            method="PATCH",
            data={
                "linemanId": lineman.get("id"),
                "linemanName": lineman["name"],
                "linemanPhone": lineman["phone"],
                "etaHours": 2 + (idx % 3),
                "smsMessage": f"Technician {lineman['name']} en route to {tkt['village']} for ticket #{tkt['ticketId']}.",
            },
        )

    # Issue official work orders on 4 high-priority cluster grievances
    for idx, tkt in enumerate(created_tickets[6:10]):
        api_json(
            f"{BACKEND_URL}/api/v1/work-orders",
            method="POST",
            data={
                "ticketId": tkt["ticketId"],
                "approvedBy": "K. Venkateshwar Rao (Panchayat Secretary)",
                "assignedContractor": "Sircilla Rural Engineering Co-op",
                "contractorPhone": "9440155555",
                "totalBudget": 18500.0 + (idx * 3500.0),
                "budgetBreakdownJson": json.dumps([
                    {"item": "Primary Asset Replacement Parts", "cost": 11500 + (idx * 2000)},
                    {"item": "Certified Technical Labor", "cost": 4500},
                    {"item": "Safety Calibration & Commissioning Test", "cost": 2500 + (idx * 1500)},
                ]),
                "slaHours": 36,
            },
        )
    print("[CREATED] Dispatched 6 technicians and issued 4 official Panchayat work orders.")


def ensure_workspace_records(admin_token: str) -> None:
    """Seeds surveys, submissions, evidence assets, governed datasets, and AI analysis traces."""
    # 1. Surveys & Submissions
    s_st, s_body = api_json(f"{BACKEND_URL}/api/v1/surveys?size=10", token=admin_token)
    survey_list = s_body.get("data", {}).get("content", []) if s_st == 200 else []
    survey_id: str | None = survey_list[0]["id"] if survey_list else None
    question_id: str | None = None

    if not survey_list:
        survey_specs = [
            {
                "name": "Jal Jeevan Mission Water Quality & Borewell Health Audit",
                "description": "Ward-level standpost chlorination, fluoride strip checks, and pump voltage logs.",
                "tags": ["water", "jjm", "field-audit"],
                "section_code": "water_quality",
                "section_title": "Water Quality & Supply Telemetry",
                "q_code": "primary_water_issue",
                "q_prompt": "Observed primary supply issue",
                "q_options": [
                    {"value": "pump_burnout", "label": "Motor Burnout / Voltage Trip", "orderIndex": 1},
                    {"value": "fluoride_high", "label": "Elevated Fluoride / Turbidity", "orderIndex": 2},
                    {"value": "pipe_leak", "label": "Pipeline Joint Leak / Low Pressure", "orderIndex": 3},
                ],
                "answer": "pump_burnout",
            },
            {
                "name": "11kV Distribution Transformer & Solar Microgrid Field Check",
                "description": "Transformer thermal load, silica gel condition, and phase asymmetry inspection.",
                "tags": ["energy", "pm-kusum", "feeder"],
                "section_code": "feeder_health",
                "section_title": "Transformer & Microgrid Inspection",
                "q_code": "feeder_symptom",
                "q_prompt": "Observed feeder fault symptom",
                "q_options": [
                    {"value": "voltage_drop", "label": "Phase Unbalance / Voltage Drop (<180V)", "orderIndex": 1},
                    {"value": "oil_seepage", "label": "Dielectric Oil Seepage / Thermal Trip", "orderIndex": 2},
                ],
                "answer": "oil_seepage",
            },
        ]
        for idx, spec in enumerate(survey_specs):
            st_c, created = api_json(
                f"{BACKEND_URL}/api/v1/surveys",
                method="POST",
                token=admin_token,
                data={
                    "organizationId": PLATFORM_ORG_ID,
                    "name": spec["name"],
                    "description": spec["description"],
                    "tags": spec["tags"],
                },
            )
            if st_c not in (200, 201):
                continue
            sid = created["data"]["id"]
            _, sec = api_json(
                f"{BACKEND_URL}/api/v1/surveys/{sid}/sections",
                method="POST",
                token=admin_token,
                data={
                    "code": spec["section_code"],
                    "title": spec["section_title"],
                    "description": spec["description"],
                    "orderIndex": 1,
                    "repeatable": False,
                },
            )
            _, q = api_json(
                f"{BACKEND_URL}/api/v1/surveys/{sid}/questions",
                method="POST",
                token=admin_token,
                data={
                    "sectionId": sec["data"]["id"],
                    "code": spec["q_code"],
                    "prompt": spec["q_prompt"],
                    "questionType": "single_select",
                    "orderIndex": 1,
                    "required": True,
                    "options": spec["q_options"],
                    "validationRules": [
                        {"ruleType": "REQUIRED", "message": "Field selection is required", "orderIndex": 1}
                    ],
                },
            )
            qid = q["data"]["id"]
            for wf in ("REVIEW", "APPROVED", "PUBLISHED"):
                api_json(
                    f"{BACKEND_URL}/api/v1/surveys/{sid}/workflow",
                    method="POST",
                    token=admin_token,
                    data={"status": wf, "reason": "Initial local seed publication"},
                )
            api_json(
                f"{BACKEND_URL}/api/v1/surveys/{sid}/submissions",
                method="POST",
                token=admin_token,
                data={"answers": [{"questionId": qid, "value": spec["answer"]}]},
            )
            if idx == 0:
                survey_id = sid
                question_id = qid
        print("[CREATED] Published 2 field surveys and recorded baseline submissions.")
    else:
        print(f"[OK] Surveys already present ({len(survey_list)} records).")

    # 2. Evidence Asset Upload
    ev_st, ev_body = api_json(f"{BACKEND_URL}/api/v1/evidence?size=10", token=admin_token)
    ev_items = ev_body.get("data", {}).get("content", []) if ev_st == 200 else []
    if not ev_items:
        csv_content = (
            "timestamp,village,ward,asset_tag,voltage_v,residual_chlorine_mg_l,fluoride_ppm\n"
            "2026-11-26T08:30:00Z,Konaraopet Gram Panchayat,Ward 03,BW-704,178,0.12,2.6\n"
            "2026-11-26T09:15:00Z,Vemulawada Rural,Ward 01,OHT-03,228,0.08,1.1\n"
            "2026-11-26T10:00:00Z,Mustabad,Ward 02,TX-112,165,0.00,0.0\n"
        ).encode("utf-8")
        ev_fields = {
            "organizationId": PLATFORM_ORG_ID,
            "title": "Konaraopet & Mustabad Field Telemetry CSV",
            "description": "Multimeter voltage and FTK water chemistry field inspection log.",
            "tags": "water,energy,baseline-telemetry",
        }
        if survey_id:
            ev_fields["surveyId"] = survey_id
        if question_id:
            ev_fields["questionId"] = question_id
        up_st, up_body = api_multipart(
            f"{BACKEND_URL}/api/v1/evidence",
            fields=ev_fields,
            filename="konaraopet_mustabad_field_telemetry.txt",
            file_bytes=csv_content,
            content_type="text/plain",
            token=admin_token,
        )
        if up_st in (200, 201):
            print("[CREATED] Uploaded field telemetry evidence record.")
        else:
            print(f"[WARN] Evidence upload returned HTTP {up_st}: {up_body}")
    else:
        print(f"[OK] Evidence assets already present ({len(ev_items)} records).")

    # 3. Governed Datasets
    ds_st, ds_body = api_json(f"{BACKEND_URL}/api/v1/datasets?size=10", token=admin_token)
    ds_list = ds_body.get("data", {}).get("content", []) if ds_st == 200 else []
    if not ds_list:
        for ds_name, ds_type, ds_desc in [
            ("gramdristi-jjm-water-telemetry-v1", "EVALUATION_CURATED", "Validated rural drinking water and FTK fluorosis diagnostics."),
            ("gramdristi-feeder-incidents-v1", "SFT_INSTRUCTION", "Curated 11kV feeder overload and agricultural pump triage traces."),
        ]:
            d_st, d_body = api_json(
                f"{BACKEND_URL}/api/v1/datasets",
                method="POST",
                token=admin_token,
                data={
                    "name": ds_name,
                    "type": ds_type,
                    "description": ds_desc,
                    "tags": ["gramdristi", "verified"],
                    "metadata": {"district": "Rajanna Sircilla", "source": "local-seed"},
                },
            )
            if d_st in (200, 201) and d_body.get("data", {}).get("id"):
                did = d_body["data"]["id"]
                api_json(
                    f"{BACKEND_URL}/api/v1/datasets/validate",
                    method="POST",
                    token=admin_token,
                    data={
                        "datasetId": did,
                        "samples": [
                            {
                                "sampleType": "DIAGNOSTIC_TRACE",
                                "inputText": "Borewell motor burned out in Konaraopet Ward 03 following voltage drop.",
                                "outputText": "Phase unbalance on 11kV agricultural feeder overloaded secondary windings.",
                                "language": "en",
                            }
                        ],
                    },
                )
        print("[CREATED] Registered and validated 2 governed datasets.")
    else:
        print(f"[OK] Governed datasets already present ({len(ds_list)} records).")


def main() -> int:
    print("=" * 64)
    print("GramDristi Local Database & Role Recovery Seeder")
    print("=" * 64)
    ensure_rag_knowledge()
    tokens = ensure_accounts()
    ensure_grievances_and_work_orders()
    ensure_workspace_records(tokens["admin@platform.local"])
    print("=" * 64)
    print("SIGN-IN ACCOUNTS READY (Password or Mailpit Email Code):")
    print("  Mailpit OTP Inbox         : http://localhost:8025")
    for acct in ROLE_ACCOUNTS:
        pw = acct.get("password", DEFAULT_PASSWORD)
        print(f"  - {acct['email']:<26} | pw: {pw:<24} -> {', '.join(acct['roles'])}")
    print("=" * 64)
    return 0


if __name__ == "__main__":
    sys.exit(main())
