import { detectApp } from './app-detector.js';

/**
 * Normalizes a hashtag label while preserving display casing (e.g. "youtube" -> "#youtube", "#YouTube" -> "#YouTube").
 */
export function normalizeTag(raw) {
  if (!raw || typeof raw !== 'string') return '';
  const cleaned = raw
    .trim()
    .replace(/^#+/, '')
    .replace(/\s+/g, '-')
    .replace(/[^\p{L}\p{N}_-]/gu, '');
  if (!cleaned) return '';
  return `#${cleaned}`;
}

export function tagKey(tag) {
  return normalizeTag(tag).toLowerCase();
}

export function parseKeywordsInput(raw) {
  if (Array.isArray(raw)) {
    return raw.map((k) => String(k).trim()).filter(Boolean);
  }
  if (!raw || typeof raw !== 'string') return [];
  return raw
    .split(/[,\n]+/)
    .map((part) => part.trim())
    .filter(Boolean);
}

function getTabTextTargets(tab, appInfo) {
  const title = (tab.title || '').toLowerCase();
  const url = (tab.url || '').toLowerCase();
  const domain = (appInfo.domain || '').toLowerCase();
  const app = (appInfo.appName || '').toLowerCase();
  return {
    title,
    url,
    domain,
    app,
    all: `${title} ${url} ${domain} ${app}`,
  };
}

const MAX_REGEX_LENGTH = 120;
const MAX_HAYSTACK_LENGTH = 2048;
const SAFE_REGEX_CACHE = new Map();

/**
 * Rejects regex patterns likely to cause catastrophic backtracking (nested quantifiers or backreferences).
 */
export function isSafeRegexPattern(pattern) {
  if (!pattern || typeof pattern !== 'string' || pattern.length > MAX_REGEX_LENGTH) {
    return false;
  }
  // Reject backreferences (\1 .. \9) and lookarounds with nested quantifiers
  if (/\\[1-9]/.test(pattern)) return false;
  // Reject nested quantifiers such as (a+)+, (.*)*, ([a-z]+){2,}
  if (/\((?:[^()\\]|\\.)*[+*{](?:[^()\\]|\\.)*\)\s*[+*{]/.test(pattern)) return false;
  // Reject adjacent quantifiers like a++ or a**
  if (/[+*?]\s*[+*{]/.test(pattern) && !/[+*?]\?/.test(pattern)) return false;
  try {
    new RegExp(pattern, 'i');
    return true;
  } catch {
    return false;
  }
}

function getCompiledSafeRegex(pattern) {
  if (SAFE_REGEX_CACHE.has(pattern)) {
    return SAFE_REGEX_CACHE.get(pattern);
  }
  if (!isSafeRegexPattern(pattern)) {
    SAFE_REGEX_CACHE.set(pattern, null);
    return null;
  }
  const compiled = new RegExp(pattern, 'i');
  if (SAFE_REGEX_CACHE.size > 200) {
    SAFE_REGEX_CACHE.clear();
  }
  SAFE_REGEX_CACHE.set(pattern, compiled);
  return compiled;
}

function ruleMatchesTab(rule, targets) {
  if (!rule || rule.enabled === false) return false;
  const keywords = parseKeywordsInput(rule.keywords);
  if (keywords.length === 0) return false;

  const scope = rule.scope || 'all';
  const rawHaystack =
    scope === 'title'
      ? targets.title
      : scope === 'url'
        ? `${targets.url} ${targets.domain}`
        : targets.all;
  const haystack = rawHaystack.slice(0, MAX_HAYSTACK_LENGTH);

  return keywords.some((kw) => {
    const needle = kw.toLowerCase();
    if (!needle) return false;
    // Support optional /regex/ syntax if user enters a slash-wrapped safe pattern
    if (needle.length > 2 && needle.startsWith('/') && needle.endsWith('/')) {
      const re = getCompiledSafeRegex(kw.slice(1, -1));
      return re ? re.test(haystack) : false;
    }
    return haystack.includes(needle);
  });
}

/**
 * Enriches raw Chrome/Edge tabs with App identity, #keyword tags, window label, and task metadata.
 */
export function classifyTabs(
  tabs = [],
  {
    rules = [],
    manualUrlTags = {},
    manualTabTags = {},
    customAliases = {},
    windowNames = {},
    activityMap = {},
    windowOrderMap = {},
    tabGroupsMap = {},
  } = {}
) {
  const winIndexFallback = new Map();
  let nextWinNum = 1;

  for (const tab of tabs) {
    if (!winIndexFallback.has(tab.windowId)) {
      winIndexFallback.set(tab.windowId, nextWinNum++);
    }
  }

  return tabs.map((tab) => {
    const appInfo = detectApp(tab.url || '', customAliases);
    const targets = getTabTextTargets(tab, appInfo);

    const tagMap = new Map(); // lowercasedKey -> { tag, color, source }

    // 1. Apply keyword classification rules
    for (const rule of rules) {
      const normalized = normalizeTag(rule.tag);
      if (!normalized) continue;
      if (ruleMatchesTab(rule, targets)) {
        const key = normalized.toLowerCase();
        if (!tagMap.has(key)) {
          tagMap.set(key, {
            tag: normalized,
            color: rule.color || 'blue',
            source: 'rule',
            ruleId: rule.id,
          });
        }
      }
    }

    // 2. Apply manual URL-persisted #tags
    const urlTags = (tab.url && manualUrlTags[tab.url]) || [];
    for (const rawTag of urlTags) {
      const normalized = normalizeTag(rawTag);
      if (!normalized) continue;
      const key = normalized.toLowerCase();
      if (!tagMap.has(key)) {
        tagMap.set(key, { tag: normalized, color: 'slate', source: 'manual' });
      }
    }

    // 3. Apply session manual tab-ID #tags
    const idTags = manualTabTags[String(tab.id)] || [];
    for (const rawTag of idTags) {
      const normalized = normalizeTag(rawTag);
      if (!normalized) continue;
      const key = normalized.toLowerCase();
      if (!tagMap.has(key)) {
        tagMap.set(key, { tag: normalized, color: 'slate', source: 'manual' });
      }
    }

    const tags = Array.from(tagMap.values());
    const winNumber = windowOrderMap[tab.windowId] || winIndexFallback.get(tab.windowId) || 1;
    const customWinName = windowNames[String(tab.windowId)];
    const windowLabel = customWinName ? customWinName : `Window ${winNumber}`;

    const groupInfo =
      tab.groupId != null && tab.groupId >= 0 ? tabGroupsMap[tab.groupId] || null : null;

    const muted = Boolean(tab.mutedInfo && tab.mutedInfo.muted);
    const audible = Boolean(tab.audible);
    const sleeping = Boolean(tab.discarded);
    const loading = tab.status === 'loading';
    const lastActiveAt = activityMap[String(tab.id)] || (tab.active ? Date.now() : 0);

    return {
      id: tab.id,
      windowId: tab.windowId,
      windowNumber: winNumber,
      windowLabel,
      index: tab.index,
      title: tab.title || appInfo.domain || 'Untitled tab',
      url: tab.url || '',
      favIconUrl: tab.favIconUrl || '',
      appName: appInfo.appName,
      appKey: appInfo.appKey,
      domain: appInfo.domain,
      tags,
      tagKeys: tags.map((t) => t.tag.toLowerCase()),
      active: Boolean(tab.active),
      pinned: Boolean(tab.pinned),
      sleeping,
      audible,
      muted,
      loading,
      incognito: Boolean(tab.incognito),
      groupId: tab.groupId ?? -1,
      groupTitle: groupInfo?.title || '',
      groupColor: groupInfo?.color || '',
      lastActiveAt,
    };
  });
}

/**
 * Parses a live search string supporting #tags, @app, win:, is:, and -exclusions.
 */
export function parseSearchQuery(rawQuery = '') {
  const result = {
    includeTags: [],
    excludeTags: [],
    includeApps: [],
    includeWindows: [],
    stateTokens: [],
    includeTerms: [],
    excludeTerms: [],
  };

  if (!rawQuery || typeof rawQuery !== 'string') return result;

  const tokens = rawQuery
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  for (const token of tokens) {
    const lower = token.toLowerCase();

    if (lower.startsWith('-#') && lower.length > 2) {
      const tk = tagKey(lower.slice(1));
      if (tk) result.excludeTags.push(tk);
      continue;
    }

    if (lower.startsWith('#') && lower.length > 1) {
      const tk = tagKey(lower);
      if (tk) result.includeTags.push(tk);
      continue;
    }

    if (lower.startsWith('@') && lower.length > 1) {
      result.includeApps.push(lower.slice(1));
      continue;
    }

    if (lower.startsWith('app:') && lower.length > 4) {
      result.includeApps.push(lower.slice(4));
      continue;
    }

    if ((lower.startsWith('win:') || lower.startsWith('window:')) && lower.includes(':')) {
      const val = lower.split(':').slice(1).join(':');
      if (val) result.includeWindows.push(val);
      continue;
    }

    if (lower.startsWith('is:') && lower.length > 3) {
      result.stateTokens.push(lower.slice(3));
      continue;
    }

    if (lower.startsWith('-') && lower.length > 1) {
      result.excludeTerms.push(lower.slice(1));
      continue;
    }

    result.includeTerms.push(lower);
  }

  return result;
}

function matchesStateToken(tab, stateToken) {
  switch (stateToken) {
    case 'audio':
    case 'audible':
    case 'playing':
      return tab.audible;
    case 'muted':
      return tab.muted;
    case 'sleeping':
    case 'sleep':
    case 'discarded':
    case 'suspended':
      return tab.sleeping;
    case 'awake':
      return !tab.sleeping;
    case 'active':
      return tab.active;
    case 'pinned':
      return tab.pinned;
    case 'loading':
      return tab.loading;
    case 'untagged':
      return tab.tags.length === 0;
    default:
      return true;
  }
}

/**
 * Filters classified tabs according to search text, selected #tag chips, match mode, and status chip.
 */
export function filterTabs(
  classifiedTabs = [],
  {
    query = '',
    selectedTags = [],
    tagMatchMode = 'OR', // 'OR' | 'AND'
    stateFilter = 'all',
    selectedApp = '',
    selectedWindowId = null,
  } = {}
) {
  const parsed = parseSearchQuery(query);
  const chipTagKeys = selectedTags.map((t) => tagKey(t)).filter(Boolean);

  return classifiedTabs.filter((tab) => {
    // 1. Quick state pill filter
    if (stateFilter && stateFilter !== 'all') {
      if (!matchesStateToken(tab, stateFilter)) return false;
    }

    // 2. App chip filter
    if (selectedApp && tab.appKey !== selectedApp.toLowerCase()) {
      return false;
    }

    // 3. Window filter
    if (selectedWindowId != null && tab.windowId !== selectedWindowId) {
      return false;
    }

    // 4. Selected #tag chips (supports ANY/OR vs ALL/AND)
    if (chipTagKeys.length > 0) {
      if (tagMatchMode === 'AND') {
        if (!chipTagKeys.every((tk) => tab.tagKeys.includes(tk))) return false;
      } else {
        if (!chipTagKeys.some((tk) => tab.tagKeys.includes(tk))) return false;
      }
    }

    // 5. Inline #tags from search query (always required/narrowing, or partial prefix match!)
    for (const reqTag of parsed.includeTags) {
      const matched = tab.tagKeys.some((tk) => tk === reqTag || tk.startsWith(reqTag));
      if (!matched) return false;
    }

    // 6. Excluded -#tags
    for (const exTag of parsed.excludeTags) {
      if (tab.tagKeys.some((tk) => tk === exTag || tk.startsWith(exTag))) return false;
    }

    // 7. @app / app: filters
    for (const appNeedle of parsed.includeApps) {
      if (!tab.appKey.includes(appNeedle) && !tab.domain.includes(appNeedle)) return false;
    }

    // 8. win: filters
    for (const winNeedle of parsed.includeWindows) {
      const winLabelLower = tab.windowLabel.toLowerCase();
      if (
        String(tab.windowNumber) !== winNeedle &&
        !winLabelLower.includes(winNeedle)
      ) {
        return false;
      }
    }

    // 9. is: state tokens
    for (const st of parsed.stateTokens) {
      if (!matchesStateToken(tab, st)) return false;
    }

    // 10. Free-text keyword matching across title, url, app, domain, tags, windowLabel
    const searchable = `${tab.title} ${tab.url} ${tab.appName} ${tab.domain} ${tab.tagKeys.join(' ')} ${tab.windowLabel}`.toLowerCase();

    for (const term of parsed.includeTerms) {
      if (!searchable.includes(term)) return false;
    }

    for (const exTerm of parsed.excludeTerms) {
      if (searchable.includes(exTerm)) return false;
    }

    return true;
  });
}

/**
 * Collects active #tags with counts across a set of classified tabs.
 */
export function collectTagSummary(classifiedTabs = [], rules = []) {
  const map = new Map();

  // Seed enabled rules so users see configured #tags even if 0 open tabs currently match
  for (const rule of rules) {
    if (rule.enabled === false) continue;
    const normalized = normalizeTag(rule.tag);
    if (!normalized) continue;
    const key = normalized.toLowerCase();
    if (!map.has(key)) {
      map.set(key, {
        key,
        tag: normalized,
        color: rule.color || 'blue',
        count: 0,
        windowIds: new Set(),
      });
    }
  }

  for (const tab of classifiedTabs) {
    for (const t of tab.tags) {
      const key = t.tag.toLowerCase();
      if (!map.has(key)) {
        map.set(key, {
          key,
          tag: t.tag,
          color: t.color || 'slate',
          count: 0,
          windowIds: new Set(),
        });
      }
      const entry = map.get(key);
      entry.count += 1;
      entry.windowIds.add(tab.windowId);
    }
  }

  return Array.from(map.values())
    .map((item) => ({
      key: item.key,
      tag: item.tag,
      color: item.color,
      count: item.count,
      windowCount: item.windowIds.size,
    }))
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
}

/**
 * Groups filtered tabs by normalized App across all active windows
 * (e.g., all Amazon tabs from Window 1, Window 2, Window 3 under one Amazon group).
 */
export function groupTabsByApp(tabs = []) {
  const map = new Map();

  for (const tab of tabs) {
    if (!map.has(tab.appKey)) {
      map.set(tab.appKey, {
        key: tab.appKey,
        title: tab.appName,
        domain: tab.domain,
        tabs: [],
        windowIds: new Set(),
        audibleCount: 0,
        sleepingCount: 0,
      });
    }
    const group = map.get(tab.appKey);
    group.tabs.push(tab);
    group.windowIds.add(tab.windowId);
    if (tab.audible) group.audibleCount += 1;
    if (tab.sleeping) group.sleepingCount += 1;
  }

  return Array.from(map.values())
    .map((g) => ({
      ...g,
      windowCount: g.windowIds.size,
      multiWindow: g.windowIds.size > 1,
    }))
    .sort((a, b) => b.tabs.length - a.tabs.length || a.title.localeCompare(b.title));
}

/**
 * Groups filtered tabs by #keyword tag (tabs with multiple tags appear under each matching #tag).
 */
export function groupTabsByTag(tabs = [], rules = []) {
  const ruleOrder = new Map();
  rules.forEach((r, idx) => {
    const key = tagKey(r.tag);
    if (key && !ruleOrder.has(key)) ruleOrder.set(key, idx);
  });

  const map = new Map();
  const untagged = [];

  for (const tab of tabs) {
    if (!tab.tags || tab.tags.length === 0) {
      untagged.push(tab);
      continue;
    }
    for (const tagObj of tab.tags) {
      const key = tagObj.tag.toLowerCase();
      if (!map.has(key)) {
        map.set(key, {
          key,
          title: tagObj.tag,
          color: tagObj.color || 'blue',
          tabs: [],
          windowIds: new Set(),
          audibleCount: 0,
          sleepingCount: 0,
        });
      }
      const g = map.get(key);
      g.tabs.push(tab);
      g.windowIds.add(tab.windowId);
      if (tab.audible) g.audibleCount += 1;
      if (tab.sleeping) g.sleepingCount += 1;
    }
  }

  const groups = Array.from(map.values())
    .map((g) => ({
      ...g,
      windowCount: g.windowIds.size,
      multiWindow: g.windowIds.size > 1,
    }))
    .sort((a, b) => b.tabs.length - a.tabs.length || a.title.localeCompare(b.title));

  if (untagged.length > 0) {
    const windowIds = new Set(untagged.map((t) => t.windowId));
    groups.push({
      key: '__untagged__',
      title: 'Untagged',
      color: 'slate',
      tabs: untagged,
      windowIds,
      windowCount: windowIds.size,
      multiWindow: windowIds.size > 1,
      audibleCount: untagged.filter((t) => t.audible).length,
      sleepingCount: untagged.filter((t) => t.sleeping).length,
    });
  }

  return groups;
}

/**
 * Groups filtered tabs by Edge Browser Window.
 */
export function groupTabsByWindow(tabs = [], focusedWindowId = null) {
  const map = new Map();

  for (const tab of tabs) {
    if (!map.has(tab.windowId)) {
      map.set(tab.windowId, {
        key: String(tab.windowId),
        windowId: tab.windowId,
        windowNumber: tab.windowNumber,
        title: tab.windowLabel,
        focused: tab.windowId === focusedWindowId,
        tabs: [],
        apps: new Set(),
        audibleCount: 0,
        sleepingCount: 0,
      });
    }
    const g = map.get(tab.windowId);
    g.tabs.push(tab);
    g.apps.add(tab.appName);
    if (tab.audible) g.audibleCount += 1;
    if (tab.sleeping) g.sleepingCount += 1;
  }

  return Array.from(map.values())
    .map((g) => ({
      ...g,
      appCount: g.apps.size,
    }))
    .sort((a, b) => (b.focused ? 1 : 0) - (a.focused ? 1 : 0) || a.windowNumber - b.windowNumber);
}
