import { BUILT_IN_APP_PATTERNS } from './defaults.js';

const MULTI_PART_PUBLIC_SUFFIXES = new Set([
  'co.uk',
  'org.uk',
  'gov.uk',
  'ac.uk',
  'co.in',
  'net.in',
  'org.in',
  'com.au',
  'net.au',
  'org.au',
  'co.jp',
  'ne.jp',
  'or.jp',
  'com.br',
  'com.sg',
  'com.mx',
  'co.za',
]);

function capitalizeWord(word) {
  if (!word) return '';
  if (word.length <= 3 && /^[a-z]+$/i.test(word) && ['aws', 'mdn', 'api', 'npm', 'ui'].includes(word.toLowerCase())) {
    return word.toUpperCase();
  }
  return word.charAt(0).toUpperCase() + word.slice(1);
}

/**
 * Extracts a clean hostname and normalized root domain from a tab URL.
 */
export function parseUrlMeta(rawUrl = '') {
  if (!rawUrl || typeof rawUrl !== 'string') {
    return { protocol: '', host: '', cleanHost: '', port: '', domainLabel: 'Unknown' };
  }

  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return { protocol: '', host: '', cleanHost: '', port: '', domainLabel: 'Page' };
  }

  const protocol = parsed.protocol;
  const host = (parsed.hostname || '').toLowerCase();
  const cleanHost = host.replace(/^www\./, '');
  const port = parsed.port || '';

  return { protocol, host, cleanHost, port };
}

function deriveFallbackAppName(cleanHost, port, protocol) {
  if (protocol === 'edge:' || protocol === 'chrome:' || protocol === 'about:') {
    return 'Edge System';
  }
  if (protocol === 'extension:' || protocol === 'chrome-extension:') {
    return 'Extensions';
  }
  if (protocol === 'file:') {
    return 'Local Files';
  }
  if (!cleanHost) {
    return 'Browser Page';
  }
  if (cleanHost === 'localhost' || cleanHost === '127.0.0.1' || cleanHost === '::1') {
    return port ? `Localhost:${port}` : 'Localhost';
  }
  if (/^\d+\.\d+\.\d+\.\d+$/.test(cleanHost)) {
    return port ? `${cleanHost}:${port}` : cleanHost;
  }

  const parts = cleanHost.split('.').filter(Boolean);
  if (parts.length === 1) {
    return capitalizeWord(parts[0]);
  }

  const lastTwo = `${parts[parts.length - 2]}.${parts[parts.length - 1]}`;
  const sldIndex = MULTI_PART_PUBLIC_SUFFIXES.has(lastTwo) && parts.length >= 3
    ? parts.length - 3
    : parts.length - 2;

  const base = parts[Math.max(0, sldIndex)] || parts[0];
  return base
    .split(/[-_]+/)
    .filter(Boolean)
    .map(capitalizeWord)
    .join(' ');
}

function matchesPattern(cleanHost, pattern) {
  if (pattern.prefixDomain) {
    // Matches "amazon.com", "amazon.in", "smile.amazon.co.uk", etc.
    return (
      cleanHost.startsWith(pattern.match) ||
      cleanHost.includes(`.${pattern.match}`)
    );
  }
  return cleanHost === pattern.match || cleanHost.endsWith(`.${pattern.match}`);
}

/**
 * Classifies a tab into a normalized App identity across windows
 * (e.g., all amazon.* tabs across Window 1, 2, 3 -> "Amazon").
 *
 * @param {string} url
 * @param {Record<string, string>} customAliases - map of domain/substring -> App Name
 */
export function detectApp(url, customAliases = {}) {
  const { protocol, host, cleanHost, port } = parseUrlMeta(url);

  // 1. User-defined domain -> App overrides first
  if (cleanHost && customAliases && typeof customAliases === 'object') {
    const entries = Object.entries(customAliases).sort((a, b) => b[0].length - a[0].length);
    for (const [domainPattern, appName] of entries) {
      const normalizedPattern = String(domainPattern || '').trim().toLowerCase().replace(/^www\./, '');
      if (!normalizedPattern || !appName) continue;
      if (cleanHost === normalizedPattern || cleanHost.endsWith(`.${normalizedPattern}`) || cleanHost.includes(normalizedPattern)) {
        return {
          appName: String(appName).trim(),
          appKey: String(appName).trim().toLowerCase(),
          domain: cleanHost || host || protocol.replace(':', ''),
        };
      }
    }
  }

  // 2. Built-in canonical app patterns
  if (cleanHost) {
    for (const pattern of BUILT_IN_APP_PATTERNS) {
      if (matchesPattern(cleanHost, pattern)) {
        return {
          appName: pattern.app,
          appKey: pattern.app.toLowerCase(),
          domain: cleanHost,
        };
      }
    }
  }

  // 3. Clean domain-based fallback
  const fallback = deriveFallbackAppName(cleanHost, port, protocol);
  return {
    appName: fallback,
    appKey: fallback.toLowerCase(),
    domain: cleanHost || (protocol ? protocol.replace(':', '') : 'unknown'),
  };
}
