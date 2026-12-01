#!/usr/bin/env python3
"""
Automated CI Security & Functional Verification Suite for Nexus Retro Arcade.
Boots server.py on an isolated test port and verifies OWASP Top 10 defenses,
strict CSP, API integrity, and WebSocket multiplayer room controls.
"""

import base64
import json
import os
import re
import socket
import struct
import subprocess
import sys
import time
import urllib.error
import urllib.request

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TEST_PORT = 18080
BASE_URL = f"http://127.0.0.1:{TEST_PORT}"


def wait_for_server(timeout=10.0):
    deadline = time.time() + timeout
    while time.time() < deadline:
        try:
            with urllib.request.urlopen(f"{BASE_URL}/api/games", timeout=1) as r:
                if r.status == 200:
                    return
        except Exception:
            time.sleep(0.2)
    raise RuntimeError("Test server failed to start in time")


def ws_connect(origin=f"http://localhost:{TEST_PORT}"):
    s = socket.create_connection(("127.0.0.1", TEST_PORT), timeout=5)
    key = base64.b64encode(os.urandom(16)).decode()
    req = (
        f"GET /ws HTTP/1.1\r\n"
        f"Host: localhost:{TEST_PORT}\r\n"
        f"Origin: {origin}\r\n"
        f"Upgrade: websocket\r\n"
        f"Connection: Upgrade\r\n"
        f"Sec-WebSocket-Key: {key}\r\n"
        f"Sec-WebSocket-Version: 13\r\n\r\n"
    )
    s.sendall(req.encode())
    buf = b""
    while b"\r\n\r\n" not in buf:
        chunk = s.recv(4096)
        if not chunk:
            break
        buf += chunk
    return s, buf


def ws_send(s, obj):
    data = json.dumps(obj).encode("utf-8")
    mask = os.urandom(4)
    if len(data) < 126:
        hdr = bytearray([0x81, 0x80 | len(data)])
    else:
        hdr = bytearray([0x81, 0x80 | 126]) + struct.pack("!H", len(data))
    masked = bytes(data[i] ^ mask[i % 4] for i in range(len(data)))
    s.sendall(bytes(hdr) + mask + masked)


def ws_recv(s):
    hdr = s.recv(2)
    length = hdr[1] & 0x7F
    if length == 126:
        length = struct.unpack("!H", s.recv(2))[0]
    payload = b""
    while len(payload) < length:
        payload += s.recv(length - len(payload))
    return json.loads(payload.decode("utf-8"))


def run_suite():
    env = dict(os.environ)
    env["NEXUS_BIND_HOST"] = "127.0.0.1"
    proc = subprocess.Popen(
        [sys.executable, os.path.join(BASE_DIR, "server.py"), str(TEST_PORT)],
        cwd=BASE_DIR,
        env=env,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
    )
    try:
        wait_for_server()

        # 1. A01: Sensitive / traversal / directory-listing paths must return 403/404
        blocked_paths = [
            "/server.py",
            "/run_game_daemon.sh",
            "/ascii-game.service",
            "/.github/workflows/ci-cd.yml",
            "/.git/config",
            "/scripts/",
            "/scripts/fetch_official_covers.py",
            "/tests/",
            "/roms/",
            "/covers/",
            "/js/ps5.js",
            "/security.log",
            "/public_url.txt",
            "/../../etc/passwd",
            "/%2e%2e/etc/passwd",
            "/roms/snes/..%2F..%2Fserver.py",
            "/roms/genesis/..%2F..%2Fserver.py",
            "/roms/ps1/..%2F..%2Fserver.py",
            "/bios/.gitkeep",
            "/emulatorjs/data/LICENSE",
            "/admin_token.txt",
            "/analytics.db",
        ]
        for p in blocked_paths:
            try:
                urllib.request.urlopen(BASE_URL + p, timeout=3)
                raise AssertionError(f"SECURITY FAIL: {p} returned 200 instead of 403!")
            except urllib.error.HTTPError as e:
                assert e.code in (403, 404), f"Unexpected status {e.code} for {p}"
        print(f"[PASS] A01: Blocked {len(blocked_paths)} sensitive/traversal paths")

        # 2. A05/A03: Security Headers + Strict CSP (no inline scripts/onerror)
        for page in ["/", "/index.html", "/player.html", "/controller.html"]:
            with urllib.request.urlopen(BASE_URL + page, timeout=4) as r:
                assert r.status == 200
                hdrs = {k.lower(): v for k, v in r.headers.items()}
                assert "python" not in hdrs.get("server", "").lower(), hdrs.get("server")
                assert hdrs.get("x-content-type-options") == "nosniff"
                assert hdrs.get("x-frame-options") == "SAMEORIGIN"
                assert hdrs.get("referrer-policy") == "no-referrer"
                csp = hdrs.get("content-security-policy", "")
                assert "script-src 'self'" in csp, csp
                assert "unsafe-eval" not in csp, csp
                body = r.read().decode("utf-8")
                assert not re.search(r"<script(?![^>]*\bsrc=)[^>]*>", body, re.I), f"Inline script in {page}"
                assert "onerror=" not in body.lower(), f"Inline onerror in {page}"
        print("[PASS] A05/A03: Strict CSP & OWASP security headers verified on all pages")

        # 2b. Batocera player: EmulatorJS needs eval/WebAssembly/blob workers, so it gets a scoped CSP.
        for page in ["/batocera.html", "/emulatorjs/data/loader.js"]:
            with urllib.request.urlopen(BASE_URL + page, timeout=4) as r:
                assert r.status == 200, page
                hdrs = {k.lower(): v for k, v in r.headers.items()}
                csp = hdrs.get("content-security-policy", "")
                assert "script-src 'self' blob:" in csp and "'wasm-unsafe-eval'" in csp, csp
                assert "frame-ancestors 'self'" in csp and "object-src 'none'" in csp, csp
                assert "http:" not in csp and "https:" not in csp, f"Batocera CSP allows remote origins: {csp}"
                assert hdrs.get("x-content-type-options") == "nosniff"
                if page.endswith(".html"):
                    body = r.read().decode("utf-8")
                    assert not re.search(r"<script(?![^>]*\bsrc=)[^>]*>", body, re.I), f"Inline script in {page}"
        print("[PASS] A05: Batocera WASM CSP relaxation is scoped to /batocera.html + /emulatorjs/ only")

        # 3. Functional API & Active Assets
        with urllib.request.urlopen(BASE_URL + "/api/games", timeout=4) as r:
            games = json.loads(r.read().decode("utf-8"))
        assert len(games) >= 253, f"Expected at least 253 games, got {len(games)}"
        assert len({g["id"] for g in games}) == len(games), "Duplicate game ids in catalog"
        for asset in ["/js/nexus.js", "/js/player.js", "/js/controller.js", "/js/netplay.js", "/js/qr.js", "/css/nexus.css", "/js/batocera.js"]:
            with urllib.request.urlopen(BASE_URL + asset, timeout=4) as r:
                assert r.status == 200, f"Asset {asset} failed"
        print(f"[PASS] Functional: {len(games)} games catalog & all active assets verified")

        # 4. A07: CSWSH Origin check
        s_evil, resp_evil = ws_connect(origin="https://evil.attacker")
        s_evil.close()
        assert b"403" in resp_evil, f"Expected 403 CSWSH rejection, got {resp_evil}"
        print("[PASS] A07: Cross-Site WebSocket Hijacking Origin rejected (403)")

        # 5. A02/A03: WebSocket 6-char room + ROM injection defense + P2 input relay
        c1, h1 = ws_connect()
        assert b"101" in h1, h1
        ws_send(c1, {"type": "create_room", "rom": "https://evil.com/evil.nes", "title": "<script>x</script>"})
        err = ws_recv(c1)
        assert err.get("type") == "error", err

        ws_send(c1, {"type": "create_room", "rom": "roms/Contra (USA).nes", "title": "Contra"})
        created = ws_recv(c1)
        assert created.get("type") == "room_created" and len(created.get("code", "")) == 6, created
        code = created["code"]

        with urllib.request.urlopen(f"{BASE_URL}/api/room?code={code}", timeout=3) as r:
            room_info = json.loads(r.read().decode("utf-8"))
            assert room_info.get("exists") is True and room_info.get("code") == code, room_info

        c2, h2 = ws_connect()
        assert b"101" in h2, h2
        ws_send(c2, {"type": "join_room", "code": code, "clientType": "guest"})
        joined = ws_recv(c2)
        assert joined.get("type") == "room_joined"
        _ = ws_recv(c1)  # peer_joined

        ws_send(c2, {"type": "input", "player": 2, "btn": 4, "pressed": True})
        relayed = ws_recv(c1)
        assert relayed.get("player") == 2 and relayed.get("btn") == 4 and relayed.get("pressed") is True

        c1.close()
        c2.close()
        print(f"[PASS] A02/A03: Malicious ROM blocked, 6-char room ({code}) & P2 relay verified")

        # 6. SEO Assets, Analytics Event Logging & Protected Dashboard Verification
        with urllib.request.urlopen(BASE_URL + "/robots.txt", timeout=4) as r:
            assert r.status == 200
            assert "replayx.duckdns.org/sitemap.xml" in r.read().decode("utf-8")

        with urllib.request.urlopen(BASE_URL + "/sitemap.xml", timeout=4) as r:
            assert r.status == 200
            assert "<loc>https://replayx.duckdns.org/</loc>" in r.read().decode("utf-8")

        with urllib.request.urlopen(BASE_URL + "/manifest.json", timeout=4) as r:
            assert r.status == 200
            manifest_data = json.loads(r.read().decode("utf-8"))
            assert "ReplayX" in manifest_data["name"]

        for static_seo in ["/icons/icon-192.png", "/icons/icon-512.png", "/favicon.ico", "/admin/dashboard.html"]:
            with urllib.request.urlopen(BASE_URL + static_seo, timeout=4) as r:
                assert r.status == 200, f"Failed to fetch {static_seo}"

        # AdSense ads.txt verification
        with urllib.request.urlopen(BASE_URL + "/ads.txt", timeout=4) as r:
            assert r.status == 200
            ads_txt_content = r.read().decode("utf-8")
            assert "pub-1669896747253545" in ads_txt_content

        # Analytics & AdSense client integration verification
        with urllib.request.urlopen(BASE_URL + "/js/analytics.js", timeout=4) as r:
            assert r.status == 200
            analytics_js = r.read().decode("utf-8")
            assert "ca-pub-1669896747253545" in analytics_js
            assert "G-FT7DYXPC7M" in analytics_js

        # Google Search Console site verification meta tag
        with urllib.request.urlopen(BASE_URL + "/", timeout=4) as r:
            assert r.status == 200
            index_html = r.read().decode("utf-8")
            assert "bPodf2J8QPYBLPVh0R8BnEsynbOsXm3fXa0PnJhMcr8" in index_html

        # Analytics Event POST
        post_req = urllib.request.Request(
            BASE_URL + "/api/event",
            data=json.dumps({"event": "page_view", "game_id": "test_game", "console": "nes"}).encode("utf-8"),
            headers={"Content-Type": "application/json"}
        )
        with urllib.request.urlopen(post_req, timeout=4) as r:
            assert r.status == 200
            res = json.loads(r.read().decode("utf-8"))
            assert res.get("success") is True

        # Analytics GET without token -> 401
        try:
            urllib.request.urlopen(BASE_URL + "/api/analytics", timeout=4)
            raise AssertionError("Expected 401 Unauthorized for /api/analytics without token")
        except urllib.error.HTTPError as e:
            assert e.code == 401, f"Expected 401, got {e.code}"

        # Analytics GET with valid token -> 200
        token_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "admin_token.txt")
        with open(token_path, "r") as tf:
            admin_tok = tf.read().strip()

        auth_req = urllib.request.Request(
            BASE_URL + "/api/analytics",
            headers={"Authorization": f"Bearer {admin_tok}"}
        )
        with urllib.request.urlopen(auth_req, timeout=4) as r:
            assert r.status == 200
            stats = json.loads(r.read().decode("utf-8"))
            assert "summary" in stats and "daily_stats" in stats and "top_games" in stats

        print("[PASS] SEO & Analytics: robots, sitemap, manifest, icons, /api/event & auth dashboard verified")
        print("=== CI SECURITY & FUNCTIONAL SUITE PASSED ===")
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except subprocess.TimeoutExpired:
            proc.kill()


if __name__ == "__main__":
    run_suite()
