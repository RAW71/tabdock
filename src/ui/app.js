import { TAG_COLORS, THEME_DEFINITIONS } from '../core/defaults.js';
import {
  classifyTabs,
  collectTagSummary,
  filterTabs,
  groupTabsByApp,
  groupTabsByTag,
  groupTabsByWindow,
  normalizeTag,
} from '../core/classifier.js';
import {
  addManualTag,
  deleteRule,
  exportProfileConfig,
  importProfileConfig,
  loadProfileState,
  removeManualTag,
  resetDefaultRules,
  saveCustomAliases,
  saveRules,
  saveSettings,
  setWindowCustomName,
  upsertRule,
} from '../core/state-store.js';
import {
  closeTabs,
  fetchSystemStats,
  focusTab,
  gatherTabsToNewWindow,
  groupTabsInEdge,
  openManagerSidePanel,
  openOrFocusManagerTab,
  openOrFocusManagerWindow,
  reloadTabs,
  setTabsMuted,
  sleepTabs,
} from '../core/tab-actions.js';
import { createIcon } from './icons.js';
import {
  renderAppsView,
  renderEmptyState,
  renderTagsView,
  renderTaskManagerView,
  renderWindowsView,
} from './renderers.js';
import { applyThemePreference, getUiMode } from './theme-init.js';

const uiMode = getUiMode();
document.body.dataset.mode = uiMode;

const state = {
  profile: null,
  allTabs: [],
  filteredTabs: [],
  focusedWindowId: null,
  activeView: 'apps',
  searchQuery: '',
  selectedTags: [],
  stateFilter: 'all',
  selectedTabIds: new Set(),
  sortState: { col: 'title', dir: 'asc' },
  systemStats: { memory: null, cpuPercent: null },
  selectedRuleColor: 'blue',
  quickDialogContext: null, // { type: 'tag', tabs } | { type: 'renameWindow', windowId }
  pendingConfirmAction: null,
};

const dom = {
  liveSummary: document.getElementById('liveSummary'),
  btnOpenWindow: document.getElementById('btnOpenWindow'),
  btnOpenTab: document.getElementById('btnOpenTab'),
  btnOpenSidePanel: document.getElementById('btnOpenSidePanel'),
  btnManageRules: document.getElementById('btnManageRules'),
  btnThemeGallery: document.getElementById('btnThemeGallery'),
  btnThemeToggle: document.getElementById('btnThemeToggle'),
  btnSettings: document.getElementById('btnSettings'),
  searchIconSlot: document.getElementById('searchIconSlot'),
  searchInput: document.getElementById('searchInput'),
  btnSaveSearchRule: document.getElementById('btnSaveSearchRule'),
  btnClearSearch: document.getElementById('btnClearSearch'),
  viewButtons: Array.from(document.querySelectorAll('.seg-btn[data-view]')),
  tagChipsContainer: document.getElementById('tagChipsContainer'),
  stateChipsContainer: document.getElementById('stateChipsContainer'),
  btnMatchMode: document.getElementById('btnMatchMode'),
  btnNewRuleQuick: document.getElementById('btnNewRuleQuick'),
  resultsCount: document.getElementById('resultsCount'),
  btnSelectAllVisible: document.getElementById('btnSelectAllVisible'),
  btnGatherFiltered: document.getElementById('btnGatherFiltered'),
  btnGroupFiltered: document.getElementById('btnGroupFiltered'),
  btnSleepFiltered: document.getElementById('btnSleepFiltered'),
  mainContent: document.getElementById('mainContent'),
  bulkBar: document.getElementById('bulkBar'),
  bulkCount: document.getElementById('bulkCount'),
  btnBulkTag: document.getElementById('btnBulkTag'),
  btnBulkGather: document.getElementById('btnBulkGather'),
  btnBulkGroup: document.getElementById('btnBulkGroup'),
  btnBulkSleep: document.getElementById('btnBulkSleep'),
  btnBulkMute: document.getElementById('btnBulkMute'),
  btnBulkClose: document.getElementById('btnBulkClose'),
  btnBulkClear: document.getElementById('btnBulkClear'),
  // Rules dialog
  rulesDialog: document.getElementById('rulesDialog'),
  btnCloseRulesDialog: document.getElementById('btnCloseRulesDialog'),
  btnDoneRulesDialog: document.getElementById('btnDoneRulesDialog'),
  ruleForm: document.getElementById('ruleForm'),
  ruleEditId: document.getElementById('ruleEditId'),
  ruleTagInput: document.getElementById('ruleTagInput'),
  ruleKeywordsInput: document.getElementById('ruleKeywordsInput'),
  ruleScopeSelect: document.getElementById('ruleScopeSelect'),
  ruleColorSwatches: document.getElementById('ruleColorSwatches'),
  btnSaveRuleSubmit: document.getElementById('btnSaveRuleSubmit'),
  btnCancelRuleEdit: document.getElementById('btnCancelRuleEdit'),
  btnResetRules: document.getElementById('btnResetRules'),
  rulesListContainer: document.getElementById('rulesListContainer'),
  // Quick Tag / Rename dialog
  quickTagDialog: document.getElementById('quickTagDialog'),
  quickTagTitle: document.getElementById('quickTagTitle'),
  quickTagTargetLabel: document.getElementById('quickTagTargetLabel'),
  quickTagForm: document.getElementById('quickTagForm'),
  quickTagInput: document.getElementById('quickTagInput'),
  quickTagSuggestions: document.getElementById('quickTagSuggestions'),
  btnCloseQuickTag: document.getElementById('btnCloseQuickTag'),
  btnCancelQuickTag: document.getElementById('btnCancelQuickTag'),
  // Settings dialog
  settingsDialog: document.getElementById('settingsDialog'),
  btnCloseSettings: document.getElementById('btnCloseSettings'),
  settingTheme: document.getElementById('settingTheme'),
  settingClickMode: document.getElementById('settingClickMode'),
  settingDefaultView: document.getElementById('settingDefaultView'),
  settingAppAliases: document.getElementById('settingAppAliases'),
  settingHideSelf: document.getElementById('settingHideSelf'),
  settingConfirmClose: document.getElementById('settingConfirmClose'),
  btnExportConfig: document.getElementById('btnExportConfig'),
  btnImportConfig: document.getElementById('btnImportConfig'),
  importConfigFile: document.getElementById('importConfigFile'),
  btnSaveSettings: document.getElementById('btnSaveSettings'),
  // Theme Gallery dialog
  themeDialog: document.getElementById('themeDialog'),
  themeDialogBody: document.getElementById('themeDialogBody'),
  btnCloseThemeDialog: document.getElementById('btnCloseThemeDialog'),
  btnDoneThemeDialog: document.getElementById('btnDoneThemeDialog'),
  // Confirm dialog
  confirmDialog: document.getElementById('confirmDialog'),
  confirmTitle: document.getElementById('confirmTitle'),
  confirmMessage: document.getElementById('confirmMessage'),
  btnConfirmCancel: document.getElementById('btnConfirmCancel'),
  btnConfirmOk: document.getElementById('btnConfirmOk'),
  snackbar: document.getElementById('snackbar'),
};

let snackbarTimer = null;
function showSnackbar(message) {
  dom.snackbar.textContent = message;
  dom.snackbar.hidden = false;
  clearTimeout(snackbarTimer);
  snackbarTimer = setTimeout(() => {
    dom.snackbar.hidden = true;
  }, 3000);
}

function hydrateStaticIcons() {
  dom.btnOpenWindow.appendChild(createIcon('openWindow'));
  dom.btnOpenTab.appendChild(createIcon('tab'));
  dom.btnOpenSidePanel.appendChild(createIcon('sidePanel'));
  dom.btnThemeGallery.appendChild(createIcon('palette'));
  dom.btnSettings.appendChild(createIcon('settings'));
  dom.searchIconSlot.appendChild(createIcon('search'));
  dom.btnClearSearch.appendChild(createIcon('close', true));
  dom.btnCloseRulesDialog.appendChild(createIcon('close', true));
  dom.btnCloseQuickTag.appendChild(createIcon('close', true));
  dom.btnCloseSettings.appendChild(createIcon('close', true));
  dom.btnCloseThemeDialog.appendChild(createIcon('close', true));

  if (uiMode === 'window') dom.btnOpenWindow.hidden = true;
  if (uiMode === 'tab') dom.btnOpenTab.hidden = true;
  if (uiMode === 'sidepanel') dom.btnOpenSidePanel.hidden = true;

  populateThemeSelect();
  updateThemeIcon();
}

function populateThemeSelect() {
  dom.settingTheme.textContent = '';
  for (const groupName of ['Material 3', 'VS Code']) {
    const optgroup = document.createElement('optgroup');
    optgroup.label = groupName === 'VS Code' ? 'VS Code Style Themes' : 'Google Material Design 3';
    for (const def of THEME_DEFINITIONS.filter((t) => t.group === groupName)) {
      const opt = document.createElement('option');
      opt.value = def.id;
      opt.textContent = def.label;
      optgroup.appendChild(opt);
    }
    dom.settingTheme.appendChild(optgroup);
  }
}

function updateThemeIcon() {
  const pref = state.profile?.settings?.theme || localStorage.getItem('b007_theme_cache') || 'system';
  const { colorScheme } = applyThemePreference(pref);
  const currentDef = THEME_DEFINITIONS.find((t) => t.id === pref);
  dom.btnThemeToggle.textContent = '';
  dom.btnThemeToggle.appendChild(createIcon(colorScheme === 'dark' ? 'sun' : 'moon'));
  dom.btnThemeToggle.title = `Theme: ${currentDef?.label || pref} (click to flip Light / Dark)`;
}

async function fetchBrowserSnapshot() {
  const selfBase = chrome.runtime.getURL('src/ui/app.html');
  const [windows, tabGroups, profileState, sysStats] = await Promise.all([
    chrome.windows.getAll({ populate: true, windowTypes: ['normal', 'popup', 'app'] }),
    chrome.tabGroups?.query ? chrome.tabGroups.query({}).catch(() => []) : Promise.resolve([]),
    loadProfileState(),
    fetchSystemStats(),
  ]);

  state.profile = profileState;
  state.systemStats = sysStats;

  const normalWindows = windows.filter((w) => w.type === 'normal');
  const focusedWin = normalWindows.find((w) => w.focused) || windows.find((w) => w.focused) || normalWindows[0];
  state.focusedWindowId = focusedWin?.id ?? null;

  const windowOrderMap = {};
  let winIdx = 1;
  for (const w of windows) {
    if (w.type === 'normal') {
      windowOrderMap[w.id] = winIdx++;
    }
  }
  for (const w of windows) {
    if (!windowOrderMap[w.id]) {
      windowOrderMap[w.id] = winIdx++;
    }
  }

  const tabGroupsMap = {};
  for (const g of tabGroups) {
    tabGroupsMap[g.id] = g;
  }

  const hideSelf = profileState.settings.hideExtensionTabs !== false;
  const rawTabs = [];
  for (const w of windows) {
    for (const tab of w.tabs || []) {
      if (hideSelf && tab.url && tab.url.startsWith(selfBase)) {
        continue;
      }
      rawTabs.push(tab);
    }
  }

  state.allTabs = classifyTabs(rawTabs, {
    rules: profileState.rules,
    manualUrlTags: profileState.manualUrlTags,
    manualTabTags: profileState.manualTabTags,
    customAliases: profileState.customAliases,
    windowNames: profileState.windowNames,
    activityMap: profileState.activityMap,
    windowOrderMap,
    tabGroupsMap,
  });

  // Drop selected IDs that are no longer open
  const validIds = new Set(state.allTabs.map((t) => t.id));
  for (const id of state.selectedTabIds) {
    if (!validIds.has(id)) state.selectedTabIds.delete(id);
  }
}

function applyFiltersAndRender() {
  if (!state.profile) return;

  const tagMatchMode = state.profile.settings.tagMatchMode || 'OR';
  state.filteredTabs = filterTabs(state.allTabs, {
    query: state.searchQuery,
    selectedTags: state.selectedTags,
    tagMatchMode,
    stateFilter: state.stateFilter,
  });

  renderSummary();
  renderTagChips();
  renderStateChips();
  renderMatchMode();
  renderResultsToolbar();
  renderBulkBar();
  renderActiveView();
}

function renderSummary() {
  const windowCount = new Set(state.allTabs.map((t) => t.windowId)).size;
  const sleepingCount = state.allTabs.filter((t) => t.sleeping).length;
  const audibleCount = state.allTabs.filter((t) => t.audible).length;
  const memPart = state.systemStats?.memory ? ` · RAM ${state.systemStats.memory.percent}%` : '';
  const audioPart = audibleCount > 0 ? ` · ${audibleCount} audio` : '';

  dom.liveSummary.textContent = `${state.allTabs.length} tabs across ${windowCount} windows · ${sleepingCount} sleeping${audioPart}${memPart}`;
}

function renderTagChips() {
  const summary = collectTagSummary(state.allTabs, state.profile.rules);
  const selectedSet = new Set(state.selectedTags.map((t) => t.toLowerCase()));
  dom.tagChipsContainer.textContent = '';

  for (const item of summary) {
    const isSelected = selectedSet.has(item.key);
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = `filter-chip${isSelected ? ' selected' : ''}`;
    chip.title = `${item.tag} (${item.count} tabs across ${item.windowCount} windows)`;

    if (isSelected) {
      chip.appendChild(createIcon('check', true));
    }
    const textSpan = document.createElement('span');
    textSpan.textContent = item.tag;
    chip.appendChild(textSpan);

    const countSpan = document.createElement('span');
    countSpan.className = 'chip-count';
    countSpan.textContent = `(${item.count})`;
    chip.appendChild(countSpan);

    chip.addEventListener('click', () => {
      toggleSelectedTag(item.tag);
    });
    dom.tagChipsContainer.appendChild(chip);
  }

  if (state.selectedTags.length > 0) {
    const clearChip = document.createElement('button');
    clearChip.type = 'button';
    clearChip.className = 'filter-chip';
    clearChip.textContent = 'Clear #tags';
    clearChip.addEventListener('click', () => {
      state.selectedTags = [];
      applyFiltersAndRender();
    });
    dom.tagChipsContainer.appendChild(clearChip);
  }
}

function renderStateChips() {
  const counts = {
    all: state.allTabs.length,
    audible: state.allTabs.filter((t) => t.audible).length,
    active: state.allTabs.filter((t) => t.active).length,
    sleeping: state.allTabs.filter((t) => t.sleeping).length,
    pinned: state.allTabs.filter((t) => t.pinned).length,
    untagged: state.allTabs.filter((t) => t.tags.length === 0).length,
  };

  const defs = [
    { key: 'all', label: 'All Tabs' },
    { key: 'audible', label: 'Audio' },
    { key: 'active', label: 'Active' },
    { key: 'sleeping', label: 'Sleeping' },
    { key: 'pinned', label: 'Pinned' },
    { key: 'untagged', label: 'Untagged' },
  ];

  dom.stateChipsContainer.textContent = '';
  for (const def of defs) {
    const isSelected = state.stateFilter === def.key;
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = `filter-chip${isSelected ? ' selected' : ''}`;
    if (isSelected) chip.appendChild(createIcon('check', true));

    const label = document.createElement('span');
    label.textContent = def.label;
    chip.appendChild(label);

    const cnt = document.createElement('span');
    cnt.className = 'chip-count';
    cnt.textContent = `(${counts[def.key]})`;
    chip.appendChild(cnt);

    chip.addEventListener('click', () => {
      state.stateFilter = def.key;
      applyFiltersAndRender();
    });
    dom.stateChipsContainer.appendChild(chip);
  }
}

function renderMatchMode() {
  const mode = state.profile?.settings?.tagMatchMode || 'OR';
  dom.btnMatchMode.textContent = mode === 'AND' ? 'Match: ALL' : 'Match: ANY';
  dom.btnMatchMode.classList.toggle('and-mode', mode === 'AND');
}

function renderResultsToolbar() {
  const total = state.allTabs.length;
  const shown = state.filteredTabs.length;
  const winSpan = new Set(state.filteredTabs.map((t) => t.windowId)).size;
  dom.resultsCount.textContent =
    shown === total
      ? `Showing all ${shown} tabs (${winSpan} windows)`
      : `Showing ${shown} of ${total} tabs (${winSpan} windows)`;

  const trimmed = state.searchQuery.trim();
  dom.btnClearSearch.hidden = !trimmed;
  // Offer "Save #tag" if user typed plain search terms without # syntax
  const canSaveAsTag = trimmed.length >= 2 && !trimmed.startsWith('#') && !trimmed.includes(':');
  dom.btnSaveSearchRule.hidden = !canSaveAsTag;
}

function renderBulkBar() {
  const count = state.selectedTabIds.size;
  dom.bulkBar.hidden = count === 0;
  dom.bulkCount.textContent = `${count} selected`;
}

const viewCallbacks = {
  onFocusTab: async (tab) => {
    await focusTab(tab.id, tab.windowId);
  },
  onSleepTab: async (tab) => {
    await sleepTabs([tab]);
    showSnackbar(`Put "${tab.title.slice(0, 28)}" to sleep`);
    await refreshData();
  },
  onReloadTab: async (tab) => {
    await reloadTabs([tab]);
    showSnackbar(`Reloading "${tab.title.slice(0, 28)}"`);
    await refreshData();
  },
  onToggleMute: async (tab) => {
    await setTabsMuted([tab], !tab.muted);
    await refreshData();
  },
  onCloseTabs: async (tabIds, confirmText) => {
    await handleCloseTabs(tabIds, confirmText);
  },
  onGatherGroup: async (tabIds, label) => {
    await gatherTabsToNewWindow(tabIds);
    showSnackbar(`Gathered ${tabIds.length} "${label}" tabs into a new window`);
    await refreshData();
  },
  onGroupInEdge: async (tabIds, title, color) => {
    await groupTabsInEdge(tabIds, title, color, state.focusedWindowId);
    showSnackbar(`Grouped ${tabIds.length} tabs as "${title}"`);
    await refreshData();
  },
  onSleepGroup: async (tabs) => {
    const slept = await sleepTabs(tabs);
    showSnackbar(slept > 0 ? `Put ${slept} background tabs to sleep` : 'Only active tab in group; nothing to sleep');
    await refreshData();
  },
  onClickTag: (tag) => {
    toggleSelectedTag(tag);
  },
  onRemoveManualTag: async (tab, tag) => {
    await removeManualTag(tab, tag);
    showSnackbar(`Removed ${tag}`);
    await refreshData();
  },
  onOpenQuickTag: (tabs) => {
    openQuickTagDialog(tabs);
  },
  onRenameWindow: (windowId, currentTitle) => {
    openRenameWindowDialog(windowId, currentTitle);
  },
  onToggleSelect: (tabId, checked) => {
    if (checked) state.selectedTabIds.add(tabId);
    else state.selectedTabIds.delete(tabId);
    renderBulkBar();
  },
  onToggleSelectAll: (tabIds, checked) => {
    for (const id of tabIds) {
      if (checked) state.selectedTabIds.add(id);
      else state.selectedTabIds.delete(id);
    }
    applyFiltersAndRender();
  },
  onSortChange: (col) => {
    if (state.sortState.col === col) {
      state.sortState.dir = state.sortState.dir === 'asc' ? 'desc' : 'asc';
    } else {
      state.sortState = { col, dir: 'asc' };
    }
    renderActiveView();
  },
  onSleepIdleTabs: async (minutes) => {
    const cutoff = Date.now() - minutes * 60 * 1000;
    const candidates = state.filteredTabs.filter(
      (t) => !t.active && !t.sleeping && !t.audible && (t.lastActiveAt || 0) < cutoff
    );
    const slept = await sleepTabs(candidates);
    showSnackbar(
      slept > 0
        ? `Put ${slept} idle tabs (>${minutes}m) to sleep`
        : `No background tabs idle for >${minutes}m`
    );
    await refreshData();
  },
};

function renderActiveView() {
  for (const btn of dom.viewButtons) {
    btn.classList.toggle('active', btn.dataset.view === state.activeView);
  }

  const hasFilters =
    state.searchQuery.trim().length > 0 ||
    state.selectedTags.length > 0 ||
    state.stateFilter !== 'all';

  if (state.filteredTabs.length === 0) {
    renderEmptyState(dom.mainContent, hasFilters, () => {
      state.searchQuery = '';
      dom.searchInput.value = '';
      state.selectedTags = [];
      state.stateFilter = 'all';
      applyFiltersAndRender();
    });
    return;
  }

  switch (state.activeView) {
    case 'tags': {
      const groups = groupTabsByTag(state.filteredTabs, state.profile.rules);
      renderTagsView(dom.mainContent, groups, state.selectedTabIds, viewCallbacks);
      break;
    }
    case 'windows': {
      const groups = groupTabsByWindow(state.filteredTabs, state.focusedWindowId);
      renderWindowsView(dom.mainContent, groups, state.selectedTabIds, viewCallbacks);
      break;
    }
    case 'tasks': {
      renderTaskManagerView(
        dom.mainContent,
        state.allTabs,
        state.filteredTabs,
        state.systemStats,
        state.sortState,
        state.selectedTabIds,
        viewCallbacks
      );
      break;
    }
    case 'apps':
    default: {
      const groups = groupTabsByApp(state.filteredTabs);
      renderAppsView(dom.mainContent, groups, state.selectedTabIds, viewCallbacks);
      break;
    }
  }
}

function toggleSelectedTag(tag) {
  const key = normalizeTag(tag).toLowerCase();
  const exists = state.selectedTags.some((t) => t.toLowerCase() === key);
  if (exists) {
    state.selectedTags = state.selectedTags.filter((t) => t.toLowerCase() !== key);
  } else {
    state.selectedTags = [...state.selectedTags, normalizeTag(tag)];
  }
  applyFiltersAndRender();
}

async function handleCloseTabs(tabIds, customMsg = null) {
  const ids = (Array.isArray(tabIds) ? tabIds : [tabIds]).filter((id) => id != null);
  if (ids.length === 0) return;

  const confirmNeeded = state.profile?.settings?.confirmBulkClose !== false && ids.length > 1;
  if (confirmNeeded) {
    dom.confirmTitle.textContent = 'Close Multiple Tabs';
    dom.confirmMessage.textContent =
      customMsg || `Are you sure you want to close ${ids.length} selected tabs?`;
    state.pendingConfirmAction = async () => {
      await closeTabs(ids);
      for (const id of ids) state.selectedTabIds.delete(id);
      showSnackbar(`Closed ${ids.length} tabs`);
      await refreshData();
    };
    dom.confirmDialog.showModal();
    return;
  }

  await closeTabs(ids);
  for (const id of ids) state.selectedTabIds.delete(id);
  showSnackbar(ids.length === 1 ? 'Closed tab' : `Closed ${ids.length} tabs`);
  await refreshData();
}

/* ---------------- Rules Dialog ---------------- */

function renderRuleSwatches() {
  dom.ruleColorSwatches.textContent = '';
  for (const c of TAG_COLORS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `swatch-btn${state.selectedRuleColor === c.id ? ' selected' : ''}`;
    btn.dataset.color = c.id;
    btn.title = c.label;
    btn.textContent = state.selectedRuleColor === c.id ? '✓' : '';
    btn.addEventListener('click', () => {
      state.selectedRuleColor = c.id;
      renderRuleSwatches();
    });
    dom.ruleColorSwatches.appendChild(btn);
  }
}

function resetRuleForm(prefillTag = '', prefillKeywords = '') {
  dom.ruleEditId.value = '';
  dom.ruleTagInput.value = prefillTag;
  dom.ruleKeywordsInput.value = prefillKeywords;
  dom.ruleScopeSelect.value = 'all';
  state.selectedRuleColor = 'blue';
  dom.btnSaveRuleSubmit.textContent = 'Save #Keyword Rule';
  dom.btnCancelRuleEdit.hidden = true;
  renderRuleSwatches();
}

function renderRulesList() {
  const rules = state.profile?.rules || [];
  dom.rulesListContainer.textContent = '';

  if (rules.length === 0) {
    const p = document.createElement('p');
    p.className = 'live-summary-line';
    p.textContent = 'No rules configured yet. Add a #keyword rule above.';
    dom.rulesListContainer.appendChild(p);
    return;
  }

  for (const rule of rules) {
    const item = document.createElement('div');
    item.className = 'rule-item';

    const info = document.createElement('div');
    info.className = 'rule-info';

    const topRow = document.createElement('div');
    topRow.style.display = 'flex';
    topRow.style.alignItems = 'center';
    topRow.style.gap = '8px';

    const badge = document.createElement('span');
    badge.className = 'tag-chip';
    badge.dataset.color = rule.color || 'blue';
    badge.textContent = rule.tag;
    topRow.appendChild(badge);

    const scopeLabel = document.createElement('span');
    scopeLabel.className = 'pill';
    scopeLabel.textContent = rule.scope === 'url' ? 'URL/Domain' : rule.scope === 'title' ? 'Title' : 'All fields';
    topRow.appendChild(scopeLabel);
    info.appendChild(topRow);

    const kw = document.createElement('div');
    kw.className = 'rule-keywords';
    kw.textContent = `Keywords: ${(rule.keywords || []).join(', ')}`;
    info.appendChild(kw);

    const acts = document.createElement('div');
    acts.className = 'results-actions';

    const toggleCb = document.createElement('input');
    toggleCb.type = 'checkbox';
    toggleCb.checked = rule.enabled !== false;
    toggleCb.title = 'Enable or disable rule';
    toggleCb.addEventListener('change', async () => {
      const nextRules = rules.map((r) =>
        r.id === rule.id ? { ...r, enabled: toggleCb.checked } : r
      );
      await saveRules(nextRules);
      await refreshData();
      renderRulesList();
    });
    acts.appendChild(toggleCb);

    const editBtn = document.createElement('button');
    editBtn.type = 'button';
    editBtn.className = 'icon-btn small';
    editBtn.title = 'Edit rule';
    editBtn.appendChild(createIcon('edit', true));
    editBtn.addEventListener('click', () => {
      dom.ruleEditId.value = rule.id;
      dom.ruleTagInput.value = rule.tag;
      dom.ruleKeywordsInput.value = (rule.keywords || []).join(', ');
      dom.ruleScopeSelect.value = rule.scope || 'all';
      state.selectedRuleColor = rule.color || 'blue';
      dom.btnSaveRuleSubmit.textContent = 'Update Rule';
      dom.btnCancelRuleEdit.hidden = false;
      renderRuleSwatches();
      dom.ruleTagInput.focus();
    });
    acts.appendChild(editBtn);

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'icon-btn small danger';
    delBtn.title = 'Delete rule';
    delBtn.appendChild(createIcon('trash', true));
    delBtn.addEventListener('click', async () => {
      await deleteRule(rule.id);
      await refreshData();
      renderRulesList();
      showSnackbar(`Deleted rule ${rule.tag}`);
    });
    acts.appendChild(delBtn);

    item.append(info, acts);
    dom.rulesListContainer.appendChild(item);
  }
}

function openRulesDialog(prefillTag = '', prefillKeywords = '') {
  resetRuleForm(prefillTag, prefillKeywords);
  renderRulesList();
  dom.rulesDialog.showModal();
  dom.ruleTagInput.focus();
}

/* ---------------- Quick Tag / Rename Window Dialog ---------------- */

function openQuickTagDialog(tabs) {
  state.quickDialogContext = { type: 'tag', tabs };
  dom.quickTagTitle.textContent =
    tabs.length === 1 ? 'Add #Keyword Tag' : `Tag ${tabs.length} Selected Tabs`;
  dom.quickTagTargetLabel.textContent =
    tabs.length === 1 ? tabs[0].title : `${tabs.length} tabs selected`;
  dom.quickTagInput.value = '';
  dom.quickTagInput.placeholder = '#anykeyword';

  const summary = collectTagSummary(state.allTabs, state.profile.rules);
  dom.quickTagSuggestions.textContent = '';
  for (const item of summary.slice(0, 12)) {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'filter-chip';
    chip.textContent = item.tag;
    chip.addEventListener('click', () => {
      dom.quickTagInput.value = item.tag;
      dom.quickTagInput.focus();
    });
    dom.quickTagSuggestions.appendChild(chip);
  }

  dom.quickTagDialog.showModal();
  dom.quickTagInput.focus();
}

function openRenameWindowDialog(windowId, currentTitle) {
  state.quickDialogContext = { type: 'renameWindow', windowId };
  dom.quickTagTitle.textContent = 'Name This Browser Window';
  dom.quickTagTargetLabel.textContent = 'Leave blank to restore default window numbering.';
  dom.quickTagInput.value = currentTitle.startsWith('Window ') ? '' : currentTitle;
  dom.quickTagInput.placeholder = 'e.g. Work, Shopping, Research';
  dom.quickTagSuggestions.textContent = '';
  dom.quickTagDialog.showModal();
  dom.quickTagInput.focus();
}

/* ---------------- Settings Dialog ---------------- */

function openSettingsDialog() {
  const s = state.profile.settings;
  dom.settingTheme.value = s.theme || 'system';
  dom.settingClickMode.value = s.defaultClickMode || 'popup';
  dom.settingDefaultView.value = s.defaultView || 'apps';
  dom.settingHideSelf.checked = s.hideExtensionTabs !== false;
  dom.settingConfirmClose.checked = s.confirmBulkClose !== false;

  const aliasLines = Object.entries(state.profile.customAliases || {})
    .map(([domain, app]) => `${domain} = ${app}`)
    .join('\n');
  dom.settingAppAliases.value = aliasLines;
  dom.settingsDialog.showModal();
}

function parseAliasesTextarea(raw) {
  const aliases = {};
  for (const line of raw.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || !trimmed.includes('=')) continue;
    const [domainPart, ...appParts] = trimmed.split('=');
    const domain = domainPart.trim().toLowerCase();
    const app = appParts.join('=').trim();
    if (domain && app) {
      aliases[domain] = app;
    }
  }
  return aliases;
}

/* ---------------- Theme Gallery Dialog ---------------- */

async function applyAndPersistTheme(themeId) {
  localStorage.setItem('b007_theme_cache', themeId);
  await saveSettings({ theme: themeId });
  await refreshData();
  const def = THEME_DEFINITIONS.find((t) => t.id === themeId);
  showSnackbar(`Theme: ${def?.label || themeId}`);
}

function renderThemeGallery() {
  const activeTheme = state.profile?.settings?.theme || 'system';
  dom.themeDialogBody.textContent = '';

  for (const groupName of ['Material 3', 'VS Code']) {
    const section = document.createElement('div');
    section.className = 'field-group';

    const title = document.createElement('h3');
    title.className = 'theme-section-title';
    title.textContent =
      groupName === 'VS Code' ? 'VS Code Style Themes' : 'Google Material Design 3';
    section.appendChild(title);

    const grid = document.createElement('div');
    grid.className = 'theme-grid';

    for (const def of THEME_DEFINITIONS.filter((t) => t.group === groupName)) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `theme-card${activeTheme === def.id ? ' selected' : ''}`;

      const top = document.createElement('div');
      top.className = 'theme-card-top';

      const swatches = document.createElement('span');
      swatches.className = 'theme-swatches';
      for (const hex of def.swatches) {
        const dot = document.createElement('span');
        dot.className = 'theme-dot';
        if (/^#[0-9a-f]{6}$/i.test(hex)) {
          dot.style.backgroundColor = hex;
        }
        swatches.appendChild(dot);
      }

      const badge = document.createElement('span');
      badge.className = 'theme-badge';
      badge.textContent = def.scheme === 'auto' ? 'Auto' : def.scheme === 'dark' ? 'Dark' : 'Light';

      top.append(swatches, badge);

      const name = document.createElement('div');
      name.className = 'theme-name';
      name.textContent = def.label;

      card.append(top, name);
      card.addEventListener('click', async () => {
        await applyAndPersistTheme(def.id);
        renderThemeGallery();
      });

      grid.appendChild(card);
    }

    section.appendChild(grid);
    dom.themeDialogBody.appendChild(section);
  }
}

function openThemeGallery() {
  renderThemeGallery();
  dom.themeDialog.showModal();
}

/* ---------------- Event Listeners & Live Sync ---------------- */

let refreshDebounce = null;
function scheduleRefresh() {
  clearTimeout(refreshDebounce);
  refreshDebounce = setTimeout(() => {
    refreshData();
  }, 120);
}

async function refreshData() {
  await fetchBrowserSnapshot();
  updateThemeIcon();
  applyFiltersAndRender();
}

function wireEvents() {
  // Top bar actions
  dom.btnOpenWindow.addEventListener('click', () => openOrFocusManagerWindow());
  dom.btnOpenTab.addEventListener('click', () => openOrFocusManagerTab());
  dom.btnOpenSidePanel.addEventListener('click', async () => {
    try {
      await openManagerSidePanel(state.focusedWindowId);
      if (uiMode === 'popup') {
        window.close();
      }
    } catch (err) {
      showSnackbar(err.message || 'Side panel unavailable');
    }
  });
  dom.btnManageRules.addEventListener('click', () => openRulesDialog());
  dom.btnNewRuleQuick.addEventListener('click', () => openRulesDialog());
  dom.btnThemeGallery.addEventListener('click', () => openThemeGallery());
  dom.btnCloseThemeDialog.addEventListener('click', () => dom.themeDialog.close());
  dom.btnDoneThemeDialog.addEventListener('click', () => dom.themeDialog.close());
  dom.btnSettings.addEventListener('click', () => openSettingsDialog());

  dom.btnThemeToggle.addEventListener('click', async () => {
    const currentPref = state.profile?.settings?.theme || 'system';
    const currentScheme = document.documentElement.getAttribute('data-color-scheme') || 'light';
    let nextTheme;
    if (currentPref === 'vscode-solarized-dark') nextTheme = 'vscode-solarized-light';
    else if (currentPref === 'vscode-solarized-light') nextTheme = 'vscode-solarized-dark';
    else if (currentPref.startsWith('vscode-')) {
      nextTheme = currentScheme === 'dark' ? 'vscode-light' : 'vscode-dark';
    } else {
      nextTheme = currentScheme === 'dark' ? 'light' : 'dark';
    }
    await applyAndPersistTheme(nextTheme);
  });

  // Search
  dom.searchInput.addEventListener('input', () => {
    state.searchQuery = dom.searchInput.value;
    applyFiltersAndRender();
  });

  dom.btnClearSearch.addEventListener('click', () => {
    state.searchQuery = '';
    dom.searchInput.value = '';
    applyFiltersAndRender();
    dom.searchInput.focus();
  });

  dom.btnSaveSearchRule.addEventListener('click', () => {
    const raw = state.searchQuery.trim();
    const cleanTag = normalizeTag(raw.split(/\s+/)[0]);
    openRulesDialog(cleanTag, raw);
  });

  // View segmented control
  for (const btn of dom.viewButtons) {
    btn.addEventListener('click', () => {
      state.activeView = btn.dataset.view;
      renderActiveView();
    });
  }

  // Match mode toggle
  dom.btnMatchMode.addEventListener('click', async () => {
    const current = state.profile?.settings?.tagMatchMode || 'OR';
    const next = current === 'OR' ? 'AND' : 'OR';
    await saveSettings({ tagMatchMode: next });
    await refreshData();
  });

  // Results toolbar actions
  dom.btnSelectAllVisible.addEventListener('click', () => {
    const visibleIds = state.filteredTabs.map((t) => t.id);
    const allSelected = visibleIds.length > 0 && visibleIds.every((id) => state.selectedTabIds.has(id));
    for (const id of visibleIds) {
      if (allSelected) state.selectedTabIds.delete(id);
      else state.selectedTabIds.add(id);
    }
    applyFiltersAndRender();
  });

  dom.btnGatherFiltered.addEventListener('click', async () => {
    const ids = state.filteredTabs.map((t) => t.id);
    if (ids.length === 0) return;
    await gatherTabsToNewWindow(ids);
    showSnackbar(`Gathered ${ids.length} filtered tabs into a new window`);
    await refreshData();
  });

  dom.btnGroupFiltered.addEventListener('click', async () => {
    const ids = state.filteredTabs.map((t) => t.id);
    if (ids.length === 0) return;
    const label = state.selectedTags[0] || state.searchQuery.trim() || 'Filtered';
    await groupTabsInEdge(ids, label, 'blue', state.focusedWindowId);
    showSnackbar(`Grouped ${ids.length} tabs in Edge`);
    await refreshData();
  });

  dom.btnSleepFiltered.addEventListener('click', async () => {
    const slept = await sleepTabs(state.filteredTabs);
    showSnackbar(slept > 0 ? `Put ${slept} background tabs to sleep` : 'No background awake tabs to sleep');
    await refreshData();
  });

  // Floating Bulk Bar actions
  dom.btnBulkClear.addEventListener('click', () => {
    state.selectedTabIds.clear();
    applyFiltersAndRender();
  });

  dom.btnBulkTag.addEventListener('click', () => {
    const tabs = state.allTabs.filter((t) => state.selectedTabIds.has(t.id));
    if (tabs.length > 0) openQuickTagDialog(tabs);
  });

  dom.btnBulkGather.addEventListener('click', async () => {
    const ids = Array.from(state.selectedTabIds);
    await gatherTabsToNewWindow(ids);
    showSnackbar(`Gathered ${ids.length} selected tabs into a new window`);
    await refreshData();
  });

  dom.btnBulkGroup.addEventListener('click', async () => {
    const ids = Array.from(state.selectedTabIds);
    await groupTabsInEdge(ids, 'Selected', 'blue', state.focusedWindowId);
    showSnackbar(`Grouped ${ids.length} selected tabs`);
    await refreshData();
  });

  dom.btnBulkSleep.addEventListener('click', async () => {
    const tabs = state.allTabs.filter((t) => state.selectedTabIds.has(t.id));
    const slept = await sleepTabs(tabs);
    showSnackbar(`Put ${slept} tabs to sleep`);
    await refreshData();
  });

  dom.btnBulkMute.addEventListener('click', async () => {
    const tabs = state.allTabs.filter((t) => state.selectedTabIds.has(t.id));
    const shouldMute = tabs.some((t) => !t.muted);
    await setTabsMuted(tabs, shouldMute);
    showSnackbar(shouldMute ? `Muted ${tabs.length} tabs` : `Unmuted ${tabs.length} tabs`);
    await refreshData();
  });

  dom.btnBulkClose.addEventListener('click', () => {
    handleCloseTabs(Array.from(state.selectedTabIds));
  });

  // Rules dialog events
  dom.btnCloseRulesDialog.addEventListener('click', () => dom.rulesDialog.close());
  dom.btnDoneRulesDialog.addEventListener('click', () => dom.rulesDialog.close());
  dom.btnCancelRuleEdit.addEventListener('click', () => resetRuleForm());

  dom.ruleForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await upsertRule({
        id: dom.ruleEditId.value || undefined,
        tag: dom.ruleTagInput.value,
        keywords: dom.ruleKeywordsInput.value,
        scope: dom.ruleScopeSelect.value,
        color: state.selectedRuleColor,
      });
      resetRuleForm();
      await refreshData();
      renderRulesList();
      showSnackbar('Saved #keyword rule');
    } catch (err) {
      showSnackbar(err.message || 'Could not save rule');
    }
  });

  dom.btnResetRules.addEventListener('click', async () => {
    await resetDefaultRules();
    await refreshData();
    renderRulesList();
    showSnackbar('Restored starter #keyword rules');
  });

  // Quick Tag / Rename Window dialog events
  dom.btnCloseQuickTag.addEventListener('click', () => dom.quickTagDialog.close());
  dom.btnCancelQuickTag.addEventListener('click', () => dom.quickTagDialog.close());
  dom.quickTagForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const ctx = state.quickDialogContext;
    if (!ctx) return;

    if (ctx.type === 'tag') {
      const raw = dom.quickTagInput.value;
      let applied = null;
      for (const tab of ctx.tabs) {
        applied = await addManualTag(tab, raw);
      }
      dom.quickTagDialog.close();
      if (applied) {
        showSnackbar(`Applied ${applied} to ${ctx.tabs.length} tab(s)`);
        await refreshData();
      }
    } else if (ctx.type === 'renameWindow') {
      await setWindowCustomName(ctx.windowId, dom.quickTagInput.value);
      dom.quickTagDialog.close();
      showSnackbar('Updated window name');
      await refreshData();
    }
  });

  // Settings dialog events
  dom.btnCloseSettings.addEventListener('click', () => dom.settingsDialog.close());
  dom.btnSaveSettings.addEventListener('click', async () => {
    const theme = dom.settingTheme.value;
    localStorage.setItem('b007_theme_cache', theme);
    await saveSettings({
      theme,
      defaultClickMode: dom.settingClickMode.value,
      defaultView: dom.settingDefaultView.value,
      hideExtensionTabs: dom.settingHideSelf.checked,
      confirmBulkClose: dom.settingConfirmClose.checked,
    });
    await saveCustomAliases(parseAliasesTextarea(dom.settingAppAliases.value));
    dom.settingsDialog.close();
    await refreshData();
    showSnackbar('Saved settings for this Edge profile');
  });

  dom.btnExportConfig.addEventListener('click', async () => {
    const json = await exportProfileConfig();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'tabdock-profile-config.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showSnackbar('Exported profile configuration');
  });

  dom.btnImportConfig.addEventListener('click', () => dom.importConfigFile.click());
  dom.importConfigFile.addEventListener('change', async () => {
    const file = dom.importConfigFile.files?.[0];
    if (!file) return;
    try {
      if (file.size > 1024 * 1024) {
        throw new Error('Config file is too large (max 1 MB).');
      }
      const text = await file.text();
      await importProfileConfig(text);
      dom.importConfigFile.value = '';
      openSettingsDialog();
      await refreshData();
      showSnackbar('Imported configuration into this profile');
    } catch (err) {
      dom.importConfigFile.value = '';
      showSnackbar(err.message || 'Invalid JSON config');
    }
  });

  // Confirm dialog events
  dom.btnConfirmCancel.addEventListener('click', () => {
    state.pendingConfirmAction = null;
    dom.confirmDialog.close();
  });
  dom.btnConfirmOk.addEventListener('click', async () => {
    const fn = state.pendingConfirmAction;
    state.pendingConfirmAction = null;
    dom.confirmDialog.close();
    if (fn) await fn();
  });

  // Keyboard shortcuts inside UI
  document.addEventListener('keydown', (e) => {
    const activeTag = document.activeElement?.tagName;
    const isTyping = activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeTag === 'SELECT';

    if (e.key === '/' && !isTyping) {
      e.preventDefault();
      dom.searchInput.focus();
      dom.searchInput.select();
    } else if (e.key === 'Escape' && document.activeElement === dom.searchInput && state.searchQuery) {
      e.preventDefault();
      state.searchQuery = '';
      dom.searchInput.value = '';
      applyFiltersAndRender();
    }
  });

  // System OS dark-mode changes
  window.matchMedia?.('(prefers-color-scheme: dark)').addEventListener('change', () => {
    updateThemeIcon();
  });

  // Live Edge tab / window / group listeners
  if (typeof chrome !== 'undefined' && chrome.tabs) {
    chrome.tabs.onCreated.addListener(scheduleRefresh);
    chrome.tabs.onRemoved.addListener(scheduleRefresh);
    chrome.tabs.onUpdated.addListener(scheduleRefresh);
    chrome.tabs.onMoved.addListener(scheduleRefresh);
    chrome.tabs.onAttached.addListener(scheduleRefresh);
    chrome.tabs.onDetached.addListener(scheduleRefresh);
    chrome.tabs.onActivated.addListener(scheduleRefresh);
  }
  if (typeof chrome !== 'undefined' && chrome.windows) {
    chrome.windows.onCreated.addListener(scheduleRefresh);
    chrome.windows.onRemoved.addListener(scheduleRefresh);
    chrome.windows.onFocusChanged.addListener(scheduleRefresh);
  }
  if (typeof chrome !== 'undefined' && chrome.tabGroups) {
    chrome.tabGroups.onUpdated.addListener(scheduleRefresh);
    chrome.tabGroups.onRemoved.addListener(scheduleRefresh);
  }
  if (typeof chrome !== 'undefined' && chrome.storage) {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === 'local') scheduleRefresh();
    });
  }

  // Live Task Manager telemetry polling
  setInterval(async () => {
    if (state.activeView === 'tasks' && !document.hidden) {
      state.systemStats = await fetchSystemStats();
      renderSummary();
      renderActiveView();
    }
  }, 2500);
}

async function init() {
  hydrateStaticIcons();
  wireEvents();
  await fetchBrowserSnapshot();
  state.activeView = state.profile?.settings?.defaultView || 'apps';
  updateThemeIcon();
  applyFiltersAndRender();
  if (uiMode === 'popup' || uiMode === 'window') {
    dom.searchInput.focus();
  }
}

init();
