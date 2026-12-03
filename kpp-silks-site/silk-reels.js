/**
 * KPP Silks - "Silk, in motion." 3D Curved Arc Saree Reels Engine
 *
 * Replaces the static editorial story grid with an interactive 3D curved arc
 * of five vertical (9:16) saree reels filmed in real weaving & heritage places.
 *
 * HOW TO ADD YOUR OWN SUB-TOPIC VIDEOS:
 * Simply update `videoSrc` (and optional `poster`) inside `DEFAULT_REELS` below,
 * or configure `reels` inside your Admin Site Console / `window.KPP_SITE_CONFIG`.
 */
(function (window, document) {
  'use strict';

  const DEFAULT_REELS = [
    {
      number: '01',
      duration: '0:34',
      fabricType: 'Pure Mulberry Kanchipuram Silk',
      title: 'From Cocoon to Pit Loom',
      location: 'Kilpattu Weaving Cluster, TN',
      subTopic: 'Craft Journey · Cocoon to Loom',
      storyHref: 'stories.html#story1',
      poster: 'assets/story-silk-gathering.png',
      videoSrc: 'assets/kpp-intro-film-16.mp4',
      clipStart: 0
    },
    {
      number: '02',
      duration: '0:28',
      fabricType: 'Tested Silver-Gilt Korvai Zari',
      title: 'Verifying Pure Silk & Zari',
      location: 'Arani Weaver Guild, TN',
      subTopic: 'Quality Assurance · Zero Defects',
      storyHref: 'stories.html#story2',
      poster: 'assets/kpp-hero-temple.jpg',
      videoSrc: 'assets/kpp-intro-film-16.mp4',
      clipStart: 3
    },
    {
      number: '03',
      duration: '0:42',
      fabricType: 'Heirloom Bridal Kanjivaram',
      title: 'Woven with Bridal Blessings',
      location: 'Kanchipuram Temple Courtyard',
      subTopic: 'Heritage · Lifelong Bridal Bond',
      storyHref: 'stories.html#story3',
      poster: 'assets/story-kanchipuram.png',
      videoSrc: 'assets/kpp-intro-film-16.mp4',
      clipStart: 6
    },
    {
      number: '04',
      duration: '0:31',
      fabricType: 'Hand-Dyed Soft Mulberry Silk',
      title: 'Azo-Free Dawn Dyeing',
      location: 'Polur Natural Dye House, TN',
      subTopic: 'Processing · Eco Color Vibrancy',
      storyHref: 'stories.html#story1',
      poster: 'assets/kpp-intro-editorial.png',
      videoSrc: 'assets/kpp-intro-film-16.mp4',
      clipStart: 9
    },
    {
      number: '05',
      duration: '0:38',
      fabricType: 'Three-Shuttle Temple Border Silk',
      title: 'The Festive Heritage Drape',
      location: 'Chettinad Heritage Courtyard',
      subTopic: 'Heirloom · Generational Drapes',
      storyHref: 'stories.html#story3',
      poster: 'assets/kpp-festival-editorial.png',
      videoSrc: 'assets/kpp-intro-film-16.mp4',
      clipStart: 12
    }
  ];

  function escapeHtml(str) {
    return String(str ?? '').replace(/[&<>"']/g, (s) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }[s]));
  }

  function formatTime(seconds) {
    if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
    const total = Math.floor(seconds);
    const mins = Math.floor(total / 60);
    const secs = total % 60;
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
  }

  function resolveReelsData() {
    let customReels = null;
    try {
      if (window.KPP_SITE_CONFIG && Array.isArray(window.KPP_SITE_CONFIG.reels) && window.KPP_SITE_CONFIG.reels.length) {
        customReels = window.KPP_SITE_CONFIG.reels;
      } else {
        const stored = JSON.parse(localStorage.getItem('kpp-site-console-config') || 'null');
        if (stored && Array.isArray(stored.reels) && stored.reels.length) {
          customReels = stored.reels;
        }
      }
    } catch (e) {}

    const base = customReels ? customReels.slice(0, 5) : DEFAULT_REELS;
    return DEFAULT_REELS.map((def, idx) => {
      const override = base[idx] || {};
      const hasCustomVideo = override.videoSrc && override.videoSrc !== def.videoSrc;
      return Object.assign({}, def, override, {
        number: override.number || def.number,
        clipStart: hasCustomVideo ? (override.clipStart || 0) : (override.clipStart ?? def.clipStart)
      });
    });
  }

  class SilkInMotionController {
    constructor() {
      this.section = document.getElementById('journal');
      this.arcContainer = document.getElementById('kppReelsArc');
      this.topicsNav = document.getElementById('kppReelsTopics');
      this.prevBtn = document.getElementById('kppReelPrevBtn');
      this.pauseBtn = document.getElementById('kppReelPauseBtn');
      this.nextBtn = document.getElementById('kppReelNextBtn');

      // Full-screen modal elements
      this.modal = document.getElementById('kppReelFullscreenModal');
      this.modalVideo = document.getElementById('kppFsReelVideo');
      this.modalCloseBtn = document.getElementById('kppFsCloseBtn');
      this.modalMuteBtn = document.getElementById('kppFsMuteBtn');
      this.modalPlayPauseBtn = document.getElementById('kppFsPlayPauseBtn');
      this.modalPrevBtn = document.getElementById('kppFsPrevBtn');
      this.modalNextBtn = document.getElementById('kppFsNextBtn');
      this.modalProgressTrack = document.getElementById('kppFsProgressTrack');
      this.modalProgressFill = document.getElementById('kppFsProgressFill');
      this.modalNumber = document.getElementById('kppFsReelNumber');
      this.modalDuration = document.getElementById('kppFsReelDuration');
      this.modalFabric = document.getElementById('kppFsReelFabric');
      this.modalTitle = document.getElementById('kppFsReelTitle');
      this.modalLocation = document.getElementById('kppFsReelLocation');
      this.modalStoryLink = document.getElementById('kppFsStoryLink');

      if (!this.section || !this.arcContainer) return;

      this.reels = resolveReelsData();
      this.activeIndex = 0;
      this.isManuallyPaused = false;
      this.isVisible = true;
      this.isFullscreenOpen = false;
      this.cardEls = [];
      this.topicBtnEls = [];
      this.rafId = null;

      this.renderTopics();
      this.renderCards();
      this.bindEvents();
      this.setupVisibilityObserver();
      this.updatePositions();
      this.startProgressLoop();
    }

    renderTopics() {
      if (!this.topicsNav) return;
      this.topicsNav.innerHTML = '';
      this.topicBtnEls = [];

      this.reels.forEach((reel, index) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'silk-topic-pill';
        btn.setAttribute('aria-label', `Select reel ${reel.number}: ${reel.title}`);
        btn.innerHTML = `<span class="silk-topic-num">${escapeHtml(reel.number)}</span><span>${escapeHtml(reel.title)}</span>`;
        btn.addEventListener('click', () => {
          this.goTo(index);
        });
        this.topicsNav.appendChild(btn);
        this.topicBtnEls.push(btn);
      });
    }

    renderCards() {
      this.arcContainer.innerHTML = '';
      this.cardEls = [];

      this.reels.forEach((reel, index) => {
        const card = document.createElement('article');
        card.className = 'silk-reel-card';
        card.setAttribute('role', 'button');
        card.setAttribute('tabindex', '0');
        card.setAttribute('aria-label', `Reel ${reel.number}: ${reel.title} in ${reel.location}`);

        card.innerHTML = `
          <div class="silk-reel-media">
            <video
              class="silk-reel-video"
              muted
              playsinline
              preload="metadata"
              poster="${escapeHtml(reel.poster)}"
            >
              <source src="${escapeHtml(reel.videoSrc)}" type="video/mp4">
            </video>
            <div class="silk-reel-scrim"></div>

            <!-- Top Meta Row: Reel Number & Duration -->
            <div class="silk-reel-top">
              <span class="silk-reel-number">REEL ${escapeHtml(reel.number)}</span>
              <span class="silk-reel-duration" data-duration-badge>${escapeHtml(reel.duration)}</span>
            </div>

            <!-- Centre Play Button (visible when card is in centre) -->
            <button type="button" class="silk-reel-play-btn" aria-label="Open reel ${escapeHtml(reel.number)} full screen with sound">
              <span class="silk-reel-play-icon">&#9654;</span>
            </button>

            <!-- Bottom Metadata -->
            <div class="silk-reel-bottom">
              <div class="silk-reel-fabric">${escapeHtml(reel.fabricType)}</div>
              <h3 class="silk-reel-title">${escapeHtml(reel.title)}</h3>
              <div class="silk-reel-location">
                <span aria-hidden="true">&#128205;</span>
                <span>${escapeHtml(reel.location)}</span>
              </div>
            </div>

            <!-- Gold Progress Bar (active on centre reel) -->
            <div class="silk-reel-progress-track">
              <div class="silk-reel-progress-fill"></div>
            </div>
          </div>
        `;

        const video = card.querySelector('video');
        const durationBadge = card.querySelector('[data-duration-badge]');

        video.addEventListener('loadedmetadata', () => {
          if (Number.isFinite(video.duration) && video.duration > 0) {
            // Update duration badge only if distinct video isn't clipped or show full duration
            if (!reel.clipStart) {
              reel.duration = formatTime(video.duration);
              if (durationBadge) durationBadge.textContent = reel.duration;
            }
          }
        });

        video.addEventListener('ended', () => {
          if (index === this.activeIndex && !this.isManuallyPaused && !this.isFullscreenOpen) {
            this.next();
          }
        });

        card.addEventListener('click', (e) => {
          e.stopPropagation();
          if (index === this.activeIndex) {
            this.openFullscreen(index);
          } else {
            this.goTo(index);
          }
        });

        card.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            if (index === this.activeIndex) {
              this.openFullscreen(index);
            } else {
              this.goTo(index);
            }
          }
        });

        this.arcContainer.appendChild(card);
        this.cardEls.push(card);
      });
    }

    bindEvents() {
      if (this.prevBtn) {
        this.prevBtn.addEventListener('click', () => this.prev());
      }
      if (this.nextBtn) {
        this.nextBtn.addEventListener('click', () => this.next());
      }
      if (this.pauseBtn) {
        this.pauseBtn.addEventListener('click', () => this.togglePause());
      }

      // Keyboard navigation on the stage
      this.section.addEventListener('keydown', (e) => {
        if (this.isFullscreenOpen) return;
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          this.prev();
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          this.next();
        }
      });

      // Touch swipe support on mobile
      let touchStartX = 0;
      let touchEndX = 0;
      this.arcContainer.addEventListener('touchstart', (e) => {
        touchStartX = e.changedTouches[0].screenX;
      }, { passive: true });
      this.arcContainer.addEventListener('touchend', (e) => {
        touchEndX = e.changedTouches[0].screenX;
        const delta = touchEndX - touchStartX;
        if (Math.abs(delta) > 42) {
          if (delta > 0) this.prev();
          else this.next();
        }
      }, { passive: true });

      // Full-screen modal controls
      if (this.modalCloseBtn) {
        this.modalCloseBtn.addEventListener('click', () => this.closeFullscreen());
      }
      if (this.modal) {
        this.modal.addEventListener('click', (e) => {
          if (e.target === this.modal || e.target.classList.contains('silk-fs-backdrop')) {
            this.closeFullscreen();
          }
        });
      }
      if (this.modalMuteBtn) {
        this.modalMuteBtn.addEventListener('click', () => {
          if (!this.modalVideo) return;
          this.modalVideo.muted = !this.modalVideo.muted;
          this.updateFullscreenMuteBtn();
        });
      }
      if (this.modalPlayPauseBtn) {
        this.modalPlayPauseBtn.addEventListener('click', () => {
          if (!this.modalVideo) return;
          if (this.modalVideo.paused) {
            this.modalVideo.play().catch(() => {});
          } else {
            this.modalVideo.pause();
          }
          this.updateFullscreenPlayBtn();
        });
      }
      if (this.modalPrevBtn) {
        this.modalPrevBtn.addEventListener('click', () => {
          this.prev();
          this.loadFullscreenReel(this.activeIndex);
        });
      }
      if (this.modalNextBtn) {
        this.modalNextBtn.addEventListener('click', () => {
          this.next();
          this.loadFullscreenReel(this.activeIndex);
        });
      }
      if (this.modalVideo) {
        this.modalVideo.addEventListener('click', () => {
          if (this.modalVideo.paused) {
            this.modalVideo.play().catch(() => {});
          } else {
            this.modalVideo.pause();
          }
          this.updateFullscreenPlayBtn();
        });
        this.modalVideo.addEventListener('timeupdate', () => {
          this.updateFullscreenProgress();
        });
        this.modalVideo.addEventListener('ended', () => {
          this.next();
          this.loadFullscreenReel(this.activeIndex);
        });
      }
      if (this.modalProgressTrack && this.modalVideo) {
        this.modalProgressTrack.addEventListener('click', (e) => {
          if (!Number.isFinite(this.modalVideo.duration) || this.modalVideo.duration <= 0) return;
          const rect = this.modalProgressTrack.getBoundingClientRect();
          const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
          this.modalVideo.currentTime = ratio * this.modalVideo.duration;
        });
      }

      document.addEventListener('keydown', (e) => {
        if (!this.isFullscreenOpen) return;
        if (e.key === 'Escape') {
          this.closeFullscreen();
        } else if (e.key === 'ArrowLeft') {
          this.prev();
          this.loadFullscreenReel(this.activeIndex);
        } else if (e.key === 'ArrowRight') {
          this.next();
          this.loadFullscreenReel(this.activeIndex);
        }
      });
    }

    setupVisibilityObserver() {
      if (!('IntersectionObserver' in window)) return;
      const obs = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          this.isVisible = entry.isIntersecting;
          this.syncActivePlayback();
        });
      }, { threshold: 0.18 });
      obs.observe(this.section);
    }

    getSignedOffset(index) {
      const total = this.reels.length;
      let diff = index - this.activeIndex;
      if (diff > total / 2) diff -= total;
      if (diff < -total / 2) diff += total;
      return diff;
    }

    updatePositions() {
      this.cardEls.forEach((card, index) => {
        const offset = this.getSignedOffset(index);
        card.dataset.offset = String(offset);
        card.classList.toggle('is-center', offset === 0);

        const video = card.querySelector('video');
        if (offset !== 0 && video && !video.paused) {
          video.pause();
        }
      });

      this.topicBtnEls.forEach((btn, index) => {
        btn.classList.toggle('is-active', index === this.activeIndex);
      });

      this.updatePauseControlUI();
      this.syncActivePlayback();
    }

    syncActivePlayback() {
      const activeCard = this.cardEls[this.activeIndex];
      if (!activeCard) return;
      const video = activeCard.querySelector('video');
      if (!video) return;

      const shouldPlay = this.isVisible && !this.isManuallyPaused && !this.isFullscreenOpen;
      activeCard.classList.toggle('is-paused', !shouldPlay);

      if (shouldPlay) {
        const reel = this.reels[this.activeIndex];
        if (video.currentTime === 0 && reel.clipStart > 0 && video.readyState >= 1) {
          try {
            video.currentTime = Math.min(reel.clipStart, Math.max(0, (video.duration || 10) - 2));
          } catch (e) {}
        }
        video.muted = true;
        video.play().catch(() => {});
      } else {
        video.pause();
      }
    }

    startProgressLoop() {
      const tick = () => {
        const activeCard = this.cardEls[this.activeIndex];
        if (activeCard) {
          const video = activeCard.querySelector('video');
          const fill = activeCard.querySelector('.silk-reel-progress-fill');
          if (video && fill) {
            const dur = video.duration;
            if (Number.isFinite(dur) && dur > 0) {
              const pct = Math.min(100, Math.max(0, (video.currentTime / dur) * 100));
              fill.style.width = `${pct.toFixed(2)}%`;
            } else {
              fill.style.width = '0%';
            }
          }
        }
        this.rafId = requestAnimationFrame(tick);
      };
      if (this.rafId) cancelAnimationFrame(this.rafId);
      this.rafId = requestAnimationFrame(tick);
    }

    goTo(index) {
      const total = this.reels.length;
      this.activeIndex = ((index % total) + total) % total;
      this.updatePositions();
    }

    prev() {
      this.goTo(this.activeIndex - 1);
    }

    next() {
      this.goTo(this.activeIndex + 1);
    }

    togglePause() {
      this.isManuallyPaused = !this.isManuallyPaused;
      this.updatePauseControlUI();
      this.syncActivePlayback();
    }

    updatePauseControlUI() {
      if (!this.pauseBtn) return;
      const iconEl = this.pauseBtn.querySelector('[data-pause-icon]');
      const labelEl = this.pauseBtn.querySelector('[data-pause-label]');
      if (this.isManuallyPaused) {
        if (iconEl) iconEl.innerHTML = '&#9654;';
        if (labelEl) labelEl.textContent = 'Play';
        this.pauseBtn.setAttribute('aria-label', 'Play centre reel');
        this.pauseBtn.classList.add('is-paused');
      } else {
        if (iconEl) iconEl.innerHTML = '&#10074;&#10074;';
        if (labelEl) labelEl.textContent = 'Pause';
        this.pauseBtn.setAttribute('aria-label', 'Pause centre reel');
        this.pauseBtn.classList.remove('is-paused');
      }
    }

    openFullscreen(index) {
      if (!this.modal || !this.modalVideo) return;
      this.isFullscreenOpen = true;
      this.syncActivePlayback();
      this.modal.classList.add('is-open');
      this.modal.setAttribute('aria-hidden', 'false');
      document.body.style.overflow = 'hidden';
      this.loadFullscreenReel(index);
    }

    loadFullscreenReel(index) {
      const reel = this.reels[index];
      if (!reel || !this.modalVideo) return;

      if (this.modalNumber) this.modalNumber.textContent = `REEL ${reel.number} / 0${this.reels.length}`;
      if (this.modalDuration) this.modalDuration.textContent = reel.duration;
      if (this.modalFabric) this.modalFabric.textContent = reel.fabricType;
      if (this.modalTitle) this.modalTitle.textContent = reel.title;
      if (this.modalLocation) this.modalLocation.textContent = reel.location;
      if (this.modalStoryLink) this.modalStoryLink.href = reel.storyHref || 'stories.html';
      if (this.modalProgressFill) this.modalProgressFill.style.width = '0%';

      this.modalVideo.poster = reel.poster || '';
      const currentSrc = this.modalVideo.getAttribute('src');
      if (currentSrc !== reel.videoSrc) {
        this.modalVideo.setAttribute('src', reel.videoSrc);
        this.modalVideo.load();
      } else {
        this.modalVideo.currentTime = 0;
      }

      // Open with sound enabled directly from user tap
      this.modalVideo.muted = false;
      this.modalVideo.volume = 1.0;

      const tryPlayWithSound = () => {
        if (reel.clipStart > 0 && this.modalVideo.currentTime < 0.2) {
          try {
            if (Number.isFinite(this.modalVideo.duration) && reel.clipStart < this.modalVideo.duration - 2) {
              this.modalVideo.currentTime = reel.clipStart;
            }
          } catch (e) {}
        }
        const p = this.modalVideo.play();
        if (p && typeof p.catch === 'function') {
          p.catch(() => {
            // Browser autoplay fallback if gesture context was lost
            this.modalVideo.muted = true;
            this.modalVideo.play().catch(() => {});
            this.updateFullscreenMuteBtn();
          });
        }
      };

      if (this.modalVideo.readyState >= 1) {
        tryPlayWithSound();
      } else {
        this.modalVideo.addEventListener('loadedmetadata', tryPlayWithSound, { once: true });
      }

      this.updateFullscreenMuteBtn();
      this.updateFullscreenPlayBtn();
    }

    updateFullscreenMuteBtn() {
      if (!this.modalMuteBtn || !this.modalVideo) return;
      this.modalMuteBtn.innerHTML = this.modalVideo.muted ? '&#128263; Unmute' : '&#128266; Sound On';
    }

    updateFullscreenPlayBtn() {
      if (!this.modalPlayPauseBtn || !this.modalVideo) return;
      this.modalPlayPauseBtn.innerHTML = this.modalVideo.paused ? '&#9654; Play' : '&#10074;&#10074; Pause';
    }

    updateFullscreenProgress() {
      if (!this.modalVideo || !this.modalProgressFill) return;
      const dur = this.modalVideo.duration;
      if (Number.isFinite(dur) && dur > 0) {
        const pct = Math.min(100, Math.max(0, (this.modalVideo.currentTime / dur) * 100));
        this.modalProgressFill.style.width = `${pct.toFixed(2)}%`;
        if (this.modalDuration) {
          this.modalDuration.textContent = `${formatTime(this.modalVideo.currentTime)} / ${formatTime(dur)}`;
        }
      }
    }

    closeFullscreen() {
      if (!this.modal || !this.modalVideo) return;
      this.isFullscreenOpen = false;
      this.modalVideo.pause();
      this.modal.classList.remove('is-open');
      this.modal.setAttribute('aria-hidden', 'true');
      document.body.style.overflow = '';
      this.syncActivePlayback();
    }
  }

  function initSilkReels() {
    window.KPP_SilkReels = new SilkInMotionController();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initSilkReels);
  } else {
    initSilkReels();
  }

  window.addEventListener('kpp:site-config-updated', () => {
    if (window.KPP_SilkReels) {
      window.KPP_SilkReels.reels = resolveReelsData();
      window.KPP_SilkReels.renderTopics();
      window.KPP_SilkReels.renderCards();
      window.KPP_SilkReels.updatePositions();
    }
  });
})(window, document);
