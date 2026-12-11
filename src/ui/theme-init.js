import { DEFAULT_SETTINGS, STORAGE_KEYS, THEME_SCHEME_MAP, VALID_THEMES } from '../core/defaults.js';

export function resolveColorScheme(themePref) {
  const mapped = THEME_SCHEME_MAP[themePref];
  if (mapped === 'light' || mapped === 'dark') {
    return mapped;
  }
  const prefersDark =
    typeof window !== 'undefined' &&
    window.matchMedia &&
    window.matchMedia('(prefers-color-scheme: dark)').matches;
  return prefersDark ? 'dark' : 'light';
}

export function resolveTheme(themePref) {
  const safePref = VALID_THEMES.has(themePref) ? themePref : 'system';
  if (safePref === 'system') {
    return resolveColorScheme('system');
  }
  return safePref;
}

export function applyThemePreference(themePref) {
  const safePref = VALID_THEMES.has(themePref) ? themePref : 'system';
  const resolved = resolveTheme(safePref);
  const colorScheme = resolveColorScheme(safePref);
  document.documentElement.setAttribute('data-theme-pref', safePref);
  document.documentElement.setAttribute('data-resolved-theme', resolved);
  document.documentElement.setAttribute('data-color-scheme', colorScheme);
  return { resolved, colorScheme };
}

export function getUiMode() {
  const params = new URLSearchParams(window.location.search);
  const mode = params.get('mode');
  if (mode === 'window' || mode === 'tab' || mode === 'sidepanel' || mode === 'popup') {
    return mode;
  }
  return 'tab';
}

// Apply early mode & OS theme before full hydration to minimize visual flash
const initialPref = localStorage.getItem('b007_theme_cache') || DEFAULT_SETTINGS.theme;
applyThemePreference(initialPref);

if (document.body) {
  document.body.dataset.mode = getUiMode();
} else {
  document.addEventListener('DOMContentLoaded', () => {
    document.body.dataset.mode = getUiMode();
  });
}

if (typeof chrome !== 'undefined' && chrome.storage?.local) {
  chrome.storage.local.get([STORAGE_KEYS.SETTINGS]).then((res) => {
    const theme = res?.[STORAGE_KEYS.SETTINGS]?.theme;
    if (theme) {
      localStorage.setItem('b007_theme_cache', theme);
      applyThemePreference(theme);
    }
  }).catch(() => {});
}
