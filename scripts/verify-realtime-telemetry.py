#!/usr/bin/env python3
"""
Real-Time Telemetry and Server-Sent Events Verification Script
Brand: GramDristi | Tagline: Insight Beyond the Obvious.
"""

import json
import threading
import time
import urllib.request
import urllib.parse
import sys

BACKEND_URL = "http://localhost:8080"
ADMIN_PORTAL_URL = "http://localhost:3001"
WEB_PORTAL_URL = "http://localhost:3000"

def test_telemetry():
    print("=================================================================")
    print("GramDristi Real-Time SSE Telemetry Verification")
    print("Insight Beyond the Obvious.")
    print("=================================================================")

    # 1. Test backend subscriber stats endpoint
    print("\n--- 1. Probing Backend Telemetry Stats Endpoint ---")
    req = urllib.request.Request(f"{BACKEND_URL}/api/v1/telemetry/subscribers")
    with urllib.request.urlopen(req, timeout=5) as res:
        assert res.status == 200, f"Expected 200, got {res.status}"
        data = json.loads(res.read().decode())
        print(f"[PASS] /api/v1/telemetry/subscribers status 200: {data}")
        assert data.get("success") is True
        assert "activeSubscribers" in data.get("data", {})

    # 2. Test SSE streaming connection and event capture
    print("\n--- 2. Connecting to Real-Time SSE Stream ---")
    events_received = []
    stream_connected = threading.Event()
    stop_stream = threading.Event()

    def sse_client():
        try:
            stream_req = urllib.request.Request(
                f"{BACKEND_URL}/api/v1/telemetry/stream",
                headers={"Accept": "text/event-stream"}
            )
            with urllib.request.urlopen(stream_req, timeout=10) as stream_res:
                content_type = stream_res.headers.get("Content-Type", "")
                if "text/event-stream" not in content_type:
                    print(f"[FAIL] Unexpected Content-Type: {content_type}")
                    return

                stream_connected.set()
                current_event = ""
                for line_bytes in stream_res:
                    if stop_stream.is_set():
                        break
                    line = line_bytes.decode("utf-8", errors="replace").strip()
                    if not line:
                        continue
                    if line.startswith("event:"):
                        current_event = line[6:].strip()
                    elif line.startswith("data:"):
                        current_data = line[5:].strip()
                        events_received.append({"event": current_event, "data": current_data})
                        current_event = ""
        except Exception as e:
            if not stop_stream.is_set():
                print(f"[ERROR in SSE reader]: {e}")

    stream_thread = threading.Thread(target=sse_client, daemon=True)
    stream_thread.start()

    if not stream_connected.wait(timeout=5):
        print("[FAIL] SSE stream failed to connect within 5s")
        sys.exit(1)

    print("[PASS] Successfully connected to SSE Stream (Content-Type: text/event-stream)")

    # 3. Trigger a live grievance creation
    print("\n--- 3. Submitting Live Citizen Grievance to Trigger Push Event ---")
    ticket_payload = {
        "citizenName": "K. Venkataiah",
        "citizenPhone": "9440198765",
        "village": "Vemulawada",
        "ward": "Ward 04",
        "district": "Rajanna Sircilla",
        "category": "water",
        "infraTitle": "Mission Bhagiratha Overhead Tank Distribution Valve",
        "description": "Continuous leakage at secondary pressure distribution valve causing low head pressure.",
        "latitude": 18.4721,
        "longitude": 78.8682,
        "priority": "High"
    }

    req_data = json.dumps(ticket_payload).encode("utf-8")
    post_req = urllib.request.Request(
        f"{BACKEND_URL}/api/v1/grievances",
        data=req_data,
        headers={"Content-Type": "application/json"}
    )
    with urllib.request.urlopen(post_req, timeout=5) as post_res:
        assert post_res.status in (200, 201), f"Grievance creation returned {post_res.status}"
        created = json.loads(post_res.read().decode())
        ticket_id = created.get("data", {}).get("ticketId")
        print(f"[PASS] Grievance created with Ticket ID: {ticket_id}")

    # Wait for the broadcasted event in the stream
    print("Waiting for real-time SSE push event...")
    found_event = False
    for _ in range(25):
        time.sleep(0.2)
        for evt in events_received:
            if evt.get("event") == "grievance.created" and ticket_id in evt.get("data", ""):
                found_event = True
                print(f"[PASS] Received live SSE event: event={evt['event']}, data={evt['data']}")
                break
        if found_event:
            break

    stop_stream.set()

    assert found_event, f"Did not receive grievance.created event for {ticket_id} in SSE stream. Events received: {events_received}"

    # 4. Verify Next.js Admin Portal Stream Proxy
    print("\n--- 4. Testing Admin Portal SSE Proxy Endpoint ---")
    proxy_req = urllib.request.Request(
        f"{ADMIN_PORTAL_URL}/api/status/stream",
        headers={"Accept": "text/event-stream"}
    )
    with urllib.request.urlopen(proxy_req, timeout=5) as proxy_res:
        content_type = proxy_res.headers.get("Content-Type", "")
        print(f"[PASS] Admin Portal /api/status/stream returned Content-Type: {content_type}")
        assert "text/event-stream" in content_type

    print("\n=================================================================")
    print("ALL REAL-TIME TELEMETRY PROBES PASSED (4/4 PASS)")
    print("GramDristi Sovereign Real-Time Push Engine is 100% OPERATIONAL")
    print("=================================================================")

if __name__ == "__main__":
    test_telemetry()
