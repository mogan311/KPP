/**
 * KPP Silks - Local Development Server
 * 
 * Serves the static site and serverless API routes:
 * - POST /api/send-otp
 * - POST /api/verify-otp
 * - GET  /api/customer-profile
 * - POST /api/customer-profile
 * - POST /api/logout
 * - POST /api/edit-image
 * - GET  /api/tryon-quota
 * - POST /api/verify-tryon-payment
 * - GET  /api/health
 * - Static assets from ./kpp-silks-site
 * 
 * Usage:
 *   agy-node local-server.js [--port 8080]
 */

import http from 'node:http';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  handleEditImageRequest,
  handleTryonQuotaRequest,
  handleVerifyPaymentRequest,
  resetCustomerQuota
} from './kpp-silks-site/api/edit-image-handler.js';
import {
  handleSendOtpRequest,
  handleVerifyOtpRequest,
  handleCustomerProfileRequest,
  handleLogoutRequest
} from './kpp-silks-site/api/auth-handler.js';
import {
  handleStorefrontRequest,
  handleOrdersRequest,
  handleCustomerStateRequest
} from './kpp-silks-site/api/neon-handler.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load .env if present
function loadEnv() {
  const envPath = path.join(__dirname, '.env');
  if (fs.existsSync(envPath)) {
    const lines = fs.readFileSync(envPath, 'utf8').split('\n');
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eqIdx = trimmed.indexOf('=');
      if (eqIdx !== -1) {
        const key = trimmed.slice(0, eqIdx).trim();
        const val = trimmed.slice(eqIdx + 1).trim().replace(/^["']|["']$/g, '');
        if (key && !process.env[key]) {
          process.env[key] = val;
        }
      }
    }
  }
}
loadEnv();

const PORT = parseInt(process.env.PORT || '8080', 10);
const STATIC_ROOT = path.join(__dirname, 'kpp-silks-site');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.pdf': 'application/pdf',
  '.txt': 'text/plain; charset=utf-8',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf'
};

async function toWebRequest(req, port) {
  const url = `http://${req.headers.host || `localhost:${port}`}${req.url}`;
  const headers = new Headers();
  for (const [key, value] of Object.entries(req.headers)) {
    if (Array.isArray(value)) {
      for (const v of value) headers.append(key, v);
    } else if (value !== undefined) {
      headers.set(key, value);
    }
  }

  let body = null;
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    const chunks = [];
    for await (const chunk of req) {
      chunks.push(chunk);
    }
    body = Buffer.concat(chunks);
  }

  return new Request(url, {
    method: req.method,
    headers,
    body: body ? new Uint8Array(body) : undefined,
    duplex: 'half'
  });
}

async function sendWebResponse(webRes, nodeRes) {
  nodeRes.statusCode = webRes.status;
  for (const [key, value] of webRes.headers.entries()) {
    nodeRes.setHeader(key, value);
  }

  if (webRes.body) {
    const reader = webRes.body.getReader();
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      nodeRes.write(value);
    }
  }
  nodeRes.end();
}

async function serveStaticFile(reqPath, res) {
  let cleanPath = decodeURIComponent(reqPath.split('?')[0]);
  if (cleanPath === '/' || cleanPath === '') {
    cleanPath = '/index.html';
  }

  const safePath = path.normalize(cleanPath).replace(/^(\.\.[\/\\])+/, '');
  const filePath = path.join(STATIC_ROOT, safePath);

  try {
    const stat = await fsp.stat(filePath);
    if (stat.isDirectory()) {
      return serveStaticFile(path.join(cleanPath, 'index.html'), res);
    }

    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';

    res.statusCode = 200;
    res.setHeader('Content-Type', contentType);
    res.setHeader('Content-Length', stat.size);
    res.setHeader('Cache-Control', 'no-cache');

    const stream = fs.createReadStream(filePath);
    stream.pipe(res);
  } catch (err) {
    res.statusCode = 404;
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.end(`<h1>404 Not Found</h1><p>The requested file <code>${cleanPath}</code> was not found on this server.</p>`);
  }
}

const server = http.createServer(async (req, res) => {
  const parsedUrl = new URL(req.url, `http://localhost:${PORT}`);
  // Normalize trailing slashes to prevent 405 mismatches
  const pathname = parsedUrl.pathname.replace(/\/+$/, '') || '/';

  // Global CORS headers
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With, X-Customer-Id, X-KPP-Session');

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  // ─── Authentication & Profile Endpoints ────────────────────────
  if (pathname === '/api/send-otp') {
    try {
      const webReq = await toWebRequest(req, PORT);
      const webRes = await handleSendOtpRequest(webReq, process.env);
      await sendWebResponse(webRes, res);
    } catch (err) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ error: err.message }));
    }
    return;
  }

  if (pathname === '/api/verify-otp') {
    try {
      const webReq = await toWebRequest(req, PORT);
      const webRes = await handleVerifyOtpRequest(webReq, process.env);
      await sendWebResponse(webRes, res);
    } catch (err) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ error: err.message }));
    }
    return;
  }

  if (pathname === '/api/customer-profile') {
    try {
      const webReq = await toWebRequest(req, PORT);
      const webRes = await handleCustomerProfileRequest(webReq, process.env);
      await sendWebResponse(webRes, res);
    } catch (err) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ error: err.message }));
    }
    return;
  }

  if (pathname === '/api/logout') {
    try {
      const webReq = await toWebRequest(req, PORT);
      const webRes = await handleLogoutRequest(webReq, process.env);
      await sendWebResponse(webRes, res);
    } catch (err) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ error: err.message }));
    }
    return;
  }

  // ─── Try-On & Quota Endpoints ─────────────────────────────────
  if (pathname === '/api/tryon-quota') {
    try {
      const webReq = await toWebRequest(req, PORT);
      const webRes = await handleTryonQuotaRequest(webReq, process.env);
      await sendWebResponse(webRes, res);
    } catch (err) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ error: err.message }));
    }
    return;
  }

  if (pathname === '/api/verify-tryon-payment') {
    try {
      const webReq = await toWebRequest(req, PORT);
      const webRes = await handleVerifyPaymentRequest(webReq, process.env);
      await sendWebResponse(webRes, res);
    } catch (err) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ error: err.message }));
    }
    return;
  }

  if (pathname === '/api/reset-tryon-quota' && req.method === 'POST') {
    const webReq = await toWebRequest(req, PORT);
    const json = await webReq.json().catch(() => ({}));
    resetCustomerQuota(json.customerId);
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ success: true, message: 'Quota reset' }));
    return;
  }

  if (pathname === '/api/edit-image') {
    try {
      const webReq = await toWebRequest(req, PORT);
      const webRes = await handleEditImageRequest(webReq, process.env);
      await sendWebResponse(webRes, res);
    } catch (err) {
      console.error('[Local Server] Error handling /api/edit-image:', err);
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ error: err.message || 'Internal server error' }));
    }
    return;
  }

  // ─── Neon Database Storefront, Orders & Cart State Endpoints ───
  if (pathname === '/api/storefront' || pathname === '/api/orders' || pathname === '/api/customer-state') {
    try {
      const webReq = await toWebRequest(req, PORT);
      const webRes = pathname === '/api/storefront'
        ? await handleStorefrontRequest(webReq, process.env)
        : pathname === '/api/orders'
          ? await handleOrdersRequest(webReq, process.env)
          : await handleCustomerStateRequest(webReq, process.env);
      await sendWebResponse(webRes, res);
    } catch (err) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ error: err.message }));
    }
    return;
  }

  // ─── Health Endpoint ──────────────────────────────────────────
  if (pathname === '/api/health') {
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({
      status: 'ok',
      service: 'KPP Silks Unified Serverless API',
      priceInr: process.env.AI_TRYON_PRICE_INR || 49,
      timestamp: new Date().toISOString()
    }));
    return;
  }

  // Static File Handler
  await serveStaticFile(pathname, res);
});

server.listen(PORT, () => {
  console.log(`=======================================================`);
  console.log(` KPP Silks Unified Server running at: http://localhost:${PORT}`);
  console.log(` Frontend:       http://localhost:${PORT}/index.html`);
  console.log(` Auth API:       http://localhost:${PORT}/api/send-otp`);
  console.log(` Try-On API:     http://localhost:${PORT}/api/edit-image`);
  console.log(` Price (INR):    ₹${process.env.AI_TRYON_PRICE_INR || 49}`);
  console.log(`=======================================================`);
});

export default server;
