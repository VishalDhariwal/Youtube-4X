(function () {
  'use strict';

  const {
    DEFAULT_SETTINGS,
    clampSpeed,
    stepSpeed,
    formatSpeed
  } = window.Speed4XUtils;

  const els = {
    app: document.getElementById('app'),
    resetBtn: document.getElementById('resetBtn'),
    speedValue: document.getElementById('speedValue'),
    minusBtn: document.getElementById('minusBtn'),
    plusBtn: document.getElementById('plusBtn'),
    speedSlider: document.getElementById('speedSlider')
  };

  let state = { ...DEFAULT_SETTINGS };
  let activeTabId = null;

  function renderUI() {
    const speed = clampSpeed(state.speed);
    els.speedValue.textContent = formatSpeed(speed);
    els.speedSlider.value = String(speed);
  }

  async function sendToActiveTab(payload) {
    if (!activeTabId) return null;
    try {
      return await chrome.tabs.sendMessage(activeTabId, payload);
    } catch {
      return null;
    }
  }

  async function setSpeed(rawSpeed) {
    const speed = clampSpeed(rawSpeed);
    state.speed = speed;
    if (Math.abs(speed - 1.0) >= 0.01) {
      state.lastNonOneSpeed = speed;
    }
    renderUI();

    await chrome.storage.local.set({
      speed,
      lastNonOneSpeed: state.lastNonOneSpeed
    });

    await sendToActiveTab({
      type: 'SET_SPEED',
      speed,
      showToast: false
    });
  }

  function bindEvents() {
    els.resetBtn.addEventListener('click', () => setSpeed(1.0));

    els.minusBtn.addEventListener('click', () => {
      setSpeed(stepSpeed(state.speed, -state.step));
    });

    els.plusBtn.addEventListener('click', () => {
      setSpeed(stepSpeed(state.speed, state.step));
    });

    els.speedSlider.addEventListener('input', () => {
      setSpeed(parseFloat(els.speedSlider.value));
    });

    els.app.addEventListener('wheel', (e) => {
      e.preventDefault();
      const direction = e.deltaY < 0 ? 1 : -1;
      setSpeed(stepSpeed(state.speed, direction * state.step));
    }, { passive: false });

    chrome.storage.onChanged.addListener((changes, areaName) => {
      if (areaName !== 'local') return;
      if (changes.speed) {
        state.speed = clampSpeed(changes.speed.newValue);
        renderUI();
      }
    });
  }

  async function init() {
    bindEvents();

    const stored = await chrome.storage.local.get(Object.keys(DEFAULT_SETTINGS));
    state = { ...DEFAULT_SETTINGS, ...stored };
    state.speed = clampSpeed(state.speed);

    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab && tab.id) {
      activeTabId = tab.id;
      let status = await sendToActiveTab({ type: 'GET_STATUS' });
      if (!status) {
        try {
          await chrome.scripting.insertCSS({
            target: { tabId: activeTabId, allFrames: true },
            files: ['content/content.css']
          });
          await chrome.scripting.executeScript({
            target: { tabId: activeTabId, allFrames: true },
            files: ['shared/speed-utils.js', 'content/content.js']
          });
          status = await sendToActiveTab({ type: 'GET_STATUS' });
        } catch {
          // Restricted URL
        }
      }
      if (status) {
        state.speed = clampSpeed(status.speed);
      }
    }

    renderUI();
  }

  init();
})();
