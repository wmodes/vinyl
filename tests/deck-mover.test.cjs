/**
 * Tests for DeckMover, through its public interface, with stand-in page elements.
 * Run: node --test 'tests/*.test.cjs'
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const DeckMover = require('../js/deck-mover.js');

/** A stand-in element: holds children, and its click listeners run when it is clicked. */
class FakeElement {
  constructor(name) { this.name = name; this.parentNode = null; this.children = []; this.listeners = []; this.appends = 0; }
  appendChild(child) {
    if (child.parentNode) { child.parentNode.children = child.parentNode.children.filter((c) => c !== child); }
    child.parentNode = this;
    this.children.push(child);
    this.appends += 1;
    return child;
  }
  addEventListener(type, fn) { if (type === 'click') { this.listeners.push(fn); } }
  click() { this.listeners.forEach((fn) => fn()); }
}

/** A deck starting in the Turntable panel, as the page has it. */
function makeMover() {
  const deck = new FakeElement('deck');
  const homeSpot = new FakeElement('home spot');
  const turntablePanel = new FakeElement('turntable panel');
  turntablePanel.appendChild(deck);
  const picked = [];
  const mover = new DeckMover({ deck, homeSpot, turntablePanel, onSpotPicked: () => picked.push('picked') });
  return { mover, deck, homeSpot, turntablePanel, picked };
}

test('the deck goes to the home spot for Home, and to the Turntable panel for that', () => {
  const { mover, deck, homeSpot, turntablePanel } = makeMover();
  mover.show('home');
  assert.equal(deck.parentNode, homeSpot);
  assert.deepEqual(turntablePanel.children, []);
  mover.show('turntable');
  assert.equal(deck.parentNode, turntablePanel);
  assert.deepEqual(homeSpot.children, []);
});

test('other panels leave the deck where it is', () => {
  const { mover, deck, homeSpot } = makeMover();
  mover.show('home');
  for (const name of ['albums', 'constructor', undefined, 42]) {
    mover.show(name);
    assert.equal(deck.parentNode, homeSpot, String(name));
  }
});

test('the deck is not moved again when it is already there', () => {
  const { mover, homeSpot } = makeMover();
  mover.show('home');
  mover.show('home');
  assert.equal(homeSpot.appends, 1);
});

test('clicking the home spot asks for the Turntable panel', () => {
  const { homeSpot, turntablePanel, picked } = makeMover();
  turntablePanel.click();
  assert.deepEqual(picked, []);
  homeSpot.click();
  assert.deepEqual(picked, ['picked']);
});
