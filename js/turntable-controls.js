/**
 * TurntableControls: the control bar along the bottom of the page.
 *
 * Shows the album on the turntable (cover, track, album and artist), how far the track has
 * played (a line, not a slider: a turntable has no seek), a pause/resume button, previous- and
 * next-track buttons (each can be turned off in the settings), the volume of the music and the
 * sounds, and a line for messages. It reads the turntable's status and the player's
 * state, and sends the buttons to the turntable.
 *
 * It shows only the album's own tracks: a stray track Spotify slips in is never named. Next is
 * greyed out on the album's last track.
 *
 * Usable in the browser as a plain script (defines the global TurntableControls) and in Node
 * for tests of formatTime() (module.exports). Needs the globals DomBuilder and Turntable.
 */
class TurntableControls {
  /** The buttons' icons (SVG paths in a 24 by 24 box). */
  static ICONS = Object.freeze({
    play: 'M7.05 3.606l13.49 7.788a.7.7 0 010 1.212L7.05 20.394A.7.7 0 016 19.788V4.212a.7.7 0 011.05-.606z',
    pause: 'M5.7 3a.7.7 0 0 0-.7.7v16.6a.7.7 0 0 0 .7.7h2.6a.7.7 0 0 0 .7-.7V3.7a.7.7 0 0 0-.7-.7H5.7zm10 0a.7.7 0 0 0-.7.7v16.6a.7.7 0 0 0 .7.7h2.6a.7.7 0 0 0 .7-.7V3.7a.7.7 0 0 0-.7-.7h-2.6z',
    previous: 'M6.3 3a.7.7 0 0 1 .7.7v6.805l11.95-6.899a.7.7 0 0 1 1.05.606v15.576a.7.7 0 0 1-1.05.606L7 13.495V20.3a.7.7 0 0 1-.7.7H4.7a.7.7 0 0 1-.7-.7V3.7a.7.7 0 0 1 .7-.7h1.6z',
    next: 'M17.7 3a.7.7 0 0 0-.7.7v6.805L5.05 3.606A.7.7 0 0 0 4 4.212v15.576a.7.7 0 0 0 1.05.606L17 13.495V20.3a.7.7 0 0 0 .7.7h1.6a.7.7 0 0 0 .7-.7V3.7a.7.7 0 0 0-.7-.7h-1.6z',
  });

  /**
   * @param {object} options
   * @param {HTMLElement} options.container Where the bar goes.
   * @param {Turntable} options.turntable
   * @param {SpotifyPlaybackDevice} options.device For the track and its progress.
   * @param {number} options.refreshMs How often the progress line moves.
   * @param {number} options.startVolumePercent Where the volume starts, from 0 to 100.
   * @param {boolean} [options.showNextTrackButton=true] Whether there is a next-track button.
   * @param {boolean} [options.showPreviousTrackButton=true] Whether there is a previous-track
   *   button.
   * @param {Function} [options.onPress] Called with a button's name ('pause', 'resume',
   *   'previous', 'next') when it is pressed; for the debug log.
   * @param {Function} [options.repeat] setInterval, injectable for tests.
   */
  constructor({
    container, turntable, device, refreshMs, startVolumePercent,
    showNextTrackButton = true, showPreviousTrackButton = true,
    onPress = () => {},
    repeat = (fn, ms) => setInterval(fn, ms),
  }) {
    this.container = container;
    this.turntable = turntable;
    this.device = device;
    this.onPress = onPress;
    this.lastAlbumState = null;   // the latest player state on the album, for the Next button
    this.build(startVolumePercent, showPreviousTrackButton, showNextTrackButton);
    turntable.onChange((status, album) => this.showStatus(status, album));
    device.onStateChange((state) => this.showTrack(state));
    repeat(() => this.refreshProgress(), refreshMs);
    this.showStatus(turntable.status(), turntable.album());
  }

  /**
   * Make the bar's parts and wire its buttons.
   *
   * @param {number} startVolumePercent
   * @param {boolean} showPrevious Whether to make the previous-track button.
   * @param {boolean} showNext Whether to make the next-track button.
   */
  build(startVolumePercent, showPrevious, showNext) {
    const el = DomBuilder.element;
    this.cover = document.createElement('img');
    this.cover.className = 'tc-cover';
    this.cover.alt = '';
    this.track = el('div', 'tc-track');
    this.artistLine = el('div', 'tc-artist');
    this.albumLine = el('div', 'tc-album');
    const info = el('div', 'tc-info');
    info.append(this.track, this.artistLine, this.albumLine);

    this.pauseButton = DomBuilder.button('tc-pause', 'Pause', TurntableControls.ICONS.pause);
    this.pauseButton.addEventListener('click', () => this.togglePause());
    const buttons = el('div', 'tc-buttons');
    // Skip buttons that are turned off are not made (null).
    this.previousButton = null;
    this.nextButton = null;
    if (showPrevious) {
      this.previousButton = DomBuilder.button('tc-skip', 'Previous track', TurntableControls.ICONS.previous);
      this.previousButton.addEventListener('click', () => {
        this.onPress('previous');
        this.turntable.previousTrack();
      });
      buttons.append(this.previousButton);
    }
    buttons.append(this.pauseButton);
    if (showNext) {
      this.nextButton = DomBuilder.button('tc-skip', 'Next track', TurntableControls.ICONS.next);
      this.nextButton.addEventListener('click', () => {
        this.onPress('next');
        this.turntable.nextTrack();
      });
      buttons.append(this.nextButton);
    }

    this.progressFill = el('div', 'tc-progress-fill');
    const bar = el('div', 'tc-progress-bar');
    bar.append(this.progressFill);
    this.elapsed = el('span', 'tc-time', '');
    this.length = el('span', 'tc-time', '');
    const progress = el('div', 'tc-progress');
    progress.append(this.elapsed, bar, this.length);

    const middle = el('div', 'tc-middle');
    middle.append(buttons, progress);

    this.volume = document.createElement('input');
    this.volume.type = 'range';
    this.volume.className = 'tc-volume';
    this.volume.min = '0';
    this.volume.max = '100';
    this.volume.value = String(startVolumePercent);
    this.volume.title = 'Volume';
    this.volume.setAttribute('aria-label', 'Volume');
    this.volume.addEventListener('input', () => this.changeVolume());

    this.message = el('div', 'tc-message', '');
    const left = el('div', 'tc-now-playing');
    left.append(this.cover, info);
    const right = el('div', 'tc-right');
    right.append(this.volume);

    const root = el('div', 'turntable-controls');
    root.append(left, middle, right, this.message);
    this.container.replaceChildren(root);
  }

  /**
   * Show the turntable's status: which buttons work, and the album.
   *
   * @param {string} status A Turntable.STATUS.
   * @param {Album|null} album
   */
  showStatus(status, album) {
    const S = Turntable.STATUS;
    const playing = status === S.PLAYING;
    this.pauseButton.disabled = !(playing || status === S.PAUSED);
    if (status === S.STARTING || !album) {
      this.lastAlbumState = null;
    }
    this.showSkipButtons();
    const pauseLabel = playing || status !== S.PAUSED ? 'Pause' : 'Resume';
    this.pauseButton.title = pauseLabel;
    this.pauseButton.setAttribute('aria-label', pauseLabel);
    DomBuilder.setIcon(this.pauseButton, pauseLabel === 'Pause' ? TurntableControls.ICONS.pause : TurntableControls.ICONS.play);
    if (playing) {
      this.showMessage('');
    }
    this.cover.src = album && album.imageUrl ? album.imageUrl : '';
    this.cover.style.visibility = album && album.imageUrl ? 'visible' : 'hidden';
    this.albumLine.textContent = album ? album.name : '';
    if (status === S.STARTING) {
      const first = this.turntable.firstTrack();
      this.track.textContent = first.name;
      this.artistLine.textContent = first.artist;
      this.showProgress(0, 0);
    } else if (!album) {
      this.track.textContent = '';
      this.artistLine.textContent = '';
      this.showProgress(0, 0);
    }
  }

  /**
   * Show the track from a player state; a track not on the album is not shown.
   *
   * @param {object|null} state
   */
  showTrack(state) {
    if (!this.turntable.isAlbumTrack(state)) {
      return;
    }
    this.lastAlbumState = state;
    if (this.turntable.status() !== Turntable.STATUS.STARTING) {
      this.track.textContent = state.track_window.current_track.name;
      this.artistLine.textContent = SpotifyApiClient.artistNames(state.track_window.current_track.artists);
    }
    this.showProgress(state.position, state.duration);
    this.showSkipButtons();
  }

  /**
   * Which skip buttons work: both while the record plays, except Next on the last track.
   */
  showSkipButtons() {
    const playing = this.turntable.status() === Turntable.STATUS.PLAYING;
    if (this.previousButton) {
      this.previousButton.disabled = !playing;
    }
    if (this.nextButton) {
      this.nextButton.disabled = !playing || !this.turntable.canSkipForward(this.lastAlbumState);
    }
  }

  /**
   * Move the progress line, while the record plays.
   *
   * @returns {Promise<void>}
   */
  async refreshProgress() {
    if (this.turntable.status() !== Turntable.STATUS.PLAYING) {
      return;
    }
    const state = await this.device.currentState();
    if (this.turntable.isAlbumTrack(state)) {
      this.showProgress(state.position, state.duration);
    }
  }

  /**
   * Show how far the track has played.
   *
   * @param {number} positionMs
   * @param {number} durationMs
   */
  showProgress(positionMs, durationMs) {
    const fraction = durationMs > 0 ? Math.min(1, Math.max(0, positionMs / durationMs)) : 0;
    this.progressFill.style.width = `${(fraction * 100).toFixed(2)}%`;
    this.elapsed.textContent = durationMs > 0 ? TurntableControls.formatTime(positionMs) : '';
    this.length.textContent = durationMs > 0 ? TurntableControls.formatTime(durationMs) : '';
  }

  /** Pause or resume. */
  togglePause() {
    if (this.turntable.status() === Turntable.STATUS.PLAYING) {
      this.onPress('pause');
      this.turntable.pause();
    } else {
      this.onPress('resume');
      this.turntable.resume();
    }
  }

  /** Send the volume to the turntable, for the music and the sounds. */
  changeVolume() {
    this.turntable.setVolume(Number(this.volume.value) / 100);
  }

  /**
   * Show a message in the bar; empty text clears it.
   *
   * @param {string} text
   */
  showMessage(text) {
    this.message.textContent = text;
    this.message.style.display = text ? '' : 'none';
  }

  /**
   * Milliseconds as m:ss.
   *
   * @param {number} ms
   * @returns {string}
   */
  static formatTime(ms) {
    const totalSeconds = Math.max(0, Math.floor(ms / 1000));
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = String(totalSeconds % 60).padStart(2, '0');
    return `${minutes}:${seconds}`;
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = TurntableControls;
}
