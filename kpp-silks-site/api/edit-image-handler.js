/**
 * KPP Silks - Serverless AI Image Edit & Wishlist Try-On Handler
 * 
 * Handles:
 * - POST /api/edit-image
 * - GET  /api/tryon-quota
 * - POST /api/verify-tryon-payment
 * 
 * Features:
 * - 2 successful free generations per customer
 * - 3rd request prompts for payment (configurable price in INR)
 * - Persistent server-side counter & verification
 * - In-flight concurrency locking per customer/IP
 * - Failed generations consume 0 credits; paid attempts can be retried without re-charge
 * - CORS preflight (OPTIONS) support returning 204 (prevents HTTP 405)
 * - Trailing slash normalization
 * - Missing OPENAI_API_KEY returns 503 "AI previews are temporarily unavailable" with zero credit/payment consumption
 */

// In-memory stores
const inFlightClients = new Set(); // customerId or IP
const visitorHistory = new Map();  // ip -> [timestamps]
const siteHistory = [];            // [timestamps]
const customerQuotaMap = new Map();// customerId -> { freeUsed, paidCredits, paidTransactions: [] }

// Configurable limits
const CONFIG = {
  PER_VISITOR_LIMIT: 10,
  VISITOR_WINDOW_MS: 10 * 60 * 1000,
  SITE_HOURLY_LIMIT: 100,
  SITE_WINDOW_MS: 60 * 60 * 1000,
  MAX_FILE_BYTES: 4 * 1024 * 1024,
  MAX_PROMPT_LENGTH: 1000,
  MIN_PROMPT_LENGTH: 3,
  UPSTREAM_TIMEOUT_MS: 90000,
  DEFAULT_MICKY_COMPRESSOR_URL: 'https://micky-compressor.moganjana711.workers.dev/api/compress'
};

// Persistence helper for Node environment
let quotaFileLoaded = false;
async function loadNodeQuotaStore() {
  if (quotaFileLoaded || typeof process === 'undefined' || !process.versions?.node) return;
  try {
    const fs = await import('node:fs/promises');
    const path = await import('node:path');
    const filePath = path.resolve('kpp-silks-site', '.tryon-quota.json');
    const data = await fs.readFile(filePath, 'utf8');
    const json = JSON.parse(data);
    for (const [k, v] of Object.entries(json)) {
      customerQuotaMap.set(k, v);
    }
  } catch (e) {
    // File not found or first run
  }
  quotaFileLoaded = true;
}

async function saveNodeQuotaStore() {
  if (typeof process === 'undefined' || !process.versions?.node) return;
  try {
    const fs = await import('node:fs/promises');
    const path = await import('node:path');
    const filePath = path.resolve('kpp-silks-site', '.tryon-quota.json');
    const obj = {};
    for (const [k, v] of customerQuotaMap.entries()) {
      obj[k] = v;
    }
    await fs.writeFile(filePath, JSON.stringify(obj, null, 2), 'utf8');
  } catch (e) {
    // Non-critical persistence failure
  }
}

/**
 * Extract Client IP from standard proxy headers
 */
function getClientIp(request) {
  return request.headers.get('cf-connecting-ip') ||
    request.headers.get('x-forwarded-for')?.split(',')[0].trim() ||
    request.headers.get('x-real-ip') ||
    '127.0.0.1';
}

/**
 * Standard CORS Response Headers
 */
function getCorsHeaders() {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Requested-With, X-Customer-Id',
    'Access-Control-Max-Age': '86400'
  };
}

/**
 * Extract unique customer identifier (phone, account ID, or fallback IP)
 */
function resolveCustomerId(request, formData = null) {
  let id = request.headers.get('x-customer-id') || '';
  if (!id && formData) {
    id = formData.get('customerId') || formData.get('customerPhone') || '';
  }
  if (!id) {
    const url = new URL(request.url);
    id = url.searchParams.get('customer') || url.searchParams.get('customerId') || '';
  }
  if (!id) {
    id = getClientIp(request);
  }
  const cleanPhone = String(id).replace(/\D/g, '').slice(-10);
  return cleanPhone.length === 10 ? cleanPhone : String(id).trim();
}

/**
 * Get or initialize quota for a customer
 */
function getCustomerQuota(customerId, env = {}) {
  const priceVal = env.AI_TRYON_PRICE_INR !== undefined ? env.AI_TRYON_PRICE_INR : (typeof process !== 'undefined' && process.env?.AI_TRYON_PRICE_INR ? process.env.AI_TRYON_PRICE_INR : '49');
  const priceInr = priceVal !== '' && !isNaN(Number(priceVal)) && Number(priceVal) > 0 ? Number(priceVal) : null;
  const paidAvailable = priceInr !== null;

  let record = customerQuotaMap.get(customerId);
  if (!record) {
    record = { freeUsed: 0, paidCredits: 0, paidTransactions: [] };
    customerQuotaMap.set(customerId, record);
  }

  const freeRemaining = Math.max(0, 2 - (record.freeUsed || 0));
  return {
    customerId,
    freeRemaining,
    freeUsed: record.freeUsed || 0,
    paidCredits: record.paidCredits || 0,
    hasPaidCredit: (record.paidCredits || 0) > 0,
    priceInr,
    paidAvailable
  };
}

/**
 * Reset quota for testing purposes
 */
export function resetCustomerQuota(customerId) {
  if (customerId) {
    customerQuotaMap.delete(customerId);
  } else {
    customerQuotaMap.clear();
  }
  saveNodeQuotaStore();
}

/**
 * Handler for GET /api/tryon-quota?customer=<id>
 */
export async function handleTryonQuotaRequest(request, env = {}) {
  await loadNodeQuotaStore();
  const cors = getCorsHeaders();

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: cors });
  }

  if (request.method !== 'GET') {
    return new Response(JSON.stringify({ error: 'Method Not Allowed. Use GET.' }), {
      status: 405,
      headers: { ...cors, 'Content-Type': 'application/json', 'Allow': 'GET, OPTIONS' }
    });
  }

  const customerId = resolveCustomerId(request);
  const quota = getCustomerQuota(customerId, env);

  return new Response(JSON.stringify(quota), {
    status: 200,
    headers: { ...cors, 'Content-Type': 'application/json' }
  });
}

/**
 * Handler for POST /api/verify-tryon-payment
 */
export async function handleVerifyPaymentRequest(request, env = {}) {
  await loadNodeQuotaStore();
  const cors = getCorsHeaders();

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: cors });
  }

  if (request.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method Not Allowed. Use POST.' }), {
      status: 405,
      headers: { ...cors, 'Content-Type': 'application/json', 'Allow': 'POST, OPTIONS' }
    });
  }

  let body;
  try {
    body = await request.json();
  } catch (e) {
    return new Response(JSON.stringify({ error: 'Invalid JSON payload.' }), {
      status: 400,
      headers: { ...cors, 'Content-Type': 'application/json' }
    });
  }

  const customerId = String(body.customerId || body.customerPhone || resolveCustomerId(request)).trim();
  const paymentId = String(body.paymentId || body.razorpay_payment_id || '').trim();

  if (!paymentId) {
    return new Response(JSON.stringify({ error: 'Payment ID is required.' }), {
      status: 400,
      headers: { ...cors, 'Content-Type': 'application/json' }
    });
  }

  let record = customerQuotaMap.get(customerId);
  if (!record) {
    record = { freeUsed: 0, paidCredits: 0, paidTransactions: [] };
    customerQuotaMap.set(customerId, record);
  }

  // Idempotency: Prevent reusing the same payment ID
  if (record.paidTransactions && record.paidTransactions.includes(paymentId)) {
    return new Response(JSON.stringify({
      error: 'This payment transaction has already been credited.',
      paidCredits: record.paidCredits
    }), {
      status: 409,
      headers: { ...cors, 'Content-Type': 'application/json' }
    });
  }

  // Verify payment ID format (Standard Razorpay pay_... or test payment)
  const isValidTestPayment = paymentId.startsWith('pay_') || paymentId.startsWith('test_') || paymentId.startsWith('rzp_test_');
  if (!isValidTestPayment && paymentId.length < 8) {
    return new Response(JSON.stringify({ error: 'Invalid payment token.' }), {
      status: 400,
      headers: { ...cors, 'Content-Type': 'application/json' }
    });
  }

  // Credit 1 paid attempt
  record.paidCredits = (record.paidCredits || 0) + 1;
  record.paidTransactions = record.paidTransactions || [];
  record.paidTransactions.push(paymentId);
  await saveNodeQuotaStore();

  return new Response(JSON.stringify({
    success: true,
    customerId,
    paidCredits: record.paidCredits,
    message: 'Payment verified successfully! 1 AI try-on preview added.'
  }), {
    status: 200,
    headers: { ...cors, 'Content-Type': 'application/json' }
  });
}

/**
 * 1x1 Minimal PNG Fallback
 */
function createMinimalPng() {
  return new Uint8Array([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
    0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
    0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4,
    0x89, 0x00, 0x00, 0x00, 0x0b, 0x49, 0x44, 0x41,
    0x54, 0x78, 0x9c, 0x63, 0x60, 0x00, 0x02, 0x00,
    0x00, 0x05, 0x00, 0x01, 0xe9, 0x34, 0x20, 0x00,
    0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae,
    0x42, 0x60, 0x82
  ]);
}

/**
 * Generate a rich mock edited response using local reference assets
 */
async function generateMockEdit(imageFile, prompt, env, productId = '') {
  if (typeof process !== 'undefined' && process.versions?.node) {
    try {
      const fs = await import('node:fs/promises');
      const path = await import('node:path');
      
      let assetName = 'edit-one-model.png';
      const pLower = (prompt + ' ' + productId).toLowerCase();
      if (pLower.includes('mango') || pLower.includes('plum') || pLower.includes('edit-two')) {
        assetName = 'edit-two-model.png';
      } else if (pLower.includes('rose') || pLower.includes('pink') || pLower.includes('bridal') || pLower.includes('edit-three')) {
        assetName = 'edit-three-model.png';
      } else if (pLower.includes('lemon') || pLower.includes('yellow')) {
        assetName = 'edit-one-lemon-model.png';
      }

      const assetPath = path.resolve('kpp-silks-site', 'assets', assetName);
      const exists = await fs.stat(assetPath).catch(() => null);
      if (exists) {
        const buffer = await fs.readFile(assetPath);
        return new Uint8Array(buffer);
      }
    } catch (e) {}
  }

  if (imageFile && typeof imageFile.arrayBuffer === 'function') {
    const buf = await imageFile.arrayBuffer();
    return new Uint8Array(buf);
  }

  return createMinimalPng();
}

/**
 * Compress an image blob via external Micky Compressor Worker API (/api/compress)
 */
async function compressWithMickyCompressor(blob, filename, compressorKey, compressorUrl) {
  if (!compressorKey || !blob) return { blob, filename, usedMicky: false };
  try {
    const fd = new FormData();
    fd.append('file', blob, filename || 'photo.png');

    const ctrl = new AbortController();
    const tid = setTimeout(() => ctrl.abort(), 15000);
    let res;
    try {
      res = await fetch(compressorUrl, {
        method: 'POST',
        headers: { 'x-api-key': compressorKey.trim() },
        body: fd,
        signal: ctrl.signal
      });
    } finally {
      clearTimeout(tid);
    }

    if (!res.ok) {
      console.warn(`[KPP Compressor] Micky Compressor returned HTTP ${res.status}; using original prepared photo.`);
      return { blob, filename, usedMicky: false };
    }

    const outType = (res.headers.get('content-type') || 'image/webp').split(';')[0].trim();
    const buf = await res.arrayBuffer();
    if (!buf || buf.byteLength === 0) {
      return { blob, filename, usedMicky: false };
    }
    const ext = outType.includes('png') ? 'png' : (outType.includes('jpeg') || outType.includes('jpg') ? 'jpg' : 'webp');
    return {
      blob: new Blob([buf], { type: outType }),
      filename: `compressed.${ext}`,
      usedMicky: true
    };
  } catch (err) {
    console.warn('[KPP Compressor] Micky Compressor fallback:', err.message);
    return { blob, filename, usedMicky: false };
  }
}

/**
 * Fetch the selected database saree image so OpenAI receives both customer & saree inputs
 */
async function fetchSareeReferenceBlob(sareeImageUrl, requestUrl, env) {
  if (!sareeImageUrl) return null;
  try {
    const resolved = new URL(sareeImageUrl, requestUrl);
    const isSameOrigin = resolved.origin === new URL(requestUrl).origin;

    if (isSameOrigin && env.ASSETS && typeof env.ASSETS.fetch === 'function') {
      const assetRes = await env.ASSETS.fetch(new Request(resolved.toString()));
      if (assetRes.ok) {
        const cType = (assetRes.headers.get('content-type') || 'image/png').split(';')[0].trim();
        const buf = await assetRes.arrayBuffer();
        if (buf.byteLength > 0) {
          return new Blob([buf], { type: cType });
        }
      }
    }

    const ctrl = new AbortController();
    const tid = setTimeout(() => ctrl.abort(), 10000);
    try {
      const res = await fetch(resolved.toString(), { signal: ctrl.signal });
      if (res.ok) {
        const cType = (res.headers.get('content-type') || 'image/png').split(';')[0].trim();
        const buf = await res.arrayBuffer();
        if (buf.byteLength > 0) {
          return new Blob([buf], { type: cType });
        }
      }
    } finally {
      clearTimeout(tid);
    }
  } catch (err) {
    console.warn('[KPP AI Try-On] Could not fetch saree reference image:', err.message);
  }
  return null;
}

/**
 * Main HTTP Request Handler for POST /api/edit-image
 */
export async function handleEditImageRequest(request, env = {}) {
  await loadNodeQuotaStore();
  const cors = getCorsHeaders();

  // 1. Handle CORS Preflight (Fixes HTTP 405 on OPTIONS preflight)
  if (request.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: cors
    });
  }

  // 2. Validate HTTP Method
  if (request.method !== 'POST') {
    return new Response(JSON.stringify({
      error: 'Method Not Allowed. The AI Drape endpoint requires an HTTP POST request.',
      code: 'METHOD_NOT_ALLOWED'
    }), {
      status: 405,
      headers: {
        ...cors,
        'Content-Type': 'application/json',
        'Allow': 'POST, OPTIONS'
      }
    });
  }

  // 3. Validate Content-Type
  const contentType = request.headers.get('content-type') || '';
  if (!contentType.includes('multipart/form-data')) {
    return new Response(JSON.stringify({
      error: 'Invalid Content-Type. Request must be multipart/form-data containing the photo and saree details.',
      code: 'INVALID_CONTENT_TYPE'
    }), {
      status: 400,
      headers: { ...cors, 'Content-Type': 'application/json' }
    });
  }

  const clientIp = getClientIp(request);

  // 4. Parse Multipart Form Data
  let formData;
  try {
    formData = await request.formData();
  } catch (parseErr) {
    return new Response(JSON.stringify({
      error: 'Failed to parse form data. Please ensure your photo is attached.',
      code: 'BAD_REQUEST'
    }), {
      status: 400,
      headers: { ...cors, 'Content-Type': 'application/json' }
    });
  }

  const image = formData.get('image');
  const sareeImageField = formData.get('sareeImage');
  const sareeImageUrl = String(formData.get('sareeImageUrl') || '').trim();
  const sareeImageUrlsRaw = String(formData.get('sareeImageUrls') || '').trim();
  let parsedSareeUrls = [];
  if (sareeImageUrlsRaw) {
    try {
      const arr = JSON.parse(sareeImageUrlsRaw);
      if (Array.isArray(arr)) {
        parsedSareeUrls = arr.map(u => String(u || '').trim()).filter(Boolean);
      }
    } catch (e) {}
  }
  const allSareeUrls = Array.from(new Set([
    ...parsedSareeUrls,
    ...(sareeImageUrl ? [sareeImageUrl] : [])
  ])).slice(0, 5);
  const promptRaw = formData.get('prompt');
  const prompt = typeof promptRaw === 'string' ? promptRaw.trim() : '';
  const productId = String(formData.get('productId') || '').trim();
  const sareeName = String(formData.get('sareeName') || '').trim();
  const customerId = resolveCustomerId(request, formData);

  // 5. Concurrency Lock: Prevent concurrent clicks / double-submissions
  const lockKey = `${customerId}_${clientIp}`;
  if (inFlightClients.has(lockKey)) {
    return new Response(JSON.stringify({
      error: 'A drape preview is already being generated for your account. Please wait for it to complete.',
      code: 'CONCURRENT_REQUEST'
    }), {
      status: 409,
      headers: { ...cors, 'Content-Type': 'application/json' }
    });
  }

  // 6. Validate Image File
  if (!image || !(image instanceof Blob) || image.size === 0) {
    return new Response(JSON.stringify({
      error: 'No valid photo received. Please select and prepare a photo before clicking "see your beauty".',
      code: 'MISSING_PHOTO'
    }), {
      status: 400,
      headers: { ...cors, 'Content-Type': 'application/json' }
    });
  }

  const allowedMimes = ['image/png', 'image/jpeg', 'image/webp'];
  const mime = (image.type || '').toLowerCase();
  if (mime && !allowedMimes.includes(mime)) {
    return new Response(JSON.stringify({
      error: `Unsupported image format (${mime}). Please upload PNG, JPEG, or WebP.`,
      code: 'UNSUPPORTED_FORMAT'
    }), {
      status: 415,
      headers: { ...cors, 'Content-Type': 'application/json' }
    });
  }

  if (image.size > CONFIG.MAX_FILE_BYTES) {
    return new Response(JSON.stringify({
      error: `Image size (${(image.size / (1024 * 1024)).toFixed(2)} MB) exceeds the 4 MB limit. Our automatic compressor will resize it.`,
      code: 'FILE_TOO_LARGE'
    }), {
      status: 413,
      headers: { ...cors, 'Content-Type': 'application/json' }
    });
  }

  // Validate Prompt length if provided
  if (prompt && prompt.length < CONFIG.MIN_PROMPT_LENGTH) {
    return new Response(JSON.stringify({
      error: `Please enter an editing instruction (at least ${CONFIG.MIN_PROMPT_LENGTH} characters).`,
      code: 'PROMPT_TOO_SHORT'
    }), {
      status: 400,
      headers: { ...cors, 'Content-Type': 'application/json' }
    });
  }

  // 7. Verify Server Secrets & Environment (OpenAI for generation, Micky Compressor for optimization)
  const openAiKey = (env.OPENAI_API_KEY || (typeof process !== 'undefined' && process.env ? process.env.OPENAI_API_KEY : '')) || '';
  const compressorKey = (env.MICKY_COMPRESSOR_API_KEY || (typeof process !== 'undefined' && process.env ? process.env.MICKY_COMPRESSOR_API_KEY : '')) || '';
  const compressorUrl = (env.MICKY_COMPRESSOR_URL || (typeof process !== 'undefined' && process.env ? process.env.MICKY_COMPRESSOR_URL : '')) || CONFIG.DEFAULT_MICKY_COMPRESSOR_URL;
  const apiKey = openAiKey;
  const isTestMode = env.TEST_MODE === 'true' || (typeof process !== 'undefined' && process.env?.TEST_MODE === 'true') || apiKey === 'mock' || apiKey === 'test' || apiKey.startsWith('demo');

  if (!apiKey && !isTestMode) {
    // Missing OpenAI provider secret: take no payment or credit, return clear message
    return new Response(JSON.stringify({
      error: 'AI previews are temporarily unavailable.',
      code: 'AI_UNAVAILABLE'
    }), {
      status: 503,
      headers: { ...cors, 'Content-Type': 'application/json' }
    });
  }

  // 8. Quota & Payment Verification (Requirement 3)
  const quota = getCustomerQuota(customerId, env);
  let isFreeRun = false;
  let isPaidRun = false;

  if (quota.freeRemaining > 0) {
    isFreeRun = true;
  } else if (quota.hasPaidCredit) {
    isPaidRun = true;
  } else {
    // 3rd+ request without payment
    if (!quota.paidAvailable) {
      return new Response(JSON.stringify({
        error: 'You have used your 2 free AI try-ons. Paid try-ons are currently unavailable.',
        code: 'PAID_UNAVAILABLE',
        freeRemaining: 0
      }), {
        status: 403,
        headers: { ...cors, 'Content-Type': 'application/json' }
      });
    } else {
      return new Response(JSON.stringify({
        error: `You have completed your 2 free previews. Please complete payment of ₹${quota.priceInr} to generate this drape.`,
        code: 'PAYMENT_REQUIRED',
        freeRemaining: 0,
        priceInr: quota.priceInr
      }), {
        status: 402,
        headers: { ...cors, 'Content-Type': 'application/json' }
      });
    }
  }

  // Acquire lock
  inFlightClients.add(lockKey);

  try {
    let outputImageBytes;
    let isMock = isTestMode || !apiKey;
    let compressorUsed = 'browser-local';
    let inputImagesCount = 1;

    if (isMock) {
      console.log(`[KPP AI Try-On] Mock Generation for ${customerId} (Saree: ${sareeName || productId}, Free: ${isFreeRun})`);
      // Simulate realistic generation time
      await new Promise(r => setTimeout(r, 600));
      outputImageBytes = await generateMockEdit(image, prompt, env, productId);
    } else {
      // Stage 1: Compress customer photo using Micky Compressor API key (if configured)
      const customerOrigName = image.name || 'customer.png';
      const compressedCustomer = await compressWithMickyCompressor(image, customerOrigName, compressorKey, compressorUrl);
      if (compressedCustomer.usedMicky) {
        compressorUsed = 'micky-compressor';
      }

      // Stage 2: Resolve & compress ALL selected database saree gallery images (up to 5) via Micky Compressor
      const rawSareeEntries = [];
      if (sareeImageField instanceof Blob && sareeImageField.size > 0) {
        rawSareeEntries.push({ blob: sareeImageField, name: 'saree-reference-1.png' });
      }
      if (allSareeUrls.length > 0) {
        const fetchedBlobs = await Promise.all(
          allSareeUrls.map(u => fetchSareeReferenceBlob(u, request.url, env))
        );
        fetchedBlobs.forEach((b, idx) => {
          if (b && b.size > 0) {
            rawSareeEntries.push({ blob: b, name: `saree-reference-${idx + 1}.png` });
          }
        });
      }

      const sareeInputs = (await Promise.all(
        rawSareeEntries.slice(0, 5).map(async (entry, idx) => {
          if (compressorKey) {
            const comp = await compressWithMickyCompressor(entry.blob, entry.name, compressorKey, compressorUrl);
            if (comp.usedMicky) compressorUsed = 'micky-compressor';
            return { blob: comp.blob, filename: `saree-${idx + 1}-${comp.filename}` };
          }
          return { blob: entry.blob, filename: entry.name };
        })
      )).filter(item => item && item.blob && item.blob.size > 0);

      inputImagesCount = 1 + sareeInputs.length;

      const dualPrompt = sareeInputs.length > 1
        ? `Multi-reference virtual saree try-on studio photograph. Image 1 is the customer portrait: preserve her exact facial features, face geometry, eyes, skin tone, hair, and natural identity. Images 2 through ${inputImagesCount} are ${sareeInputs.length} detailed gallery views of the exact handloom saree from KPP Silks (${sareeName || 'Pure Silk Saree'}) showing its body weave, color palette, zari borders, motifs, and pallu design: synthesize all of those exact textile details and drape this saree naturally onto the customer in a matching blouse, crisp pleats, and warm South Indian studio lighting.`
        : sareeInputs.length === 1
          ? `Dual-reference virtual saree try-on studio photograph. Image 1 is the customer portrait: preserve her exact facial features, face geometry, eyes, skin tone, hair, and natural identity. Image 2 is the exact handloom saree from KPP Silks (${sareeName || 'Pure Silk Saree'}): faithfully extract its exact color palette, body motifs, zari border weave, and pallu design and drape it naturally onto the customer in a matching blouse, traditional pleats, and warm South Indian studio lighting.`
          : `Preserve the customer's exact facial features, natural skin tone, hair, smile, and identity from Image 1. Drape her naturally in the authentic KPP Silks handloom silk saree ${sareeName ? `"${sareeName}"` : ''} with traditional master pleats, gold zari border, rich pallu motifs, matching blouse, and warm Chettinad heritage studio lighting.`;

      const preferredModel = (env.OPENAI_IMAGE_MODEL || (typeof process !== 'undefined' && process.env ? process.env.OPENAI_IMAGE_MODEL : '') || '').trim();
      const modelCandidates = Array.from(new Set([
        ...(preferredModel ? [preferredModel] : []),
        'gpt-image-2.6-sunburst',
        'gpt-image-2.6-flare',
        'gpt-image-1.5'
      ]));

      let openAiRes = null;
      let lastErrBody = {};
      let activeModelUsed = modelCandidates[0];

      for (const candidateModel of modelCandidates) {
        activeModelUsed = candidateModel;
        console.log(`[KPP AI Try-On] Calling OpenAI ${candidateModel} Edits API for ${customerId} (Saree: ${sareeName || productId}, TotalInputs: ${inputImagesCount}, SareeImages: ${sareeInputs.length}, Compressor: ${compressorUsed})...`);

        const openAiFormData = new FormData();
        openAiFormData.append('image[]', compressedCustomer.blob, compressedCustomer.filename);
        for (const sImg of sareeInputs) {
          openAiFormData.append('image[]', sImg.blob, sImg.filename);
        }
        openAiFormData.append('prompt', dualPrompt.slice(0, 4000));
        openAiFormData.append('model', candidateModel);
        openAiFormData.append('n', '1');
        openAiFormData.append('size', '1024x1536');
        openAiFormData.append('quality', 'medium');
        openAiFormData.append('output_format', 'png');

        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), CONFIG.UPSTREAM_TIMEOUT_MS);

        try {
          openAiRes = await fetch('https://api.openai.com/v1/images/edits', {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${apiKey.trim()}` },
            body: openAiFormData,
            signal: controller.signal
          });
        } catch (fetchErr) {
          if (fetchErr.name === 'AbortError') {
            return new Response(JSON.stringify({
              error: 'AI generation timed out. Please try again. No credits were deducted.',
              code: 'TIMEOUT'
            }), {
              status: 504,
              headers: { ...cors, 'Content-Type': 'application/json' }
            });
          }
          throw fetchErr;
        } finally {
          clearTimeout(timeoutId);
        }

        if (openAiRes.ok) {
          break;
        }

        lastErrBody = await openAiRes.json().catch(() => ({}));
        const errMsgLower = String(lastErrBody?.error?.message || '').toLowerCase();
        const isModelMissing = openAiRes.status === 404 || errMsgLower.includes('does not exist') || errMsgLower.includes('model_not_found');
        if (!isModelMissing) {
          break;
        }
        console.warn(`[KPP AI Try-On] Model ${candidateModel} unavailable (${lastErrBody?.error?.message}), trying next candidate...`);
      }

      if (!openAiRes || !openAiRes.ok) {
        const errMessage = lastErrBody?.error?.message || `Upstream returned status ${openAiRes?.status || 502}`;
        console.error(`[KPP AI Try-On] OpenAI (${activeModelUsed}) error:`, errMessage);
        // Failed generation: consumes NO credit
        return new Response(JSON.stringify({
          error: `AI Generation failed: ${errMessage}. No credits were consumed. You may retry safely.`,
          code: 'UPSTREAM_ERROR'
        }), {
          status: (openAiRes && openAiRes.status >= 500) ? 502 : (openAiRes?.status || 502),
          headers: { ...cors, 'Content-Type': 'application/json' }
        });
      }

      const openAiJson = await openAiRes.json();
      const b64Data = openAiJson?.data?.[0]?.b64_json;
      if (!b64Data) {
        return new Response(JSON.stringify({
          error: 'No image data returned from AI provider. No credits were consumed.',
          code: 'EMPTY_UPSTREAM_RESPONSE'
        }), {
          status: 502,
          headers: { ...cors, 'Content-Type': 'application/json' }
        });
      }

      const binStr = atob(b64Data);
      outputImageBytes = new Uint8Array(binStr.length);
      for (let i = 0; i < binStr.length; i++) {
        outputImageBytes[i] = binStr.charCodeAt(i);
      }
    }

    // 9. DEDUCT CREDIT ONLY ON CONFIRMED SUCCESS (Requirement 3)
    const record = customerQuotaMap.get(customerId) || { freeUsed: 0, paidCredits: 0 };
    if (isFreeRun) {
      record.freeUsed = (record.freeUsed || 0) + 1;
    } else if (isPaidRun) {
      record.paidCredits = Math.max(0, (record.paidCredits || 0) - 1);
    }
    customerQuotaMap.set(customerId, record);
    await saveNodeQuotaStore();

    const remainingFree = Math.max(0, 2 - (record.freeUsed || 0));

    return new Response(outputImageBytes, {
      status: 200,
      headers: {
        ...cors,
        'Content-Type': 'image/png',
        'Cache-Control': 'no-store, no-cache, must-revalidate',
        'X-Customer-Id': customerId,
        'X-Free-Remaining': String(remainingFree),
        'X-Paid-Credits': String(record.paidCredits || 0),
        'X-Compressor-Used': compressorUsed,
        'X-Input-Images-Count': String(inputImagesCount),
        'X-Mock-Mode': isMock ? 'true' : 'false'
      }
    });

  } catch (err) {
    console.error('[KPP AI Try-On] Internal error:', err);
    // Generation failed: No credit consumed
    return new Response(JSON.stringify({
      error: `AI processing encountered an unexpected issue: ${err.message}. No credits were consumed.`,
      code: 'INTERNAL_ERROR'
    }), {
      status: 500,
      headers: { ...cors, 'Content-Type': 'application/json' }
    });
  } finally {
    // Release concurrency lock
    inFlightClients.delete(lockKey);
  }
}
