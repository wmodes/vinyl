/**
 * Vinyl settings.
 *
 * Every value that changes what the app does lives here, so it can be changed without touching
 * the code. Loaded by index.html and app.html after js/value-check.js and js/side-mark.js, and
 * before any other script of ours. Each setting is checked once, by VinylSettingsChecker below: a missing or bad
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
  // played lately; shown only when there is nothing to recommend). Higher asks Spotify about more artists. From 1 to 50.
  otherAlbumsCount: 10,

  // How many of Spotify's search results for each artist "Other albums" looks at. Search ranks
  // an artist's best-known albums first, so lower keeps the row to familiar albums (Chicago IX
  // rather than a Christmas album) and higher reaches deeper; other artists' albums and singles
  // in the results are dropped. Spotify gives 10 per request, so each 10 costs one more request
  // per artist, once per visit. From 1 to 200.
  artistAlbumsLookedAtCount: 30,

  // Where the album recommender answers (our own small service, in album-recommender/). It is
  // sent the title and artist of albums played, and nothing about the listener.
  recommenderAddress: 'https://modes.io/vinyl-recommender/picks',

  // How long to wait for the recommender's answer about one album. Higher waits longer for a
  // slow answer; lower does without it sooner, and shows "Other albums" sooner when there is
  // nothing to recommend. From 1 to 600.
  recommenderTimeoutSeconds: 20,

  // How many albums the home page's "Recommended albums" row holds. From 1 to 50.
  recommendedAlbumsCount: 10,

  // How many of the albums you have played the recommendations come from: the one you played
  // last, then the most played, and between equals the most recent. Each brings up to 3. Higher mixes in more listening; a first visit then asks more questions at
  // once, and must stay under the recommender's visitorRequestsPerHour. From 1 to 200.
  recommendedFromCount: 10,

  // How many days the recommendations for an album are kept in your browser. The recommender
  // keeps its own answers too (answerKeptDays). Higher asks less; lower brings fresh ones
  // sooner. From 0 to 365.
  recommendedKeptDays: 7,

  // How many of Spotify's search results are looked through for a recommended album. Higher
  // finds buried ones; each 10 costs one more request. From 1 to 50.
  recommendedResultsLookedAtCount: 10,

  // How alike a recommended title and Spotify's must be, 100 being the same. Lower forgives more
  // misspelling but may take the wrong album; higher drops albums over small slips. From 1 to 100.
  recommendedTitleMatchPercent: 85,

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
  playerName: 'Vinyl',

  // Where the Spotify logo on the turntable card leads: this address, then the album's Spotify
  // ID. Spotify's rules ask that its albums link back to Spotify; on a device with the Spotify
  // app, this address opens the album there.
  spotifyAlbumAddress: 'https://open.spotify.com/album/',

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

  // Music paused or moved to another device from outside this page (your phone, say) lifts the
  // needle once it has held this long. Spotify may report a short pause between songs: lower, and
  // the needle may jump at one; higher, and it is slower to follow. From 0 to 10.
  outsidePauseWaitSeconds: 0.2,
  // Music started again from outside lowers the needle once it has held this long. It is playing
  // meanwhile, so higher and the music leads the needle by more; lower, and a late report that the
  // music still plays, just after a pause, may drop the needle. From 0 to 10.
  outsideResumeWaitSeconds: 0,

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
  // The Turntable view: the deck seen from above, with the record on it. Positions and sizes are
  // in the deck picture's own pixels (the view scales the whole deck to fit the panel), so they
  // change only when the pictures do.
  //

  // The pictures, relative to the app's folder: the deck (with an empty platter), the bare
  // record, the light's reflection on the vinyl, and the tone arm. (The labels are below.)
  turntableDeckImage: 'img/turntable/turntable-upscale.png',
  turntableRecordImage: 'img/turntable/album-blank.png',
  turntableReflectionImage: 'img/turntable/album-reflection.png',
  turntableArmImage: 'img/turntable/tone-arm-upscale.png',

  // Where the record's top-left corner sits on the deck, [x, y]; the record turns about its
  // middle, which sits at the middle of the platter (platterRimCenterPx).
  turntableRecordAtPx: [86.9, 74.4],

  // Where the reflection's top-left corner sits on the deck, [x, y]. It stays still while the
  // record turns under it.
  turntableReflectionAtPx: [87.5, 74.5],

  // The tone arm's hinge: where it is on the deck, [x, y], and where it is in the arm picture.
  // The arm turns about it.
  turntableArmHingeAtPx: [1394, 297],
  turntableArmHingeInImagePx: [198, 190],

  // The deck picture's Start/Stop button, [left, top, width, height]: pressing there stops the
  // platter (the needle lifted first) and starts it again (the needle lowered once it is up to
  // speed). Larger makes it easier to hit, but can take presses meant for what is around it.
  turntableStartStopButtonPx: [38, 1103, 152, 121],

  // The tone arm's angle (degrees clockwise from its rest, as the picture has it) with the
  // needle on the first groove, where the album starts, and on the last, where it ends; the arm
  // crosses between them at the album's pace. From -180 to 180.
  armFirstGrooveDeg: 20.4,
  armLastGrooveDeg: 43.2,
  // How long the cue lever takes to raise the arm, and to set the needle down (damped, so
  // slower). Higher is a lazier lever. From 0 to 10.
  armLiftSeconds: 0.4,
  armLowerSeconds: 1.0,
  // How long the needle takes to come down when the music was started again from another device:
  // it is playing already, so the needle has to catch up. Higher is gentler, but the music leads
  // the needle by more; 0 is at once. From 0 to 10.
  armQuickLowerSeconds: 0.15,
  // How long the raised arm takes to swing between its rest and the record. From 0 to 10.
  armSwingSeconds: 1.2,
  // How long the raised arm hangs over the record at the album's end before it swings home.
  // From 0 to 10.
  armHoverSeconds: 0.4,
  // How much bigger the raised arm is drawn, as it is nearer the eye. From 0 to 20.
  armLiftedGrowPercent: 2,

  // Changing records: how long the hand takes to raise a record off the platter, or to set one
  // down on it (the rest of the handling sound's time it carries the record). From 0 to 10.
  recordHandLiftSeconds: 0.15,
  // How much bigger a raised record is drawn, as it is nearer the eye. From 0 to 20.
  recordLiftedGrowPercent: 3,
  // How far past the window's left edge a record is carried off, so its shadow is out of sight
  // too (in the deck picture's pixels). From 0 to 1000.
  recordCarriedPastEdgePx: 40,
  // Turning a record over: how far the eye is from it (in the deck picture's pixels). Nearer, and
  // the edge coming toward you swings up bigger; farther, and the record only narrows and widens.
  // From 1500 to 100000.
  recordTurnEyeDistancePx: 5000,
  // The line a record is turned over about, in degrees clockwise from straight across the deck.
  // At 0 the far edge comes straight toward you; higher, and it comes over more from the right,
  // as hands really do it; below 0, more from the left. From -90 to 90.
  recordTurnAxisDeg: 20,

  // The platter's speed, in turns a minute: 33.33 for an LP.
  platterRpm: 33.33,

  // How long the platter takes to come up to speed when the motor starts, and to coast to a
  // stop when it stops. Higher is a heavier, slower platter. From 0 to 10.
  platterSpinUpSeconds: 0.5,
  platterSpinDownSeconds: 1.0,

  // The reflection shimmers as the record turns: every few degrees of turn it is squeezed a
  // little across the line through its two highlights, in steps of none, half, all of this many
  // pixels, then half again. Higher shimmers more; 0 holds it still. From 0 to 50.
  reflectionSqueezePx: 8,
  // That line's angle from level, in degrees, matching the reflection picture. From -90 to 90.
  reflectionSqueezeAxisDeg: 35,
  // How far the record turns between steps. Lower shimmers faster. From 1 to 90.
  reflectionStepEveryDeg: 10,

  // The grooves: fine rings, from the label out to the edge ([inner, outer] radius in record
  // pixels), that break up the reflection like light on real grooves. They show only in the
  // reflection.
  grooveRadiiPx: [192, 549],
  // Ring to ring. Lower is finer and costs more to draw (once per visit). From 0.5 to 10.
  grooveSpacingPx: 1.5,
  // How much a ring may darken the reflection. Higher is a coarser, more broken-up light;
  // 0 turns the grooves off. From 0 to 100.
  grooveDarkestPercent: 35,
  // Each ring is a run of arcs, each its own brightness; an arc spans between these degrees.
  // Lower makes a finer sparkle. Rising, from 1 to 360.
  grooveArcDeg: [3, 25],

  // The platter's rim, spinning: its strobe dots travel at low speed, then streak into rings.
  // The rim's own middle on the deck, [x, y] (a few pixels off the spindle's in this picture),
  // and its [inner, outer] radius.
  platterRimCenterPx: [641.9, 629.4],
  platterRimRadiiPx: [536, 604],
  // How far a dot streaks at speed, in degrees of the rim. Higher smears the dots further; it
  // should be a few dots' spacing, or the streaks show beads. From 0 to 360.
  rimBlurDeg: 8,
  // The speeds, in percent of full, where the dots start to streak and where they are all
  // streaks. Raising them keeps the dots seen travelling longer. Rising, from 0 to 100.
  rimBlurSpeedPercent: [8, 30],
  // The rim's soft edges, so it shows no seam on the deck. From 0 to 50.
  rimFeatherPx: 2,
  // How finely the rim is sampled round its circle, once per visit. Higher is sharper and
  // slower to prepare. From 360 to 65536.
  rimSamplesPerTurn: 4096,
  // The strobe: at 33 1/3 the lamp's light freezes the 0% row of dots (second from the bottom,
  // the big dots). The row's [inner, outer] radius on the deck, the lamp's middle (degrees round
  // the rim, clockwise from the right), and how many dots go round the row.
  strobeRowRadiiPx: [570, 583],
  strobeCenterDeg: 143,
  strobeRowDots: 182,
  // The dot under the lamp's middle and this many each side stay sharp; the next
  // strobeStreakDots each side streak a little more each, out to the full streak, as the lamp's
  // light falls off. From 0 to 100, and from 1 to 100.
  strobeFrozenDots: 2,
  strobeStreakDots: 3,

  //
  // The record's printed label, as most pressings print it. Each label picture has a band across
  // its middle (speed, stereo, and the side, which is printed on) and room above and below it: the record company large above,
  // with a made-up catalog number; title, artist and the side's songs crammed small below, with the
  // copyright line under them. Positions are in record pixels from the spindle ([x, y], y
  // downward; zones are [top, bottom]).
  //

  // The blank labels, each a picture (square, the label filling it, the hole in its middle) with
  // its inks, as colors such as #5d5242: topInk for what is printed above the middle band,
  // bottomInk for what is printed below it. An album always gets the same label, picked by its
  // artist and title. Add or take away labels freely; at least one.
  // Each also has its own way of saying which side is up. sideNumbering is how it writes side one:
  // '1', 'A', 'I' or 'One'. sideMark is what it prints, a list of pieces (none for no mark):
  //   text    The words, with {side} where the side goes.
  //   atPx    Where the text's baseline sits, [x, y] from the spindle: its middle, or its left end
  //           with align: 'left', so that longer sides (II, III) grow to the right.
  //   sizePx, weight (100 thin to 900 black), font (a CSS font list), ink; italic: true to slant it.
  turntableLabels: [
    {
      image: 'img/turntable/label-1.png', topInk: '#fae5c1', bottomInk: '#5f4e37', sideNumbering: 'A',
      sideMark: [
        { text: '{side}', atPx: [115, -12], sizePx: 52, weight: 500, font: '"Avenir Next Condensed", "Helvetica Neue", "Arial Narrow", sans-serif', ink: '#efddbe', italic: true },
      ],
    },
    {
      image: 'img/turntable/label-2.png', topInk: '#4d0d04', bottomInk: '#4d0d04', sideNumbering: '1',
      sideMark: [
        { text: 'Side', atPx: [-157, 3.3], sizePx: 27, weight: 300, font: '"Helvetica Neue", Helvetica, Arial, sans-serif', ink: '#380000', align: 'left' },
        { text: '{side}', atPx: [-105, 3.3], sizePx: 48, weight: 700, font: '"Helvetica Neue", Helvetica, Arial, sans-serif', ink: '#380000', align: 'left' },
      ],
    },
    {
      image: 'img/turntable/label-3.png', topInk: '#b8a091', bottomInk: '#b8a091', sideNumbering: 'One',
      sideMark: [
        { text: 'Side {side}', atPx: [0, 35], sizePx: 8.5, weight: 500, font: '"Helvetica Neue", Helvetica, Arial, sans-serif', ink: '#b8a091' },
      ],
    },
    {
      image: 'img/turntable/label-4.png', topInk: '#969ea1', bottomInk: '#969ea1', sideNumbering: '1',
      sideMark: [
        { text: '{side}', atPx: [126, 17.8], sizePx: 37, weight: 700, font: '"Helvetica Neue", Helvetica, Arial, sans-serif', ink: '#979f9e' },
      ],
    },
    {
      image: 'img/turntable/label-5.png', topInk: '#d9c5c7', bottomInk: '#d9c5c7', sideNumbering: '1',
      sideMark: [
        { text: '{side}', atPx: [-107, 18.4], sizePx: 14, weight: 500, font: '"Helvetica Neue", Helvetica, Arial, sans-serif', ink: '#b17b80' },
      ],
    },
    {
      image: 'img/turntable/label-6.png', topInk: '#65330e', bottomInk: '#65330e', sideNumbering: 'I',
      sideMark: [
        { text: 'Side\u2002{side}', atPx: [-114.5, -6], sizePx: 13.3, weight: 500, font: 'Futura, "Century Gothic", sans-serif', ink: '#5d2a00', align: 'left' },
      ],
    },
    {
      image: 'img/turntable/label-7.png', topInk: '#252c2d', bottomInk: '#252c2d', sideNumbering: '1',
      sideMark: [
        { text: 'Side', atPx: [50, 2.4], sizePx: 10.7, weight: 400, font: '"Times New Roman", Times, serif', ink: '#181718' },
        { text: '{side}', atPx: [50, 20.5], sizePx: 20, weight: 700, font: '"Avenir Next Condensed", "Helvetica Neue", "Arial Narrow", sans-serif', ink: '#181718' },
      ],
    },
    {
      image: 'img/turntable/label-8.png', topInk: '#b9b0a9', bottomInk: '#b9b0a9', sideNumbering: 'I',
      sideMark: [
        { text: 'SIDE\u2002{side}', atPx: [-163, 46], sizePx: 13.8, weight: 500, font: '"Gill Sans", "Gill Sans MT", sans-serif', ink: '#8f8380', align: 'left' },
      ],
    },
  ],
  // Which songs are on which side is worked out from their lengths: as few records as will hold
  // the album, with its sides as even as the songs allow. This is how long the average side may
  // be, in minutes, before the album takes another record. Lower, and long albums become doubles
  // sooner; higher, and they stay on one record. Real doubles are divided right at 27. From 5 to 60.
  longestAverageSideMinutes: 27,
  // How wide the label is drawn on the record, centered on the spindle. From 10 to 1103.
  labelDiameterPx: 371,
  // The lettering's typeface, as a CSS font list.
  labelFont: '"Avenir Next Condensed", "Helvetica Neue", "Arial Narrow", sans-serif',
  // Nothing is printed further than this from the spindle (inside any fine print round the rim).
  // From 10 to 552.
  labelPrintRadiusPx: 138,
  // Line spacing, and the height of a capital letter, in font sizes. From 0.1 to 5.
  labelLineHeightEm: 1.12,
  labelCapHeightEm: 0.72,
  // The record company: its zone, and its largest and smallest size. It takes the largest size
  // that fits, on one line or two. Sizes from 1 to 200, largest first.
  labelCompanyZonePx: [-134, -56],
  labelCompanySizesPx: [40, 14],
  // The fine print's zone, and its sizes: title, artist, songs. They shrink together until they
  // fit, down to labelSmallestPercent of these; songs go to two columns when one won't do.
  // Sizes from 1 to 100.
  labelDetailsZonePx: [46, 112],
  labelTitleSizePx: 13,
  labelArtistSizePx: 11,
  labelSongSizePx: 8.5,
  // How small the fine print may shrink before lines are squeezed narrower instead. From 10 to 100.
  labelSmallestPercent: 55,
  // The gap between two columns of songs. From 0 to 100.
  labelColumnGapPx: 8,
  // The catalog number, in topInk: where the middle of its baseline sits, and its size (from 1
  // to 100).
  labelCatalogAtPx: [0, -42],
  labelCatalogSizePx: 9,
  // The copyright line, straight, under the songs: its zone, and its largest and smallest size
  // (it takes the largest that fits the print circle, then is squeezed). Sizes from 1 to 100.
  labelCopyrightZonePx: [114, 126],
  labelCopyrightSizesPx: [7, 5],

  //
  // Sounds. Each kind is a list of variants; each time, one is picked at random. A variant
  // names its file, its volume in percent (100 is the file as recorded; from 0 to 400; about
  // 141 is 3 dB louder), where in the file to start playing (playFromSeconds; optional, 0 plays
  // it from the start), and the moments in the file, in seconds, that the turntable times itself
  // by. The control bar's volume turns all the sounds up and down with the music.
  //
  sounds: {
    // Lowering the needle. needleLandsSeconds: the needle touches the record (the thump); the
    // tone arm is timed to set the needle down then. musicStartsSeconds: the lead-in groove is
    // over and the music starts. crackleStartsSeconds: the drop is past its loud part and the
    // crackle starts.
    needleDrop: [
      {
        file: 'audio/needle-drop.wav', volumePercent: 100,
        needleLandsSeconds: 0.4, musicStartsSeconds: 3.5, crackleStartsSeconds: 3.5,
      },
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
    // Taking a record off the platter and putting it in its sleeve, when another album goes on.
    // recordLiftsSeconds: the record comes off the platter (the clack). recordGoneSeconds: it
    // has been carried out of sight; from the lift to here matches recordLoad's appears-to-lands
    // time, so a record goes off as fast as the next comes on (earlier: faster). recordSleevedSeconds:
    // it is in its sleeve; the next record comes out of its own then. Played at the volume it was
    // recorded at (100).
    recordUnload: [
      {
        file: 'audio/record-unload-cover.wav', volumePercent: 100,
        recordLiftsSeconds: 0.2, recordGoneSeconds: 0.75, recordSleevedSeconds: 1.4,
      },
    ],
    // Taking a record out of its sleeve and setting it on the platter. recordAppearsSeconds: it
    // comes into sight. recordLandsSeconds: it is set down on the platter (the clack). Played at
    // the volume it was recorded at (100).
    recordLoad: [
      { file: 'audio/record-uncover-load.wav', volumePercent: 100, recordAppearsSeconds: 0.45, recordLandsSeconds: 1.0 },
    ],
    // Turning the record over at the end of a side. recordLiftsSeconds: it comes off the platter
    // (the clack), and starts to turn. recordLandsSeconds: it is set down again, its other side
    // up (the clack). The further apart, the slower the turn, but the clacks are where the
    // recording has them. Played at the volume it was recorded at (100).
    recordFlip: [
      { file: 'audio/record-flip.wav', volumePercent: 100, recordLiftsSeconds: 0.2, recordLandsSeconds: 1.8 },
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
    premiumRequired: 'Vinyl needs a Spotify Premium account.',
    browserUnsupported: 'This browser cannot play Spotify. Try Chrome, Firefox, Edge or Safari on a computer.',
    playbackError: 'Whoops, the needle skipped that track.',
    clickToPlay: 'Your browser muted the turntable. Press play to start it.',
    onTheTurntable: 'On the turntable',
    lastOnTheTurntable: 'Last on the turntable',
    listenOnSpotify: 'Listen on Spotify',
    playOnSpotify: 'Play on',
    noSavedSearches: 'Search for an album, and your last few searches will wait for you here.',
    albumRefused: 'Whoops, that album is unplayable.',
    signInTitle: 'Welcome to Vinyl',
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
    recommenderAddress: 'https://modes.io/vinyl-recommender/picks',
    recommenderTimeoutSeconds: 20,
    recommendedAlbumsCount: 10,
    recommendedFromCount: 10,
    recommendedKeptDays: 7,
    recommendedResultsLookedAtCount: 10,
    recommendedTitleMatchPercent: 85,
    greetings: [
      { beforeHour: 12, text: 'Good morning' },
      { beforeHour: 18, text: 'Good afternoon' },
      { beforeHour: 24, text: 'Good evening' },
    ],
    playerName: 'Vinyl',
    spotifyAlbumAddress: 'https://open.spotify.com/album/',
    startVolumePercent: 50,
    playerReadyTimeoutSeconds: 15,
    needleDropDelaySeconds: 2,
    albumEndLeadMilliseconds: 500,
    outsidePauseWaitSeconds: 0.2,
    outsideResumeWaitSeconds: 0,
    settingsConfirmSeconds: 3,
    showNextTrackButton: true,
    showPreviousTrackButton: true,
    scratchOnNext: true,
    scratchOnPrevious: true,
    progressRefreshMilliseconds: 250,
    debugLogUrlParameter: 'debug',
    debugLogMaxLines: 300,
    turntableDeckImage: 'img/turntable/turntable-upscale.png',
    turntableRecordImage: 'img/turntable/album-blank.png',
    turntableReflectionImage: 'img/turntable/album-reflection.png',
    turntableArmImage: 'img/turntable/tone-arm-upscale.png',
    turntableRecordAtPx: [86.9, 74.4],
    turntableReflectionAtPx: [87.5, 74.5],
    turntableArmHingeAtPx: [1394, 297],
    turntableArmHingeInImagePx: [198, 190],
    turntableStartStopButtonPx: [38, 1103, 152, 121],
    armFirstGrooveDeg: 20.4,
    armLastGrooveDeg: 43.2,
    armLiftSeconds: 0.4,
    armLowerSeconds: 1.0,
    armQuickLowerSeconds: 0.15,
    armSwingSeconds: 1.2,
    armHoverSeconds: 0.4,
    armLiftedGrowPercent: 2,
    recordHandLiftSeconds: 0.15,
    recordLiftedGrowPercent: 3,
    recordCarriedPastEdgePx: 40,
    recordTurnEyeDistancePx: 5000,
    recordTurnAxisDeg: 20,
    platterRpm: 33.33,
    platterSpinUpSeconds: 0.5,
    platterSpinDownSeconds: 1.0,
    reflectionSqueezePx: 8,
    reflectionSqueezeAxisDeg: 35,
    reflectionStepEveryDeg: 10,
    grooveRadiiPx: [192, 549],
    grooveSpacingPx: 1.5,
    grooveDarkestPercent: 35,
    grooveArcDeg: [3, 25],
    platterRimCenterPx: [641.9, 629.4],
    platterRimRadiiPx: [536, 604],
    rimBlurDeg: 8,
    rimBlurSpeedPercent: [8, 30],
    rimFeatherPx: 2,
    rimSamplesPerTurn: 4096,
    strobeRowRadiiPx: [570, 583],
    strobeCenterDeg: 143,
    strobeRowDots: 182,
    strobeFrozenDots: 2,
    strobeStreakDots: 3,
    turntableLabels: [
      {
        image: 'img/turntable/label-1.png', topInk: '#fae5c1', bottomInk: '#5f4e37', sideNumbering: 'A',
        sideMark: [
          { text: '{side}', atPx: [115, -12], sizePx: 52, weight: 500, font: '"Avenir Next Condensed", "Helvetica Neue", "Arial Narrow", sans-serif', ink: '#efddbe', italic: true },
        ],
      },
      {
        image: 'img/turntable/label-2.png', topInk: '#4d0d04', bottomInk: '#4d0d04', sideNumbering: '1',
        sideMark: [
          { text: 'Side', atPx: [-157, 3.3], sizePx: 27, weight: 300, font: '"Helvetica Neue", Helvetica, Arial, sans-serif', ink: '#380000', align: 'left' },
          { text: '{side}', atPx: [-105, 3.3], sizePx: 48, weight: 700, font: '"Helvetica Neue", Helvetica, Arial, sans-serif', ink: '#380000', align: 'left' },
        ],
      },
      {
        image: 'img/turntable/label-3.png', topInk: '#b8a091', bottomInk: '#b8a091', sideNumbering: 'One',
        sideMark: [
          { text: 'Side {side}', atPx: [0, 35], sizePx: 8.5, weight: 500, font: '"Helvetica Neue", Helvetica, Arial, sans-serif', ink: '#b8a091' },
        ],
      },
      {
        image: 'img/turntable/label-4.png', topInk: '#969ea1', bottomInk: '#969ea1', sideNumbering: '1',
        sideMark: [
          { text: '{side}', atPx: [126, 17.8], sizePx: 37, weight: 700, font: '"Helvetica Neue", Helvetica, Arial, sans-serif', ink: '#979f9e' },
        ],
      },
      {
        image: 'img/turntable/label-5.png', topInk: '#d9c5c7', bottomInk: '#d9c5c7', sideNumbering: '1',
        sideMark: [
          { text: '{side}', atPx: [-107, 18.4], sizePx: 14, weight: 500, font: '"Helvetica Neue", Helvetica, Arial, sans-serif', ink: '#b17b80' },
        ],
      },
      {
        image: 'img/turntable/label-6.png', topInk: '#65330e', bottomInk: '#65330e', sideNumbering: 'I',
        sideMark: [
          { text: 'Side\u2002{side}', atPx: [-114.5, -6], sizePx: 13.3, weight: 500, font: 'Futura, "Century Gothic", sans-serif', ink: '#5d2a00', align: 'left' },
        ],
      },
      {
        image: 'img/turntable/label-7.png', topInk: '#252c2d', bottomInk: '#252c2d', sideNumbering: '1',
        sideMark: [
          { text: 'Side', atPx: [50, 2.4], sizePx: 10.7, weight: 400, font: '"Times New Roman", Times, serif', ink: '#181718' },
          { text: '{side}', atPx: [50, 20.5], sizePx: 20, weight: 700, font: '"Avenir Next Condensed", "Helvetica Neue", "Arial Narrow", sans-serif', ink: '#181718' },
        ],
      },
      {
        image: 'img/turntable/label-8.png', topInk: '#b9b0a9', bottomInk: '#b9b0a9', sideNumbering: 'I',
        sideMark: [
          { text: 'SIDE\u2002{side}', atPx: [-163, 46], sizePx: 13.8, weight: 500, font: '"Gill Sans", "Gill Sans MT", sans-serif', ink: '#8f8380', align: 'left' },
        ],
      },
    ],
    longestAverageSideMinutes: 27,
    labelDiameterPx: 371,
    labelFont: '"Avenir Next Condensed", "Helvetica Neue", "Arial Narrow", sans-serif',
    labelPrintRadiusPx: 138,
    labelLineHeightEm: 1.12,
    labelCapHeightEm: 0.72,
    labelCompanyZonePx: [-134, -56],
    labelCompanySizesPx: [40, 14],
    labelDetailsZonePx: [46, 112],
    labelTitleSizePx: 13,
    labelArtistSizePx: 11,
    labelSongSizePx: 8.5,
    labelSmallestPercent: 55,
    labelColumnGapPx: 8,
    labelCatalogAtPx: [0, -42],
    labelCatalogSizePx: 9,
    labelCopyrightZonePx: [114, 126],
    labelCopyrightSizesPx: [7, 5],
    sounds: {
      needleDrop: [{
        file: 'audio/needle-drop.wav', volumePercent: 100,
        needleLandsSeconds: 0.4, musicStartsSeconds: 3.5, crackleStartsSeconds: 3.5,
      }],
      needleLift: [{ file: 'audio/needle-lift.wav', volumePercent: 141, playFromSeconds: 0, needleUpSeconds: 6.6 }],
      crackle: [{ file: 'audio/crackle.wav', volumePercent: 100 }],
      recordUnload: [{
        file: 'audio/record-unload-cover.wav', volumePercent: 100,
        recordLiftsSeconds: 0.2, recordGoneSeconds: 0.75, recordSleevedSeconds: 1.4,
      }],
      recordLoad: [{ file: 'audio/record-uncover-load.wav', volumePercent: 100, recordAppearsSeconds: 0.45, recordLandsSeconds: 1.0 }],
      recordFlip: [{ file: 'audio/record-flip.wav', volumePercent: 100, recordLiftsSeconds: 0.2, recordLandsSeconds: 1.8 }],
      scratch: [
        { file: 'audio/scratch2.wav', volumePercent: 100 },
        { file: 'audio/scratch3.wav', volumePercent: 100 },
      ],
    },
    messages: {
      playerNotReady: 'The turntable didn\'t start. Try that album again.',
      albumUnavailable: 'Whoops, that album is unplayable.',
      premiumRequired: 'Vinyl needs a Spotify Premium account.',
      browserUnsupported: 'This browser cannot play Spotify. Try Chrome, Firefox, Edge or Safari on a computer.',
      playbackError: 'Whoops, the needle skipped that track.',
      clickToPlay: 'Your browser muted the turntable. Press play to start it.',
      onTheTurntable: 'On the turntable',
      lastOnTheTurntable: 'Last on the turntable',
      listenOnSpotify: 'Listen on Spotify',
      playOnSpotify: 'Play on',
      noSavedSearches: 'Search for an album, and your last few searches will wait for you here.',
      albumRefused: 'Whoops, that album is unplayable.',
      signInTitle: 'Welcome to Vinyl',
      signInText: 'Sign in with Spotify to put a record on. You need a Spotify Premium account.',
      signInButton: 'Log in with Spotify',
    },
  });

  /** The cue times each kind of sound needs, in seconds (see the sounds settings). */
  static SOUND_CUES = Object.freeze({
    needleDrop: ['needleLandsSeconds', 'musicStartsSeconds', 'crackleStartsSeconds'],
    needleLift: ['needleUpSeconds'],
    crackle: [],
    recordUnload: ['recordLiftsSeconds', 'recordGoneSeconds', 'recordSleevedSeconds'],
    recordLoad: ['recordAppearsSeconds', 'recordLandsSeconds'],
    recordFlip: ['recordLiftsSeconds', 'recordLandsSeconds'],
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
    const num = (key, min, max) => ValueCheck.number(raw[key], { name: `Vinyl setting ${key}`, min, max, fallback: D[key] });
    const color = (key) => ValueCheck.hexColor(raw[key], { name: `Vinyl setting ${key}`, fallback: D[key] });
    const list = (key, min, max, count, rising = false) => ValueCheck.numbers(raw[key], {
      name: `Vinyl setting ${key}`, min, max, count, rising, fallback: D[key],
    });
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
      recommenderAddress: text('recommenderAddress'),
      recommenderTimeoutSeconds: whole('recommenderTimeoutSeconds', 1, 600),
      recommendedAlbumsCount: whole('recommendedAlbumsCount', 1, 50),
      recommendedFromCount: whole('recommendedFromCount', 1, 200),
      recommendedKeptDays: whole('recommendedKeptDays', 0, 365),
      recommendedResultsLookedAtCount: whole('recommendedResultsLookedAtCount', 1, 50),
      recommendedTitleMatchPercent: whole('recommendedTitleMatchPercent', 1, 100),
      greetings: VinylSettingsChecker.checkGreetings(raw.greetings),
      playerName: text('playerName'),
      spotifyAlbumAddress: text('spotifyAlbumAddress'),
      startVolumePercent: whole('startVolumePercent', 0, 100),
      playerReadyTimeoutSeconds: whole('playerReadyTimeoutSeconds', 1, 120),
      needleDropDelaySeconds: ValueCheck.number(raw.needleDropDelaySeconds, {
        name: 'Vinyl setting needleDropDelaySeconds', min: 0, max: 30, fallback: D.needleDropDelaySeconds,
      }),
      albumEndLeadMilliseconds: whole('albumEndLeadMilliseconds', 0, 5000),
      outsidePauseWaitSeconds: num('outsidePauseWaitSeconds', 0, 10),
      outsideResumeWaitSeconds: num('outsideResumeWaitSeconds', 0, 10),
      settingsConfirmSeconds: whole('settingsConfirmSeconds', 1, 30),
      showNextTrackButton: flag('showNextTrackButton'),
      showPreviousTrackButton: flag('showPreviousTrackButton'),
      scratchOnNext: flag('scratchOnNext'),
      scratchOnPrevious: flag('scratchOnPrevious'),
      progressRefreshMilliseconds: whole('progressRefreshMilliseconds', 50, 5000),
      debugLogUrlParameter: text('debugLogUrlParameter'),
      debugLogMaxLines: whole('debugLogMaxLines', 10, 5000),
      turntableDeckImage: text('turntableDeckImage'),
      turntableRecordImage: text('turntableRecordImage'),
      turntableReflectionImage: text('turntableReflectionImage'),
      turntableArmImage: text('turntableArmImage'),
      turntableRecordAtPx: list('turntableRecordAtPx', 0, 5000, 2),
      turntableReflectionAtPx: list('turntableReflectionAtPx', 0, 5000, 2),
      turntableArmHingeAtPx: list('turntableArmHingeAtPx', 0, 5000, 2),
      turntableArmHingeInImagePx: list('turntableArmHingeInImagePx', 0, 5000, 2),
      turntableStartStopButtonPx: list('turntableStartStopButtonPx', 0, 5000, 4),
      armFirstGrooveDeg: num('armFirstGrooveDeg', -180, 180),
      armLastGrooveDeg: num('armLastGrooveDeg', -180, 180),
      armLiftSeconds: num('armLiftSeconds', 0, 10),
      armLowerSeconds: num('armLowerSeconds', 0, 10),
      armQuickLowerSeconds: num('armQuickLowerSeconds', 0, 10),
      armSwingSeconds: num('armSwingSeconds', 0, 10),
      armHoverSeconds: num('armHoverSeconds', 0, 10),
      armLiftedGrowPercent: num('armLiftedGrowPercent', 0, 20),
      recordHandLiftSeconds: num('recordHandLiftSeconds', 0, 10),
      recordLiftedGrowPercent: num('recordLiftedGrowPercent', 0, 20),
      recordCarriedPastEdgePx: num('recordCarriedPastEdgePx', 0, 1000),
      recordTurnEyeDistancePx: num('recordTurnEyeDistancePx', 1500, 100000),
      recordTurnAxisDeg: num('recordTurnAxisDeg', -90, 90),
      platterRpm: num('platterRpm', 1, 100),
      platterSpinUpSeconds: num('platterSpinUpSeconds', 0, 10),
      platterSpinDownSeconds: num('platterSpinDownSeconds', 0, 10),
      reflectionSqueezePx: num('reflectionSqueezePx', 0, 50),
      reflectionSqueezeAxisDeg: num('reflectionSqueezeAxisDeg', -90, 90),
      reflectionStepEveryDeg: num('reflectionStepEveryDeg', 1, 90),
      grooveRadiiPx: list('grooveRadiiPx', 0, 552, 2, true),
      grooveSpacingPx: num('grooveSpacingPx', 0.5, 10),
      grooveDarkestPercent: num('grooveDarkestPercent', 0, 100),
      grooveArcDeg: list('grooveArcDeg', 1, 360, 2, true),
      platterRimCenterPx: list('platterRimCenterPx', 0, 5000, 2),
      platterRimRadiiPx: list('platterRimRadiiPx', 1, 5000, 2, true),
      rimBlurDeg: num('rimBlurDeg', 0, 360),
      rimBlurSpeedPercent: list('rimBlurSpeedPercent', 0, 100, 2, true),
      rimFeatherPx: num('rimFeatherPx', 0, 50),
      rimSamplesPerTurn: whole('rimSamplesPerTurn', 360, 65536),
      strobeRowRadiiPx: list('strobeRowRadiiPx', 1, 5000, 2, true),
      strobeCenterDeg: num('strobeCenterDeg', 0, 360),
      strobeRowDots: whole('strobeRowDots', 1, 10000),
      strobeFrozenDots: whole('strobeFrozenDots', 0, 100),
      strobeStreakDots: whole('strobeStreakDots', 1, 100),
      turntableLabels: VinylSettingsChecker.checkTurntableLabels(raw.turntableLabels),
      longestAverageSideMinutes: num('longestAverageSideMinutes', 5, 60),
      labelDiameterPx: num('labelDiameterPx', 10, 1103),
      labelFont: text('labelFont'),
      labelPrintRadiusPx: num('labelPrintRadiusPx', 10, 552),
      labelLineHeightEm: num('labelLineHeightEm', 0.1, 5),
      labelCapHeightEm: num('labelCapHeightEm', 0.1, 5),
      labelCompanyZonePx: list('labelCompanyZonePx', -552, 552, 2, true),
      labelCompanySizesPx: list('labelCompanySizesPx', 1, 200, 2),
      labelDetailsZonePx: list('labelDetailsZonePx', -552, 552, 2, true),
      labelTitleSizePx: num('labelTitleSizePx', 1, 100),
      labelArtistSizePx: num('labelArtistSizePx', 1, 100),
      labelSongSizePx: num('labelSongSizePx', 1, 100),
      labelSmallestPercent: num('labelSmallestPercent', 10, 100),
      labelColumnGapPx: num('labelColumnGapPx', 0, 100),
      labelCatalogAtPx: list('labelCatalogAtPx', -552, 552, 2),
      labelCatalogSizePx: num('labelCatalogSizePx', 1, 100),
      labelCopyrightZonePx: list('labelCopyrightZonePx', -552, 552, 2, true),
      labelCopyrightSizesPx: list('labelCopyrightSizesPx', 1, 100, 2),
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
   * Check the blank labels: a list of {image, topInk, bottomInk, sideNumbering, sideMark}; bad entries are left out, with
   * a warning; none left means the default labels.
   *
   * @param {*} labels
   * @returns {ReadonlyArray<object>}
   */
  static checkTurntableLabels(labels) {
    const list = Array.isArray(labels) ? labels : [];
    const good = list.map((label, i) => {
      const name = `Vinyl setting turntableLabels[${i}]`;
      const entry = label && typeof label === 'object' ? label : {};
      const checked = {
        image: ValueCheck.text(entry.image, { name: `${name}.image`, fallback: null }),
        topInk: ValueCheck.hexColor(entry.topInk, { name: `${name}.topInk`, fallback: null }),
        bottomInk: ValueCheck.hexColor(entry.bottomInk, { name: `${name}.bottomInk`, fallback: null }),
      };
      let mark = null;
      try {
        mark = new SideMark({ numbering: entry.sideNumbering, pieces: entry.sideMark, name });
      } catch (err) {
        ValueCheck.reject(err.message, null, false);
      }
      return mark === null || Object.values(checked).includes(null) ? null
        : Object.freeze({ ...checked, sideNumbering: mark.numbering, sideMark: mark.pieces });
    }).filter(Boolean);
    if (good.length === 0) {
      ValueCheck.reject('Vinyl setting turntableLabels has no usable labels', null, false);
      return VinylSettingsChecker.DEFAULTS.turntableLabels;
    }
    return Object.freeze(good);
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
