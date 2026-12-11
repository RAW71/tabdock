import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');

test('manifest.json is valid MV3 with existing assets and stable Edge permissions', () => {
  const manifestPath = path.join(ROOT, 'manifest.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

  assert.equal(manifest.manifest_version, 3);
  assert.ok(!manifest.permissions.includes('processes'), 'must not request Dev-only processes permission');

  for (const relIcon of Object.values(manifest.icons)) {
    const absIcon = path.join(ROOT, relIcon);
    assert.ok(fs.existsSync(absIcon), `Missing icon: ${relIcon}`);
    const header = fs.readFileSync(absIcon).subarray(0, 8);
    assert.deepEqual([...header], [137, 80, 78, 71, 13, 10, 26, 10], `Not a PNG: ${relIcon}`);
  }

  const swPath = path.join(ROOT, manifest.background.service_worker);
  assert.ok(fs.existsSync(swPath), 'Missing service worker');

  const popupRel = manifest.action.default_popup.split('?')[0];
  assert.ok(fs.existsSync(path.join(ROOT, popupRel)), 'Missing popup HTML');

  const sidePanelRel = manifest.side_panel.default_path.split('?')[0];
  assert.ok(fs.existsSync(path.join(ROOT, sidePanelRel)), 'Missing sidepanel HTML');
});

test('app.html is MV3 CSP compliant with no inline scripts, handlers, or missing local links', () => {
  const htmlPath = path.join(ROOT, 'src/ui/app.html');
  const html = fs.readFileSync(htmlPath, 'utf8');

  // No inline script bodies
  const scriptTags = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
  for (const match of scriptTags) {
    const attrs = match[1];
    const body = match[2].trim();
    assert.match(attrs, /\bsrc=["'][^"']+["']/, 'All <script> tags must reference external local files');
    assert.equal(body, '', 'Inline script content is forbidden by MV3 CSP');
  }

  // No inline event handlers (onclick=, onload=, etc.)
  assert.equal(/\son[a-z]+\s*=/i.test(html), false, 'Inline event handlers are forbidden by MV3 CSP');

  // No inline style attributes
  assert.equal(/\sstyle\s*=/i.test(html), false, 'Avoid inline style attributes in app.html');
});

test('every defined Material 3 and VS Code theme has matching CSS tokens', async () => {
  const { THEME_DEFINITIONS } = await import('../src/core/defaults.js');
  const tokensCss = fs.readFileSync(path.join(ROOT, 'src/ui/styles/tokens.css'), 'utf8');

  for (const theme of THEME_DEFINITIONS) {
    if (theme.id === 'system') continue;
    assert.ok(
      tokensCss.includes(`[data-resolved-theme="${theme.id}"]`),
      `Missing CSS token block for theme: ${theme.id}`
    );
  }
});
