#!/usr/bin/env python3
"""
NetStack VPS Resource, Network, Traffic & Capacity Intelligence Daemon
Bound strictly to 127.0.0.1:9191 and served via Nginx ONLY at http://<VPS_IP>/netstack/
100% Read-Only: Never deletes, modifies, or prunes any files, containers, or volumes.
Zero external dependencies (Python 3 standard library only).
"""

import base64
import collections
import datetime
import glob
import hashlib
import hmac
import http.cookies
import json
import os
import re
import secrets
import shutil
import socket
import subprocess
import sys
import threading
import time
import urllib.parse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

LISTEN_HOST = os.environ.get("NETSTACK_HOST", "127.0.0.1")
LISTEN_PORT = int(os.environ.get("NETSTACK_PORT", "9191"))
AUTH_FILE = os.environ.get("NETSTACK_AUTH_FILE", "/etc/netstack/auth.json")
BASE_PREFIX = "/netstack"

# Rate limiter for login attempts: {ip: [timestamps]}
LOGIN_ATTEMPTS = {}
LOGIN_LOCK = threading.Lock()
MAX_LOGIN_ATTEMPTS = 5
LOGIN_WINDOW_SEC = 600
SESSION_TTL_SEC = 86400  # 24 hours

TCP_STATES = {
    "01": "ESTABLISHED",
    "02": "SYN_SENT",
    "03": "SYN_RECV",
    "04": "FIN_WAIT1",
    "05": "FIN_WAIT2",
    "06": "TIME_WAIT",
    "07": "CLOSE",
    "08": "CLOSE_WAIT",
    "09": "LAST_ACK",
    "0A": "LISTEN",
    "0B": "CLOSING",
}

BOT_RE = re.compile(
    r"(bot|crawl|spider|slurp|curl|wget|python|scrapy|headless|lighthouse|ahrefs|semrush|mj12|dotbot|bytespider|gptbot|claudebot|censys|zgrab|masscan|nmap|nikto|sqlmap|go-http-client)",
    re.I,
)

NGINX_LOG_RE = re.compile(
    r'^(?P<ip>\S+)\s+\S+\s+\S+\s+\[(?P<time>[^\]]+)\]\s+"(?P<method>[A-Z]+)\s+(?P<path>\S+)\s+[^"]*"\s+(?P<status>\d{3})\s+(?P<bytes>\d+)\s+"(?P<ref>[^"]*)"\s+"(?P<ua>[^"]*)"'
)


def load_auth_config():
    if os.path.exists(AUTH_FILE):
        with open(AUTH_FILE, "r", encoding="utf-8") as f:
            return json.load(f)
    # Fallback ephemeral config if run manually without install.sh
    pw = os.environ.get("NETSTACK_PASS", "BhavnaTheGreat@2026#")
    salt = secrets.token_hex(16)
    secret = secrets.token_hex(32)
    dk = hashlib.pbkdf2_hmac("sha256", pw.encode("utf-8"), bytes.fromhex(salt), 200_000)
    return {
        "salt": salt,
        "hash": dk.hex(),
        "iterations": 200_000,
        "cookie_secret": secret,
    }


AUTH_CFG = load_auth_config()


def verify_password(password: str) -> bool:
    try:
        salt = bytes.fromhex(AUTH_CFG["salt"])
        iters = int(AUTH_CFG.get("iterations", 200_000))
        expected = bytes.fromhex(AUTH_CFG["hash"])
        candidate = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, iters)
        return hmac.compare_digest(candidate, expected)
    except Exception:
        return False


def create_session_token() -> str:
    exp = int(time.time()) + SESSION_TTL_SEC
    nonce = secrets.token_hex(12)
    payload = f"{exp}.{nonce}"
    sig = hmac.new(AUTH_CFG["cookie_secret"].encode("utf-8"), payload.encode("utf-8"), hashlib.sha256).hexdigest()
    return f"{payload}.{sig}"


def verify_session_token(token: str) -> bool:
    if not token or token.count(".") != 2:
        return False
    try:
        exp_s, nonce, sig = token.split(".")
        if int(exp_s) < int(time.time()):
            return False
        payload = f"{exp_s}.{nonce}"
        expected = hmac.new(
            AUTH_CFG["cookie_secret"].encode("utf-8"), payload.encode("utf-8"), hashlib.sha256
        ).hexdigest()
        return hmac.compare_digest(sig, expected)
    except Exception:
        return False


def check_login_rate(ip: str):
    now = time.time()
    with LOGIN_LOCK:
        arr = [t for t in LOGIN_ATTEMPTS.get(ip, []) if now - t < LOGIN_WINDOW_SEC]
        LOGIN_ATTEMPTS[ip] = arr
        if len(arr) >= MAX_LOGIN_ATTEMPTS:
            wait = int(LOGIN_WINDOW_SEC - (now - arr[0]))
            return False, max(1, wait)
        return True, 0


def record_login_failure(ip: str):
    with LOGIN_LOCK:
        LOGIN_ATTEMPTS.setdefault(ip, []).append(time.time())


def clear_login_failures(ip: str):
    with LOGIN_LOCK:
        LOGIN_ATTEMPTS.pop(ip, None)


def run_cmd(cmd, timeout=8):
    try:
        p = subprocess.run(
            cmd,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
            timeout=timeout,
            check=False,
        )
        return p.stdout.strip()
    except Exception:
        return ""


def human_bytes(n):
    try:
        n = float(n)
    except Exception:
        return "0 B"
    for unit in ["B", "KB", "MB", "GB", "TB"]:
        if abs(n) < 1024.0 or unit == "TB":
            return f"{n:.2f} {unit}" if unit in ("GB", "TB") else f"{n:.1f} {unit}"
        n /= 1024.0
    return f"{n:.2f} TB"


def parse_size_str(s: str) -> int:
    if not s:
        return 0
    s = s.strip()
    m = re.match(r"^([0-9.]+)\s*([kKmMgGtTpP]?i?[bB]?)$", s)
    if not m:
        return 0
    val = float(m.group(1))
    u = m.group(2).upper()
    mult = {
        "": 1,
        "B": 1,
        "KB": 1000,
        "KIB": 1024,
        "MB": 1000**2,
        "MIB": 1024**2,
        "GB": 1000**3,
        "GIB": 1024**3,
        "TB": 1000**4,
        "TIB": 1024**4,
    }.get(u, 1)
    return int(val * mult)


class TelemetryStore:
    def __init__(self):
        self.lock = threading.Lock()
        self.history = collections.deque(maxlen=120)  # 6 mins @ 3s
        self.prev_cpu = None
        self.prev_cores = {}
        self.prev_net = {}
        self.prev_net_ts = None

        self.fast_state = {}
        self.medium_state = {
            "containers": [],
            "compose_projects": {},
            "listening_ports": [],
            "nginx": {},
            "zombies": [],
            "oom_events": [],
            "reboot_required": False,
            "top_processes": [],
        }
        self.slow_state = {
            "filesystems": [],
            "docker_df": {},
            "app_dirs": [],
            "container_logs": [],
            "volumes": [],
        }

    def read_cpu(self):
        total_pct = 0.0
        iowait_pct = 0.0
        steal_pct = 0.0
        sys_pct = 0.0
        user_pct = 0.0
        per_core = []
        try:
            with open("/proc/stat", "r", encoding="utf-8") as f:
                lines = f.readlines()
            for line in lines:
                if not line.startswith("cpu"):
                    continue
                parts = line.split()
                name = parts[0]
                vals = [int(x) for x in parts[1:9]]
                while len(vals) < 8:
                    vals.append(0)
                user, nice, system, idle, iowait, irq, softirq, steal = vals
                idle_all = idle + iowait
                non_idle = user + nice + system + irq + softirq + steal
                total = idle_all + non_idle
                if name == "cpu":
                    if self.prev_cpu:
                        ptotal, pidle, piowait, psteal, psys, puser = self.prev_cpu
                        dt = max(1, total - ptotal)
                        didle = idle_all - pidle
                        total_pct = round(max(0.0, min(100.0, (dt - didle) * 100.0 / dt)), 1)
                        iowait_pct = round(max(0.0, (iowait - piowait) * 100.0 / dt), 1)
                        steal_pct = round(max(0.0, (steal - psteal) * 100.0 / dt), 1)
                        sys_pct = round(max(0.0, (system - psys) * 100.0 / dt), 1)
                        user_pct = round(max(0.0, (user - puser) * 100.0 / dt), 1)
                    self.prev_cpu = (total, idle_all, iowait, steal, system, user)
                else:
                    if name in self.prev_cores:
                        ptotal, pidle = self.prev_cores[name]
                        dt = max(1, total - ptotal)
                        didle = idle_all - pidle
                        cpct = round(max(0.0, min(100.0, (dt - didle) * 100.0 / dt)), 1)
                    else:
                        cpct = 0.0
                    self.prev_cores[name] = (total, idle_all)
                    per_core.append({"core": name, "pct": cpct})
        except Exception:
            pass
        return {
            "total_pct": total_pct,
            "user_pct": user_pct,
            "sys_pct": sys_pct,
            "iowait_pct": iowait_pct,
            "steal_pct": steal_pct,
            "cores": len(per_core) or (os.cpu_count() or 1),
            "per_core": per_core,
        }

    def read_mem(self):
        info = {}
        try:
            with open("/proc/meminfo", "r", encoding="utf-8") as f:
                for line in f:
                    parts = line.split(":")
                    if len(parts) == 2:
                        k = parts[0].strip()
                        v = int(parts[1].strip().split()[0]) * 1024
                        info[k] = v
        except Exception:
            pass
        total = info.get("MemTotal", 0)
        avail = info.get("MemAvailable", info.get("MemFree", 0))
        used = max(0, total - avail)
        cached = info.get("Cached", 0) + info.get("Buffers", 0) + info.get("SReclaimable", 0)
        swap_total = info.get("SwapTotal", 0)
        swap_free = info.get("SwapFree", 0)
        swap_used = max(0, swap_total - swap_free)
        return {
            "total": total,
            "available": avail,
            "used": used,
            "cached": cached,
            "pct": round((used * 100.0 / total), 1) if total else 0.0,
            "swap_total": swap_total,
            "swap_used": swap_used,
            "swap_pct": round((swap_used * 100.0 / swap_total), 1) if swap_total else 0.0,
        }

    def read_load_uptime(self):
        l1 = l5 = l15 = 0.0
        procs = "0/0"
        uptime_sec = 0.0
        try:
            with open("/proc/loadavg", "r", encoding="utf-8") as f:
                p = f.read().split()
                l1, l5, l15 = float(p[0]), float(p[1]), float(p[2])
                procs = p[3]
            with open("/proc/uptime", "r", encoding="utf-8") as f:
                uptime_sec = float(f.read().split()[0])
        except Exception:
            pass
        return {"load1": l1, "load5": l5, "load15": l15, "procs": procs, "uptime_sec": int(uptime_sec)}

    def read_net(self):
        now = time.time()
        dt = (now - self.prev_net_ts) if self.prev_net_ts else 0.0
        ifaces = []
        primary_rx_mbps = 0.0
        primary_tx_mbps = 0.0
        try:
            with open("/proc/net/dev", "r", encoding="utf-8") as f:
                lines = f.readlines()[2:]
            for line in lines:
                if ":" not in line:
                    continue
                iface, rest = line.split(":", 1)
                iface = iface.strip()
                if iface.startswith("veth"):
                    continue
                cols = [int(x) for x in rest.split()]
                rx_bytes, rx_pkts, rx_errs, rx_drop = cols[0], cols[1], cols[2], cols[3]
                tx_bytes, tx_pkts, tx_errs, tx_drop = cols[8], cols[9], cols[10], cols[11]
                rx_bps = tx_bps = rx_pps = tx_pps = 0.0
                if dt > 0 and iface in self.prev_net:
                    prx, ptx, prxp, ptxp = self.prev_net[iface]
                    rx_bps = max(0.0, (rx_bytes - prx) / dt)
                    tx_bps = max(0.0, (tx_bytes - ptx) / dt)
                    rx_pps = max(0.0, (rx_pkts - prxp) / dt)
                    tx_pps = max(0.0, (tx_pkts - ptxp) / dt)
                self.prev_net[iface] = (rx_bytes, tx_bytes, rx_pkts, tx_pkts)
                rx_mbps = round((rx_bps * 8.0) / 1_000_000.0, 3)
                tx_mbps = round((tx_bps * 8.0) / 1_000_000.0, 3)
                if iface not in ("lo",) and not iface.startswith(("docker", "br-")):
                    primary_rx_mbps += rx_mbps
                    primary_tx_mbps += tx_mbps
                ifaces.append(
                    {
                        "iface": iface,
                        "rx_bytes": rx_bytes,
                        "tx_bytes": tx_bytes,
                        "rx_mbps": rx_mbps,
                        "tx_mbps": tx_mbps,
                        "rx_pps": round(rx_pps, 1),
                        "tx_pps": round(tx_pps, 1),
                        "rx_errs": rx_errs + rx_drop,
                        "tx_errs": tx_errs + tx_drop,
                    }
                )
        except Exception:
            pass
        self.prev_net_ts = now
        return {
            "interfaces": ifaces,
            "primary_rx_mbps": round(primary_rx_mbps, 3),
            "primary_tx_mbps": round(primary_tx_mbps, 3),
        }

    def read_tcp_states(self):
        counts = {v: 0 for v in TCP_STATES.values()}
        for path in ("/proc/net/tcp", "/proc/net/tcp6"):
            if not os.path.exists(path):
                continue
            try:
                with open(path, "r", encoding="utf-8") as f:
                    for line in f.readlines()[1:]:
                        parts = line.split()
                        if len(parts) >= 4:
                            st = TCP_STATES.get(parts[3].upper())
                            if st:
                                counts[st] += 1
            except Exception:
                pass
        counts["TOTAL"] = sum(counts.values())
        return counts

    def sample_fast(self):
        cpu = self.read_cpu()
        mem = self.read_mem()
        load = self.read_load_uptime()
        net = self.read_net()
        tcp = self.read_tcp_states()
        point = {
            "ts": int(time.time()),
            "time": datetime.datetime.now().strftime("%H:%M:%S"),
            "cpu": cpu["total_pct"],
            "iowait": cpu["iowait_pct"],
            "steal": cpu["steal_pct"],
            "ram": mem["pct"],
            "rx_mbps": net["primary_rx_mbps"],
            "tx_mbps": net["primary_tx_mbps"],
            "estab": tcp.get("ESTABLISHED", 0),
            "syn_recv": tcp.get("SYN_RECV", 0),
        }
        with self.lock:
            self.fast_state = {
                "hostname": socket.gethostname(),
                "cpu": cpu,
                "mem": mem,
                "load": load,
                "net": net,
                "tcp": tcp,
                "ts": point["ts"],
            }
            self.history.append(point)

    def parse_nginx_logs(self):
        now_dt = datetime.datetime.now(datetime.timezone.utc)
        log_files = sorted(glob.glob("/var/log/nginx/*access*.log"))
        if not log_files and os.path.exists("/var/log/nginx/access.log"):
            log_files = ["/var/log/nginx/access.log"]

        req_1m = req_5m = req_15m = req_60m = total_parsed = 0
        status_buckets = {"2xx": 0, "3xx": 0, "4xx": 0, "499": 0, "5xx": 0}
        ip_counter = collections.Counter()
        ip_meta = {}
        path_counter = collections.Counter()
        vhost_counter = collections.Counter()
        bot_hits = 0
        human_hits = 0
        unique_ips_60m = set()
        bot_ips_60m = set()

        for lf in log_files[:8]:
            vhost_name = os.path.basename(lf).replace(".access.log", "").replace("access.log", "default/shared")
            out = run_cmd(["tail", "-n", "2500", lf], timeout=4)
            if not out:
                continue
            for line in out.splitlines():
                m = NGINX_LOG_RE.match(line)
                if not m:
                    continue
                total_parsed += 1
                ip = m.group("ip")
                tstr = m.group("time")
                path = m.group("path").split("?")[0][:80]
                status = int(m.group("status"))
                ua = m.group("ua")
                is_bot = bool(BOT_RE.search(ua))

                age_sec = 999999
                try:
                    dt = datetime.datetime.strptime(tstr, "%d/%b/%Y:%H:%M:%S %z")
                    age_sec = (now_dt - dt).total_seconds()
                except Exception:
                    pass

                if age_sec <= 3600:
                    req_60m += 1
                    unique_ips_60m.add(ip)
                    if is_bot:
                        bot_ips_60m.add(ip)
                        bot_hits += 1
                    else:
                        human_hits += 1
                    vhost_counter[vhost_name] += 1
                    path_counter[path] += 1
                    ip_counter[ip] += 1
                    meta = ip_meta.setdefault(
                        ip, {"errors": 0, "is_bot": is_bot, "last_path": path, "ua": ua[:90]}
                    )
                    meta["last_path"] = path
                    if status >= 400:
                        meta["errors"] += 1

                    if status == 499:
                        status_buckets["499"] += 1
                    elif 200 <= status < 300:
                        status_buckets["2xx"] += 1
                    elif 300 <= status < 400:
                        status_buckets["3xx"] += 1
                    elif 400 <= status < 500:
                        status_buckets["4xx"] += 1
                    elif status >= 500:
                        status_buckets["5xx"] += 1

                if age_sec <= 900:
                    req_15m += 1
                if age_sec <= 300:
                    req_5m += 1
                if age_sec <= 60:
                    req_1m += 1

        top_ips = []
        for ip, count in ip_counter.most_common(12):
            meta = ip_meta.get(ip, {})
            top_ips.append(
                {
                    "ip": ip,
                    "hits_1h": count,
                    "errors": meta.get("errors", 0),
                    "type": "BOT" if meta.get("is_bot") else "HUMAN",
                    "last_path": meta.get("last_path", "/"),
                    "ua": meta.get("ua", ""),
                }
            )

        return {
            "log_files": [os.path.basename(x) for x in log_files],
            "req_1m": req_1m,
            "req_5m": req_5m,
            "req_15m": req_15m,
            "req_60m": req_60m,
            "rps_now": round(req_1m / 60.0, 2),
            "rps_5m": round(req_5m / 300.0, 2),
            "unique_ips_1h": len(unique_ips_60m),
            "human_ips_1h": max(0, len(unique_ips_60m) - len(bot_ips_60m)),
            "bot_ips_1h": len(bot_ips_60m),
            "human_hits_1h": human_hits,
            "bot_hits_1h": bot_hits,
            "status_1h": status_buckets,
            "top_ips": top_ips,
            "top_paths": [{"path": p, "hits": c} for p, c in path_counter.most_common(10)],
            "vhosts": [{"vhost": v, "hits_1h": c} for v, c in vhost_counter.most_common(10)],
        }

    def sample_medium(self):
        # 1. Docker containers + stats
        containers = []
        projects = collections.defaultdict(list)
        if shutil.which("docker"):
            ps_out = run_cmd(["docker", "ps", "-a", "--format", "{{json .}}"], timeout=6)
            stats_out = run_cmd(["docker", "stats", "--no-stream", "--format", "{{json .}}"], timeout=8)
            stats_map = {}
            for line in stats_out.splitlines():
                try:
                    obj = json.loads(line)
                    stats_map[obj.get("Name", "")] = obj
                except Exception:
                    pass

            for line in ps_out.splitlines():
                try:
                    c = json.loads(line)
                except Exception:
                    continue
                name = c.get("Names", "")
                st = stats_map.get(name, {})
                labels_raw = c.get("Labels", "")
                project = "standalone"
                for kv in labels_raw.split(","):
                    if kv.startswith("com.docker.compose.project="):
                        project = kv.split("=", 1)[1]
                        break
                inspect_out = run_cmd(
                    ["docker", "inspect", "--format", "{{.RestartCount}}", name], timeout=3
                )
                restarts = int(inspect_out) if inspect_out.isdigit() else 0
                mem_usage = st.get("MemUsage", "0B / 0B")
                mem_used_str = mem_usage.split("/")[0].strip()
                item = {
                    "name": name,
                    "project": project,
                    "image": c.get("Image", ""),
                    "state": c.get("State", ""),
                    "status": c.get("Status", ""),
                    "ports": c.get("Ports", ""),
                    "cpu": st.get("CPUPerc", "0.00%"),
                    "mem_usage": mem_usage,
                    "mem_bytes": parse_size_str(mem_used_str),
                    "mem_pct": st.get("MemPerc", "0.00%"),
                    "net_io": st.get("NetIO", "0B / 0B"),
                    "block_io": st.get("BlockIO", "0B / 0B"),
                    "pids": st.get("PIDs", "0"),
                    "restarts": restarts,
                }
                containers.append(item)
                projects[project].append(name)

        # 2. Listening ports
        ports_list = []
        ss_out = run_cmd(["ss", "-tulpn"], timeout=4)
        for line in ss_out.splitlines()[1:]:
            parts = line.split()
            if len(parts) < 5 or parts[0] != "tcp":
                continue
            local_addr = parts[4]
            proc = parts[6] if len(parts) >= 7 else "kernel/docker-proxy"
            ports_list.append({"local": local_addr, "process": proc[:90]})

        # 3. Zombies & Top RAM/CPU processes
        zombies = []
        ps_z = run_cmd(["ps", "-eo", "stat,pid,ppid,comm", "--no-headers"], timeout=4)
        for line in ps_z.splitlines():
            p = line.split(None, 3)
            if len(p) >= 4 and p[0].startswith("Z"):
                zombies.append({"pid": p[1], "ppid": p[2], "cmd": p[3]})

        top_procs = []
        ps_top = run_cmd(["ps", "-eo", "pid,pcpu,pmem,rss,comm", "--sort=-rss", "--no-headers"], timeout=4)
        for line in ps_top.splitlines()[:12]:
            p = line.split(None, 4)
            if len(p) >= 5:
                top_procs.append(
                    {
                        "pid": p[0],
                        "cpu": p[1] + "%",
                        "mem": p[2] + "%",
                        "rss": human_bytes(int(p[3]) * 1024),
                        "cmd": p[4],
                    }
                )

        # 4. OOM killer events
        oom_events = []
        klog = run_cmd(["journalctl", "-k", "-n", "400", "--no-pager"], timeout=5)
        if not klog:
            klog = run_cmd(["dmesg", "-T"], timeout=4)
        for line in klog.splitlines():
            if "Out of memory: Killed process" in line or "oom-kill:" in line:
                oom_events.append(line[-180:])

        nginx_data = self.parse_nginx_logs()
        reboot_req = os.path.exists("/var/run/reboot-required")

        with self.lock:
            self.medium_state = {
                "containers": containers,
                "compose_projects": {k: v for k, v in projects.items()},
                "listening_ports": ports_list[:35],
                "nginx": nginx_data,
                "zombies": zombies,
                "oom_events": oom_events[-10:],
                "reboot_required": reboot_req,
                "top_processes": top_procs,
            }

    def sample_slow(self):
        # 1. Filesystems
        fs_list = []
        df_out = run_cmd(["df", "-B1", "-x", "tmpfs", "-x", "devtmpfs", "-x", "overlay"], timeout=5)
        for line in df_out.splitlines()[1:]:
            p = line.split()
            if len(p) >= 6:
                fs_list.append(
                    {
                        "fs": p[0],
                        "size": int(p[1]),
                        "used": int(p[2]),
                        "avail": int(p[3]),
                        "pct": p[4],
                        "mount": p[5],
                    }
                )

        # 2. Docker disk usage (Images, Containers, Volumes, Build Cache)
        docker_df = {}
        container_logs = []
        volumes = []
        if shutil.which("docker"):
            dfd = run_cmd(["docker", "system", "df", "--format", "{{json .}}"], timeout=10)
            for line in dfd.splitlines():
                try:
                    row = json.loads(line)
                    t = row.get("Type", "")
                    docker_df[t] = {
                        "total_count": row.get("TotalCount", "0"),
                        "active": row.get("Active", "0"),
                        "size": row.get("Size", "0B"),
                        "size_bytes": parse_size_str(row.get("Size", "0B")),
                        "reclaimable": row.get("Reclaimable", "0B"),
                    }
                except Exception:
                    pass

            # Container JSON log sizes
            for logp in glob.glob("/var/lib/docker/containers/*/*-json.log"):
                try:
                    sz = os.path.getsize(logp)
                    cid = os.path.basename(os.path.dirname(logp))[:12]
                    container_logs.append({"cid": cid, "bytes": sz, "size": human_bytes(sz)})
                except Exception:
                    pass
            container_logs.sort(key=lambda x: x["bytes"], reverse=True)

            # Volume sizes
            if os.path.isdir("/var/lib/docker/volumes"):
                du_vol = run_cmd(["du", "-sb", "--max-depth=1", "/var/lib/docker/volumes"], timeout=8)
                for line in du_vol.splitlines():
                    p = line.split(None, 1)
                    if len(p) == 2 and p[1] != "/var/lib/docker/volumes":
                        vname = os.path.basename(p[1])
                        if vname == "backingFsBlockDev" or vname == "metadata.db":
                            continue
                        b = int(p[0])
                        volumes.append({"name": vname, "bytes": b, "size": human_bytes(b)})
                volumes.sort(key=lambda x: x["bytes"], reverse=True)

        # 3. Live App / Project directories across /home/*/*, /var/www/*, /opt/*
        app_dirs = []
        scan_roots = glob.glob("/home/*") + ["/var/www", "/opt", "/var/log"]
        for root in scan_roots:
            if not os.path.isdir(root):
                continue
            du_out = run_cmd(["du", "-sb", "--max-depth=1", root], timeout=8)
            for line in du_out.splitlines():
                p = line.split(None, 1)
                if len(p) == 2 and p[1] != root:
                    bname = os.path.basename(p[1])
                    if bname.startswith(".") and bname not in (".pm2", ".npm", ".cache"):
                        continue
                    sz = int(p[0])
                    if sz >= 5 * 1024 * 1024:  # >= 5 MB
                        app_dirs.append({"path": p[1], "bytes": sz, "size": human_bytes(sz)})
        app_dirs.sort(key=lambda x: x["bytes"], reverse=True)

        with self.lock:
            self.slow_state = {
                "filesystems": fs_list,
                "docker_df": docker_df,
                "app_dirs": app_dirs[:25],
                "container_logs": container_logs[:15],
                "volumes": volumes[:20],
            }

    def compute_advisor(self, fast, med, slow):
        cpu = fast.get("cpu", {})
        mem = fast.get("mem", {})
        load = fast.get("load", {})
        tcp = fast.get("tcp", {})
        nginx = med.get("nginx", {})
        fs_root = next((f for f in slow.get("filesystems", []) if f["mount"] == "/"), None)

        cores = max(1, cpu.get("cores", 1))
        cpu_pct = cpu.get("total_pct", 0.0)
        steal_pct = cpu.get("steal_pct", 0.0)
        ram_pct = mem.get("pct", 0.0)
        ram_avail_gb = mem.get("available", 0) / (1024**3)
        ram_total_gb = mem.get("total", 0) / (1024**3)
        swap_total_gb = mem.get("swap_total", 0) / (1024**3)
        disk_pct = int(fs_root["pct"].rstrip("%")) if fs_root else 0
        disk_avail_gb = (fs_root["avail"] / (1024**3)) if fs_root else 0.0

        risk = 0
        reasons = []
        recommendations = []

        if cpu_pct > 85:
            risk += 35
            reasons.append(f"CPU saturation critical ({cpu_pct}%)")
        elif cpu_pct > 65:
            risk += 18
            reasons.append(f"Elevated CPU load ({cpu_pct}%)")

        if steal_pct > 10:
            risk += 15
            reasons.append(f"Hypervisor CPU steal is {steal_pct}% (shared VPS noisy neighbor)")

        if ram_pct > 85:
            risk += 35
            reasons.append(f"RAM critically full ({ram_pct}%) — OOM-Killer imminent")
        elif ram_pct > 70:
            risk += 18
            reasons.append(f"RAM above 70% ({ram_pct}%)")

        if swap_total_gb < 0.5:
            risk += 12
            reasons.append("0 GB Swap configured — sudden Docker build spikes (2.5 GB) can trigger instant kernel OOM kill")
            recommendations.append("Add a 4 GB Swapfile on Ubuntu (`fallocate -l 4G /swapfile`) as OOM shock absorber during Docker builds.")

        if ram_avail_gb + swap_total_gb < 2.5:
            risk += 15
            reasons.append(f"Low build headroom ({ram_avail_gb:.1f} GB free RAM) — running `docker compose build` right now risks server freeze")

        if disk_pct >= 85:
            risk += 30
            reasons.append(f"Root disk at {disk_pct}% ({disk_avail_gb:.1f} GB left)")
        elif disk_pct >= 75:
            risk += 12
            reasons.append(f"Root disk passing 75% ({disk_pct}%)")

        err_5xx = nginx.get("status_1h", {}).get("5xx", 0)
        if err_5xx > 10:
            risk += 20
            reasons.append(f"{err_5xx} HTTP 5xx upstream errors recorded in last 60 minutes")

        syn_recv = tcp.get("SYN_RECV", 0)
        if syn_recv > 50:
            risk += 25
            reasons.append(f"High SYN_RECV sockets ({syn_recv}) — active SYN flood or slow upstream accept queue")

        if med.get("oom_events"):
            risk += 15
            reasons.append(f"{len(med['oom_events'])} historical Linux Kernel OOM-Kill event(s) detected in kernel ring buffer")

        if med.get("zombies"):
            risk += 4
            reasons.append(f"{len(med['zombies'])} zombie process(es) present")

        if med.get("reboot_required"):
            risk += 5
            reasons.append("Kernel security update pending reboot (`/var/run/reboot-required`)")

        build_cache_bytes = slow.get("docker_df", {}).get("Build Cache", {}).get("size_bytes", 0)
        if build_cache_bytes > 5 * (1024**3):
            recommendations.append(
                f"Docker Build Cache occupies {human_bytes(build_cache_bytes)} — safe to reclaim unused build cache without touching containers or volumes."
            )

        bot_ratio = 0
        if nginx.get("req_60m", 0) > 0:
            bot_ratio = round(nginx.get("bot_hits_1h", 0) * 100.0 / nginx["req_60m"], 1)
            if bot_ratio > 30:
                recommendations.append(
                    f"{bot_ratio}% of HTTP hits in the last hour are automated bots/scanners — put domains behind Cloudflare Orange Cloud + Bot Fight Mode."
                )

        risk = min(100, risk)
        verdict = "HEALTHY" if risk < 25 else ("ELEVATED" if risk < 60 else "CRITICAL")

        # Capacity Estimation across 4-5 live apps
        # Dynamic SSR Next.js + Postgres typically handles ~18-25 RPS per vCPU core uncached, ~400+ RPS behind Cloudflare edge cache
        safe_ssr_rps = int(cores * 18)
        safe_cf_rps = int(cores * 350)
        # Assuming avg active reader requests 1 page / 12 seconds -> concurrent active users = RPS * 12
        safe_concurrent_direct = safe_ssr_rps * 12
        safe_concurrent_cloudflare = safe_cf_rps * 12

        upgrade_needed = (
            ram_pct > 75
            or (load.get("load15", 0) > cores * 0.8)
            or disk_pct > 80
            or ram_total_gb < 6.0
        )

        return {
            "risk_score": risk,
            "verdict": verdict,
            "reasons": reasons or ["All core CPU, RAM, Network, and Disk vitals are well within safe operating margins."],
            "recommendations": recommendations,
            "capacity": {
                "cores": cores,
                "ram_total_gb": round(ram_total_gb, 1),
                "ram_avail_gb": round(ram_avail_gb, 1),
                "safe_build_now": (ram_avail_gb + swap_total_gb) >= 2.5,
                "safe_ssr_rps": safe_ssr_rps,
                "safe_cf_rps": safe_cf_rps,
                "safe_concurrent_direct": safe_concurrent_direct,
                "safe_concurrent_cloudflare": safe_concurrent_cloudflare,
                "live_apps_count": len([p for p in med.get("compose_projects", {}) if p != "standalone"])
                or len(med.get("containers", [])),
                "upgrade_needed_now": upgrade_needed,
                "upgrade_triggers": [
                    f"Sustained 15m Load Average > {round(cores * 0.8, 1)} (80% of {cores} vCPU cores)",
                    f"Sustained RAM Usage > 75% ({round(ram_total_gb * 0.75, 1)} GB of {round(ram_total_gb, 1)} GB)",
                    f"Direct Dynamic Traffic > {safe_ssr_rps} req/sec (~{safe_concurrent_direct:,} simultaneous visitors without Cloudflare cache)",
                    "Root Disk Usage > 80% (~231 GB used of 289.5 GB)",
                ],
            },
        }

    def snapshot(self):
        with self.lock:
            fast = dict(self.fast_state)
            med = dict(self.medium_state)
            slow = dict(self.slow_state)
            hist = list(self.history)
        advisor = self.compute_advisor(fast, med, slow)
        return {
            "fast": fast,
            "medium": med,
            "slow": slow,
            "history": hist,
            "advisor": advisor,
        }


STORE = TelemetryStore()


def background_workers():
    STORE.sample_fast()
    STORE.sample_medium()
    STORE.sample_slow()

    def fast_loop():
        while True:
            time.sleep(3)
            try:
                STORE.sample_fast()
            except Exception:
                pass

    def med_loop():
        while True:
            time.sleep(15)
            try:
                STORE.sample_medium()
            except Exception:
                pass

    def slow_loop():
        while True:
            time.sleep(60)
            try:
                STORE.sample_slow()
            except Exception:
                pass

    for fn in (fast_loop, med_loop, slow_loop):
        t = threading.Thread(target=fn, daemon=True)
        t.start()


LOGIN_HTML = """<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<meta name="robots" content="noindex,nofollow"/>
<title>NetStack — VPS Security Gate</title>
<style>
  *{box-sizing:border-box;margin:0;padding:0}
  body{min-height:100vh;display:flex;align-items:center;justify-content:center;background:#060913;color:#e2e8f0;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background-image:radial-gradient(circle at 50% 0%,#0f2942 0%,#060913 60%)}
  .card{width:100%;max-width:410px;padding:34px;border-radius:18px;background:rgba(15,23,42,.85);border:1px solid rgba(56,189,248,.22);box-shadow:0 25px 60px rgba(0,0,0,.65)}
  .badge{display:inline-flex;align-items:center;gap:8px;padding:5px 12px;border-radius:999px;background:rgba(16,185,129,.12);border:1px solid rgba(16,185,129,.3);color:#34d399;font-size:11px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;margin-bottom:16px}
  h1{font-size:24px;font-weight:800;letter-spacing:-.02em;margin-bottom:6px}
  p{font-size:13px;color:#94a3b8;margin-bottom:22px;line-height:1.5}
  label{display:block;font-size:12px;font-weight:600;color:#cbd5e1;margin-bottom:6px}
  input{width:100%;padding:12px 14px;border-radius:10px;border:1px solid #334155;background:#090d16;color:#f8fafc;font-size:14px;outline:none;transition:border .15s}
  input:focus{border-color:#38bdf8}
  button{width:100%;margin-top:16px;padding:12px;border:0;border-radius:10px;background:linear-gradient(135deg,#10b981,#0ea5e9);color:#020617;font-weight:800;font-size:14px;cursor:pointer}
  button:hover{filter:brightness(1.08)}
  .err{margin-top:12px;padding:10px 12px;border-radius:8px;background:rgba(239,68,68,.14);border:1px solid rgba(239,68,68,.35);color:#fca5a5;font-size:12px;display:none}
</style>
</head>
<body>
  <div class="card">
    <div class="badge">● IP-Only Protected Endpoint</div>
    <h1>NetStack Command Center</h1>
    <p>End-to-end VPS resource, network telemetry, Docker disk analyzer &amp; capacity advisor.</p>
    <form id="f">
      <label for="pw">Access Password</label>
      <input id="pw" name="password" type="password" placeholder="Enter NetStack password" required autofocus/>
      <div id="err" class="err"></div>
      <button type="submit" id="btn">Unlock Telemetry</button>
    </form>
  </div>
<script>
const base = window.location.pathname.startsWith('/netstack') ? '/netstack' : '';
document.getElementById('f').addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = document.getElementById('btn');
  const err = document.getElementById('err');
  err.style.display = 'none';
  btn.textContent = 'Verifying...';
  try {
    const r = await fetch(base + '/api/login', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({password: document.getElementById('pw').value})
    });
    const d = await r.json();
    if (r.ok && d.ok) {
      window.location.href = base + '/';
    } else {
      err.textContent = d.error || 'Invalid password';
      err.style.display = 'block';
      btn.textContent = 'Unlock Telemetry';
    }
  } catch (ex) {
    err.textContent = 'Connection error';
    err.style.display = 'block';
    btn.textContent = 'Unlock Telemetry';
  }
});
</script>
</body>
</html>
"""

DASHBOARD_HTML = """<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<meta name="robots" content="noindex,nofollow"/>
<title>NetStack — Live VPS Resource &amp; Network Intelligence</title>
<style>
  :root{--bg:#060913;--card:#0e1526;--border:#1e293b;--muted:#94a3b8;--text:#f1f5f9;--green:#10b981;--sky:#38bdf8;--amber:#f59e0b;--red:#ef4444;--purple:#a855f7}
  *{box-sizing:border-box;margin:0;padding:0}
  body{background:var(--bg);color:var(--text);font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;font-size:13px;line-height:1.45}
  header{position:sticky;top:0;z-index:30;background:rgba(6,9,19,.92);backdrop-filter:blur(12px);border-bottom:1px solid var(--border);padding:12px 22px;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px}
  .brand{display:flex;align-items:center;gap:12px}
  .pulse{width:10px;height:10px;border-radius:50%;background:var(--green);box-shadow:0 0 12px var(--green)}
  .brand h1{font-size:17px;font-weight:800;letter-spacing:-.02em}
  .sub{font-size:11px;color:var(--muted)}
  .tabs{display:flex;flex-wrap:wrap;gap:6px}
  .tab{padding:8px 14px;border-radius:9px;border:1px solid var(--border);background:#090e1a;color:var(--muted);font-weight:700;font-size:12px;cursor:pointer;transition:.15s}
  .tab:hover{color:var(--text);border-color:#334155}
  .tab.active{background:linear-gradient(135deg,rgba(16,185,129,.2),rgba(56,189,248,.2));border-color:var(--sky);color:#fff}
  .logout{padding:7px 12px;border-radius:8px;border:1px solid rgba(239,68,68,.35);background:rgba(239,68,68,.1);color:#fca5a5;font-weight:700;font-size:12px;cursor:pointer}
  main{max-width:1540px;margin:0 auto;padding:20px}
  .grid{display:grid;gap:14px}
  .g4{grid-template-columns:repeat(auto-fit,minmax(240px,1fr))}
  .g2{grid-template-columns:repeat(auto-fit,minmax(420px,1fr))}
  .card{background:var(--card);border:1px solid var(--border);border-radius:14px;padding:16px}
  .card h2{font-size:13px;font-weight:700;color:#cbd5e1;text-transform:uppercase;letter-spacing:.06em;margin-bottom:10px;display:flex;justify-content:space-between;align-items:center}
  .big{font-size:28px;font-weight:800;letter-spacing:-.03em}
  .bar{height:8px;border-radius:999px;background:#1e293b;overflow:hidden;margin:8px 0}
  .fill{height:100%;border-radius:999px;transition:width .35s}
  .muted{color:var(--muted);font-size:12px}
  .pill{display:inline-block;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:700}
  .ok{background:rgba(16,185,129,.15);color:#34d399;border:1px solid rgba(16,185,129,.3)}
  .warn{background:rgba(245,158,11,.15);color:#fbbf24;border:1px solid rgba(245,158,11,.3)}
  .crit{background:rgba(239,68,68,.15);color:#f87171;border:1px solid rgba(239,68,68,.3)}
  table{width:100%;border-collapse:collapse;font-size:12px}
  th,td{text-align:left;padding:8px 10px;border-bottom:1px solid rgba(30,41,59,.7)}
  th{color:var(--muted);font-weight:700;font-size:11px;text-transform:uppercase}
  tr:hover td{background:rgba(255,255,255,.02)}
  .mono{font-family:ui-monospace,SFMono-Regular,Consolas,monospace}
  .pane{display:none}
  .pane.active{display:block}
  svg.spark{width:100%;height:70px;display:block;margin-top:6px}
  ul.clean{list-style:none;display:grid;gap:7px}
  ul.clean li{padding:8px 11px;border-radius:9px;background:#090e1a;border:1px solid var(--border)}
  code.cmd{display:block;padding:9px 12px;background:#050811;border:1px solid #1e293b;border-radius:8px;color:#38bdf8;font-family:ui-monospace,monospace;font-size:11.5px;overflow-x:auto;margin-top:6px}
  @media(max-width:640px){.g2{grid-template-columns:1fr}}
</style>
</head>
<body>
<header>
  <div class="brand">
    <div class="pulse" id="pulse"></div>
    <div>
      <h1>NetStack VPS Control &amp; Network Radar</h1>
      <div class="sub" id="hdrSub">Connecting to host kernel telemetry...</div>
    </div>
  </div>
  <div class="tabs">
    <button class="tab active" data-tab="overview">1. Overview &amp; Downtime Radar</button>
    <button class="tab" data-tab="network">2. Networking &amp; Visitors</button>
    <button class="tab" data-tab="apps">3. Live Apps &amp; Containers</button>
    <button class="tab" data-tab="storage">4. Storage &amp; Docker Space</button>
    <button class="tab" data-tab="upgrade">5. Upgrade &amp; Capacity Advisor</button>
  </div>
  <button class="logout" id="logoutBtn">Logout</button>
</header>

<main>
  <!-- TAB 1: OVERVIEW -->
  <section class="pane active" id="pane-overview">
    <div class="grid g4" style="margin-bottom:14px">
      <div class="card">
        <h2>Downtime Risk Score <span id="verdictBadge" class="pill ok">HEALTHY</span></h2>
        <div class="big" id="riskVal">0 / 100</div>
        <div class="bar"><div class="fill" id="riskBar" style="width:0%;background:var(--green)"></div></div>
        <div class="muted" id="uptimeTxt">Uptime: --</div>
      </div>
      <div class="card">
        <h2>CPU Utilization <span class="muted" id="coresTxt">-- Cores</span></h2>
        <div class="big" id="cpuVal">0.0%</div>
        <div class="bar"><div class="fill" id="cpuBar" style="width:0%;background:var(--sky)"></div></div>
        <div class="muted" id="cpuSub">IOwait: 0% · Steal: 0% · Load: 0.00</div>
        <svg class="spark" id="cpuSpark" viewBox="0 0 300 70" preserveAspectRatio="none"></svg>
      </div>
      <div class="card">
        <h2>Memory &amp; Swap <span class="muted" id="ramTotalTxt">-- GB</span></h2>
        <div class="big" id="ramVal">0.0%</div>
        <div class="bar"><div class="fill" id="ramBar" style="width:0%;background:var(--purple)"></div></div>
        <div class="muted" id="ramSub">Avail: -- · Swap: --</div>
        <svg class="spark" id="ramSpark" viewBox="0 0 300 70" preserveAspectRatio="none"></svg>
      </div>
      <div class="card">
        <h2>Live Bandwidth &amp; Sockets <span class="muted" id="rpsTopTxt">0 RPS</span></h2>
        <div class="big" id="netVal">0.00 Mbps</div>
        <div class="muted" id="netSub">RX: 0 Mbps · TX: 0 Mbps · ESTAB: 0</div>
        <svg class="spark" id="netSpark" viewBox="0 0 300 70" preserveAspectRatio="none"></svg>
      </div>
    </div>

    <div class="grid g2">
      <div class="card">
        <h2>Why Could This Server Go Down? (Live Risk Diagnostics)</h2>
        <ul class="clean" id="reasonsList"></ul>
      </div>
      <div class="card">
        <h2>Kernel OOM Forensics, Zombies &amp; Top Memory Processes</h2>
        <div id="forensicsBox" style="margin-bottom:10px" class="muted"></div>
        <table>
          <thead><tr><th>PID</th><th>Process</th><th>CPU</th><th>MEM</th><th>RSS</th></tr></thead>
          <tbody id="topProcsBody"></tbody>
        </table>
      </div>
    </div>
  </section>

  <!-- TAB 2: NETWORKING -->
  <section class="pane" id="pane-network">
    <div class="grid g4" style="margin-bottom:14px">
      <div class="card"><h2>Requests (1m / 5m / 1h)</h2><div class="big" id="nReq">--</div><div class="muted" id="nRps">--</div></div>
      <div class="card"><h2>Unique Visitors (Last 1h)</h2><div class="big" id="nVis">--</div><div class="muted" id="nBotSplit">--</div></div>
      <div class="card"><h2>HTTP Status Health (1h)</h2><div class="big" id="nStatus">--</div><div class="muted" id="nStatusSub">--</div></div>
      <div class="card"><h2>TCP Socket States</h2><div class="big" id="nSock">--</div><div class="muted" id="nSockSub">--</div></div>
    </div>

    <div class="grid g2" style="margin-bottom:14px">
      <div class="card">
        <h2>Network Interfaces (Real-Time Throughput &amp; Cumulative Traffic)</h2>
        <table>
          <thead><tr><th>Interface</th><th>RX Rate</th><th>TX Rate</th><th>Total RX</th><th>Total TX</th><th>Pkts/s</th><th>Errors</th></tr></thead>
          <tbody id="ifaceBody"></tbody>
        </table>
      </div>
      <div class="card">
        <h2>TCP State Breakdown &amp; Listening Host Ports</h2>
        <div id="tcpBadges" style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px"></div>
        <div style="max-height:240px;overflow:auto">
          <table>
            <thead><tr><th>Listening Address:Port</th><th>Process / Daemon</th></tr></thead>
            <tbody id="portsBody"></tbody>
          </table>
        </div>
      </div>
    </div>

    <div class="grid g2">
      <div class="card">
        <h2>Top Active Visitor IPs (Last 60m — Bot vs Human Detection)</h2>
        <table>
          <thead><tr><th>IP Address</th><th>Type</th><th>Hits (1h)</th><th>4xx/5xx</th><th>Last Path</th></tr></thead>
          <tbody id="ipsBody"></tbody>
        </table>
      </div>
      <div class="card">
        <h2>Top Paths &amp; Per-Site Log Activity (Last 60m)</h2>
        <div id="vhostsBox" style="margin-bottom:10px"></div>
        <table>
          <thead><tr><th>Endpoint Path</th><th>Hits (1h)</th></tr></thead>
          <tbody id="pathsBody"></tbody>
        </table>
      </div>
    </div>
  </section>

  <!-- TAB 3: APPS & CONTAINERS -->
  <section class="pane" id="pane-apps">
    <div class="card" style="margin-bottom:14px">
      <h2>All Live Docker Containers &amp; Compose Stacks (<span id="projCount">0</span> Projects)</h2>
      <div style="overflow-x:auto">
        <table>
          <thead><tr><th>Project</th><th>Container</th><th>State</th><th>CPU</th><th>Memory</th><th>Net I/O</th><th>Disk I/O</th><th>Restarts</th><th>Port Mapping</th></tr></thead>
          <tbody id="containersBody"></tbody>
        </table>
      </div>
    </div>
  </section>

  <!-- TAB 4: STORAGE & DOCKER CACHE -->
  <section class="pane" id="pane-storage">
    <div class="grid g2" style="margin-bottom:14px">
      <div class="card">
        <h2>Filesystem Capacity</h2>
        <table>
          <thead><tr><th>Mount</th><th>Device</th><th>Used</th><th>Available</th><th>Total</th><th>Use%</th></tr></thead>
          <tbody id="fsBody"></tbody>
        </table>
      </div>
      <div class="card">
        <h2>Docker Disk Usage &amp; Reclaimable Build Cache</h2>
        <table>
          <thead><tr><th>Category</th><th>Total</th><th>Active</th><th>Size</th><th>Reclaimable (Safe)</th></tr></thead>
          <tbody id="dockerDfBody"></tbody>
        </table>
        <div class="muted" style="margin-top:10px">
          Read-only advisory: Reclaim unused Docker build cache safely (never touches running containers or DB volumes):
          <code class="cmd">docker builder prune -f &amp;&amp; docker image prune -f</code>
        </div>
      </div>
    </div>

    <div class="grid g2">
      <div class="card">
        <h2>Space Occupied per Live App / Directory (/home, /var/www, /opt, /var/log)</h2>
        <table>
          <thead><tr><th>Directory Path</th><th>Occupied Size</th></tr></thead>
          <tbody id="appDirsBody"></tbody>
        </table>
      </div>
      <div class="card">
        <h2>Docker Volumes &amp; Container Log Files</h2>
        <table>
          <thead><tr><th>Volume / Container Log</th><th>Size</th></tr></thead>
          <tbody id="volLogsBody"></tbody>
        </table>
      </div>
    </div>
  </section>

  <!-- TAB 5: UPGRADE & CAPACITY ADVISOR -->
  <section class="pane" id="pane-upgrade">
    <div class="grid g4" style="margin-bottom:14px">
      <div class="card"><h2>Upgrade Verdict</h2><div class="big" id="uVerdict">--</div><div class="muted" id="uSub">--</div></div>
      <div class="card"><h2>Max Safe Visitors (Direct SSR)</h2><div class="big" id="uDirect">--</div><div class="muted" id="uDirectSub">--</div></div>
      <div class="card"><h2>Max Safe Visitors (Cloudflare)</h2><div class="big" id="uCf">--</div><div class="muted" id="uCfSub">--</div></div>
      <div class="card"><h2>Docker Build RAM Safety</h2><div class="big" id="uBuild">--</div><div class="muted" id="uBuildSub">--</div></div>
    </div>
    <div class="grid g2">
      <div class="card">
        <h2>Exact Thresholds: When You Must Upgrade Your VPS</h2>
        <ul class="clean" id="uTriggers"></ul>
      </div>
      <div class="card">
        <h2>Actionable Zero-Downtime Recommendations</h2>
        <ul class="clean" id="uRecs"></ul>
      </div>
    </div>
  </section>
</main>

<script>
const base = window.location.pathname.startsWith('/netstack') ? '/netstack' : '';
document.querySelectorAll('.tab').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach(x => x.classList.remove('active'));
    document.querySelectorAll('.pane').forEach(x => x.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById('pane-' + btn.dataset.tab).classList.add('active');
  });
});

document.getElementById('logoutBtn').addEventListener('click', async () => {
  document.getElementById('logoutBtn').textContent = 'Exiting...';
  await fetch(base + '/api/logout', {method: 'POST'});
  window.location.replace(base + '/login');
});

function fmtBytes(n) {
  n = Number(n || 0);
  const u = ['B','KB','MB','GB','TB'];
  let i = 0;
  while (n >= 1024 && i < u.length - 1) { n /= 1024; i++; }
  return n.toFixed(i >= 3 ? 2 : 1) + ' ' + u[i];
}
function fmtUptime(s) {
  const d = Math.floor(s/86400), h = Math.floor((s%86400)/3600), m = Math.floor((s%3600)/60);
  return `${d}d ${h}h ${m}m`;
}
function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}
function drawSpark(id, vals, color, maxVal) {
  const el = document.getElementById(id);
  if (!el || !vals.length) return;
  const mx = maxVal || Math.max(1, ...vals);
  const pts = vals.map((v, i) => {
    const x = (i / Math.max(1, vals.length - 1)) * 300;
    const y = 66 - Math.min(62, (v / mx) * 62);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(' ');
  el.innerHTML = `<polyline fill="none" stroke="${color}" stroke-width="2.2" points="${pts}"/>`;
}

async function refresh() {
  try {
    const r = await fetch(base + '/api/metrics', {cache: 'no-store'});
    if (r.status === 401) { window.location.replace(base + '/login'); return; }
    const d = await r.json();
    const {fast, medium, slow, history, advisor} = d;
    const cpu = fast.cpu || {}, mem = fast.mem || {}, load = fast.load || {}, net = fast.net || {}, tcp = fast.tcp || {};
    const ng = medium.nginx || {};

    document.getElementById('hdrSub').textContent =
      `Host: ${fast.hostname || 'vps'} · Updated ${new Date().toLocaleTimeString()} · Refreshing every 3s (Read-Only Safe Mode)`;

    // Overview
    const risk = advisor.risk_score || 0;
    document.getElementById('riskVal').textContent = `${risk} / 100`;
    const vb = document.getElementById('verdictBadge');
    vb.textContent = advisor.verdict;
    vb.className = 'pill ' + (risk < 25 ? 'ok' : (risk < 60 ? 'warn' : 'crit'));
    const rb = document.getElementById('riskBar');
    rb.style.width = risk + '%';
    rb.style.background = risk < 25 ? 'var(--green)' : (risk < 60 ? 'var(--amber)' : 'var(--red)');
    document.getElementById('uptimeTxt').textContent = `Uptime: ${fmtUptime(load.uptime_sec || 0)} · Tasks: ${load.procs || ''}`;

    document.getElementById('coresTxt').textContent = `${cpu.cores || 1} vCPU Cores`;
    document.getElementById('cpuVal').textContent = `${(cpu.total_pct || 0).toFixed(1)}%`;
    document.getElementById('cpuBar').style.width = `${cpu.total_pct || 0}%`;
    document.getElementById('cpuSub').textContent = `IOwait: ${cpu.iowait_pct||0}% · Steal: ${cpu.steal_pct||0}% · Load: ${load.load1||0} / ${load.load5||0} / ${load.load15||0}`;

    document.getElementById('ramTotalTxt').textContent = fmtBytes(mem.total);
    document.getElementById('ramVal').textContent = `${(mem.pct || 0).toFixed(1)}%`;
    document.getElementById('ramBar').style.width = `${mem.pct || 0}%`;
    document.getElementById('ramSub').textContent = `Used: ${fmtBytes(mem.used)} · Avail: ${fmtBytes(mem.available)} · Swap: ${fmtBytes(mem.swap_used)} / ${fmtBytes(mem.swap_total)}`;

    const totMbps = ((net.primary_rx_mbps || 0) + (net.primary_tx_mbps || 0)).toFixed(2);
    document.getElementById('rpsTopTxt').textContent = `${ng.rps_now || 0} req/s`;
    document.getElementById('netVal').textContent = `${totMbps} Mbps`;
    document.getElementById('netSub').textContent = `RX: ${net.primary_rx_mbps||0} Mbps · TX: ${net.primary_tx_mbps||0} Mbps · ESTAB: ${tcp.ESTABLISHED||0}`;

    drawSpark('cpuSpark', history.map(h => h.cpu), '#38bdf8', 100);
    drawSpark('ramSpark', history.map(h => h.ram), '#a855f7', 100);
    drawSpark('netSpark', history.map(h => (h.rx_mbps||0)+(h.tx_mbps||0)), '#10b981');

    document.getElementById('reasonsList').innerHTML = (advisor.reasons || []).map(x => `<li>${esc(x)}</li>`).join('');
    const oomCnt = (medium.oom_events || []).length;
    const zCnt = (medium.zombies || []).length;
    document.getElementById('forensicsBox').innerHTML =
      `<span class="pill ${oomCnt?'crit':'ok'}">Kernel OOM Kills: ${oomCnt}</span> ` +
      `<span class="pill ${zCnt?'warn':'ok'}">Zombies: ${zCnt}</span> ` +
      `<span class="pill ${medium.reboot_required?'warn':'ok'}">Reboot Required: ${medium.reboot_required?'YES':'NO'}</span>`;
    document.getElementById('topProcsBody').innerHTML = (medium.top_processes || []).map(p =>
      `<tr><td class="mono">${esc(p.pid)}</td><td>${esc(p.cmd)}</td><td>${esc(p.cpu)}</td><td>${esc(p.mem)}</td><td class="mono">${esc(p.rss)}</td></tr>`
    ).join('');

    // Networking
    document.getElementById('nReq').textContent = `${ng.req_1m||0} / ${ng.req_5m||0} / ${ng.req_60m||0}`;
    document.getElementById('nRps').textContent = `Live: ${ng.rps_now||0} req/s · 5m avg: ${ng.rps_5m||0} req/s`;
    document.getElementById('nVis').textContent = `${ng.unique_ips_1h||0} IPs`;
    document.getElementById('nBotSplit').textContent = `Humans: ${ng.human_ips_1h||0} IPs (${ng.human_hits_1h||0} hits) · Bots: ${ng.bot_ips_1h||0} IPs (${ng.bot_hits_1h||0} hits)`;
    const st = ng.status_1h || {};
    document.getElementById('nStatus').textContent = `${st['5xx']||0} 5xx Errors`;
    document.getElementById('nStatusSub').textContent = `2xx: ${st['2xx']||0} · 3xx: ${st['3xx']||0} · 4xx: ${st['4xx']||0} · 499: ${st['499']||0}`;
    document.getElementById('nSock').textContent = `${tcp.ESTABLISHED||0} Active`;
    document.getElementById('nSockSub').textContent = `SYN_RECV: ${tcp.SYN_RECV||0} · TIME_WAIT: ${tcp.TIME_WAIT||0} · CLOSE_WAIT: ${tcp.CLOSE_WAIT||0}`;

    document.getElementById('ifaceBody').innerHTML = (net.interfaces || []).map(i =>
      `<tr><td class="mono"><b>${esc(i.iface)}</b></td><td>${i.rx_mbps} Mbps</td><td>${i.tx_mbps} Mbps</td><td>${fmtBytes(i.rx_bytes)}</td><td>${fmtBytes(i.tx_bytes)}</td><td>${i.rx_pps}/${i.tx_pps}</td><td>${i.rx_errs+i.tx_errs}</td></tr>`
    ).join('');

    document.getElementById('tcpBadges').innerHTML = Object.entries(tcp).map(([k,v]) =>
      `<span class="pill ${k==='SYN_RECV'&&v>20?'crit':'ok'}">${esc(k)}: ${v}</span>`
    ).join('');

    document.getElementById('portsBody').innerHTML = (medium.listening_ports || []).map(p =>
      `<tr><td class="mono">${esc(p.local)}</td><td class="mono">${esc(p.process)}</td></tr>`
    ).join('');

    document.getElementById('ipsBody').innerHTML = (ng.top_ips || []).map(ip =>
      `<tr><td class="mono">${esc(ip.ip)}</td><td><span class="pill ${ip.type==='BOT'?'warn':'ok'}">${ip.type}</span></td><td>${ip.hits_1h}</td><td>${ip.errors}</td><td class="mono">${esc(ip.last_path)}</td></tr>`
    ).join('') || '<tr><td colspan="5" class="muted">No recent Nginx access entries in last 60m</td></tr>';

    document.getElementById('vhostsBox').innerHTML = (ng.vhosts || []).map(v =>
      `<span class="pill ok" style="margin-right:6px">${esc(v.vhost)}: ${v.hits_1h} hits</span>`
    ).join('');
    document.getElementById('pathsBody').innerHTML = (ng.top_paths || []).map(p =>
      `<tr><td class="mono">${esc(p.path)}</td><td>${p.hits}</td></tr>`
    ).join('');

    // Apps & Containers
    const projs = Object.keys(medium.compose_projects || {});
    document.getElementById('projCount').textContent = projs.length;
    document.getElementById('containersBody').innerHTML = (medium.containers || []).map(c =>
      `<tr><td><span class="pill ok">${esc(c.project)}</span></td><td class="mono"><b>${esc(c.name)}</b></td>` +
      `<td><span class="pill ${c.state==='running'?'ok':'crit'}">${esc(c.status)}</span></td>` +
      `<td class="mono">${esc(c.cpu)}</td><td class="mono">${esc(c.mem_usage)} (${esc(c.mem_pct)})</td>` +
      `<td class="mono">${esc(c.net_io)}</td><td class="mono">${esc(c.block_io)}</td>` +
      `<td><span class="pill ${c.restarts>0?'warn':'ok'}">${c.restarts}</span></td><td class="mono">${esc(c.ports)}</td></tr>`
    ).join('');

    // Storage
    document.getElementById('fsBody').innerHTML = (slow.filesystems || []).map(f =>
      `<tr><td class="mono"><b>${esc(f.mount)}</b></td><td class="mono">${esc(f.fs)}</td><td>${fmtBytes(f.used)}</td><td>${fmtBytes(f.avail)}</td><td>${fmtBytes(f.size)}</td><td><span class="pill ${parseInt(f.pct)>=80?'warn':'ok'}">${esc(f.pct)}</span></td></tr>`
    ).join('');

    document.getElementById('dockerDfBody').innerHTML = Object.entries(slow.docker_df || {}).map(([k,v]) =>
      `<tr><td><b>${esc(k)}</b></td><td>${esc(v.total_count)}</td><td>${esc(v.active)}</td><td class="mono">${esc(v.size)}</td><td class="mono" style="color:#34d399">${esc(v.reclaimable)}</td></tr>`
    ).join('');

    document.getElementById('appDirsBody').innerHTML = (slow.app_dirs || []).map(a =>
      `<tr><td class="mono">${esc(a.path)}</td><td class="mono"><b>${esc(a.size)}</b></td></tr>`
    ).join('');

    const vlRows = [
      ...(slow.volumes || []).map(v => `<tr><td class="mono">[Volume] ${esc(v.name)}</td><td class="mono">${esc(v.size)}</td></tr>`),
      ...(slow.container_logs || []).map(l => `<tr><td class="mono">[Container Log] ${esc(l.cid)}</td><td class="mono">${esc(l.size)}</td></tr>`)
    ];
    document.getElementById('volLogsBody').innerHTML = vlRows.join('');

    // Upgrade Advisor
    const cap = advisor.capacity || {};
    document.getElementById('uVerdict').textContent = cap.upgrade_needed_now ? 'UPGRADE SOON' : 'NO UPGRADE NEEDED';
    document.getElementById('uSub').textContent = `${cap.cores||1} vCPU · ${cap.ram_total_gb||0} GB RAM · ${cap.live_apps_count||0} Live Stacks`;
    document.getElementById('uDirect').textContent = `~${(cap.safe_concurrent_direct||0).toLocaleString()}`;
    document.getElementById('uDirectSub').textContent = `Simultaneous visitors (~${cap.safe_ssr_rps||0} dynamic SSR req/s)`;
    document.getElementById('uCf').textContent = `~${(cap.safe_concurrent_cloudflare||0).toLocaleString()}`;
    document.getElementById('uCfSub').textContent = `Simultaneous visitors behind Cloudflare Edge Cache (~${cap.safe_cf_rps||0} req/s)`;
    document.getElementById('uBuild').textContent = cap.safe_build_now ? 'SAFE TO BUILD' : 'OOM RISK';
    document.getElementById('uBuildSub').textContent = `${cap.ram_avail_gb||0} GB free RAM right now (Docker build needs ~2.5 GB)`;
    document.getElementById('uTriggers').innerHTML = (cap.upgrade_triggers || []).map(t => `<li>${esc(t)}</li>`).join('');
    document.getElementById('uRecs').innerHTML = (advisor.recommendations && advisor.recommendations.length
      ? advisor.recommendations
      : ['Enable Cloudflare Orange Cloud + WAF Bot Fight Mode to block automated scrapers at the edge before they hit your VPS.']
    ).map(t => `<li>${esc(t)}</li>`).join('');

  } catch (e) {
    console.error(e);
  }
}
refresh();
setInterval(refresh, 3000);
</script>
</body>
</html>
"""


class NetStackHandler(BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):
        return  # Quiet stdout logs

    def client_ip(self):
        return (
            self.headers.get("X-Real-IP")
            or (self.headers.get("X-Forwarded-For") or "").split(",")[0].strip()
            or self.client_address[0]
        )

    def is_authenticated(self):
        raw_cookie = self.headers.get("Cookie", "")
        if not raw_cookie:
            return False
        c = http.cookies.SimpleCookie()
        try:
            c.load(raw_cookie)
        except Exception:
            return False
        morsel = c.get("netstack_session")
        return bool(morsel and verify_session_token(morsel.value))

    def norm_path(self):
        p = urllib.parse.urlparse(self.path).path
        if p.startswith(BASE_PREFIX):
            p = p[len(BASE_PREFIX) :] or "/"
        return p

    def send_json(self, code, obj, extra_headers=None):
        body = json.dumps(obj).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Robots-Tag", "noindex, nofollow")
        if extra_headers:
            for k, v in extra_headers.items():
                self.send_header(k, v)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def send_html(self, code, html_str):
        body = html_str.encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Robots-Tag", "noindex, nofollow")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        p = self.norm_path()
        if p == "/login":
            return self.send_html(200, LOGIN_HTML)
        if p == "/api/metrics":
            if not self.is_authenticated():
                return self.send_json(401, {"error": "Unauthorized"})
            return self.send_json(200, STORE.snapshot())
        if p in ("/", "/index.html"):
            if not self.is_authenticated():
                self.send_response(302)
                self.send_header("Location", f"{BASE_PREFIX}/login")
                self.end_headers()
                return
            return self.send_html(200, DASHBOARD_HTML)
        self.send_json(404, {"error": "Not found"})

    def do_POST(self):
        p = self.norm_path()
        if p == "/api/login":
            ip = self.client_ip()
            ok_rate, wait_sec = check_login_rate(ip)
            if not ok_rate:
                return self.send_json(
                    429, {"ok": False, "error": f"Too many attempts. Locked for {wait_sec}s."}
                )
            length = min(4096, int(self.headers.get("Content-Length", "0") or "0"))
            raw = self.rfile.read(length) if length > 0 else b"{}"
            try:
                data = json.loads(raw.decode("utf-8"))
            except Exception:
                data = {}
            pw = str(data.get("password", ""))
            if verify_password(pw):
                clear_login_failures(ip)
                tok = create_session_token()
                cookie = (
                    f"netstack_session={tok}; HttpOnly; SameSite=Strict; Path=/; Max-Age={SESSION_TTL_SEC}"
                )
                return self.send_json(200, {"ok": True}, {"Set-Cookie": cookie})
            record_login_failure(ip)
            return self.send_json(401, {"ok": False, "error": "Invalid password"})

        if p == "/api/logout":
            cookie = "netstack_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0"
            return self.send_json(200, {"ok": True}, {"Set-Cookie": cookie})

        self.send_json(404, {"error": "Not found"})


def main():
    background_workers()
    srv = ThreadingHTTPServer((LISTEN_HOST, LISTEN_PORT), NetStackHandler)
    print(f"[NetStack] Listening strictly on http://{LISTEN_HOST}:{LISTEN_PORT} (prefix {BASE_PREFIX})", flush=True)
    srv.serve_forever()


if __name__ == "__main__":
    main()
