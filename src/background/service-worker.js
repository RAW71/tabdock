import { DEFAULT_RULES, DEFAULT_SETTINGS, STORAGE_KEYS } from '../core/defaults.js';
import { openOrFocusManagerTab, openOrFocusManagerWindow } from '../core/tab-actions.js';

let activityCache = null;
let flushTimer = null;

async function ensureInitialized() {
  const data = await chrome.storage.local.get([
    STORAGE_KEYS.RULES,
    STORAGE_KEYS.SETTINGS,
    STORAGE_KEYS.ACTIVITY_MAP,
  ]);

  const updates = {};
  if (!Array.isArray(data[STORAGE_KEYS.RULES])) {
    updates[STORAGE_KEYS.RULES] = structuredClone(DEFAULT_RULES);
  }
  const settings = {
    ...DEFAULT_SETTINGS,
    ...(data[STORAGE_KEYS.SETTINGS] || {}),
  };
  if (!data[STORAGE_KEYS.SETTINGS]) {
    updates[STORAGE_KEYS.SETTINGS] = settings;
  }

  activityCache = { ...(data[STORAGE_KEYS.ACTIVITY_MAP] || {}) };
  const allTabs = await chrome.tabs.query({});
  const now = Date.now();
  const activeIds = new Set();

  for (const tab of allTabs) {
    const key = String(tab.id);
    activeIds.add(key);
    if (!activityCache[key] || tab.active) {
      activityCache[key] = now;
    }
  }

  for (const existingKey of Object.keys(activityCache)) {
    if (!activeIds.has(existingKey)) {
      delete activityCache[existingKey];
    }
  }

  updates[STORAGE_KEYS.ACTIVITY_MAP] = activityCache;
  await chrome.storage.local.set(updates);
  await applyActionClickBehavior(settings.defaultClickMode);
}

async function applyActionClickBehavior(mode = 'popup') {
  try {
    if (mode === 'sidepanel') {
      await chrome.action.setPopup({ popup: '' });
      if (chrome.sidePanel?.setPanelBehavior) {
        await chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
      }
    } else if (mode === 'window' || mode === 'tab') {
      await chrome.action.setPopup({ popup: '' });
      if (chrome.sidePanel?.setPanelBehavior) {
        await chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: false });
      }
    } else {
      await chrome.action.setPopup({ popup: 'src/ui/app.html?mode=popup' });
      if (chrome.sidePanel?.setPanelBehavior) {
        await chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: false });
      }
    }
  } catch (err) {
    console.warn('TabDock: failed to apply click mode behavior', err);
  }
}

function scheduleActivityFlush() {
  if (flushTimer) return;
  flushTimer = setTimeout(async () => {
    flushTimer = null;
    if (activityCache) {
      await chrome.storage.local.set({ [STORAGE_KEYS.ACTIVITY_MAP]: activityCache }).catch(() => {});
    }
  }, 600);
}

async function touchTabActivity(tabId) {
  if (tabId == null) return;
  if (!activityCache) {
    const data = await chrome.storage.local.get([STORAGE_KEYS.ACTIVITY_MAP]);
    activityCache = { ...(data[STORAGE_KEYS.ACTIVITY_MAP] || {}) };
  }
  activityCache[String(tabId)] = Date.now();
  scheduleActivityFlush();
}

async function cleanupRemovedTab(tabId) {
  const key = String(tabId);
  if (activityCache && key in activityCache) {
    delete activityCache[key];
    scheduleActivityFlush();
  }
  const data = await chrome.storage.local.get([STORAGE_KEYS.MANUAL_TAB_TAGS]);
  const tabTags = data[STORAGE_KEYS.MANUAL_TAB_TAGS];
  if (tabTags && key in tabTags) {
    delete tabTags[key];
    await chrome.storage.local.set({ [STORAGE_KEYS.MANUAL_TAB_TAGS]: tabTags }).catch(() => {});
  }
}

chrome.runtime.onInstalled.addListener(() => {
  ensureInitialized();
});

chrome.runtime.onStartup.addListener(() => {
  ensureInitialized();
});

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== 'local') return;
  if (changes[STORAGE_KEYS.SETTINGS]) {
    const next = changes[STORAGE_KEYS.SETTINGS].newValue || DEFAULT_SETTINGS;
    applyActionClickBehavior(next.defaultClickMode);
  }
});

chrome.action.onClicked.addListener(async () => {
  const data = await chrome.storage.local.get([STORAGE_KEYS.SETTINGS]);
  const mode = data[STORAGE_KEYS.SETTINGS]?.defaultClickMode || 'popup';
  if (mode === 'window') {
    await openOrFocusManagerWindow();
  } else if (mode === 'tab') {
    await openOrFocusManagerTab();
  }
});

chrome.commands.onCommand.addListener(async (command) => {
  if (command === 'open-window') {
    await openOrFocusManagerWindow();
  } else if (command === 'open-tab') {
    await openOrFocusManagerTab();
  }
});

chrome.tabs.onActivated.addListener(({ tabId }) => {
  touchTabActivity(tabId);
});

chrome.tabs.onCreated.addListener((tab) => {
  touchTabActivity(tab.id);
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
  if (changeInfo.status === 'complete' || changeInfo.audible !== undefined) {
    touchTabActivity(tabId);
  }
});

chrome.tabs.onRemoved.addListener((tabId) => {
  cleanupRemovedTab(tabId);
});
