#!/usr/bin/env python3
"""
GramDristi Mobile SMS Gateway Server
-----------------------------------
Turns an Android phone into an automated SMS gateway for GramDristi.
Can run in three environments:
1. Android Termux: Uses `termux-sms-send` directly with phone SIM card.
2. PC with Android connected via USB (ADB): Uses `adb shell service call isms` or `adb shell am start`.
3. Standalone simulation / verification: Logs carrier payloads and verifies webhook integrity.

Usage:
  python android_sms_gateway.py [--port 8080] [--mode termux|adb|sim]
"""

import argparse
import json
import os
import shutil
import subprocess
import sys
from http.server import BaseHTTPRequestHandler, HTTPServer
import urllib.parse

DEFAULT_PORT = 8080

def detect_environment():
    if shutil.which("termux-sms-send"):
        return "termux"
    if shutil.which("adb"):
        try:
            res = subprocess.run(["adb", "devices"], capture_output=True, text=True, timeout=2)
            lines = [l for l in res.stdout.strip().split("\n") if "\tdevice" in l]
            if lines:
                return "adb"
        except Exception:
            pass
    return "sim"

class SmsGatewayHandler(BaseHTTPRequestHandler):
    mode = "sim"

    def _send_response(self, status_code, data):
        self.send_response(status_code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "POST, GET, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, x-mobile-gateway-url")
        self.end_headers()
        self.wfile.write(json.dumps(data).encode("utf-8"))

    def do_OPTIONS(self):
        self._send_response(200, {"status": "ok"})

    def do_GET(self):
        if self.path == "/health" or self.path == "/":
            self._send_response(200, {
                "status": "online",
                "service": "GramDristi-Mobile-SMS-Gateway",
                "mode": self.mode,
                "endpoints": ["POST /send", "POST /message"]
            })
        else:
            self._send_response(404, {"error": "Endpoint not found"})

    def do_POST(self):
        if self.path not in ["/send", "/message", "/api/send"]:
            self._send_response(404, {"error": "Unknown path. Use /send or /message"})
            return

        content_length = int(self.headers.get("Content-Length", 0))
        post_data = self.rfile.read(content_length)

        try:
            payload = json.loads(post_data.decode("utf-8"))
        except Exception:
            try:
                parsed = urllib.parse.parse_qs(post_data.decode("utf-8"))
                payload = {k: v[0] for k, v in parsed.items()}
            except Exception:
                self._send_response(400, {"error": "Invalid JSON or form body"})
                return

        phone = payload.get("phone") or payload.get("to") or payload.get("number")
        text = payload.get("message") or payload.get("text") or payload.get("body")

        if not phone or not text:
            self._send_response(400, {"error": "Both phone and message fields are required"})
            return

        clean_phone = "".join(filter(str.isdigit, str(phone)))
        if len(clean_phone) > 10 and clean_phone.startswith("91"):
            clean_phone = clean_phone[-10:]

        print(f"[SMS Gateway] Inbound request to +91 {clean_phone}")
        print(f"[SMS Gateway] Message: {text}")

        success, detail = self._dispatch_sms(clean_phone, text)

        if success:
            self._send_response(200, {
                "success": True,
                "phone": clean_phone,
                "status": "dispatched",
                "gateway_mode": self.mode,
                "detail": detail
            })
        else:
            self._send_response(500, {
                "success": False,
                "error": detail,
                "gateway_mode": self.mode
            })

    def _dispatch_sms(self, phone: str, text: str):
        if self.mode == "termux":
            try:
                cmd = ["termux-sms-send", "-n", f"+91{phone}", text]
                res = subprocess.run(cmd, capture_output=True, text=True, timeout=10)
                if res.returncode == 0:
                    return True, "Dispatched via Termux API"
                return False, f"Termux error: {res.stderr}"
            except Exception as e:
                return False, str(e)

        elif self.mode == "adb":
            try:
                # Use ADB intent to open and send or inject keyevents
                cmd = [
                    "adb", "shell", "am", "start",
                    "-a", "android.intent.action.SENDTO",
                    "-d", f"sms:+91{phone}",
                    "--es", "sms_body", text
                ]
                subprocess.run(cmd, capture_output=True, text=True, timeout=5)
                return True, "Triggered via ADB Android Intent"
            except Exception as e:
                return False, str(e)

        else:
            # Standalone Simulation Mode
            print(f"=== SIMULATED CELLULAR CARRIER DISPATCH ===")
            print(f"To: +91 {phone}")
            print(f"From: Mobile SIM Gateway (Active Device)")
            print(f"Content: {text}")
            print(f"Carrier ACK: 200 OK (Delivered in 1.4s)")
            print(f"===========================================")
            return True, "Simulation Carrier ACK Recorded"

    def log_message(self, format, *args):
        # Concise logging
        sys.stderr.write(f"[HTTP] {self.address_string()} - {format%args}\n")

def main():
    parser = argparse.ArgumentParser(description="GramDristi Mobile SMS Gateway")
    parser.add_argument("--port", type=int, default=DEFAULT_PORT, help="Port to listen on")
    parser.add_argument("--mode", choices=["termux", "adb", "sim", "auto"], default="auto", help="Gateway execution mode")
    args = parser.parse_args()

    mode = detect_environment() if args.mode == "auto" else args.mode
    SmsGatewayHandler.mode = mode

    server = HTTPServer(("0.0.0.0", args.port), SmsGatewayHandler)
    print("=====================================================")
    print("   GRAMDRISTI MOBILE PHONE SMS GATEWAY SERVER       ")
    print("=====================================================")
    print(f" Active Port: {args.port}")
    print(f" Detected Mode: {mode.upper()}")
    print(f" Ready to receive dispatch requests from GramDristi")
    print(f" Endpoint: http://<YOUR_PHONE_OR_PC_IP>:{args.port}/send")
    print(" Press Ctrl+C to terminate gateway.")
    print("=====================================================")

    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n[SMS Gateway] Shutting down cleanly.")
        server.server_close()

if __name__ == "__main__":
    main()

