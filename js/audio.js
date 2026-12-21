/* ==========================================================================
   POCKET-TV 88 — WEB AUDIO API HARDWARE SOUND SYNTHESIZER
   ========================================================================== */

(function (global) {
  'use strict';

  class HardwareAudioEngine {
    constructor() {
      this.ctx = null;
      this.noiseBuffer = null;
      this.enabled = true;
      this.flybackEnabled = false;
      this.isPoweredOn = false;

      // Persistent flyback / hum nodes
      this.humGain = null;
      this.humOscLow = null;
      this.humOscHigh = null;
    }

    /**
     * Must be invoked inside a user gesture (e.g. first Power button click)
     * to satisfy mobile Safari / Chrome Web Audio autoplay policies.
     */
    init() {
      if (!this.ctx) {
        const AudioCtx = global.AudioContext || global.webkitAudioContext;
        if (!AudioCtx) return false;
        this.ctx = new AudioCtx();
        this._buildNoiseBuffer();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return true;
    }

    _buildNoiseBuffer() {
      const sampleRate = this.ctx.sampleRate;
      const length = sampleRate * 1.5;
      const buffer = this.ctx.createBuffer(1, length, sampleRate);
      const data = buffer.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        // Blend white + slightly pinked RF snow texture
        lastOut = (lastOut + 0.08 * white) / 1.08;
        data[i] = white * 0.65 + lastOut * 0.35;
      }
      this.noiseBuffer = buffer;
    }

    setEnabled(flag) {
      this.enabled = Boolean(flag);
      this._syncFlyback();
    }

    setFlybackEnabled(flag) {
      this.flybackEnabled = Boolean(flag);
      this._syncFlyback();
    }

    setPowerState(isOn) {
      this.isPoweredOn = Boolean(isOn);
      this._syncFlyback();
    }

    /**
     * Mechanical plastic relay click on Power ON/OFF + subtle CRT degauss thump.
     */
    playPowerClick(turningOn) {
      if (!this.enabled) return;
      if (!this.init()) return;
      const now = this.ctx.currentTime;

      // 1. Crisp mechanical latch transient
      this._triggerNoiseImpulse(now, 0.022, 1900, 1.8, 0.32);
      // 2. Deeper plastic housing body thump
      this._triggerToneBurst(now, turningOn ? 155 : 120, turningOn ? 52 : 38, 0.055, 'triangle', 0.28);

      if (turningOn) {
        // Secondary relay snap 28ms later + brief CRT warm-up bloom
        this._triggerNoiseImpulse(now + 0.028, 0.018, 2800, 2.2, 0.2);
        this._triggerToneBurst(now + 0.04, 72, 118, 0.22, 'sine', 0.08);
      } else {
        // CRT capacitor discharge chirp on power off
        this._triggerToneBurst(now + 0.015, 2200, 260, 0.14, 'sine', 0.045);
      }
    }

    /**
     * Tactile micro-button snap.
     */
    playButtonClick(pitchScale = 1.0) {
      if (!this.enabled || !this.ctx) return;
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      const now = this.ctx.currentTime;
      const jitter = 0.96 + Math.random() * 0.08;
      this._triggerNoiseImpulse(now, 0.014, 2400 * pitchScale * jitter, 2.4, 0.22);
      this._triggerToneBurst(now, 320 * pitchScale, 110, 0.024, 'triangle', 0.12);
    }

    /**
     * Mechanical VHF/UHF slide-switch clunk.
     */
    playBandClunk() {
      if (!this.enabled || !this.ctx) return;
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      const now = this.ctx.currentTime;
      this._triggerNoiseImpulse(now, 0.016, 1300, 1.6, 0.24);
      this._triggerToneBurst(now, 190, 75, 0.04, 'square', 0.09);
      this._triggerNoiseImpulse(now + 0.036, 0.018, 2100, 2.0, 0.28);
      this._triggerToneBurst(now + 0.036, 260, 95, 0.038, 'triangle', 0.15);
    }

    /**
     * Precision knurled rotary encoder detent tick.
     */
    playDialDetent() {
      if (!this.enabled || !this.ctx) return;
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      const now = this.ctx.currentTime;
      const jitter = 0.94 + Math.random() * 0.12;
      this._triggerNoiseImpulse(now, 0.01, 3100 * jitter, 3.2, 0.2);
      this._triggerToneBurst(now, 640 * jitter, 180, 0.015, 'triangle', 0.09);
    }

    /**
     * Filtered white-noise RF static snow burst during channel switching.
     */
    playStaticBurst(durationMs = 380) {
      if (!this.enabled || !this.ctx || !this.noiseBuffer) return;
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      const now = this.ctx.currentTime;
      const dur = Math.max(0.15, durationMs / 1000);

      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      src.loop = true;

      const bandpass = this.ctx.createBiquadFilter();
      bandpass.type = 'bandpass';
      bandpass.frequency.setValueAtTime(1650, now);
      bandpass.frequency.exponentialRampToValueAtTime(2400, now + dur * 0.45);
      bandpass.frequency.exponentialRampToValueAtTime(1100, now + dur);
      bandpass.Q.value = 0.85;

      const highpass = this.ctx.createBiquadFilter();
      highpass.type = 'highpass';
      highpass.frequency.value = 340;

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.17, now + 0.025);
      gain.gain.setValueAtTime(0.14, now + dur * 0.65);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

      src.connect(bandpass);
      bandpass.connect(highpass);
      highpass.connect(gain);
      gain.connect(this.ctx.destination);

      src.start(now, Math.random() * 0.5);
      src.stop(now + dur + 0.02);
    }

    _triggerNoiseImpulse(startTime, duration, freq, q, peakGain) {
      if (!this.noiseBuffer) return;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = freq;
      filter.Q.value = q;

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(peakGain, startTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);

      src.start(startTime, Math.random() * 0.4);
      src.stop(startTime + duration + 0.01);
    }

    _triggerToneBurst(startTime, startFreq, endFreq, duration, type, peakGain) {
      const osc = this.ctx.createOscillator();
      osc.type = type;
      osc.frequency.setValueAtTime(startFreq, startTime);
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), startTime + duration);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(peakGain, startTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start(startTime);
      osc.stop(startTime + duration + 0.01);
    }

    /**
     * Ultra-low-level optional CRT speaker hum / gentle high-frequency flyback shimmer.
     */
    _syncFlyback() {
      const shouldRun = this.isPoweredOn && this.enabled && this.flybackEnabled && Boolean(this.ctx);

      if (shouldRun) {
        if (this.humGain) return;
        const now = this.ctx.currentTime;
        const master = this.ctx.createGain();
        master.gain.setValueAtTime(0.0001, now);
        master.gain.linearRampToValueAtTime(1.0, now + 0.45);
        master.connect(this.ctx.destination);

        // Warm 120Hz cathode power supply floor
        const oscLow = this.ctx.createOscillator();
        oscLow.type = 'sine';
        oscLow.frequency.value = 120;
        const lowGain = this.ctx.createGain();
        lowGain.gain.value = 0.0075;
        oscLow.connect(lowGain);
        lowGain.connect(master);

        // Ultra-subtle ~13.8 kHz CRT flyback overtone (kept gentle)
        const oscHigh = this.ctx.createOscillator();
        oscHigh.type = 'sine';
        oscHigh.frequency.value = 13850;
        const highGain = this.ctx.createGain();
        highGain.gain.value = 0.0018;
        oscHigh.connect(highGain);
        highGain.connect(master);

        oscLow.start(now);
        oscHigh.start(now);

        this.humGain = master;
        this.humOscLow = oscLow;
        this.humOscHigh = oscHigh;
      } else if (this.humGain && this.ctx) {
        const now = this.ctx.currentTime;
        const g = this.humGain;
        const o1 = this.humOscLow;
        const o2 = this.humOscHigh;
        this.humGain = null;
        this.humOscLow = null;
        this.humOscHigh = null;

        try {
          g.gain.cancelScheduledValues(now);
          g.gain.setValueAtTime(Math.max(0.0001, g.gain.value), now);
          g.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
          setTimeout(() => {
            try { o1.stop(); } catch (_) {}
            try { o2.stop(); } catch (_) {}
            try { g.disconnect(); } catch (_) {}
          }, 210);
        } catch (_) {}
      }
    }
  }

  global.HardwareAudioEngine = HardwareAudioEngine;
})(window);
