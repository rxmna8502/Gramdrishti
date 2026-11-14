"""
GramDristi Sovereign Platform -- High-Concurrency Stress Benchmark Runner
Insight Beyond the Obvious.
"""

from __future__ import annotations

import re
import subprocess
import sys
import time
from pathlib import Path

# Ensure utf-8 output encoding
if hasattr(sys.stdout, "reconfigure"):
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
        sys.stderr.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass

REPO_ROOT = Path(__file__).resolve().parents[2]
STRESS_FILE = REPO_ROOT / "tests" / "performance" / "test_high_concurrency_burst.py"


def main() -> int:
    print("=" * 70)
    print("GramDristi High-Concurrency Stress & Resilience Benchmark")
    print("Insight Beyond the Obvious.")
    print("=" * 70)

    start = time.time()
    cmd = [sys.executable, "-m", "pytest", str(STRESS_FILE), "-v", "-s", "--tb=short"]
    result = subprocess.run(cmd, cwd=str(REPO_ROOT), capture_output=True, text=True, encoding="utf-8", errors="replace")
    duration = time.time() - start

    output = result.stdout + "\n" + result.stderr
    print(output)

    m_pass = re.search(r"(\d+) passed", output)
    m_fail = re.search(r"(\d+) failed", output)
    passed_count = int(m_pass.group(1)) if m_pass else 0
    failed_count = int(m_fail.group(1)) if m_fail else 0

    print("=" * 70)
    print("                  STRESS BENCHMARK EXECUTION SUMMARY")
    print("=" * 70)
    print(f"Total Scenarios Executed : {passed_count + failed_count}")
    print(f"Passed Scenarios         : {passed_count}")
    print(f"Failed Scenarios         : {failed_count}")
    print(f"Execution Duration       : {duration:.2f}s")
    print(f"Overall Status           : {'ALL PASS' if failed_count == 0 and passed_count >= 5 else 'FAILED'}")
    print("=" * 70)

    if failed_count == 0 and passed_count >= 5:
        print("[+] SUCCESS: GramDristi Platform passed high-concurrency burst and stress verification.")
        return 0
    else:
        print("[-] FAIL: Concurrency benchmarks did not meet pass criteria.")
        return 1


if __name__ == "__main__":
    sys.exit(main())
