# Album recommender

Vinyl's helper: a small web service that takes an album and its artist, asks Claude Haiku, and
gives back three albums to try. Vinyl's page can't ask Haiku itself, because the API key would be
in plain sight. It is told nothing about who is listening, and its logs never name an album.

    POST /picks   {"album": "Closing Time", "artist": "Tom Waits"}
              ->  {"picks": [{"kind": "first", "album": "...", "artist": "..."}, ...]}

- `config.mjs`: every setting, each explained: the prompt, the model, how long answers are kept,
  the limits, and whose pages may ask.
- `main.mjs` starts it, `build-server.mjs` puts the parts together: `RecommenderServer` (the web
  requests), `AlbumRecommender` (a kept answer, or else a new one), `HaikuAsker` (asks the model),
  `PicksReader` (checks the answer), `AnswerKeeper` (keeps answers in `answers.json`), and
  `UseLimiter` (each visitor's hourly limit, and everyone's daily one).

## The API key

It goes in `.env` in this folder, which is never committed:

    cp .env.example .env && chmod 600 .env     # then put the key in it

Make the key at <https://platform.claude.com>, for this service alone, with a spending limit.

## Trying it on your own computer

    node dev/album-recommender.mjs             # from the repo's root: no key, uses your Claude sign-in
    npm install && npm start                   # from this folder: the real thing, with the key

## On web1

It runs from its own clone, `/home/debian/vinyl`, which no website shows. The copy of Vinyl that
modes.io serves is a different one. Node 18 or later.

    git clone https://github.com/wmodes/vinyl.git /home/debian/vinyl
    cd /home/debian/vinyl/album-recommender && npm ci --omit=dev

Then put the key in `.env`, and set up the two files in `setupfiles/` as each one's first lines say:
`album-recommender.service` is linked into systemd, and `album-recommender.caddy` is imported by the
modes.io site's Caddy file, which gives it its address, `https://modes.io/vinyl-recommender/picks`.
Don't move or delete the clone while that import is there: Caddy needs the file to load any site.

To update it: `git pull --ff-only`, `npm ci --omit=dev`, and restart the service.
