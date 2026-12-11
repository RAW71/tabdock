import { DEFAULT_RULES, DEFAULT_SETTINGS, STORAGE_KEYS, TAG_COLORS, VALID_THEMES } from './defaults.js';
import { isSafeRegexPattern, normalizeTag, parseKeywordsInput } from './classifier.js';

const VALID_VIEWS = new Set(['apps', 'tags', 'windows', 'tasks']);
const VALID_CLICK_MODES = new Set(['popup', 'window', 'tab', 'sidepanel']);
const VALID_MATCH_MODES = new Set(['OR', 'AND']);
const VALID_SCOPES = new Set(['all', 'url', 'title']);
const VALID_COLORS = new Set(TAG_COLORS.map((c) => c.id));
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const MAX_IMPORT_BYTES = 1024 * 1024;
const SAFE_TAG_URL_RE = /^(?:https?|edge|chrome|file|about):/i;

function sanitizeSettings(raw = {}) {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_SETTINGS };
  return {
    theme: VALID_THEMES.has(raw.theme) ? raw.theme : DEFAULT_SETTINGS.theme,
    defaultView: VALID_VIEWS.has(raw.defaultView) ? raw.defaultView : DEFAULT_SETTINGS.defaultView,
    defaultClickMode: VALID_CLICK_MODES.has(raw.defaultClickMode)
      ? raw.defaultClickMode
      : DEFAULT_SETTINGS.defaultClickMode,
    tagMatchMode: VALID_MATCH_MODES.has(raw.tagMatchMode)
      ? raw.tagMatchMode
      : DEFAULT_SETTINGS.tagMatchMode,
    hideExtensionTabs:
      typeof raw.hideExtensionTabs === 'boolean'
        ? raw.hideExtensionTabs
        : DEFAULT_SETTINGS.hideExtensionTabs,
    confirmBulkClose:
      typeof raw.confirmBulkClose === 'boolean'
        ? raw.confirmBulkClose
        : DEFAULT_SETTINGS.confirmBulkClose,
  };
}

function sanitizeKeywords(rawKeywords) {
  return parseKeywordsInput(rawKeywords)
    .slice(0, 30)
    .filter((kw) => {
      if (kw.length > 120) return false;
      if (kw.length > 2 && kw.startsWith('/') && kw.endsWith('/')) {
        return isSafeRegexPattern(kw.slice(1, -1));
      }
      return true;
    });
}

function sanitizeRule(rawRule, index = 0) {
  if (!rawRule || typeof rawRule !== 'object') return null;
  const tag = normalizeTag(rawRule.tag);
  if (!tag || tag.length > 48) return null;
  const keywords = sanitizeKeywords(rawRule.keywords);
  if (keywords.length === 0) return null;

  const rawId = typeof rawRule.id === 'string' ? rawRule.id.replace(/[^a-zA-Z0-9_-]/g, '') : '';
  const id = rawId.slice(0, 64) || `rule-${Date.now()}-${index}`;

  return {
    id,
    tag,
    keywords,
    scope: VALID_SCOPES.has(rawRule.scope) ? rawRule.scope : 'all',
    color: VALID_COLORS.has(rawRule.color) ? rawRule.color : 'blue',
    enabled: rawRule.enabled !== false,
  };
}

function sanitizeAliases(rawAliases) {
  const clean = {};
  if (!rawAliases || typeof rawAliases !== 'object' || Array.isArray(rawAliases)) {
    return clean;
  }
  let count = 0;
  for (const [k, v] of Object.entries(rawAliases)) {
    if (count >= 150) break;
    if (FORBIDDEN_KEYS.has(k) || typeof v !== 'string') continue;
    const domain = k.trim().toLowerCase().slice(0, 100);
    const appName = v.trim().slice(0, 60);
    if (domain && appName) {
      clean[domain] = appName;
      count += 1;
    }
  }
  return clean;
}

function sanitizeManualUrlTags(rawMap) {
  const clean = {};
  if (!rawMap || typeof rawMap !== 'object' || Array.isArray(rawMap)) {
    return clean;
  }
  let count = 0;
  for (const [urlKey, tags] of Object.entries(rawMap)) {
    if (count >= 500) break;
    if (FORBIDDEN_KEYS.has(urlKey) || !SAFE_TAG_URL_RE.test(urlKey) || !Array.isArray(tags)) {
      continue;
    }
    const safeTags = [...new Set(tags.map((t) => normalizeTag(t)).filter(Boolean))].slice(0, 20);
    if (safeTags.length > 0) {
      clean[urlKey.slice(0, 2048)] = safeTags;
      count += 1;
    }
  }
  return clean;
}

function getStorageArea() {
  if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
    return chrome.storage.local;
  }
  return null;
}

const memoryFallback = new Map();

async function storageGet(keys) {
  const area = getStorageArea();
  if (area) {
    return area.get(keys);
  }
  const result = {};
  for (const k of keys) {
    if (memoryFallback.has(k)) result[k] = memoryFallback.get(k);
  }
  return result;
}

async function storageSet(values) {
  const area = getStorageArea();
  if (area) {
    return area.set(values);
  }
  for (const [k, v] of Object.entries(values)) {
    memoryFallback.set(k, v);
  }
}

export async function loadProfileState() {
  const data = await storageGet([
    STORAGE_KEYS.RULES,
    STORAGE_KEYS.MANUAL_TAGS,
    STORAGE_KEYS.MANUAL_TAB_TAGS,
    STORAGE_KEYS.APP_ALIASES,
    STORAGE_KEYS.WINDOW_NAMES,
    STORAGE_KEYS.SETTINGS,
    STORAGE_KEYS.ACTIVITY_MAP,
  ]);

  let rules = data[STORAGE_KEYS.RULES];
  if (!Array.isArray(rules)) {
    rules = structuredClone(DEFAULT_RULES);
    await storageSet({ [STORAGE_KEYS.RULES]: rules });
  }

  const settings = sanitizeSettings(data[STORAGE_KEYS.SETTINGS]);

  return {
    rules,
    manualUrlTags: data[STORAGE_KEYS.MANUAL_TAGS] || {},
    manualTabTags: data[STORAGE_KEYS.MANUAL_TAB_TAGS] || {},
    customAliases: data[STORAGE_KEYS.APP_ALIASES] || {},
    windowNames: data[STORAGE_KEYS.WINDOW_NAMES] || {},
    settings,
    activityMap: data[STORAGE_KEYS.ACTIVITY_MAP] || {},
  };
}

export async function saveSettings(partial) {
  const current = await storageGet([STORAGE_KEYS.SETTINGS]);
  const next = sanitizeSettings({
    ...(current[STORAGE_KEYS.SETTINGS] || {}),
    ...(partial || {}),
  });
  await storageSet({ [STORAGE_KEYS.SETTINGS]: next });
  return next;
}

export async function saveRules(rules) {
  await storageSet({ [STORAGE_KEYS.RULES]: rules });
  return rules;
}

export async function upsertRule(ruleInput) {
  const { rules } = await loadProfileState();
  const normalizedTag = normalizeTag(ruleInput.tag);
  if (!normalizedTag) {
    throw new Error('Please enter a valid #tag name.');
  }

  const rawKeywords = parseKeywordsInput(ruleInput.keywords);
  for (const kw of rawKeywords) {
    if (kw.length > 2 && kw.startsWith('/') && kw.endsWith('/')) {
      if (!isSafeRegexPattern(kw.slice(1, -1))) {
        throw new Error(`Unsafe or invalid regex pattern: ${kw}`);
      }
    }
  }

  const keywords = sanitizeKeywords(rawKeywords);
  if (keywords.length === 0) {
    throw new Error('Please enter at least one valid keyword or domain.');
  }

  const id = ruleInput.id || `rule-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const entry = sanitizeRule(
    {
      id,
      tag: normalizedTag,
      keywords,
      scope: ruleInput.scope,
      color: ruleInput.color,
      enabled: ruleInput.enabled,
    },
    0
  );

  const existingIndex = rules.findIndex((r) => r.id === entry.id);
  const next = [...rules];
  if (existingIndex >= 0) {
    next[existingIndex] = entry;
  } else {
    next.unshift(entry);
  }

  await saveRules(next);
  return next;
}

export async function deleteRule(ruleId) {
  const { rules } = await loadProfileState();
  const next = rules.filter((r) => r.id !== ruleId);
  await saveRules(next);
  return next;
}

export async function resetDefaultRules() {
  const defaults = structuredClone(DEFAULT_RULES);
  await saveRules(defaults);
  return defaults;
}

export async function addManualTag(tab, rawTag) {
  const normalized = normalizeTag(rawTag);
  if (!normalized) return null;

  const { manualUrlTags, manualTabTags } = await loadProfileState();
  const key = normalized.toLowerCase();

  if (tab.url && SAFE_TAG_URL_RE.test(tab.url)) {
    const existing = Array.isArray(manualUrlTags[tab.url]) ? manualUrlTags[tab.url] : [];
    if (!existing.some((t) => t.toLowerCase() === key)) {
      manualUrlTags[tab.url] = [...existing, normalized];
      await storageSet({ [STORAGE_KEYS.MANUAL_TAGS]: manualUrlTags });
    }
  } else if (tab.id != null) {
    const idKey = String(tab.id);
    const existing = Array.isArray(manualTabTags[idKey]) ? manualTabTags[idKey] : [];
    if (!existing.some((t) => t.toLowerCase() === key)) {
      manualTabTags[idKey] = [...existing, normalized];
      await storageSet({ [STORAGE_KEYS.MANUAL_TAB_TAGS]: manualTabTags });
    }
  }

  return normalized;
}

export async function removeManualTag(tab, rawTag) {
  const key = normalizeTag(rawTag).toLowerCase();
  if (!key) return;

  const { manualUrlTags, manualTabTags } = await loadProfileState();

  if (tab.url && Array.isArray(manualUrlTags[tab.url])) {
    const filtered = manualUrlTags[tab.url].filter((t) => t.toLowerCase() !== key);
    if (filtered.length > 0) {
      manualUrlTags[tab.url] = filtered;
    } else {
      delete manualUrlTags[tab.url];
    }
    await storageSet({ [STORAGE_KEYS.MANUAL_TAGS]: manualUrlTags });
  }

  const idKey = String(tab.id);
  if (Array.isArray(manualTabTags[idKey])) {
    const filtered = manualTabTags[idKey].filter((t) => t.toLowerCase() !== key);
    if (filtered.length > 0) {
      manualTabTags[idKey] = filtered;
    } else {
      delete manualTabTags[idKey];
    }
    await storageSet({ [STORAGE_KEYS.MANUAL_TAB_TAGS]: manualTabTags });
  }
}

export async function saveCustomAliases(aliases) {
  const clean = sanitizeAliases(aliases);
  await storageSet({ [STORAGE_KEYS.APP_ALIASES]: clean });
  return clean;
}

export async function setWindowCustomName(windowId, name) {
  const { windowNames } = await loadProfileState();
  const next = { ...windowNames };
  const trimmed = (name || '').trim().slice(0, 60);
  const key = String(windowId);
  if (!FORBIDDEN_KEYS.has(key)) {
    if (trimmed) {
      next[key] = trimmed;
    } else {
      delete next[key];
    }
  }
  await storageSet({ [STORAGE_KEYS.WINDOW_NAMES]: next });
  return next;
}

export async function exportProfileConfig() {
  const state = await loadProfileState();
  return JSON.stringify(
    {
      schema: 'tabdock-config-v1',
      exportedAt: new Date().toISOString(),
      rules: state.rules,
      manualUrlTags: state.manualUrlTags,
      customAliases: state.customAliases,
      settings: state.settings,
    },
    null,
    2
  );
}

export async function importProfileConfig(rawJson) {
  if (typeof rawJson === 'string' && rawJson.length > MAX_IMPORT_BYTES) {
    throw new Error('Configuration file exceeds 1 MB limit.');
  }
  const parsed = typeof rawJson === 'string' ? JSON.parse(rawJson) : rawJson;
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Invalid JSON configuration file.');
  }
  if (
    parsed.schema &&
    parsed.schema !== 'tabdock-config-v1' &&
    parsed.schema !== 'browser-007-config-v1'
  ) {
    throw new Error('Unsupported configuration schema.');
  }

  const updates = {};
  if (Array.isArray(parsed.rules)) {
    updates[STORAGE_KEYS.RULES] = parsed.rules
      .slice(0, 200)
      .map((r, i) => sanitizeRule(r, i))
      .filter(Boolean);
  }
  if (parsed.manualUrlTags && typeof parsed.manualUrlTags === 'object') {
    updates[STORAGE_KEYS.MANUAL_TAGS] = sanitizeManualUrlTags(parsed.manualUrlTags);
  }
  if (parsed.customAliases && typeof parsed.customAliases === 'object') {
    updates[STORAGE_KEYS.APP_ALIASES] = sanitizeAliases(parsed.customAliases);
  }
  if (parsed.settings && typeof parsed.settings === 'object') {
    updates[STORAGE_KEYS.SETTINGS] = sanitizeSettings(parsed.settings);
  }
  await storageSet(updates);
  return loadProfileState();
}
