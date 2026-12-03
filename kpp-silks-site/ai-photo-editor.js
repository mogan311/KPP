/**
 * KPP Silks - Wishlist-Based AI Saree Try-On Frontend Engine
 * 
 * Implements:
 * 1. Single Try-On section titled exactly "Upload & Edit Your Saree Drape with AI"
 * 2. Customer journey guide: "♡ Save a saree → Upload your photo → Choose one saved saree → See your beauty."
 * 3. Wishlist integration: Empty state with "Browse sarees", dynamic cards on like/unlike, real-time sync.
 * 4. Local photo compression (1600px / 80% WebP/PNG) with 0 network calls on pick, immediate preview, replace, remove, same-file reselection.
 * 5. Primary button enabled ONLY when both inputs are ready, labeled exactly "see your beauty".
 * 6. Two free successful generations per customer, then INR-configured paid try-on via Razorpay/test mode.
 * 7. Server verification, concurrency locking, zero credit deduction on failed generation, safe retry without second charge.
 * 8. Downloadable high-resolution result.
 */

(function(window) {
  'use strict';

  class KppWishlistTryonEngine {
    constructor() {
      this.currentFile = null;
      this.currentPreviewUrl = null;
      this.compressedResult = null;
      this.selectedWishlistSaree = null;
      this.isProcessing = false;
      this.quota = {
        freeRemaining: 2,
        freeUsed: 0,
        paidCredits: 0,
        hasPaidCredit: false,
        priceInr: 49,
        paidAvailable: true
      };

      this.initElements();
      this.bindEvents();
      this.loadCustomerQuota();
      this.syncWishlistShelf();
    }

    initElements() {
      // Photo picker elements
      this.dropZone = document.getElementById('kppAiDropZone');
      this.fileInput = document.getElementById('kppAiFileInput');
      this.cameraInput = document.getElementById('kppAiCameraInput');
      this.btnBrowse = document.getElementById('kppBtnBrowsePhoto');
      this.btnCamera = document.getElementById('kppBtnCameraPhoto');
      this.btnCameraAlt = document.getElementById('kppBtnCameraPhotoAlt');
      this.btnReplace = document.getElementById('kppBtnReplacePhoto');
      this.btnRemove = document.getElementById('kppBtnRemovePhoto');
      this.photoActionsBar = document.getElementById('kppPhotoActionsBar');
      this.sourcePreviewWrap = document.getElementById('kppSourcePreviewWrap');
      this.sourcePreviewImg = document.getElementById('kppSourcePreviewImg');
      this.sourcePlaceholder = document.getElementById('kppSourcePlaceholder');
      this.compressionMetricsBadge = document.getElementById('kppCompressionMetricsBadge');

      // 3-Step Stepper elements
      this.stepPill1 = document.getElementById('kppStepPill1');
      this.stepPill2 = document.getElementById('kppStepPill2');
      this.stepPill3 = document.getElementById('kppStepPill3');

      // Wishlist shelf elements
      this.emptyWishlist = document.getElementById('kppTryonEmptyWishlist');
      this.wishlistShelf = document.getElementById('kppTryonWishlistShelf');
      this.wishlistGrid = document.getElementById('kppWishlistSareeGrid');
      this.wishlistCountTag = document.getElementById('kppWishlistCountTag');
      this.boutiqueFallbackGrid = document.getElementById('kppBoutiqueFallbackGrid');
      this.selectedSareePill = document.getElementById('kppSelectedSareePill');
      this.selectedSareeThumb = document.getElementById('kppSelectedSareeThumb');
      this.selectedSareeName = document.getElementById('kppSelectedSareeName');
      this.selectedSareePrice = document.getElementById('kppSelectedSareePrice');

      // Quota & Action
      this.quotaBadgeText = document.getElementById('kppQuotaBadgeText');
      this.btnSeeBeauty = document.getElementById('kppBtnSeeBeauty');
      this.requirementsHint = document.getElementById('kppTryonRequirementsHint');
      this.statusBox = document.getElementById('kppAiStatusBox');
      this.statusText = document.getElementById('kppAiStatusText');
      this.spinner = document.getElementById('kppAiSpinner');

      // Results (In-Place inside Card 1 "Your Portrait Photo")
      this.leftCardTitle = document.getElementById('kppLeftCardTitle');
      this.inlineResultBar = document.getElementById('kppInlineResultBar');
      this.resultImg = document.getElementById('kppTryonResultImg');
      this.btnDownloadResult = document.getElementById('kppBtnDownloadResult');
      this.btnBuyDrapedSaree = document.getElementById('kppBtnBuyDrapedSaree');
      this.btnTryAnotherSaree = document.getElementById('kppBtnTryAnotherSaree');
      this.btnToggleCompare = document.getElementById('kppBtnToggleCompare');
      this.btnChangePhoto = document.getElementById('kppBtnChangePhoto');
      this.currentResultUrl = null;
    }

    bindEvents() {
      // 1. File Picker & Mobile Camera Triggers
      const openPicker = (e) => {
        if (e) {
          e.preventDefault();
          e.stopPropagation();
        }
        if (this.fileInput) {
          // Reset value so selecting the exact same file fires the change event
          this.fileInput.value = '';
          this.fileInput.click();
        }
      };

      const openCamera = async (e) => {
        if (e) {
          e.preventDefault();
          e.stopPropagation();
        }
        // Desktop & modern mobile browsers: use live webcam capture modal if getUserMedia is available
        if (navigator.mediaDevices && typeof navigator.mediaDevices.getUserMedia === 'function') {
          try {
            await this.openLiveWebcamModal(openPicker);
            return;
          } catch (camErr) {
            console.warn('[KPP Try-On] Live webcam unavailable, falling back to device camera/file picker:', camErr.message);
          }
        }
        if (this.cameraInput) {
          this.cameraInput.value = '';
          this.cameraInput.click();
        } else {
          openPicker(e);
        }
      };

      if (this.btnBrowse) this.btnBrowse.addEventListener('click', openPicker);
      if (this.btnReplace) this.btnReplace.addEventListener('click', openPicker);
      if (this.btnCamera) this.btnCamera.addEventListener('click', openCamera);
      if (this.btnCameraAlt) this.btnCameraAlt.addEventListener('click', openCamera);

      if (this.dropZone) {
        this.dropZone.addEventListener('click', (e) => {
          if (this.currentFile) return;
          if (
            e.target === this.fileInput ||
            e.target === this.cameraInput ||
            (e.target.closest && e.target.closest('#kppBtnCameraPhoto'))
          ) {
            return;
          }
          openPicker(e);
        });
      }

      // 2. File & Camera Change Listeners
      if (this.fileInput) {
        this.fileInput.addEventListener('change', (e) => {
          const files = e.target.files;
          if (files && files.length > 0) {
            this.handleSelectedFile(files[0]);
          }
        });
      }

      if (this.cameraInput) {
        this.cameraInput.addEventListener('change', (e) => {
          const files = e.target.files;
          if (files && files.length > 0) {
            this.handleSelectedFile(files[0]);
          }
        });
      }

      // 3. Drag and Drop Support
      if (this.dropZone) {
        ['dragenter', 'dragover'].forEach(name => {
          this.dropZone.addEventListener(name, (e) => {
            e.preventDefault();
            e.stopPropagation();
            this.dropZone.style.borderColor = 'var(--wine)';
            this.dropZone.style.background = '#f7efe9';
          }, false);
        });

        ['dragleave', 'drop'].forEach(name => {
          this.dropZone.addEventListener(name, (e) => {
            e.preventDefault();
            e.stopPropagation();
            this.dropZone.style.borderColor = '#decbbe';
            this.dropZone.style.background = '#fdfbf9';
          }, false);
        });

        this.dropZone.addEventListener('drop', (e) => {
          const dt = e.dataTransfer;
          if (dt && dt.files && dt.files.length > 0) {
            this.handleSelectedFile(dt.files[0]);
          }
        });
      }

      // 4. Remove Photo Trigger
      if (this.btnRemove) {
        this.btnRemove.addEventListener('click', (e) => {
          e.preventDefault();
          this.clearPhoto();
        });
      }

      // 5. Primary Action Button: "see your beauty"
      if (this.btnSeeBeauty) {
        this.btnSeeBeauty.addEventListener('click', (e) => {
          e.preventDefault();
          this.handleSeeYourBeautyClick();
        });
      }

      // 6. Buy Draped Saree Button
      if (this.btnBuyDrapedSaree) {
        this.btnBuyDrapedSaree.addEventListener('click', () => {
          if (this.selectedWishlistSaree) {
            if (window.openKPPBuyNow) {
              window.openKPPBuyNow(this.selectedWishlistSaree.id);
            } else {
              window.location.href = `checkout.html?id=${encodeURIComponent(this.selectedWishlistSaree.id)}`;
            }
          }
        });
      }

      // 7. Try Another Saree & Change Photo Buttons
      if (this.btnTryAnotherSaree) {
        this.btnTryAnotherSaree.addEventListener('click', () => {
          const target = document.getElementById('kppWishlistSareeGrid') || this.wishlistShelf || this.emptyWishlist;
          if (target) {
            target.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }
        });
      }

      if (this.btnChangePhoto) {
        this.btnChangePhoto.addEventListener('click', openPicker);
      }

      if (this.btnToggleCompare) {
        this.btnToggleCompare.addEventListener('click', () => {
          if (!this.sourcePreviewWrap) return;
          const showingOrig = this.sourcePreviewWrap.classList.toggle('showing-original');
          this.btnToggleCompare.innerHTML = showingOrig ? '&#10024; View Draped Look' : '&#128065; View Original';
        });
      }

      // 8. Real-Time Wishlist Sync Listeners
      window.addEventListener('kpp:wishlist-updated', () => {
        this.syncWishlistShelf();
      });

      window.addEventListener('storage', (e) => {
        if (e.key && e.key.includes('wishlist')) {
          this.syncWishlistShelf();
        }
      });

      window.addEventListener('kpp:customer-updated', () => {
        this.loadCustomerQuota();
        this.syncWishlistShelf();
      });

      window.addEventListener('load', () => {
        this.syncWishlistShelf();
      });
    }

    getCustomerId() {
      if (window.KPPCustomer && typeof window.KPPCustomer.getActive === 'function') {
        const c = window.KPPCustomer.getActive();
        if (c && c.phone) return c.phone.replace(/\D/g, '').slice(-10);
      }
      try {
        const raw = localStorage.getItem('kpp-active-customer');
        if (raw) {
          const c = JSON.parse(raw);
          if (c && c.phone) return c.phone.replace(/\D/g, '').slice(-10);
        }
      } catch (e) {}
      // Guest session ID
      let guestId = sessionStorage.getItem('kpp_guest_session_id');
      if (!guestId) {
        guestId = 'guest_' + Math.random().toString(36).slice(2, 10);
        sessionStorage.setItem('kpp_guest_session_id', guestId);
      }
      return guestId;
    }

    async loadCustomerQuota() {
      const customerId = this.getCustomerId();
      try {
        const res = await fetch(`/api/tryon-quota?customer=${encodeURIComponent(customerId)}`);
        if (res.ok) {
          const data = await res.json();
          this.quota = Object.assign(this.quota, data);
          this.renderQuotaBadge();
        }
      } catch (e) {
        console.warn('[KPP Try-On] Could not fetch quota:', e.message);
      }
    }

    renderQuotaBadge() {
      if (!this.quotaBadgeText) return;
      if (this.quota.freeRemaining > 0) {
        this.quotaBadgeText.textContent = `${this.quota.freeRemaining} free ${this.quota.freeRemaining === 1 ? 'preview' : 'previews'} remaining`;
        this.quotaBadgeText.style.color = 'var(--wine)';
      } else if (this.quota.hasPaidCredit) {
        this.quotaBadgeText.textContent = `1 paid preview ready`;
        this.quotaBadgeText.style.color = '#2e7d32';
      } else if (this.quota.paidAvailable) {
        this.quotaBadgeText.textContent = `0 free previews remaining (₹${this.quota.priceInr} per try-on)`;
        this.quotaBadgeText.style.color = '#8c6328';
      } else {
        this.quotaBadgeText.textContent = `0 free previews remaining (Paid try-ons unavailable)`;
        this.quotaBadgeText.style.color = 'var(--muted)';
      }
    }

    syncWishlistShelf() {
      const wishIds = window.KPP_STORE ? window.KPP_STORE.wishlist() : [];
      const allProducts = window.KPP_GET_PRODUCTS ? window.KPP_GET_PRODUCTS() : (window.KPP_PRODUCTS || []);
      const wishProducts = allProducts.filter(p => wishIds.includes(p.id));

      if (this.wishlistCountTag) {
        this.wishlistCountTag.textContent = `${wishProducts.length} saved`;
      }

      if (wishProducts.length === 0) {
        // Empty wishlist state (Requirement 2)
        if (this.emptyWishlist) this.emptyWishlist.style.display = 'block';
        if (this.wishlistShelf) this.wishlistShelf.style.display = 'none';
        this.renderBoutiqueFallbackGrid(allProducts);

        // If no saree is selected yet, optionally select the first boutique saree for convenience
        if (!this.selectedWishlistSaree && allProducts.length > 0) {
          this.selectWishlistSaree(allProducts[0]);
        }
      } else {
        // Populated wishlist state (Requirement 2)
        if (this.emptyWishlist) this.emptyWishlist.style.display = 'none';
        if (this.wishlistShelf) this.wishlistShelf.style.display = 'block';
        this.renderWishlistGrid(wishProducts);

        // If previously selected saree was un-wishlisted, clear selection
        if (this.selectedWishlistSaree && !wishIds.includes(this.selectedWishlistSaree.id)) {
          this.selectedWishlistSaree = null;
          if (this.selectedSareePill) this.selectedSareePill.style.display = 'none';
        }

        // If no saree is selected yet, select the first one by default
        if (!this.selectedWishlistSaree && wishProducts.length > 0) {
          this.selectWishlistSaree(wishProducts[0]);
        }
      }

      this.updateButtonState();
    }

    renderBoutiqueFallbackGrid(allProducts) {
      if (!this.boutiqueFallbackGrid) return;
      this.boutiqueFallbackGrid.innerHTML = '';
      const sampleList = (allProducts && allProducts.length > 0) ? allProducts.slice(0, 6) : [];

      sampleList.forEach(p => {
        const isSelected = this.selectedWishlistSaree && this.selectedWishlistSaree.id === p.id;
        const card = document.createElement('div');
        card.className = `kpp-wish-card ${isSelected ? 'is-selected' : ''}`;
        card.style.cssText = `
          border: 1.5px solid ${isSelected ? 'var(--gold)' : '#decbbe'};
          background: ${isSelected ? '#fffdfa' : '#fff'};
          border-radius: 6px;
          padding: 6px;
          cursor: pointer;
          transition: all 0.2s ease;
          position: relative;
          box-shadow: ${isSelected ? '0 4px 12px rgba(183,138,77,0.2)' : 'none'};
        `;

        const price = Number(p.price_inr || p.price || 4400).toLocaleString('en-IN');
        const imgUrl = p.image || 'assets/edit-one-fabric.png';

        card.innerHTML = `
          <div style="width:100%;aspect-ratio:3/4;border-radius:4px;overflow:hidden;background:#f5f0eb;position:relative">
            <img src="${imgUrl}" alt="${p.name}" style="width:100%;height:100%;object-fit:cover">
            ${isSelected ? '<span style="position:absolute;top:4px;right:4px;background:var(--gold);color:#fff;border-radius:50%;width:18px;height:18px;display:flex;align-items:center;justify-content:center;font-size:10px;font-weight:700">✓</span>' : ''}
          </div>
          <div style="margin-top:4px">
            <div style="font-family:\'Playfair Display\',serif;font-size:11px;font-weight:700;color:var(--wine);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${p.name}</div>
            <div style="font-size:11px;font-weight:700;color:#111">₹${price}</div>
          </div>
        `;

        card.addEventListener('click', () => {
          this.selectWishlistSaree(p);
        });

        this.boutiqueFallbackGrid.appendChild(card);
      });
    }

    renderWishlistGrid(products) {
      if (!this.wishlistGrid) return;
      this.wishlistGrid.innerHTML = '';

      products.forEach(p => {
        const isSelected = this.selectedWishlistSaree && this.selectedWishlistSaree.id === p.id;
        const card = document.createElement('div');
        card.className = `kpp-wish-card ${isSelected ? 'is-selected' : ''}`;
        card.style.cssText = `
          border: 2px solid ${isSelected ? 'var(--gold)' : 'var(--border)'};
          background: ${isSelected ? '#fffdfa' : '#fff'};
          border-radius: 8px;
          padding: 8px;
          cursor: pointer;
          transition: all 0.2s ease;
          position: relative;
          box-shadow: ${isSelected ? '0 4px 12px rgba(183,138,77,0.2)' : 'none'};
        `;

        const price = Number(p.price_inr || p.price || 4400).toLocaleString('en-IN');
        const imgUrl = p.image || 'assets/edit-one-fabric.png';

        card.innerHTML = `
          <div style="width:100%;aspect-ratio:3/4;border-radius:4px;overflow:hidden;background:#f5f0eb;position:relative">
            <img src="${imgUrl}" alt="${p.name}" style="width:100%;height:100%;object-fit:cover">
            ${isSelected ? '<span style="position:absolute;top:4px;right:4px;background:var(--gold);color:#fff;border-radius:50%;width:18px;height:18px;display:flex;align-items:center;justify-content:center;font-size:10px;font-weight:700">✓</span>' : ''}
          </div>
          <div style="margin-top:6px">
            <div style="font-family:'Playfair Display',serif;font-size:12px;font-weight:700;color:var(--wine);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${p.name}</div>
            <div style="font-size:11.5px;font-weight:700;color:#111">₹${price}</div>
          </div>
        `;

        card.addEventListener('click', () => {
          this.selectWishlistSaree(p);
        });

        this.wishlistGrid.appendChild(card);
      });
    }

    selectWishlistSaree(saree) {
      this.selectedWishlistSaree = saree;

      const wishIds = window.KPP_STORE ? window.KPP_STORE.wishlist() : [];
      const allProducts = window.KPP_GET_PRODUCTS ? window.KPP_GET_PRODUCTS() : (window.KPP_PRODUCTS || []);
      const wishProducts = allProducts.filter(p => wishIds.includes(p.id));

      // Update selection visuals on active shelf (wishlist or boutique fallback)
      if (wishProducts.length > 0 && this.wishlistGrid) {
        this.renderWishlistGrid(wishProducts);
      } else if (this.boutiqueFallbackGrid) {
        this.renderBoutiqueFallbackGrid(allProducts);
      }

      // Update selected saree pill
      if (this.selectedSareePill) {
        this.selectedSareePill.style.display = 'flex';
        if (this.selectedSareeThumb) this.selectedSareeThumb.src = saree.image || 'assets/edit-one-fabric.png';
        if (this.selectedSareeName) this.selectedSareeName.textContent = saree.name;
        if (this.selectedSareePrice) {
          const price = Number(saree.price_inr || saree.price || 4400).toLocaleString('en-IN');
          this.selectedSareePrice.textContent = `₹${price}`;
        }
      }

      this.updateButtonState();
    }

    async openLiveWebcamModal(fallbackPickerFn) {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 1600 } },
        audio: false
      });

      const existing = document.getElementById('kppWebcamOverlay');
      if (existing) existing.remove();

      const overlay = document.createElement('div');
      overlay.id = 'kppWebcamOverlay';
      overlay.style.cssText = 'position:fixed;inset:0;z-index:100001;background:rgba(16,9,7,0.88);backdrop-filter:blur(8px);display:flex;align-items:center;justify-content:center;padding:16px;';
      overlay.innerHTML = `
        <div style="background:#fff;border:1.5px solid #dfb87c;border-radius:14px;max-width:460px;width:100%;padding:20px;box-shadow:0 24px 60px rgba(0,0,0,0.5);text-align:center;position:relative">
          <button type="button" id="kppWebcamCloseBtn" aria-label="Close camera" style="position:absolute;top:12px;right:14px;border:none;background:none;font-size:24px;line-height:1;color:#6b635f;cursor:pointer">&times;</button>
          <div style="font-size:11px;font-weight:700;letter-spacing:0.1em;text-transform:uppercase;color:#8c6328;margin-bottom:4px">KPP Virtual Fitting</div>
          <h3 style="font-family:'Playfair Display',Georgia,serif;color:#541e29;margin:0 0 12px;font-size:20px">Take Your Portrait Photo</h3>
          <div style="background:#1c110e;border-radius:10px;overflow:hidden;aspect-ratio:3/4;max-height:420px;margin:0 auto 14px;display:flex;align-items:center;justify-content:center">
            <video id="kppWebcamStream" autoplay playsinline muted style="width:100%;height:100%;object-fit:cover;transform:scaleX(-1)"></video>
          </div>
          <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap">
            <button type="button" id="kppWebcamCaptureBtn" class="btn btn-primary" style="padding:11px 22px;font-size:13px;cursor:pointer">&#128248; Capture Photo</button>
            <button type="button" id="kppWebcamFallbackBtn" class="btn btn-outline" style="padding:11px 16px;font-size:12.5px;cursor:pointer">Browse File Instead</button>
          </div>
        </div>
      `;
      document.body.appendChild(overlay);

      const video = overlay.querySelector('#kppWebcamStream');
      video.srcObject = stream;

      const cleanup = () => {
        try {
          stream.getTracks().forEach(t => t.stop());
        } catch (err) {}
        overlay.remove();
      };

      overlay.querySelector('#kppWebcamCloseBtn').addEventListener('click', cleanup);
      overlay.addEventListener('click', (ev) => {
        if (ev.target === overlay) cleanup();
      });
      overlay.querySelector('#kppWebcamFallbackBtn').addEventListener('click', () => {
        cleanup();
        if (typeof fallbackPickerFn === 'function') fallbackPickerFn();
      });
      overlay.querySelector('#kppWebcamCaptureBtn').addEventListener('click', () => {
        const w = video.videoWidth || 720;
        const h = video.videoHeight || 960;
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        // Mirror horizontally to match natural front-camera preview
        ctx.translate(w, 0);
        ctx.scale(-1, 1);
        ctx.drawImage(video, 0, 0, w, h);
        canvas.toBlob((blob) => {
          cleanup();
          if (blob) {
            const capturedFile = new File([blob], `kpp-selfie-${Date.now()}.png`, { type: 'image/png' });
            this.handleSelectedFile(capturedFile);
          }
        }, 'image/png');
      });
    }

    async handleSelectedFile(file) {
      if (!file) return;

      if (!file.type.startsWith('image/')) {
        this.showStatus('Please select an image file (JPEG, PNG, or WebP).', 'error');
        return;
      }

      if (file.size === 0) {
        this.showStatus('The selected file is empty (0 bytes). Please choose a valid portrait photo.', 'error');
        return;
      }

      this.resetInPlaceResult();
      this.currentFile = file;

      // Immediate local preview (0 network bytes, Requirement 4 & 5)
      if (this.currentPreviewUrl) {
        URL.revokeObjectURL(this.currentPreviewUrl);
      }
      this.currentPreviewUrl = URL.createObjectURL(file);
      if (this.sourcePreviewWrap) {
        this.sourcePreviewWrap.classList.add('has-photo');
      }
      if (this.sourcePreviewImg) {
        this.sourcePreviewImg.src = this.currentPreviewUrl;
        this.sourcePreviewImg.style.display = 'block';
      }
      if (this.sourcePlaceholder) this.sourcePlaceholder.style.display = 'none';
      if (this.photoActionsBar) this.photoActionsBar.style.display = 'flex';

      // Perform local client-side compression (1600px / 80% WebP/PNG)
      if (window.KPP_ImageCompressor) {
        try {
          if (this.compressionMetricsBadge) {
            this.compressionMetricsBadge.style.display = 'block';
            this.compressionMetricsBadge.textContent = 'Optimizing photo locally in browser...';
          }
          const compressed = await window.KPP_ImageCompressor.compress(file, {
            preset: 'standard',
            longestEdge: 1600,
            maxDimension: 1600,
            quality: 0.80,
            format: 'image/webp'
          });
          this.compressedResult = compressed.file || compressed.blob || file;

          const origMb = (file.size / (1024 * 1024)).toFixed(2);
          const compBytes = compressed.compressedSize || (compressed.blob ? compressed.blob.size : file.size);
          const compKb = Math.max(1, Math.round(compBytes / 1024));
          if (this.compressionMetricsBadge) {
            this.compressionMetricsBadge.textContent = `✓ Prepared Locally: ${compressed.width}×${compressed.height} px · ${compKb} KB (from ${origMb} MB) · 100% Private`;
          }
        } catch (compErr) {
          console.warn('[KPP Try-On] Local compression notice:', compErr.message);
          this.compressedResult = file;
          if (this.compressionMetricsBadge) {
            this.compressionMetricsBadge.style.display = 'block';
            this.compressionMetricsBadge.textContent = `Photo ready: ${(file.size / 1024).toFixed(0)} KB`;
          }
        }
      } else {
        this.compressedResult = file;
      }

      this.updateButtonState();
    }

    resetInPlaceResult() {
      if (this.currentResultUrl) {
        URL.revokeObjectURL(this.currentResultUrl);
        this.currentResultUrl = null;
      }
      if (this.sourcePreviewWrap) {
        this.sourcePreviewWrap.classList.remove('has-result', 'is-revealing', 'showing-original', 'is-synthesizing');
      }
      if (this.resultImg) {
        this.resultImg.src = '';
        this.resultImg.style.display = 'none';
      }
      if (this.inlineResultBar) {
        this.inlineResultBar.classList.remove('is-visible');
      }
      if (this.btnToggleCompare) {
        this.btnToggleCompare.innerHTML = '&#128065; View Original';
      }
      if (this.leftCardTitle) {
        this.leftCardTitle.textContent = '1. Your Portrait Photo';
      }
    }

    clearPhoto() {
      this.resetInPlaceResult();
      this.currentFile = null;
      this.compressedResult = null;
      if (this.currentPreviewUrl) {
        URL.revokeObjectURL(this.currentPreviewUrl);
        this.currentPreviewUrl = null;
      }
      if (this.fileInput) this.fileInput.value = '';
      if (this.cameraInput) this.cameraInput.value = '';
      if (this.sourcePreviewWrap) {
        this.sourcePreviewWrap.classList.remove('has-photo');
      }
      if (this.sourcePreviewImg) {
        this.sourcePreviewImg.src = '';
        this.sourcePreviewImg.style.display = 'none';
      }
      if (this.sourcePlaceholder) this.sourcePlaceholder.style.display = 'flex';
      if (this.photoActionsBar) this.photoActionsBar.style.display = 'none';
      if (this.compressionMetricsBadge) this.compressionMetricsBadge.style.display = 'none';

      this.updateButtonState();
    }

    updateButtonState() {
      if (!this.btnSeeBeauty) return;

      const hasPhoto = !!this.currentFile;
      const hasSaree = !!this.selectedWishlistSaree;
      const isReady = hasPhoto && hasSaree && !this.isProcessing;

      this.btnSeeBeauty.disabled = !isReady;

      this.updateStepper(hasPhoto, hasSaree);

      if (this.requirementsHint) {
        if (!hasPhoto && !hasSaree) {
          this.requirementsHint.textContent = 'Upload your photo and select a saree to continue';
          this.requirementsHint.style.color = '#8c6328';
        } else if (!hasPhoto) {
          this.requirementsHint.textContent = 'Please upload or capture your portrait photo to continue';
          this.requirementsHint.style.color = '#8c6328';
        } else if (!hasSaree) {
          this.requirementsHint.textContent = 'Please choose a saree from the collection above';
          this.requirementsHint.style.color = '#8c6328';
        } else {
          this.requirementsHint.textContent = '✨ Ready to drape! Tap "Create my drape preview" to see your beauty.';
          this.requirementsHint.style.color = '#2e7d32';
        }
      }
    }

    updateStepper(hasPhoto, hasSaree, isFinished = false) {
      if (this.stepPill1) {
        this.stepPill1.classList.toggle('is-complete', hasPhoto);
        this.stepPill1.classList.toggle('is-active', !hasPhoto);
      }
      if (this.stepPill2) {
        this.stepPill2.classList.toggle('is-complete', hasSaree);
        this.stepPill2.classList.toggle('is-active', hasPhoto && !hasSaree);
      }
      if (this.stepPill3) {
        this.stepPill3.classList.toggle('is-complete', isFinished);
        this.stepPill3.classList.toggle('is-active', hasPhoto && hasSaree && !isFinished);
      }
    }

    showStatus(msg, type = 'info') {
      if (!this.statusBox || !this.statusText) return;
      this.statusBox.style.display = 'block';
      this.statusText.textContent = msg;

      if (type === 'error') {
        this.statusBox.style.background = '#fdf3f2';
        this.statusText.style.color = '#c0392b';
        if (this.spinner) this.spinner.style.display = 'none';
      } else if (type === 'loading') {
        this.statusBox.style.background = '#fbf5f0';
        this.statusText.style.color = 'var(--wine)';
        if (this.spinner) this.spinner.style.display = 'inline-block';
      } else {
        this.statusBox.style.background = '#eef8ee';
        this.statusText.style.color = '#2e7d32';
        if (this.spinner) this.spinner.style.display = 'none';
      }
    }

    hideStatus() {
      if (this.statusBox) this.statusBox.style.display = 'none';
    }

    async handleSeeYourBeautyClick() {
      if (this.isProcessing) return;

      const customerId = this.getCustomerId();
      // Refresh quota first
      await this.loadCustomerQuota();

      // Check if payment is needed (Requirement 3: 3rd+ request requires payment)
      if (this.quota.freeRemaining <= 0 && !this.quota.hasPaidCredit) {
        if (!this.quota.paidAvailable) {
          this.showStatus('You have used your 2 free AI try-ons. Paid try-ons are currently unavailable.', 'error');
          return;
        }

        // Prompt for payment of configured INR price
        const proceedWithPayment = await this.promptTryonPayment(this.quota.priceInr);
        if (!proceedWithPayment) {
          this.showStatus('Payment was cancelled. Your photo and saree selection are preserved.', 'info');
          return;
        }
      }

      // Execute AI Drape Generation
      await this.executeTryonGeneration();
    }

    async promptTryonPayment(priceInr) {
      const customerId = this.getCustomerId();

      // If Razorpay SDK is loaded on page and key configured
      if (window.Razorpay && window.KPP_RAZORPAY_KEY && !window.KPP_RAZORPAY_KEY.includes('PLACEHOLDER')) {
        return new Promise((resolve) => {
          const rzp = new window.Razorpay({
            key: window.KPP_RAZORPAY_KEY,
            amount: Math.round(priceInr * 100),
            currency: 'INR',
            name: 'KPP Silks',
            description: 'AI Saree Drape Virtual Preview',
            image: 'assets/kpp-logo.png',
            prefill: {
              contact: customerId.length === 10 ? customerId : ''
            },
            theme: { color: '#541e29' },
            modal: {
              ondismiss: () => resolve(false)
            },
            handler: async (response) => {
              // Verify payment on server
              const verifyRes = await fetch('/api/verify-tryon-payment', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  customerId,
                  paymentId: response.razorpay_payment_id || `pay_${Date.now()}`
                })
              }).catch(() => null);

              if (verifyRes && verifyRes.ok) {
                this.quota.hasPaidCredit = true;
                this.renderQuotaBadge();
                resolve(true);
              } else {
                resolve(false);
              }
            }
          });
          rzp.open();
        });
      }

      // Test Mode Payment Dialog (for development / sandbox testing)
      return new Promise((resolve) => {
        const confirmPay = window.confirm(
          `KPP Silks Virtual Fitting Room\n\n` +
          `You have used your 2 free AI try-on previews.\n` +
          `Generate this high-resolution drape for ₹${priceInr}?\n\n` +
          `[OK] Complete Payment (Test Mode / Instant Credit)\n` +
          `[Cancel] Keep photo and saree without payment`
        );

        if (!confirmPay) {
          resolve(false);
          return;
        }

        // Simulated payment in test mode
        const testPaymentId = `pay_test_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
        fetch('/api/verify-tryon-payment', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ customerId, paymentId: testPaymentId })
        }).then(res => res.json()).then(data => {
          if (data.success) {
            this.quota.hasPaidCredit = true;
            this.renderQuotaBadge();
            resolve(true);
          } else {
            resolve(false);
          }
        }).catch(() => resolve(false));
      });
    }

    async executeTryonGeneration() {
      if (!this.currentFile || !this.selectedWishlistSaree) return;

      this.isProcessing = true;
      this.updateButtonState();
      this.showStatus('Synthesizing your authentic saree drape... Please hold on.', 'loading');

      if (this.sourcePreviewWrap) {
        this.sourcePreviewWrap.classList.remove('has-result', 'is-revealing', 'showing-original');
        this.sourcePreviewWrap.classList.add('is-synthesizing');
      }
      if (this.inlineResultBar) {
        this.inlineResultBar.classList.remove('is-visible');
      }

      const customerId = this.getCustomerId();
      const sendBlob = this.compressedResult instanceof Blob ? this.compressedResult : this.currentFile;

      const sareeUrls = Array.from(new Set([
        this.selectedWishlistSaree.image,
        ...(Array.isArray(this.selectedWishlistSaree.images) ? this.selectedWishlistSaree.images : []),
        this.selectedWishlistSaree.blouse_image_url
      ].filter(u => typeof u === 'string' && u.trim().length > 0))).slice(0, 5);

      const formData = new FormData();
      const mimeType = (sendBlob.type || '').toLowerCase();
      const defaultExt = mimeType.includes('webp') ? 'webp' : (mimeType.includes('jpeg') || mimeType.includes('jpg') ? 'jpg' : 'png');
      const fileName = sendBlob.name || `portrait.${defaultExt}`;
      formData.append('image', sendBlob, fileName);
      formData.append('productId', this.selectedWishlistSaree.id || '');
      formData.append('sareeName', this.selectedWishlistSaree.name || '');
      formData.append('sareeImageUrl', sareeUrls[0] || this.selectedWishlistSaree.image || '');
      formData.append('sareeImageUrls', JSON.stringify(sareeUrls));
      formData.append('customerId', customerId);
      formData.append('prompt', `Drape me in the authentic ${this.selectedWishlistSaree.name} with traditional master pleats, gold zari border, rich pallu, and warm Chettinad heritage studio lighting.`);

      try {
        const response = await fetch('/api/edit-image', {
          method: 'POST',
          headers: {
            'X-Customer-Id': customerId
          },
          body: formData
        });

        // 1. HTTP 405 Method Not Allowed Handling
        if (response.status === 405) {
          this.showStatus('Routing error: AI Drape service rejected the request method (HTTP 405). Please verify server route.', 'error');
          return;
        }

        // 2. HTTP 503 Missing Secret / Unavailable (Requirement 5)
        if (response.status === 503) {
          const errJson = await response.json().catch(() => ({}));
          this.showStatus(errJson.error || 'AI previews are temporarily unavailable.', 'error');
          return;
        }

        // 3. HTTP 402 Payment Required
        if (response.status === 402) {
          const errJson = await response.json().catch(() => ({}));
          this.showStatus(errJson.error || 'Payment required to generate this drape.', 'error');
          await this.loadCustomerQuota();
          return;
        }

        // 4. Other Server Errors (Failed generation: 0 credits consumed, Requirement 3)
        if (!response.ok) {
          const errJson = await response.json().catch(() => ({}));
          const errMsg = errJson.error || `Server error (HTTP ${response.status}). No credits were consumed. You can retry safely.`;
          this.showStatus(errMsg, 'error');
          return;
        }

        // 5. Successful Response: Read raw image binary
        const imageBlob = await response.blob();
        if (imageBlob.size === 0) {
          this.showStatus('Empty image received. No credits were consumed. Please try again.', 'error');
          return;
        }

        if (this.currentResultUrl) {
          URL.revokeObjectURL(this.currentResultUrl);
        }
        const resultUrl = URL.createObjectURL(imageBlob);
        this.currentResultUrl = resultUrl;

        // Decode generated drape image before starting in-place transition animation
        if (this.resultImg) {
          this.resultImg.style.display = 'block';
          this.resultImg.src = resultUrl;
          try {
            if (typeof this.resultImg.decode === 'function') {
              await this.resultImg.decode();
            }
          } catch (e) {}
        }

        // Trigger smooth fade-out of uploaded portrait + gold reveal of new drape right in Card 1
        if (this.sourcePreviewWrap) {
          this.sourcePreviewWrap.classList.remove('is-synthesizing', 'showing-original');
          void this.sourcePreviewWrap.offsetWidth;
          this.sourcePreviewWrap.classList.add('has-result', 'is-revealing');
        }
        if (this.leftCardTitle) {
          this.leftCardTitle.textContent = '✨ Your Draped Look';
        }
        if (this.inlineResultBar) {
          this.inlineResultBar.classList.add('is-visible');
        }
        if (this.btnToggleCompare) {
          this.btnToggleCompare.innerHTML = '&#128065; View Original';
        }

        // Setup Download Link
        if (this.btnDownloadResult) {
          this.btnDownloadResult.href = resultUrl;
          const slug = (this.selectedWishlistSaree.name || 'Look').replace(/\s+/g, '-');
          this.btnDownloadResult.setAttribute('download', `KPP-Silks-AI-Drape-${slug}.png`);
        }

        this.showStatus('✓ Your draped look is ready! Compare, download, or shop below.', 'success');
        this.updateStepper(true, true, true);

        // Focus smoothly on Card 1 where the new image appeared
        if (this.dropZone) {
          this.dropZone.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }

        // Refresh quota badge from response headers or endpoint
        const remainingHeader = response.headers.get('X-Free-Remaining');
        if (remainingHeader !== null) {
          this.quota.freeRemaining = parseInt(remainingHeader, 10);
          this.quota.hasPaidCredit = (parseInt(response.headers.get('X-Paid-Credits') || '0', 10)) > 0;
          this.renderQuotaBadge();
        } else {
          await this.loadCustomerQuota();
        }

      } catch (networkErr) {
        console.error('[KPP Try-On] Network error:', networkErr);
        // Preserves photo and saree selection after error (Requirement 4)
        this.showStatus('Unable to reach the AI try-on service. Please check your internet connection and try again.', 'error');
      } finally {
        this.isProcessing = false;
        if (this.sourcePreviewWrap) {
          this.sourcePreviewWrap.classList.remove('is-synthesizing');
        }
        this.updateButtonState();
      }
    }
  }

  // Initialize on DOMContentLoaded or immediately
  function initTryon() {
    if (document.getElementById('tryon')) {
      window.KPP_TryonEngine = new KppWishlistTryonEngine();
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initTryon);
  } else {
    initTryon();
  }

})(window);
