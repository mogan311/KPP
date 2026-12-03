/**
 * KPP Silks - Cloudflare Worker Entrypoint
 * 
 * Serves serverless API routes:
 * - POST /api/send-otp (Server-side generated 6-digit SMS OTP via MSG91)
 * - POST /api/verify-otp (Cryptographic verification, session creation, profile check)
 * - GET  /api/customer-profile (Fetch authenticated customer profile & addresses)
 * - POST /api/customer-profile (Save customer profile & delivery addresses)
 * - POST /api/logout (Session termination)
 * - POST /api/edit-image (AI Saree Drape Image Generation via OpenAI)
 * - GET  /api/tryon-quota (Check customer remaining free/paid try-on credits)
 * - POST /api/verify-tryon-payment (Verify Razorpay payment for try-on credits)
 * - GET  /api/health (Service status)
 * - Static assets from kpp-silks-site via env.ASSETS
 */

import {
  handleEditImageRequest,
  handleTryonQuotaRequest,
  handleVerifyPaymentRequest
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

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    // Normalize pathname to prevent trailing slash routing mismatch (fixes HTTP 405)
    const pathname = url.pathname.replace(/\/+$/, '') || '/';

    // Global CORS Preflight Handler (Fixes HTTP 405 on browser preflight requests)
    if (request.method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Requested-With, X-Customer-Id, X-KPP-Session',
          'Access-Control-Max-Age': '86400'
        }
      });
    }

    // ─── Authentication & Profile Endpoints ────────────────────────
    if (pathname === '/api/send-otp') {
      return handleSendOtpRequest(request, env);
    }
    if (pathname === '/api/verify-otp') {
      return handleVerifyOtpRequest(request, env);
    }
    if (pathname === '/api/customer-profile') {
      return handleCustomerProfileRequest(request, env);
    }
    if (pathname === '/api/logout') {
      return handleLogoutRequest(request, env);
    }

    // ─── AI Try-On & Quota Endpoints ───────────────────────────────
    if (pathname === '/api/tryon-quota') {
      return handleTryonQuotaRequest(request, env);
    }
    if (pathname === '/api/verify-tryon-payment') {
      return handleVerifyPaymentRequest(request, env);
    }
    if (pathname === '/api/edit-image') {
      return handleEditImageRequest(request, env);
    }

    // ─── Neon Database Storefront, Orders & Cart State Endpoints ───
    if (pathname === '/api/storefront') {
      return handleStorefrontRequest(request, env);
    }
    if (pathname === '/api/orders') {
      return handleOrdersRequest(request, env);
    }
    if (pathname === '/api/customer-state') {
      return handleCustomerStateRequest(request, env);
    }

    // ─── Service Health Endpoint ──────────────────────────────────
    if (pathname === '/api/health') {
      return new Response(JSON.stringify({
        status: 'healthy',
        service: 'KPP Silks Unified Serverless API',
        database: env.DATABASE_URL ? 'neon' : 'unconfigured',
        time: new Date().toISOString()
      }), {
        headers: {
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*'
        }
      });
    }

    // ─── Serve Static Assets via Cloudflare Assets binding ────────
    if (env.ASSETS && typeof env.ASSETS.fetch === 'function') {
      return env.ASSETS.fetch(request);
    }

    return new Response('KPP Silks Worker active. Static assets should be served via Cloudflare Pages or local dev server.', {
      status: 200,
      headers: { 'Content-Type': 'text/plain' }
    });
  }
};
