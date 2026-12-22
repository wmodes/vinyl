/**
 * Tests for SignInPanel, through its public interface, with plain stand-ins for the page's
 * elements.
 * Run: node --test 'tests/*.test.cjs'
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const SignInPanel = require('../js/sign-in-panel.js');

/** A stand-in element: style, text, classes, and click listeners. */
function element() {
  const classes = new Set();
  const listeners = [];
  return {
    style: { display: 'none' },
    textContent: '',
    classList: { toggle: (name, on) => (on ? classes.add(name) : classes.delete(name)), contains: (name) => classes.has(name) },
    addEventListener: (type, fn) => listeners.push(fn),
    click: () => listeners.forEach((fn) => fn()),
  };
}

const WORDS = { title: 'Welcome', text: 'Sign in to play.', button: 'Log in with Spotify' };

function makePanel() {
  const page = { page: element(), box: element(), title: element(), text: element(), button: element() };
  let signIns = 0;
  const panel = new SignInPanel({ ...page, words: WORDS, onSignIn: () => { signIns += 1; } });
  return { panel, page, signIns: () => signIns };
}

test('the box says what the settings say, and starts hidden', () => {
  const { panel, page } = makePanel();
  assert.equal(page.title.textContent, 'Welcome');
  assert.equal(page.text.textContent, 'Sign in to play.');
  assert.equal(page.button.textContent, 'Log in with Spotify');
  assert.equal(page.box.style.display, 'none');
  assert.equal(panel.isShowing(), false);
});

test('showing the box marks the page signed out', () => {
  const { panel, page } = makePanel();
  panel.show();
  assert.equal(page.box.style.display, '');
  assert.equal(page.page.classList.contains('signed-out'), true);
  assert.equal(panel.isShowing(), true);
});

test('the button starts the sign-in', () => {
  const { page, signIns } = makePanel();
  page.button.click();
  assert.equal(signIns(), 1);
});
