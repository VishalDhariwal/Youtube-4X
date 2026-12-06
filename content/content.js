(function () {
  'use strict';

  if (typeof window.__yt4xCleanup === 'function') {
    try {
      window.__yt4xCleanup();
    } catch {
      // Ignore cleanup errors from previous instance
    }
  }

  const Utils = window.Speed4XUtils;
  if (!Utils) return;

  const {
    MIN_SPEED,
    MAX_SPEED,
    DEFAULT_SPEED,
    DEFAULT_SETTINGS,
    clampSpeed,
    stepSpeed,
    formatSpeed
  } = Utils;

  let destroyed = false;
  let settings = { ...DEFAULT_SETTINGS };
  let isApplyingRate = false;
  let popoverOpen = false;
  let toastTimer = null;
  let scanTimer = null;

  const trackedVideos = new WeakSet();
  const observedPlayers = new WeakSet();
  const cleanupCallbacks = [];

  const isYouTube = location.hostname.includes('youtube.com');

  function addTrackedListener(target, type, handler, options) {
    target.addEventListener(type, handler, options);
    cleanupCallbacks.push(() => target.removeEventListener(type, handler, options));
  }

  function isAdPlaying(video) {
    if (!isYouTube || !video) return false;
    const player = video.closest('.html5-video-player');
    return Boolean(player && player.classList.contains('ad-showing'));
  }

  function getAllVideos() {
    return Array.from(document.querySelectorAll('video'));
  }

  function getPrimaryVideo() {
    const videos = getAllVideos();
    if (videos.length === 0) return null;
    const playing = videos.find((v) => !v.paused && v.readyState > 0 && v.offsetWidth > 0);
    if (playing) return playing;
    const visible = videos.find((v) => v.offsetWidth >= 180 && v.offsetHeight >= 100);
    return visible || videos[0];
  }

  function applySpeedToVideo(video, speed) {
    if (destroyed || !video || isAdPlaying(video)) return;
    const clamped = clampSpeed(speed);
    if (
      Math.abs(video.playbackRate - clamped) < 0.01 &&
      Math.abs(video.defaultPlaybackRate - clamped) < 0.01
    ) {
      return;
    }

    isApplyingRate = true;
    try {
      video.defaultPlaybackRate = clamped;
      video.playbackRate = clamped;
    } finally {
      isApplyingRate = false;
    }
  }

  function applySpeedToAllVideos(speed) {
    const clamped = clampSpeed(speed);
    for (const video of getAllVideos()) {
      applySpeedToVideo(video, clamped);
    }
  }

  function persistSpeed(speed, showToastFlag = false) {
    if (destroyed) return;
    const clamped = clampSpeed(speed);
    settings.speed = clamped;
    if (Math.abs(clamped - 1.0) >= 0.05) {
      settings.lastNonOneSpeed = clamped;
    }

    applySpeedToAllVideos(clamped);
    updateAllUI();

    if (showToastFlag) {
      showToast(formatSpeed(clamped));
    }

    chrome.storage.local.set({
      speed: clamped,
      lastNonOneSpeed: settings.lastNonOneSpeed
    });
    chrome.runtime.sendMessage({ type: 'SPEED_CHANGED', speed: clamped }).catch(() => {});
  }

  function bindVideo(video) {
    if (destroyed || !video || trackedVideos.has(video)) return;
    trackedVideos.add(video);

    const enforce = () => {
      if (destroyed || isApplyingRate) return;
      applySpeedToVideo(video, settings.speed);
    };

    const onRateChange = () => {
      if (destroyed || isApplyingRate || isAdPlaying(video)) return;
      if (Math.abs(video.playbackRate - settings.speed) > 0.01) {
        queueMicrotask(() => applySpeedToVideo(video, settings.speed));
      }
    };

    addTrackedListener(video, 'ratechange', onRateChange);
    addTrackedListener(video, 'loadedmetadata', enforce);
    addTrackedListener(video, 'canplay', enforce);
    addTrackedListener(video, 'play', enforce);
    addTrackedListener(video, 'playing', enforce);

    if (isYouTube) {
      const player = video.closest('.html5-video-player');
      if (player && !observedPlayers.has(player)) {
        observedPlayers.add(player);
        const classObserver = new MutationObserver(() => {
          if (!destroyed && !player.classList.contains('ad-showing')) {
            applySpeedToVideo(video, settings.speed);
          }
        });
        classObserver.observe(player, { attributes: true, attributeFilter: ['class'] });
        cleanupCallbacks.push(() => classObserver.disconnect());
      }
    }

    applySpeedToVideo(video, settings.speed);
  }

  function scanVideos() {
    if (destroyed) return;
    for (const video of getAllVideos()) {
      bindVideo(video);
    }
    ensurePlayerUI();
  }

  /* ---------------- UI: Toast, YouTube Control Button, Floating HUD, Popover ---------------- */

  function getToastContainer() {
    if (isYouTube) {
      const ytPlayer =
        document.querySelector('#movie_player.html5-video-player') ||
        document.querySelector('.html5-video-player');
      if (ytPlayer) return { container: ytPlayer, fixed: false };
    }
    return { container: document.body, fixed: true };
  }

  function showToast(text) {
    if (destroyed || !settings.showOverlay) return;
    const { container, fixed } = getToastContainer();
    if (!container) return;

    let toast = container.querySelector(':scope > .yt4x-toast');
    if (!toast) {
      toast = document.createElement('div');
      toast.className = 'yt4x-toast';
      container.appendChild(toast);
    }

    toast.classList.toggle('yt4x-toast-fixed', fixed);
    toast.textContent = text;
    toast.classList.add('yt4x-visible');

    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast.classList.remove('yt4x-visible');
    }, 850);
  }

  function buildPopoverContent(popover) {
    popover.replaceChildren();

    const header = document.createElement('div');
    header.className = 'yt4x-pop-header';

    const readout = document.createElement('div');
    readout.className = 'yt4x-pop-readout';
    readout.dataset.yt4xReadout = 'true';

    const resetBtn = document.createElement('button');
    resetBtn.type = 'button';
    resetBtn.className = 'yt4x-pop-reset';
    resetBtn.textContent = '1.0x';
    resetBtn.title = 'Reset to 1.0x';
    resetBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      persistSpeed(1.0, false);
    });

    header.appendChild(readout);
    header.appendChild(resetBtn);
    popover.appendChild(header);

    const controls = document.createElement('div');
    controls.className = 'yt4x-pop-controls';

    const minusBtn = document.createElement('button');
    minusBtn.type = 'button';
    minusBtn.className = 'yt4x-step-btn';
    minusBtn.textContent = '−';
    minusBtn.title = 'Decrease speed by 0.1x';
    minusBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      persistSpeed(stepSpeed(settings.speed, -settings.step), false);
    });

    const slider = document.createElement('input');
    slider.type = 'range';
    slider.className = 'yt4x-slider';
    slider.min = String(MIN_SPEED);
    slider.max = String(MAX_SPEED);
    slider.step = '0.1';
    slider.dataset.yt4xSlider = 'true';
    slider.addEventListener('input', (e) => {
      e.stopPropagation();
      persistSpeed(parseFloat(slider.value), false);
    });

    const plusBtn = document.createElement('button');
    plusBtn.type = 'button';
    plusBtn.className = 'yt4x-step-btn';
    plusBtn.textContent = '+';
    plusBtn.title = 'Increase speed by 0.1x';
    plusBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      persistSpeed(stepSpeed(settings.speed, settings.step), false);
    });

    controls.appendChild(minusBtn);
    controls.appendChild(slider);
    controls.appendChild(plusBtn);
    popover.appendChild(controls);

    popover.addEventListener('wheel', handleWheelAdjust, { passive: false });
    popover.addEventListener('click', (e) => e.stopPropagation());
    popover.addEventListener('keydown', (e) => e.stopPropagation());
  }

  function getOrCreatePopover(hostContainer, isFloating) {
    let popover = hostContainer.querySelector(':scope > .yt4x-popover');
    if (popover && !popover.dataset.yt4xMinimal) {
      popover.remove();
      popover = null;
    }
    if (!popover) {
      popover = document.createElement('div');
      popover.className = 'yt4x-popover';
      popover.dataset.yt4xMinimal = '1';
      popover.hidden = !popoverOpen;
      buildPopoverContent(popover);
      hostContainer.appendChild(popover);
    }
    popover.classList.toggle('yt4x-popover-floating', isFloating);
    return popover;
  }

  function handleWheelAdjust(e) {
    e.preventDefault();
    e.stopPropagation();
    const direction = e.deltaY < 0 ? 1 : -1;
    persistSpeed(stepSpeed(settings.speed, direction * settings.step), true);
  }

  function ensureYouTubeControlButton() {
    const ytPlayer =
      document.querySelector('#movie_player.html5-video-player') ||
      document.querySelector('.html5-video-player');
    const rightControls = ytPlayer ? ytPlayer.querySelector('.ytp-right-controls') : null;
    if (!rightControls || !ytPlayer) return false;

    const existingFloating = document.querySelector('.yt4x-floating-hud');
    if (existingFloating) existingFloating.remove();

    let btn = rightControls.querySelector('.yt4x-yt-btn');
    if (!btn) {
      btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ytp-button yt4x-yt-btn';
      btn.title = 'Playback Speed (0.2x – 4.0x) • Scroll to adjust';

      const pill = document.createElement('span');
      pill.className = 'yt4x-yt-btn-pill';
      btn.appendChild(pill);

      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        popoverOpen = !popoverOpen;
        updateAllUI();
      });
      btn.addEventListener('wheel', handleWheelAdjust, { passive: false });

      rightControls.insertBefore(btn, rightControls.firstChild);
    }

    getOrCreatePopover(ytPlayer, false);
    return true;
  }

  function ensureFloatingHUD() {
    if (!settings.showOverlay) {
      const existing = document.querySelector('.yt4x-floating-hud');
      if (existing) existing.remove();
      return;
    }

    const video = getPrimaryVideo();
    if (!video || video.offsetWidth < 180 || video.offsetHeight < 100) return;

    let hud = document.querySelector('.yt4x-floating-hud');
    if (!hud) {
      hud = document.createElement('div');
      hud.className = 'yt4x-floating-hud';

      const pill = document.createElement('button');
      pill.type = 'button';
      pill.className = 'yt4x-floating-pill';
      pill.title = 'Playback Speed (0.2x – 4.0x) • Scroll to adjust';
      pill.addEventListener('click', (e) => {
        e.stopPropagation();
        popoverOpen = !popoverOpen;
        updateAllUI();
      });
      pill.addEventListener('wheel', handleWheelAdjust, { passive: false });

      hud.appendChild(pill);
      getOrCreatePopover(hud, true);
      document.body.appendChild(hud);
    }
  }

  function ensurePlayerUI() {
    if (destroyed) return;
    if (!settings.showOverlay) {
      document.querySelectorAll('.yt4x-yt-btn, .yt4x-floating-hud').forEach((el) => el.remove());
      document.querySelectorAll('.yt4x-popover').forEach((p) => {
        p.hidden = true;
      });
      return;
    }

    if (isYouTube && ensureYouTubeControlButton()) {
      updateAllUI();
      return;
    }

    if (window === window.top) {
      ensureFloatingHUD();
      updateAllUI();
    }
  }

  function updateAllUI() {
    if (destroyed) return;
    const formatted = formatSpeed(settings.speed);
    const isBoosted = Math.abs(settings.speed - 1.0) >= 0.05;

    document.querySelectorAll('.yt4x-yt-btn').forEach((btn) => {
      btn.classList.toggle('yt4x-active', isBoosted);
      const pill = btn.querySelector('.yt4x-yt-btn-pill');
      if (pill) pill.textContent = formatted;
    });

    document.querySelectorAll('.yt4x-floating-hud').forEach((hud) => {
      hud.classList.toggle('yt4x-open', popoverOpen);
      const pill = hud.querySelector('.yt4x-floating-pill');
      if (pill) {
        pill.classList.toggle('yt4x-active', isBoosted);
        pill.textContent = `» ${formatted}`;
      }
    });

    document.querySelectorAll('.yt4x-popover').forEach((popover) => {
      popover.hidden = !popoverOpen;
      const readout = popover.querySelector('[data-yt4x-readout]');
      if (readout) readout.textContent = formatted;

      const slider = popover.querySelector('[data-yt4x-slider]');
      if (slider) slider.value = String(clampSpeed(settings.speed));
    });
  }

  /* ---------------- Keyboard Shortcuts ---------------- */

  function isEditableElement(el) {
    if (!el) return false;
    const tag = el.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
    if (el.isContentEditable) return true;
    return Boolean(el.closest('[contenteditable="true"], #contenteditable-root'));
  }

  addTrackedListener(document, 'keydown', (e) => {
    if (destroyed || !settings.shortcutsEnabled) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (isEditableElement(e.target) || isEditableElement(document.activeElement)) return;
    if (getAllVideos().length === 0) return;

    if (e.key === ']') {
      e.preventDefault();
      e.stopPropagation();
      persistSpeed(stepSpeed(settings.speed, settings.step), true);
    } else if (e.key === '[') {
      e.preventDefault();
      e.stopPropagation();
      persistSpeed(stepSpeed(settings.speed, -settings.step), true);
    } else if (e.key === '\\') {
      e.preventDefault();
      e.stopPropagation();
      const target = Math.abs(settings.speed - 1.0) < 0.05
        ? (settings.lastNonOneSpeed || 2.0)
        : 1.0;
      persistSpeed(target, true);
    }
  }, true);

  addTrackedListener(document, 'click', (e) => {
    if (destroyed || !popoverOpen) return;
    const target = e.target;
    if (
      target.closest('.yt4x-popover') ||
      target.closest('.yt4x-yt-btn') ||
      target.closest('.yt4x-floating-hud')
    ) {
      return;
    }
    popoverOpen = false;
    updateAllUI();
  });

  /* ---------------- Storage & Messaging Sync ---------------- */

  const onMessage = (message, _sender, sendResponse) => {
    if (destroyed || !message || !message.type) return;

    if (message.type === 'GET_STATUS') {
      const videos = getAllVideos();
      if (videos.length === 0 && window !== window.top) {
        return;
      }
      const video = getPrimaryVideo();
      sendResponse({
        hasVideo: Boolean(video),
        speed: settings.speed,
        actualRate: video ? clampSpeed(video.playbackRate) : settings.speed,
        settings
      });
      return;
    }

    if (message.type === 'SET_SPEED') {
      const clamped = clampSpeed(message.speed);
      settings.speed = clamped;
      if (Math.abs(clamped - 1.0) >= 0.05) {
        settings.lastNonOneSpeed = clamped;
      }
      applySpeedToAllVideos(clamped);
      updateAllUI();
      if (message.showToast) {
        showToast(formatSpeed(clamped));
      }
      sendResponse({ ok: true, speed: settings.speed });
      return;
    }

    if (message.type === 'UPDATE_SETTINGS') {
      settings = { ...settings, ...message.settings };
      ensurePlayerUI();
      applySpeedToAllVideos(settings.speed);
      updateAllUI();
      sendResponse({ ok: true });
    }
  };

  chrome.runtime.onMessage.addListener(onMessage);
  cleanupCallbacks.push(() => chrome.runtime.onMessage.removeListener(onMessage));

  const onStorageChanged = (changes, areaName) => {
    if (destroyed || areaName !== 'local') return;
    let shouldApply = false;
    let shouldRefreshUI = false;

    for (const [key, change] of Object.entries(changes)) {
      settings[key] = change.newValue;
      if (key === 'speed') shouldApply = true;
      if (key === 'showOverlay' || key === 'speed') shouldRefreshUI = true;
    }

    if (shouldApply) {
      settings.speed = clampSpeed(settings.speed);
      applySpeedToAllVideos(settings.speed);
    }
    if (shouldRefreshUI) {
      ensurePlayerUI();
      updateAllUI();
    }
  };

  chrome.storage.onChanged.addListener(onStorageChanged);
  cleanupCallbacks.push(() => chrome.storage.onChanged.removeListener(onStorageChanged));

  window.__yt4xCleanup = () => {
    destroyed = true;
    clearTimeout(toastTimer);
    clearTimeout(scanTimer);
    for (const fn of cleanupCallbacks) {
      try {
        fn();
      } catch {
        // Ignore teardown errors
      }
    }
    document.querySelectorAll('.yt4x-yt-btn, .yt4x-floating-hud, .yt4x-popover, .yt4x-toast')
      .forEach((el) => el.remove());
  };

  async function init() {
    const stored = await chrome.storage.local.get(Object.keys(DEFAULT_SETTINGS));
    if (destroyed) return;
    settings = { ...DEFAULT_SETTINGS, ...stored };
    settings.speed = clampSpeed(settings.speed);

    const scheduleScan = () => {
      if (destroyed || scanTimer) return;
      scanTimer = setTimeout(() => {
        scanTimer = null;
        scanVideos();
      }, 200);
    };

    try {
      scanVideos();
    } catch (err) {
      console.warn('[Speed 4X] Initial scan error:', err);
    }

    const observer = new MutationObserver(scheduleScan);
    observer.observe(document.documentElement, { childList: true, subtree: true });
    cleanupCallbacks.push(() => observer.disconnect());

    if (isYouTube) {
      const onNav = () => setTimeout(scanVideos, 150);
      addTrackedListener(window, 'yt-navigate-finish', onNav);
      addTrackedListener(window, 'yt-page-data-updated', onNav);
    }
  }

  init();
})();
