# Spotify Vinyl

Want to listen to your favorite song on repeat? Too bad. Spotify Vinyl plays **whole albums
only**, the way records used to work, complete with crackle, scratches, and the needle dropping
onto the record and lifting off at the end. You sign in with your Spotify account, search for an
album, and it plays start to finish on a turntable on screen.

**Try it:** [modes.io/interactive/vinyl](https://modes.io/interactive/vinyl/)
or [wmodes.github.io/vinyl](https://wmodes.github.io/vinyl/).

## Signing in

Spotify Vinyl signs in with Spotify's *authorization code with PKCE* flow, entirely in the
browser: there is no server and no client secret. You stay signed in between visits; Spotify
ends a sign-in after six months, and the app then asks you to sign in again.

Spotify keeps hobby apps on its *Personal* tier: only the app's owner (who needs Spotify
Premium) and up to five other people added under **User Management** in the Spotify developer
dashboard can sign in. So this is an invite-only toy.

### Setting up the Spotify app

The client ID in `js/config.js` belongs to an app in the Spotify developer dashboard
(developer.spotify.com/dashboard). That app's **Redirect URIs** must list, exactly:

    http://127.0.0.1:8000/app.html
    https://modes.io/interactive/vinyl/app.html
    https://wmodes.github.io/vinyl/app.html

The app works out its redirect address from where it is served, so a new place to serve it
only needs its `.../app.html` address added there. Spotify does not accept `localhost`; use
`127.0.0.1`.

## How it works

- `index.html`: the landing page and the Spotify sign-in button (`js/auth.js`).
- `app.html`: the player: album search, the turntable, and the Spotify embed player (`js/app.js`).
- `js/config.js`: the settings (client ID, scopes, page names, token refresh timing, search size),
  each checked when loaded.
- `js/spotify-authenticator.js`: `SpotifyAuthenticator`, the sign-in and token keeper both pages use.
- `audio/`: the vinyl sound effects the app plays; `audio/sources/`: the original recordings they
  were made from, and unused ones. `img/`: interface artwork. `graphics/`: design sources
  (Illustrator and Photoshop files, not used by the app).

It is a static site with no server: everything runs in the browser.

## Testing

    node --test 'tests/*.test.cjs'

runs the tests, one file per class (Node 22 or later; no dependencies). To try the app
locally, serve the folder on the loopback address and open http://127.0.0.1:8000/ :

    python3 -m http.server 8000 --bind 127.0.0.1

## Credits

Sound effects from [freesound.org](https://freesound.org) (the number in each source file name is
the freesound id; the originals are in `audio/sources/`):

- `needle-drop.wav`: needle drop by TransitKing (59286), with a slow fade-out.
- `needle-lift.wav`: record deck needle up by richwise (453180), with a slow fade-in.
- `crackle.wav`: vinyl record crackle loop by owlstorm (371583), unchanged.
- `scratch1.wav` to `scratch3.wav`: record scratches; probably from jswonger (47924), whose
  original is not in the repo.
- Not used: record scratch by luffy (3536), vinyl record on/off by InspectorJ (427933), and
  `needle-click-inspectorj.wav`, a 28 ms click cut from the InspectorJ recording.

Check each sound's page for its licence; they were not re-checked when this repo was created.

## Where it is published

Served at <https://modes.io/interactive/vinyl/> from the
[modes.io interactive shelf](https://github.com/wmodes/interactive), pinned to a release tag.
It grew up in [webexperiments](https://github.com/wmodes/webexperiments) and moved to its own
repo in December 2026.

## License

MIT, see [LICENSE](LICENSE). The sound effects keep their own licences (see Credits).
