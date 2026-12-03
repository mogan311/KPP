/**
 * KPP Silks - Client-Side Image Compressor Module
 * 
 * High-performance, zero-dependency browser image compression module.
 * - Resizes and compresses images locally using HTML5 Canvas & Web APIs.
 * - Zero network calls during compression; 100% private to the client.
 * - Preserves aspect ratio, never upscales small images.
 * - Configurable presets: Standard (1600px, 80% quality) & High-Detail Saree Weave (2048px, 92% quality).
 * - Measures compression duration and provides byte reduction metrics.
 * - Validates file limits and outputs clean File/Blob objects for upload.
 */

(function(window) {
  'use strict';

  const PRESETS = {
    standard: {
      name: 'Standard Drape',
      maxDimension: 1600,
      quality: 0.80,
      preferredMime: 'image/png', // PNG ensures 100% compatibility with OpenAI Edits API
      fallbackMime: 'image/jpeg',
      description: 'Optimized for fast upload while retaining clear facial and saree drape details.'
    },
    'high-detail': {
      name: 'High-Detail Saree Weave',
      maxDimension: 2048,
      quality: 0.92,
      preferredMime: 'image/png',
      fallbackMime: 'image/png',
      description: 'Preserves intricate zari borders, delicate jacquard motifs, and fabric luster.'
    }
  };

  const MAX_FILE_SIZE_BYTES = 4 * 1024 * 1024; // 4MB (OpenAI Edits API hard limit)

  class ImageCompressor {
    static get PRESETS() {
      return PRESETS;
    }

    /**
     * Check if a MIME type is supported by the browser canvas toDataURL/toBlob
     */
    static isMimeSupported(mime) {
      try {
        const c = document.createElement('canvas');
        c.width = 1;
        c.height = 1;
        return c.toDataURL(mime).indexOf(`data:${mime}`) === 0;
      } catch (e) {
        return false;
      }
    }

    /**
     * Read an image File or Blob into an HTMLImageElement
     */
    static loadImage(fileOrBlob) {
      return new Promise((resolve, reject) => {
        if (!fileOrBlob || !(fileOrBlob instanceof Blob)) {
          return reject(new Error('Invalid image file provided.'));
        }
        const img = new Image();
        const url = URL.createObjectURL(fileOrBlob);
        img.onload = () => {
          URL.revokeObjectURL(url);
          resolve(img);
        };
        img.onerror = () => {
          URL.revokeObjectURL(url);
          reject(new Error('Failed to decode image. Please ensure the file is a valid image (JPEG, PNG, WebP).'));
        };
        img.src = url;
      });
    }

    /**
     * Calculate target dimensions keeping aspect ratio and never enlarging
     */
    static calculateDimensions(origW, origH, maxDim) {
      let w = origW;
      let h = origH;
      const longestEdge = Math.max(w, h);

      if (longestEdge > maxDim) {
        const ratio = maxDim / longestEdge;
        w = Math.round(w * ratio);
        h = Math.round(h * ratio);
      }

      return { width: Math.max(1, w), height: Math.max(1, h), resized: longestEdge > maxDim };
    }

    /**
     * Compress an image file using specified preset and options
     * @param {File|Blob} file - The original user image
     * @param {Object} [options] - Optional overrides: { preset: 'standard'|'high-detail', maxDimension, quality, format }
     * @returns {Promise<Object>} Compression report with blob, file, metrics
     */
    static async compress(file, options = {}) {
      const startTime = performance.now();
      const presetKey = options.preset && PRESETS[options.preset] ? options.preset : 'standard';
      const preset = PRESETS[presetKey];

      const maxDim = options.maxDimension || preset.maxDimension;
      const quality = options.quality !== undefined ? options.quality : preset.quality;
      let outputMime = options.format || preset.preferredMime;

      if (!this.isMimeSupported(outputMime)) {
        outputMime = preset.fallbackMime;
      }

      // Step 1: Decode original image
      const img = await this.loadImage(file);
      const originalWidth = img.naturalWidth || img.width;
      const originalHeight = img.naturalHeight || img.height;
      const originalSize = file.size;

      // Step 2: Compute bounded dimensions
      const { width, height, resized } = this.calculateDimensions(originalWidth, originalHeight, maxDim);

      // Step 3: Draw on canvas with smooth bicubic scaling
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });

      if (!ctx) {
        throw new Error('Canvas 2D context is not available in this browser environment.');
      }

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, width, height);

      // Step 4: Export to Blob
      let blob = await new Promise((resolve) => {
        canvas.toBlob((b) => resolve(b), outputMime, quality);
      });

      // If output blob exceeds 4MB limit, step down resolution or quality gracefully
      if (blob && blob.size > MAX_FILE_SIZE_BYTES) {
        console.warn(`[KPP Compressor] Output (${(blob.size / 1024 / 1024).toFixed(2)} MB) exceeded 4MB limit. Re-compressing with optimized scale...`);
        const scaleDown = Math.sqrt(MAX_FILE_SIZE_BYTES / blob.size) * 0.92;
        const fallbackW = Math.max(300, Math.round(width * scaleDown));
        const fallbackH = Math.max(300, Math.round(height * scaleDown));

        canvas.width = fallbackW;
        canvas.height = fallbackH;
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, fallbackW, fallbackH);

        blob = await new Promise((resolve) => {
          canvas.toBlob((b) => resolve(b), outputMime, Math.min(quality, 0.85));
        });
      }

      if (!blob) {
        throw new Error('Failed to encode image to blob.');
      }

      if (blob.size > MAX_FILE_SIZE_BYTES) {
        throw new Error(`Compressed image is ${(blob.size / (1024 * 1024)).toFixed(1)} MB, which exceeds the 4 MB upload limit. Please select a slightly smaller photo or use Standard Drape preset.`);
      }

      const endTime = performance.now();
      const durationMs = Math.round(endTime - startTime);

      // Determine extension based on mime
      const ext = outputMime === 'image/webp' ? 'webp' : (outputMime === 'image/jpeg' ? 'jpg' : 'png');
      const baseName = (file.name || 'customer-photo').replace(/\.[^/.]+$/, '');
      const compressedFileName = `${baseName}-compressed.${ext}`;

      const compressedFile = new File([blob], compressedFileName, {
        type: outputMime,
        lastModified: Date.now()
      });

      const previewUrl = URL.createObjectURL(blob);
      const reductionBytes = Math.max(0, originalSize - blob.size);
      const reductionPercent = originalSize > 0 ? Math.round((reductionBytes / originalSize) * 100) : 0;

      return {
        success: true,
        blob,
        file: compressedFile,
        previewUrl,
        originalWidth,
        originalHeight,
        width: canvas.width,
        height: canvas.height,
        originalSize,
        compressedSize: blob.size,
        originalSizeFormatted: this.formatBytes(originalSize),
        compressedSizeFormatted: this.formatBytes(blob.size),
        reductionPercent,
        durationMs,
        mimeType: outputMime,
        preset: presetKey,
        presetName: preset.name,
        resized
      };
    }

    /**
     * Human-readable byte formatting helper
     */
    static formatBytes(bytes) {
      if (bytes === 0) return '0 B';
      const k = 1024;
      const sizes = ['B', 'KB', 'MB', 'GB'];
      const i = Math.floor(Math.log(bytes) / Math.log(k));
      return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
    }
  }

  // Export to window
  window.KPP_ImageCompressor = ImageCompressor;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = ImageCompressor;
  }
})(typeof window !== 'undefined' ? window : globalThis);
