#!/usr/bin/env bash
# ==============================================================================
# NetStack VPS Resource, Network & Capacity Intelligence Installer
# 100% Non-Destructive: Never deletes or modifies existing apps, DBs, or domains
# Serves strictly at: http://<VPS_PUBLIC_IP>/netstack/
# ==============================================================================
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
VPS_IP="${NETSTACK_IP:-$(hostname -I | awk '{print $1}')}"
PANEL_PASS="${NETSTACK_PASS:-BhavnaTheGreat@2026#}"
PORT="9191"

echo "🚀 Installing NetStack Control Center on ${VPS_IP}/netstack ..."

# 1. Create isolated directories (non-destructive)
mkdir -p /opt/netstack /etc/netstack
chmod 700 /etc/netstack

# 2. Copy daemon script
cp "${SCRIPT_DIR}/netstack_server.py" /opt/netstack/netstack_server.py
chmod 755 /opt/netstack/netstack_server.py

# 3. Generate salted PBKDF2-HMAC-SHA256 auth credentials
NETSTACK_SETUP_PASS="${PANEL_PASS}" python3 - << 'PYEOF'
import hashlib, json, os, secrets

pw = os.environ["NETSTACK_SETUP_PASS"]
salt = secrets.token_hex(16)
cookie_secret = secrets.token_hex(32)
iterations = 200_000
dk = hashlib.pbkdf2_hmac("sha256", pw.encode("utf-8"), bytes.fromhex(salt), iterations)

cfg = {
    "salt": salt,
    "hash": dk.hex(),
    "iterations": iterations,
    "cookie_secret": cookie_secret,
}
with open("/etc/netstack/auth.json", "w", encoding="utf-8") as f:
    json.dump(cfg, f, indent=2)
os.chmod("/etc/netstack/auth.json", 0o600)
PYEOF

# 4. Install & start systemd service (strictly bound to 127.0.0.1:9191, capped at 128MB RAM)
cat > /etc/systemd/system/netstack-monitor.service << EOF
[Unit]
Description=NetStack Read-Only VPS Resource & Network Intelligence Panel
After=network.target

[Service]
Type=simple
User=root
Environment=NETSTACK_HOST=127.0.0.1
Environment=NETSTACK_PORT=${PORT}
Environment=NETSTACK_AUTH_FILE=/etc/netstack/auth.json
ExecStart=/usr/bin/python3 /opt/netstack/netstack_server.py
Restart=always
RestartSec=3
MemoryMax=128M

[Install]
WantedBy=multi-user.target
EOF

systemctl daemon-reload
systemctl enable --now netstack-monitor.service
systemctl restart netstack-monitor.service

# 5. Configure Nginx IP-only server block (isolated to VPS IP, never exposed on domains)
if command -v nginx >/dev/null 2>&1; then
  IPV6_LISTEN=""
  if grep -Rqs "\[::\]:80" /etc/nginx/sites-enabled/ /etc/nginx/conf.d/ 2>/dev/null; then
    IPV6_LISTEN="    listen [::]:80;"
  fi

  cat > /etc/nginx/sites-available/netstack-ip.conf << EOF
server {
    listen 80;
${IPV6_LISTEN}
    server_name ${VPS_IP};

    server_tokens off;

    location = /netstack {
        return 302 /netstack/;
    }

    location /netstack/ {
        proxy_pass http://127.0.0.1:${PORT};
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_read_timeout 30s;
    }

    location / {
        return 404;
    }
}
EOF

  ln -sf /etc/nginx/sites-available/netstack-ip.conf /etc/nginx/sites-enabled/netstack-ip.conf

  if nginx -t; then
    systemctl reload nginx
    echo "✅ Nginx reloaded cleanly with zero downtime."
  else
    echo "⚠️ Nginx config check failed — rolling back netstack-ip.conf to protect live sites!"
    rm -f /etc/nginx/sites-enabled/netstack-ip.conf
    exit 1
  fi
else
  echo "⚠️ Nginx binary not found on host; NetStack daemon is running locally on 127.0.0.1:${PORT}."
fi

echo ""
echo "=================================================================="
echo "✅ NetStack VPS Resource & Network Panel is LIVE!"
echo "🔗 Endpoint (IP-Only): http://${VPS_IP}/netstack"
echo "🔐 Password:           (configured via NETSTACK_PASS / default)"
echo "🛡️ Mode:               100% Read-Only (0 files/containers touched)"
echo "=================================================================="
