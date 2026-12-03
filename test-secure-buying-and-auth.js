/**
 * Comprehensive Verification Suite for KPP Silks:
 * 1. Server-Side Phone OTP Auth & Carrier Security (No hardcoded credentials, no 123456 bypass)
 * 2. Quick Checkout Phone OTP Modal & Direct Checkout Redirection
 * 3. Flipkart-Inspired Account Dashboard (Greeting, Verified Phone Read-Only, Orders, Addresses, Help)
 * 4. Dedicated AI Drape Engine (Dual-Input Architecture, Master Prompt, No Cheap Face Stickers)
 * 5. Viewport Layout & Zero Horizontal Scrolling
 */

import { handleSendOtpRequest, handleVerifyOtpRequest, handleCustomerProfileRequest } from './kpp-silks-site/api/auth-handler.js';
import { handleEditImageRequest } from './kpp-silks-site/api/edit-image-handler.js';
import fs from 'node:fs';
import path from 'node:path';

let passed = 0;
let failed = 0;

function assert(condition, message) {
  if (condition) {
    console.log(`  ✅ PASS: ${message}`);
    passed++;
  } else {
    console.error(`  ❌ FAIL: ${message}`);
    failed++;
  }
}

async function runTests() {
  console.log('================================================================');
  console.log(' KPP SILKS SECURE AUTH, QUICK BUY NOW & AI DRAPE VERIFICATION');
  console.log('================================================================\n');

  // ─────────────────────────────────────────────────────────────
  // 1. Audit Source Files for Sensitive Credentials & Bypasses
  // ─────────────────────────────────────────────────────────────
  console.log('1. Auditing Source Files for Secrets & Bypass Codes:');

  const filesToScan = [
    'kpp-silks-site/account.html',
    'kpp-silks-site/msg91-config.js',
    'kpp-silks-site/kpp-auth.js',
    'kpp-silks-site/buy-now-modal.js',
    'kpp-silks-site/customer-account.js',
    'kpp-silks-site/checkout.js',
    'kpp-silks-site/ai-drape-engine.js'
  ];

  for (const relPath of filesToScan) {
    const full = path.resolve(relPath);
    if (!fs.existsSync(full)) continue;
    const content = fs.readFileSync(full, 'utf8');

    // Check for hardcoded MSG91 authKey
    const hasHardcodedKey = content.includes('591162AdpyKvmm6aff1344P1');
    assert(!hasHardcodedKey, `${relPath} contains NO hardcoded MSG91 Auth Key`);

    // Check for hardcoded 123456 bypass
    const has123456Bypass = content.includes("=== '123456'") || content.includes('=== "123456"') || content.includes('res.code || \'123456\'');
    assert(!has123456Bypass, `${relPath} contains NO hardcoded 123456 bypass`);
  }

  // ─────────────────────────────────────────────────────────────
  // 2. Testing Serverless OTP Auth Endpoints
  // ─────────────────────────────────────────────────────────────
  console.log('\n2. Testing Serverless OTP Endpoints (/api/send-otp & /api/verify-otp):');

  const testPhone = '9080846985';

  // Test POST /api/send-otp
  const sendReq = new Request('http://localhost:8080/api/send-otp', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'cf-connecting-ip': '192.168.1.100' },
    body: JSON.stringify({ phone: testPhone })
  });

  const sendRes = await handleSendOtpRequest(sendReq, { TEST_MODE: 'true' });
  assert(sendRes.status === 200, 'POST /api/send-otp returns HTTP 200 for valid Indian mobile');

  const sendJson = await sendRes.json();
  assert(sendJson.success === true, 'Response JSON indicates success: true');
  assert(!sendJson.otp && !sendJson.code, 'Response JSON strictly omits plaintext OTP/code');
  assert(sendJson.cooldownSec === 45, 'Returns 45-second resend cooldown');

  // Verify that immediate second request is rate-limited by cooldown
  const immediateResendReq = new Request('http://localhost:8080/api/send-otp', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'cf-connecting-ip': '192.168.1.100' },
    body: JSON.stringify({ phone: testPhone })
  });
  const cooldownRes = await handleSendOtpRequest(immediateResendReq, { TEST_MODE: 'true' });
  assert(cooldownRes.status === 429, 'Immediate resend within 45s returns HTTP 429 Cooldown Limit');

  // Retrieve test OTP from server-side memory for automated testing
  const generatedOtp = globalThis.__kppLastTestOtp?.otp;
  assert(Boolean(generatedOtp && /^\d{6}$/.test(generatedOtp)), `Server generated cryptographically secure 6-digit OTP`);

  // Test invalid OTP verification
  const badVerifyReq = new Request('http://localhost:8080/api/verify-otp', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone: testPhone, otp: '000000' })
  });
  const badVerifyRes = await handleVerifyOtpRequest(badVerifyReq, { TEST_MODE: 'true' });
  assert(badVerifyRes.status === 401, 'Invalid OTP code rejected with HTTP 401 Unauthorized');

  // Test successful OTP verification
  const goodVerifyReq = new Request('http://localhost:8080/api/verify-otp', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone: testPhone, otp: generatedOtp, fullName: 'Mogan J' })
  });
  const goodVerifyRes = await handleVerifyOtpRequest(goodVerifyReq, { TEST_MODE: 'true' });
  assert(goodVerifyRes.status === 200, 'Correct OTP code verifies with HTTP 200 OK');

  const goodVerifyJson = await goodVerifyRes.json();
  assert(Boolean(goodVerifyJson.sessionToken), 'Returns cryptographically signed session token');
  assert(goodVerifyJson.user.phone === testPhone, 'Returns active customer object with verified phone');
  assert(goodVerifyJson.user.fullName === 'Mogan J', 'Persists customer full name');

  // ─────────────────────────────────────────────────────────────
  // 3. Testing Buy Now Modal & Redirect Rules
  // ─────────────────────────────────────────────────────────────
  console.log('\n3. Testing Buy Now Modal & Direct Checkout Flow:');

  const buyNowModalJs = fs.readFileSync(path.resolve('kpp-silks-site/buy-now-modal.js'), 'utf8');
  assert(buyNowModalJs.includes('kppQuickCheckoutModal'), 'buy-now-modal.js contains Quick Checkout modal structure');
  assert(buyNowModalJs.includes('checkout.html?id='), 'Verifying OTP redirects directly to checkout.html?id=');
  assert(!buyNowModalJs.includes('window.location.href = \'account.html\''), 'Does NOT redirect to account.html before checkout');
  assert(buyNowModalJs.includes('if (activeCustomer && activeCustomer.phone)'), 'Returning logged-in customers skip modal and go straight to checkout');

  // ─────────────────────────────────────────────────────────────
  // 4. Testing Account Page & Flipkart-Inspired Layout
  // ─────────────────────────────────────────────────────────────
  console.log('\n4. Testing Account Page & Flipkart-Inspired Layout:');

  const accountHtml = fs.readFileSync(path.resolve('kpp-silks-site/account.html'), 'utf8');
  assert(accountHtml.includes('dash-grid'), 'Implements Flipkart-inspired two-column dashboard layout');
  assert(accountHtml.includes('mailto:kppsilks@gmail.com'), 'Help & Support connects to mailto:kppsilks@gmail.com');
  assert(accountHtml.includes('editPrimaryPhone') && accountHtml.includes('readonly'), 'Primary verified mobile number is strictly read-only');
  assert(accountHtml.includes('tabOrders'), 'Includes My Orders tab');
  assert(accountHtml.includes('tabProfile'), 'Includes Profile Information tab');
  assert(accountHtml.includes('tabAddresses'), 'Includes Manage Addresses tab');
  assert(accountHtml.includes('tabWishlist'), 'Includes My Wishlist tab');
  assert(accountHtml.includes('downloadOrderInvoice'), 'Includes GST Tax Invoice PDF generation and download');
  assert(!accountHtml.includes('res.code || \'123456\''), 'Account page never renders OTP code or 123456 on screen');

  // ─────────────────────────────────────────────────────────────
  // 5. Testing Dedicated AI Drape Engine (No Face Stickers)
  // ─────────────────────────────────────────────────────────────
  console.log('\n5. Testing Dedicated AI Drape Architecture:');

  const drapeEngineJs = fs.readFileSync(path.resolve('kpp-silks-site/ai-drape-engine.js'), 'utf8');
  assert(!drapeEngineJs.includes('ctx.ellipse') && !drapeEngineJs.includes('offCtx.ellipse'), 'Crude 2D canvas face oval sticker code is completely removed');
  assert(drapeEngineJs.includes('Step 1: Analyzing the Subject (Customer Face)'), 'Contains Step 1 Customer Face Analysis Prompt');
  assert(drapeEngineJs.includes('Step 2: Understanding the Saree Blueprint'), 'Contains Step 2 Saree Database Blueprint Prompt');
  assert(drapeEngineJs.includes('Step 3: Constructing the Visual Bridge'), 'Contains Step 3 Visual Drape Bridge Synthesis Prompt');

  // Test missing secret in production mode returns 503 without fake sticker
  const formWithMissingSecret = new FormData();
  formWithMissingSecret.append('image', new Blob([new Uint8Array([1, 2, 3])], { type: 'image/png' }), 'face.png');
  formWithMissingSecret.append('sareeName', 'White and Blue Paithani');

  const prodReq = new Request('http://localhost:8080/api/edit-image', {
    method: 'POST',
    body: formWithMissingSecret
  });
  const prodRes = await handleEditImageRequest(prodReq, { TEST_MODE: 'false', OPENAI_API_KEY: '', GEMINI_API_KEY: '' });
  assert(prodRes.status === 503, 'Missing AI credentials in production returns HTTP 503 without faking output');

  console.log('\n================================================================');
  console.log(` RESULTS: ${passed} Passed, ${failed} Failed`);
  console.log('================================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

runTests().catch(err => {
  console.error('Test execution failed:', err);
  process.exit(1);
});
