import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addManualTag,
  deleteRule,
  exportProfileConfig,
  importProfileConfig,
  loadProfileState,
  removeManualTag,
  resetDefaultRules,
  saveSettings,
  setWindowCustomName,
  upsertRule,
} from '../src/core/state-store.js';

test('state-store CRUD for rules, manual #tags, window names, and JSON export/import', async () => {
  const initial = await loadProfileState();
  assert.ok(initial.rules.length >= 5);

  const afterUpsert = await upsertRule({
    tag: 'CustomProject',
    keywords: 'jira, linear.app, sprint',
    scope: 'all',
    color: 'teal',
  });
  const created = afterUpsert.find((r) => r.tag === '#CustomProject');
  assert.ok(created);
  assert.deepEqual(created.keywords, ['jira', 'linear.app', 'sprint']);

  const afterDelete = await deleteRule(created.id);
  assert.equal(afterDelete.some((r) => r.id === created.id), false);

  const tab = { id: 77, url: 'https://example.com/item' };
  const added = await addManualTag(tab, 'anykeyword');
  assert.equal(added, '#anykeyword');
  let state = await loadProfileState();
  assert.deepEqual(state.manualUrlTags[tab.url], ['#anykeyword']);

  await removeManualTag(tab, '#anykeyword');
  state = await loadProfileState();
  assert.equal(state.manualUrlTags[tab.url], undefined);

  await setWindowCustomName(55, 'Shopping Window');
  state = await loadProfileState();
  assert.equal(state.windowNames['55'], 'Shopping Window');

  await saveSettings({ theme: 'dark' });
  const exportedJson = await exportProfileConfig();
  await resetDefaultRules();
  await saveSettings({ theme: 'light' });

  const imported = await importProfileConfig(exportedJson);
  assert.equal(imported.settings.theme, 'dark');

  const vsSaved = await saveSettings({ theme: 'vscode-tokyo-night' });
  assert.equal(vsSaved.theme, 'vscode-tokyo-night');
  const vsExported = await exportProfileConfig();
  await saveSettings({ theme: 'system' });
  const vsImported = await importProfileConfig(vsExported);
  assert.equal(vsImported.settings.theme, 'vscode-tokyo-night');
});
