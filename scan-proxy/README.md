# ClamAV scan proxy — Oracle Cloud "Always Free" setup

FR-3.11 needs a ClamAV daemon. Vercel can't run one (serverless, no
persistent process). This folder is everything needed to run `clamd` on a
genuinely free, permanent VM and let the app on Vercel reach it safely —
`clamd`'s own wire protocol has no authentication, so it's never exposed
to the internet directly; `server.js` is a tiny authenticated HTTP wrapper
in front of it, and Caddy terminates real TLS in front of that.

```
Vercel function --HTTPS+bearer token--> Caddy --localhost--> server.js --localhost--> clamd
```

Steps 1-5 below need your own Oracle account/domain/DNS access — nothing
here can do those for you. Step 6 just runs the script already written.

## 1. Create an Oracle Cloud "Always Free" account

https://www.oracle.com/cloud/free/ — needs identity verification and a
card on file, but the Always Free shapes are never charged unless you
explicitly upgrade the account to a paid plan. This is the one widely-used
provider that gives genuinely permanent (not trial-expiring) free compute.

## 2. Launch a VM instance

In the OCI console: **Compute -> Instances -> Create Instance**.

- **Shape**: try an Ampere **VM.Standard.A1.Flex** first (up to 4 OCPU /
  24GB RAM free, shared across your account's Always Free Ampere quota —
  1 OCPU / 6GB is plenty for this). If your region reports no Ampere
  capacity available (a known, common Always-Free quirk), fall back to a
  **VM.Standard.E2.1.Micro** (AMD, 1GB RAM, also Always Free) — ClamAV's
  signature DB is memory-hungry, so budget for swap if you're on the
  1GB shape (see step 6).
- **Image**: Ubuntu 22.04 or 24.04 (whatever's offered for that shape).
- Make sure **"Assign a public IPv4 address"** is checked.
- Add your SSH public key (or let OCI generate a key pair and download
  the private key) — you'll need it to log in.

## 3. Open the firewall — at the cloud layer AND the OS layer

Oracle enforces two separate firewalls; both must allow the traffic:

- **Cloud layer**: the VM's subnet **Security List** (or an attached
  **Network Security Group**) — add ingress rules for TCP 80 and 443 from
  `0.0.0.0/0`, and TCP 22 from your own IP only. Default Oracle free-tier
  subnets usually only allow 22 out of the box.
- **OS layer**: Ubuntu's own `iptables`/`ufw` — Oracle's stock Ubuntu
  images sometimes ship with additional default-deny `iptables` rules on
  top of the cloud Security List. If `curl` to the domain times out after
  step 3 looks right, check `sudo iptables -L` on the VM itself.

## 4. Point DNS at the VM

Since your main domain is already used elsewhere, add a subdomain (e.g.
`scan.yourdomain.com`) as an **A record** pointing at the VM's public
IPv4 address. Caddy (installed in step 6) needs this to already resolve
correctly before it can get a TLS certificate.

## 5. Copy this folder to the VM

From your own machine:

```bash
scp -r scan-proxy ubuntu@<VM_PUBLIC_IP>:~/scan-proxy
ssh ubuntu@<VM_PUBLIC_IP>
```

## 6. Run the provisioning script, on the VM

```bash
cd ~/scan-proxy
export SCAN_PROXY_SECRET=$(openssl rand -hex 32)
echo "SAVE THIS SECRET — you'll paste it into Vercel's env vars: $SCAN_PROXY_SECRET"
sudo SCAN_PROXY_SECRET="$SCAN_PROXY_SECRET" ./provision.sh scan.yourdomain.com
```

This installs ClamAV (clamd bound to `127.0.0.1:3310` only), the
`server.js` wrapper under systemd (`scan-proxy.service`, auto-restarts),
and Caddy with automatic Let's Encrypt TLS for the domain you passed.

**If you're on the 1GB `E2.1.Micro` shape**, ClamAV's signature database
load can OOM without swap. Add a swap file first:

```bash
sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
```

## 7. Verify it actually works

```bash
# Should be 401 (reachable, auth required), not a timeout/connection error:
curl -i https://scan.yourdomain.com/scan

# Should scan clean (isInfected:false) against a real file:
curl -X POST https://scan.yourdomain.com/scan \
  -H "Authorization: Bearer $SCAN_PROXY_SECRET" \
  --data-binary @README.md

# EICAR is the industry-standard fake-malware test string — every AV
# engine, including ClamAV, is designed to flag it without it being
# actual malware. Save it to a file and scan it to confirm detection
# actually works, not just that the pipe is open:
printf 'X5O!P%%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*' > /tmp/eicar.txt
curl -X POST https://scan.yourdomain.com/scan \
  -H "Authorization: Bearer $SCAN_PROXY_SECRET" \
  --data-binary @/tmp/eicar.txt
# Expect: {"isInfected":true,"viruses":["Eicar-Signature"]} (name may vary slightly)
```

## 8. Wire it into the app

In the Vercel project (Settings -> Environment Variables, Production):

```
CLAMAV_SCAN_URL=https://scan.yourdomain.com/scan
CLAMAV_SCAN_SECRET=<the secret you generated in step 6>
```

`lib/malware-scan.ts` checks `CLAMAV_SCAN_URL` first and uses this HTTP
path when it's set; it falls back to a direct `CLAMAV_HOST`/`CLAMAV_PORT`
clamd connection otherwise (that's what local dev's docker-compose stack
still uses — nothing changes there). Don't set `CLAMAV_HOST`/`CLAMAV_PORT`
in Vercel's production env — they're ignored once `CLAMAV_SCAN_URL` is
set, so leaving them out avoids confusion about which path is active.

## Ongoing maintenance

- `clamav-freshclam.service` (enabled by the script) keeps virus
  signatures current automatically — nothing to do here.
- `scan-proxy.service` restarts itself on crash (`Restart=always`) and on
  VM reboot (`enabled`).
- Signature DB updates occasionally need slightly more memory during the
  swap-in; if `scan-proxy` starts failing after a long uptime, `ssh` in and
  check `sudo systemctl status clamav-daemon scan-proxy` and `sudo journalctl -u clamav-daemon -u scan-proxy --since -1h`.

## Known limitation, flagged honestly

The app already buffers the whole uploaded file in the Vercel function's
memory before scanning (`getObjectBuffer` in `lib/storage.ts`, pre-existing
— not introduced by this proxy), then sends that same buffer over HTTPS to
this VM. For a near-1GB Gallery video, that's two full in-memory copies
and a real network transfer in the critical path of one serverless
invocation — workable, but the practical ceiling for this design. If
large-file scanning ever becomes a bottleneck, the better fix is having
this VM pull the object directly from R2 by key (it already has network
access) rather than the Vercel function re-uploading bytes it just
downloaded — a bigger change, not needed at today's scale.
