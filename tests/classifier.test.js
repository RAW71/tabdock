import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyTabs,
  filterTabs,
  groupTabsByApp,
  groupTabsByTag,
  groupTabsByWindow,
  normalizeTag,
} from '../src/core/classifier.js';
import { DEFAULT_RULES } from '../src/core/defaults.js';

const SAMPLE_TABS = [
  {
    id: 101,
    windowId: 10,
    index: 0,
    title: 'Keyboards - Amazon.com',
    url: 'https://www.amazon.com/dp/B09123',
    active: true,
    audible: false,
    discarded: false,
    pinned: false,
  },
  {
    id: 102,
    windowId: 20,
    index: 0,
    title: 'Shopping Cart - Amazon.in',
    url: 'https://www.amazon.in/gp/cart/view.html',
    active: false,
    audible: false,
    discarded: true,
    pinned: false,
  },
  {
    id: 103,
    windowId: 30,
    index: 1,
    title: 'TypeScript Tutorial - YouTube',
    url: 'https://www.youtube.com/watch?v=ts123',
    active: false,
    audible: true,
    discarded: false,
    pinned: false,
    mutedInfo: { muted: false },
  },
  {
    id: 104,
    windowId: 10,
    index: 1,
    title: 'Youtube Shorts Mix - YouTube',
    url: 'https://www.youtube.com/shorts/xyz',
    active: false,
    audible: false,
    discarded: false,
    pinned: true,
  },
  {
    id: 105,
    windowId: 20,
    index: 1,
    title: 'Local Weather Forecast',
    url: 'https://weather.example.org/city',
    active: false,
    audible: false,
    discarded: false,
    pinned: false,
  },
];

test('normalizes tags cleanly while preserving display casing', () => {
  assert.equal(normalizeTag('youtube'), '#youtube');
  assert.equal(normalizeTag('##YouTube'), '#YouTube');
  assert.equal(normalizeTag('  My Keyword  '), '#My-Keyword');
  assert.equal(normalizeTag('###'), '');
});

test('classifies tabs across windows with rule #tags and manual #anykeyword tags', () => {
  const customRules = [
    ...DEFAULT_RULES,
    {
      id: 'custom-ts',
      tag: '#TypeScript',
      keywords: ['typescript'],
      scope: 'title',
      color: 'blue',
      enabled: true,
    },
  ];

  const classified = classifyTabs(SAMPLE_TABS, {
    rules: customRules,
    manualUrlTags: {
      'https://www.youtube.com/watch?v=ts123': ['#WatchLater', '#youtube'], // duplicate #youtube ignored
    },
    manualTabTags: {
      '105': ['#morning'],
    },
  });

  const ytTutorial = classified.find((t) => t.id === 103);
  assert.deepEqual(
    ytTutorial.tags.map((t) => t.tag),
    ['#YouTube', '#TypeScript', '#WatchLater']
  );

  const weather = classified.find((t) => t.id === 105);
  assert.deepEqual(
    weather.tags.map((t) => t.tag),
    ['#morning']
  );
});

test('groups Amazon tabs from multiple Edge windows together under one App card', () => {
  const classified = classifyTabs(SAMPLE_TABS, { rules: DEFAULT_RULES });
  const appGroups = groupTabsByApp(classified);
  const amazon = appGroups.find((g) => g.title === 'Amazon');
  assert.ok(amazon);
  assert.equal(amazon.tabs.length, 2);
  assert.equal(amazon.windowCount, 2);
  assert.equal(amazon.multiWindow, true);
});

test('filters tabs by keyword search, #tags, @app, is:audio, and -exclusions', () => {
  const classified = classifyTabs(SAMPLE_TABS, { rules: DEFAULT_RULES });

  const ytOnly = filterTabs(classified, { query: '#youtube' });
  assert.deepEqual(ytOnly.map((t) => t.id), [103, 104]);

  const ytNoShorts = filterTabs(classified, { query: '#youtube -shorts' });
  assert.deepEqual(ytNoShorts.map((t) => t.id), [103]);

  const amazonOnly = filterTabs(classified, { query: '@amazon' });
  assert.deepEqual(amazonOnly.map((t) => t.id), [101, 102]);

  const sleepingOnly = filterTabs(classified, { stateFilter: 'sleeping' });
  assert.deepEqual(sleepingOnly.map((t) => t.id), [102]);

  const audioOnly = filterTabs(classified, { query: 'is:audio' });
  assert.deepEqual(audioOnly.map((t) => t.id), [103]);
});

test('supports multi-tag chip OR vs AND matching', () => {
  const classified = classifyTabs(SAMPLE_TABS, {
    rules: [
      ...DEFAULT_RULES,
      { id: 'r-ts', tag: '#Learning', keywords: ['tutorial'], scope: 'title', color: 'teal', enabled: true },
    ],
  });

  const orResult = filterTabs(classified, {
    selectedTags: ['#YouTube', '#Amazon'],
    tagMatchMode: 'OR',
  });
  assert.deepEqual(orResult.map((t) => t.id), [101, 102, 103, 104]);

  const andResult = filterTabs(classified, {
    selectedTags: ['#YouTube', '#Learning'],
    tagMatchMode: 'AND',
  });
  assert.deepEqual(andResult.map((t) => t.id), [103]);
});

test('groups by tag and by window cleanly including untagged bucket', () => {
  const classified = classifyTabs(SAMPLE_TABS, { rules: DEFAULT_RULES });
  const tagGroups = groupTabsByTag(classified, DEFAULT_RULES);
  assert.ok(tagGroups.some((g) => g.title === '#YouTube' && g.tabs.length === 2));
  assert.ok(tagGroups.some((g) => g.title === 'Untagged' && g.tabs.length === 1));

  const winGroups = groupTabsByWindow(classified, 20);
  assert.equal(winGroups.length, 3);
  assert.equal(winGroups[0].windowId, 20); // focused window first
});
