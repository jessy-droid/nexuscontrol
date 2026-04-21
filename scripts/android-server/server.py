#!/usr/bin/env python3
"""
NexusControl - Serveur API Android
====================================
Fait tourner dans Termux sur votre phone-server Android.
Expose REST + WebSocket pour l'app NexusControl.

Endpoints REST :
  GET  /server/info
  GET  /system/stats
  GET  /services
  POST /services/start
  POST /services/stop
  GET  /services/status
  GET  /files/list
  GET  /files/download
  POST /files/upload
  DELETE /files/delete
  GET  /scripts
  POST /scripts/run
  GET  /scripts/logs

WebSockets :
  WS /server/live
  WS /services/logs/live
  WS /system/live
  WS /scripts/logs/live
"""

import asyncio
import json
import os
import re
import shutil
import socket
import subprocess
import time
from datetime import datetime
from pathlib import Path
from typing import Optional

import uvicorn
from fastapi import FastAPI, WebSocket, WebSocketDisconnect, HTTPException, UploadFile, File, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from pydantic import BaseModel

# ─── Configuration ────────────────────────────────────────────────────────────

BASE_DIR        = Path(__file__).parent
SERVICES_FILE   = BASE_DIR / "services.json"
SCRIPTS_DIR     = BASE_DIR / "user-scripts"
FILES_ROOT      = Path(os.environ.get("FILES_ROOT", str(Path.home())))
PORT            = int(os.environ.get("PORT", 8080))

SCRIPTS_DIR.mkdir(exist_ok=True)

# ─── App ──────────────────────────────────────────────────────────────────────

app = FastAPI(title="NexusControl API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ─── Helpers système ──────────────────────────────────────────────────────────

def _read(path: str, default: str = "0") -> str:
    """Lit un fichier système en silence."""
    try:
        return Path(path).read_text().strip()
    except Exception:
        return default


def _run(cmd: list, timeout: int = 5) -> str:
    """Exécute une commande shell et retourne stdout."""
    try:
        r = subprocess.run(cmd, capture_output=True, text=True, timeout=timeout)
        return r.stdout.strip()
    except Exception:
        return ""


# ─── Batterie ─────────────────────────────────────────────────────────────────

def _battery_base() -> str:
    for path in [
        "/sys/class/power_supply/battery",
        "/sys/class/power_supply/Battery",
        "/sys/class/power_supply/BAT0",
    ]:
        if os.path.exists(path):
            return path
    return "/sys/class/power_supply/battery"


def get_battery() -> dict:
    base = _battery_base()
    level    = int(_read(f"{base}/capacity", "0"))
    status   = _read(f"{base}/status", "Unknown")
    temp_raw = int(_read(f"{base}/temp", "0"))
    temp     = temp_raw / 10.0
    volt_raw = int(_read(f"{base}/voltage_now", "0"))
    curr_raw = _read(f"{base}/current_now", "")
    health   = _read(f"{base}/health", "Good")

    return {
        "level":       level,
        "charging":    status.lower() in ("charging", "full"),
        "status":      status,
        "temperature": round(temp, 1),
        "voltage":     volt_raw // 1000 if volt_raw else None,   # µV → mV
        "current":     int(curr_raw) if curr_raw.lstrip("-").isdigit() else None,  # µA
        "health":      health,
    }


# ─── CPU ──────────────────────────────────────────────────────────────────────

_prev_cpu = None
_prev_cpu_time = 0.0


def _read_cpu_stat():
    with open("/proc/stat") as f:
        line = f.readline()
    vals = list(map(int, line.split()[1:8]))
    idle  = vals[3]
    total = sum(vals)
    return idle, total


def get_cpu_percent() -> float:
    global _prev_cpu, _prev_cpu_time
    idle2, total2 = _read_cpu_stat()

    if _prev_cpu is None:
        time.sleep(0.15)
        idle2, total2 = _read_cpu_stat()
        _prev_cpu = (idle2, total2)
        return 0.0

    idle1, total1 = _prev_cpu
    di = idle2 - idle1
    dt = total2 - total1
    _prev_cpu = (idle2, total2)

    if dt == 0:
        return 0.0
    return round((1 - di / dt) * 100, 1)


def get_cpu_temp() -> Optional[float]:
    for path in [
        "/sys/class/thermal/thermal_zone0/temp",
        "/sys/devices/virtual/thermal/thermal_zone0/temp",
        "/sys/class/thermal/thermal_zone1/temp",
    ]:
        raw = _read(path, "")
        if raw.isdigit():
            v = int(raw)
            return round(v / 1000.0 if v > 1000 else float(v), 1)
    return None


# ─── RAM ──────────────────────────────────────────────────────────────────────

def get_ram() -> dict:
    mem = {}
    with open("/proc/meminfo") as f:
        for line in f:
            parts = line.split()
            if len(parts) >= 2:
                mem[parts[0].rstrip(":")] = int(parts[1]) * 1024
    total     = mem.get("MemTotal", 0)
    available = mem.get("MemAvailable", 0)
    used      = total - available
    percent   = round(used / total * 100, 1) if total else 0
    return {"total": total, "used": used, "available": available, "percent": percent}


# ─── Disque ───────────────────────────────────────────────────────────────────

def get_disk() -> dict:
    for path in ["/data", "/storage/emulated/0", str(Path.home()), "/"]:
        try:
            s = os.statvfs(path)
            total = s.f_frsize * s.f_blocks
            free  = s.f_frsize * s.f_bavail
            used  = total - free
            pct   = round(used / total * 100, 1) if total else 0
            return {"total": total, "free": free, "used": used, "percent": pct}
        except Exception:
            continue
    return {"total": 0, "free": 0, "used": 0, "percent": 0}


# ─── Réseau ───────────────────────────────────────────────────────────────────

_prev_net = {}
_prev_net_time = 0.0


def _read_net_raw() -> dict:
    ifaces = {}
    try:
        with open("/proc/net/dev") as f:
            for line in f.readlines()[2:]:
                parts = line.split()
                if len(parts) < 10:
                    continue
                name = parts[0].rstrip(":")
                ifaces[name] = {"rx": int(parts[1]), "tx": int(parts[9])}
    except Exception:
        pass
    return ifaces


def get_network_rate() -> dict:
    global _prev_net, _prev_net_time

    now   = time.time()
    raw   = _read_net_raw()
    dt    = now - _prev_net_time if _prev_net_time else 1.0

    best  = {"rx": 0, "tx": 0, "interface": "unknown"}
    best_rx = 0

    for iface, vals in raw.items():
        if iface in ("lo",) or iface.startswith("dummy"):
            continue
        prev = _prev_net.get(iface, vals)
        rx_rate = max(0, (vals["rx"] - prev["rx"]) / dt)
        tx_rate = max(0, (vals["tx"] - prev["tx"]) / dt)
        if rx_rate + tx_rate > best_rx:
            best_rx = rx_rate + tx_rate
            best = {"rx": int(rx_rate), "tx": int(tx_rate), "interface": iface}

    _prev_net = raw
    _prev_net_time = now
    return best


# ─── Uptime ───────────────────────────────────────────────────────────────────

def get_uptime() -> dict:
    try:
        seconds = float(Path("/proc/uptime").read_text().split()[0])
    except Exception:
        seconds = 0.0

    boot_dt = datetime.fromtimestamp(time.time() - seconds)
    d = int(seconds // 86400)
    h = int((seconds % 86400) // 3600)
    m = int((seconds % 3600) // 60)

    if d > 0:
        fmt = f"{d}j {h}h {m}m"
    elif h > 0:
        fmt = f"{h}h {m}m"
    else:
        fmt = f"{m}m"

    return {
        "seconds":   int(seconds),
        "formatted": fmt,
        "bootTime":  boot_dt.isoformat(),
    }


# ─── Tailscale ────────────────────────────────────────────────────────────────

def get_tailscale() -> dict:
    raw = _run(["tailscale", "status", "--json"])
    if not raw:
        return {
            "connected": False,
            "status":    "Disconnected",
            "ip":        "",
            "name":      socket.gethostname(),
            "version":   "",
            "peers":     0,
            "exposedPorts": [],
        }
    try:
        data  = json.loads(raw)
        self_ = data.get("Self", {})
        peers = data.get("Peer", {})
        ips   = self_.get("TailscaleIPs", [""])
        return {
            "connected": True,
            "status":    "Connected",
            "ip":        ips[0] if ips else "",
            "name":      self_.get("HostName", socket.gethostname()),
            "version":   data.get("Version", ""),
            "peers":     len(peers),
            "exposedPorts": _get_exposed_ports(),
        }
    except Exception:
        return {
            "connected": False,
            "status":    "Error",
            "ip":        "",
            "name":      socket.gethostname(),
            "version":   "",
            "peers":     0,
            "exposedPorts": [],
        }


def _get_exposed_ports() -> list:
    """Retourne les ports exposés via tailscale serve."""
    raw = _run(["tailscale", "serve", "status", "--json"])
    if not raw:
        return []
    try:
        data  = json.loads(raw)
        ports = []
        for entry in data.get("TCP", {}).values():
            ports.append({"port": entry.get("Port", 0), "protocol": "tcp", "service": entry.get("Handler", "")})
        return ports
    except Exception:
        return []


# ─── WiFi ─────────────────────────────────────────────────────────────────────

def get_wifi() -> dict:
    result = {"connected": False, "ssid": None, "signal": None, "macAddress": None}

    # Interface wlan0 présente ?
    raw_ip = _run(["ip", "addr", "show", "wlan0"])
    if "inet " in raw_ip:
        result["connected"] = True

    # MAC
    mac_path = "/sys/class/net/wlan0/address"
    if os.path.exists(mac_path):
        result["macAddress"] = _read(mac_path)

    # Signal (si iw disponible)
    raw_link = _run(["iw", "dev", "wlan0", "link"])
    for line in raw_link.splitlines():
        if "SSID:" in line:
            result["ssid"] = line.split("SSID:", 1)[1].strip()
        if "signal:" in line:
            m = re.search(r"-?\d+", line)
            if m:
                result["signal"] = int(m.group())

    return result


# ─── Services manager ─────────────────────────────────────────────────────────

_running_procs: dict = {}   # name -> subprocess.Popen
_service_logs:  dict = {}   # name -> [str]


def _load_services() -> list:
    if SERVICES_FILE.exists():
        with open(SERVICES_FILE) as f:
            return json.load(f)
    # Services par défaut
    return [
        {"name": "api-server",  "command": f"python3 {__file__}", "description": "NexusControl API"},
        {"name": "tailscaled",  "command": "tailscaled",           "description": "Tailscale daemon"},
    ]


def _proc_status(name: str) -> str:
    proc = _running_procs.get(name)
    if proc is None:
        return "stopped"
    if proc.poll() is None:
        return "running"
    return "stopped"


# ─── Scripts manager ──────────────────────────────────────────────────────────

_job_logs:  dict = {}  # jobId -> [str]
_job_procs: dict = {}  # jobId -> Popen


def _list_scripts() -> list:
    result = []
    for f in sorted(SCRIPTS_DIR.glob("*.sh")) + sorted(SCRIPTS_DIR.glob("*.py")):
        first_line = ""
        try:
            with open(f) as fh:
                for line in fh:
                    line = line.strip()
                    if line.startswith("#") and not line.startswith("#!/"):
                        first_line = line.lstrip("#").strip()
                        break
        except Exception:
            pass
        result.append({
            "name":        f.stem,
            "path":        str(f),
            "description": first_line,
            "lastRun":     None,
            "lastStatus":  None,
        })
    return result


# ════════════════════════════════════════════════════════════
# ENDPOINTS REST
# ════════════════════════════════════════════════════════════

# ── Health ────────────────────────────────────────────────

@app.get("/")
def health():
    return {"status": "ok", "server": "NexusControl", "version": "1.0.0"}


@app.get("/healthz")
def healthz():
    return {"status": "ok"}


# ── Server Info (onglet Infos du serveur) ──────────────────

@app.get("/server/info")
def server_info():
    bat   = get_battery()
    up    = get_uptime()
    ram   = get_ram()
    disk  = get_disk()
    cpu   = get_cpu_percent()
    temp  = get_cpu_temp()
    net   = get_network_rate()
    ts    = get_tailscale()
    wifi  = get_wifi()
    svcs  = _load_services()

    active_services = sum(1 for s in svcs if _proc_status(s["name"]) == "running")

    return {
        "battery": bat,

        "uptime": up,

        "system": {
            "deviceName":      socket.gethostname(),
            "model":           _read("/proc/device-tree/model", socket.gethostname()),
            "androidVersion":  _run(["getprop", "ro.build.version.release"]) or "Linux",
            "hostname":        socket.gethostname(),
            "tailscaleIp":     ts["ip"],
            "cpuPercent":      cpu,
            "ramPercent":      ram["percent"],
            "ramUsed":         ram["used"],
            "ramTotal":        ram["total"],
            "diskFree":        disk["free"],
            "diskTotal":       disk["total"],
            "cpuTemp":         temp,
            "networkRx":       net["rx"],
            "networkTx":       net["tx"],
            "networkInterface": net["interface"],
        },

        "connectivity": {
            "wifiConnected":   wifi["connected"],
            "wifiSsid":        wifi.get("ssid"),
            "wifiSignal":      wifi.get("signal"),
            "macAddress":      wifi.get("macAddress"),
            "tailnetLatency":  None,
            "activeServices":  active_services,
            "lastSync":        datetime.utcnow().isoformat() + "Z",
        },

        "security": {
            "tailscaleConnected": ts["connected"],
            "tailscaleStatus":    ts["status"],
            "connectedDevices":   ts["peers"],
            "lastAclUpdate":      None,
            "exposedPorts":       ts.get("exposedPorts", []),
        },
    }


# ── System stats (onglet Monitor) ─────────────────────────

@app.get("/system/stats")
def system_stats():
    bat  = get_battery()
    ram  = get_ram()
    disk = get_disk()
    net  = get_network_rate()
    cpu  = get_cpu_percent()
    up   = get_uptime()

    return {
        "cpu":      cpu,
        "ram":      {"used": ram["used"], "total": ram["total"], "percent": ram["percent"]},
        "storage":  {"used": disk["used"], "total": disk["total"], "percent": disk["percent"]},
        "battery":  {"level": bat["level"], "charging": bat["charging"]},
        "network":  {"rx": net["rx"], "tx": net["tx"], "interface": net["interface"]},
        "uptime":   up["formatted"],
    }


# ── Services ───────────────────────────────────────────────

class ServiceBody(BaseModel):
    name: str


@app.get("/services")
def list_services():
    services = _load_services()
    result = []
    for s in services:
        status = _proc_status(s["name"])
        proc   = _running_procs.get(s["name"])
        result.append({
            "name":        s["name"],
            "status":      status,
            "pid":         proc.pid if proc and proc.poll() is None else None,
            "description": s.get("description", ""),
            "uptime":      None,
        })
    return result


@app.post("/services/start")
def start_service(body: ServiceBody):
    services = _load_services()
    svc = next((s for s in services if s["name"] == body.name), None)
    if not svc:
        raise HTTPException(404, f"Service '{body.name}' introuvable")

    if _proc_status(body.name) == "running":
        return {"ok": True, "message": "Déjà en cours"}

    try:
        proc = subprocess.Popen(
            svc["command"].split(),
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
        )
        _running_procs[body.name] = proc
        _service_logs[body.name]  = []
        return {"ok": True, "pid": proc.pid}
    except Exception as e:
        raise HTTPException(500, str(e))


@app.post("/services/stop")
def stop_service(body: ServiceBody):
    proc = _running_procs.get(body.name)
    if not proc or proc.poll() is not None:
        return {"ok": True, "message": "Déjà arrêté"}
    proc.terminate()
    try:
        proc.wait(timeout=5)
    except subprocess.TimeoutExpired:
        proc.kill()
    del _running_procs[body.name]
    return {"ok": True}


@app.get("/services/status")
def service_status(name: str = Query(...)):
    services = _load_services()
    svc = next((s for s in services if s["name"] == name), None)
    if not svc:
        raise HTTPException(404, f"Service '{name}' introuvable")

    status = _proc_status(name)
    proc   = _running_procs.get(name)
    return {
        "name":   name,
        "status": status,
        "pid":    proc.pid if proc and proc.poll() is None else None,
    }


# ── Fichiers ───────────────────────────────────────────────

def _safe_path(path: str) -> Path:
    """Empêche les sorties du répertoire racine."""
    resolved = (FILES_ROOT / path.lstrip("/")).resolve()
    if not str(resolved).startswith(str(FILES_ROOT)):
        raise HTTPException(403, "Accès refusé")
    return resolved


@app.get("/files/list")
def files_list(path: str = Query("/")) -> list:
    target = _safe_path(path)
    if not target.exists():
        raise HTTPException(404, "Chemin introuvable")
    if not target.is_dir():
        raise HTTPException(400, "Ce n'est pas un dossier")

    result = []
    for entry in sorted(target.iterdir(), key=lambda e: (e.is_file(), e.name)):
        stat = entry.stat()
        result.append({
            "name":     entry.name,
            "path":     "/" + str(entry.relative_to(FILES_ROOT)),
            "type":     "file" if entry.is_file() else "directory",
            "size":     stat.st_size if entry.is_file() else None,
            "modified": datetime.fromtimestamp(stat.st_mtime).isoformat(),
        })
    return result


@app.get("/files/download")
def files_download(path: str = Query(...)):
    target = _safe_path(path)
    if not target.is_file():
        raise HTTPException(404, "Fichier introuvable")
    return FileResponse(str(target), filename=target.name)


@app.post("/files/upload")
async def files_upload(path: str = Query("/"), file: UploadFile = File(...)):
    target = _safe_path(path) / file.filename
    target.parent.mkdir(parents=True, exist_ok=True)
    with open(target, "wb") as f:
        content = await file.read()
        f.write(content)
    return {"ok": True, "path": "/" + str(target.relative_to(FILES_ROOT))}


@app.delete("/files/delete")
def files_delete(body: dict):
    path   = body.get("path", "")
    target = _safe_path(path)
    if not target.exists():
        raise HTTPException(404, "Fichier introuvable")
    if target.is_dir():
        shutil.rmtree(target)
    else:
        target.unlink()
    return {"ok": True}


# ── Scripts ────────────────────────────────────────────────

class ScriptRunBody(BaseModel):
    name: str
    args: list = []


@app.get("/scripts")
def list_scripts():
    return _list_scripts()


@app.post("/scripts/run")
def run_script(body: ScriptRunBody):
    scripts = _list_scripts()
    script  = next((s for s in scripts if s["name"] == body.name), None)
    if not script:
        raise HTTPException(404, f"Script '{body.name}' introuvable")

    job_id  = f"{body.name}-{int(time.time())}"
    path    = script["path"]
    cmd     = ["bash", path] if path.endswith(".sh") else ["python3", path]
    cmd    += body.args

    try:
        proc = subprocess.Popen(
            cmd,
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
            cwd=str(SCRIPTS_DIR),
        )
        _job_procs[job_id] = proc
        _job_logs[job_id]  = []

        # Lecture asynchrone en thread
        import threading
        def _reader():
            for line in proc.stdout:
                _job_logs[job_id].append(line.rstrip())
        threading.Thread(target=_reader, daemon=True).start()

        return {"jobId": job_id}
    except Exception as e:
        raise HTTPException(500, str(e))


@app.get("/scripts/logs")
def script_logs(jobId: str = Query(...)):
    if jobId not in _job_logs:
        raise HTTPException(404, "Job introuvable")
    return [
        {"jobId": jobId, "line": line, "timestamp": datetime.utcnow().isoformat()}
        for line in _job_logs[jobId]
    ]


# ── Tailscale ──────────────────────────────────────────────

@app.get("/tailscale/status")
def tailscale_status():
    ts = get_tailscale()
    return {
        "self": {
            "name":    ts["name"],
            "address": ts["ip"],
            "online":  ts["connected"],
        },
        "peers":   ts["peers"],
        "version": ts.get("version", ""),
    }


@app.get("/tailscale/devices")
def tailscale_devices():
    raw = _run(["tailscale", "status", "--json"])
    if not raw:
        return []
    try:
        data  = json.loads(raw)
        peers = data.get("Peer", {})
        result = []
        for _, peer in peers.items():
            ips = peer.get("TailscaleIPs", [])
            result.append({
                "id":        peer.get("ID", ""),
                "name":      peer.get("HostName", "unknown"),
                "addresses": ips,
                "os":        peer.get("OS", ""),
                "online":    peer.get("Online", False),
                "lastSeen":  peer.get("LastSeen", None),
            })
        return result
    except Exception:
        return []


# ════════════════════════════════════════════════════════════
# WEBSOCKETS
# ════════════════════════════════════════════════════════════

@app.websocket("/server/live")
async def ws_server_live(ws: WebSocket):
    """Stream les données système en temps réel."""
    await ws.accept()
    try:
        while True:
            cpu  = get_cpu_percent()
            ram  = get_ram()
            net  = get_network_rate()
            bat  = get_battery()
            await ws.send_text(json.dumps({
                "cpuPercent":  cpu,
                "ramPercent":  ram["percent"],
                "networkRx":   net["rx"],
                "networkTx":   net["tx"],
                "batteryLevel": bat["level"],
                "charging":    bat["charging"],
                "ts":          datetime.utcnow().isoformat(),
            }))
            await asyncio.sleep(3)
    except (WebSocketDisconnect, Exception):
        pass


@app.websocket("/system/live")
async def ws_system_live(ws: WebSocket):
    """Alias /system/live → mêmes données."""
    await ws.accept()
    try:
        while True:
            cpu = get_cpu_percent()
            ram = get_ram()
            net = get_network_rate()
            await ws.send_text(json.dumps({
                "cpu":     cpu,
                "ram":     ram,
                "network": net,
                "ts":      datetime.utcnow().isoformat(),
            }))
            await asyncio.sleep(3)
    except (WebSocketDisconnect, Exception):
        pass


@app.websocket("/services/logs")
async def ws_services_logs(ws: WebSocket):
    """Stream des logs de tous les services actifs."""
    await ws.accept()
    try:
        while True:
            for name, proc in list(_running_procs.items()):
                if proc.poll() is None and proc.stdout:
                    try:
                        line = proc.stdout.readline()
                        if line:
                            await ws.send_text(f"[{name}] {line.rstrip()}")
                    except Exception:
                        pass
            await asyncio.sleep(0.5)
    except (WebSocketDisconnect, Exception):
        pass


@app.websocket("/scripts/logs/live")
async def ws_script_logs(ws: WebSocket, jobId: str = Query(None)):
    """Stream des logs d'un job de script."""
    await ws.accept()
    sent = 0
    try:
        while True:
            if jobId and jobId in _job_logs:
                new_lines = _job_logs[jobId][sent:]
                for line in new_lines:
                    await ws.send_text(line)
                sent += len(new_lines)

                # Job terminé et tous les logs envoyés
                proc = _job_procs.get(jobId)
                if proc and proc.poll() is not None and sent >= len(_job_logs[jobId]):
                    await ws.send_text(f"[done] exit={proc.returncode}")
                    break
            await asyncio.sleep(0.3)
    except (WebSocketDisconnect, Exception):
        pass


# ════════════════════════════════════════════════════════════
# LANCEMENT
# ════════════════════════════════════════════════════════════

if __name__ == "__main__":
    print(f"""
╔══════════════════════════════════════════╗
║     NexusControl API Server v1.0.0       ║
║  Écoute sur 0.0.0.0:{PORT:<5}               ║
║  Fichiers servis depuis: {str(FILES_ROOT)[:18]:<18} ║
╚══════════════════════════════════════════╝
    """)
    uvicorn.run(
        "server:app",
        host="0.0.0.0",
        port=PORT,
        reload=False,
        ws_ping_interval=20,
        ws_ping_timeout=30,
    )
