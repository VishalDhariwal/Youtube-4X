(function (global) {
  'use strict';

  const MIN_SPEED = 0.2;
  const MAX_SPEED = 4.0;
  const DEFAULT_SPEED = 1.0;
  const DEFAULT_STEP = 0.1;

  const DEFAULT_SETTINGS = Object.freeze({
    speed: DEFAULT_SPEED,
    lastNonOneSpeed: 2.0,
    persistSpeed: true,
    showOverlay: true,
    shortcutsEnabled: true,
    step: DEFAULT_STEP
  });

  function roundSpeed(value) {
    return Math.round(value * 10) / 10;
  }

  function clampSpeed(value) {
    const parsed = typeof value === 'number' ? value : parseFloat(value);
    if (!Number.isFinite(parsed)) {
      return DEFAULT_SPEED;
    }
    const clamped = Math.min(MAX_SPEED, Math.max(MIN_SPEED, parsed));
    return roundSpeed(clamped);
  }

  function stepSpeed(currentSpeed, delta) {
    const base = clampSpeed(currentSpeed);
    const step = typeof delta === 'number' && Number.isFinite(delta) ? delta : 0;
    return clampSpeed(base + step);
  }

  function formatSpeed(value, withUnit = true) {
    const speed = clampSpeed(value);
    const text = speed.toFixed(1);
    return withUnit ? `${text}x` : text;
  }

  function formatBadgeText(value) {
    const speed = clampSpeed(value);
    if (Math.abs(speed - 1.0) < 0.05) {
      return '';
    }
    return formatSpeed(speed, true);
  }

  const api = {
    MIN_SPEED,
    MAX_SPEED,
    DEFAULT_SPEED,
    DEFAULT_STEP,
    DEFAULT_SETTINGS,
    roundSpeed,
    clampSpeed,
    stepSpeed,
    formatSpeed,
    formatBadgeText
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (global) {
    global.Speed4XUtils = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
