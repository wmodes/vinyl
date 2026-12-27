# Vinyl

Want to listen to your favorite song on repeat? Too bad. Vinyl plays **whole albums
only**, the way records used to work, complete with crackle, scratches, and the needle dropping
onto the record and lifting off at the end. You sign in with your Spotify account, search for an
album, and it plays start to finish on a turntable on screen.

**Try it:** [modes.io/interactive/vinyl](https://modes.io/interactive/vinyl/)
or [wmodes.github.io/vinyl](https://wmodes.github.io/vinyl/).

## Signing in

Vinyl signs in with Spotify's *authorization code with PKCE* flow, entirely in the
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

The page itself is the Spotify player (Spotify's Web Playback SDK, which needs Spotify Premium).
Choosing an album drops the needle; the music starts as the needle lands, with crackle under it;
pause and resume stop and start it abruptly; skipping scratches the record. At the end of a side
the needle rides the run-out groove and lifts, and the record is turned over, or the album's next
record put on, and plays on. Spotify doesn't say where the sides end, so that is worked out from
the songs' lengths. After the last side the needle lifts and the arm goes home. Your own Spotify shuffle and repeat are set aside
for the album and put back after.

- `index.html`: forwards to `app.html`.
- `app.html`: the player (`js/app.js`, `VinylApp`, which builds and connects all the parts below);
  signed-out visitors sign in there (`SignInPanel`).
- `js/config.js`: every setting (sign-in, player, sound files and their cue times, messages), each
  checked when loaded.
- The record: `Turntable` (plays one album as records, side by side), `SideDivider` (divides
  its songs into sides), `AlbumSides` (which songs are on which side), `AlbumEndGuard` (stops at
  each side's end, before Spotify plays on), `MusicWatcher` (notices the music paused, started or
  moved from another device), `PlaybackSettingsKeeper` and `PlaybackSettings` (the listener's
  shuffle and repeat), `SoundEffects` (the needle, scratch and crackle sounds).
- Spotify: `SpotifyAuthenticator` (sign-in and tokens), `SignInGuard` (asks signed-out visitors to
  sign in), `SpotifyApiClient` (Web API requests), `SpotifyPlaybackDevice` (the page as a player).
- The page: `TurntableControls` (the control bar), `SearchBox`, `AlbumGrid`, `RecentsList`,
  `HomePanel` (the home page's shelf), `PanelSwitcher`, `ControlButtons`, built with `DomBuilder`;
  `DeckMover` puts the turntable beside the home page's card, small, or in the Turntable panel;
  `RecordKeeper` remembers recent albums, "Jump back in" (throwbacks) and play counts;
  `RecommendedAlbumsFinder` finds the "Recommended albums" row (`RecommenderClient` asks the album
  recommender, `AlbumMatcher` finds its picks on Spotify, `RecommendedAlbumsKeeper` keeps them, and
  `RecommendedAlbumsDealer` deals the row); when there is nothing to recommend,
  `OtherAlbumsFinder` and `OtherAlbumsDealer` choose the "Other albums" row instead; `BrowsePanel` shows
  past searches (kept by `SearchKeeper`) or a search's results; `Album` is one album.
- The Turntable panel: `TurntableView` draws the deck from above, with the album's record on
  the platter; `PlatterMotor` turns the platter, `PlatterRim` streaks its strobe dots as it
  spins, `GrooveTexture` draws the grooves, `ToneArm` moves the arm across the record as the
  side plays (its place from `AlbumTimeline`; its times, shared with `Turntable` so the needle
  sounds land with it, from `ArmTiming`), `RecordHand` takes records off the platter, puts
  them on and turns them over, `LabelStock` picks the album's blank label, and `LabelPrinter` prints the album's
  `LabelCopy` on it, with the songs of the side that is up (`SideDivider`) and the label's own way
  of saying which side that is (`SideMark`).
- `audio/`: the vinyl sound effects the app plays; `audio/sources/`: the original recordings they
  were made from, and unused ones. `img/`: the artwork the app uses: the interface icons and logo
  in `img/ui/` (their drawings are inline in `app.html`), the turntable's pictures in
  `img/turntable/`. `graphics/`: the design workarea (Illustrator and Photoshop files,
  working copies and sources); the app never loads from it, and what it uses is copied to `img/`.

Add `?debug` to the player's address (`app.html?debug`) for a log panel on the right: what the
turntable and the player do, the sounds, the buttons pressed, and any warnings and errors.

It is a static site: everything runs in the browser, except the recommendations, which come from a
small service of its own ([album-recommender/](album-recommender/README.md)). Without it, Vinyl
works as ever and shows "Other albums".

## Testing

    node --test 'tests/*.test.cjs'

runs the tests, one file per class (Node 22 or later; no dependencies). To try the app
locally, serve the folder on the loopback address and open http://127.0.0.1:8000/ :

    python3 -m http.server 8000 --bind 127.0.0.1

For recommendations too, run `node dev/album-recommender.mjs` beside it, with `recommenderAddress`
in `js/config.js` set to `http://127.0.0.1:8787/picks`.

Testbenches in `dev/`, built on the app's own settings and classes (served the same way):

- `dev/label-sheet.html`: one album printed on every blank label side by side, to check the
  labels' inks and the label layout settings. Choose the album, the side and the zoom from the menus.
- `dev/turntable-bench.html`: the app's own turntable and Turntable view with a pretend Spotify
  player, short pretend albums of one to four records, and the real sounds: play one, pause,
  resume, skip tracks, or skip to the end of the side, to watch and hear records flip and change,
  the tone arm and the needle. A line shows when each stage happened.

## Credits

Sound effects from [freesound.org](https://freesound.org) (the number in each source file name is
the freesound id; the originals are in `audio/sources/`):

- `needle-drop.wav`: needle drop by TransitKing (59286), with a slow fade-out.
- `needle-lift.wav`: record deck needle up by richwise (453180), with a slow fade-in.
- `needle-lift2.wav`: vinyl end crackle by lulyc (339450), moved 5.75 s later with silence so
  the lift comes about 6 s after the music, and cut once it has died away.
- `crackle.wav`: vinyl record crackle loop by owlstorm (371583), unchanged.
- `scratch2.wav` and `scratch3.wav`: record scratches; probably from jswonger (47924), whose
  original is not in the repo.
- `scratch4.wav`: record scratch 5 by musicvision31 (431780), silence cut from both ends,
  resampled from 96 kHz FLAC.
- `scratch5.wav`: vinyl record stop / lift needle 08 by trp (575239), its quiet tail cut.
- `record-unload-cover.wav` and `record-uncover-load.wav`: taking a record off the platter and
  sliding it into its sleeve, and out of its sleeve onto the platter; recorded by Wes Modes for
  Vinyl, at their recorded volume.
- `record-flip.wav`: turning a record over: the lifting-off and setting-down clacks from Wes Modes's
  recordings (`record-unload.wav` and `record-load.wav`), joined 1.6 s apart.
- Not used: record scratch by luffy (3536), vinyl record on/off by InspectorJ (427933),
  `needle-click-inspectorj.wav`, a 28 ms click cut from the InspectorJ recording, and
  `scratch1.wav`, a third scratch from the same set, taken out as too loud and long.

Check each sound's page for its licence; they were not re-checked when this repo was created.

## Where it is published

Served at <https://modes.io/interactive/vinyl/> from the
[modes.io interactive shelf](https://github.com/wmodes/interactive), pinned to a release tag.
It grew up in [webexperiments](https://github.com/wmodes/webexperiments) and moved to its own
repo in December 2026.

## License

MIT, see [LICENSE](LICENSE). The sound effects keep their own licences (see Credits).
