#!/usr/bin/env node
'use strict';

// Minimal authenticated HTTP wrapper around a local clamd daemon.
//
// Why this exists: clamd's own wire protocol (INSTREAM etc.) has no
// authentication at all — anyone who can reach the TCP port can scan
// arbitrary data through it for free, or worse. This process is the one
// thing on this VM that's actually exposed to the public internet (behind
// Caddy's TLS termination, see ../README.md); it requires a shared-secret
// bearer token on every request, then forwards the request body straight
// into clamd over 127.0.0.1 (never 0.0.0.0) using the same `clamscan` npm
// package the main app itself uses for local dev. clamd never listens on
// anything but loopback on this host.
//
// Deliberately plain Node (no Express/body-parser): the request body is
// piped directly into NodeClam#scanStream, which streams it into clamd
// chunk-by-chunk, so a 1GB upload is never fully buffered in this
// process's own memory.

const http = require('http');
const NodeClam = require('clamscan');

const PORT = Number(process.env.SCAN_PROXY_PORT || 8080);
const SECRET = process.env.SCAN_PROXY_SECRET;
const CLAMD_HOST = process.env.CLAMD_HOST || '127.0.0.1';
const CLAMD_PORT = Number(process.env.CLAMD_PORT || 3310);
// Matches the app's largest configured FileFormatGroup default (1GB media)
// — see lib/file-validation.ts — plus headroom; adjust if that changes.
const MAX_BODY_BYTES = Number(process.env.SCAN_PROXY_MAX_BYTES || 1_200_000_000);

if (!SECRET) {
  console.error('[scan-proxy] SCAN_PROXY_SECRET is not set — refusing to start without an auth secret.');
  process.exit(1);
}

let clamscanInstance = null;
async function getScanner() {
  if (clamscanInstance) return clamscanInstance;
  clamscanInstance = await new NodeClam().init({
    removeInfected: false,
    clamdscan: { host: CLAMD_HOST, port: CLAMD_PORT, timeout: 90_000, localFallback: false },
    preference: 'clamdscan',
  });
  return clamscanInstance;
}

function send(res, status, body) {
  const json = JSON.stringify(body);
  res.writeHead(status, { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(json) });
  res.end(json);
}

const server = http.createServer(async (req, res) => {
  if (req.method !== 'POST' || req.url !== '/scan') {
    send(res, 404, { error: 'not-found' });
    return;
  }

  const authHeader = req.headers['authorization'] || '';
  // Constant-time-ish comparison isn't critical here (this isn't a
  // password login endpoint subject to online brute force at scale — the
  // secret is a 32-byte random token), but a plain === is still fine.
  if (authHeader !== `Bearer ${SECRET}`) {
    send(res, 401, { error: 'unauthorized' });
    return;
  }

  const contentLength = Number(req.headers['content-length'] || 0);
  if (contentLength > 0 && contentLength > MAX_BODY_BYTES) {
    req.destroy();
    send(res, 413, { error: 'payload-too-large' });
    return;
  }

  try {
    const scanner = await getScanner();
    const { isInfected, viruses } = await scanner.scanStream(req);
    send(res, 200, { isInfected, viruses });
  } catch (err) {
    console.error('[scan-proxy] scan failed:', err && err.stack ? err.stack : err);
    send(res, 502, { error: 'scan-failed', detail: err instanceof Error ? err.message : String(err) });
  }
});

// Large uploads can legitimately take a while over a slow link; the app
// side already bounds the whole call with its own AbortSignal timeout
// (120s, lib/malware-scan.ts), so there's no need for this server to also
// impose a short request timeout.
server.requestTimeout = 0;
server.headersTimeout = 0;

server.listen(PORT, '127.0.0.1', () => {
  console.log(`[scan-proxy] listening on 127.0.0.1:${PORT}, forwarding to clamd at ${CLAMD_HOST}:${CLAMD_PORT}`);
});
