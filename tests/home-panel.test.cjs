/**
 * Tests for HomePanel, through its public interface, with plain stand-ins for the page's
 * elements and storage.
 * Run: node --test 'tests/*.test.cjs'
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const HomePanel = require('../js/home-panel.js');

const GREETINGS = [
  { beforeHour: 12, text: 'Good morning' },
  { beforeHour: 18, text: 'Good afternoon' },
  { beforeHour: 24, text: 'Good evening' },
];

/** A Storage-like map; can be made to fail. */
class FakeStorage {
  constructor(entries = {}) { this.map = new Map(Object.entries(entries)); this.fail = false; }
  getItem(key) { if (this.fail) { throw new Error('blocked'); } return this.map.has(key) ? this.map.get(key) : null; }
  setItem(key, value) { if (this.fail) { throw new Error('blocked'); } this.map.set(key, String(value)); }
}

/** A home panel on stand-in elements. */
function makePanel({ storage = new FakeStorage(), hour = 9 } = {}) {
  const element = () => ({ style: { display: '' }, textContent: '' });
  const closer = { listeners: [], addEventListener(type, fn) { this.listeners.push(fn); }, click() { this.listeners.forEach((fn) => fn()); } };
  const page = { greeting: element(), throwbacks: element(), welcome: element(), closer, shown: null };
  const panel = new HomePanel({
    greeting: page.greeting,
    throwbacks: page.throwbacks,
    welcome: page.welcome,
    welcomeCloser: closer,
    storage,
    throwbackGrid: { show: (albums) => { page.shown = albums; } },
    greetings: GREETINGS,
    now: () => new Date(2026, 0, 1, hour),
  });
  return { panel, page, storage };
}

const visible = (el) => el.style.display !== 'none';

test('the greeting fits the hour', () => {
  const { panel, page } = makePanel({ hour: 15 });
  panel.show([]);
  assert.equal(page.greeting.textContent, 'Good afternoon');
});

test('a new listener sees the welcome, not "Jump back in"', () => {
  const { panel, page } = makePanel();
  panel.show([]);
  assert.equal(visible(page.welcome), true);
  assert.equal(visible(page.throwbacks), false);
});

test('a listener with throwbacks sees them, not the welcome', () => {
  const { panel, page } = makePanel();
  panel.show(['album']);
  assert.deepEqual(page.shown, ['album']);
  assert.equal(visible(page.throwbacks), true);
  assert.equal(visible(page.welcome), false);
});

test('closing the welcome hides it and keeps it closed on later visits', () => {
  const { panel, page, storage } = makePanel();
  panel.show([]);
  page.closer.click();
  assert.equal(visible(page.welcome), false);
  panel.show([]);
  assert.equal(visible(page.welcome), false);
  const later = makePanel({ storage });
  later.panel.show([]);
  assert.equal(visible(later.page.welcome), false);
});

test('storage that fails: the welcome shows and closes for this visit, with warnings', (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  const storage = new FakeStorage();
  storage.fail = true;
  const { panel, page } = makePanel({ storage });
  panel.show([]);
  assert.equal(visible(page.welcome), true);
  page.closer.click();
  assert.equal(visible(page.welcome), false);
  assert.equal(warn.mock.callCount(), 2);
});

test('greetingFor picks the first greeting whose hour has not come', () => {
  assert.equal(HomePanel.greetingFor(0, GREETINGS), 'Good morning');
  assert.equal(HomePanel.greetingFor(11, GREETINGS), 'Good morning');
  assert.equal(HomePanel.greetingFor(12, GREETINGS), 'Good afternoon');
  assert.equal(HomePanel.greetingFor(23, GREETINGS), 'Good evening');
});

test('greetingFor uses the last greeting past them all, and nothing without any', () => {
  assert.equal(HomePanel.greetingFor(20, GREETINGS.slice(0, 2)), 'Good afternoon');
  assert.equal(HomePanel.greetingFor(9, []), '');
  assert.equal(HomePanel.greetingFor(9, null), '');
});
