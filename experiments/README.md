# Experiments

Standalone test pages, kept as snapshots. They load the app's real `js/config.js` and
`js/spotify-authenticator.js`, but nothing in the app loads them.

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
