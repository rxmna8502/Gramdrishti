"""
Purpose: Python bridge client interfacing with the genuine TypeScript PWA storage layer.
Eliminates in-test dictionary status mutations by delegating to Node CLI bridge.
"""

from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parents[2]
BRIDGE_SCRIPT = REPO_ROOT / "apps" / "web-portal" / "scripts" / "pwa_offline_bridge.ts"


class PWAOfflineBridge:
    """Executes the genuine Web Portal IndexedDB storage and sync manager via Node CLI."""

    def __init__(self) -> None:
        if not BRIDGE_SCRIPT.exists():
            raise FileNotFoundError(f"PWA Offline bridge script missing at {BRIDGE_SCRIPT}")

    def _invoke(self, command: str, payload: dict[str, Any] | None = None) -> dict[str, Any]:
        payload_str = json.dumps(payload or {})
        npx_bin = "npx.cmd" if sys.platform == "win32" else "npx"
        cmd = [npx_bin, "tsx", str(BRIDGE_SCRIPT), command, payload_str]
        res = subprocess.run(
            cmd,
            cwd=str(REPO_ROOT),
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
        )
        if res.returncode != 0:
            raise RuntimeError(f"PWA Bridge failed ({res.returncode}): {res.stderr}\n{res.stdout}")
        try:
            # Take the last line of stdout which contains the JSON output
            output_lines = [line.strip() for line in res.stdout.strip().splitlines() if line.strip()]
            for line in reversed(output_lines):
                if line.startswith("{") and line.endswith("}"):
                    return json.loads(line)
            raise ValueError(f"No JSON object found in bridge output: {res.stdout}")
        except Exception as exc:
            raise RuntimeError(f"Failed to parse bridge JSON: {res.stdout}") from exc

    def reset(self) -> None:
        """Reset the offline storage database state."""
        self._invoke("reset")

    def enqueue_survey(
        self,
        survey_id: str,
        answers: list[dict[str, str]],
        submission_id: str | None = None,
    ) -> dict[str, Any]:
        """Enqueue survey into IndexedDB storage."""
        payload: dict[str, Any] = {"surveyId": survey_id, "answers": answers}
        if submission_id:
            payload["clientSubmissionId"] = submission_id
        res = self._invoke("enqueue_survey", payload)
        return res["record"]

    def enqueue_evidence(
        self,
        survey_id: str,
        title: str,
        file_name: str,
        file_type: str = "image/jpeg",
        evidence_id: str | None = None,
        base64: str | None = None,
    ) -> dict[str, Any]:
        """Enqueue binary evidence into IndexedDB storage."""
        payload: dict[str, Any] = {
            "surveyId": survey_id,
            "title": title,
            "fileName": file_name,
            "fileType": file_type,
            "organizationId": "org-rural-01",
        }
        if evidence_id:
            payload["clientEvidenceId"] = evidence_id
        if base64:
            payload["base64"] = base64
        res = self._invoke("enqueue_evidence", payload)
        return res["record"]

    def flush_queue(
        self,
        mock_status: int = 200,
        simulate_drop: bool = False,
        api_base_url: str | None = None,
        auth_token: str | None = None,
    ) -> dict[str, Any]:
        """Flush offline queues with sync manager."""
        payload: dict[str, Any] = {"mockStatus": mock_status, "simulateDrop": simulate_drop}
        if api_base_url:
            payload["apiBaseUrl"] = api_base_url
        if auth_token:
            payload["authToken"] = auth_token
        return self._invoke("flush_queue", payload)

    def get_all_surveys(self) -> list[dict[str, Any]]:
        """Retrieve all stored surveys from IndexedDB."""
        res = self._invoke("get_all_surveys")
        return res.get("surveys", [])

    def get_all_evidence(self) -> list[dict[str, Any]]:
        """Retrieve all stored evidence records from IndexedDB."""
        res = self._invoke("get_all_evidence")
        return res.get("evidence", [])

    def get_counts(self) -> dict[str, int]:
        """Retrieve pending queue counts."""
        res = self._invoke("get_counts")
        return res.get("counts", {})

    def clear_synced(self) -> dict[str, Any]:
        """Clear synced records from IndexedDB."""
        return self._invoke("clear_synced")

    def test_mutex(self, concurrency: int = 10) -> dict[str, int]:
        """Verify SyncMutex concurrency guarantees."""
        res = self._invoke("test_mutex", {"concurrency": concurrency})
        return {"acquired": res["acquired"], "rejected": res["rejected"]}
