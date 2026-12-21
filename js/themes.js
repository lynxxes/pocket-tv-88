/* ==========================================================================
   POCKET-TV 88 — 14 CHASSIS THEMES & 13 SCREEN PHOSPHOR/GLASS THEMES
   ========================================================================== */

(function (global) {
  'use strict';

  const CHASSIS_THEMES = [
    { id: 'watchman-slate', name: 'Watchman Slate', swatch: 'linear-gradient(135deg, #545b66, #2c3139)', metaColor: '#2c3139' },
    { id: 'atomic-purple', name: 'Smoked 90s Purple', swatch: 'linear-gradient(135deg, #644b8a, #261a3d)', metaColor: '#261a3d' },
    { id: 'safety-yellow', name: 'Safety Yellow', swatch: 'linear-gradient(135deg, #f2c82b, #bd900c)', metaColor: '#c49810' },
    { id: 'cream-1984', name: '1984 Matte Cream', swatch: 'linear-gradient(135deg, #e2dbcb, #b5ac98)', metaColor: '#bdb4a0' },
    { id: 'brushed-titanium', name: 'Brushed Titanium', swatch: 'linear-gradient(135deg, #b8c2cc, #66707c)', metaColor: '#6d7784' },
    { id: 'stealth-black', name: 'Stealth Black', swatch: 'linear-gradient(135deg, #2b2e34, #0f1013)', metaColor: '#121417' },
    { id: 'seafoam-pastel', name: 'Seafoam Pastel', swatch: 'linear-gradient(135deg, #9dd6c8, #629f93)', metaColor: '#6ba89c' },
    { id: 'ice-blue', name: 'Translucent Ice', swatch: 'linear-gradient(135deg, #5090c2, #1f4a70)', metaColor: '#224f78' },
    { id: 'burnt-orange', name: 'Burnt Orange', swatch: 'linear-gradient(135deg, #db622c, #913610)', metaColor: '#9c3b13' },
    { id: 'olive-field', name: 'Olive Field Unit', swatch: 'linear-gradient(135deg, #616a49, #363c27)', metaColor: '#3c432b' },
    { id: 'burgundy-velvet', name: 'Burgundy Velvet', swatch: 'linear-gradient(135deg, #782e3f, #40141f)', metaColor: '#481723' },
    { id: 'terminal-charcoal', name: 'CRT Charcoal', swatch: 'linear-gradient(135deg, #3e4447, #1e2224)', metaColor: '#222629' },
    { id: 'famicom-maroon', name: 'Tokyo Arcade', swatch: 'linear-gradient(135deg, #ece5d5 50%, #8a2330 50%)', metaColor: '#8a2330' },
    { id: 'champagne-gold', name: 'Champagne Gold', swatch: 'linear-gradient(135deg, #d6c8a8, #948361)', metaColor: '#9c8b68' }
  ];

  const SCREEN_THEMES = [
    { id: 'natural-crt', name: 'Natural Color CRT', swatch: 'linear-gradient(135deg, #3a8ee6, #32c96c, #f05a40)' },
    { id: 'monochrome-bw', name: 'Monochrome B&W', swatch: 'linear-gradient(135deg, #e6edf2, #4d5459)' },
    { id: 'p31-green', name: 'P31 Green Phosphor', swatch: 'linear-gradient(135deg, #5aff80, #0c4d1b)' },
    { id: 'amber-monitor', name: 'Amber Monitor', swatch: 'linear-gradient(135deg, #ffb83d, #6b3b00)' },
    { id: 'cool-lcd', name: 'Cool Blue-White LCD', swatch: 'linear-gradient(135deg, #9be0ff, #2f6c8a)' },
    { id: 'sepia-archive', name: 'Sepia Archive', swatch: 'linear-gradient(135deg, #d6b687, #5c4223)' },
    { id: 'arcade-scanline', name: 'Heavy Arcade CRT', swatch: 'repeating-linear-gradient(0deg, #101018 0 2px, #ff3d81 2px 4px)' },
    { id: 'trinitron-grille', name: 'Trinitron Grille', swatch: 'repeating-linear-gradient(90deg, #ff4444 0 2px, #44ff66 2px 4px, #4488ff 4px 6px)' },
    { id: 'night-vision', name: 'Night Vision', swatch: 'linear-gradient(135deg, #00ff5e, #04290f)' },
    { id: 'faded-vhs', name: 'Faded VHS Tint', swatch: 'linear-gradient(135deg, #e88fb5, #72b3db)' },
    { id: 'warm-tungsten', name: 'Warm Tungsten', swatch: 'linear-gradient(135deg, #ffcb80, #8a5124)' },
    { id: 'raw-glass', name: 'Raw Clear Glass', swatch: 'linear-gradient(135deg, #ffffff, #8c98a4)' },
    { id: 'pocket-matrix', name: 'Dot-Matrix Olive', swatch: 'linear-gradient(135deg, #a8bd4b, #364512)' }
  ];

  global.PocketThemes = {
    CHASSIS_THEMES,
    SCREEN_THEMES
  };
})(window);
