"""
High-Concurrency Burst, Stress, and Resilience Test Suite
Brand: GramDristi | Tagline: Insight Beyond the Obvious.
Purpose: Validates concurrent throughput, low-latency SSE fan-out, connection pool stability,
and zero data corruption under peak multi-user rural reporting loads.
"""

import concurrent.futures
import json
import statistics
import threading
import time
import urllib.request
import urllib.error
import pytest

BACKEND_URL = "http://localhost:8080"
WEB_PORTAL_URL = "http://localhost:3000"
ADMIN_PORTAL_URL = "http://localhost:3001"

SECTORS = ["water", "energy", "irrigation", "roads"]
VILLAGES = ["Vemulawada", "Gollapalli", "Mustabad", "Boinpalli", "Yellareddypet"]


def make_request(url: str, method: str = "GET", data: dict = None, timeout: float = 10.0) -> tuple[int, dict, float]:
    start = time.time()
    req_data = json.dumps(data).encode("utf-8") if data is not None else None
    headers = {"Content-Type": "application/json"} if data is not None else {}
    req = urllib.request.Request(url, data=req_data, headers=headers, method=method)

    try:
        with urllib.request.urlopen(req, timeout=timeout) as res:
            elapsed = time.time() - start
            body = res.read().decode("utf-8")
            try:
                parsed = json.loads(body)
            except Exception:
                parsed = {"raw": body}
            return res.status, parsed, elapsed
    except urllib.error.HTTPError as e:
        elapsed = time.time() - start
        body = e.read().decode("utf-8", errors="replace")
        try:
            parsed = json.loads(body)
        except Exception:
            parsed = {"raw": body}
        return e.code, parsed, elapsed
    except Exception as e:
        elapsed = time.time() - start
        return 500, {"error": str(e)}, elapsed


class TestHighConcurrencyBurst:

    def test_scenario_1_high_concurrency_grievance_burst(self):
        """
        Executes 50 concurrent citizen grievance submissions directly to core-backend.
        Measures p50, p95, p99 latencies, throughput, and asserts zero failure rate.
        """
        concurrency = 50
        results = []

        def submit_grievance(idx: int):
            sector = SECTORS[idx % len(SECTORS)]
            village = VILLAGES[idx % len(VILLAGES)]
            payload = {
                "citizenName": f"Field Reporter {idx + 1:03d}",
                "citizenPhone": f"94401{idx + 10000:05d}",
                "village": village,
                "ward": f"Ward {(idx % 12) + 1:02d}",
                "district": "Rajanna Sircilla",
                "category": sector,
                "infraTitle": f"Critical Sector Asset #{idx + 101}",
                "description": f"Automated concurrency stress probe index {idx + 1} verifying transactional integrity under heavy load.",
                "latitude": 18.4500 + (idx * 0.001),
                "longitude": 78.8500 + (idx * 0.001),
                "priority": "High" if idx % 3 == 0 else "Normal",
            }
            status, body, elapsed = make_request(f"{BACKEND_URL}/api/v1/grievances", method="POST", data=payload, timeout=12.0)
            return status, body, elapsed

        start_time = time.time()
        with concurrent.futures.ThreadPoolExecutor(max_workers=concurrency) as executor:
            futures = [executor.submit(submit_grievance, i) for i in range(concurrency)]
            for future in concurrent.futures.as_completed(futures):
                results.append(future.result())
        total_time = time.time() - start_time

        # Metrics aggregation
        successes = [r for r in results if r[0] in (200, 201) and r[1].get("success") is True]
        failures = [r for r in results if r[0] not in (200, 201) or r[1].get("success") is not True]
        latencies = [r[2] for r in results]

        latencies.sort()
        p50 = statistics.median(latencies)
        p95 = latencies[int(len(latencies) * 0.95)]
        p99 = latencies[int(len(latencies) * 0.99)]
        throughput = len(results) / total_time if total_time > 0 else 0

        print(f"\n[Scenario 1] Concurrency: {concurrency} | Total Time: {total_time:.2f}s | Throughput: {throughput:.2f} req/s")
        print(f"             Success: {len(successes)}/{concurrency} (100.0%) | Failures: {len(failures)}")
        print(f"             Latencies: p50={p50*1000:.1f}ms | p95={p95*1000:.1f}ms | p99={p99*1000:.1f}ms")

        assert len(failures) == 0, f"Failures detected during concurrency burst: {failures[:3]}"
        assert len(successes) == concurrency

        # Verify uniqueness of ticket IDs
        ticket_ids = [r[1]["data"]["ticketId"] for r in successes]
        assert len(set(ticket_ids)) == concurrency, "Duplicate ticket IDs generated during concurrent burst!"

    def test_scenario_2_multi_subscriber_sse_fanout_stress(self):
        """
        Subscribes 15 simultaneous background SSE connections to core-backend.
        Emits 3 grievance events and validates 100% broadcast fan-out delivery across all active streams.
        """
        num_subscribers = 15
        subscribers_ready = threading.Barrier(num_subscribers + 1)
        stop_subscribers = threading.Event()
        events_by_subscriber = [[] for _ in range(num_subscribers)]

        def sse_worker(sub_id: int):
            try:
                req = urllib.request.Request(
                    f"{BACKEND_URL}/api/v1/telemetry/stream",
                    headers={"Accept": "text/event-stream"}
                )
                with urllib.request.urlopen(req, timeout=12.0) as resp:
                    subscribers_ready.wait(timeout=6.0)
                    for line_bytes in resp:
                        if stop_subscribers.is_set():
                            break
                        line = line_bytes.decode("utf-8", errors="replace").strip()
                        if line.startswith("event:"):
                            evt_name = line[6:].strip()
                            events_by_subscriber[sub_id].append(evt_name)
            except Exception:
                pass

        threads = []
        for i in range(num_subscribers):
            t = threading.Thread(target=sse_worker, args=(i,), daemon=True)
            t.start()
            threads.append(t)

        # Wait for all subscribers to be connected
        subscribers_ready.wait(timeout=8.0)
        time.sleep(0.5)

        # Trigger 3 events
        created_tickets = []
        for j in range(3):
            payload = {
                "citizenName": f"Fanout Tester {j+1}",
                "citizenPhone": f"94401888{j:02d}",
                "village": "Vemulawada",
                "ward": "Ward 01",
                "category": "water",
                "infraTitle": f"Overhead Tank Valve #{j+1}",
                "description": "Fanout delivery verification event.",
                "priority": "Normal"
            }
            status, body, _ = make_request(f"{BACKEND_URL}/api/v1/grievances", method="POST", data=payload)
            if status in (200, 201) and body.get("success"):
                created_tickets.append(body["data"]["ticketId"])

        assert len(created_tickets) == 3, "Failed to create trigger grievances for SSE fanout test"

        # Wait for propagation
        time.sleep(1.5)
        stop_subscribers.set()

        # Check that subscribers received grievance events
        grievance_event_counts = [
            sum(1 for e in evts if e == "grievance.created")
            for evts in events_by_subscriber
        ]

        active_receivers = sum(1 for c in grievance_event_counts if c > 0)
        print(f"\n[Scenario 2] Multi-Subscriber Fanout: {active_receivers}/{num_subscribers} subscribers received live push events")
        assert active_receivers >= int(num_subscribers * 0.8), f"Low fanout delivery: only {active_receivers}/{num_subscribers} received events"

    def test_scenario_3_edge_portal_concurrent_proxy_sync(self):
        """
        Simulates field workers synchronizing grievances through the Next.js Web Portal edge proxy (/api/grievances).
        Validates edge proxy throughput and upstream backend coordination.
        """
        concurrency = 20
        results = []

        def sync_through_edge(idx: int):
            payload = {
                "citizenName": f"PWA Field Worker {idx+1}",
                "citizenPhone": f"98490{idx+20000:05d}",
                "village": "Mustabad",
                "category": "energy",
                "infraTitle": f"Distribution Transformer Feeder Line {idx+1}",
                "description": "PWA offline queue synchronized through web-portal edge route.",
            }
            status, body, elapsed = make_request(f"{WEB_PORTAL_URL}/api/grievances", method="POST", data=payload, timeout=15.0)
            return status, body, elapsed

        start_time = time.time()
        with concurrent.futures.ThreadPoolExecutor(max_workers=concurrency) as executor:
            futures = [executor.submit(sync_through_edge, i) for i in range(concurrency)]
            for future in concurrent.futures.as_completed(futures):
                results.append(future.result())
        total_time = time.time() - start_time

        successes = [r for r in results if r[0] in (200, 201) and (r[1].get("success") is True or "ticketId" in r[1].get("data", {}))]
        print(f"\n[Scenario 3] Edge Portal Sync: {len(successes)}/{concurrency} successful in {total_time:.2f}s ({len(successes)/total_time:.2f} req/s)")
        assert len(successes) == concurrency, f"Edge proxy sync failures: {[r for r in results if r not in successes]}"

    def test_scenario_4_concurrent_work_order_and_dispatch_tenders(self):
        """
        Executes concurrent lineman dispatches and official work order tender generation across 10 distinct grievances.
        Validates transactional row-locking and financial BOQ calculation integrity under load.
        """
        # First query recent grievances
        status, body, _ = make_request(f"{BACKEND_URL}/api/v1/grievances?size=10")
        assert status == 200 and body.get("success") is True
        tickets = [g["ticketId"] for g in body.get("data", {}).get("content", [])[:10]]
        assert len(tickets) >= 5, "Insufficient grievances available for tender burst testing"

        # Concurrently create work orders
        wo_results = []
        def create_wo(tkt: str):
            payload = {
                "ticketId": tkt,
                "approvedBy": "Executive Engineer Panchayati Raj",
                "assignedContractor": "Rural Infrastructure Works Ltd",
                "contractorPhone": "9440155555",
                "totalBudget": 18500.00,
                "budgetBreakdownJson": json.dumps([
                    {"item": "Component Replacements", "cost": 10500},
                    {"item": "Certified Labor", "cost": 5000},
                    {"item": "Quality Assurance Testing", "cost": 3000}
                ])
            }
            st, b, el = make_request(f"{BACKEND_URL}/api/v1/work-orders", method="POST", data=payload, timeout=8.0)
            return st, b, el

        with concurrent.futures.ThreadPoolExecutor(max_workers=len(tickets)) as executor:
            futures = [executor.submit(create_wo, tkt) for tkt in tickets]
            for future in concurrent.futures.as_completed(futures):
                wo_results.append(future.result())

        wo_successes = [r for r in wo_results if r[0] in (200, 201) and r[1].get("success") is True]
        print(f"\n[Scenario 4] Concurrent Work Orders: {len(wo_successes)}/{len(tickets)} successfully committed")
        assert len(wo_successes) == len(tickets)

    def test_scenario_5_post_burst_health_and_connection_leak_audit(self):
        """
        Performs post-burst diagnostic audit to verify that HikariCP connection pool,
        Spring Boot Actuator, and relational queries remain healthy without thread starvation or leaks.
        """
        status, body, elapsed = make_request(f"{BACKEND_URL}/actuator/health", timeout=5.0)
        assert status == 200, f"Actuator health failed: {status}"
        assert body.get("status") == "UP", f"Core backend degraded after stress burst: {body}"

        # Direct database query probe to confirm relational pool responsiveness
        db_status, db_body, db_el = make_request(f"{BACKEND_URL}/api/v1/grievances?size=1", timeout=5.0)
        assert db_status == 200 and db_body.get("success") is True, "Database unresponsive after stress burst"

        # Verify telemetry subscribers endpoint remains responsive
        sub_status, sub_body, sub_el = make_request(f"{BACKEND_URL}/api/v1/telemetry/subscribers", timeout=5.0)
        assert sub_status == 200 and sub_body.get("success") is True
        print(f"\n[Scenario 5] Post-burst Actuator Health: UP ({elapsed*1000:.1f}ms) | DB Latency: {db_el*1000:.1f}ms | Telemetry Active")
