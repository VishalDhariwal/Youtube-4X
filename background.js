importScripts('shared/speed-utils.js');

const { DEFAULT_SETTINGS, clampSpeed, formatBadgeText } = self.Speed4XUtils;

function updateBadge(speed) {
  const text = formatBadgeText(speed);
  chrome.action.setBadgeText({ text });
  if (text) {
    chrome.action.setBadgeBackgroundColor({ color: '#d91b2e' });
    if (chrome.action.setBadgeTextColor) {
      chrome.action.setBadgeTextColor({ color: '#ffffff' });
    }
  }
}

async function injectIntoOpenYouTubeTabs() {
  try {
    const tabs = await chrome.tabs.query({ url: ['*://*.youtube.com/*'] });
    for (const tab of tabs) {
      if (!tab.id) continue;
      try {
        await chrome.scripting.insertCSS({
          target: { tabId: tab.id, allFrames: true },
          files: ['content/content.css']
        });
        await chrome.scripting.executeScript({
          target: { tabId: tab.id, allFrames: true },
          files: ['shared/speed-utils.js', 'content/content.js']
        });
      } catch {
        // Ignore restricted/discarded tabs
      }
    }
  } catch {
    // Ignore query errors
  }
}

chrome.runtime.onInstalled.addListener(async () => {
  const existing = await chrome.storage.local.get(Object.keys(DEFAULT_SETTINGS));
  const toSet = {};
  for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) {
    if (existing[key] === undefined) {
      toSet[key] = value;
    }
  }
  if (Object.keys(toSet).length > 0) {
    await chrome.storage.local.set(toSet);
  }
  const currentSpeed = clampSpeed(existing.speed ?? DEFAULT_SETTINGS.speed);
  updateBadge(currentSpeed);
  await injectIntoOpenYouTubeTabs();
});

chrome.runtime.onStartup.addListener(async () => {
  const { speed } = await chrome.storage.local.get({ speed: DEFAULT_SETTINGS.speed });
  updateBadge(clampSpeed(speed));
});

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== 'local') return;
  if (changes.speed) {
    updateBadge(clampSpeed(changes.speed.newValue));
  }
});

chrome.runtime.onMessage.addListener((message) => {
  if (message && message.type === 'SPEED_CHANGED' && typeof message.speed === 'number') {
    updateBadge(clampSpeed(message.speed));
  }
});
