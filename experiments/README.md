# Experiments

Standalone test pages, kept as snapshots. Nothing in the app loads them. The ones that talk to
Spotify load the app's real `js/config.js` and `js/spotify-authenticator.js`.

## playback-sdk.html: the Spotify Web Playback SDK

Answers five questions before the player moves off the Spotify embed:

1. Does the Web Playback SDK connect for this app on Spotify's Personal tier? (A 2026 forum
   report says `connect()` can hang for such apps.)
2. Can a whole album start as one context, so tracks follow each other without our code chaining them?
3. How precisely does the player report its position? The "Drift" line compares each reported
   position with the clock; the log records each track's worst difference and the album's.
4. Can the album play in order and stop at its end? Spotify's Autoplay (similar music after an
   album) has no switch in the Web API, so the page pauses a moment before the last track ends.
5. Can shuffle and repeat be off for the album, and the listener's own settings put back after?
   The page saves them before taking over and restores them at the album's end or when the page
   closes. Check the Spotify app afterwards. (Restoring as the page closes did not work in one
   run: shuffle stayed off.)

### Running it

1. In the Spotify developer dashboard, add this redirect URI to the app (exactly):

       http://127.0.0.1:8000/experiments/playback-sdk.html

2. Serve the repo folder and open the page:

       python3 -m http.server 8000 --bind 127.0.0.1
       open http://127.0.0.1:8000/experiments/playback-sdk.html

3. Work down the steps on the page, then press "Copy log". To test the album's end, seek to
   near the end of the last track and let it run out.

Needs Spotify Premium. Signing in here replaces the app's stored sign-in on the same address
(they share one storage key). The new sign-in has more permissions, so the app keeps working.

The experiment's own settings (scopes, connect timeout, polling interval, volume and seek steps,
how early to stop before the album's end) are at the top of `playback-sdk.js`.

## turntable-layers.html: the Turntable view graphics

Stacks the graphics in `graphics/turntable/` (deck, record, label, reflection, tone arm) to see
whether they fit and move convincingly before the Turntable view is built:

- The record and its label spin together at 33⅓ rpm around the spindle hole. "start" / "stop"
  runs the motor: the record reaches speed in about half a second and coasts to a stop in about 1.
- The reflection stays with the light and steps through three frames, 1 2 3 2 1 2 3 …, one
  frame per 10° the record turns, so it slows and stops with the record. The frames are one
  image, `album reflection.png`, squeezed by 0, 4 and 8 pixels across the line through both
  highlights (35° from level); the page does this itself, so the image is resampled only once.
  (A small wiggle of the reflection is in the code but turned off.)
- A groove texture turns with the record over the reflection: fine rings, each a run of arcs
  that darken the light by a random amount. Multiplied over the record, it vanishes on the black
  vinyl and shows only where the reflection is, so the highlight stays still while the grooves
  run through it. It is drawn once, at random, when the page loads.
- The label is printed the way most pressings are: the record company big in the dark top
  half; the title, artist and side A's songs crammed small in the light bottom half; a catalog
  number left of the hole; the copyright line ("℗ 1971 REPRISE RECORDS") curved along the
  bottom rim, upright to the reader. Side A is the songs whose middle falls in the first half
  of the album's running time. The catalog number is made up: the company's initials and four
  digits from the album's ID, so an album always gets the same one. Everything shrinks to fit,
  songs go to two columns when that fits better, and lines are condensed as a last resort.
  Pick a sample album, or change the title, artist or record company in the boxes at the top.
  Spotify gives the record company as the album's `label` and the copyright as `copyrights`
  (on full album objects).
- The tone arm turns on its hinge: 0° at rest, about 20° at the first groove, about 43° at the
  last. A lifted arm looks a little larger, with its shadow further away.
- "play 30 s demo" plays a side as the app will: the motor starts; the arm lifts, swings over
  the first groove, waits, and lowers. The needle-drop sound starts as it lowers, so its thump
  (0.4 s into the sound) comes as the needle lands, and its crackle follows. The needle tracks
  across the side in 30 seconds, rides the run-out while the needle-lift sound plays, lifts as
  that sound lifts, and swings home.
- "lift" / "lower" is pause and resume. Lift raises the needle exactly where it is and the side
  stops (the line at the top says "paused"); lower sets it down there and the side plays on.
  Move the lifted arm with the slider first and lowering plays from where it lands: a seek.
  There is no music in the page, so the line at the top stands in for it. Lowering has no sound
  effect yet.
- With the needle down, the slider moves the needle within the side; otherwise it moves the arm.
  "arm to rest" lifts the arm, swings it home and lowers it onto the rest.
- "change record" is pressing play on another album. The arm goes home and the platter stops;
  the record is lifted off and carried out to the left on the unloading sound's cues
  (`audio/record-unload-cover.wav`); the next sample album comes in from the left and is set
  down on the loading sound's clack (`audio/record-uncover-load.wav`); then the arm cues as in
  the demo. The line at the end of the controls shows when each stage finished, counted from
  the click, and when the music would start. "take record off" leaves an empty platter, so
  "change record" then shows the load alone.

Serve the repo folder and open http://127.0.0.1:8000/experiments/turntable-layers.html. No
sign-in needed. The needle sounds and their timings come from the app's `js/config.js`
(`sounds.needleDrop`, `sounds.needleLift`); the record-handling sounds' cues, the positions,
angles and arm timings are at the top of the page's style and script.

## cast-sender.html and cast-receiver.html: Vinyl on a TV

Can Vinyl itself run on a Chromecast, opened by a Cast button? Spotify gives no stream address to
send to a TV, and Chrome lets only a few sites cast their own tab from a button, so the TV would
have to run Spotify's player. Spotify does not list Chromecasts as supported. The test asks:

1. Does Spotify's player connect and play on a Chromecast?
2. Can two sounds play at once: two of ours, and one of ours with Spotify's music?
3. How smoothly does the TV turn a record?

`cast-sender.html` is the computer's page and `cast-receiver.html` the TV's. The computer hands the
TV Spotify's short-lived access token when the TV asks for it. Settings are in `cast-shared.js`.

### Running it

1. The TV's page must be on the web over https, because Spotify's player needs a secure page:

       https://wmodes.github.io/vinyl/experiments/cast-receiver.html

2. It is published in the [Google Cast console](https://cast.google.com/publish) as application
   8256DC05, so any Chromecast can open it. A Chromecast may need unplugging and plugging back in
   before it knows a newly published application. (An unpublished one opens only on Chromecasts in
   the console's device list. That list wants the Cast serial number, not the one in the TV's
   settings: cast the console's own tab to the TV to see it.)
3. Open https://wmodes.github.io/vinyl/experiments/cast-sender.html in Chrome, and work down the steps.
4. Try the music, the crackle and the needle drops in pairs, then press "Copy log".

### Results so far (Google TV Streamer, 2026-12-31)

- Spotify's player starts an album from our page within two seconds, if none of our sounds is open.
- The record turns at 53 frames a second.
- Opening the crackle silences the music, whether as an `<audio>` player or through `SoundEffects`
  (Web Audio). Spotify's player goes on saying "playing". Closing the crackle does not bring the music
  back at once; it was back by the time the next song loaded.
- With the crackle open first, the music does not start.
- Next: whether two of our own sounds interrupt each other, and whether another route to the speakers
  (`SOUND_ROUTE` in `cast-shared.js`) lets the crackle and the music play together.
