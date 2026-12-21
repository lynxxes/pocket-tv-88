/* ==========================================================================
   POCKET-TV 88 — CURATED VHF/UHF CHANNEL LINEUP & LOCALSTORAGE STORE
   ========================================================================== */

(function (global) {
  'use strict';

  const STORAGE_KEY = 'pocket_tv_88_channels_v1';

  /**
   * Default 16-channel broadcast lineup split across VHF (Live / Ambient / Music)
   * and UHF (Curated 1980s Nostalgia / Commercials / Documentaries).
   */
  const DEFAULT_CHANNELS = {
    VHF: [
      {
        number: 2,
        name: 'SYNTHWAVE FM',
        type: 'video',
        id: '4xDzrJKXOOY',
        isLive: true,
        freq: '55.25'
      },
      {
        number: 3,
        name: 'SHIBUYA NIGHT',
        type: 'video',
        id: '2y2Z06hVmWE',
        isLive: false,
        freq: '61.25'
      },
      {
        number: 4,
        name: 'SHIBUYA LIVE',
        type: 'video',
        id: '1PqrfYfPtVo',
        isLive: true,
        freq: '67.25'
      },
      {
        number: 5,
        name: 'TOKYO JAZZ',
        type: 'video',
        id: 'Z_qY1L0EFvA',
        isLive: false,
        freq: '77.25'
      },
      {
        number: 6,
        name: 'TOKYO 24/7',
        type: 'playlist',
        id: 'PLacWddUgCVfmU09aWLT0991Sn-Ax65glr',
        isLive: false,
        freq: '83.25'
      },
      {
        number: 7,
        name: 'RAINY TOKYO',
        type: 'video',
        id: 'SkAjbsDoEDo',
        isLive: false,
        freq: '175.25'
      },
      {
        number: 8,
        name: 'NEON WALK',
        type: 'video',
        id: 'HGjNSCqjf14',
        isLive: false,
        freq: '181.25'
      },
      {
        number: 9,
        name: 'CITY AMBIENT',
        type: 'video',
        id: 'ox4PJ-va7hY',
        isLive: false,
        freq: '187.25'
      }
    ],
    UHF: [
      {
        number: 14,
        name: '80s TV ADS I',
        type: 'video',
        id: 'tgoUa2wWvAQ',
        isLive: false,
        freq: '471.25'
      },
      {
        number: 15,
        name: 'VHS VAULT 80s',
        type: 'video',
        id: 'YkC2cckZck8',
        isLive: false,
        freq: '477.25'
      },
      {
        number: 16,
        name: 'RETRO ADS 88',
        type: 'video',
        id: 'sSdhJSa0QwA',
        isLive: false,
        freq: '483.25'
      },
      {
        number: 17,
        name: 'ARCADE 1980s',
        type: 'video',
        id: 'KirpuHOVVNg',
        isLive: false,
        freq: '489.25'
      },
      {
        number: 18,
        name: 'PC GAMING 88',
        type: 'video',
        id: 'YvtKnfx10Qk',
        isLive: false,
        freq: '495.25'
      },
      {
        number: 19,
        name: '1986 COMPUTE',
        type: 'video',
        id: 'iweTvbi0_8w',
        isLive: false,
        freq: '501.25'
      },
      {
        number: 20,
        name: 'HOME MICRO',
        type: 'video',
        id: 'pdUciv2KMWg',
        isLive: false,
        freq: '507.25'
      },
      {
        number: 21,
        name: 'CONSOLE ERA',
        type: 'video',
        id: 'OWPVzlrzgKQ',
        isLive: false,
        freq: '513.25'
      }
    ]
  };

  /**
   * Computes an authentic NTSC analog television carrier frequency (MHz)
   * from the band and channel number.
   */
  function computeFrequency(band, chNum) {
    const num = Math.max(1, Math.min(99, parseInt(chNum, 10) || 2));
    if (band === 'VHF') {
      if (num <= 4) return (55.25 + (num - 2) * 6).toFixed(2);
      if (num <= 6) return (77.25 + (num - 5) * 6).toFixed(2);
      return (175.25 + (num - 7) * 6).toFixed(2);
    }
    // UHF channels 14..83 start at 471.25 MHz in 6 MHz steps
    const uhfOffset = num >= 14 ? num - 14 : num;
    return (471.25 + uhfOffset * 6).toFixed(2);
  }

  /**
   * Extracts a clean YouTube Video ID or Playlist ID from a raw ID or full URL.
   */
  function parseYouTubeSource(rawInput, preferredType) {
    const trimmed = String(rawInput || '').trim();
    if (!trimmed) return null;

    // Try URL parsing first
    try {
      if (/^https?:\/\//i.test(trimmed) || trimmed.includes('youtube.com') || trimmed.includes('youtu.be')) {
        const normalized = /^https?:\/\//i.test(trimmed) ? trimmed : 'https://' + trimmed;
        const url = new URL(normalized);
        const listParam = url.searchParams.get('list');
        const vParam = url.searchParams.get('v');

        if (preferredType === 'playlist' && listParam) {
          return { type: 'playlist', id: listParam };
        }
        if (url.pathname.startsWith('/playlist') && listParam) {
          return { type: 'playlist', id: listParam };
        }
        if (vParam) {
          return { type: 'video', id: vParam };
        }
        if (url.hostname.includes('youtu.be')) {
          const seg = url.pathname.replace(/^\/+/, '').split('/')[0];
          if (seg) return { type: 'video', id: seg };
        }
        const liveOrEmbed = url.pathname.match(/\/(?:live|embed|shorts)\/([a-zA-Z0-9_-]{11})/);
        if (liveOrEmbed) {
          return { type: 'video', id: liveOrEmbed[1] };
        }
        if (listParam) {
          return { type: 'playlist', id: listParam };
        }
      }
    } catch (_) {
      // Fall through to raw ID matching
    }

    // Playlist prefixes (PL, OLAK5uy_, UU, FL, RD, LL)
    if (preferredType === 'playlist' || /^(PL|UU|OLAK|FL|RD)[a-zA-Z0-9_-]{8,}$/.test(trimmed)) {
      return { type: 'playlist', id: trimmed };
    }

    // Standard 11-char video ID or direct fallback
    return { type: 'video', id: trimmed };
  }

  function cloneDefaults() {
    return JSON.parse(JSON.stringify(DEFAULT_CHANNELS));
  }

  function loadChannels() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (!saved) return cloneDefaults();
      const parsed = JSON.parse(saved);
      if (parsed && Array.isArray(parsed.VHF) && Array.isArray(parsed.UHF) &&
          parsed.VHF.length > 0 && parsed.UHF.length > 0) {
        return parsed;
      }
    } catch (_) {
      // Ignore storage errors and return factory presets
    }
    return cloneDefaults();
  }

  function saveChannels(banks) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(banks));
    } catch (_) {
      // Ignore quota errors
    }
  }

  function resetChannels() {
    const defaults = cloneDefaults();
    saveChannels(defaults);
    return defaults;
  }

  global.PocketChannels = {
    DEFAULT_CHANNELS,
    computeFrequency,
    parseYouTubeSource,
    loadChannels,
    saveChannels,
    resetChannels
  };
})(window);
