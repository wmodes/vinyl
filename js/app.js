/**
 * VinylApp: the player page's entry point. Reads the settings, builds every part, and connects
 * them; the parts themselves never read the settings.
 *
 * The parts: sign-in (SignInGuard), the Web API (SpotifyApiClient), this page as a Spotify
 * player (SpotifyPlaybackDevice), the record itself (Turntable, with AlbumEndGuard,
 * PlaybackSettingsKeeper, SoundEffects, and the ArmTiming it shares with the tone arm), the
 * listening history (RecordKeeper) and past searches (SearchKeeper), and the views (SearchBox,
 * AlbumGrid, RecentsList, HomePanel, BrowsePanel, PanelSwitcher, ControlButtons,
 * TurntableControls, and TurntableView with its PlatterMotor, PlatterRim, ToneArm, RecordHand,
 * LabelStock and LabelPrinter), with OtherAlbumsFinder finding the home page's "Other albums" and
 * RecommendedAlbumsFinder its "Recommended albums".
 *
 * A browser script: defines the global VinylApp and starts it once the page has loaded.
 */
class VinylApp {
  /**
   * @param {object} options
   * @param {Readonly<object>} options.config The checked settings (VINYL_CONFIG).
   * @param {Window} options.win The browser window.
   */
  constructor({ config, win }) {
    this.config = config;
    this.win = win;
  }

  /**
   * Build the parts, connect them, and start. A listener who is not signed in sees the sign-in
   * box, and nothing is asked of Spotify.
   *
   * @returns {Promise<void>}
   */
  async start() {
    this.startDebugLog();
    this.buildServices();
    this.buildTurntable();
    this.buildViews();
    this.listenForProblems();
    this.logToDebugLog();
    this.showShelf();   // the greeting, signed in or not (the stylesheet hides the rest when not)
    if (!(await this.signIn.start())) {
      return;
    }
    this.sounds.load();
    this.turntable.onChange(() => this.showShelf());
    this.home.fadeGreetingAfter(this.config.greetingFadeAfterMinutes * 60 * 1000);
    this.showShelf();
    this.showSuggestions('deal');
    this.recents.show(this.records.recents());
    this.browse.showSaved(this.searches.searches());
  }

  /**
   * Start the debug log first, so it catches everything after, when the page address asks for
   * it (the debugLogUrlParameter setting).
   */
  startDebugLog() {
    const { config, win } = this;
    this.debugLog = null;
    if (!DebugLog.isWanted(win.location.search, config.debugLogUrlParameter)) {
      return;
    }
    this.debugLog = new DebugLog({ container: win.document.body, maxLines: config.debugLogMaxLines });
    this.debugLog.copyConsole(win.console);
    this.debugLog.catchPageErrors(win);
    this.debugLog.add('Debug log on.');
  }

  /** Send the turntable's and the player's reports to the debug log, when it is on. */
  logToDebugLog() {
    const log = this.debugLog;
    if (log === null) {
      return;
    }
    this.turntable.onChange((status, album) => log.add(`Turntable: ${status}${album ? ` (${album.name})` : ''}`));
    this.turntable.onProblem((problem) => log.add(`Turntable problem: ${problem}`, 'warn'));
    this.device.onError((kind, message) => log.add(`Player error: ${kind} ${message}`, 'error'));
    this.sounds.onSound((action, file) => log.add(`Sound ${action}: ${file}`));
    this.device.onStateChange((state) => {
      if (!state || !state.track_window || !state.track_window.current_track) {
        log.add('Player state: nothing playing here');
        return;
      }
      const track = state.track_window.current_track;
      const time = (ms) => TurntableControls.formatTime(ms);
      log.add(`Player state: ${state.paused ? 'paused' : 'playing'} "${track.name}" ${time(state.position)}/${time(state.duration)}`);
    });
  }

  /** Sign-in, the Web API, and the listening history. */
  buildServices() {
    const { config, win } = this;
    this.auth = new SpotifyAuthenticator({
      clientId: config.spotifyClientId,
      scopes: config.spotifyScopes,
      redirectUri: SpotifyAuthenticator.pageUrl(config.redirectPage, win.location.href),
      refreshMarginSeconds: config.tokenRefreshMarginSeconds,
    });
    this.signIn = new SignInGuard({
      auth: this.auth,
      onSignInNeeded: () => this.askToSignIn(),
      redirectPage: config.redirectPage,
      location: win.location,
      history: win.history,
    });
    this.api = new SpotifyApiClient({
      getAccessToken: () => this.auth.getAccessToken(),
      onSignedOut: () => this.signIn.askToSignIn(),
    });
    this.searches = new SearchKeeper({
      storage: win.localStorage,
      count: config.savedSearchCount,
    });
    this.records = new RecordKeeper({
      storage: win.localStorage,
      recentCount: config.recentAlbumsCount,
      throwbackCount: config.throwbackAlbumsCount,
    });
    this.otherAlbumsFinder = new OtherAlbumsFinder({
      api: this.api,
      records: this.records,
      count: config.otherAlbumsCount,
      albumsPerArtist: config.artistAlbumsLookedAtCount,
    });
    this.recommendedFinder = new RecommendedAlbumsFinder({
      recommender: new RecommenderClient({
        address: config.recommenderAddress,
        timeoutSeconds: config.recommenderTimeoutSeconds,
      }),
      api: this.api,
      records: this.records,
      keeper: new RecommendedAlbumsKeeper({
        storage: win.localStorage,
        keptDays: config.recommendedKeptDays,
        keptCount: config.recommendedFromCount,
      }),
      count: config.recommendedAlbumsCount,
      fromCount: config.recommendedFromCount,
      resultsLookedAt: config.recommendedResultsLookedAtCount,
      titleMatchPercent: config.recommendedTitleMatchPercent,
    });
    this.suggestionsRequest = 0;   // the latest search for albums to suggest; older answers are dropped
    this.panelShowing = 'home';    // the page opens on the home page
  }

  /** The Spotify player, the sounds, and the turntable that plays the record. */
  buildTurntable() {
    const { config, win } = this;
    this.device = new SpotifyPlaybackDevice({
      // The SDK loads after this script; its player class is looked up when the player is made.
      PlayerClass: function SdkPlayer(options) { return new win.Spotify.Player(options); },
      name: config.playerName,
      volume: config.startVolumePercent / 100,
      getAccessToken: () => this.auth.getAccessToken(),
      readyTimeoutMs: config.playerReadyTimeoutSeconds * 1000,
    });
    this.sounds = new SoundEffects({
      sounds: config.sounds,
      AudioContextClass: win.AudioContext,
      volume: config.startVolumePercent / 100,
    });
    const settingsKeeper = new PlaybackSettingsKeeper({
      api: this.api,
      device: this.device,
      albumOrder: PlaybackSettings.ALBUM_ORDER,
      confirmTimeoutMs: config.settingsConfirmSeconds * 1000,
    });
    const guard = new AlbumEndGuard({
      leadMs: config.albumEndLeadMilliseconds,
      pause: () => this.device.pause(),
      onEnd: (reason, trackUris) => this.turntable.albumEnded(reason, trackUris),
    });
    this.device.onStateChange((state) => guard.update(state));
    const watcher = new MusicWatcher({
      pauseSettleMs: Math.round(config.outsidePauseWaitSeconds * 1000),
      resumeSettleMs: Math.round(config.outsideResumeWaitSeconds * 1000),
      onChange: (playing) => this.turntable.musicChanged(playing),
    });
    this.device.onStateChange((state) => watcher.update(state));
    // The tone arm's times, shared by the turntable (which times the needle sounds by them) and
    // the arm in the view (which moves by them).
    this.armTiming = new ArmTiming({
      liftSeconds: config.armLiftSeconds,
      lowerSeconds: config.armLowerSeconds,
      quickLowerSeconds: config.armQuickLowerSeconds,
      swingSeconds: config.armSwingSeconds,
      hoverSeconds: config.armHoverSeconds,
    });
    // Where an album's sides end, shared by the turntable (which plays them) and the label printer.
    this.sideDivider = new SideDivider({ longestAverageMinutes: config.longestAverageSideMinutes });
    this.turntable = new Turntable({
      device: this.device,
      api: this.api,
      guard,
      watcher,
      settingsKeeper,
      sounds: this.sounds,
      armTiming: this.armTiming,
      divider: this.sideDivider,
      platterSpinUpSeconds: config.platterSpinUpSeconds,
      needleDropDelayMs: Math.round(config.needleDropDelaySeconds * 1000),
      settingsWaitMs: config.settingsConfirmSeconds * 1000,
      scratchOnNext: config.scratchOnNext,
      scratchOnPrevious: config.scratchOnPrevious,
    });
  }

  /** The page's views, each given only what it shows and what it calls. */
  buildViews() {
    const { config, win } = this;
    const doc = win.document;
    doc.documentElement.style.setProperty('--shelf-albums-across', String(config.shelfAlbumsAcross));
    const pick = (album) => this.playAlbum(album);
    // An album chosen in Browse is played, and the home page shows it on the turntable.
    const pickInBrowse = (album) => {
      this.playAlbum(album);
      this.panels.show('home');
    };
    this.browse = new BrowsePanel({
      saved: doc.getElementById('saved-searches'),
      savedRows: doc.getElementById('saved-search-rows'),
      hint: doc.querySelector('.saved-searches-hint'),
      results: doc.getElementById('results'),
      resultsGrid: new AlbumGrid({ container: doc.getElementById('results-list'), onPick: pickInBrowse }),
      makeGrid: (container) => new AlbumGrid({ container, onPick: pickInBrowse }),
      albumsPerRow: config.savedSearchAlbumsShown,
    });
    doc.querySelector('.saved-searches-hint').textContent = config.messages.noSavedSearches;
    this.recents = new RecentsList({ container: doc.getElementById('recent-list'), onPick: pick });
    const signInBox = doc.getElementById('sign-in');
    this.signInPanel = new SignInPanel({
      page: doc.body,
      box: signInBox,
      title: signInBox.querySelector('.sign-in-title'),
      text: signInBox.querySelector('.sign-in-text'),
      button: signInBox.querySelector('.sign-in-button'),
      words: { title: config.messages.signInTitle, text: config.messages.signInText, button: config.messages.signInButton },
      onSignIn: () => this.auth.beginLogin(),
    });
    const card = doc.getElementById('shelf-turntable');
    const coverColors = new CoverColorPicker({
      readColor: (image) => win.ColorThief.getColorSync(image).hsl(),
      lightnessMinPercent: config.coverColorLightnessMinPercent,
      lightnessMaxPercent: config.coverColorLightnessMaxPercent,
      saturationMinPercent: config.coverColorSaturationMinPercent,
      plainColor: config.coverColorPlain,
    });
    this.home = new HomePanel({
      greeting: doc.querySelector('.greeting-title'),
      greetingBox: doc.getElementById('greeting'),
      turntableCard: {
        section: card,
        label: card.querySelector('.turntable-card-label'),
        card: card.querySelector('.turntable-card'),
        cover: card.querySelector('.turntable-card-cover'),
        name: card.querySelector('.turntable-card-name'),
        artist: card.querySelector('.turntable-card-artist'),
        year: card.querySelector('.turntable-card-year'),
        spotify: card.querySelector('.turntable-card-spotify'),
        spotifyWords: card.querySelector('.turntable-card-spotify-words'),
      },
      spotifyAlbumAddress: config.spotifyAlbumAddress,
      recents: doc.getElementById('recents-row'),
      recentsGrid: new AlbumGrid({ container: doc.getElementById('recents-row-list'), onPick: pick }),
      jumpBackIn: doc.getElementById('throwbacks'),
      jumpBackInGrid: new AlbumGrid({ container: doc.getElementById('throwback-list'), onPick: pick, showYear: false }),
      recommended: doc.getElementById('recommended-albums'),
      recommendedGrid: new AlbumGrid({ container: doc.getElementById('recommended-albums-list'), onPick: pick }),
      otherAlbums: doc.getElementById('other-albums'),
      otherAlbumsGrid: new AlbumGrid({ container: doc.getElementById('other-albums-list'), onPick: pick }),
      welcome: doc.getElementById('welcome'),
      welcomeCloser: doc.querySelector('.welcome-dismiss'),
      coverColors,
      titleSizeStepsChars: config.turntableTitleSizeStepsChars,
      storage: win.localStorage,
      greetings: config.greetings,
      labels: {
        onTheTurntable: config.messages.onTheTurntable,
        lastOnTheTurntable: config.messages.lastOnTheTurntable,
        listenOnSpotify: config.messages.listenOnSpotify,
        playOnSpotify: config.messages.playOnSpotify,
      },
      onPick: pick,
    });
    this.panels = new PanelSwitcher({
      buttons: doc.querySelectorAll('.panel-button'),
      panels: {
        home: doc.getElementById('home-panel'),
        albums: doc.getElementById('results-panel'),
        turntable: doc.getElementById('turntable-panel'),
      },
      onShow: (name) => this.panelShown(name),
      // Changing panels animates the turntable between its places, where the browser can.
      transition: (change) => {
        if (!doc.startViewTransition) {
          change();
          return;
        }
        // A change made before the last one's animation ends skips that animation, whose ready
        // promise then fails; the change itself is still made, so that is not a problem.
        doc.startViewTransition(change).ready.catch(() => {});
      },
    });
    this.searchBox = new SearchBox({
      input: doc.querySelector('.search-field'),
      search: (query) => this.searchAlbums(query),
      onResults: (albums, query) => this.showResults(albums, query),
      onFocusChange: (focused) => this.controlButtons.showSearching(focused),
    });
    this.controlButtons = new ControlButtons({
      searchButton: doc.querySelector('.control-button[data-ctr="search"]'),
      crackleButton: doc.querySelector('.control-button[data-ctr="crackle"]'),
      searchBox: this.searchBox,
      sounds: this.sounds,
    });
    this.controls = new TurntableControls({
      container: doc.getElementById('player-panel'),
      turntable: this.turntable,
      device: this.device,
      refreshMs: config.progressRefreshMilliseconds,
      startVolumePercent: config.startVolumePercent,
      showNextTrackButton: config.showNextTrackButton,
      showPreviousTrackButton: config.showPreviousTrackButton,
      onPress: (button) => {
        if (this.debugLog) {
          this.debugLog.add(`Pressed: ${button}`);
        }
      },
    });
    this.buildTurntableView();
    this.deckMover = new DeckMover({
      deck: doc.getElementById('turntable'),
      homeSpot: doc.getElementById('shelf-deck'),
      turntablePanel: doc.getElementById('turntable-panel'),
      onSpotPicked: () => this.panels.show('turntable'),
    });
    this.deckMover.show('home');   // the page opens on Home
  }

  /** The Turntable panel: the deck, with the album's record and its printed label. */
  buildTurntableView() {
    const { config: c, win } = this;
    this.turntableView = new TurntableView({
      container: win.document.getElementById('turntable'),
      art: {
        deckImage: c.turntableDeckImage,
        recordImage: c.turntableRecordImage,
        reflectionImage: c.turntableReflectionImage,
        armImage: c.turntableArmImage,
        recordAtPx: c.turntableRecordAtPx,
        reflectionAtPx: c.turntableReflectionAtPx,
        armHingeAtPx: c.turntableArmHingeAtPx,
        armHingeInImagePx: c.turntableArmHingeInImagePx,
        startStopButtonPx: c.turntableStartStopButtonPx,
        armLiftedGrowPercent: c.armLiftedGrowPercent,
        recordLiftedGrowPercent: c.recordLiftedGrowPercent,
        recordCarriedPastEdgePx: c.recordCarriedPastEdgePx,
        recordTurnEyeDistancePx: c.recordTurnEyeDistancePx,
        recordTurnAxisDeg: c.recordTurnAxisDeg,
        labelDiameterPx: c.labelDiameterPx,
      },
      shimmer: { squeezePx: c.reflectionSqueezePx, axisDeg: c.reflectionSqueezeAxisDeg, stepEveryDeg: c.reflectionStepEveryDeg },
      grooves: { radiiPx: c.grooveRadiiPx, spacingPx: c.grooveSpacingPx, darkestPercent: c.grooveDarkestPercent, arcDeg: c.grooveArcDeg },
      motor: new PlatterMotor({ rpm: c.platterRpm, spinUpSeconds: c.platterSpinUpSeconds, spinDownSeconds: c.platterSpinDownSeconds }),
      rim: new PlatterRim({
        centerPx: c.platterRimCenterPx,
        radiiPx: c.platterRimRadiiPx,
        blurDeg: c.rimBlurDeg,
        blurSpeedPercent: c.rimBlurSpeedPercent,
        featherPx: c.rimFeatherPx,
        samplesPerTurn: c.rimSamplesPerTurn,
        strobe: {
          rowRadiiPx: c.strobeRowRadiiPx,
          centerDeg: c.strobeCenterDeg,
          rowDots: c.strobeRowDots,
          frozenDots: c.strobeFrozenDots,
          streakDots: c.strobeStreakDots,
        },
      }),
      arm: new ToneArm({ firstGrooveDeg: c.armFirstGrooveDeg, lastGrooveDeg: c.armLastGrooveDeg, timing: this.armTiming }),
      hand: new RecordHand({ liftSeconds: c.recordHandLiftSeconds }),
      labelStock: new LabelStock({ labels: c.turntableLabels }),
      labelPrinter: new LabelPrinter({
        layout: {
          font: c.labelFont,
          printRadiusPx: c.labelPrintRadiusPx,
          lineHeightEm: c.labelLineHeightEm,
          capHeightEm: c.labelCapHeightEm,
          companyZonePx: c.labelCompanyZonePx,
          companySizesPx: c.labelCompanySizesPx,
          detailsZonePx: c.labelDetailsZonePx,
          titleSizePx: c.labelTitleSizePx,
          artistSizePx: c.labelArtistSizePx,
          songSizePx: c.labelSongSizePx,
          smallestPercent: c.labelSmallestPercent,
          columnGapPx: c.labelColumnGapPx,
          catalogAtPx: c.labelCatalogAtPx,
          catalogSizePx: c.labelCatalogSizePx,
          copyrightZonePx: c.labelCopyrightZonePx,
          copyrightSizesPx: c.labelCopyrightSizesPx,
        },
        divider: this.sideDivider,
      }),
      turntable: this.turntable,
      device: this.device,
      readLabel: async (album) => LabelCopy.fromSpotify(await this.api.getAlbum(album.id), album),
      makeCopy: (album) => LabelCopy.fromSpotify(null, album),
      fontsReady: win.document.fonts.ready,
    });
  }

  /** Show the turntable's and the player's problems in the control bar. */
  listenForProblems() {
    const { messages } = this.config;
    this.turntable.onProblem((problem) => this.controls.showMessage(messages[problem] || ''));
    const byKind = {
      account_error: messages.premiumRequired,
      initialization_error: messages.browserUnsupported,
      playback_error: messages.playbackError,
      autoplay_failed: messages.clickToPlay,
    };
    this.device.onError((kind) => {
      if (kind === 'authentication_error') {
        // The stored sign-in lacks a permission the player needs: sign in again.
        this.signIn.signOutAndAskToSignIn();
      } else if (byKind[kind]) {
        this.controls.showMessage(byKind[kind]);
      }
    });
  }

  /**
   * Play an album: it goes to the top of the recents. The turntable is started first, while the
   * click that picked the album still counts, so the browser lets it play.
   *
   * @param {Album} album
   */
  playAlbum(album) {
    if (this.debugLog) {
      this.debugLog.add(`Chose album: ${album.name}`);
    }
    this.turntable.playAlbum(album);
    this.records.add(album);
    this.recents.show(this.records.recents());
    this.showShelf();
    this.showSuggestions(this.panelShowing === 'home' ? 'refill' : 'deal');
  }

  /**
   * Show the home page's shelf: the album on the turntable (or the last one played) and "Jump
   * back in". Cheap; runs whenever the turntable changes.
   */
  showShelf() {
    const onTurntable = this.turntable.album();
    const recents = this.records.recents();
    this.home.show({
      album: onTurntable || recents[0] || null,
      onTurntable: Boolean(onTurntable),
      recents,
      jumpBackIn: this.records.jumpBackIn(this.config.jumpBackInAlbumCount),
      hasHistory: recents.length > 0,
    });
  }

  /**
   * Show albums to try, when the page opens and after each album played: "Recommended albums",
   * or, only when there is nothing to recommend, "Other albums".
   *
   * @param {'deal'|'refill'} how For "Other albums": a fresh deal, or (when an album is played on
   *   the home page, where the row is in sight) only the albums since played swapped out, in place.
   * @returns {Promise<void>}
   */
  async showSuggestions(how) {
    this.suggestionsRequest += 1;
    const request = this.suggestionsRequest;
    const recommended = await this.recommendedFinder.find();
    let others = [];
    if (recommended.length === 0 && request === this.suggestionsRequest) {
      others = await (how === 'deal' ? this.otherAlbumsFinder.deal() : this.otherAlbumsFinder.refill());
    }
    if (request === this.suggestionsRequest) {
      this.home.showRecommended(recommended);
      this.home.showOtherAlbums(others);
    }
  }

  /** Show the sign-in box on the home page, in place of everything that needs a sign-in. */
  askToSignIn() {
    this.signInPanel.show();
    this.panels.show('home');
  }

  /**
   * Search Spotify's albums.
   *
   * @param {string} query
   * @returns {Promise<Album[]>}
   */
  async searchAlbums(query) {
    const items = await this.api.searchAlbums(query, this.config.searchResultLimit,
      this.config.searchResultsLookedAtCount);
    return items.map((item) => Album.fromSpotify(item)).filter(Boolean);
  }

  /**
   * Show a search's results on the Browse panel, and keep the search for later visits.
   *
   * @param {Album[]} albums
   * @param {string} query The words searched for.
   */
  showResults(albums, query) {
    if (this.debugLog) {
      // How many, not what was searched for; a failed request has its own line already.
      this.debugLog.add(`Search: ${albums.length} album${albums.length === 1 ? '' : 's'} found`);
    }
    this.searches.add(query, albums);
    this.browse.showResults(albums);
    this.panels.show('albums');
  }

  /**
   * A panel was shown: the Browse panel before the visit's first search puts the cursor in the
   * search field.
   *
   * @param {string} name
   */
  panelShown(name) {
    this.deckMover.show(name);
    if (name === 'albums' && !this.browse.hasResults()) {
      this.searchBox.focus();
    }
    this.panelShowing = name;
  }
}

// The SDK calls this when it has loaded; the player is made later, on the first album chosen.
window.onSpotifyWebPlaybackSDKReady = () => {};

const vinylApp = new VinylApp({ config: VINYL_CONFIG, win: window });
vinylApp.start();
