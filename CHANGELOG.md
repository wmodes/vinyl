# Changelog

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Added
- An experiment that asks whether Vinyl can run on a Chromecast: `experiments/cast-sender.html` on
  the computer opens `experiments/cast-receiver.html` on the TV, which plays an album through
  Spotify's player along with the crackle. The app itself is unchanged.
  On a Google TV Streamer the music plays, until one of our own sounds opens. The page now plays the
  crackle and needle drops by several routes, with and without the music, to see which can share.

## [v1.8.2] - 2026-12-29

### Changed
- The white label with the blue line (label 7) says stereo, not mono.

## [v1.8.1] - 2026-12-29

### Fixed
- Search results fit phones: two covers across instead of four tiny ones, with names you can read
  and long artist names kept inside their cards.
- Tapping the search box on an iPhone should no longer zoom the page in (its text is 16px on phones).

## [v1.8.0] - 2026-12-27

### Added
- The needle follows music paused or started again from another Spotify device, such as your phone:
  it lifts, or drops quickly to catch up with the music. Music moved to another device lifts the
  needle too, and Play brings it back to this page, from where the record was left (`MusicWatcher`).
  Settings: `outsidePauseWaitSeconds`, `outsideResumeWaitSeconds`, `armQuickLowerSeconds`.
- The turntable bench has buttons for a pretend phone: pause, play, and play it there.

### Fixed
- Music moved to another device during a side's last song is left alone when that side would have
  ended, not stopped or brought back for the next side.

## [v1.7.1] - 2026-12-27

### Fixed
- A record coming in no longer wears the last record's label for a moment: the label pictures are
  loaded with the page, not when each is first needed.

## [v1.7.0] - 2026-12-27

### Added
- Records are turned over. At the end of a side the needle rides the run-out and lifts, the arm
  goes home, the record is flipped toward you, and the next side plays by itself. Albums of two or
  more records change records after every second side. The tone arm crosses the record once a side.
  Settings: `recordTurnAxisDeg`, `recordTurnEyeDistancePx`, and the sound `recordFlip`
  (`audio/record-flip.wav`; cues `recordLiftsSeconds`, `recordLandsSeconds`).
- Next on a side's last song changes the side at once. Previous on a later side's first song starts
  that song again. An album played again is turned back to its first side.
- `AlbumSides`: which songs are on which side, and which sides share a record.
- The turntable bench has short pretend single, double, triple and quadruple albums.
- Record labels can say any side, not just the first: each blank label prints its own side mark, in
  its own spot, lettering and way of counting (1, A, I or One). The side marks are gone from the
  pictures. Settings: `sideNumbering` and `sideMark` in each of `turntableLabels`.
- The label sheet (`dev/label-sheet.html`) has a Side menu.

### Changed
- An album too long for one record is divided into the sides of two or more, so its label lists
  only the songs on that side, not half the album. Setting: `longestAverageSideMinutes`.
- `AlbumEndGuard` watches one side at a time, and says which track was playing when it ended.
  `Turntable.albumTime` is now `sideTime`.
- A new blank record picture: a true circle, its hole in the middle, slightly larger.

### Fixed
- Records sat about 6 pixels up and left of the platter's middle: they were lined up with the
  spindle, which is off-center in the deck picture. They are lined up with the platter now
  (`turntableRecordAtPx`).

## [v1.6.0] - 2026-12-27

### Added
- "Recommended albums" on the home page: albums to try, picked by Claude Haiku from the record you
  played last and the ones you play most. Each brings up to three: a classic in the same genre,
  another by someone else, and one from a different genre. Albums you have played, repeats, and
  albums not on Spotify are left out. Settings: `recommenderAddress`, `recommenderTimeoutSeconds`
  and the `recommended...` ones in `js/config.js`.
- The album recommender (`album-recommender/`), the small service that asks Haiku. It is sent an
  album and its artist, and nothing about the listener. `dev/album-recommender.mjs` runs it on
  your own computer without an API key.

### Changed
- "Other albums" shows only when there is nothing to recommend.
- Choosing an album in Browse goes to the home page, where the record is on the turntable.

## [v1.5.3] - 2026-12-27

### Changed
- The welcome is shorter: it says to search for an album, put it on and stay for both sides, and
  leaves the buttons, the recents and the crackle to be discovered. It no longer describes the
  wide layout ("on the left"), which was wrong on phones.

### Fixed
- On phones the welcome and sign-in boxes fill the column, with a small gutter; they kept the
  wide layout's side margins, which pinched them and ran the welcome's title into its close
  button.

## [v1.5.2] - 2026-12-24

### Added
- Spotify's logo on the turntable card, crediting the album to Spotify as its rules ask: at the
  bottom right, with "Play on" above it, white and 70px wide (Spotify's smallest), linking to the
  album on Spotify (opening the Spotify app where there is one; tooltip "Listen on Spotify").
  On phones it takes its own line under the artist, at the left, without "Play on". A click on
  it opens Spotify and does not put the record on. Settings: `spotifyAlbumAddress`, and the
  messages `listenOnSpotify` and `playOnSpotify`. The logo is Spotify's official file,
  unchanged (`img/ui/spotify-logo-white.svg`).

## [v1.5.1] - 2026-12-23

### Changed
- The logo's word "Vinyl" is 80% of its size beside the record mark, which stays as it was; it
  was too loud. The link-preview card is remade with it, and its deck photo no longer loses its
  right edge to the logo's width.

## [v1.5] - 2026-12-23

### Changed
- The app is called Vinyl (it was Spotify Vinyl): Spotify's branding rules keep "Spotify" out
  of an app's name. The logo is the record mark and the word "Vinyl" in Figtree ExtraBold, drawn
  as outlines (`img/ui/vinyl-logo.svg`; the font, its license and the outlining script are in
  `graphics/logo/`). The tagline, page titles, link previews and their card, the welcome, the
  sign-in panel's title, the Premium message, the player's name in Spotify's device list
  (`playerName`) and the README say Vinyl; sign-in still says "Log in with Spotify". The old
  logo's copy in `img/ui/` is gone (its source stays in `graphics/`).

## [v1.4.2] - 2026-12-23

### Changed
- The debug log (`?debug`) says more about requests that go wrong: a Spotify request that could
  not be sent gives the browser's reason (for example "Failed to fetch"); a refusal Spotify
  explains in plain text rather than JSON keeps its explanation (as "the user may not be
  registered", for a listener the app's Spotify settings do not let in); a sound file that did
  not load gives its status or error; and each search adds a line with how many albums it found
  (the count only, not the words). Mutation checks: 7 of 7 caught.

### Fixed
- Switching panels again before the last switch's animation had finished left a "Failed
  promise: AbortError" line in the debug log; the skipped animation is now expected.

## [v1.4.1] - 2026-12-23

### Changed
- Link previews (Facebook, Twitter/X) and a new plain description tag carry the app's tagline
  ("Want to listen to your favorite song on repeat? Too bad. ..."); the old text offered
  playlists. Their image is a new card, `img/social-card.jpg` (1200×630, with alt text): the logo
  and tagline beside the Turntable view playing a record. Its layout and the deck capture are in
  `graphics/social/`; the old photo, which was declared at the wrong size, moved there too.
- The side panel's buttons sit in one line.

### Removed
- The side panel's empty spare button.

## [v1.4] - 2026-12-23

### Added
- `experiments/turntable-layers.html`: the Turntable view's graphics (deck, record, label,
  reflection, tone arm) stacked and moving, before the view is built. The record spins up and
  coasts down; the reflection shimmers and a groove texture turns through it; the arm cues,
  sets down with the needle-drop sound, tracks the side, and lifts with the needle-lift sound.
  Lift and lower pause and resume the side where the needle is. See `experiments/README.md`.
- The experiment prints the record's label the way most pressings do: the record company big
  in the top half; title, artist and side A's songs crammed small below; a made-up catalog
  number (company initials and four digits from the album's ID); the copyright curved along
  the bottom rim. Everything is sized to fit the label's circle.
- `graphics/turntable/`: the PNGs for it. Files the page doesn't use (earlier versions, the
  source photo) are in `graphics/turntable/sources/`. Photoshop files (`*.psd`) are kept out of git.
- The experiment changes records: the arm goes home and the platter stops; the record is lifted
  off and carried out to the left on the cues of the new unloading sound
  (`audio/record-unload-cover.wav`); the next comes in from the left and is set down on the
  loading sound's clack (`audio/record-uncover-load.wav`); then the arm cues. A line shows when
  each stage finished, to find where to trim. "Take record off" leaves an empty platter.
- The experiment's platter rim spins: the strobe dots travel at low speed, then streak into
  rings, and settle where the picture has them when the platter stops. Under the strobe lamp
  the 0% row (second from the bottom) stays frozen: five dots sharp, the three each side
  streaking more each dot out.
- The Turntable panel shows the deck from above (`TurntableView`). Before any album the platter
  is empty; with an album on, its record sits on the platter with its label printed from
  Spotify's album (`LabelCopy`, read with `getAlbum`; `LabelPrinter`): the record company (its
  `label`), title, artist, side A's songs, a made-up catalog number and the copyright line. The
  platter turns while the album is under way, speeding up and coasting down (`PlatterMotor`);
  its rim's strobe dots streak, with the 0% row frozen under the strobe lamp (`PlatterRim`); the
  reflection shimmers through the grooves (`GrooveTexture`). The arm stays on its rest for now.
  A label is printed only while the panel shows, as fitting it measures the text.
- Settings for it: the pictures and where they sit (`turntable...`), the platter (`platter...`),
  the shimmer (`reflection...`), the grooves (`groove...`), the rim and strobe (`platterRim...`,
  `rim...`, `strobe...`) and the label's layout (`label...`).
- `ValueCheck.numbers`: a set number of numbers in a range, such as a point or a span.
- `img/turntable/`: the pictures the app uses, copied from `graphics/turntable/` and named in
  skewer-case.
- Eight blank labels (`img/turntable/label-1.png` to `label-8.png`, from `graphics/labels/`).
  Each album is pressed with one, picked by its artist and title, so every edition of an album
  gets the same label (`LabelStock`). Setting `turntableLabels` lists them, each with its picture
  and two inks sampled from its own printing: `topInk` above the label's middle band (record
  company, catalog number) and `bottomInk` below it (title, artist, songs, copyright);
  `labelDiameterPx` is the size the label is drawn on the record.
  Mutation checks: one survivor, equivalent (LabelStock's check that a label is an object;
  a label that isn't fails the image check anyway).
- `LabelCopy.albumHash`: a number from the album's artist and title, capitals ignored.
- `dev/label-sheet.html`, a testbench: one album printed on every label side by side.
- The tone arm follows the album (`ToneArm`). While an album is set up the arm lifts and swings
  over the first groove; when the music starts the needle sets down, and the arm crosses the
  record at the album's pace, reaching the last groove at the album's end. A pause lifts it
  where it is and resuming sets it down there; at the album's end it lifts, hangs a moment,
  swings home and sets down on its rest. Another album sends it back to the first groove from
  wherever it is. Raised, it is drawn a little bigger with its shadow further off.
- The needle's sounds are timed to the arm. Once the arm has cued over the first groove, the
  turntable lowers the needle and starts the drop sound so its thump comes as the needle lands
  (new cue `needleLandsSeconds` on the needle-drop sounds, 0.4 s for `needle-drop.wav`); the
  music follows after the lead-in groove, as before. Resuming lowers the needle and the music
  and crackle come back as it lands; pausing before then keeps them stopped. After the last
  track the needle rides the run-out until the lift sound's needle-up moment, and the arm lifts
  and goes home then. Listeners hear the needle's moves through `Turntable.onNeedle`.
- `ArmTiming`: the arm's lift, lower, swing and hover times as one frozen value, built once and
  handed to both the turntable and the arm so the sounds and the motion agree.
- How far into the album the player is: `AlbumTimeline` lays the album's tracks end to end;
  `Turntable.albumTime` gives a player state's place in it; the view counts on from the last
  report by the clock. `SpotifyApiClient.getAlbumTracks` now gives each track's length.
- Settings for the arm: `armFirstGrooveDeg`, `armLastGrooveDeg`, `armLiftSeconds`,
  `armLowerSeconds`, `armSwingSeconds`, `armHoverSeconds`, `armLiftedGrowPercent`.
- A small, working turntable on Home, beside the "On the turntable" card: the same deck as the
  Turntable panel's, moved between the two (`DeckMover`), so the record, the arm and the platter
  carry on. Clicking it grows it into the Turntable panel; going Home shrinks it back into its
  place (the browser's view transitions, over `--deck-move-seconds`; none with reduced motion
  asked for). The card and the turntable share one height, `--shelf-turntable-height`, which
  grows with the window; the turntable takes the deck picture's shape (the view sets
  `--deck-aspect-ratio`) and the card the rest of the width. `PanelSwitcher` makes its change
  inside a `transition` it is handed.
- Records change. Choosing another album sends the arm home; once it has cleared the record the
  unloading sound plays, and on its cues the record is raised off the platter and carried out
  past the panel's left edge. Once it is in its sleeve the loading sound plays: the next record
  is carried in from the left and set down on the sound's clack, and then the arm cues. An empty
  platter gets only the loading; the same album again keeps its record on. A raised record is
  drawn a little bigger, with a shadow (`RecordHand` carries it). Listeners hear the records
  through `Turntable.onRecord` (`TAKEN_OFF`, `PUT_ON`), and the arm's cue and going home as the
  needle moves `CUEING` and `GOING_HOME`.
- Sounds `recordUnload` (`audio/record-unload-cover.wav`; cues `recordLiftsSeconds`,
  `recordGoneSeconds`, `recordSleevedSeconds`) and `recordLoad` (`audio/record-uncover-load.wav`;
  cues `recordAppearsSeconds`, `recordLandsSeconds`). The record goes off as fast as the next
  comes on.
- Settings `recordHandLiftSeconds`, `recordLiftedGrowPercent`, `recordCarriedPastEdgePx`.
- `ArmTiming.clearSeconds`: from the arm's lift until it has swung clear of the record.
  Mutation checks: one survivor, equivalent (the arm's cue checking that its album start is still
  the current one; a new start cancels the old one's timers first).
- `dev/turntable-bench.html`, a testbench: the app's own Turntable and Turntable view with a
  pretend Spotify player playing a short album in silence, and the real handling and needle
  sounds. Play the next album, the same album again, pause, resume, skip to the next track, or
  skip to the end.
- The deck's Start/Stop button works (`Turntable.startStop`, `onPlatter`, `PLATTER`): pressed
  while a record plays, the needle lifts and, once the arm is up, the platter coasts to a stop;
  pressed again, the platter spins up and, once it is up to speed (`platterSpinUpSeconds`, now
  handed to Turntable too), the needle is lowered. Paused, it only stops the platter. The bar's
  pause still only lifts the needle, and its resume starts a stopped platter first: the needle
  never goes down on a still record. The view puts a button over the picture's Start/Stop
  (`turntableStartStopButtonPx`); on Home its press does not open the Turntable view. The
  testbench has a start/stop button. Mutation checks: 13 of 13 caught.
- A phone layout, for windows under 700px wide (the page now has a viewport tag, so phones lay it
  out at their own width). The side panel folds into a bar of its buttons above the player bar;
  its logo, tagline and recents are hidden, and Home shows the recents as a "Recents" row
  (`HomePanel`'s `recents` and `recentsGrid`) under the turntable. The player bar stacks what is
  playing, the buttons and the progress line, with no volume slider or times. The Turntable view
  fits between the search bar and the button bar. Stylesheet settings `--player-bar-height`,
  `--narrow-button-bar-height`, `--narrow-player-bar-height`.

### Changed
- Home's turntable row is as tall as lets the card and the small turntable sit side by side,
  between `--shelf-turntable-min-height` and `--shelf-turntable-max-height`, worked out from the
  row's own width; it stacked too soon in wide windows, as its height grew with the window. The
  deck's shape is the stylesheet's `--deck-shape`; the Turntable view no longer sets
  `--deck-aspect-ratio`. The card's title is capped by its room, so a long word shrinks rather
  than breaking.
- When the row is too narrow for both, the small turntable sits centered below the card, as big
  as the row's most height allows; the card is only as tall as its contents, and keeps its cover
  (at most 40% of its width) beside the title, which no longer moves under the cover.
- The page's content stops 24px from the window's right edge (it was 8px), so the small turntable
  and the search bar do not crowd it.
- The "On the turntable" card is the turntable row's height, its cover filling it, and takes the
  width the small turntable leaves (it was at most 640px wide, the space beside it kept).
- The tone arm picture's tube is more even in width and its edges smoother, the jagged edge
  near the cartridge filled (`img/turntable/tone-arm-upscale.png`, from
  `graphics/turntable/tone arm upscale.png`). `graphics/turntable/tone arm tube mask.png` is the
  guide it was trimmed to: the arm's outline with a tube of one width along its curve.
- The platter turns from the arm's cue until the arm goes home, so it has stopped before a record
  comes off. A newly chosen album's label is read while its record is on its way, and put on
  with it.
- The label's copyright line is printed straight under the songs (`labelCopyrightZonePx`,
  `labelCopyrightSizesPx`), clear of the fine print some labels have round the rim; the curved
  rim line and its settings (`labelRim...`) are gone. The catalog number moved above the middle
  band (`labelCatalogAtPx`) and the songs' zone ends higher (`labelDetailsZonePx`), so nothing
  is printed over a label's own band. `turntableLabelImage`, `labelDarkInk` and `labelLightInk`
  gave way to `turntableLabels`; `img/turntable/album-label-1.png` is no longer used.
- The catalog number's four digits come from the album's artist and title, not its Spotify ID.
- `img/` holds only artwork the app uses. The interface icons and logo, whose drawings
  `app.html` has inline, are in `img/ui/` (the logo as `spotify-vinyl-logo.svg`); three
  alternates the page doesn't use moved to `graphics/interface/`, with the design workarea.

### Fixed
- The tone arm sometimes stood at the first groove for a whole album instead of crossing the
  record (seen as Next not moving it). The turntable lowers the needle as the arm's swing out
  should end, and the arm, moved frame by frame, could still have a fraction of a millisecond of
  the swing to go: the lowering cut it short, leaving the arm a hair outside the first groove,
  where it does not track. Lowering now lets a swing under way finish first.
- Lifting the needle (a pause, another album, a problem) stops the needle-drop sound too; its
  recording ends in a few seconds of crackle, which kept playing after the needle had lifted if
  it came early in the first track.

## [v1.3] - 2026-12-22

### Added
- `CoverColorPicker`: picks the color a cover is shown against, its main color kept within
  `coverColorLightnessMinPercent`–`coverColorLightnessMaxPercent` so white text reads; covers
  less colorful than `coverColorSaturationMinPercent` get `coverColorPlain` (Spotify's grey).
  The cover's main color comes from ColorThief 3.5.0 (MIT), kept in `js/vendor/`.
- `ValueCheck.hexColor` and `ValueCheck.risingWholeNumbers`, shared checks for the new settings.

### Changed
- Sign-in happens inside the player: a signed-out visitor sees the player's frame with a sign-in
  box in the welcome message's style (`SignInPanel`; messages `signInTitle`, `signInText`,
  `signInButton`). `index.html` now only forwards to `app.html`; `js/auth.js`, `css/auth.css` and
  the `loginPage` setting are gone. `SignInGuard` takes `onSignInNeeded` instead of a page address.
- "Other albums" is dealt when the page opens, and dealt again on coming back to Home only if an
  album was played elsewhere since. An album played from Home replaces just its own card.
- The shelf rows look like Spotify's: 24px between covers, headings close to their row, title
  and details at Spotify's sizes, cards that light up on hover. `shelfAlbumsAcross` covers fit
  across at once and the rest scroll sideways.
- Recents keeps 9 albums (`recentAlbumsCount`), as many as the sidebar shows.
- The turntable card on Home looks like Spotify's album header: the cover's own color, darkening
  toward the bottom; a soft shadow under the cover; "On the turntable" as a small label; a large
  title that steps down in size as titles get longer (`turntableTitleSizeStepsChars`), its lines
  balanced; then "**Artist** • year" on one line. The card keeps its 640px width, leaving the
  space to its right for later.
- While the needle drops, the control bar shows the album's first song instead of "Dropping the
  needle…" (`SpotifyApiClient.getAlbumTracks` replaces `getAlbumTrackUris` and returns each
  track's name). The control bar puts each line of its text on a line of its own, so a long
  name is no longer cut off.
- The welcome message is larger (1.3em).
- The control bar's lines are the song, the song's artists (all of them, from the track, not
  the album), then the album (`SpotifyApiClient.artistNames`; `Turntable.firstTrack()` replaces
  `firstTrackName()` and gives the first song's artists too).
- Browse's past searches show each album once: a row skips albums shown in a row above it and
  takes its search's next albums instead (`BrowsePanel.rowsOf`).

### Removed
- Singles (and EPs, which Spotify files as singles) are left out of search results; a search
  reads on, up to `searchResultsLookedAtCount` results, to make up for them.

### Fixed
- The sign-in page is blank no more: its box stayed hidden by the stylesheet once jQuery's
  `.show()` was replaced (v1.2).

## [v1.2] - 2026-12-22

### Added
- `experiments/playback-sdk.html`: a standalone test page for the Spotify Web Playback SDK (does it
  connect on the Personal tier, can it play an album in order and stop at its end, how precise is
  its position). It turns shuffle and repeat off for the album and puts the listener's own back after.
- Player classes for the coming switch from the Spotify embed to the Web Playback SDK (not yet used
  by the app): `SpotifyPlaybackDevice` (the page as a Spotify player), `SpotifyApiClient` (the Web API
  requests the player needs), `AlbumEndGuard` (stops at the album's end, before Spotify's Autoplay),
  `PlaybackSettings` and `PlaybackSettingsKeeper` (set the listener's shuffle and repeat aside for an
  album and put them back, confirmed), and `ValueCheck` (the shared check for values handed to a class).
- The player now plays through the Web Playback SDK: the page is the Spotify player, so the sounds
  are timed to the music. Choosing an album drops the needle (after `needleDropDelaySeconds`); the
  music and the crackle start at the drop sound's cue times. Pause and resume are abrupt, with no
  needle sounds. Next and previous track scratch the record (`scratchOnNext`, `scratchOnPrevious`).
  After the last track the needle rides the run-out groove and lifts; the crackle stops when it is
  up (the lift sound's `needleUpSeconds`).
- A control bar along the bottom (`TurntableControls`): cover, track, album and artist; a progress
  line that cannot be dragged (a turntable has no seek); previous, pause/resume and next buttons
  (`showPreviousTrackButton`, `showNextTrackButton`); one volume for the music and the sounds; and a
  line for messages (no Premium, unsupported browser, blocked sound, and so on).
- Next is greyed out on the album's last track, so Spotify never goes on to Autoplay; the control
  bar never shows a track that is not on the album.
- Sounds come in variants, picked at random each time; each variant has its own volume
  (`volumePercent`), an optional start point (`playFromSeconds`) and its cue times. New sounds:
  `needle-lift2.wav` (lulyc, 339450), `scratch4.wav` (musicvision31, 431780) and `scratch5.wav`
  (trp, 575239), trimmed and levelled with the others.
- The home page's welcome can be closed (×), and stays closed on later visits.
- The home page is a shelf: the greeting, the album on the turntable (or the last one played,
  click to play it), then two rows of covers that scroll sideways on narrow screens:
  - "Other albums": more by the artists in the recents (`otherAlbumsCount`). Each artist's albums
    are those Spotify's search ranks first, so the best-known ones (`artistAlbumsLookedAtCount`
    results looked at per artist); albums already played, and editions of them, are left out. They
    are dealt in turn across the artists, newest artist first, then each artist's albums sit
    together, oldest first (`OtherAlbumsDealer`, `OtherAlbumsFinder`). The row is dealt once per
    visit; an album played from it is swapped, in its place, for that artist's next, and nothing
    else moves. Artists played since join at the next visit.
  - "Jump back in": the most-played albums no longer in the recents (`jumpBackInAlbumCount`).
    The record keeper now counts plays.
- The greeting fades away `greetingFadeAfterMinutes` after the page opens, every visit, and its
  space closes up.
- The Browse panel, before the visit's first search, shows a matrix of covers from the last few
  searches (`savedSearchCount`), a row of each search's top albums (`savedSearchAlbumsShown`), newest
  first (`SearchKeeper`, `BrowsePanel`). Searching the same words again keeps one row, with the new
  results; a search that found nothing is not kept. Once you search, Browse shows the full results
  as before, until the next search.
- The debug log shows Spotify's own reason when a request fails.
- Albums keep their artist's Spotify ID; albums stored before that get it looked up once, when
  "Other albums" needs it.
- A debug log panel, shown with `?debug` in the player's address (`debugLogUrlParameter`,
  `debugLogMaxLines`).
- Every part of the page is a class with one job, built and connected by `VinylApp`: `Turntable`,
  `SoundEffects`, `RecordKeeper`, `Album`, `SignInGuard`, `LoginButton`, `SearchBox`, `AlbumGrid`,
  `RecentsList`, `HomePanel`, `PanelSwitcher`, `ControlButtons`, `TurntableControls`, `DomBuilder`
  and `DebugLog`. All settings live in `js/config.js`, checked by `VinylSettingsChecker`.

### Changed
- Signing in asks for three more Spotify permissions (playing in the browser, reading and changing
  playback), so everyone signs in once more.
- The Spotify embed player, jQuery and spotify-web-api-js are no longer used.
- The welcome is half as long, in text half again as large.
- The control buttons' colour fades start at once and take 0.75 s.
- The home page's sections sit half as far apart.
- A search returns 12 albums (`searchResultLimit`, now up to 50), asked for in pages of 10.
- The control bar's messages speak as the turntable ("Whoops, that album is unplayable.", "The
  turntable didn't start. Try that album again.", and so on).
- `scratch1.wav` (much louder and longer than the others) moved to `audio/sources/`; the needle lift
  plays 3 dB louder.
- `audio/` holds only the sounds the app plays, with plain names; the original recordings (and
  Audition's peak files) moved to `audio/sources/`.
- New needle lift: richwise's "record deck needle up" (453180) with a slow fade-in. The old
  `needle-lift.wav` was a 28 ms click from the InspectorJ on/off recording; it is kept in
  `audio/sources/` as `needle-click-inspectorj.wav`.

### Fixed
- Tracks removed from Spotify (greyed out in its app) are skipped: the album starts at its first
  playable track instead of being refused, and the album's end and last track count only playable
  ones, so a removed last track cannot let Spotify run on into Autoplay.
- When Spotify will not start an album, the turntable stops and says so, instead of crackling over
  silence.
- Albums with more than 20 tracks play in full (the player plays the album itself, and the end
  guard reads its whole track list).
- Albums pushed off the recents list go to "Jump back in" instead of being lost, and an album is
  never in both lists.
- Album names with apostrophes or markup show as written (cards are built as text, not HTML).
- Clicking an album no longer runs its click handler once for every time the list was redrawn.
- The crackle exists again: `audio/crackle.wav` (owlstorm's crackle loop, 371583). The app asked for
  `audio/crackle.wav`, which had never been committed, so no crackle played.

### Tests
- One test file per new class (74 tests). Mutation run: 51 one-line mutations, all killed except four
  equivalent mutants: dropping `reply.ok` in `getAlbumTrackUris` and `getPlaybackState` (a failed reply
  always has no data), the empty-text check in `parseJson` (`JSON.parse('')` throws and is caught the
  same way), and the null check in `PlaybackSettingsKeeper.remember` (saving null over nothing leaves
  nothing saved).
- `tests/turntable.test.cjs` (13 tests, with the real `AlbumEndGuard` and `PlaybackSettingsKeeper`):
  the needle drop and its cues, the run-out and lift, leaving the album, changing albums mid-play,
  a player that does not connect, an album with no tracks, pause and resume, skipping, Next on the
  last track, and the volume. Tests for `AlbumEndGuard.isOnAlbum` and `isLastTrack`.
- New test files for `Album`, `RecordKeeper`, `SoundEffects` (with a fake Web Audio context),
  `SignInGuard`, the settings and `VinylSettingsChecker` (every shipped setting present and clean,
  every setting's default and warning), and the page classes' helpers (`HomePanel.greetingFor`,
  `TurntableControls.formatTime`, `DebugLog`'s address check and formatting); new tests for
  `ValueCheck.boolean`, `SpotifyApiClient.searchAlbums`, and the player's previous track and volume
  before connecting, and `HomePanel` (what the home page shows, closing the welcome). 169 tests in all. The page views that only build and update the page are
  checked by looking at it.
- Tests for the shelf: `OtherAlbumsDealer` (dealing, refilling in place, editions), `OtherAlbumsFinder`
  (artists, lookups, one deal per visit, finds in turn), play counts and "Jump back in", artist IDs,
  `SpotifyApiClient.getAlbum` and `searchArtistAlbums` (search by artist, paging, own albums only),
  and `HomePanel` (the turntable card, the rows, the greeting's fade). 212 tests in all.
- Tests for `SearchKeeper`, the search's paging, playable tracks, the starting track, an album
  Spotify refuses, and failed requests' reasons. 230 tests in all.
- Mutation run on the shelf, Browse and playable-track code: 75 one-line mutations, all killed
  except three equivalent mutants: dealing while `dealt <= count` (the inner loop already stops at
  the count), "Jump back in" sorting without its newest-first tie-break (JavaScript's sort is
  stable, so ties keep their order), and a looser check of Spotify's error reply (every reply it
  lets through still gives no reason). New tests for the ten real survivors. 237 tests in all.
- Mutation run: 63 one-line mutations, all killed except two equivalent mutants: dropping the
  `lastUri !== null` check in `AlbumEndGuard.isLastTrack` (a track's URIs never include null), and
  the `!== null` check in `DebugLog.textOf` (null written as JSON is the same text, `null`).

## [v1.1] - 2026-12-14

### Fixed
- Spotify sign-in works again: it uses the authorization code with PKCE flow (Spotify switched off
  the implicit grant in 2025). The app keeps the visitor signed in, refreshes the access token
  shortly before it expires, and sends the visitor to sign in again when Spotify ends the sign-in.
- Search asks for 10 albums, Spotify's maximum since February 2026 (its default fell to 5).
- `js/config.js`, which index.html already loaded, now exists.

### Changed
- One sign-in class, `SpotifyAuthenticator` (`js/spotify-authenticator.js`), replaces the two
  separate copies of sign-in code in `js/auth.js` and `js/app.js`.
- Settings live in `js/config.js` and are checked when loaded; the redirect address is worked out
  from where the app is served, so modes.io, github.io and 127.0.0.1 all work.
- New Spotify app (client ID); the 2023 app is no longer used.

### Removed
- The implicit-grant token parsing and the hidden silent-refresh iframe.

### Tests
- `tests/spotify-authenticator.test.cjs` (24 tests). Mutation run: 24 one-line mutations, all killed
  except one equivalent mutant (dropping the "no stored state" check: the stored-verifier check that
  follows fails in exactly the same cases, as both are stored together).

### Known issues
- Albums with more than 20 tracks play only the first 20 (the album request uses Spotify's default page size).
- app.html loads `node_modules/spotify-web-api-js`, which is not in the repo and not used (a harmless 404).

## [v1.0] - 2026-12-14

### Changed
- Moved out of webexperiments into its own repo, with its history.
- Share-card URLs (Open Graph, Twitter) point at modes.io/interactive/vinyl/.

### Added
- README, MIT LICENSE, this changelog, .gitignore.

### Known issues
- Spotify sign-in is broken (implicit grant removed by Spotify on 2025-11-27).

[v1.8.2]: https://github.com/wmodes/vinyl/releases/tag/v1.8.2
[v1.8.1]: https://github.com/wmodes/vinyl/releases/tag/v1.8.1
[v1.8.0]: https://github.com/wmodes/vinyl/releases/tag/v1.8.0
[v1.7.1]: https://github.com/wmodes/vinyl/releases/tag/v1.7.1
[v1.7.0]: https://github.com/wmodes/vinyl/releases/tag/v1.7.0
[v1.6.0]: https://github.com/wmodes/vinyl/releases/tag/v1.6.0
[v1.5.3]: https://github.com/wmodes/vinyl/releases/tag/v1.5.3
[v1.5.2]: https://github.com/wmodes/vinyl/releases/tag/v1.5.2
[v1.5.1]: https://github.com/wmodes/vinyl/releases/tag/v1.5.1
[v1.5]: https://github.com/wmodes/vinyl/releases/tag/v1.5
[v1.4.2]: https://github.com/wmodes/vinyl/releases/tag/v1.4.2
[v1.4.1]: https://github.com/wmodes/vinyl/releases/tag/v1.4.1
[v1.4]: https://github.com/wmodes/vinyl/releases/tag/v1.4
[v1.3]: https://github.com/wmodes/vinyl/releases/tag/v1.3
[v1.2]: https://github.com/wmodes/vinyl/releases/tag/v1.2
[v1.1]: https://github.com/wmodes/vinyl/releases/tag/v1.1
[v1.0]: https://github.com/wmodes/vinyl/releases/tag/v1.0
