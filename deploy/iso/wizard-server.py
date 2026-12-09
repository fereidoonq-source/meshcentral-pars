"""Serve the installer wizard on localhost and prepare its private handoff."""

import argparse
from base64 import b64encode
from hashlib import pbkdf2_hmac
from http.server import BaseHTTPRequestHandler, HTTPServer
import importlib.util
import json
from pathlib import Path
import secrets
import subprocess


ROOT = Path(__file__).parent
spec = importlib.util.spec_from_file_location("wizard_handoff", ROOT / "wizard-handoff.py")
handoff = importlib.util.module_from_spec(spec)
spec.loader.exec_module(handoff)


def valid_password(value):
    if not isinstance(value, str) or not 12 <= len(value) <= 256 or any(c in value for c in "\r\n\0"):
        raise ValueError("Invalid password.")
    return value.encode("utf-8")


def prepare_answers(answers, hardware):
    ubuntu = valid_password(answers.pop("ubuntuPassword"))
    mesh_password = mesh_password_hash(answers.pop("meshPassword"))
    answers["ubuntuPasswordHash"] = subprocess.check_output(
        ["openssl", "passwd", "-6", "-stdin"], input=ubuntu + b"\n", timeout=10,
    ).decode().strip()
    result = handoff.prepare(answers, hardware)
    result["meshcentral"]["passwordHash"] = mesh_password
    return result


def mesh_password_hash(password):
    salt = b64encode(secrets.token_bytes(128))
    digest = b64encode(pbkdf2_hmac("sha384", valid_password(password), salt, 12000, 128))
    return (salt + b"," + digest).decode("ascii")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--font", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--port", type=int, default=18761)
    args = parser.parse_args()
    if args.output.exists():
        parser.error("Choose a fresh handoff output file.")
    authority = f"127.0.0.1:{args.port}"
    origin = "http://" + authority
    token = secrets.token_urlsafe(32)
    assets = {
        "/wizard": (ROOT / "wizard-preview.html", "text/html; charset=utf-8"),
        "/build/iso-web/public/fonts/vazirmatn/vazirmatn-33.003.woff2": (args.font, "font/woff2"),
    }

    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *_):
            pass

        def reply(self, body, content_type="application/json", status=200):
            self.send_response(status)
            self.send_header("Content-Type", content_type)
            self.send_header("Cache-Control", "no-store")
            self.send_header("X-Content-Type-Options", "nosniff")
            self.send_header("Content-Security-Policy",
                             "default-src 'self'; style-src 'self' 'unsafe-inline'; "
                             "script-src 'self' 'unsafe-inline'; frame-ancestors 'none'")
            self.end_headers()
            self.wfile.write(body)

        def do_GET(self):
            if self.headers.get("Host") != authority:
                self.reply(b"{}", status=403)
            elif self.path == "/hardware":
                self.reply(json.dumps({"hardware": handoff.inventory(), "requestToken": token}).encode())
            elif self.path == "/progress":
                phase_file = args.output.with_name("phase")
                phase = phase_file.read_text().strip() if phase_file.exists() else "prepared"
                self.reply(json.dumps({"phase": phase}).encode())
            elif self.path in assets:
                path, content_type = assets[self.path]
                self.reply(path.read_bytes(), content_type)
            else:
                self.reply(b"{}", status=404)

        def do_POST(self):
            if (self.path != "/prepare" or self.headers.get("Host") != authority or
                    self.headers.get("Origin") != origin or
                    not secrets.compare_digest(self.headers.get("X-Wizard-Token", ""), token)):
                self.reply(b"{}", status=403)
                return
            if args.output.exists():
                self.reply(b"{}", status=409)
                return
            try:
                size = int(self.headers.get("Content-Length", "0"))
                if not 0 < size <= 16384:
                    raise ValueError("Invalid request size.")
                answers = json.loads(self.rfile.read(size))
                if not isinstance(answers, dict):
                    raise ValueError("Expected an object.")
                result = prepare_answers(answers, handoff.inventory())
                handoff.write_private(args.output, result)
            except (OSError, ValueError, KeyError, TypeError, subprocess.SubprocessError):
                self.reply(b"{}", status=400)
                return
            self.reply(b'{"ready":true}')

    with HTTPServer(("127.0.0.1", args.port), Handler) as server:
        server.serve_forever()


if __name__ == "__main__":
    main()
