import { createIcon } from './icons.js';

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = String(text);
  return node;
}

export function formatIdleAge(lastActiveAt, isActive) {
  if (isActive) return 'Active now';
  if (!lastActiveAt) return 'Session start';
  const diffSec = Math.max(0, Math.floor((Date.now() - lastActiveAt) / 1000));
  if (diffSec < 60) return 'Just now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m idle`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h idle`;
  const days = Math.floor(hrs / 24);
  return `${days}d idle`;
}

const SAFE_DATA_IMAGE_RE = /^data:image\/(?:png|jpeg|jpg|gif|webp|x-icon|vnd\.microsoft\.icon);base64,[a-z0-9+/=]+$/i;
const VALID_COLORS = new Set(['blue', 'rose', 'amber', 'emerald', 'violet', 'teal', 'indigo', 'slate']);

export function resolveFaviconSrc(tab) {
  if (typeof chrome !== 'undefined' && chrome.runtime?.getURL && tab.url && /^https?:\/\//i.test(tab.url)) {
    const u = new URL(chrome.runtime.getURL('/_favicon/'));
    u.searchParams.set('pageUrl', tab.url);
    u.searchParams.set('size', '32');
    return u.toString();
  }
  if (tab.favIconUrl && typeof tab.favIconUrl === 'string') {
    if (tab.favIconUrl.startsWith('https://')) {
      return tab.favIconUrl;
    }
    if (SAFE_DATA_IMAGE_RE.test(tab.favIconUrl)) {
      return tab.favIconUrl;
    }
  }
  return '';
}

function createFaviconElement(tab, fallbackLetter) {
  const wrap = el('span', 'tab-favicon-wrap');
  const src = resolveFaviconSrc(tab);

  if (!src) {
    wrap.appendChild(createIcon('globe', true));
    return wrap;
  }

  const img = document.createElement('img');
  img.src = src;
  img.alt = '';
  img.loading = 'lazy';
  img.addEventListener('error', () => {
    wrap.textContent = '';
    if (fallbackLetter) {
      wrap.textContent = fallbackLetter.toUpperCase();
    } else {
      wrap.appendChild(createIcon('globe', true));
    }
  });
  wrap.appendChild(img);
  return wrap;
}

function createTagChipElement(tagObj, tab, callbacks, interactiveRemove = true) {
  const chip = el('span', 'tag-chip');
  chip.dataset.color = VALID_COLORS.has(tagObj.color) ? tagObj.color : 'blue';

  const labelBtn = el('button', 'tag-remove-btn', tagObj.tag);
  labelBtn.type = 'button';
  labelBtn.title = `Filter by ${tagObj.tag}`;
  labelBtn.style.opacity = '1';
  labelBtn.style.padding = '0';
  labelBtn.style.fontWeight = '600';
  labelBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    callbacks.onClickTag(tagObj.tag);
  });
  chip.appendChild(labelBtn);

  if (interactiveRemove && tagObj.source === 'manual') {
    const rmBtn = el('button', 'tag-remove-btn', '×');
    rmBtn.type = 'button';
    rmBtn.title = `Remove ${tagObj.tag} from this tab`;
    rmBtn.setAttribute('aria-label', `Remove ${tagObj.tag}`);
    rmBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      callbacks.onRemoveManualTag(tab, tagObj.tag);
    });
    chip.appendChild(rmBtn);
  }

  return chip;
}

function createStatusPills(tab) {
  const pills = [];

  if (tab.active) {
    pills.push(el('span', 'pill pill-active', 'Active'));
  }
  if (tab.audible) {
    pills.push(el('span', 'pill pill-audio', tab.muted ? 'Audio (Muted)' : 'Playing Audio'));
  } else if (tab.muted) {
    pills.push(el('span', 'pill', 'Muted'));
  }
  if (tab.sleeping) {
    pills.push(el('span', 'pill pill-sleeping', 'Sleeping'));
  }
  if (tab.loading) {
    pills.push(el('span', 'pill pill-warning', 'Loading'));
  }
  if (tab.pinned) {
    pills.push(el('span', 'pill', 'Pinned'));
  }
  if (tab.groupTitle) {
    pills.push(el('span', 'pill', `Group: ${tab.groupTitle}`));
  }

  return pills;
}

function createActionIconBtn(iconName, title, onClick, extraClass = '') {
  const btn = el('button', `icon-btn small ${extraClass}`.trim());
  btn.type = 'button';
  btn.title = title;
  btn.setAttribute('aria-label', title);
  btn.appendChild(createIcon(iconName, true));
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    onClick();
  });
  return btn;
}

function createTabRow(tab, selectedTabIds, callbacks, { showAppBadge = true, showWindowBadge = true } = {}) {
  const row = el('div', 'tab-row');
  if (tab.active) row.classList.add('is-active');
  if (tab.sleeping) row.classList.add('is-sleeping');

  const checkbox = document.createElement('input');
  checkbox.type = 'checkbox';
  checkbox.className = 'tab-checkbox';
  checkbox.checked = selectedTabIds.has(tab.id);
  checkbox.setAttribute('aria-label', `Select ${tab.title}`);
  checkbox.addEventListener('change', () => {
    callbacks.onToggleSelect(tab.id, checkbox.checked);
  });

  const favWrap = createFaviconElement(tab);

  const body = el('div', 'tab-body');

  const titleBtn = el('button', 'tab-title-btn', tab.title);
  titleBtn.type = 'button';
  titleBtn.title = `${tab.title}\n${tab.url}`;
  titleBtn.addEventListener('click', () => callbacks.onFocusTab(tab));
  body.appendChild(titleBtn);

  const metaLine = el('div', 'tab-meta-line');
  if (showAppBadge) {
    metaLine.appendChild(el('span', 'pill', tab.appName));
  }
  if (showWindowBadge) {
    metaLine.appendChild(el('span', 'pill', tab.windowLabel));
  }
  metaLine.appendChild(el('span', 'tab-domain', tab.domain));
  for (const p of createStatusPills(tab)) {
    metaLine.appendChild(p);
  }
  body.appendChild(metaLine);

  const tagsLine = el('div', 'tab-tags-line');
  for (const t of tab.tags) {
    tagsLine.appendChild(createTagChipElement(t, tab, callbacks, true));
  }
  const addTagBtn = el('button', 'add-tag-mini', '+ #tag');
  addTagBtn.type = 'button';
  addTagBtn.title = 'Add custom #keyword tag to this tab';
  addTagBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    callbacks.onOpenQuickTag([tab]);
  });
  tagsLine.appendChild(addTagBtn);
  body.appendChild(tagsLine);

  const actions = el('div', 'tab-row-actions');
  if (tab.sleeping) {
    actions.appendChild(
      createActionIconBtn('refresh', 'Wake / Reload tab', () => callbacks.onReloadTab(tab))
    );
  } else if (!tab.active) {
    actions.appendChild(
      createActionIconBtn('sleep', 'Put tab to sleep (free RAM)', () => callbacks.onSleepTab(tab))
    );
  }
  actions.appendChild(
    createActionIconBtn(
      tab.muted ? 'volumeOff' : 'volumeUp',
      tab.muted ? 'Unmute tab' : 'Mute tab',
      () => callbacks.onToggleMute(tab),
      tab.audible ? 'active-state' : ''
    )
  );
  actions.appendChild(
    createActionIconBtn('close', 'Close tab', () => callbacks.onCloseTabs([tab.id]), 'danger')
  );

  row.append(checkbox, favWrap, body, actions);
  return row;
}

function createGroupCard({
  avatarTab,
  avatarText,
  avatarColor,
  title,
  subtitle,
  tabs,
  selectedTabIds,
  callbacks,
  showAppBadge,
  showWindowBadge,
  extraHeaderAction,
}) {
  const card = el('article', 'group-card');
  const header = el('header', 'group-header');

  const titleWrap = el('div', 'group-title-wrap');
  const avatar = el('div', 'app-avatar');
  if (avatarColor && VALID_COLORS.has(avatarColor)) {
    avatar.dataset.color = avatarColor;
  }
  if (avatarTab) {
    const src = resolveFaviconSrc(avatarTab);
    if (src) {
      const img = document.createElement('img');
      img.src = src;
      img.alt = '';
      img.addEventListener('error', () => {
        avatar.textContent = avatarText || title.charAt(0).toUpperCase();
      });
      avatar.appendChild(img);
    } else {
      avatar.textContent = avatarText || title.charAt(0).toUpperCase();
    }
  } else {
    avatar.textContent = avatarText || '#';
  }

  const titleMeta = el('div', 'group-title-meta');
  titleMeta.appendChild(el('h2', 'group-title', title));
  titleMeta.appendChild(el('div', 'group-subtitle', subtitle));

  titleWrap.append(avatar, titleMeta);

  const actions = el('div', 'group-actions');
  if (extraHeaderAction) {
    actions.appendChild(extraHeaderAction);
  }
  const tabIds = tabs.map((t) => t.id);

  actions.appendChild(
    createActionIconBtn('gather', `Gather all ${tabs.length} tabs into one Edge window`, () =>
      callbacks.onGatherGroup(tabIds, title)
    )
  );
  actions.appendChild(
    createActionIconBtn('group', `Create Edge Tab Group "${title}"`, () =>
      callbacks.onGroupInEdge(tabIds, title, avatarColor || 'blue')
    )
  );
  actions.appendChild(
    createActionIconBtn('sleep', 'Put background tabs in this group to sleep', () =>
      callbacks.onSleepGroup(tabs)
    )
  );
  actions.appendChild(
    createActionIconBtn(
      'close',
      `Close all ${tabs.length} tabs in "${title}"`,
      () => callbacks.onCloseTabs(tabIds, `Close all ${tabs.length} tabs in "${title}"?`),
      'danger'
    )
  );

  header.append(titleWrap, actions);
  card.appendChild(header);

  const list = el('div', 'tab-list');
  for (const tab of tabs) {
    list.appendChild(
      createTabRow(tab, selectedTabIds, callbacks, { showAppBadge, showWindowBadge })
    );
  }
  card.appendChild(list);
  return card;
}

export function renderEmptyState(container, hasQueryOrFilters, onClearAll) {
  container.textContent = '';
  const box = el('div', 'empty-state');
  box.appendChild(createIcon('search'));
  box.appendChild(
    el(
      'h3',
      '',
      hasQueryOrFilters ? 'No active tabs match your filter' : 'No open tabs found in this profile'
    )
  );
  box.appendChild(
    el(
      'p',
      '',
      hasQueryOrFilters
        ? 'Try clearing a #keyword chip, switching ANY/ALL mode, or editing your search query.'
        : 'Open any website in Microsoft Edge and it will automatically appear here.'
    )
  );
  if (hasQueryOrFilters) {
    const btn = el('button', 'btn btn-tonal', 'Reset filters');
    btn.type = 'button';
    btn.addEventListener('click', onClearAll);
    box.appendChild(btn);
  }
  container.appendChild(box);
}

export function renderAppsView(container, groups, selectedTabIds, callbacks) {
  container.textContent = '';
  const grid = el('div', 'cards-grid');

  for (const g of groups) {
    const winWord = g.windowCount === 1 ? '1 window' : `${g.windowCount} windows`;
    const tabWord = g.tabs.length === 1 ? '1 tab' : `${g.tabs.length} tabs`;
    const extras = [];
    if (g.audibleCount > 0) extras.push(`${g.audibleCount} audio`);
    if (g.sleepingCount > 0) extras.push(`${g.sleepingCount} sleeping`);
    const subtitle = [`${tabWord} across ${winWord}`, ...extras].join(' · ');

    grid.appendChild(
      createGroupCard({
        avatarTab: g.tabs[0],
        avatarText: g.title.charAt(0).toUpperCase(),
        title: g.title,
        subtitle,
        tabs: g.tabs,
        selectedTabIds,
        callbacks,
        showAppBadge: false,
        showWindowBadge: true,
      })
    );
  }

  container.appendChild(grid);
}

export function renderTagsView(container, groups, selectedTabIds, callbacks) {
  container.textContent = '';
  const grid = el('div', 'cards-grid');

  for (const g of groups) {
    const winWord = g.windowCount === 1 ? '1 window' : `${g.windowCount} windows`;
    const tabWord = g.tabs.length === 1 ? '1 tab' : `${g.tabs.length} tabs`;
    const subtitle = `${tabWord} · ${winWord}`;

    grid.appendChild(
      createGroupCard({
        avatarTab: null,
        avatarText: g.title === 'Untagged' ? '?' : '#',
        avatarColor: g.color || 'blue',
        title: g.title,
        subtitle,
        tabs: g.tabs,
        selectedTabIds,
        callbacks,
        showAppBadge: true,
        showWindowBadge: true,
      })
    );
  }

  container.appendChild(grid);
}

export function renderWindowsView(container, groups, selectedTabIds, callbacks) {
  container.textContent = '';
  const grid = el('div', 'cards-grid');

  for (const g of groups) {
    const tabWord = g.tabs.length === 1 ? '1 tab' : `${g.tabs.length} tabs`;
    const appWord = g.appCount === 1 ? '1 app' : `${g.appCount} apps`;
    const subtitle = `${tabWord} · ${appWord}${g.focused ? ' · Focused' : ''}`;

    const renameBtn = createActionIconBtn('edit', 'Rename this window', () =>
      callbacks.onRenameWindow(g.windowId, g.title)
    );

    const card = createGroupCard({
      avatarTab: null,
      avatarText: `W${g.windowNumber}`,
      avatarColor: g.focused ? 'blue' : 'slate',
      title: g.title,
      subtitle,
      tabs: g.tabs,
      selectedTabIds,
      callbacks,
      showAppBadge: true,
      showWindowBadge: false,
      extraHeaderAction: renameBtn,
    });
    grid.appendChild(card);
  }

  container.appendChild(grid);
}

export function renderTaskManagerView(
  container,
  allTabs,
  filteredTabs,
  systemStats,
  sortState,
  selectedTabIds,
  callbacks
) {
  container.textContent = '';

  const totalCount = allTabs.length;
  const sleepingCount = allTabs.filter((t) => t.sleeping).length;
  const awakeCount = totalCount - sleepingCount;
  const audibleCount = allTabs.filter((t) => t.audible).length;

  // 1. Resource & Process Telemetry Cards
  const statsGrid = el('div', 'task-stats-grid');

  const tabsCard = el('div', 'stat-card');
  tabsCard.appendChild(el('div', 'stat-label', 'Active Renderer Tabs'));
  tabsCard.appendChild(el('div', 'stat-value', `${awakeCount} / ${totalCount}`));
  tabsCard.appendChild(
    el('div', 'stat-sub', `${sleepingCount} sleeping · ${audibleCount} playing audio`)
  );
  statsGrid.appendChild(tabsCard);

  const memCard = el('div', 'stat-card');
  memCard.appendChild(el('div', 'stat-label', 'System Memory (RAM)'));
  if (systemStats?.memory) {
    const { usedGB, totalGB, percent } = systemStats.memory;
    memCard.appendChild(el('div', 'stat-value', `${usedGB} / ${totalGB} GB`));
    memCard.appendChild(el('div', 'stat-sub', `${percent}% system RAM in use`));
    const track = el('div', 'progress-track');
    const fill = el('div', 'progress-fill');
    fill.style.width = `${percent}%`;
    track.appendChild(fill);
    memCard.appendChild(track);
  } else {
    memCard.appendChild(el('div', 'stat-value', '—'));
    memCard.appendChild(el('div', 'stat-sub', 'System memory metric unavailable'));
  }
  statsGrid.appendChild(memCard);

  const cpuCard = el('div', 'stat-card');
  cpuCard.appendChild(el('div', 'stat-label', 'System CPU Load'));
  if (systemStats?.cpuPercent != null) {
    cpuCard.appendChild(el('div', 'stat-value', `${systemStats.cpuPercent}%`));
    cpuCard.appendChild(el('div', 'stat-sub', 'Live system processor activity'));
    const track = el('div', 'progress-track');
    const fill = el('div', 'progress-fill');
    fill.style.width = `${systemStats.cpuPercent}%`;
    track.appendChild(fill);
    cpuCard.appendChild(track);
  } else {
    cpuCard.appendChild(el('div', 'stat-value', 'Sampling…'));
    cpuCard.appendChild(el('div', 'stat-sub', 'Measuring CPU delta'));
  }
  statsGrid.appendChild(cpuCard);

  container.appendChild(statsGrid);

  // Informational note on Stable Edge per-tab RAM API policy
  const infoBanner = el('div', 'task-info-banner');
  infoBanner.appendChild(
    el(
      'span',
      '',
      'Tip: Sleep idle tabs to reclaim renderer RAM immediately. (Stable Edge restricts per-tab MB readings to Edge’s built-in Shift+Esc Task Manager.)'
    )
  );
  const sleepIdleBtn = el('button', 'btn btn-tonal btn-sm', 'Sleep idle (>15m)');
  sleepIdleBtn.type = 'button';
  sleepIdleBtn.addEventListener('click', () => callbacks.onSleepIdleTabs(15));
  infoBanner.appendChild(sleepIdleBtn);
  container.appendChild(infoBanner);

  // 2. Sortable Dense Task Table
  const sorted = [...filteredTabs].sort((a, b) => {
    const dir = sortState.dir === 'asc' ? 1 : -1;
    switch (sortState.col) {
      case 'app':
        return a.appName.localeCompare(b.appName) * dir;
      case 'window':
        return (a.windowNumber - b.windowNumber) * dir;
      case 'state': {
        const score = (t) => (t.audible ? 4 : t.active ? 3 : t.loading ? 2 : t.sleeping ? 0 : 1);
        return (score(a) - score(b)) * dir;
      }
      case 'idle':
        return ((a.lastActiveAt || 0) - (b.lastActiveAt || 0)) * dir;
      case 'title':
      default:
        return a.title.localeCompare(b.title) * dir;
    }
  });

  const tableWrap = el('div', 'task-table-wrap');
  const table = el('table', 'task-table');

  const thead = document.createElement('thead');
  const headRow = document.createElement('tr');

  const selectAllTh = document.createElement('th');
  const selectAllCb = document.createElement('input');
  selectAllCb.type = 'checkbox';
  selectAllCb.className = 'tab-checkbox';
  selectAllCb.checked = sorted.length > 0 && sorted.every((t) => selectedTabIds.has(t.id));
  selectAllCb.setAttribute('aria-label', 'Select all visible tasks');
  selectAllCb.addEventListener('change', () =>
    callbacks.onToggleSelectAll(sorted.map((t) => t.id), selectAllCb.checked)
  );
  selectAllTh.appendChild(selectAllCb);
  headRow.appendChild(selectAllTh);

  const columns = [
    { key: 'title', label: 'Tab & App' },
    { key: 'window', label: 'Window' },
    { key: 'tags', label: '#Keywords', sortable: false },
    { key: 'state', label: 'State' },
    { key: 'idle', label: 'Activity / Idle' },
    { key: 'actions', label: 'Controls', sortable: false },
  ];

  for (const col of columns) {
    const th = document.createElement('th');
    if (col.sortable === false) {
      th.textContent = col.label;
    } else {
      const sortBtn = el('button', 'sort-btn');
      sortBtn.type = 'button';
      const arrow =
        sortState.col === col.key ? (sortState.dir === 'asc' ? ' ▲' : ' ▼') : '';
      sortBtn.textContent = `${col.label}${arrow}`;
      sortBtn.addEventListener('click', () => callbacks.onSortChange(col.key));
      th.appendChild(sortBtn);
    }
    headRow.appendChild(th);
  }
  thead.appendChild(headRow);
  table.appendChild(thead);

  const tbody = document.createElement('tbody');
  for (const tab of sorted) {
    const tr = document.createElement('tr');
    if (tab.sleeping) tr.classList.add('is-sleeping');

    // Checkbox
    const tdCb = document.createElement('td');
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.className = 'tab-checkbox';
    cb.checked = selectedTabIds.has(tab.id);
    cb.addEventListener('change', () => callbacks.onToggleSelect(tab.id, cb.checked));
    tdCb.appendChild(cb);
    tr.appendChild(tdCb);

    // Tab + App
    const tdTitle = document.createElement('td');
    const titleCell = el('div', 'task-title-cell');
    titleCell.appendChild(createFaviconElement(tab));
    const textCol = el('div', 'tab-body');
    const tBtn = el('button', 'tab-title-btn', tab.title);
    tBtn.type = 'button';
    tBtn.title = tab.url;
    tBtn.addEventListener('click', () => callbacks.onFocusTab(tab));
    textCol.appendChild(tBtn);
    textCol.appendChild(el('div', 'live-summary-line', `${tab.appName} · ${tab.domain}`));
    titleCell.appendChild(textCol);
    tdTitle.appendChild(titleCell);
    tr.appendChild(tdTitle);

    // Window
    const tdWin = document.createElement('td');
    tdWin.appendChild(el('span', 'pill', tab.windowLabel));
    tr.appendChild(tdWin);

    // Tags
    const tdTags = document.createElement('td');
    const tagsBox = el('div', 'tab-tags-line');
    for (const tagObj of tab.tags) {
      tagsBox.appendChild(createTagChipElement(tagObj, tab, callbacks, true));
    }
    const plusBtn = el('button', 'add-tag-mini', '+');
    plusBtn.type = 'button';
    plusBtn.title = 'Add #tag';
    plusBtn.addEventListener('click', () => callbacks.onOpenQuickTag([tab]));
    tagsBox.appendChild(plusBtn);
    tdTags.appendChild(tagsBox);
    tr.appendChild(tdTags);

    // State
    const tdState = document.createElement('td');
    const stateBox = el('div', 'tab-tags-line');
    const pills = createStatusPills(tab);
    if (pills.length === 0) {
      stateBox.appendChild(el('span', 'pill', 'Awake'));
    } else {
      pills.forEach((p) => stateBox.appendChild(p));
    }
    tdState.appendChild(stateBox);
    tr.appendChild(tdState);

    // Idle
    const tdIdle = document.createElement('td');
    tdIdle.textContent = formatIdleAge(tab.lastActiveAt, tab.active);
    tr.appendChild(tdIdle);

    // Actions
    const tdAct = document.createElement('td');
    const actBox = el('div', 'results-actions');
    if (tab.sleeping) {
      actBox.appendChild(createActionIconBtn('refresh', 'Wake / Reload', () => callbacks.onReloadTab(tab)));
    } else if (!tab.active) {
      actBox.appendChild(createActionIconBtn('sleep', 'Sleep / Discard', () => callbacks.onSleepTab(tab)));
    }
    actBox.appendChild(
      createActionIconBtn(
        tab.muted ? 'volumeOff' : 'volumeUp',
        tab.muted ? 'Unmute' : 'Mute',
        () => callbacks.onToggleMute(tab)
      )
    );
    actBox.appendChild(
      createActionIconBtn('close', 'Kill / Close tab', () => callbacks.onCloseTabs([tab.id]), 'danger')
    );
    tdAct.appendChild(actBox);
    tr.appendChild(tdAct);

    tbody.appendChild(tr);
  }

  table.appendChild(tbody);
  tableWrap.appendChild(table);
  container.appendChild(tableWrap);
}
