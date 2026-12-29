/**
 * Official YouTube Playables SDK (ytgame) Integration Layer
 * Handles lifecycle, audio sync, pause/resume, cloud saves, scores,
 * interstitial ads, and rewarded video ads with safe local fallback.
 */

const STORAGE_KEY = 'astro_drift_zero_g_save_v1';

class YouTubeSDKBridge {
  constructor() {
    this.yt = typeof window !== 'undefined' ? window.ytgame : null;
    this.inPlayables = Boolean(this.yt && this.yt.IN_PLAYABLES_ENV);
    this.sdkVersion = this.yt?.SDK_VERSION || 'local-dev';
    this.firstFrameSent = false;
    this.gameReadySent = false;
    this.lastInterstitialAt = 0;
    this.interstitialCooldownMs = 45000; // Respect player experience
    this.levelsCompletedSinceAd = 0;
    this.adInProgress = false;

    this._onPauseCbs = [];
    this._onResumeCbs = [];
    this._onAudioChangeCbs = [];

    this._bindSystemEvents();
  }

  _bindSystemEvents() {
    if (!this.yt?.system) return;

    try {
      this.yt.system.onAudioEnabledChange?.((isAudioEnabled) => {
        this._onAudioChangeCbs.forEach((cb) => cb(Boolean(isAudioEnabled)));
      });
      this.yt.system.onPause?.(() => {
        this._onPauseCbs.forEach((cb) => cb());
      });
      this.yt.system.onResume?.(() => {
        this._onResumeCbs.forEach((cb) => cb());
      });
    } catch (err) {
      console.warn('[YT-SDK] Error binding system events:', err);
    }
  }

  onPause(cb) {
    this._onPauseCbs.push(cb);
  }

  onResume(cb) {
    this._onResumeCbs.push(cb);
  }

  onAudioChange(cb) {
    this._onAudioChangeCbs.push(cb);
  }

  isAudioEnabled() {
    if (this.yt?.system?.isAudioEnabled) {
      try {
        return Boolean(this.yt.system.isAudioEnabled());
      } catch {
        return true;
      }
    }
    return true;
  }

  /**
   * Fetch user locale strictly via YouTube Playables SDK.
   * Defaults to 'en' (English) as required by YouTube Playables i18n certification.
   */
  async getLanguage() {
    if (this.yt?.system?.getLanguage) {
      try {
        const lang = await this.yt.system.getLanguage();
        if (typeof lang === 'string' && lang.trim().length > 0) {
          return lang.trim();
        }
      } catch (err) {
        console.warn('[YT-SDK] getLanguage failed, defaulting to en:', err);
      }
    }
    return 'en';
  }

  signalFirstFrameReady() {
    if (this.firstFrameSent) return;
    this.firstFrameSent = true;
    try {
      this.yt?.game?.firstFrameReady?.();
    } catch (err) {
      console.warn('[YT-SDK] firstFrameReady error:', err);
    }
  }

  signalGameReady() {
    if (this.gameReadySent) return;
    this.gameReadySent = true;
    try {
      this.yt?.game?.gameReady?.();
    } catch (err) {
      console.warn('[YT-SDK] gameReady error:', err);
    }
  }

  async loadProgress() {
    const fallback = { unlockedLevel: 0, stars: {}, totalScore: 0 };

    if (this.inPlayables && this.yt?.game?.loadData) {
      try {
        const raw = await this.yt.game.loadData();
        if (raw && typeof raw === 'string' && raw.trim().length > 0) {
          return { ...fallback, ...JSON.parse(raw) };
        }
      } catch (err) {
        console.warn('[YT-SDK] loadData failed, using fallback:', err);
      }
    }

    try {
      const local = localStorage.getItem(STORAGE_KEY);
      if (local) return { ...fallback, ...JSON.parse(local) };
    } catch {
      // Ignore storage access errors in restricted iframes
    }
    return fallback;
  }

  async saveProgress(data) {
    const serialized = JSON.stringify(data);

    try {
      localStorage.setItem(STORAGE_KEY, serialized);
    } catch {
      // Ignore localStorage failures in sandboxed frames
    }

    if (this.inPlayables && this.yt?.game?.saveData) {
      try {
        await this.yt.game.saveData(serialized);
      } catch (err) {
        console.warn('[YT-SDK] saveData failed:', err);
      }
    }
  }

  async sendScore(value) {
    const scoreInt = Math.max(0, Math.floor(value));
    if (!scoreInt) return;

    if (this.yt?.engagement?.sendScore) {
      try {
        await this.yt.engagement.sendScore({ value: scoreInt });
      } catch (err) {
        console.warn('[YT-SDK] sendScore failed:', err);
      }
    }
  }

  /**
   * Request an Interstitial Ad on natural gameplay transitions (e.g. between levels).
   * Follows YouTube Playables guidelines: never show too early, never grant rewards,
   * and always resolve gracefully even if no ad is filled.
   */
  async maybeShowInterstitial(levelIndex) {
    this.levelsCompletedSinceAd += 1;
    const now = Date.now();

    // Do not show interstitial on the very first 2 levels to protect retention
    if (levelIndex < 2) return false;
    if (this.levelsCompletedSinceAd < 2) return false;
    if (now - this.lastInterstitialAt < this.interstitialCooldownMs) return false;

    this.levelsCompletedSinceAd = 0;
    this.lastInterstitialAt = now;
    return this.requestInterstitialAd();
  }

  async requestInterstitialAd() {
    if (this.adInProgress) return false;
    this.adInProgress = true;
    this._onPauseCbs.forEach((cb) => cb());

    try {
      if (this.inPlayables && this.yt?.ads?.requestInterstitialAd) {
        await this.yt.ads.requestInterstitialAd();
        return true;
      }
      // Outside YouTube Playables: run quick non-blocking local preview
      await this._simulateLocalAd({
        title: 'Anuncio Intersticial',
        desc: 'Transición entre sectores (ytgame.ads.requestInterstitialAd).',
        durationMs: 1800,
        allowCancel: false,
      });
      return true;
    } catch (err) {
      console.warn('[YT-SDK] Interstitial ad unavailable:', err);
      return false;
    } finally {
      this.adInProgress = false;
      this._onResumeCbs.forEach((cb) => cb());
    }
  }

  /**
   * Request a Rewarded Video Ad with a readable, non-PII rewardId.
   * Returns Promise<boolean>: true ONLY if the user completed the ad.
   */
  async requestRewardedAd(rewardId) {
    if (this.adInProgress) return false;
    this.adInProgress = true;
    this._onPauseCbs.forEach((cb) => cb());

    try {
      if (this.inPlayables && this.yt?.ads?.requestRewardedAd) {
        const earned = await this.yt.ads.requestRewardedAd(rewardId);
        return Boolean(earned);
      }

      // Local sandbox simulation so developers can test both reward & cancel paths
      return await this._simulateLocalAd({
        title: 'Vídeo Recompensado',
        desc: `Recompensa: "${rewardId}" (ytgame.ads.requestRewardedAd).`,
        durationMs: 2500,
        allowCancel: true,
      });
    } catch (err) {
      console.warn('[YT-SDK] Rewarded ad failed:', err);
      return false;
    } finally {
      this.adInProgress = false;
      this._onResumeCbs.forEach((cb) => cb());
    }
  }

  _simulateLocalAd({ title, desc, durationMs, allowCancel }) {
    return new Promise((resolve) => {
      const overlay = document.getElementById('screen-ad-sim');
      const titleEl = document.getElementById('ad-sim-title');
      const descEl = document.getElementById('ad-sim-desc');
      const fillEl = document.getElementById('ad-sim-fill');
      const timerEl = document.getElementById('ad-sim-timer');
      const cancelBtn = document.getElementById('btn-ad-cancel');

      if (!overlay) {
        resolve(true);
        return;
      }

      titleEl.textContent = title;
      descEl.textContent = desc;
      fillEl.style.width = '0%';
      overlay.classList.remove('hidden');
      cancelBtn.classList.toggle('hidden', !allowCancel);

      const start = performance.now();
      let settled = false;
      let rafId = 0;

      const finish = (rewarded) => {
        if (settled) return;
        settled = true;
        cancelAnimationFrame(rafId);
        cancelBtn.removeEventListener('click', onCancel);
        overlay.classList.add('hidden');
        resolve(rewarded);
      };

      const onCancel = () => finish(false);
      if (allowCancel) cancelBtn.addEventListener('click', onCancel);

      const tick = (now) => {
        if (settled) return;
        const elapsed = now - start;
        const pct = Math.min(1, elapsed / durationMs);
        fillEl.style.width = `${(pct * 100).toFixed(1)}%`;
        const rem = Math.max(0, Math.ceil((durationMs - elapsed) / 1000));
        timerEl.textContent = rem > 0 ? `${rem}s` : '¡Completado!';
        if (pct >= 1) {
          finish(true);
        } else {
          rafId = requestAnimationFrame(tick);
        }
      };

      rafId = requestAnimationFrame(tick);
    });
  }
}

export const ytSDK = new YouTubeSDKBridge();
