#!/usr/bin/env bash
set -euo pipefail

# Provisions a fresh Oracle Linux 9 VM (OCI's default free-tier image) to run:
#   1. clamd, bound to 127.0.0.1 only (never exposed to the internet)
#   2. this directory's server.js, an authenticated HTTP wrapper around it
#   3. Caddy, terminating real TLS on the public domain you pass as $1 and
#      reverse-proxying to the wrapper
#
# Run as root (sudo), logged in as `opc` (Oracle Linux's default cloud-init
# user on OCI), from inside this scan-proxy/ directory:
#   sudo SCAN_PROXY_SECRET=$(openssl rand -hex 32) ./provision.sh scan.yourdomain.example
#
# Before running this:
#   - DNS: the domain you pass must already have an A record pointing at
#     this VM's public IPv4 address (Caddy's Let's Encrypt HTTP-01
#     challenge needs that to succeed).
#   - Cloud network: in Oracle Cloud's console, the VM's subnet Security
#     List (or the NSG attached to the VM) must allow inbound TCP 80 and
#     443 from 0.0.0.0/0, and TCP 22 from your own IP for SSH. That's
#     enforced at the cloud network layer, separate from (and in addition
#     to) this VM's own OS firewall (firewalld, opened by this script) —
#     both have to allow the port.

DOMAIN="${1:?Usage: provision.sh <public-domain-pointing-at-this-vm>}"
SCAN_PROXY_SECRET="${SCAN_PROXY_SECRET:?Set SCAN_PROXY_SECRET to a random value before running this, e.g.: export SCAN_PROXY_SECRET=$(openssl rand -hex 32)}"

if [[ "${EUID}" -ne 0 ]]; then
  echo "Run this as root (sudo)." >&2
  exit 1
fi

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

echo "==> SELinux: set to permissive"
# A documented tradeoff, not an oversight: this VM runs exactly 3
# processes (clamd, the Node wrapper, Caddy), none of them multi-tenant.
# Writing/maintaining custom SELinux policy modules for all three is real
# ongoing effort for very little benefit on a single-purpose box; it's
# still worth knowing this is permissive rather than enforcing if this VM
# is ever repurposed for anything more sensitive.
setenforce 0 || true
sed -i 's/^SELINUX=enforcing/SELINUX=permissive/' /etc/selinux/config || true

echo "==> Enabling EPEL (ClamAV isn't in Oracle Linux's own base repos)"
dnf install -y oracle-epel-release-el9
dnf config-manager --set-enabled ol9_developer_EPEL || true

echo "==> Installing ClamAV (daemon + freshclam) and Node.js"
dnf install -y clamav clamav-update clamav-server clamav-server-systemd

dnf module reset -y nodejs || true
dnf module enable -y nodejs:20 || dnf module enable -y nodejs:18
dnf install -y nodejs npm

echo "==> Configuring clamd to listen on 127.0.0.1:3310"
CLAMD_CONF=/etc/clamd.d/scan.conf
FRESHCLAM_CONF=/etc/freshclam.conf
# Both EPEL-shipped config files start with a placeholder "Example" line
# that must be removed before either daemon will actually run.
sed -i '/^Example/d' "$CLAMD_CONF"
sed -i '/^Example/d' "$FRESHCLAM_CONF"
sed -i -E 's/^\s*(TCPSocket|TCPAddr)\b/# &/' "$CLAMD_CONF"
{
  echo "TCPSocket 3310"
  echo "TCPAddr 127.0.0.1"
} >> "$CLAMD_CONF"

echo "==> Priming the virus-signature database (first run can take a few minutes)"
freshclam || echo "freshclam reported an issue on this first run — clamav-freshclam.service (started below) will keep retrying and stay current."
systemctl enable --now clamav-freshclam

# On a small/low-memory VM (e.g. the free-tier E2.1.Micro, ~500MB usable
# RAM), clamd loading the full ~3.3M-signature database at startup can take
# several minutes while swapping, well past systemd's 90s default
# TimeoutStartSec — which otherwise kills and restarts clamd before it ever
# finishes loading, looping forever. Give it real headroom instead.
mkdir -p /etc/systemd/system/clamd@scan.service.d
cat > /etc/systemd/system/clamd@scan.service.d/override.conf <<'EOF'
[Service]
TimeoutStartSec=1800
EOF
systemctl daemon-reload
systemctl enable --now clamd@scan
systemctl restart clamd@scan

echo "==> Installing scan-proxy under /opt/scan-proxy"
mkdir -p /opt/scan-proxy
cp "$SCRIPT_DIR/server.js" /opt/scan-proxy/server.js
cp "$SCRIPT_DIR/package.json" /opt/scan-proxy/package.json
(cd /opt/scan-proxy && npm install --omit=dev)

cat > /etc/systemd/system/scan-proxy.service <<EOF
[Unit]
Description=DRR ClamAV scan proxy (authenticated HTTP wrapper around clamd)
After=network.target clamd@scan.service
Requires=clamd@scan.service

[Service]
Environment=SCAN_PROXY_SECRET=${SCAN_PROXY_SECRET}
Environment=SCAN_PROXY_PORT=8080
Environment=CLAMD_HOST=127.0.0.1
Environment=CLAMD_PORT=3310
ExecStart=/usr/bin/node /opt/scan-proxy/server.js
Restart=always
RestartSec=5
User=nobody
NoNewPrivileges=true
ProtectSystem=strict
ProtectHome=true

[Install]
WantedBy=multi-user.target
EOF

systemctl daemon-reload
systemctl enable --now scan-proxy
systemctl restart scan-proxy

echo "==> Installing Caddy (automatic TLS reverse proxy)"
if ! command -v caddy >/dev/null 2>&1; then
  dnf install -y 'dnf-command(copr)'
  dnf copr enable -y @caddy/caddy
  dnf install -y caddy
fi

cat > /etc/caddy/Caddyfile <<EOF
${DOMAIN} {
    reverse_proxy 127.0.0.1:8080
}
EOF

systemctl enable --now caddy
systemctl restart caddy

echo "==> Opening this VM's own firewall (firewalld) for HTTP/HTTPS"
systemctl enable --now firewalld || true
firewall-cmd --permanent --add-port=80/tcp || true
firewall-cmd --permanent --add-port=443/tcp || true
firewall-cmd --reload || true

echo
echo "==================================================================="
echo "Done. Checklist before this is actually reachable from Vercel:"
echo "  1. DNS: ${DOMAIN} must resolve to this VM's public IP (A record)."
echo "  2. Oracle Cloud Security List / NSG (cloud layer, set in the OCI"
echo "     console — separate from this VM's own firewalld, which this"
echo "     script already opened): TCP 80 + 443 open to 0.0.0.0/0."
echo "  3. Verify: curl -i https://${DOMAIN}/scan   -> should be 401 (not a"
echo "     connection error/timeout) once DNS + TLS are both working."
echo
echo "Then set these on the Vercel project (Settings -> Environment Variables):"
echo "  CLAMAV_SCAN_URL=https://${DOMAIN}/scan"
echo "  CLAMAV_SCAN_SECRET=${SCAN_PROXY_SECRET}"
echo "==================================================================="
