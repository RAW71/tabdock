/**
 * Edge MV3 tab, window, tabGroup, and system telemetry orchestration helpers.
 */

const CHROME_GROUP_COLORS = {
  blue: 'blue',
  rose: 'red',
  amber: 'yellow',
  emerald: 'green',
  violet: 'purple',
  teal: 'cyan',
  indigo: 'blue',
  slate: 'grey',
};

let prevCpuSnapshot = null;

export async function focusTab(tabId, windowId) {
  if (windowId != null) {
    await chrome.windows.update(windowId, { focused: true }).catch(() => {});
  }
  await chrome.tabs.update(tabId, { active: true }).catch(() => {});
}

export async function focusWindow(windowId) {
  await chrome.windows.update(windowId, { focused: true }).catch(() => {});
}

export async function sleepTabs(tabs) {
  const list = Array.isArray(tabs) ? tabs : [tabs];
  const results = await Promise.allSettled(
    list
      .filter((t) => t && !t.sleeping && !t.discarded && !t.active)
      .map((t) => chrome.tabs.discard(t.id))
  );
  return results.filter((r) => r.status === 'fulfilled').length;
}

export async function reloadTabs(tabs) {
  const list = Array.isArray(tabs) ? tabs : [tabs];
  await Promise.allSettled(list.map((t) => chrome.tabs.reload(t.id)));
}

export async function setTabsMuted(tabs, muted) {
  const list = Array.isArray(tabs) ? tabs : [tabs];
  await Promise.allSettled(
    list.map((t) => chrome.tabs.update(t.id, { muted: Boolean(muted) }))
  );
}

export async function setTabsPinned(tabs, pinned) {
  const list = Array.isArray(tabs) ? tabs : [tabs];
  await Promise.allSettled(
    list.map((t) => chrome.tabs.update(t.id, { pinned: Boolean(pinned) }))
  );
}

export async function closeTabs(tabIds) {
  const ids = (Array.isArray(tabIds) ? tabIds : [tabIds]).filter((id) => id != null);
  if (ids.length === 0) return;
  await chrome.tabs.remove(ids).catch(async () => {
    await Promise.allSettled(ids.map((id) => chrome.tabs.remove(id)));
  });
}

/**
 * Gathers tabs from across multiple Edge windows into one dedicated normal Edge window.
 */
export async function gatherTabsToNewWindow(tabIds) {
  const ids = (Array.isArray(tabIds) ? tabIds : []).filter((id) => id != null);
  if (ids.length === 0) return null;

  const [firstId, ...restIds] = ids;
  const createdWin = await chrome.windows.create({
    tabId: firstId,
    type: 'normal',
    focused: true,
  });

  if (restIds.length > 0 && createdWin?.id != null) {
    await chrome.tabs.move(restIds, { windowId: createdWin.id, index: -1 }).catch(async () => {
      for (const id of restIds) {
        await chrome.tabs.move(id, { windowId: createdWin.id, index: -1 }).catch(() => {});
      }
    });
  }

  return createdWin;
}

/**
 * Moves tabs into the specified normal window (or creates one if target isn't normal).
 */
export async function gatherTabsToWindow(tabIds, targetWindowId) {
  const ids = (Array.isArray(tabIds) ? tabIds : []).filter((id) => id != null);
  if (ids.length === 0) return null;

  const allWindows = await chrome.windows.getAll({ windowTypes: ['normal'] });
  let target = allWindows.find((w) => w.id === targetWindowId);
  if (!target) {
    target = allWindows.find((w) => w.focused) || allWindows[0];
  }
  if (!target) {
    return gatherTabsToNewWindow(ids);
  }

  await chrome.tabs.move(ids, { windowId: target.id, index: -1 }).catch(async () => {
    for (const id of ids) {
      await chrome.tabs.move(id, { windowId: target.id, index: -1 }).catch(() => {});
    }
  });

  await chrome.windows.update(target.id, { focused: true }).catch(() => {});
  await chrome.tabs.update(ids[0], { active: true }).catch(() => {});
  return target;
}

/**
 * Gathers matching tabs into a single window and wraps them in a colored Edge Tab Group.
 */
export async function groupTabsInEdge(tabIds, title = 'TabDock', colorKey = 'blue', preferredWindowId = null) {
  const ids = (Array.isArray(tabIds) ? tabIds : []).filter((id) => id != null);
  if (ids.length === 0) return null;

  const allWindows = await chrome.windows.getAll({ windowTypes: ['normal'] });
  let targetWin = allWindows.find((w) => w.id === preferredWindowId) || allWindows.find((w) => w.focused) || allWindows[0];

  if (!targetWin) {
    targetWin = await gatherTabsToNewWindow(ids);
  } else {
    await chrome.tabs.move(ids, { windowId: targetWin.id, index: -1 }).catch(async () => {
      for (const id of ids) {
        await chrome.tabs.move(id, { windowId: targetWin.id, index: -1 }).catch(() => {});
      }
    });
  }

  if (!targetWin) return null;

  const groupId = await chrome.tabs.group({
    tabIds: ids,
    createProperties: { windowId: targetWin.id },
  });

  const groupColor = CHROME_GROUP_COLORS[colorKey] || 'blue';
  if (chrome.tabGroups?.update) {
    await chrome.tabGroups.update(groupId, {
      title: String(title).slice(0, 32),
      color: groupColor,
    }).catch(() => {});
  }

  await chrome.windows.update(targetWin.id, { focused: true }).catch(() => {});
  return groupId;
}

export async function openOrFocusManagerWindow() {
  const targetUrl = chrome.runtime.getURL('src/ui/app.html?mode=window');
  const windows = await chrome.windows.getAll({ populate: true });
  for (const win of windows) {
    const match = (win.tabs || []).find((t) => t.url === targetUrl);
    if (match) {
      await chrome.windows.update(win.id, { focused: true });
      await chrome.tabs.update(match.id, { active: true });
      return win;
    }
  }
  return chrome.windows.create({
    url: targetUrl,
    type: 'popup',
    width: 1220,
    height: 820,
    focused: true,
  });
}

export async function openOrFocusManagerTab() {
  const baseUrl = chrome.runtime.getURL('src/ui/app.html?mode=tab');
  const tabs = await chrome.tabs.query({ url: baseUrl });
  if (tabs.length > 0) {
    const existing = tabs[0];
    await focusTab(existing.id, existing.windowId);
    return existing;
  }

  const normalWindows = await chrome.windows.getAll({ windowTypes: ['normal'] });
  const targetWin = normalWindows.find((w) => w.focused) || normalWindows[0];
  if (targetWin) {
    const created = await chrome.tabs.create({ windowId: targetWin.id, url: baseUrl, active: true });
    await chrome.windows.update(targetWin.id, { focused: true });
    return created;
  }
  return chrome.windows.create({ url: baseUrl, type: 'normal', focused: true });
}

export async function openManagerSidePanel(windowId) {
  if (!chrome.sidePanel?.open) {
    throw new Error('Side Panel API is not supported in this browser version.');
  }
  let targetId = windowId;
  if (targetId == null) {
    const normalWindows = await chrome.windows.getAll({ windowTypes: ['normal'] });
    const focused = normalWindows.find((w) => w.focused) || normalWindows[0];
    targetId = focused?.id;
  }
  if (targetId != null) {
    await chrome.sidePanel.open({ windowId: targetId });
  }
}

export async function fetchSystemStats() {
  let memory = null;
  let cpuPercent = null;

  if (chrome.system?.memory?.getInfo) {
    try {
      const mem = await chrome.system.memory.getInfo();
      const totalBytes = mem.capacity || 0;
      const availBytes = mem.availableCapacity || 0;
      const usedBytes = Math.max(0, totalBytes - availBytes);
      memory = {
        totalGB: +(totalBytes / 1024 ** 3).toFixed(1),
        usedGB: +(usedBytes / 1024 ** 3).toFixed(1),
        percent: totalBytes > 0 ? Math.round((usedBytes / totalBytes) * 100) : 0,
      };
    } catch {
      memory = null;
    }
  }

  if (chrome.system?.cpu?.getInfo) {
    try {
      const info = await chrome.system.cpu.getInfo();
      const totals = (info.processors || []).reduce(
        (acc, p) => {
          const u = p.usage || {};
          acc.active += (u.user || 0) + (u.kernel || 0);
          acc.total += u.total || 0;
          return acc;
        },
        { active: 0, total: 0 }
      );

      if (prevCpuSnapshot && totals.total > prevCpuSnapshot.total) {
        const dActive = totals.active - prevCpuSnapshot.active;
        const dTotal = totals.total - prevCpuSnapshot.total;
        cpuPercent = Math.min(100, Math.max(0, Math.round((dActive / dTotal) * 100)));
      }
      prevCpuSnapshot = totals;
    } catch {
      cpuPercent = null;
    }
  }

  return { memory, cpuPercent };
}
