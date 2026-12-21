/* ==========================================================================
   POCKET-TV 88 — MAIN HARDWARE CONTROLLER & INTERACTION ENGINE
   ========================================================================== */

(function (global) {
  'use strict';

  const PREFS_KEY = 'pocket_tv_88_prefs_v1';
  const isTouchMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '');

  const DEFAULT_PREFS = {
    band: 'VHF',
    slotByBand: { VHF: 0, UHF: 0 },
    volume: 70,
    muted: false,
    aspect: 'crop',       // 'crop' (4:3 fill) | 'fit' (16:9 letterbox)
    osdEnabled: true,
    audioEnabled: true,
    flybackHum: false,    // off by default on mobile for comfort
    liveSim: true,
    autoSkip: false,
    chassisTheme: 'watchman-slate',
    screenTheme: 'natural-crt'
  };

  function loadPrefs() {
    try {
      const raw = localStorage.getItem(PREFS_KEY);
      if (!raw) return Object.assign({}, DEFAULT_PREFS);
      const parsed = JSON.parse(raw);
      return Object.assign({}, DEFAULT_PREFS, parsed, {
        slotByBand: Object.assign({}, DEFAULT_PREFS.slotByBand, parsed.slotByBand || {})
      });
    } catch (_) {
      return Object.assign({}, DEFAULT_PREFS);
    }
  }

  function savePrefs(prefs) {
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    } catch (_) {}
  }

  document.addEventListener('DOMContentLoaded', () => {
    const prefs = loadPrefs();
    let channels = global.PocketChannels.loadChannels();
    let isPoweredOn = false;
    let signalState = 'standby'; // 'standby' | 'tuning' | 'locked' | 'error'
    let drawerEditBand = prefs.band;
    let dialVisualAngle = 0;
    let osdHideTimer = null;
    let toastTimer = null;
    let autoSkipInterval = null;

    // DOM References
    const body = document.body;
    const metaThemeColor = document.getElementById('meta-theme-color');
    const crtViewport = document.getElementById('crt-viewport');
    const crtBeamFlash = document.getElementById('crt-beam-flash');
    const crtNoSignal = document.getElementById('crt-no-signal');
    const noSignalDetail = document.getElementById('no-signal-detail');
    const noSignalCountdown = document.getElementById('no-signal-countdown');
    const btnSkipSignal = document.getElementById('btn-skip-signal');
    const btnRetrySignal = document.getElementById('btn-retry-signal');
    const staticCanvas = document.getElementById('crt-static-canvas');

    // OSD Elements
    const crtOsd = document.getElementById('crt-osd');
    const osdBand = document.getElementById('osd-band');
    const osdChannel = document.getElementById('osd-channel');
    const osdLivePill = document.getElementById('osd-live-pill');
    const osdAspectPill = document.getElementById('osd-aspect-pill');
    const osdTitle = document.getElementById('osd-title');
    const osdToast = document.getElementById('osd-toast');
    const osdVolBars = document.getElementById('osd-vol-bars');
    const osdFreq = document.getElementById('osd-freq');

    // LCD Strip Elements
    const lcdBand = document.getElementById('lcd-band');
    const lcdStatus = document.getElementById('lcd-status');
    const lcdLiveDot = document.getElementById('lcd-live-dot');
    const lcdCh = document.getElementById('lcd-ch');
    const lcdFreq = document.getElementById('lcd-freq');
    const lcdVolSegs = Array.from(document.querySelectorAll('#lcd-vol-segments i'));
    const lcdSfxTag = document.getElementById('lcd-sfx-tag');

    // Hardware Controls
    const btnPower = document.getElementById('btn-power');
    const btnBand = document.getElementById('btn-band');
    const btnVolDown = document.getElementById('btn-vol-down');
    const btnVolUp = document.getElementById('btn-vol-up');
    const volWheelGroove = document.getElementById('vol-wheel-groove');
    const tuningDial = document.getElementById('tuning-dial');
    const dialSlotLabel = document.getElementById('dial-slot-label');

    // Utility Micro-Buttons
    const btnChDown = document.getElementById('btn-ch-down');
    const btnChUp = document.getElementById('btn-ch-up');
    const btnMute = document.getElementById('btn-mute');
    const btnAspect = document.getElementById('btn-aspect');
    const btnOsd = document.getElementById('btn-osd');
    const btnAudio = document.getElementById('btn-audio');
    const btnCase = document.getElementById('btn-case');
    const btnCrt = document.getElementById('btn-crt');

    // Drawer Elements
    const btnOpenDrawer = document.getElementById('btn-open-drawer');
    const btnCloseDrawer = document.getElementById('btn-close-drawer');
    const tunerDrawer = document.getElementById('tuner-drawer');
    const drawerTabs = Array.from(document.querySelectorAll('.drawer-tab'));
    const drawerPanels = {
      channels: document.getElementById('panel-channels'),
      themes: document.getElementById('panel-themes'),
      hardware: document.getElementById('panel-hardware')
    };
    const editBandBtns = Array.from(document.querySelectorAll('[data-edit-band]'));
    const btnAddChannel = document.getElementById('btn-add-channel');
    const channelForm = document.getElementById('channel-form');
    const cfIndex = document.getElementById('cf-index');
    const cfNumber = document.getElementById('cf-number');
    const cfType = document.getElementById('cf-type');
    const cfName = document.getElementById('cf-name');
    const cfSource = document.getElementById('cf-source');
    const btnCancelChannel = document.getElementById('btn-cancel-channel');
    const channelListEl = document.getElementById('channel-list');

    // Theme Grids & Hardware Options
    const chassisGrid = document.getElementById('chassis-theme-grid');
    const screenGrid = document.getElementById('screen-theme-grid');
    const chassisCount = document.getElementById('chassis-count');
    const screenCount = document.getElementById('screen-count');
    const currentChassisLabel = document.getElementById('current-chassis-label');
    const currentScreenLabel = document.getElementById('current-screen-label');
    const optLiveSim = document.getElementById('opt-live-sim');
    const optAutoSkip = document.getElementById('opt-auto-skip');
    const optFlybackHum = document.getElementById('opt-flyback-hum');
    const btnEnableGyro = document.getElementById('btn-enable-gyro');
    const btnResetFactory = document.getElementById('btn-reset-factory');

    // Initialize Subsystems
    const audio = new global.HardwareAudioEngine();
    audio.setEnabled(prefs.audioEnabled);
    audio.setFlybackEnabled(isTouchMobile ? false : prefs.flybackHum);
    if (isTouchMobile && prefs.flybackHum) {
      prefs.flybackHum = false;
    }

    const staticFx = new global.StaticBurstRenderer(staticCanvas);

    const yt = new global.YouTubeBroadcastController({
      containerId: 'yt-player',
      onSignalChange: (newState) => {
        signalState = newState;
        body.setAttribute('data-signal', newState);
        if (newState === 'locked') {
          hideNoSignal();
        }
        updateLCD();
      },
      onError: (detail) => {
        showNoSignal(detail);
      },
      onVideoTitle: () => {
        // Keep our curated station label crisp on OSD; video is now playing
      }
    });
    yt.setVolume(prefs.volume);
    yt.setMuted(prefs.muted);
    yt.setLiveSim(prefs.liveSim);

    // ======================================================================
    // HELPERS
    // ======================================================================

    function getCurrentBankList() {
      const list = channels[prefs.band] || [];
      if (list.length === 0) {
        channels = global.PocketChannels.resetChannels();
      }
      return channels[prefs.band];
    }

    function getCurrentSlotIndex() {
      const list = getCurrentBankList();
      const idx = prefs.slotByBand[prefs.band] || 0;
      return ((idx % list.length) + list.length) % list.length;
    }

    function getCurrentChannel() {
      const list = getCurrentBankList();
      return list[getCurrentSlotIndex()] || list[0];
    }

    function formatChNum(n) {
      return String(n).padStart(2, '0');
    }

    function flashBeam(direction) {
      crtBeamFlash.classList.remove('flash-on', 'flash-off');
      // Force reflow to restart animation reliably
      void crtBeamFlash.offsetWidth;
      crtBeamFlash.classList.add(direction === 'on' ? 'flash-on' : 'flash-off');
    }

    function showOsdTemporarily(durationMs = 3600) {
      if (!isPoweredOn || !prefs.osdEnabled) {
        crtOsd.classList.remove('visible');
        return;
      }
      crtOsd.classList.add('visible');
      clearTimeout(osdHideTimer);
      osdHideTimer = setTimeout(() => {
        if (prefs.osdEnabled) {
          crtOsd.classList.remove('visible');
        }
      }, durationMs);
    }

    function showToast(message) {
      if (!osdToast) return;
      osdToast.textContent = message;
      osdToast.hidden = false;
      if (isPoweredOn) {
        crtOsd.classList.add('visible');
        clearTimeout(osdHideTimer);
        osdHideTimer = setTimeout(() => {
          crtOsd.classList.remove('visible');
        }, 2600);
      }
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => {
        osdToast.hidden = true;
      }, 2200);
    }

    function showNoSignal(detailText) {
      if (!isPoweredOn) return;
      noSignalDetail.textContent = detailText || 'RF CARRIER LOST';
      crtNoSignal.hidden = false;
      clearAutoSkip();

      if (prefs.autoSkip) {
        let secs = 3;
        noSignalCountdown.textContent = `AUTO-SKIP IN ${secs}S...`;
        autoSkipInterval = setInterval(() => {
          secs -= 1;
          if (secs <= 0) {
            clearAutoSkip();
            stepChannel(1, true);
          } else {
            noSignalCountdown.textContent = `AUTO-SKIP IN ${secs}S...`;
          }
        }, 1000);
      } else {
        noSignalCountdown.textContent = 'TAP NEXT CH OR TURN TUNING DIAL';
      }
    }

    function hideNoSignal() {
      crtNoSignal.hidden = true;
      clearAutoSkip();
    }

    function clearAutoSkip() {
      if (autoSkipInterval) {
        clearInterval(autoSkipInterval);
        autoSkipInterval = null;
      }
      noSignalCountdown.textContent = '';
    }

    // ======================================================================
    // UI SYNCHRONIZATION (LCD, OSD, DIAL, THEME, BUTTONS)
    // ======================================================================

    function updateLCD() {
      const ch = getCurrentChannel();
      const chStr = `CH ${formatChNum(ch.number)}`;
      const freqStr = ch.freq || global.PocketChannels.computeFrequency(prefs.band, ch.number);

      lcdBand.textContent = prefs.band;
      lcdCh.textContent = chStr;
      lcdFreq.innerHTML = `${freqStr}<small>MHz</small>`;

      let statusTxt = 'STBY';
      if (isPoweredOn) {
        if (prefs.muted) statusTxt = 'MUTED';
        else if (signalState === 'tuning') statusTxt = 'TUNING';
        else if (signalState === 'error') statusTxt = 'NO SIG';
        else statusTxt = 'ON AIR';
      }
      lcdStatus.textContent = statusTxt;
      lcdLiveDot.classList.toggle('active', prefs.liveSim || Boolean(ch.isLive));
      lcdSfxTag.classList.toggle('active', prefs.audioEnabled);

      const litCount = prefs.muted ? 0 : Math.round(prefs.volume / 10);
      lcdVolSegs.forEach((seg, i) => {
        seg.classList.toggle('lit', i < litCount);
      });

      // Sync OSD readout text
      osdBand.textContent = prefs.band;
      osdChannel.textContent = chStr;
      osdTitle.textContent = ch.name;
      osdFreq.textContent = `${freqStr} MHz`;
      osdAspectPill.textContent = prefs.aspect === 'crop' ? '4:3' : '16:9';
      osdLivePill.classList.toggle('hidden', !(prefs.liveSim || ch.isLive));
      osdLivePill.textContent = ch.isLive ? 'LIVE' : 'LIVE SIM';

      if (prefs.muted) {
        osdVolBars.textContent = 'MUTED';
      } else {
        const filled = Math.round(prefs.volume / 10);
        osdVolBars.textContent = '|'.repeat(filled) + '-'.repeat(10 - filled);
      }

      // Sync Dial accessibility & slot label
      const list = getCurrentBankList();
      const slotIdx = getCurrentSlotIndex();
      dialSlotLabel.textContent = `SLOT ${slotIdx + 1}/${list.length}`;
      tuningDial.setAttribute('aria-valuemax', String(list.length));
      tuningDial.setAttribute('aria-valuenow', String(slotIdx + 1));
    }

    function syncDialRotationToSlot(animate = true) {
      const list = getCurrentBankList();
      const slotIdx = getCurrentSlotIndex();
      const targetAngle = (slotIdx / Math.max(1, list.length)) * 360;
      dialVisualAngle = targetAngle;
      if (!animate) tuningDial.classList.add('dragging');
      tuningDial.style.setProperty('--dial-angle', `${dialVisualAngle}deg`);
      if (!animate) {
        void tuningDial.offsetWidth;
        tuningDial.classList.remove('dragging');
      }
    }

    function applyChassisTheme(themeId, announce = false) {
      const themes = global.PocketThemes.CHASSIS_THEMES;
      const found = themes.find((t) => t.id === themeId) || themes[0];
      prefs.chassisTheme = found.id;
      body.setAttribute('data-chassis', found.id);
      if (metaThemeColor && found.metaColor) {
        metaThemeColor.setAttribute('content', found.metaColor);
      }
      if (currentChassisLabel) currentChassisLabel.textContent = found.name;
      updateThemeGridSelection();
      savePrefs(prefs);
      if (announce) showToast(`SHELL: ${found.name}`);
    }

    function applyScreenTheme(themeId, announce = false) {
      const themes = global.PocketThemes.SCREEN_THEMES;
      const found = themes.find((t) => t.id === themeId) || themes[0];
      prefs.screenTheme = found.id;
      body.setAttribute('data-screen', found.id);
      if (currentScreenLabel) currentScreenLabel.textContent = found.name;
      updateThemeGridSelection();
      savePrefs(prefs);
      if (announce) showToast(`CRT: ${found.name}`);
    }

    function syncControlButtons() {
      body.setAttribute('data-power', isPoweredOn ? 'on' : 'off');
      body.setAttribute('data-band', prefs.band);
      btnPower.setAttribute('aria-pressed', String(isPoweredOn));
      btnBand.setAttribute('data-band', prefs.band);

      crtViewport.setAttribute('data-aspect', prefs.aspect);

      btnMute.classList.toggle('active', prefs.muted);
      btnMute.setAttribute('aria-pressed', String(prefs.muted));

      btnOsd.classList.toggle('active', prefs.osdEnabled);
      btnOsd.setAttribute('aria-pressed', String(prefs.osdEnabled));

      btnAudio.classList.toggle('active', prefs.audioEnabled);
      btnAudio.setAttribute('aria-pressed', String(prefs.audioEnabled));

      optLiveSim.checked = prefs.liveSim;
      optAutoSkip.checked = prefs.autoSkip;
      optFlybackHum.checked = prefs.flybackHum;
    }

    // ======================================================================
    // CORE TELEVISION ACTIONS
    // ======================================================================

    function togglePower() {
      // Crucially initializes Web Audio on the first Power press
      audio.init();
      isPoweredOn = !isPoweredOn;
      audio.playPowerClick(isPoweredOn);
      audio.setPowerState(isPoweredOn);
      syncControlButtons();

      if (isPoweredOn) {
        hideNoSignal();
        flashBeam('on');
        staticFx.trigger(440);
        audio.playStaticBurst(400);
        const ch = getCurrentChannel();
        yt.powerOn(ch);
        updateLCD();
        showOsdTemporarily(4200);
      } else {
        hideNoSignal();
        flashBeam('off');
        staticFx.stop();
        crtOsd.classList.remove('visible');
        yt.powerOff();
        updateLCD();
      }
    }

    function tuneCurrentChannel(burstMs = 380) {
      const ch = getCurrentChannel();
      hideNoSignal();
      updateLCD();
      renderChannelList();

      if (isPoweredOn) {
        staticFx.trigger(burstMs);
        audio.playStaticBurst(burstMs);
        yt.tune(ch);
        showOsdTemporarily(3600);
      }
    }

    function stepChannel(delta, fromAutoSkip = false) {
      const list = getCurrentBankList();
      if (!list.length) return;
      const curr = getCurrentSlotIndex();
      const next = ((curr + delta) % list.length + list.length) % list.length;
      prefs.slotByBand[prefs.band] = next;
      savePrefs(prefs);

      if (!fromAutoSkip) {
        audio.init();
        audio.playDialDetent();
      }

      // Increment continuous dial rotation smoothly
      const stepDeg = 360 / Math.max(1, list.length);
      dialVisualAngle += delta * stepDeg;
      tuningDial.style.setProperty('--dial-angle', `${dialVisualAngle}deg`);

      tuneCurrentChannel(370);
    }

    function selectChannelInBand(band, index) {
      audio.init();
      const bandChanged = prefs.band !== band;
      prefs.band = band;
      prefs.slotByBand[band] = index;
      savePrefs(prefs);
      syncControlButtons();
      syncDialRotationToSlot(true);

      if (bandChanged) {
        audio.playBandClunk();
      } else {
        audio.playDialDetent();
      }

      tuneCurrentChannel(380);
    }

    function toggleBand() {
      audio.init();
      audio.playBandClunk();
      prefs.band = prefs.band === 'VHF' ? 'UHF' : 'VHF';
      drawerEditBand = prefs.band;
      savePrefs(prefs);
      syncControlButtons();
      syncDialRotationToSlot(true);
      updateDrawerBandPills();
      renderChannelList();
      tuneCurrentChannel(420);
    }

    function adjustVolume(delta) {
      audio.init();
      audio.playButtonClick(delta > 0 ? 1.12 : 0.9);
      if (prefs.muted && delta > 0) {
        prefs.muted = false;
        yt.setMuted(false);
      }
      prefs.volume = Math.max(0, Math.min(100, prefs.volume + delta));
      yt.setVolume(prefs.volume);
      savePrefs(prefs);
      syncControlButtons();
      updateLCD();
      showOsdTemporarily(2400);
    }

    function toggleMute() {
      audio.init();
      audio.playButtonClick(0.92);
      prefs.muted = !prefs.muted;
      yt.setMuted(prefs.muted);
      savePrefs(prefs);
      syncControlButtons();
      updateLCD();
      showOsdTemporarily(2400);
    }

    function toggleAspect() {
      audio.init();
      audio.playButtonClick(1.05);
      prefs.aspect = prefs.aspect === 'crop' ? 'fit' : 'crop';
      savePrefs(prefs);
      syncControlButtons();
      updateLCD();
      showToast(prefs.aspect === 'crop' ? 'ASPECT: 4:3 CROP' : 'ASPECT: 16:9 FIT');
    }

    function toggleOsd() {
      audio.init();
      audio.playButtonClick(1.08);
      prefs.osdEnabled = !prefs.osdEnabled;
      savePrefs(prefs);
      syncControlButtons();
      if (prefs.osdEnabled && isPoweredOn) {
        showOsdTemporarily(4000);
      } else {
        crtOsd.classList.remove('visible');
      }
    }

    function toggleAudioSfx() {
      audio.init();
      const turningOn = !prefs.audioEnabled;
      prefs.audioEnabled = turningOn;
      audio.setEnabled(turningOn);
      if (turningOn) audio.playButtonClick(1.15);
      savePrefs(prefs);
      syncControlButtons();
      updateLCD();
      showToast(turningOn ? 'HARDWARE SFX: ON' : 'HARDWARE SFX: OFF');
    }

    function cycleChassisTheme() {
      audio.init();
      audio.playButtonClick(0.95);
      const list = global.PocketThemes.CHASSIS_THEMES;
      const idx = list.findIndex((t) => t.id === prefs.chassisTheme);
      const next = list[(idx + 1) % list.length];
      applyChassisTheme(next.id, true);
    }

    function cycleScreenTheme() {
      audio.init();
      audio.playButtonClick(1.18);
      const list = global.PocketThemes.SCREEN_THEMES;
      const idx = list.findIndex((t) => t.id === prefs.screenTheme);
      const next = list[(idx + 1) % list.length];
      applyScreenTheme(next.id, true);
    }

    // ======================================================================
    // KNURLED ROTARY TUNING DIAL PHYSICS (Drag Rotation + Wheel + Keyboard)
    // ======================================================================

    (function initRotaryDial() {
      let dragging = false;
      let lastAngle = 0;
      let accumDeg = 0;
      const DETENT_STEP_DEG = 34;

      function getPointerAngle(clientX, clientY) {
        const rect = tuningDial.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        return Math.atan2(clientY - cy, clientX - cx) * (180 / Math.PI);
      }

      tuningDial.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        audio.init();
        dragging = true;
        accumDeg = 0;
        lastAngle = getPointerAngle(e.clientX, e.clientY);
        tuningDial.classList.add('dragging');
        if (tuningDial.setPointerCapture) {
          try { tuningDial.setPointerCapture(e.pointerId); } catch (_) {}
        }
      });

      tuningDial.addEventListener('pointermove', (e) => {
        if (!dragging) return;
        const currAngle = getPointerAngle(e.clientX, e.clientY);
        let delta = currAngle - lastAngle;
        if (delta > 180) delta -= 360;
        if (delta < -180) delta += 360;
        lastAngle = currAngle;

        dialVisualAngle += delta;
        tuningDial.style.setProperty('--dial-angle', `${dialVisualAngle}deg`);

        accumDeg += delta;
        if (Math.abs(accumDeg) >= DETENT_STEP_DEG) {
          const steps = accumDeg > 0 ? 1 : -1;
          accumDeg -= steps * DETENT_STEP_DEG;
          const list = getCurrentBankList();
          const curr = getCurrentSlotIndex();
          const next = ((curr + steps) % list.length + list.length) % list.length;
          prefs.slotByBand[prefs.band] = next;
          savePrefs(prefs);
          audio.playDialDetent();
          tuneCurrentChannel(340);
        }
      });

      function endDrag(e) {
        if (!dragging) return;
        dragging = false;
        tuningDial.classList.remove('dragging');
        if (tuningDial.releasePointerCapture) {
          try { tuningDial.releasePointerCapture(e.pointerId); } catch (_) {}
        }
      }

      tuningDial.addEventListener('pointerup', endDrag);
      tuningDial.addEventListener('pointercancel', endDrag);

      // Mouse wheel support over the rotary dial
      let wheelCooldown = 0;
      tuningDial.addEventListener('wheel', (e) => {
        e.preventDefault();
        const now = performance.now();
        if (now - wheelCooldown < 110) return;
        wheelCooldown = now;
        stepChannel(e.deltaY > 0 ? 1 : -1);
      }, { passive: false });

      // Keyboard accessibility on the dial
      tuningDial.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
          e.preventDefault();
          stepChannel(1);
        } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
          e.preventDefault();
          stepChannel(-1);
        }
      });
    })();

    // ======================================================================
    // VOLUME WHEEL DRAG & SCROLL
    // ======================================================================

    (function initVolumeWheel() {
      let dragging = false;
      let startY = 0;

      volWheelGroove.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        dragging = true;
        startY = e.clientY;
        if (volWheelGroove.setPointerCapture) {
          try { volWheelGroove.setPointerCapture(e.pointerId); } catch (_) {}
        }
      });

      volWheelGroove.addEventListener('pointermove', (e) => {
        if (!dragging) return;
        const dy = startY - e.clientY;
        if (Math.abs(dy) >= 14) {
          startY = e.clientY;
          adjustVolume(dy > 0 ? 10 : -10);
        }
      });

      const endVol = () => { dragging = false; };
      volWheelGroove.addEventListener('pointerup', endVol);
      volWheelGroove.addEventListener('pointercancel', endVol);

      volWheelGroove.addEventListener('wheel', (e) => {
        e.preventDefault();
        adjustVolume(e.deltaY < 0 ? 10 : -10);
      }, { passive: false });
    })();

    // ======================================================================
    // TILT-RESPONSIVE SPECULAR GLASS SHEEN (DeviceOrientation + Mouse Fallback)
    // ======================================================================

    (function initSpecularTilt() {
      const rootStyle = document.documentElement.style;
      let hasGyroData = false;

      function setTilt(nx, ny) {
        const clampedX = Math.max(0, Math.min(1, nx));
        const clampedY = Math.max(0, Math.min(1, ny));
        rootStyle.setProperty('--tilt-x', clampedX.toFixed(3));
        rootStyle.setProperty('--tilt-y', clampedY.toFixed(3));
      }

      // Desktop / mouse hover fallback
      window.addEventListener('pointermove', (e) => {
        if (hasGyroData) return;
        const nx = e.clientX / Math.max(1, window.innerWidth);
        const ny = e.clientY / Math.max(1, window.innerHeight);
        setTilt(nx, ny);
      }, { passive: true });

      function attachOrientationListener() {
        window.addEventListener('deviceorientation', (e) => {
          if (typeof e.gamma !== 'number' || typeof e.beta !== 'number') return;
          hasGyroData = true;
          const nx = 0.5 + (e.gamma / 45) * 0.45;
          const ny = 0.5 + ((e.beta - 45) / 45) * 0.45;
          setTilt(nx, ny);
        }, { passive: true });
      }

      // Automatically attach on Android / non-permission browsers
      if (typeof DeviceOrientationEvent !== 'undefined' &&
          typeof DeviceOrientationEvent.requestPermission !== 'function') {
        attachOrientationListener();
      }

      btnEnableGyro.addEventListener('click', () => {
        audio.init();
        audio.playButtonClick();
        if (typeof DeviceOrientationEvent !== 'undefined' &&
            typeof DeviceOrientationEvent.requestPermission === 'function') {
          DeviceOrientationEvent.requestPermission()
            .then((res) => {
              if (res === 'granted') {
                attachOrientationListener();
                btnEnableGyro.textContent = 'ACTIVE';
                showToast('GYRO TILT ENABLED');
              } else {
                btnEnableGyro.textContent = 'DENIED';
              }
            })
            .catch(() => {
              btnEnableGyro.textContent = 'UNAVAILABLE';
            });
        } else {
          attachOrientationListener();
          btnEnableGyro.textContent = 'ACTIVE';
          showToast('TILT SHEEN ACTIVE');
        }
      });
    })();

    // ======================================================================
    // BATTERY COMPARTMENT / TUNER CARD DRAWER
    // ======================================================================

    function setDrawerOpen(open) {
      audio.init();
      audio.playBandClunk();
      tunerDrawer.classList.toggle('open', open);
      tunerDrawer.setAttribute('aria-hidden', String(!open));
      btnOpenDrawer.setAttribute('aria-expanded', String(open));
      if (open) {
        drawerEditBand = prefs.band;
        updateDrawerBandPills();
        renderChannelList();
        updateThemeGridSelection();
      } else {
        channelForm.hidden = true;
      }
    }

    function switchDrawerTab(tabName) {
      audio.init();
      audio.playButtonClick(1.05);
      drawerTabs.forEach((btn) => {
        const isTarget = btn.dataset.tab === tabName;
        btn.classList.toggle('active', isTarget);
        btn.setAttribute('aria-selected', String(isTarget));
      });
      Object.keys(drawerPanels).forEach((key) => {
        drawerPanels[key].hidden = key !== tabName;
      });
    }

    function updateDrawerBandPills() {
      editBandBtns.forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.editBand === drawerEditBand);
      });
    }

    function renderChannelList() {
      const list = channels[drawerEditBand] || [];
      const activeIdx = prefs.band === drawerEditBand ? getCurrentSlotIndex() : -1;
      channelListEl.innerHTML = '';

      list.forEach((ch, idx) => {
        const li = document.createElement('li');
        li.className = 'channel-item' + (idx === activeIdx ? ' tuned' : '');

        const main = document.createElement('div');
        main.className = 'ch-item-main';
        main.innerHTML = `
          <div class="ch-item-head">
            <span class="ch-item-num">CH ${formatChNum(ch.number)}</span>
            <span class="ch-item-name"></span>
          </div>
          <div class="ch-item-meta">${ch.type === 'playlist' ? 'PLAYLIST' : 'VIDEO'} · ${ch.id} · ${ch.freq || global.PocketChannels.computeFrequency(drawerEditBand, ch.number)} MHz</div>
        `;
        main.querySelector('.ch-item-name').textContent = ch.name;
        main.addEventListener('click', () => {
          selectChannelInBand(drawerEditBand, idx);
          setDrawerOpen(false);
        });

        const actions = document.createElement('div');
        actions.className = 'ch-item-actions';

        const editBtn = document.createElement('button');
        editBtn.type = 'button';
        editBtn.className = 'ch-mini-btn';
        editBtn.textContent = 'EDIT';
        editBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          openChannelForm(idx);
        });

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'ch-mini-btn del';
        delBtn.textContent = 'DEL';
        delBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          deleteChannelSlot(idx);
        });

        actions.appendChild(editBtn);
        actions.appendChild(delBtn);

        li.appendChild(main);
        li.appendChild(actions);
        channelListEl.appendChild(li);
      });
    }

    function openChannelForm(editIndex = -1) {
      audio.init();
      audio.playButtonClick();
      channelForm.hidden = false;
      cfIndex.value = String(editIndex);

      const list = channels[drawerEditBand] || [];
      if (editIndex >= 0 && list[editIndex]) {
        const item = list[editIndex];
        cfNumber.value = String(item.number);
        cfType.value = item.type === 'playlist' ? 'playlist' : 'video';
        cfName.value = item.name;
        cfSource.value = item.id;
      } else {
        const maxNum = list.reduce((m, c) => Math.max(m, Number(c.number) || 0), drawerEditBand === 'VHF' ? 1 : 13);
        cfNumber.value = String(Math.min(99, maxNum + 1));
        cfType.value = 'video';
        cfName.value = '';
        cfSource.value = '';
      }
      cfName.focus();
    }

    function deleteChannelSlot(idx) {
      const list = channels[drawerEditBand];
      if (!list || list.length <= 1) {
        showToast('KEEP AT LEAST 1 SLOT');
        return;
      }
      audio.init();
      audio.playButtonClick(0.8);
      list.splice(idx, 1);
      if (prefs.slotByBand[drawerEditBand] >= list.length) {
        prefs.slotByBand[drawerEditBand] = list.length - 1;
      }
      global.PocketChannels.saveChannels(channels);
      savePrefs(prefs);
      renderChannelList();
      updateLCD();
      if (prefs.band === drawerEditBand && isPoweredOn) {
        tuneCurrentChannel(340);
      }
    }

    channelForm.addEventListener('submit', (e) => {
      e.preventDefault();
      audio.init();
      audio.playButtonClick(1.1);

      const parsed = global.PocketChannels.parseYouTubeSource(cfSource.value, cfType.value);
      if (!parsed || !parsed.id) {
        cfSource.focus();
        return;
      }

      const chNum = Math.max(1, Math.min(99, parseInt(cfNumber.value, 10) || 2));
      const cleanName = (cfName.value.trim() || `STATION ${chNum}`).toUpperCase();
      const entry = {
        number: chNum,
        name: cleanName,
        type: parsed.type,
        id: parsed.id,
        isLive: false,
        freq: global.PocketChannels.computeFrequency(drawerEditBand, chNum)
      };

      const editIdx = parseInt(cfIndex.value, 10);
      const list = channels[drawerEditBand];
      if (editIdx >= 0 && editIdx < list.length) {
        list[editIdx] = entry;
      } else {
        list.push(entry);
      }

      global.PocketChannels.saveChannels(channels);
      channelForm.hidden = true;
      renderChannelList();
      updateLCD();
      showToast(`SAVED CH ${formatChNum(chNum)}`);
    });

    btnCancelChannel.addEventListener('click', () => {
      audio.playButtonClick(0.9);
      channelForm.hidden = true;
    });

    // Build Theme Picker Cards in Drawer
    function buildThemeGrids() {
      const cList = global.PocketThemes.CHASSIS_THEMES;
      const sList = global.PocketThemes.SCREEN_THEMES;
      chassisCount.textContent = String(cList.length);
      screenCount.textContent = String(sList.length);

      chassisGrid.innerHTML = '';
      cList.forEach((t) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'theme-card';
        btn.dataset.chassisId = t.id;
        btn.innerHTML = `<span class="theme-swatch" style="background:${t.swatch}"></span><span>${t.name}</span>`;
        btn.addEventListener('click', () => {
          audio.init();
          audio.playButtonClick(1.0);
          applyChassisTheme(t.id, true);
        });
        chassisGrid.appendChild(btn);
      });

      screenGrid.innerHTML = '';
      sList.forEach((t) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'theme-card';
        btn.dataset.screenId = t.id;
        btn.innerHTML = `<span class="theme-swatch" style="background:${t.swatch}"></span><span>${t.name}</span>`;
        btn.addEventListener('click', () => {
          audio.init();
          audio.playButtonClick(1.1);
          applyScreenTheme(t.id, true);
        });
        screenGrid.appendChild(btn);
      });
    }

    function updateThemeGridSelection() {
      chassisGrid.querySelectorAll('.theme-card').forEach((card) => {
        card.classList.toggle('active', card.dataset.chassisId === prefs.chassisTheme);
      });
      screenGrid.querySelectorAll('.theme-card').forEach((card) => {
        card.classList.toggle('active', card.dataset.screenId === prefs.screenTheme);
      });
    }

    // ======================================================================
    // WIRE ALL HARDWARE BUTTON EVENTS
    // ======================================================================

    btnPower.addEventListener('click', togglePower);
    btnBand.addEventListener('click', toggleBand);
    btnVolDown.addEventListener('click', () => adjustVolume(-10));
    btnVolUp.addEventListener('click', () => adjustVolume(10));
    btnChDown.addEventListener('click', () => stepChannel(-1));
    btnChUp.addEventListener('click', () => stepChannel(1));
    btnMute.addEventListener('click', toggleMute);
    btnAspect.addEventListener('click', toggleAspect);
    btnOsd.addEventListener('click', toggleOsd);
    btnAudio.addEventListener('click', toggleAudioSfx);
    btnCase.addEventListener('click', cycleChassisTheme);
    btnCrt.addEventListener('click', cycleScreenTheme);

    btnSkipSignal.addEventListener('click', () => stepChannel(1));
    btnRetrySignal.addEventListener('click', () => {
      audio.init();
      audio.playButtonClick();
      tuneCurrentChannel(420);
    });

    btnOpenDrawer.addEventListener('click', () => setDrawerOpen(true));
    btnCloseDrawer.addEventListener('click', () => setDrawerOpen(false));
    drawerTabs.forEach((tab) => {
      tab.addEventListener('click', () => switchDrawerTab(tab.dataset.tab));
    });
    editBandBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        audio.init();
        audio.playButtonClick();
        drawerEditBand = btn.dataset.editBand;
        channelForm.hidden = true;
        updateDrawerBandPills();
        renderChannelList();
      });
    });
    btnAddChannel.addEventListener('click', () => openChannelForm(-1));

    // Hardware Settings Toggles
    optLiveSim.addEventListener('change', () => {
      audio.init();
      audio.playButtonClick();
      prefs.liveSim = optLiveSim.checked;
      yt.setLiveSim(prefs.liveSim);
      savePrefs(prefs);
      updateLCD();
      showToast(prefs.liveSim ? 'LIVE SIM: ON' : 'LIVE SIM: OFF');
    });

    optAutoSkip.addEventListener('change', () => {
      audio.init();
      audio.playButtonClick();
      prefs.autoSkip = optAutoSkip.checked;
      savePrefs(prefs);
    });

    optFlybackHum.addEventListener('change', () => {
      audio.init();
      audio.playButtonClick();
      prefs.flybackHum = optFlybackHum.checked;
      audio.setFlybackEnabled(prefs.flybackHum);
      savePrefs(prefs);
    });

    btnResetFactory.addEventListener('click', () => {
      audio.init();
      audio.playBandClunk();
      channels = global.PocketChannels.resetChannels();
      prefs.slotByBand = { VHF: 0, UHF: 0 };
      savePrefs(prefs);
      renderChannelList();
      syncDialRotationToSlot(true);
      updateLCD();
      if (isPoweredOn) tuneCurrentChannel(400);
      showToast('FACTORY PRESETS RESTORED');
    });

    // Global keyboard shortcuts (when not typing in a form field)
    window.addEventListener('keydown', (e) => {
      if (e.target && /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) return;
      if (e.key === 'Escape' && tunerDrawer.classList.contains('open')) {
        setDrawerOpen(false);
        return;
      }
      if (e.key === 'p' || e.key === 'P') togglePower();
      else if (e.key === 'm' || e.key === 'M') toggleMute();
      else if (e.key === 'b' || e.key === 'B') toggleBand();
      else if (e.key === ']' || e.key === 'PageUp') stepChannel(1);
      else if (e.key === '[' || e.key === 'PageDown') stepChannel(-1);
    });

    // ======================================================================
    // INITIAL BOOT RENDER & PWA SERVICE WORKER REGISTRATION
    // ======================================================================

    buildThemeGrids();
    applyChassisTheme(prefs.chassisTheme, false);
    applyScreenTheme(prefs.screenTheme, false);
    syncControlButtons();
    syncDialRotationToSlot(false);
    updateLCD();

    if ('serviceWorker' in navigator && /^https?:$/i.test(location.protocol)) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
  });
})(window);
