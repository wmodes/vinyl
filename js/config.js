/**
 * Spotify Vinyl settings.
 *
 * Every value that changes how the app talks to Spotify lives here, so it can be changed without
 * touching the code. Loaded by index.html and app.html before any other script of ours.
 * Each setting is checked once, below: a missing or bad value falls back to its default and
 * logs a warning naming the setting.
 */
const VINYL_SETTINGS = {
  // The Spotify app's client ID, from the Spotify developer dashboard. It is public by design:
  // the PKCE sign-in needs no client secret.
  spotifyClientId: '62e26ff66a004595899e6895ea4baca4',

  // Permissions the app asks for when you sign in (space-separated Spotify scopes).
  // Fewer scopes ask less of the visitor; search and album playback need none beyond sign-in.
  spotifyScopes: 'user-read-private user-read-email',

  // The page Spotify sends you back to after sign-in, relative to the app's folder. The full
  // address (for example https://modes.io/interactive/vinyl/app.html) must be registered as a
  // redirect URI in the Spotify developer dashboard, exactly.
  redirectPage: 'app.html',

  // The page with the "Log in with Spotify" button; the app sends you here when you are not signed in.
  loginPage: 'index.html',

  // Refresh the access token this many seconds before it expires. Higher refreshes earlier
  // (safer for slow networks); lower uses each token longer. From 0 to 600.
  tokenRefreshMarginSeconds: 60,

  // How many albums one search returns, from 1 to 10. Spotify's maximum is 10 (since
  // February 2026); lower values show fewer results.
  searchResultLimit: 10,
};

/**
 * Check the settings and return a frozen copy with every bad value replaced by its default.
 *
 * @param {object} settings The raw settings above.
 * @returns {Readonly<object>} The checked settings.
 */
function checkVinylSettings(settings) {
  const defaults = {
    spotifyClientId: '62e26ff66a004595899e6895ea4baca4',
    spotifyScopes: 'user-read-private user-read-email',
    redirectPage: 'app.html',
    loginPage: 'index.html',
    tokenRefreshMarginSeconds: 60,
    searchResultLimit: 10,
  };
  const isText = (v) => typeof v === 'string' && v.trim() !== '';
  const isWholeIn = (lo, hi) => (v) => Number.isInteger(v) && v >= lo && v <= hi;
  const rules = {
    spotifyClientId: isText,
    spotifyScopes: (v) => typeof v === 'string',
    redirectPage: isText,
    loginPage: isText,
    tokenRefreshMarginSeconds: isWholeIn(0, 600),
    searchResultLimit: isWholeIn(1, 10),
  };
  const checked = {};
  for (const [key, isValid] of Object.entries(rules)) {
    if (isValid(settings[key])) {
      checked[key] = settings[key];
    } else {
      console.warn(`Vinyl setting ${key} is missing or invalid; using the default.`);
      checked[key] = defaults[key];
    }
  }
  return Object.freeze(checked);
}

const VINYL_CONFIG = checkVinylSettings(VINYL_SETTINGS);
