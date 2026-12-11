import test from 'node:test';
import assert from 'node:assert/strict';
import { detectApp } from '../src/core/app-detector.js';

test('normalizes regional Amazon URLs to Amazon while keeping AWS distinct', () => {
  assert.equal(detectApp('https://www.amazon.com/dp/B001').appName, 'Amazon');
  assert.equal(detectApp('https://amazon.in/gp/cart/view.html').appName, 'Amazon');
  assert.equal(detectApp('https://smile.amazon.co.uk/deals').appName, 'Amazon');
  assert.equal(detectApp('https://console.aws.amazon.com/ec2/home').appName, 'AWS');
});

test('distinguishes YouTube variants and Google Workspace apps', () => {
  assert.equal(detectApp('https://www.youtube.com/watch?v=123').appName, 'YouTube');
  assert.equal(detectApp('https://youtu.be/abc').appName, 'YouTube');
  assert.equal(detectApp('https://music.youtube.com/library').appName, 'YouTube Music');
  assert.equal(detectApp('https://mail.google.com/mail/u/0/').appName, 'Gmail');
  assert.equal(detectApp('https://docs.google.com/document/d/1').appName, 'Google Docs');
  assert.equal(detectApp('https://gemini.google.com/app').appName, 'Gemini');
});

test('handles localhost, browser internal URLs, and multi-part public suffixes', () => {
  assert.equal(detectApp('http://localhost:3000/dashboard').appName, 'Localhost:3000');
  assert.equal(detectApp('edge://extensions/').appName, 'Edge System');
  assert.equal(detectApp('file:///C:/Users/demo/notes.html').appName, 'Local Files');
  assert.equal(detectApp('https://news.bbc.co.uk/world').appName, 'Bbc');
});

test('applies custom user app aliases ahead of built-in patterns', () => {
  const aliases = {
    'internal.corp.dev': 'Corp Portal',
    'aws.amazon.com': 'Cloud Console',
  };
  assert.equal(detectApp('https://internal.corp.dev/tickets', aliases).appName, 'Corp Portal');
  assert.equal(detectApp('https://aws.amazon.com/s3', aliases).appName, 'Cloud Console');
});
