/**
 * Experiment: Vinyl on a TV. What the computer's page and the TV's page both need: the settings
 * and the words they use to talk to each other. See experiments/README.md.
 */

/** The experiment's settings. The Spotify client ID comes from the app's js/config.js. */
const CAST_SETTINGS = Object.freeze({
  // The private channel the two pages talk over. Any name works if it starts "urn:x-cast:" and
  // both pages use the same one.
  namespace: 'urn:x-cast:io.modes.vinyl.casttest',

  // The name the TV shows in Spotify's device list.
  playerName: 'Vinyl (TV test)',

  // The music's volume on the TV, in percent, before the TV's own volume. From 0 to 100.
  musicVolumePercent: 50,

  // The crackle's volume on the TV, in percent of the music's volume, as in Vinyl. From 0 to 100.
  crackleVolumePercent: 100,

  // How long the TV waits for Spotify's script to load, then for its player to be ready, and then
  // for the music to start, before calling it a failure. Higher suits a slow TV. From 1 to 120.
  spotifyWaitSeconds: 30,

  // How long the TV waits for the computer to answer with the sign-in. From 1 to 60.
  tokenWaitSeconds: 10,

  // How long the TV watches the song's position to see that it moves. From 1 to 60.
  positionCheckSeconds: 5,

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
  START: 'start',         // play this album: { albumId }
  TOKEN: 'token',         // the sign-in the TV asked for: { token } (null when signed out)
  PAUSE: 'pause',
  RESUME: 'resume',
  TOGGLE_CRACKLE: 'toggle-crackle',
  // TV to computer.
  NEED_TOKEN: 'need-token',
  LOG: 'log',             // lines for the log: { lines }
});
