# Changelog

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### To do
- Rewrite sign-in to Spotify's authorization code with PKCE flow (implicit grant was switched off on 2025-11-27).
- Point the redirect URIs at modes.io and github.io, and register them in the Spotify developer dashboard.
- Remove or add the missing `js/config.js`.

## [v1.0] - 2026-12-14

### Changed
- Moved out of webexperiments into its own repo, with its history.
- Share-card URLs (Open Graph, Twitter) point at modes.io/interactive/vinyl/.

### Added
- README, MIT LICENSE, this changelog, .gitignore.

### Known issues
- Spotify sign-in is broken (implicit grant removed by Spotify on 2025-11-27).

[v1.0]: https://github.com/wmodes/vinyl/releases/tag/v1.0
