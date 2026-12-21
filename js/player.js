/* ==========================================================================
   POCKET-TV 88 — YOUTUBE IFRAME API CONTROLLER & CRT STATIC GLITCH ENGINE
   ========================================================================== */

(function (global) {
  'use strict';

  const YT_ERROR_LABELS = {
    2: 'ERR 02 · INVALID VIDEO ID',
    5: 'ERR 05 · HTML5 PLAYER FAULT',
    100: 'ERR 100 · BROADCAST REMOVED',
    101: 'ERR 101 · EMBED RESTRICTED',
    150: 'ERR 150 · EMBED RESTRICTED'
  };

  /**
   * Renders authentic 60fps CRT RF snow + horizontal-hold sync tear bursts
   * onto #crt-static-canvas whenever switching channels or toggling power.
   */
  class StaticBurstRenderer {
    constructor(canvasEl) {
      this.canvas = canvasEl;
      this.ctx = canvasEl ? canvasEl.getContext('2d', { alpha: false }) : null;
      this.rafId = null;
      this.endTime = 0;
      this.active = false;
    }

    trigger(durationMs = 400) {
      if (!this.canvas || !this.ctx) return;
      this.endTime = performance.now() + durationMs;
      if (this.active) return;

      this.active = true;
      this.canvas.classList.add('active');
      const loop = (now) => {
        if (now >= this.endTime) {
          this.stop();
          return;
        }
        this._drawFrame(now);
        this.rafId = requestAnimationFrame(loop);
      };
      this.rafId = requestAnimationFrame(loop);
    }

    stop() {
      this.active = false;
      if (this.rafId) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
      if (this.canvas) {
        this.canvas.classList.remove('active');
      }
    }

    _drawFrame(now) {
      const w = this.canvas.width;
      const h = this.canvas.height;
      const img = this.ctx.createImageData(w, h);
      const buf = new Uint32Array(img.data.buffer);

      // Fast Xorshift PRNG for crisp analog grain at 60fps
      let seed = ((now * 1000) | 0) ^ 0x5f3759df;
      const len = buf.length;
      for (let i = 0; i < len; i++) {
        seed ^= seed << 13;
        seed ^= seed >>> 17;
        seed ^= seed << 5;
        const v = (seed & 0xff);
        // Subtle monochrome grain with occasional bright spark
        const luma = v > 235 ? 255 : (v * 0.82) | 0;
        buf[i] = (0xff << 24) | (luma << 16) | (luma << 8) | luma;
      }

      this.ctx.putImageData(img, 0, 0);

      // Horizontal-hold sync rolling bar & glitch tears
      const rollY = ((now * 0.55) % (h + 44)) - 22;
      this.ctx.fillStyle = 'rgba(10, 12, 16, 0.72)';
      this.ctx.fillRect(0, rollY, w, 14);
      this.ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
      this.ctx.fillRect(0, rollY + 14, w, 3);

      // Occasional horizontal snow tear streaks
      for (let s = 0; s < 3; s++) {
        const sy = Math.floor(Math.random() * h);
        const sh = 1 + Math.floor(Math.random() * 4);
        this.ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.55)' : 'rgba(0,0,0,0.65)';
        this.ctx.fillRect(0, sy, w, sh);
      }
    }
  }

  /**
   * Manages the official YouTube IFrame Player API lifecycle, Simulated Live
   * Broadcast seeking, volume/mute synchronization, and error recovery.
   */
  class YouTubeBroadcastController {
    constructor(options) {
      this.containerId = options.containerId || 'yt-player';
      this.onSignalChange = options.onSignalChange || (() => {});
      this.onError = options.onError || (() => {});
      this.onVideoTitle = options.onVideoTitle || (() => {});

      this.apiRequested = false;
      this.apiReady = false;
      this.player = null;
      this.playerReady = false;

      this.isPoweredOn = false;
      this.volume = 70;
      this.muted = false;
      this.liveSimEnabled = true;

      this.currentChannel = null;
      this.pendingChannel = null;
      this.needsLiveSeek = false;
      this.loadWatchdog = null;
    }

    ensureApiLoaded() {
      if (this.apiReady) return;
      if (global.YT && typeof global.YT.Player === 'function') {
        this.apiReady = true;
        this._initPlayerIfNeeded();
        return;
      }
      if (this.apiRequested) return;
      this.apiRequested = true;

      const prevCallback = global.onYouTubeIframeAPIReady;
      global.onYouTubeIframeAPIReady = () => {
        if (typeof prevCallback === 'function') {
          try { prevCallback(); } catch (_) {}
        }
        this.apiReady = true;
        this._initPlayerIfNeeded();
      };

      const tag = document.createElement('script');
      tag.src = 'https://www.youtube.com/iframe_api';
      tag.async = true;
      tag.onerror = () => {
        if (this.isPoweredOn) {
          this.onSignalChange('error');
          this.onError('OFFLINE · YOUTUBE API UNREACHABLE');
        }
      };
      const firstScript = document.getElementsByTagName('script')[0];
      if (firstScript && firstScript.parentNode) {
        firstScript.parentNode.insertBefore(tag, firstScript);
      } else {
        document.head.appendChild(tag);
      }
    }

    _initPlayerIfNeeded() {
      if (this.player || !this.apiReady) return;
      const initial = this.pendingChannel || this.currentChannel;
      const isPlaylist = initial && initial.type === 'playlist';

      const playerVars = {
        autoplay: this.isPoweredOn ? 1 : 0,
        controls: 0,
        disablekb: 1,
        fs: 0,
        iv_load_policy: 3,
        modestbranding: 1,
        playsinline: 1,
        rel: 0
      };

      if (global.location && /^https?:/i.test(global.location.protocol)) {
        playerVars.origin = global.location.origin;
      }

      const config = {
        width: '100%',
        height: '100%',
        playerVars,
        events: {
          onReady: (e) => this._handleReady(e),
          onStateChange: (e) => this._handleStateChange(e),
          onError: (e) => this._handleError(e)
        }
      };

      if (initial && !isPlaylist) {
        config.videoId = initial.id;
      }

      try {
        this.player = new global.YT.Player(this.containerId, config);
      } catch (_) {
        this.onSignalChange('error');
        this.onError('PLAYER INIT FAILED');
      }
    }

    _handleReady() {
      this.playerReady = true;
      this.applyAudioState();
      if (this.isPoweredOn && this.pendingChannel) {
        const ch = this.pendingChannel;
        this.pendingChannel = null;
        this.tune(ch);
      } else if (!this.isPoweredOn) {
        this._safeCall('pauseVideo');
      }
    }

    _handleStateChange(event) {
      if (!this.isPoweredOn) return;
      const state = event.data;
      const YTState = global.YT && global.YT.PlayerState ? global.YT.PlayerState : {
        ENDED: 0, PLAYING: 1, PAUSED: 2, BUFFERING: 3, CUED: 5
      };

      if (state === YTState.PLAYING) {
        this._clearWatchdog();
        this.onSignalChange('locked');

        // Apply Simulated Live Broadcast offset once duration is known
        if (this.needsLiveSeek && this.liveSimEnabled && this.currentChannel && !this.currentChannel.isLive) {
          this.needsLiveSeek = false;
          this._applySimulatedLiveSeek();
        }

        // Report actual video title if available
        try {
          const data = this.player.getVideoData && this.player.getVideoData();
          if (data && data.title) {
            this.onVideoTitle(data.title);
          }
        } catch (_) {}
      } else if (state === YTState.BUFFERING) {
        this.onSignalChange('tuning');
      } else if (state === YTState.ENDED) {
        // Loop single broadcast videos seamlessly like continuous TV
        if (this.currentChannel && this.currentChannel.type === 'video') {
          this._safeCall('seekTo', 0, true);
          this._safeCall('playVideo');
        }
      }
    }

    _handleError(event) {
      this._clearWatchdog();
      if (!this.isPoweredOn) return;
      const code = event && typeof event.data === 'number' ? event.data : 0;
      const label = YT_ERROR_LABELS[code] || `ERR ${code} · SIGNAL UNLOCKABLE`;
      this.onSignalChange('error');
      this.onError(label, code);
    }

    _applySimulatedLiveSeek() {
      if (!this.playerReady || !this.player) return;
      try {
        const duration = this.player.getDuration ? this.player.getDuration() : 0;
        // Skip live-offset seeking for true live streams (duration === 0) or very short clips
        if (!duration || !isFinite(duration) || duration < 45) return;

        // Deterministic wall-clock TV schedule offset seeded by channel ID
        const idStr = String(this.currentChannel.id || '');
        let hash = 0;
        for (let i = 0; i < idStr.length; i++) {
          hash = ((hash << 5) - hash + idStr.charCodeAt(i)) | 0;
        }
        const safeSpan = Math.max(15, Math.floor(duration * 0.88));
        const epochSec = Math.floor(Date.now() / 1000);
        const offset = Math.abs(epochSec + hash) % safeSpan;
        if (offset > 5) {
          this.player.seekTo(offset, true);
        }
      } catch (_) {}
    }

    powerOn(channel) {
      this.isPoweredOn = true;
      this.currentChannel = channel;
      this.pendingChannel = channel;
      this.onSignalChange('tuning');
      this.ensureApiLoaded();

      if (this.playerReady) {
        this.pendingChannel = null;
        this.tune(channel);
      } else {
        this._startWatchdog();
      }
    }

    powerOff() {
      this.isPoweredOn = false;
      this.pendingChannel = null;
      this.needsLiveSeek = false;
      this._clearWatchdog();
      this._safeCall('pauseVideo');
      this.onSignalChange('standby');
    }

    tune(channel) {
      if (!channel) return;
      this.currentChannel = channel;
      this.needsLiveSeek = this.liveSimEnabled && !channel.isLive;
      this._clearWatchdog();

      if (!this.isPoweredOn) return;
      this.onSignalChange('tuning');

      if (!this.playerReady) {
        this.pendingChannel = channel;
        this.ensureApiLoaded();
        this._startWatchdog();
        return;
      }

      this._startWatchdog();
      try {
        if (channel.type === 'playlist') {
          const seedIndex = this.liveSimEnabled
            ? Math.floor(Date.now() / 180000) % 6
            : 0;
          this.player.loadPlaylist({
            list: channel.id,
            listType: 'playlist',
            index: seedIndex,
            startSeconds: 0
          });
        } else {
          this.player.loadVideoById({
            videoId: channel.id,
            startSeconds: 0
          });
        }
        this.applyAudioState();
      } catch (_) {
        this.onSignalChange('error');
        this.onError('TUNER LOAD FAILURE');
      }
    }

    setVolume(vol) {
      this.volume = Math.max(0, Math.min(100, Math.round(vol)));
      this.applyAudioState();
    }

    setMuted(flag) {
      this.muted = Boolean(flag);
      this.applyAudioState();
    }

    setLiveSim(flag) {
      this.liveSimEnabled = Boolean(flag);
    }

    applyAudioState() {
      if (!this.playerReady || !this.player) return;
      this._safeCall('setVolume', this.volume);
      if (this.muted) {
        this._safeCall('mute');
      } else {
        this._safeCall('unMute');
      }
    }

    _startWatchdog() {
      this._clearWatchdog();
      this.loadWatchdog = setTimeout(() => {
        if (!this.isPoweredOn) return;
        const state = this._safeCall('getPlayerState');
        if (state !== 1) {
          // If still not playing after 11s (offline or blocked iframe)
          if (!this.playerReady) {
            this.onSignalChange('error');
            this.onError('NO RF CARRIER · CHECK CONNECTION');
          }
        }
      }, 11000);
    }

    _clearWatchdog() {
      if (this.loadWatchdog) {
        clearTimeout(this.loadWatchdog);
        this.loadWatchdog = null;
      }
    }

    _safeCall(method, ...args) {
      if (!this.player || typeof this.player[method] !== 'function') return null;
      try {
        return this.player[method](...args);
      } catch (_) {
        return null;
      }
    }
  }

  global.StaticBurstRenderer = StaticBurstRenderer;
  global.YouTubeBroadcastController = YouTubeBroadcastController;
})(window);
