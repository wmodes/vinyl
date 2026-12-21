# Changelog

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Added
- `experiments/playback-sdk.html`: a standalone test page for the Spotify Web Playback SDK (does it
  connect on the Personal tier, can it play an album in order and stop at its end, how precise is
  its position). It turns shuffle and repeat off for the album and puts the listener's own back after.
- Player classes for the coming switch from the Spotify embed to the Web Playback SDK (not yet used
  by the app): `SpotifyPlaybackDevice` (the page as a Spotify player), `SpotifyApiClient` (the Web API
  requests the player needs), `AlbumEndGuard` (stops at the album's end, before Spotify's Autoplay),
  `PlaybackSettings` and `PlaybackSettingsKeeper` (set the listener's shuffle and repeat aside for an
  album and put them back, confirmed), and `ValueCheck` (the shared check for values handed to a class).

### Changed
- `audio/` holds only the sounds the app plays, with plain names; the original recordings (and
  Audition's peak files) moved to `audio/sources/`.
- New needle lift: richwise's "record deck needle up" (453180) with a slow fade-in. The old
  `needle-lift.wav` was a 28 ms click from the InspectorJ on/off recording; it is kept in
  `audio/sources/` as `needle-click-inspectorj.wav`.

### Fixed
- The crackle exists again: `audio/crackle.wav` (owlstorm's crackle loop, 371583). The app asked for
  `audio/crackle.wav`, which had never been committed, so no crackle played.

### Tests
- One test file per new class (74 tests). Mutation run: 51 one-line mutations, all killed except four
  equivalent mutants: dropping `reply.ok` in `getAlbumTrackUris` and `getPlaybackState` (a failed reply
  always has no data), the empty-text check in `parseJson` (`JSON.parse('')` throws and is caught the
  same way), and the null check in `PlaybackSettingsKeeper.remember` (saving null over nothing leaves
  nothing saved).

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

[v1.1]: https://github.com/wmodes/vinyl/releases/tag/v1.1
[v1.0]: https://github.com/wmodes/vinyl/releases/tag/v1.0
