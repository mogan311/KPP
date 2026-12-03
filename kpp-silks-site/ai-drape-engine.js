/**
 * KPP Silks - Dedicated AI Saree Drape Engine (Dual-Input Multimodal Architecture)
 * 
 * Architecture per Master Stylist Blueprint:
 * - Input 1: Customer Face Photo (Local browser compression, 100% private)
 * - Input 2: Database Saree (Selected KPP handloom weave, border, pallu, gold zari)
 * - Fixed Master Prompt: Multi-Step Haute Couture Stylist Blueprint
 * 
 * Rules:
 * - NO cheap 2D oval face sticker cutouts.
 * - All generative image synthesis is powered by dedicated multimodal AI (Gemini / Server API).
 * - Private API keys remain secure on the server.
 */

(function(window) {
  'use strict';

  // ---------------------------------------------------------------------
  // 1. The Fixed Master Prompt for the Dedicated AI Model
  // ---------------------------------------------------------------------
  window.KPP_AI_FIXED_PROMPT = `You are a world-class Indian haute couture fashion photographer and AI stylist for KPP Silks.
Task: Synthesize an ultra-photorealistic, 4K studio portrait of the subject in Input 1 (Customer Face) gracefully draped in the authentic handloom silk saree shown in Input 2 (Saree from Database).

Step 1: Analyzing the Subject (Customer Face)
- Retain exact facial features, skin tone, hair, natural expression, eye gaze, and soft smile.
- Seamlessly blend her jawline, neck, and hairline into the traditional styling without any cutouts, seams, or harsh borders.
- Preserve traditional accessories (gold choker, jhumkas, and temple bangles) ensuring they integrate authentically with the attire.

Step 2: Understanding the Saree Blueprint (from Database)
- Dissect the selected saree: identify the base body fabric, secondary border/pallu color, and gold zari motifs.
- For example, if the saree is off-white and royal blue: synthesize the body in textured off-white/cream mulberry silk, the pallu in rich dark royal blue with heavy gold zari temple borders, and small gold buttis across the body.
- Design a perfectly matching tailored silk blouse that respects the saree's traditional pallu and border contrast.

Step 3: Constructing the Visual Bridge (The Drape Generation)
- Drape the new silk saree with natural weight, realistic folds, creases, and flowing pleats over the shoulder and arm.
- Match ambient studio lighting to the historical Chettinad warm indoor architectural backdrop with soft golden rim lighting on cheekbones.
- Apply natural film-like texture so the fabric and skin seamlessly harmonize into a single, cohesive, breathtaking editorial photograph.`;

  // ---------------------------------------------------------------------
  // 2. Dual-Input Drape Synthesis Client
  // ---------------------------------------------------------------------
  async function generateAiDrape(customerPhotoBlob, selectedSaree, customerId) {
    if (!customerPhotoBlob || !selectedSaree) {
      throw new Error('Both Customer Photo (Input 1) and Database Saree (Input 2) are required.');
    }

    const formData = new FormData();
    formData.append('image', customerPhotoBlob, 'customer-face.png');
    formData.append('productId', selectedSaree.id || '');
    formData.append('sareeName', selectedSaree.name || 'Handloom Silk Saree');
    formData.append('customerId', customerId || 'guest');
    formData.append('prompt', window.KPP_AI_FIXED_PROMPT);

    const res = await fetch('/api/edit-image', {
      method: 'POST',
      headers: {
        'X-Customer-Id': customerId || 'guest'
      },
      body: formData
    });

    if (!res.ok) {
      const errJson = await res.json().catch(() => ({}));
      const error = new Error(errJson.error || `AI generation failed (HTTP ${res.status})`);
      error.status = res.status;
      error.code = errJson.code;
      throw error;
    }

    const blob = await res.blob();
    return URL.createObjectURL(blob);
  }

  window.KPPAiDrapeEngine = {
    generateDrape: generateAiDrape,
    getFixedPrompt: () => window.KPP_AI_FIXED_PROMPT
  };

})(window);
