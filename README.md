# POCKET-TV 88

A full-screen, mobile-first Progressive Web App (PWA) designed as a hyper-realistic, skeuomorphic late-1980s handheld pocket television wrapping the official **YouTube IFrame Player API**.

## Features
- **Skeuomorphic Late-80s Hardware Chassis:** Portrait-locked `100dvh` mobile layout with safe-area inset support and centered dark studio display on desktop, complete with corner micro-screws, telescopic chrome antenna, matte molded plastic grain, brushed aluminum trim, and device-tilt / pointer-responsive curved-glass specular reflections.
- **Compliant Recessed CRT Screen (`>= 280×210px`):** Chamfered dual-bevel frame, `pointer-events: none` phosphor scanlines, aperture grille, vignette, and 60fps HTML5 Canvas RF static-snow + horizontal-hold glitch bursts on channel/power transitions.
- **Backlit Monochrome LCD Strip & Speaker Grilles:** Dynamic backlight synced to the active CRT theme showing channel number, `VHF` / `UHF` band, simulated NTSC carrier frequency (`MHz`), 10-segment volume bar, and status (`ON AIR`, `TUNING`, `MUTED`, `STBY`, `NO SIG`).
- **Tactile Hardware Deck:** Knurled rotary tuning dial (drag rotation, wheel scroll, keyboard arrows), mechanical Power switch (unlocks Web Audio + mobile playback), VHF/UHF band toggle, volume rocker/wheel, and utility micro-buttons (`CH-`, `CH+`, `MUTE`, `ASPECT`, `OSD`, `AUDIO`, `CASE`, `CRT`).
- **14 Chassis Themes & 13 Screen Phosphor/Glass Themes:** Independently cyclable via hardware buttons or selectable directly inside the Tuner Bay.
- **Synthesized Web Audio SFX:** Mechanical relay clicks, tactile micro-button snaps, band switch clunks, rotary detent ticks, filtered RF static bursts, and optional CRT flyback hum.
- **Battery Compartment / Tuner Card Drawer:** Add, edit, or delete custom YouTube Video IDs, full YouTube URLs, or Playlist IDs per VHF/UHF bank (saved in `localStorage`), toggle Simulated Live Broadcast Mode, Auto-Skip, and Flyback Hum.
- **Resilient `NO SIGNAL` / SMPTE Color Bars Fallback:** Automatic fallback display if a video blocks embedding or goes offline, with manual skip/retry and optional auto-skip countdown.

## GitHub Pages Deployment
Zero build step required — pure Vanilla HTML, CSS, and JavaScript:
1. Push the contents of `pocket-tv-88/` to a GitHub repository (root or `/docs`).
2. Enable **GitHub Pages** in repository Settings → Pages.
3. Open on iOS Safari or Android Chrome and choose **Add to Home Screen** for full-screen standalone PWA mode.
