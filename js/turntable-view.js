/**
 * TurntableView: the Turntable panel, the deck seen from above with the record on it.
 *
 * Before any album the platter is empty. With an album on the turntable, its record sits on
 * the platter, pressed with the album's own label (LabelStock) and printed with its copy
 * (LabelPrinter, from a LabelCopy read for the album), and
 * the platter turns while the album is under way (PlatterMotor). The platter's rim turns with
 * it, its strobe dots streaking into rings as it comes up to speed (PlatterRim). The light's
 * reflection stays still while the record turns under it, shimmering a little, broken up by the
 * grooves (GrooveTexture). The tone arm (ToneArm) follows the album: cued over the first groove
 * while the album is set up; lowered and lifted as the turntable moves the needle (onNeedle),
 * which times its sounds to the arm; crossing the record at the album's pace while it plays; and
 * swung home when the needle comes up at the end. The album's pace comes from the player's
 * reports (Turntable.albumTime), counted on between them by the clock.
 *
 * The whole deck is drawn at the pictures' own size and scaled to fit the panel. While the
 * panel is hidden the platter keeps turning but nothing is drawn, and a label waits to be
 * printed until the panel shows (printing measures the text).
 *
 * A browser view: defines the global TurntableView. Needs the globals GrooveTexture and
 * Turntable.
 */
class TurntableView {
  /**
   * @param {object} options
   * @param {HTMLElement} options.container Where the deck goes; the deck fits inside it.
   * @param {object} options.art The pictures and where they sit: deckImage, recordImage,
   *   reflectionImage, armImage, recordAtPx, reflectionAtPx, armHingeAtPx, armHingeInImagePx,
   *   armLiftedGrowPercent, labelDiameterPx (see js/config.js).
   * @param {object} options.shimmer The reflection's shimmer: squeezePx, axisDeg, stepEveryDeg.
   * @param {object} options.grooves For GrooveTexture: radiiPx, spacingPx, darkestPercent, arcDeg.
   * @param {PlatterMotor} options.motor
   * @param {PlatterRim} options.rim The platter's rim, made from the deck picture.
   * @param {ToneArm} options.arm
   * @param {LabelStock} options.labelStock The blank labels; picks the album's.
   * @param {LabelPrinter} options.labelPrinter
   * @param {Turntable} options.turntable Whose album and status it shows.
   * @param {SpotifyPlaybackDevice} options.device Whose reports say how far the album has got.
   * @param {Function} options.readLabel Called with an Album; resolves to its LabelCopy.
   * @param {Function} options.makeCopy Called with an Album; its LabelCopy from what the album
   *   itself knows, printed until readLabel answers.
   * @param {Promise} options.fontsReady Resolves when the page's typefaces have loaded.
   * @param {Function} [options.requestFrame] requestAnimationFrame, injectable.
   * @param {Function} [options.now] The clock, in milliseconds (performance.now), injectable.
   */
  constructor({
    container, art, shimmer, grooves, motor, rim, arm, labelStock, labelPrinter, turntable, device, readLabel, makeCopy,
    fontsReady, requestFrame = (fn) => requestAnimationFrame(fn), now = () => performance.now(),
  }) {
    this.container = container;
    this.art = art;
    this.shimmer = shimmer;
    this.grooves = grooves;
    this.motor = motor;
    this.rim = rim;
    this.arm = arm;
    this.labelStock = labelStock;
    this.labelPrinter = labelPrinter;
    this.turntable = turntable;
    this.readLabel = readLabel;
    this.makeCopy = makeCopy;
    this.requestFrame = requestFrame;
    this.now = now;
    this.status = null;         // the turntable's status, as last shown
    this.heard = null;          // the player's last report on the album: {elapsedSeconds, totalSeconds, at, running}
    this.albumId = undefined;   // the album whose record is on the platter (null: none; unset until first shown)
    this.copyToPrint = null;    // a label's copy waiting for the panel to show
    this.labelToPrint = null;   // and the label it is printed on
    this.fontsLoaded = false;
    this.lastTime = null;
    this.build();
    fontsReady.then(() => { this.fontsLoaded = true; });
    turntable.onChange((status, album) => this.showStatus(status, album));
    turntable.onNeedle((move) => this.moveNeedle(move));
    device.onStateChange((state) => this.hearPlayer(state));
    this.showStatus(turntable.status(), turntable.album());
    this.requestFrame((time) => this.frame(time));
  }

  /** Make the deck's parts. Sizes come from the pictures once they have loaded. */
  build() {
    const doc = this.container.ownerDocument;
    const make = (tag, className, parent) => {
      const el = doc.createElement(tag);
      el.className = className;
      parent.appendChild(el);
      return el;
    };
    const picture = (src, className, parent) => {
      const img = make('img', className, parent);
      img.alt = '';
      img.src = src;
      return img;
    };
    const A = this.art;
    this.frameBox = make('div', 'tv-frame', this.container);
    this.stage = make('div', 'tv-stage', this.frameBox);
    this.deck = picture(A.deckImage, 'tv-deck', this.stage);
    // The rim: a copy that turns with the platter, and over it a streaked copy.
    this.rimTurning = make('canvas', 'tv-rim tv-rim-turning', this.stage);
    this.rimBlurred = make('canvas', 'tv-rim tv-rim-blurred', this.stage);
    this.rimTurning.style.transformOrigin = `${this.rim.centerPx[0]}px ${this.rim.centerPx[1]}px`;
    // The record and what rides on it travel together (they will be lifted on and off).
    this.disc = make('div', 'tv-disc', this.stage);
    this.record = make('div', 'tv-record', this.disc);
    const recordImage = picture(A.recordImage, 'tv-record-image', this.record);
    this.labelImage = make('img', 'tv-label-image', this.record);   // the album's label, once there is one
    this.labelImage.alt = '';
    this.labelSvg = this.record.appendChild(doc.createElementNS('http://www.w3.org/2000/svg', 'svg'));
    this.labelSvg.setAttribute('class', 'tv-label-print');
    this.reflection = picture(A.reflectionImage, 'tv-reflection', this.disc);
    this.grooveCanvas = make('canvas', 'tv-grooves', this.disc);
    this.armImage = picture(A.armImage, 'tv-arm', this.stage);

    this.record.style.left = `${A.recordAtPx[0]}px`;
    this.record.style.top = `${A.recordAtPx[1]}px`;
    this.grooveCanvas.style.left = `${A.recordAtPx[0]}px`;
    this.grooveCanvas.style.top = `${A.recordAtPx[1]}px`;
    this.reflection.style.left = `${A.reflectionAtPx[0]}px`;
    this.reflection.style.top = `${A.reflectionAtPx[1]}px`;
    this.armImage.style.left = `${A.armHingeAtPx[0] - A.armHingeInImagePx[0]}px`;
    this.armImage.style.top = `${A.armHingeAtPx[1] - A.armHingeInImagePx[1]}px`;
    this.armImage.style.transformOrigin = `${A.armHingeInImagePx[0]}px ${A.armHingeInImagePx[1]}px`;

    const whenLoaded = (img, fn) => (img.complete && img.naturalWidth ? fn() : img.addEventListener('load', fn, { once: true }));
    whenLoaded(this.deck, () => {
      this.fit();
      this.drawRim();
    });
    whenLoaded(recordImage, () => this.sizeRecord(recordImage.naturalWidth));
    new ResizeObserver(() => this.fit()).observe(this.container);
  }

  /**
   * Size the record's parts to the record picture, and draw its grooves.
   *
   * @param {number} size The record picture's width (it is square).
   */
  sizeRecord(size) {
    this.record.style.width = `${size}px`;
    this.record.style.height = `${size}px`;
    const half = size / 2;
    this.labelSvg.setAttribute('width', size);
    this.labelSvg.setAttribute('height', size);
    this.labelSvg.setAttribute('viewBox', `${-half} ${-half} ${size} ${size}`);   // spindle at 0, 0
    const diameter = this.art.labelDiameterPx;
    Object.assign(this.labelImage.style, {
      width: `${diameter}px`, height: `${diameter}px`, left: `${half - diameter / 2}px`, top: `${half - diameter / 2}px`,
    });
    this.grooveCanvas.width = size;
    this.grooveCanvas.height = size;
    GrooveTexture.draw(this.grooveCanvas.getContext('2d'), { ...this.grooves, centerPx: half });
  }

  /**
   * Make the rim's two copies from the deck picture. If the picture can't be read, the rim stays
   * as the picture has it, still, with a warning.
   */
  drawRim() {
    try {
      const width = this.deck.naturalWidth;
      const height = this.deck.naturalHeight;
      const work = this.container.ownerDocument.createElement('canvas');
      work.width = width;
      work.height = height;
      const context = work.getContext('2d');
      context.drawImage(this.deck, 0, 0);
      const { turning, blurred } = this.rim.render(context.getImageData(0, 0, width, height).data, width, height);
      for (const [canvas, pixels] of [[this.rimTurning, turning], [this.rimBlurred, blurred]]) {
        canvas.width = width;
        canvas.height = height;
        canvas.getContext('2d').putImageData(new ImageData(pixels, width, height), 0, 0);
      }
    } catch (err) {
      console.warn('TurntableView: the platter\'s rim could not be made from the deck picture; it will stay still.');
    }
  }

  /** Scale the deck to fit the container, keeping its shape. */
  fit() {
    const width = this.deck.naturalWidth;
    const height = this.deck.naturalHeight;
    const box = this.container.getBoundingClientRect();
    if (!width || !height || box.width === 0 || box.height === 0) {
      return;
    }
    const scale = Math.min(box.width / width, box.height / height);
    this.stage.style.width = `${width}px`;
    this.stage.style.height = `${height}px`;
    this.stage.style.transform = `scale(${scale})`;
    this.frameBox.style.width = `${width * scale}px`;
    this.frameBox.style.height = `${height * scale}px`;
  }

  /**
   * Show the turntable's album and status: the record on the platter or an empty platter, and
   * the motor on while the album is under way.
   *
   * @param {string} status A Turntable.STATUS.
   * @param {Album|null} album
   */
  showStatus(status, album) {
    const S = Turntable.STATUS;
    if (status === S.STARTING || status === S.PLAYING || status === S.PAUSED) {
      this.motor.switchOn();
    } else {
      this.motor.switchOff();
    }
    const id = album ? album.id : null;
    this.moveArm(this.status, status, id !== this.albumId);
    this.status = status;
    if (id === this.albumId) {
      return;
    }
    this.albumId = id;
    this.disc.classList.toggle('tv-empty', !album);
    if (album) {
      this.useCopy(this.makeCopy(album));
      this.readLabelFor(album);
    }
  }

  /**
   * Give the arm its order for a change of status: cue it while an album is set up; send it
   * home when the turntable gives up on one. (The needle's own moves come by moveNeedle.)
   *
   * @param {string|null} was The status before.
   * @param {string} status The status now.
   * @param {boolean} newAlbum Whether the album changed.
   */
  moveArm(was, status, newAlbum) {
    const S = Turntable.STATUS;
    if (status === S.STARTING && (was !== S.STARTING || newAlbum)) {
      this.heard = null;
      this.arm.cue();
    } else if (status === S.IDLE && was !== S.IDLE) {
      this.heard = null;
      this.arm.goHome();
    }
  }

  /**
   * Move the arm as the turntable moves the needle: lower it; lift it where it is for a pause,
   * or lift it and send it home once the album is over.
   *
   * @param {string} move A Turntable.NEEDLE.
   */
  moveNeedle(move) {
    const S = Turntable.STATUS;
    if (move === Turntable.NEEDLE.LOWERING) {
      this.arm.lower();
    } else if (move === Turntable.NEEDLE.LIFTING) {
      if (this.status === S.ENDED || this.status === S.IDLE) {
        this.heard = null;
        this.arm.goHome();
      } else {
        this.arm.lift();
      }
    }
  }

  /**
   * Note how far into the album a player report is, and when it came; frames count on from it.
   * Reports from other music are ignored.
   *
   * @param {object|null} state The SDK's playback state.
   */
  hearPlayer(state) {
    const time = this.turntable.albumTime(state);
    if (time) {
      this.heard = { ...time, at: this.now(), running: !state.paused };
    }
  }

  /**
   * How far through the album it is now: the last report, counted on by the clock while the
   * music runs.
   *
   * @returns {number|null} From 0 to 1; null before the player has reported on the album.
   */
  albumFraction() {
    const h = this.heard;
    if (!h || h.totalSeconds <= 0) {
      return null;
    }
    const since = h.running ? Math.max(0, (this.now() - h.at) / 1000) : 0;
    return Math.min(1, (h.elapsedSeconds + since) / h.totalSeconds);
  }

  /**
   * Read the album's full label and print it, unless another album has come on meanwhile. A
   * failure keeps the label printed from the album alone.
   *
   * @param {Album} album
   * @returns {Promise<void>}
   */
  async readLabelFor(album) {
    try {
      const copy = await this.readLabel(album);
      if (copy && album.id === this.albumId) {
        this.useCopy(copy);
      }
    } catch (err) {
      console.warn('TurntableView: the album\'s label could not be read; printing what is known.');
    }
  }

  /**
   * Put the copy's label on the record now, and print the copy on it once the panel shows.
   *
   * @param {LabelCopy} copy
   */
  useCopy(copy) {
    const label = this.labelStock.forCopy(copy);
    if (this.labelImage.getAttribute('src') !== label.image) {
      this.labelImage.src = label.image;
    }
    this.copyToPrint = copy;
    this.labelToPrint = label;
  }

  /**
   * One frame: turn the platter; while the panel shows, draw the record at its angle, the
   * reflection's shimmer, and any label waiting to be printed.
   *
   * @param {number} time The frame's time, in milliseconds.
   */
  frame(time) {
    const seconds = this.lastTime === null ? 0 : (time - this.lastTime) / 1000;
    this.lastTime = time;
    const angle = this.motor.turn(seconds);
    const rim = this.rim.frameAt(angle, this.motor.speedFraction(), this.motor.stoppingDistanceDeg());
    const fraction = this.status === Turntable.STATUS.PLAYING ? this.albumFraction() : null;
    if (fraction !== null) {
      this.arm.track(fraction);
    }
    const pose = this.arm.move(seconds);
    if (this.container.getClientRects().length > 0) {
      const grow = 1 + (pose.raised * this.art.armLiftedGrowPercent) / 100;
      this.armImage.style.transform = `rotate(${pose.angleDeg}deg) scale(${grow})`;
      this.armImage.style.setProperty('--arm-raised', String(pose.raised));
      this.rimTurning.style.transform = `rotate(${rim.turnDeg}deg)`;
      this.rimBlurred.style.opacity = String(rim.blur);
      if (this.copyToPrint && this.fontsLoaded) {
        this.labelPrinter.print(this.labelSvg, this.copyToPrint, this.labelToPrint);
        this.copyToPrint = null;
      }
      this.record.style.transform = `rotate(${angle}deg)`;
      this.grooveCanvas.style.transform = `rotate(${angle}deg)`;
      this.reflection.style.transform = this.shimmerAt(angle);
    }
    this.requestFrame((next) => this.frame(next));
  }

  /**
   * The reflection's shimmer at a record angle: squeezed across the line through its highlights
   * by none, half, all, then half of squeezePx, one step every stepEveryDeg of turn. One
   * transform, so the picture is resampled once.
   *
   * @param {number} angle
   * @returns {string} A CSS transform.
   */
  shimmerAt(angle) {
    const { squeezePx, axisDeg, stepEveryDeg } = this.shimmer;
    const steps = [0, 0.5, 1, 0.5];
    const step = steps[Math.floor(angle / stepEveryDeg) % steps.length];
    const size = this.reflection.naturalWidth || 1;
    const squeeze = 1 - (squeezePx * step) / size;
    return `rotate(${-axisDeg}deg) scaleY(${squeeze}) rotate(${axisDeg}deg)`;
  }
}
