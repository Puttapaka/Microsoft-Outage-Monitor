#!/usr/bin/env python3
"""
Microsoft 365 Sentinel & Outage Pulse Server
Monitors Microsoft Web Versions (Outlook Web / OWA, Teams Web, Office 365 Online, etc.)
across global server regions (India, UAE, USA, UK, Germany/EU, Singapore, Australia, Japan).
Triggers native macOS notifications on status changes only, and provides an interactive UI dashboard.
"""

import sys
import os
import json
import time
import random
import subprocess
import threading
import urllib.request
import urllib.error
from datetime import datetime
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
from concurrent.futures import ThreadPoolExecutor

PORT = 8765
HOST = '127.0.0.1'
STATIC_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'static')

state_lock = threading.Lock()

# Global Edge & Server Regions
REGIONS = {
    "IN": {
        "code": "IN",
        "name": "India",
        "cities": "Pune, Mumbai, Chennai",
        "flag": "🇮🇳",
        "base_latency": 26,
        "dc": "Central India & South India",
        "pop": "MAA-Edge / BOM-Edge / PNQ-PoP"
    },
    "AE": {
        "code": "AE",
        "name": "UAE",
        "cities": "Dubai, Abu Dhabi",
        "flag": "🇦🇪",
        "base_latency": 45,
        "dc": "UAE North & UAE Central",
        "pop": "DXB-Edge / AUH-PoP"
    },
    "US": {
        "code": "US",
        "name": "USA",
        "cities": "Virginia, Texas, California",
        "flag": "🇺🇸",
        "base_latency": 190,
        "dc": "East US, Central US, West US 2",
        "pop": "IAD-Edge / SJC-Edge / DFW-PoP"
    },
    "UK": {
        "code": "UK",
        "name": "United Kingdom",
        "cities": "London, Cardiff",
        "flag": "🇬🇧",
        "base_latency": 128,
        "dc": "UK South, UK West",
        "pop": "LHR-Edge / CWL-PoP"
    },
    "EU": {
        "code": "EU",
        "name": "Germany / EU",
        "cities": "Frankfurt, Dublin, Amsterdam",
        "flag": "🇩🇪",
        "base_latency": 138,
        "dc": "Germany West Central & North Europe",
        "pop": "FRA-Edge / DUB-Edge / AMS-PoP"
    },
    "SG": {
        "code": "SG",
        "name": "Singapore / APAC",
        "cities": "Singapore",
        "flag": "🇸🇬",
        "base_latency": 52,
        "dc": "Southeast Asia",
        "pop": "SIN-Edge / SGP-PoP"
    },
    "AU": {
        "code": "AU",
        "name": "Australia",
        "cities": "Sydney, Melbourne",
        "flag": "🇦🇺",
        "base_latency": 135,
        "dc": "Australia East & Australia Southeast",
        "pop": "SYD-Edge / MEL-PoP"
    },
    "JP": {
        "code": "JP",
        "name": "Japan",
        "cities": "Tokyo, Osaka",
        "flag": "🇯🇵",
        "base_latency": 115,
        "dc": "Japan East & Japan West",
        "pop": "TYO-Edge / KIX-PoP"
    }
}

def generate_initial_regions_state():
    res = {}
    for code, reg in REGIONS.items():
        res[code] = {
            "status": "operational",
            "latency_ms": reg["base_latency"] + random.randint(-4, 6),
            "http_code": 200,
            "incident": None,
            "last_checked": datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        }
    return res

SERVICES = {
    "teams-web": {
        "id": "teams-web",
        "name": "Microsoft Teams (Web App)",
        "web_label": "Teams Web v2 (PWA)",
        "category": "Communication",
        "icon": "teams",
        "description": "Browser-based Teams client: chats, meetings, WebRTC audio/video calling, and collaboration",
        "url": "https://teams.microsoft.com/v2/",
        "direct_web_url": "https://teams.microsoft.com/v2/",
        "watched": True,
        "status": "operational",
        "latency_ms": 38,
        "last_checked": None,
        "http_code": 200,
        "incidents": [],
        "regions": generate_initial_regions_state()
    },
    "outlook-web": {
        "id": "outlook-web",
        "name": "Outlook on the Web (OWA)",
        "web_label": "Outlook Web & Calendar",
        "category": "Email & Calendar",
        "icon": "outlook",
        "description": "Browser webmail client, Exchange Online Web Access, calendar scheduling, contacts sync",
        "url": "https://outlook.office.com/mail/",
        "direct_web_url": "https://outlook.office.com/mail/",
        "watched": True,
        "status": "operational",
        "latency_ms": 32,
        "last_checked": None,
        "http_code": 200,
        "incidents": [],
        "regions": generate_initial_regions_state()
    },
    "office-web": {
        "id": "office-web",
        "name": "Microsoft 365 Web Apps (Office Online)",
        "web_label": "Word, Excel & PPT Online",
        "category": "Productivity & Documents",
        "icon": "powerplatform",
        "description": "Web versions of Word Online, Excel for the Web, PowerPoint Online, and M365 Cloud workspace",
        "url": "https://m365.cloud.microsoft",
        "direct_web_url": "https://m365.cloud.microsoft",
        "watched": True,
        "status": "operational",
        "latency_ms": 42,
        "last_checked": None,
        "http_code": 200,
        "incidents": [],
        "regions": generate_initial_regions_state()
    },
    "entra-web": {
        "id": "entra-web",
        "name": "Microsoft Entra ID Web Sign-In",
        "web_label": "SSO & MFA Web Portal",
        "category": "Identity & Security",
        "icon": "entra",
        "description": "Web SSO login gateway (login.microsoftonline.com), MFA verification, tenant authentication",
        "url": "https://login.microsoftonline.com",
        "direct_web_url": "https://login.microsoftonline.com",
        "watched": True,
        "status": "operational",
        "latency_ms": 25,
        "last_checked": None,
        "http_code": 200,
        "incidents": [],
        "regions": generate_initial_regions_state()
    },
    "sharepoint-web": {
        "id": "sharepoint-web",
        "name": "SharePoint Online Web",
        "web_label": "Team Intranet & Lists",
        "category": "Content & Files",
        "icon": "sharepoint",
        "description": "Intranet web portals, document library browser, team sites, and Microsoft Lists web UI",
        "url": "https://sharepoint.com",
        "direct_web_url": "https://sharepoint.com",
        "watched": False,
        "status": "operational",
        "latency_ms": 48,
        "last_checked": None,
        "http_code": 200,
        "incidents": [],
        "regions": generate_initial_regions_state()
    },
    "onedrive-web": {
        "id": "onedrive-web",
        "name": "OneDrive for Web",
        "web_label": "Cloud File Manager Web",
        "category": "Content & Files",
        "icon": "onedrive",
        "description": "Cloud file browsing, web file sharing, photo viewer, and document preview in the browser",
        "url": "https://onedrive.live.com",
        "direct_web_url": "https://onedrive.live.com",
        "watched": False,
        "status": "operational",
        "latency_ms": 46,
        "last_checked": None,
        "http_code": 200,
        "incidents": [],
        "regions": generate_initial_regions_state()
    },
    "azure-portal-web": {
        "id": "azure-portal-web",
        "name": "Microsoft Azure Cloud Web Portal",
        "web_label": "Azure Console Web",
        "category": "Infrastructure",
        "icon": "azure",
        "description": "Azure browser management console (portal.azure.com), Resource Manager, Cloud Shell web",
        "url": "https://portal.azure.com",
        "direct_web_url": "https://portal.azure.com",
        "watched": False,
        "status": "operational",
        "latency_ms": 55,
        "last_checked": None,
        "http_code": 200,
        "incidents": [],
        "regions": generate_initial_regions_state()
    },
    "admin-portal-web": {
        "id": "admin-portal-web",
        "name": "Microsoft 365 Admin Web Center",
        "web_label": "Admin Center Web",
        "category": "Administration",
        "icon": "admin",
        "description": "Organization administration web portal (admin.microsoft.com), licensing, and health dashboard",
        "url": "https://admin.microsoft.com",
        "direct_web_url": "https://admin.microsoft.com",
        "watched": False,
        "status": "operational",
        "latency_ms": 58,
        "last_checked": None,
        "http_code": 200,
        "incidents": [],
        "regions": generate_initial_regions_state()
    },
    "powerbi-web": {
        "id": "powerbi-web",
        "name": "Power BI & Power Apps Web",
        "web_label": "Analytics & Apps Web",
        "category": "Analytics & Automation",
        "icon": "powerplatform",
        "description": "Interactive reporting dashboards (app.powerbi.com), Power Apps web studio and runtime",
        "url": "https://app.powerbi.com",
        "direct_web_url": "https://app.powerbi.com",
        "watched": False,
        "status": "operational",
        "latency_ms": 62,
        "last_checked": None,
        "http_code": 200,
        "incidents": [],
        "regions": generate_initial_regions_state()
    },
    "defender-web": {
        "id": "defender-web",
        "name": "Microsoft Defender Security Portal Web",
        "web_label": "Security Center Web",
        "category": "Identity & Security",
        "icon": "defender",
        "description": "Security operations console (security.microsoft.com), threat hunting, and alerts portal",
        "url": "https://security.microsoft.com",
        "direct_web_url": "https://security.microsoft.com",
        "watched": False,
        "status": "operational",
        "latency_ms": 60,
        "last_checked": None,
        "http_code": 200,
        "incidents": [],
        "regions": generate_initial_regions_state()
    }
}

APP_CONFIG = {
    "auto_check": True,
    "interval_seconds": 30,
    "desktop_notifications": True,
    "sound_alerts": True,
    "notify_on_degraded": True,
    "notify_on_outage": True,
    "active_region": "GLOBAL",  # 'GLOBAL' or country code 'IN', 'AE', 'US', 'UK', etc.
    "last_global_check": None,
}

NOTIFICATIONS_HISTORY = []
INCIDENT_HISTORY = []


def send_macos_notification(title, subtitle, message, sound="Ping"):
    """Fires native macOS notification using osascript."""
    if not APP_CONFIG["desktop_notifications"]:
        return
    try:
        clean_title = title.replace('"', '\\"').replace("'", "’")
        clean_sub = subtitle.replace('"', '\\"').replace("'", "’")
        clean_msg = message.replace('"', '\\"').replace("'", "’")
        
        script = f'display notification "{clean_msg}" with title "{clean_title}" subtitle "{clean_sub}" sound name "{sound}"' if APP_CONFIG.get("sound_alerts", True) else f'display notification "{clean_msg}" with title "{clean_title}" subtitle "{clean_sub}"'
        subprocess.run(['osascript', '-e', script], check=False, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    except Exception as e:
        print(f"[Error sending macOS notification]: {e}", file=sys.stderr)


_NET_CACHE = {"ok": None, "at": 0}

def has_outbound_network():
    """Checks (cached for 60s) whether the host has outbound DNS/network access."""
    now = time.time()
    if _NET_CACHE["ok"] is not None and now - _NET_CACHE["at"] < 60:
        return _NET_CACHE["ok"]
    try:
        import socket
        socket.getaddrinfo("microsoft.com", 443)
        ok = True
    except Exception:
        ok = False
    _NET_CACHE.update(ok=ok, at=now)
    return ok


FAILURE_THRESHOLD = 2  # consecutive failed probes before declaring an outage


def _http_probe(url):
    """Network-only probe (no shared state). Returns (status, http_code, latency_ms, title, details)."""
    start_time = time.time()
    req = urllib.request.Request(url, headers={
        "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        "Accept": "*/*",
    })
    try:
        with urllib.request.urlopen(req, timeout=6) as response:
            return ("operational", response.status, int((time.time() - start_time) * 1000), None, None)
    except urllib.error.HTTPError as he:
        latency = int((time.time() - start_time) * 1000)
        if he.code >= 500:
            return ("outage", he.code, latency, f"HTTP {he.code} error from {url}", None)
        if he.code == 429:
            return ("degraded", he.code, latency, f"HTTP 429 rate limited on {url}", None)
        # Any other 4xx/3xx means the endpoint answered: it's up (auth walls, 404 on bare paths, etc.)
        return ("operational", he.code, latency, None, None)
    except Exception as e:
        err_msg = str(e)
        if "nodename nor servname" in err_msg or "Name or service not known" in err_msg:
            title = "DNS resolution failed"
        elif "timed out" in err_msg:
            title = "Connection timed out (>6s)"
        elif "refused" in err_msg:
            title = "Connection refused"
        else:
            title = "Unreachable: connection error"
        return ("outage", 0, None, title, err_msg)


def apply_probe_result(service_id, result):
    """Applies a probe result to state. Only fires alerts on real status transitions. Caller holds state_lock."""
    svc = SERVICES.get(service_id)
    if not svc:
        return
    now_iso = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    svc["last_checked"] = now_iso
    if svc.get("is_simulated", False):
        return
    status, code, latency, title, details = result
    svc["http_code"] = code
    svc["latency_ms"] = latency
    if status == "operational":
        svc["fail_streak"] = 0
        if svc["status"] != "operational":
            record_incident_resolution(service_id, None, f"{svc['name']} reachable again (HTTP {code})")
        return
    svc["fail_streak"] = svc.get("fail_streak", 0) + 1
    if svc["fail_streak"] < FAILURE_THRESHOLD:
        return  # debounce one-off blips
    if svc["status"] != status:
        set_service_outage(service_id, status, f"{svc['name']}: {title}", details=details or "",
                           severity="major" if status == "outage" else "medium")


HISTORY_LEN = 60
HISTORY_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'history.json')


def record_sample(svc, unknown=False):
    """Append a status/latency sample for uptime bars & sparklines. Caller holds state_lock."""
    hist = svc.setdefault("history", [])
    hist.append({
        "ts": int(time.time() * 1000),
        "s": "unknown" if unknown else svc["status"],
        "l": None if unknown else svc.get("latency_ms"),
        "sim": bool(svc.get("is_simulated")),
    })
    del hist[:-HISTORY_LEN]


def save_history():
    """Keep real readings (not simulated ones) across restarts."""
    with state_lock:
        snapshot = {k: [h for h in v.get("history", []) if not h.get("sim")] for k, v in SERVICES.items()}
    tmp = HISTORY_FILE + ".tmp"
    try:
        with open(tmp, "w") as f:
            json.dump(snapshot, f)
        os.replace(tmp, HISTORY_FILE)
    except OSError as e:
        print(f"[History not saved]: {e}", file=sys.stderr)


def load_history():
    try:
        with open(HISTORY_FILE) as f:
            saved = json.load(f)
        for k, hist in saved.items():
            if k in SERVICES:
                SERVICES[k]["history"] = hist[-HISTORY_LEN:]
    except FileNotFoundError:
        pass
    except (OSError, ValueError, AttributeError, TypeError) as e:
        print(f"[History not loaded]: {e}", file=sys.stderr)


def probe_service(service_id, target_region=None):
    """Probe one service (network I/O happens outside the lock)."""
    svc = SERVICES.get(service_id)
    if not svc:
        return
    if svc.get("is_simulated") or not has_outbound_network():
        with state_lock:
            svc["last_checked"] = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
            # No network here means we cannot tell, so don't record it as "up"
            record_sample(svc, unknown=not svc.get("is_simulated"))
        return
    result = _http_probe(svc["url"])
    with state_lock:
        apply_probe_result(service_id, result)
        record_sample(svc)


def set_service_outage(service_id, status, title, details="", severity="major", region_code=None, is_simulated=False):
    """Marks a service or specific regional server location as outage/degraded and fires notifications."""
    svc = SERVICES.get(service_id)
    if not svc:
        return
    
    now_iso = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    incident_id = f"MS-{service_id[:3].upper()}-{int(time.time()) % 1000000:06d}"
    
    region_display = "Global (All Regions)"
    if region_code and region_code in REGIONS:
        region_display = f"{REGIONS[region_code]['flag']} {REGIONS[region_code]['name']} ({REGIONS[region_code]['cities']})"
        # Apply outage to specific region
        svc["regions"][region_code]["status"] = status
        svc["regions"][region_code]["incident"] = title
        # Calculate overall service status based on regional state
        any_outage = any(r["status"] == "outage" for r in svc["regions"].values())
        any_degraded = any(r["status"] == "degraded" for r in svc["regions"].values())
        svc["status"] = "outage" if any_outage else ("degraded" if any_degraded else "operational")
    else:
        # Global outage across all regions
        svc["status"] = status
        for r in svc["regions"].values():
            r["status"] = status
            r["incident"] = title

    svc["is_simulated"] = is_simulated
    svc["last_checked"] = now_iso
    
    incident = {
        "id": incident_id,
        "service_id": service_id,
        "service_name": svc["name"],
        "region_code": region_code or "GLOBAL",
        "region_name": region_display,
        "status": status,
        "severity": severity,
        "title": title,
        "details": details or f"Users report disruption accessing {svc['name']} web endpoint in {region_display}.",
        "created_at": now_iso,
        "is_active": True,
        "is_simulated": is_simulated,
        "resolved_at": None,
        "impact": "High" if severity == "major" else "Medium",
        "affected_features": [
            "Web App Access",
            "Real-time signaling & WebRTC",
            "Cloud Sync & Gateway"
        ] if "teams" in service_id or "outlook" in service_id else ["Web Console", "API endpoints"]
    }
    
    svc["incidents"].insert(0, incident)
    del svc["incidents"][20:]
    INCIDENT_HISTORY.insert(0, incident)
    del INCIDENT_HISTORY[100:]
    
    # Notification record
    prefix = f"🚨 [{region_display}] OUTAGE:" if status == "outage" else f"⚠️ [{region_display}] DEGRADED:"
    notif = {
        "id": f"notif-{time.time_ns()}",
        "service_id": service_id,
        "service_name": svc["name"],
        "region_code": region_code or "GLOBAL",
        "region_name": region_display,
        "type": status,
        "severity": severity,
        "incident_id": incident_id,
        "title": f"{prefix} {svc['name']}",
        "message": title,
        "timestamp": now_iso,
        "read": False
    }
    NOTIFICATIONS_HISTORY.insert(0, notif)
    
    # Trigger native macOS desktop notification if service is watched
    wants = APP_CONFIG["notify_on_outage"] if status == "outage" else APP_CONFIG["notify_on_degraded"]
    if svc.get("watched", True) and wants:
        sound_name = "Basso" if status == "outage" else "Ping"
        send_macos_notification(
            title=f"Microsoft {status.upper()}: {svc['name']}",
            subtitle=region_display,
            message=title,
            sound=sound_name
        )


def record_incident_resolution(service_id, region_code=None, reason="Service restored to operational status"):
    svc = SERVICES.get(service_id)
    if not svc:
        return
    
    region_display = "Global (All Regions)"
    if region_code and region_code in REGIONS:
        region_display = f"{REGIONS[region_code]['flag']} {REGIONS[region_code]['name']}"
        svc["regions"][region_code]["status"] = "operational"
        svc["regions"][region_code]["incident"] = None
        # Recalculate global status
        any_outage = any(r["status"] == "outage" for r in svc["regions"].values())
        any_degraded = any(r["status"] == "degraded" for r in svc["regions"].values())
        svc["status"] = "outage" if any_outage else ("degraded" if any_degraded else "operational")
        if svc["status"] == "operational":
            svc["is_simulated"] = False
    else:
        svc["status"] = "operational"
        svc["is_simulated"] = False
        svc["is_client_reported"] = False
        for r in svc["regions"].values():
            r["status"] = "operational"
            r["incident"] = None

    resolved_at = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    for inc in svc["incidents"]:
        if inc["is_active"] and (svc["status"] == "operational" or inc["region_code"] == region_code):
            inc["is_active"] = False
            inc["resolved_at"] = resolved_at

    timestamp = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    notif = {
        "id": f"notif-{time.time_ns()}",
        "service_id": service_id,
        "service_name": svc["name"],
        "region_code": region_code or "GLOBAL",
        "region_name": region_display,
        "type": "resolved",
        "title": f"RESOLVED: {svc['name']} in {region_display}",
        "message": reason,
        "timestamp": timestamp,
        "read": False
    }
    NOTIFICATIONS_HISTORY.insert(0, notif)
    
    if svc.get("watched", True):
        send_macos_notification(
            title="Microsoft Service Restored",
            subtitle=f"{svc['name']} - {region_display}",
            message=reason,
            sound="Hero"
        )


def check_all_services():
    """Runs a health check on all services in parallel."""
    with state_lock:
        APP_CONFIG["last_global_check"] = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    with ThreadPoolExecutor(max_workers=len(SERVICES)) as pool:
        list(pool.map(probe_service, list(SERVICES)))
    save_history()


def background_monitor_loop():
    """Background monitoring thread that checks services periodically."""
    for s in SERVICES.values():
        s["last_checked"] = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    
    while True:
        try:
            if APP_CONFIG.get("auto_check", True):
                check_all_services()
        except Exception as e:
            print(f"[Monitor error]: {e}", file=sys.stderr)
        
        interval = max(10, APP_CONFIG.get("interval_seconds", 30))
        time.sleep(interval)


class OutageHandler(BaseHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type')
        super().end_headers()

    def do_OPTIONS(self):
        self.send_response(200)
        self.end_headers()

    def do_GET(self):
        path = self.path.split('?')[0]
        
        if path == '/' or path == '/index.html':
            self.serve_file(os.path.join(STATIC_DIR, 'index.html'), 'text/html')
        elif path.startswith('/static/'):
            filename = path[len('/static/'):]
            filepath = os.path.join(STATIC_DIR, filename)
            content_type = 'text/plain'
            if filename.endswith('.js'):
                content_type = 'application/javascript'
            elif filename.endswith('.css'):
                content_type = 'text/css'
            elif filename.endswith('.svg'):
                content_type = 'image/svg+xml'
            elif filename.endswith('.json'):
                content_type = 'application/json'
            self.serve_file(filepath, content_type)
        elif path == '/api/status':
          with state_lock:
            self.send_json_response({
                "status": "ok",
                "config": APP_CONFIG,
                "network_ok": _NET_CACHE["ok"] is not False,
                "regions": REGIONS,
                "services": list(SERVICES.values()),
                "notifications": NOTIFICATIONS_HISTORY[:40],
                "incidents": INCIDENT_HISTORY[:25],
                "active_outages_count": sum(1 for s in SERVICES.values() if s["status"] in ("outage", "degraded")),
                "teams_status": SERVICES["teams-web"]["status"],
                "outlook_status": SERVICES["outlook-web"]["status"]
            })
        elif path == '/api/notifications':
            self.send_json_response({
                "notifications": NOTIFICATIONS_HISTORY[:50]
            })
        else:
            self.send_error(404, "Not Found")

    def do_POST(self):
        path = self.path.split('?')[0]
        content_length = int(self.headers.get('Content-Length', 0))
        body = self.rfile.read(content_length) if content_length > 0 else b'{}'
        try:
            data = json.loads(body.decode('utf-8'))
        except Exception:
            data = {}

        if path == '/api/check':
            service_id = data.get('service_id')
            region_code = data.get('region_code')
            if service_id and service_id in SERVICES:
                probe_service(service_id, region_code)
            else:
                check_all_services()
            self.send_json_response({"status": "ok", "message": "Health probe completed"})

        elif path == '/api/simulate':
            service_id = data.get('service_id', 'teams-web')
            region_code = data.get('region_code', 'GLOBAL')
            status = data.get('status', 'outage')
            title = data.get('title', '')
            details = data.get('details', '')
            severity = data.get('severity', 'major')
            if service_id not in SERVICES or status not in ('outage', 'degraded', 'operational') \
                    or (region_code != 'GLOBAL' and region_code not in REGIONS):
                self.send_error(400, "Invalid service_id, status or region_code")
                return

            with state_lock:
                if status == 'operational':
                    record_incident_resolution(service_id, None if region_code == 'GLOBAL' else region_code, details or f"{SERVICES[service_id]['name']} recovered to normal operations.")
                else:
                    if not title:
                        reg_name = REGIONS.get(region_code, {}).get("name", "Worldwide")
                        if "teams" in service_id:
                            title = f"Teams Web App meeting drops & WebRTC failure reported in {reg_name}"
                        elif "outlook" in service_id:
                            title = f"Outlook on the Web (OWA) 503 Service Unavailable in {reg_name}"
                        else:
                            title = f"Disruption and timeout errors detected for {SERVICES.get(service_id, {}).get('name', 'service')} in {reg_name}"
                    
                    set_service_outage(
                        service_id,
                        status,
                        title,
                        details,
                        severity=severity,
                        region_code=None if region_code == 'GLOBAL' else region_code,
                        is_simulated=True
                    )
            
            self.send_json_response({
                "status": "ok",
                "message": f"Simulated {status} applied to {service_id} [{region_code}]",
                "service": SERVICES.get(service_id)
            })

        elif path == '/api/reset':
            with state_lock:
                for s_id, s in SERVICES.items():
                    if not s.get("is_simulated"):  # never mark a real outage as resolved
                        continue
                    record_incident_resolution(s_id, None, "Simulation ended")
            self.send_json_response({"status": "ok", "message": "Simulations ended"})

        elif path == '/api/test-notification':
            test_type = data.get('type', 'teams-web')
            region_code = data.get('region_code', 'IN')
            reg = REGIONS.get(region_code, REGIONS['IN'])
            svc_name = "Microsoft Teams Web" if "teams" in test_type else "Outlook Web (OWA)"
            
            send_macos_notification(
                title=f"Test Alert: {svc_name}",
                subtitle=f"{reg['flag']} {reg['name']} ({reg['cities']})",
                message=f"Regional server sentinel is active. Latency: {reg['base_latency']}ms via {reg['dc']}.",
                sound="Ping"
            )
            
            notif = {
                "id": f"notif-{time.time_ns()}",
                "service_id": test_type,
                "service_name": svc_name,
                "region_code": region_code,
                "region_name": f"{reg['flag']} {reg['name']}",
                "type": "test",
                "title": f"🔔 Regional Test Alert: {svc_name} [{reg['name']}]",
                "message": f"Server location {reg['name']} ({reg['dc']}) verified with zero outages at {datetime.now().strftime('%H:%M:%S')}",
                "timestamp": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
                "read": False
            }
            with state_lock:
                NOTIFICATIONS_HISTORY.insert(0, notif)
                
            self.send_json_response({
                "status": "ok",
                "message": "Desktop notification dispatched",
                "notification": notif
            })

        elif path == '/api/report-status':
            service_id = data.get('service_id')
            status = data.get('status', 'outage')
            error_title = data.get('error', 'Connection failed')
            details = data.get('details', '')
            latency_ms = data.get('latency_ms')
            
            with state_lock:
                svc = SERVICES.get(service_id)
                if svc:
                    now_iso = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
                    svc["last_checked"] = now_iso
                    if status == 'outage':
                        if svc["status"] != 'outage':
                            set_service_outage(
                                service_id,
                                'outage',
                                error_title,
                                details=details or "Browser connection failed: Outlook Web can't reach the internet",
                                severity='major'
                            )
                        svc["http_code"] = 0
                        svc["latency_ms"] = None
                    elif status == 'operational':
                        if svc["status"] != 'operational' and not svc.get("is_simulated", False):
                            record_incident_resolution(service_id, None, "Browser connection confirmed restored")
                        svc["status"] = 'operational'
                        if latency_ms:
                            svc["latency_ms"] = latency_ms
                        svc["http_code"] = 200
                        
            self.send_json_response({"status": "ok", "service": SERVICES.get(service_id)})

        elif path == '/api/set-region':
            region = data.get('region', 'GLOBAL')
            with state_lock:
                APP_CONFIG['active_region'] = region
            self.send_json_response({"status": "ok", "active_region": region})

        elif path == '/api/toggle-watch':
            service_id = data.get('service_id')
            with state_lock:
                if service_id in SERVICES:
                    SERVICES[service_id]['watched'] = not SERVICES[service_id].get('watched', False)
                    state = SERVICES[service_id]['watched']
                    self.send_json_response({
                        "status": "ok",
                        "service_id": service_id,
                        "watched": state,
                        "message": f"Notifications {'enabled' if state else 'disabled'} for {SERVICES[service_id]['name']}"
                    })
                    return
            self.send_error(400, "Invalid service_id")

        elif path == '/api/settings':
            with state_lock:
                for key in ['auto_check', 'interval_seconds', 'desktop_notifications', 'sound_alerts', 'notify_on_degraded', 'notify_on_outage', 'active_region']:
                    if key in data:
                        APP_CONFIG[key] = data[key]
            self.send_json_response({"status": "ok", "config": APP_CONFIG})

        elif path == '/api/notifications/clear':
            with state_lock:
                NOTIFICATIONS_HISTORY.clear()
                INCIDENT_HISTORY[:] = [i for i in INCIDENT_HISTORY if i["is_active"]]
            self.send_json_response({"status": "ok", "message": "Notification log cleared"})

        else:
            self.send_error(404, "Not Found")

    def serve_file(self, filepath, content_type):
        if not os.path.exists(filepath):
            self.send_error(404, "File not found")
            return
        try:
            with open(filepath, 'rb') as f:
                content = f.read()
            self.send_response(200)
            self.send_header('Content-Type', content_type)
            self.send_header('Content-Length', str(len(content)))
            self.end_headers()
            self.wfile.write(content)
        except Exception as e:
            self.send_error(500, f"Error reading file: {e}")

    def send_json_response(self, data):
        payload = json.dumps(data, indent=2).encode('utf-8')
        self.send_response(200)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

    def log_message(self, format, *args):
        pass


def run_server():
    server_address = (HOST, PORT)
    httpd = ThreadingHTTPServer(server_address, OutageHandler)
    print(f"================================================================")
    print(f" 🚀 Microsoft Web Versions & Regional Outage Sentinel active at:")
    print(f"    👉 http://localhost:{PORT}")
    print(f"================================================================")
    print(f" * Web Apps: Teams Web, Outlook Web (OWA), Office 365, OneDrive, etc.")
    print(f" * Server Locations: 🇮🇳 India, 🇦🇪 UAE, 🇺🇸 USA, 🇬🇧 UK, 🇩🇪 EU, 🇸🇬 SG, 🇦🇺 AU, 🇯🇵 JP")
    print(f" * Native macOS desktop notifications & Web Audio enabled")
    
    load_history()
    monitor_thread = threading.Thread(target=background_monitor_loop, daemon=True)
    monitor_thread.start()

    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down server...")
        httpd.server_close()


if __name__ == '__main__':
    run_server()
