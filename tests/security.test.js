import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { classifyTabs, isSafeRegexPattern } from '../src/core/classifier.js';
import { importProfileConfig, upsertRule } from '../src/core/state-store.js';
import { resolveFaviconSrc } from '../src/ui/renderers.js';

const ROOT = path.resolve(import.meta.dirname, '..');

test('rejects ReDoS nested-quantifier and backreference patterns while preserving safe regexes', async () => {
  assert.equal(isSafeRegexPattern('(a+)+$'), false);
  assert.equal(isSafeRegexPattern('(.*)*foo'), false);
  assert.equal(isSafeRegexPattern('(foo)\\1'), false);
  assert.equal(isSafeRegexPattern('a'.repeat(150)), false);
  assert.equal(isSafeRegexPattern('^https://(www\\.)?youtube\\.com/watch'), true);

  await assert.rejects(
    () =>
      upsertRule({
        tag: '#BadRegex',
        keywords: '/(a+)+$/',
      }),
    /Unsafe or invalid regex pattern/
  );

  // Even if a malicious regex exists in storage, classifyTabs skips it cleanly in sub-millisecond time
  const start = Date.now();
  const res = classifyTabs(
    [{ id: 1, windowId: 1, title: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaa!', url: 'https://example.com' }],
    { rules: [{ id: 'r1', tag: '#Evil', keywords: ['/(a+)+$/'], scope: 'all', color: 'blue', enabled: true }] }
  );
  assert.ok(Date.now() - start < 50);
  assert.equal(res[0].tags.length, 0);
});

test('sanitizes imported JSON configs against CSS injection, prototype pollution, and unsafe URLs', async () => {
  const maliciousPayload = JSON.stringify({
    schema: 'tabdock-config-v1',
    rules: [
      {
        id: 'evil-rule',
        tag: '#Test',
        keywords: ['example.com'],
        scope: 'invalid_scope',
        color: 'blue); background: url(https://evil.example/leak',
      },
    ],
    manualUrlTags: {
      'javascript:alert(1)': ['#XSS'],
      'https://amazon.com/item': ['#Gift'],
      __proto__: ['#Polluted'],
    },
    customAliases: {
      __proto__: 'Polluted',
      'evil.test': 'Safe Alias',
    },
    settings: {
      theme: 'dark" onclick="alert(1)',
      defaultClickMode: 'invalid_mode',
      defaultView: 'tasks',
    },
  });

  const imported = await importProfileConfig(maliciousPayload);
  assert.equal(imported.rules[0].color, 'blue');
  assert.equal(imported.rules[0].scope, 'all');
  assert.equal(imported.manualUrlTags['javascript:alert(1)'], undefined);
  assert.deepEqual(imported.manualUrlTags['https://amazon.com/item'], ['#Gift']);
  assert.equal(Object.hasOwn(imported.manualUrlTags, '__proto__'), false);
  assert.equal(Object.hasOwn(imported.customAliases, '__proto__'), false);
  assert.equal(imported.settings.theme, 'system');
  assert.equal(imported.settings.defaultClickMode, 'popup');
  assert.equal(imported.settings.defaultView, 'tasks');

  await assert.rejects(
    () => importProfileConfig('x'.repeat(1024 * 1024 + 10)),
    /exceeds 1 MB/
  );
});

test('resolveFaviconSrc rejects unsafe schemes and SVG data URIs', () => {
  assert.equal(resolveFaviconSrc({ url: 'about:blank', favIconUrl: 'javascript:alert(1)' }), '');
  assert.equal(resolveFaviconSrc({ url: 'about:blank', favIconUrl: 'http://insecure.test/icon.ico' }), '');
  assert.equal(
    resolveFaviconSrc({ url: 'about:blank', favIconUrl: 'data:image/svg+xml;base64,PHN2Zz4=' }),
    ''
  );
  assert.equal(
    resolveFaviconSrc({ url: 'about:blank', favIconUrl: 'https://example.com/favicon.ico' }),
    'https://example.com/favicon.ico'
  );
  assert.equal(
    resolveFaviconSrc({ url: 'about:blank', favIconUrl: 'data:image/png;base64,iVBORw0KGgo=' }),
    'data:image/png;base64,iVBORw0KGgo='
  );
});

test('source files contain zero innerHTML, eval, or new Function sinks', () => {
  const srcDir = path.join(ROOT, 'src');
  const stack = [srcDir];
  while (stack.length > 0) {
    const dir = stack.pop();
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        stack.push(full);
      } else if (entry.name.endsWith('.js')) {
        const content = fs.readFileSync(full, 'utf8');
        assert.equal(/\.innerHTML\s*=/.test(content), false, `Found innerHTML sink in ${full}`);
        assert.equal(/\beval\s*\(/.test(content), false, `Found eval in ${full}`);
        assert.equal(/\bnew\s+Function\s*\(/.test(content), false, `Found new Function in ${full}`);
      }
    }
  }
});
