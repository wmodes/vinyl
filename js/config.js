/**
 * Spotify Vinyl settings.
 *
 * Every value that changes what the app does lives here, so it can be changed without touching
 * the code. Loaded by index.html and app.html after js/value-check.js and before any other
 * script of ours. Each setting is checked once, by VinylSettingsChecker below: a missing or bad
 * value falls back to its default and logs a warning naming the setting.
 */
const VINYL_SETTINGS = {
  //
  // Spotify sign-in
  //

  // The Spotify app's client ID, from the Spotify developer dashboard. It is public by design:
  // the PKCE sign-in needs no client secret.
  spotifyClientId: '62e26ff66a004595899e6895ea4baca4',

  // Permissions the app asks for when you sign in (space-separated Spotify scopes). "streaming"
  // lets this page play music; the playback-state scopes let it start an album and read the
  // player. Changing them makes everyone sign in again.
  spotifyScopes: 'streaming user-read-email user-read-private user-read-playback-state user-modify-playback-state',

  // The page Spotify sends you back to after sign-in, relative to the app's folder. The full
  // address (for example https://modes.io/interactive/vinyl/app.html) must be registered as a
  // redirect URI in the Spotify developer dashboard, exactly.
  redirectPage: 'app.html',

  // Refresh the access token this many seconds before it expires. Higher refreshes earlier
  // (safer for slow networks); lower uses each token longer. From 0 to 600.
  tokenRefreshMarginSeconds: 60,

  //
  // Finding albums
  //

  // How many albums one search returns, from 1 to 50. Spotify gives at most 10 per request
  // (since February 2026), so each 10 more costs one more request per search.
  searchResultLimit: 12,

  // How many search results are read, at most, to fill a search: singles (and EPs, which Spotify
  // files as singles) are left out, so a search may read further to make up for them. Higher
  // fills more searches; each 10 costs one more request. From 1 to 200.
  searchResultsLookedAtCount: 30,

  // How many past searches the Browse panel shows, one row each, before the visit's first
  // search. Higher keeps more, further down the page. From 1 to 20.
  savedSearchCount: 4,

  // How many albums each past search's row shows (its top results). Rows scroll sideways when
  // wider than the screen. From 1 to 10.
  savedSearchAlbumsShown: 10,

  // How many albums the Recents list holds (as many as the sidebar shows). Older ones move to
  // "Jump back in". From 1 to 100.
  recentAlbumsCount: 9,

  // How many albums are kept after they leave the Recents; "Jump back in" shows the most-played
  // of them. Higher remembers further back; the oldest drop off. From 0 to 100.
  throwbackAlbumsCount: 20,

  // How many covers fit across a row of the home page and the Browse panel at once; the rest of
  // the row scrolls sideways. The covers shrink or grow to fit the screen's width; higher means
  // more, smaller covers. From 2 to 12.
  shelfAlbumsAcross: 7,

  // How many albums the home page's "Jump back in" row holds: the albums you have played the
  // most. From 1 to 50.
  jumpBackInAlbumCount: 10,

  // Minutes after the page opens that the home page's greeting ("Good evening") fades away and
  // its space closes up, every visit. Higher keeps it longer; 0 fades it at once. From 0 to 1440.
  greetingFadeAfterMinutes: 5,

  // The home page's turntable card shows the album's title large, and smaller as titles get
  // longer, as Spotify does: a title longer than the first number of characters is one size
  // smaller, longer than the second one size smaller again, and so on (the sizes themselves are
  // in css/app.css). Higher numbers keep longer titles large. Up to 3 rising numbers, 1 to 200.
  turntableTitleSizeStepsChars: [12, 24, 40],

  // The turntable card's background is its cover's main color, kept between these lightnesses
  // (0 is black, 100 white) so the white text on it reads. Raising the lowest lifts dark covers'
  // colors; lowering the highest darkens light covers' colors. From 0 to 100, lowest first.
  coverColorLightnessMinPercent: 20,
  coverColorLightnessMaxPercent: 60,

  // Covers less colorful than this (0 is grey) get the plain color instead of their own, as
  // black, white and grey covers do on Spotify. Higher sends more muted covers to the plain
  // color. From 0 to 100.
  coverColorSaturationMinPercent: 15,

  // The turntable card's background for covers with no real color, and for a cover that cannot
  // be read: a hex color (Spotify's grey).
  coverColorPlain: '#535353',

  // How many albums the home page's "Other albums" row holds (other albums by the artists you
  // played lately). Higher asks Spotify about more artists. From 1 to 50.
  otherAlbumsCount: 10,

  // How many of Spotify's search results for each artist "Other albums" looks at. Search ranks
  // an artist's best-known albums first, so lower keeps the row to familiar albums (Chicago IX
  // rather than a Christmas album) and higher reaches deeper; other artists' albums and singles
  // in the results are dropped. Spotify gives 10 per request, so each 10 costs one more request
  // per artist, once per visit. From 1 to 200.
  artistAlbumsLookedAtCount: 30,

  // The home page greeting by time of day: the first entry whose hour (0 to 24) the clock has
  // not reached yet. Add or reword entries freely.
  greetings: [
    { beforeHour: 12, text: 'Good morning' },
    { beforeHour: 18, text: 'Good afternoon' },
    { beforeHour: 24, text: 'Good evening' },
  ],

  //
  // The turntable
  //

  // The player's name in Spotify's device list (Spotify Connect).
  playerName: 'Spotify Vinyl',

  // The music's volume when the player starts, in percent. From 0 to 100.
  startVolumePercent: 50,

  // How long to wait for the Spotify player to connect before giving up. Higher waits longer
  // on slow networks; lower reports a problem sooner. From 1 to 120.
  playerReadyTimeoutSeconds: 15,

  // How long after you choose an album the needle drops. Higher gives a longer moment of
  // anticipation; 0 drops it as soon as the album is ready. From 0 to 30.
  needleDropDelaySeconds: 0.5,

  // The album ends this long before its last track does, so Spotify's Autoplay (which plays
  // other music after an album) never starts. Higher cuts more of the last track's tail; lower
  // risks a moment of unrelated music. From 0 to 5000.
  albumEndLeadMilliseconds: 500,

  // After the album, your own Spotify shuffle and repeat are put back; wait this long for the
  // player to confirm them. Higher waits longer on slow networks. From 1 to 30.
  settingsConfirmSeconds: 3,

  // Whether the control bar has a next-track button.
  showNextTrackButton: true,

  // Whether the control bar has a previous-track button.
  showPreviousTrackButton: true,

  // Whether skipping to the next track plays a record scratch.
  scratchOnNext: true,

  // Whether going back to the previous track plays a record scratch.
  scratchOnPrevious: true,

  // How often the control bar's progress line moves. Lower moves more smoothly and costs more.
  // From 50 to 5000.
  progressRefreshMilliseconds: 250,

  // The debug log: a panel on the right edge listing what the player does, its warnings and its
  // errors. It shows only when the page address has this word as a parameter (app.html?debug).
  debugLogUrlParameter: 'debug',

  // How many lines the debug log keeps; older lines drop off the top. From 10 to 5000.
  debugLogMaxLines: 300,

  //
  // Sounds. Each kind is a list of variants; each time, one is picked at random. A variant
  // names its file, its volume in percent (100 is the file as recorded; from 0 to 400; about
  // 141 is 3 dB louder), where in the file to start playing (playFromSeconds; optional, 0 plays
  // it from the start), and the moments in the file, in seconds, that the turntable times itself
  // by. The control bar's volume turns all the sounds up and down with the music.
  //
  sounds: {
    // Lowering the needle. musicStartsSeconds: the needle lands and the music starts.
    // crackleStartsSeconds: the drop is past its loud part and the crackle starts.
    needleDrop: [
      { file: 'audio/needle-drop.wav', volumePercent: 100, musicStartsSeconds: 3.5, crackleStartsSeconds: 3.5 },
    ],
    // Lifting the needle after the last track: the needle rides the run-out groove, then lifts.
    // It plays as the music ends. needleUpSeconds: the needle leaves the record and the crackle
    // stops. A later playFromSeconds shortens the run-out before the lift; an earlier one
    // lengthens it.
    needleLift: [
      { file: 'audio/needle-lift.wav', volumePercent: 141, playFromSeconds: 0, needleUpSeconds: 6.6 },
      { file: 'audio/needle-lift2.wav', volumePercent: 55, playFromSeconds: 0, needleUpSeconds: 6.75 },
    ],
    // The surface noise under the music, looped from start to end.
    crackle: [
      { file: 'audio/crackle.wav', volumePercent: 100 },
    ],
    // Skipping a track (when scratchOnNext or scratchOnPrevious is on).
    scratch: [
      { file: 'audio/scratch2.wav', volumePercent: 100 },
      { file: 'audio/scratch3.wav', volumePercent: 100 },
      { file: 'audio/scratch4.wav', volumePercent: 56 },
      { file: 'audio/scratch5.wav', volumePercent: 40 },
    ],
  },

  //
  // Text shown on the page: messages in the control bar, the labels of the home page's
  // album-on-the-turntable card, the Browse panel's line when no searches are saved yet, and the
  // sign-in box shown to listeners who are not signed in.
  //
  messages: {
    playerNotReady: 'The turntable didn\'t start. Try that album again.',
    albumUnavailable: 'Whoops, that album is unplayable.',
    premiumRequired: 'Spotify Vinyl needs a Spotify Premium account.',
    browserUnsupported: 'This browser cannot play Spotify. Try Chrome, Firefox, Edge or Safari on a computer.',
    playbackError: 'Whoops, the needle skipped that track.',
    clickToPlay: 'Your browser muted the turntable. Press play to start it.',
    onTheTurntable: 'On the turntable',
    lastOnTheTurntable: 'Last on the turntable',
    noSavedSearches: 'Search for an album, and your last few searches will wait for you here.',
    albumRefused: 'Whoops, that album is unplayable.',
    signInTitle: 'Welcome to Spotify Vinyl',
    signInText: 'Sign in with Spotify to put a record on. You need a Spotify Premium account.',
    signInButton: 'Log in with Spotify',
  },
};

/**
 * VinylSettingsChecker: checks the settings above and hands back a frozen, checked copy.
 *
 * Every setting has a rule and a default. A missing or bad value gets its default, with a
 * warning naming the setting (ValueCheck does the warning). A bad sound variant is left out;
 * a kind of sound left with no variants gets its default list.
 */
class VinylSettingsChecker {
  /** The defaults: the shipped values, used when a setting is missing or bad. */
  static DEFAULTS = Object.freeze({
    spotifyClientId: '62e26ff66a004595899e6895ea4baca4',
    spotifyScopes: 'streaming user-read-email user-read-private user-read-playback-state user-modify-playback-state',
    redirectPage: 'app.html',
    tokenRefreshMarginSeconds: 60,
    searchResultLimit: 12,
    searchResultsLookedAtCount: 30,
    savedSearchCount: 4,
    savedSearchAlbumsShown: 10,
    recentAlbumsCount: 9,
    throwbackAlbumsCount: 20,
    shelfAlbumsAcross: 7,
    jumpBackInAlbumCount: 10,
    greetingFadeAfterMinutes: 5,
    turntableTitleSizeStepsChars: [12, 24, 40],
    coverColorLightnessMinPercent: 20,
    coverColorLightnessMaxPercent: 60,
    coverColorSaturationMinPercent: 15,
    coverColorPlain: '#535353',
    otherAlbumsCount: 10,
    artistAlbumsLookedAtCount: 30,
    greetings: [
      { beforeHour: 12, text: 'Good morning' },
      { beforeHour: 18, text: 'Good afternoon' },
      { beforeHour: 24, text: 'Good evening' },
    ],
    playerName: 'Spotify Vinyl',
    startVolumePercent: 50,
    playerReadyTimeoutSeconds: 15,
    needleDropDelaySeconds: 2,
    albumEndLeadMilliseconds: 500,
    settingsConfirmSeconds: 3,
    showNextTrackButton: true,
    showPreviousTrackButton: true,
    scratchOnNext: true,
    scratchOnPrevious: true,
    progressRefreshMilliseconds: 250,
    debugLogUrlParameter: 'debug',
    debugLogMaxLines: 300,
    sounds: {
      needleDrop: [{ file: 'audio/needle-drop.wav', volumePercent: 100, musicStartsSeconds: 3.5, crackleStartsSeconds: 3.5 }],
      needleLift: [{ file: 'audio/needle-lift.wav', volumePercent: 141, playFromSeconds: 0, needleUpSeconds: 6.6 }],
      crackle: [{ file: 'audio/crackle.wav', volumePercent: 100 }],
      scratch: [
        { file: 'audio/scratch2.wav', volumePercent: 100 },
        { file: 'audio/scratch3.wav', volumePercent: 100 },
      ],
    },
    messages: {
      playerNotReady: 'The turntable didn\'t start. Try that album again.',
      albumUnavailable: 'Whoops, that album is unplayable.',
      premiumRequired: 'Spotify Vinyl needs a Spotify Premium account.',
      browserUnsupported: 'This browser cannot play Spotify. Try Chrome, Firefox, Edge or Safari on a computer.',
      playbackError: 'Whoops, the needle skipped that track.',
      clickToPlay: 'Your browser muted the turntable. Press play to start it.',
      onTheTurntable: 'On the turntable',
      lastOnTheTurntable: 'Last on the turntable',
      noSavedSearches: 'Search for an album, and your last few searches will wait for you here.',
      albumRefused: 'Whoops, that album is unplayable.',
      signInTitle: 'Welcome to Spotify Vinyl',
      signInText: 'Sign in with Spotify to put a record on. You need a Spotify Premium account.',
      signInButton: 'Log in with Spotify',
    },
  });

  /** The cue times each kind of sound needs, in seconds (see the sounds settings). */
  static SOUND_CUES = Object.freeze({
    needleDrop: ['musicStartsSeconds', 'crackleStartsSeconds'],
    needleLift: ['needleUpSeconds'],
    crackle: [],
    scratch: [],
  });

  /**
   * Check every setting.
   *
   * @param {object} settings The raw settings.
   * @returns {Readonly<object>} The checked settings, frozen.
   */
  static check(settings) {
    const raw = settings && typeof settings === 'object' ? settings : {};
    const D = VinylSettingsChecker.DEFAULTS;
    const whole = (key, min, max) => ValueCheck.wholeNumber(raw[key], { name: `Vinyl setting ${key}`, min, max, fallback: D[key] });
    const text = (key) => ValueCheck.text(raw[key], { name: `Vinyl setting ${key}`, fallback: D[key] });
    const flag = (key) => ValueCheck.boolean(raw[key], { name: `Vinyl setting ${key}`, fallback: D[key] });
    return Object.freeze({
      spotifyClientId: text('spotifyClientId'),
      spotifyScopes: text('spotifyScopes'),
      redirectPage: text('redirectPage'),
      tokenRefreshMarginSeconds: whole('tokenRefreshMarginSeconds', 0, 600),
      searchResultLimit: whole('searchResultLimit', 1, 50),
      searchResultsLookedAtCount: whole('searchResultsLookedAtCount', 1, 200),
      savedSearchCount: whole('savedSearchCount', 1, 20),
      savedSearchAlbumsShown: whole('savedSearchAlbumsShown', 1, 10),
      recentAlbumsCount: whole('recentAlbumsCount', 1, 100),
      throwbackAlbumsCount: whole('throwbackAlbumsCount', 0, 100),
      shelfAlbumsAcross: whole('shelfAlbumsAcross', 2, 12),
      jumpBackInAlbumCount: whole('jumpBackInAlbumCount', 1, 50),
      greetingFadeAfterMinutes: whole('greetingFadeAfterMinutes', 0, 1440),
      turntableTitleSizeStepsChars: ValueCheck.risingWholeNumbers(raw.turntableTitleSizeStepsChars, {
        name: 'Vinyl setting turntableTitleSizeStepsChars', min: 1, max: 200, maxCount: 3,
        fallback: D.turntableTitleSizeStepsChars,
      }),
      coverColorLightnessMinPercent: whole('coverColorLightnessMinPercent', 0, 100),
      coverColorLightnessMaxPercent: whole('coverColorLightnessMaxPercent', 0, 100),
      coverColorSaturationMinPercent: whole('coverColorSaturationMinPercent', 0, 100),
      coverColorPlain: ValueCheck.hexColor(raw.coverColorPlain, {
        name: 'Vinyl setting coverColorPlain', fallback: D.coverColorPlain,
      }),
      otherAlbumsCount: whole('otherAlbumsCount', 1, 50),
      artistAlbumsLookedAtCount: whole('artistAlbumsLookedAtCount', 1, 200),
      greetings: VinylSettingsChecker.checkGreetings(raw.greetings),
      playerName: text('playerName'),
      startVolumePercent: whole('startVolumePercent', 0, 100),
      playerReadyTimeoutSeconds: whole('playerReadyTimeoutSeconds', 1, 120),
      needleDropDelaySeconds: ValueCheck.number(raw.needleDropDelaySeconds, {
        name: 'Vinyl setting needleDropDelaySeconds', min: 0, max: 30, fallback: D.needleDropDelaySeconds,
      }),
      albumEndLeadMilliseconds: whole('albumEndLeadMilliseconds', 0, 5000),
      settingsConfirmSeconds: whole('settingsConfirmSeconds', 1, 30),
      showNextTrackButton: flag('showNextTrackButton'),
      showPreviousTrackButton: flag('showPreviousTrackButton'),
      scratchOnNext: flag('scratchOnNext'),
      scratchOnPrevious: flag('scratchOnPrevious'),
      progressRefreshMilliseconds: whole('progressRefreshMilliseconds', 50, 5000),
      debugLogUrlParameter: text('debugLogUrlParameter'),
      debugLogMaxLines: whole('debugLogMaxLines', 10, 5000),
      sounds: VinylSettingsChecker.checkSounds(raw.sounds),
      messages: VinylSettingsChecker.checkMessages(raw.messages),
    });
  }

  /**
   * Check the greetings: a list of {beforeHour, text}; bad entries are left out.
   *
   * @param {*} greetings
   * @returns {ReadonlyArray<object>}
   */
  static checkGreetings(greetings) {
    const good = (Array.isArray(greetings) ? greetings : []).filter((g) => g
      && Number.isInteger(g.beforeHour) && g.beforeHour >= 0 && g.beforeHour <= 24
      && typeof g.text === 'string' && g.text.trim() !== '');
    if (good.length === 0 || good.length !== (Array.isArray(greetings) ? greetings.length : -1)) {
      ValueCheck.reject('Vinyl setting greetings has missing or bad entries', null, false);
    }
    const list = good.length > 0 ? good : VinylSettingsChecker.DEFAULTS.greetings;
    return Object.freeze(list.map((g) => Object.freeze({ beforeHour: g.beforeHour, text: g.text })));
  }

  /**
   * Check the sounds: for each kind, a list of variants. A bad variant is left out, with a
   * warning; a kind left with none gets its default list.
   *
   * @param {*} sounds
   * @returns {Readonly<object>}
   */
  static checkSounds(sounds) {
    const raw = sounds && typeof sounds === 'object' ? sounds : {};
    const checked = {};
    for (const [kind, cues] of Object.entries(VinylSettingsChecker.SOUND_CUES)) {
      const variants = Array.isArray(raw[kind]) ? raw[kind] : [];
      const good = variants
        .map((variant, index) => VinylSettingsChecker.checkVariant(variant, cues, `sounds.${kind}[${index}]`))
        .filter(Boolean);
      if (good.length === 0) {
        ValueCheck.reject(`Vinyl setting sounds.${kind} has no usable sounds`, null, false);
      }
      const list = good.length > 0 ? good : VinylSettingsChecker.DEFAULTS.sounds[kind];
      checked[kind] = Object.freeze(list.map((v) => Object.freeze({ ...v })));
    }
    return Object.freeze(checked);
  }

  /**
   * Check one sound variant.
   *
   * @param {*} variant
   * @param {string[]} cues The cue times this kind needs.
   * @param {string} name Where the variant is, for the warning.
   * @returns {object|null} The checked variant, or null when it is bad.
   */
  static checkVariant(variant, cues, name) {
    if (!variant || typeof variant.file !== 'string' || variant.file.trim() === '') {
      ValueCheck.reject(`Vinyl setting ${name} needs a file`, null, false);
      return null;
    }
    const checked = {
      file: variant.file,
      volumePercent: ValueCheck.number(variant.volumePercent, {
        name: `Vinyl setting ${name}.volumePercent`, min: 0, max: 400, fallback: 100,
      }),
      playFromSeconds: ValueCheck.number(variant.playFromSeconds === undefined ? 0 : variant.playFromSeconds, {
        name: `Vinyl setting ${name}.playFromSeconds`, min: 0, max: 60, fallback: 0,
      }),
    };
    for (const cue of cues) {
      if (!Number.isFinite(variant[cue]) || variant[cue] < 0 || variant[cue] > 60) {
        ValueCheck.reject(`Vinyl setting ${name}.${cue} must be a number of seconds from 0 to 60`, null, false);
        return null;
      }
      checked[cue] = variant[cue];
    }
    return checked;
  }

  /**
   * Check the messages: each must be text; a missing or bad one gets its default.
   *
   * @param {*} messages
   * @returns {Readonly<object>}
   */
  static checkMessages(messages) {
    const raw = messages && typeof messages === 'object' ? messages : {};
    const checked = {};
    for (const [key, fallback] of Object.entries(VinylSettingsChecker.DEFAULTS.messages)) {
      checked[key] = ValueCheck.text(raw[key], { name: `Vinyl setting messages.${key}`, fallback });
    }
    return Object.freeze(checked);
  }
}

const VINYL_CONFIG = VinylSettingsChecker.check(VINYL_SETTINGS);

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { VINYL_SETTINGS, VinylSettingsChecker };
}
