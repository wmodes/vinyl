# Spotify Vinyl

Want to listen to your favorite song on repeat? Too bad. Spotify Vinyl plays **whole albums
only**, the way records used to work, complete with crackle, scratches, and the needle dropping
onto the record and lifting off at the end. You sign in with your Spotify account, search for an
album, and it plays start to finish on a turntable on screen.

**Try it:** [modes.io/interactive/vinyl](https://modes.io/interactive/vinyl/)
or [wmodes.github.io/vinyl](https://wmodes.github.io/vinyl/).

## Known issue: sign-in is broken

Spotify Vinyl signs in with Spotify's *implicit grant* flow (`response_type=token`), which
Spotify switched off on 27 November 2025. Until the sign-in is rewritten to the
*authorization code with PKCE* flow, nobody can log in. The redirect URIs in `js/auth.js` and
`js/app.js` also still point at the old webexperiments address, and `index.html` loads a
`js/config.js` that does not exist. All of this is the next piece of work (see `CHANGELOG.md`).

Spotify keeps hobby apps in *development mode*, where only users added by email in the Spotify
developer dashboard can sign in, so even once fixed this is an invite-only toy.

## How it works

- `index.html`: the landing page and the Spotify sign-in button (`js/auth.js`).
- `app.html`: the player: album search, the turntable, and the Spotify embed player (`js/app.js`).
- `audio/`: the vinyl sound effects. `img/`: interface artwork. `graphics/`: design sources
  (Illustrator and Photoshop files, not used by the app).

It is a static site with no server: everything runs in the browser.

## Credits

Sound effects from [freesound.org](https://freesound.org) (the number in each file name is the
freesound id): record scratch by luffy (3536), vinyl record on/off by InspectorJ (427933),
record scratches by jswonger (47924), needle drop by TransitKing (59286). Check each sound's
page for its licence; they were not re-checked when this repo was created.

## Where it is published

Served at <https://modes.io/interactive/vinyl/> from the
[modes.io interactive shelf](https://github.com/wmodes/interactive), pinned to a release tag.
It grew up in [webexperiments](https://github.com/wmodes/webexperiments) and moved to its own
repo in December 2026.

## License

MIT, see [LICENSE](LICENSE). The sound effects keep their own licences (see Credits).
