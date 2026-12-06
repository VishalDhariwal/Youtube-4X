# YouTube Speed 4X - Fine Playback Controller

A lightweight Chrome Extension (Manifest V3) for adjusting video playback speed from **0.2x up to 4.0x** in **0.1x** increments (`2.1x`, `2.2x`, `2.3x`, `2.4x`, `2.5x`, `3.1x`, `3.2x`, `3.3x`, `3.4x`, ..., `4.0x`) on YouTube and any HTML5 video player.

## Features

- **Fine-grained speed up to 4.0x**: Supports `0.1x` steps (plus `-0.25`/`+0.25` and custom numeric entry). Note: Chromium preserves audio pitch/playback up to `4.0x`.
- **Native YouTube Player Control**: Adds a speed pill right in YouTube's player control bar (works in fullscreen too) with a compact speed popover.
- **Scroll-wheel speed control**: Scroll up/down over the player speed pill to nudge speed by `±0.1x`.
- **Keyboard shortcuts** (ignored while typing in search or comments):
  - `[` : Decrease speed by `0.1x`
  - `]` : Increase speed by `0.1x`
  - `\` : Toggle between `1.0x` and your last boosted speed
- **YouTube SPA & Ad aware**: Maintains your chosen speed across YouTube video navigation and pauses enforcement during ads, restoring your speed once the ad finishes.
- **Toolbar Popup**: Quick slider, `0.1x` / `0.25x` step buttons, preset grid (`1.0x`–`4.0x`), custom input, and persistence/overlay toggles.

## How to Load in Chrome

1. Open `chrome://extensions` in Chrome.
2. Enable **Developer mode** (top-right toggle).
3. Click **Load unpacked**.
4. Select this folder: `/Users/vishaldhariwal/Code/Projects/Youtube 3X`.
5. Open YouTube (or any HTML5 video) and click the speed pill on the player bar or the extension icon in Chrome's toolbar.
