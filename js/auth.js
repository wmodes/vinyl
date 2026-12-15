/**
 * The sign-in page (index.html): the "Log in with Spotify" button.
 *
 * Signing in uses SpotifyAuthenticator (js/spotify-authenticator.js) with the settings in
 * js/config.js. Spotify sends the visitor back to the player page (app.html), which finishes
 * the sign-in. A visitor who is already signed in goes straight to the player.
 */
$(document).ready(function () {
  const spotifyAuth = new SpotifyAuthenticator({
    clientId: VINYL_CONFIG.spotifyClientId,
    scopes: VINYL_CONFIG.spotifyScopes,
    redirectUri: SpotifyAuthenticator.pageUrl(VINYL_CONFIG.redirectPage, window.location.href),
    refreshMarginSeconds: VINYL_CONFIG.tokenRefreshMarginSeconds,
  });

  $('#login').show();
  $('#loggedin').hide();

  $('#login-button').on('click', function () {
    if (spotifyAuth.isSignedIn()) {
      window.location.assign(spotifyAuth.redirectUri);
    } else {
      spotifyAuth.beginLogin();
    }
  });
});
