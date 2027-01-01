/**
 * Experiment: Vinyl on a TV. What the computer's page and the TV's page both need: the settings
 * and the words they use to talk to each other. See experiments/README.md.
 */

/** The experiment's settings. The Spotify client ID comes from the app's js/config.js. */
const CAST_SETTINGS = Object.freeze({
  // The private channel the two pages talk over. Any name works if it starts "urn:x-cast:" and
  // both pages use the same one.
  namespace: 'urn:x-cast:io.modes.vinyl.casttest',

  // Shown first in the TV's log, so an old copy of the page kept by the TV can be told apart. Raise
  // it with each change to the TV's page.
  pageVersion: 4,

  // The name the TV shows in Spotify's device list.
  playerName: 'Vinyl (TV test)',

  // The music's volume on the TV, in percent, before the TV's own volume. From 0 to 100.
  musicVolumePercent: 50,

  // The crackle's and the needle drop's volume on the TV, in percent of the music's volume, as in Vinyl. From 0 to 100.
  crackleVolumePercent: 100,

  // How long the TV waits for Spotify's script to load, and then for its player to be ready, before
  // calling it a failure. Higher suits a slow TV. From 1 to 120.
  spotifyWaitSeconds: 30,

  // How long the TV waits for the computer to answer with the sign-in. From 1 to 60.
  tokenWaitSeconds: 10,

  // How long a needle drop's own mixer or player stays open. Shorter than the recording cuts it off.
  // From 1 to 30.
  needleOpenSeconds: 11,

  // How long the TV counts drawn frames while the record turns. Higher is a steadier average.
  // From 1 to 60.
  frameCountSeconds: 5,

  // Extra tries when the TV does not take a message (its channel can open late), and the wait
  // between them. 0 tries = send once.
  sendRetryCount: 10,
  sendRetryWaitMilliseconds: 500,
});

/** The kinds of message the two pages send. */
const CAST_MESSAGE = Object.freeze({
  // Computer to TV.
  HELLO: 'hello',         // connected: the TV can send its log
  START: 'start',         // play this album: { albumId }
  TOKEN: 'token',         // the sign-in the TV asked for: { token } (null when signed out)
  PAUSE: 'pause',
  RESUME: 'resume',
  TOGGLE_CRACKLE: 'toggle-crackle',   // on by this route, or off: { route }
  NEEDLE: 'needle',       // play a needle drop: { place, route }; the route is the crackle's
  // TV to computer.
  NEED_TOKEN: 'need-token',
  LOG: 'log',             // lines for the log: { lines }
});

/**
 * The routes a sound can take to the TV's speakers, with the names the computer's page shows. A
 * browser has two kinds: a mixer (Web Audio) and a player (an <audio> element). Sound libraries are
 * built on these two.
 */
const SOUND_ROUTE = Object.freeze({
  mixer: 'Mixer, as Vinyl does it',
  relaxed: 'Mixer, with relaxed timing',
  alert: 'Mixer, by the route for alerts',
  mixerPlayer: 'Mixer, played by an audio player',
  player: 'Audio player',
});

/** Where a needle drop plays. */
const NEEDLE_PLACE = Object.freeze({
  SHARED: 'shared',       // the crackle's own mixer or player route
  MIXER: 'mixer',         // a second mixer
  PLAYER: 'player',       // an audio player
});
