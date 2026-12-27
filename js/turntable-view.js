/**
 * TurntableView: the Turntable panel, the deck seen from above with the record on it.
 *
 * Before any album the platter is empty. Records go on and come off as the turntable says
 * (onRecord), carried by a hand (RecordHand): raised, carried out past the panel's left edge,
 * and the next carried in and set down; or raised, turned over like a coin, and set down with its
 * other side up. A record is pressed with its album's own label
 * (LabelStock) and printed with its copy for the side that is up (LabelPrinter, from a LabelCopy read for the album while
 * the record is on its way). The platter turns from the arm's cue until it goes home
 * (PlatterMotor), so it has stopped before a record comes off. The platter's rim turns with
 * it, its strobe dots streaking into rings as it comes up to speed (PlatterRim). The light's
 * reflection stays still while the record turns under it, shimmering a little, broken up by the
 * grooves (GrooveTexture). The tone arm (ToneArm) moves as the turntable says (onNeedle), which
 * times its sounds to the arm: cued over the first groove, lowered, lifted, sent home; and while
 * the album plays it crosses the record once a side, at the side's pace, from the player's reports
 * (Turntable.sideTime) counted on between them by the clock.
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
   *   startStopButtonPx, armLiftedGrowPercent, recordLiftedGrowPercent, recordCarriedPastEdgePx,
   *   recordTurnEyeDistancePx, recordTurnAxisDeg, labelDiameterPx (see js/config.js).
   * @param {object} options.shimmer The reflection's shimmer: squeezePx, axisDeg, stepEveryDeg.
   * @param {object} options.grooves For GrooveTexture: radiiPx, spacingPx, darkestPercent, arcDeg.
   * @param {PlatterMotor} options.motor
   * @param {PlatterRim} options.rim The platter's rim, made from the deck picture.
   * @param {ToneArm} options.arm
   * @param {RecordHand} options.hand Takes records off the platter and puts them on.
   * @param {LabelStock} options.labelStock The blank labels; picks the album's.
   * @param {LabelPrinter} options.labelPrinter
   * @param {Turntable} options.turntable Whose records, arm and status it shows.
   * @param {SpotifyPlaybackDevice} options.device Whose reports say how far the album has got.
   * @param {Function} options.readLabel Called with an Album; resolves to its LabelCopy.
   * @param {Function} options.makeCopy Called with an Album; its LabelCopy from what the album
   *   itself knows, printed until readLabel answers.
   * @param {Promise} options.fontsReady Resolves when the page's typefaces have loaded.
   * @param {Function} [options.requestFrame] requestAnimationFrame, injectable.
   * @param {Function} [options.now] The clock, in milliseconds (performance.now), injectable.
   */
  constructor({
    container, art, shimmer, grooves, motor, rim, arm, hand, labelStock, labelPrinter, turntable, device, readLabel, makeCopy,
    fontsReady, requestFrame = (fn) => requestAnimationFrame(fn), now = () => performance.now(),
  }) {
    this.container = container;
    this.art = art;
    this.shimmer = shimmer;
    this.grooves = grooves;
    this.motor = motor;
    this.rim = rim;
    this.arm = arm;
    this.hand = hand;
    this.labelStock = labelStock;
    this.labelPrinter = labelPrinter;
    this.turntable = turntable;
    this.readLabel = readLabel;
    this.makeCopy = makeCopy;
    this.requestFrame = requestFrame;
    this.now = now;
    this.status = null;         // the turntable's status, as last shown
    this.heard = null;          // the player's last report on the side: {elapsedSeconds, totalSeconds, at, running}
    this.albumId = null;        // the album whose record is on the platter (or on its way on)
    this.side = 1;              // the side of the album that is up, whose label is printed
    this.turningTo = null;      // the side a record being turned over will have up; null once it shows
    this.nextAlbumId = null;    // the album on the turntable, whose label is read ahead
    this.nextCopy = null;       // its label's copy, for when its record goes on
    this.copyOn = null;         // the copy of the label on the record
    this.copyToPrint = null;    // a label's copy waiting for the panel to show
    this.labelToPrint = null;   // and the label it is printed on
    this.fontsLoaded = false;
    this.lastTime = null;
    this.build();
    fontsReady.then(() => { this.fontsLoaded = true; });
    turntable.onChange((status, album) => this.showStatus(status, album));
    turntable.onNeedle((move) => this.moveNeedle(move));
    turntable.onPlatter((move) => this.movePlatter(move));
    turntable.onRecord((move, detail) => this.moveRecord(move, detail));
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
    // Every blank label, loaded now and hidden, so a record comes into sight with its own label on:
    // a picture given a new address goes on showing the old one until the new one has loaded.
    this.labelImages = this.labelStock.labels.map((label) => {
      const image = picture(label.image, 'tv-label-image', this.record);
      image.decoding = 'sync';   // drawn in the same frame it is shown
      image.hidden = true;
      return image;
    });
    this.labelSvg = this.record.appendChild(doc.createElementNS('http://www.w3.org/2000/svg', 'svg'));
    this.labelSvg.setAttribute('class', 'tv-label-print');
    this.reflection = picture(A.reflectionImage, 'tv-reflection', this.disc);
    this.disc.classList.add('tv-empty');
    this.grooveCanvas = make('canvas', 'tv-grooves', this.disc);
    this.armImage = picture(A.armImage, 'tv-arm', this.stage);
    // The deck's Start/Stop button, over its place in the picture. Its press is its own: on the
    // home page, where a press on the small turntable opens the Turntable view, it does not.
    this.startStopButton = make('button', 'tv-start-stop', this.stage);
    this.startStopButton.type = 'button';
    this.startStopButton.title = 'Start/Stop';
    this.startStopButton.setAttribute('aria-label', 'Start/Stop');
    [this.startStopButton.style.left, this.startStopButton.style.top,
      this.startStopButton.style.width, this.startStopButton.style.height] = A.startStopButtonPx.map((px) => `${px}px`);
    this.startStopButton.addEventListener('click', (event) => {
      event.stopPropagation();
      this.turntable.startStop();
    });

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
    this.recordSize = size;
    this.record.style.width = `${size}px`;
    this.record.style.height = `${size}px`;
    const half = size / 2;
    this.disc.style.transformOrigin = `${this.art.recordAtPx[0] + half}px ${this.art.recordAtPx[1] + half}px`;   // the spindle
    this.labelSvg.setAttribute('width', size);
    this.labelSvg.setAttribute('height', size);
    this.labelSvg.setAttribute('viewBox', `${-half} ${-half} ${size} ${size}`);   // spindle at 0, 0
    const diameter = this.art.labelDiameterPx;
    this.labelImages.forEach((image) => Object.assign(image.style, {
      width: `${diameter}px`, height: `${diameter}px`, left: `${half - diameter / 2}px`, top: `${half - diameter / 2}px`,
    }));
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
   * Note the turntable's status (the arm tracks the album while it plays), and read ahead the
   * label of a newly chosen album, for when its record goes on.
   *
   * @param {string} status A Turntable.STATUS.
   * @param {Album|null} album
   */
  showStatus(status, album) {
    this.status = status;
    if (album && album.id !== this.nextAlbumId) {
      this.nextAlbumId = album.id;
      this.nextCopy = this.makeCopy(album);
      this.readLabelFor(album);
    }
  }

  /**
   * Move the arm as the turntable says. The platter turns from the cue until the arm goes home.
   *
   * @param {string} move A Turntable.NEEDLE.
   */
  moveNeedle(move) {
    const N = Turntable.NEEDLE;
    if (move === N.CUEING) {
      this.heard = null;
      this.motor.switchOn();
      this.arm.cue();
    } else if (move === N.LOWERING) {
      this.arm.lower();
    } else if (move === N.LOWERING_QUICKLY) {
      this.arm.lower({ quickly: true });
    } else if (move === N.LIFTING) {
      this.arm.lift();
    } else if (move === N.GOING_HOME) {
      this.heard = null;
      this.motor.switchOff();
      this.arm.goHome();
    }
  }

  /**
   * Start or stop the platter as the turntable says (its Start/Stop button).
   *
   * @param {string} move A Turntable.PLATTER.
   */
  movePlatter(move) {
    if (move === Turntable.PLATTER.STARTING) {
      this.motor.switchOn();
    } else if (move === Turntable.PLATTER.STOPPING) {
      this.motor.switchOff();
    }
  }

  /**
   * Move a record as the turntable says: carry it off out of sight, or bring the album's record
   * in, with its label, and set it down, or turn the one that is on over.
   *
   * @param {string} move A Turntable.RECORD.
   * @param {{album?: Album, side?: number, seconds: number}} detail
   */
  moveRecord(move, detail) {
    if (move === Turntable.RECORD.TAKEN_OFF) {
      this.albumId = null;
      this.turningTo = null;
      this.hand.takeOff(detail.seconds, this.outOfSightPx());
    } else if (move === Turntable.RECORD.PUT_ON) {
      const { album } = detail;
      this.albumId = album.id;
      this.side = detail.side;
      this.turningTo = null;
      this.useCopy(album.id === this.nextAlbumId && this.nextCopy ? this.nextCopy : this.makeCopy(album));
      this.disc.classList.remove('tv-empty');
      this.hand.putOn(detail.seconds, this.outOfSightPx());
    } else if (move === Turntable.RECORD.TURNED_OVER) {
      this.turningTo = detail.side;
      this.hand.turnOver(detail.seconds);
    }
  }

  /**
   * How far left a raised record must be carried to be out of sight: its right edge, and its
   * shadow, past the panel's left edge.
   *
   * @returns {number} In the deck picture's pixels, from the platter (negative: left).
   */
  outOfSightPx() {
    const A = this.art;
    const radius = (this.recordSize || 0) / 2;
    const grow = 1 + A.recordLiftedGrowPercent / 100;
    const stage = this.stage.getBoundingClientRect();
    const scale = this.deck.naturalWidth > 0 && stage.width > 0 ? stage.width / this.deck.naturalWidth : 1;
    const stageFromPanelPx = (stage.left - this.container.getBoundingClientRect().left) / scale;
    return -(A.recordAtPx[0] + radius + radius * grow + stageFromPanelPx + A.recordCarriedPastEdgePx);
  }

  /**
   * Note how far into the side a player report is, and when it came; frames count on from it.
   * Reports from other music are ignored.
   *
   * @param {object|null} state The SDK's playback state.
   */
  hearPlayer(state) {
    const time = this.turntable.sideTime(state);
    if (time) {
      this.heard = { ...time, at: this.now(), running: !state.paused };
    } else if (!state && this.heard) {   // the music has gone to another device: the arm waits here
      this.heard = { ...this.heard, elapsedSeconds: this.sideFraction() * this.heard.totalSeconds, running: false };
    }
  }

  /**
   * How far through the side it is now: the last report, counted on by the clock while the
   * music runs.
   *
   * @returns {number|null} From 0 to 1; null before the player has reported on the side.
   */
  sideFraction() {
    const h = this.heard;
    if (!h || h.totalSeconds <= 0) {
      return null;
    }
    const since = h.running ? Math.max(0, (this.now() - h.at) / 1000) : 0;
    return Math.min(1, (h.elapsedSeconds + since) / h.totalSeconds);
  }

  /**
   * Read the album's full label: kept for when its record goes on, and printed at once if it is
   * on already. A failure keeps the label from what the album alone knows.
   *
   * @param {Album} album
   * @returns {Promise<void>}
   */
  async readLabelFor(album) {
    try {
      const copy = await this.readLabel(album);
      if (copy && album.id === this.nextAlbumId) {
        this.nextCopy = copy;
      }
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
    this.labelImages.forEach((image, i) => { image.hidden = this.labelStock.labels[i] !== label; });
    this.copyOn = copy;
    this.copyToPrint = copy;
    this.labelToPrint = label;
  }

  /**
   * Show the other side of a record being turned over, once it is past edge-on.
   *
   * @param {number} turnedDeg How far over it is; 0 once it is all the way over.
   */
  showOtherSide(turnedDeg) {
    if (this.turningTo !== null && (turnedDeg >= 90 || !this.hand.isMoving())) {
      this.side = this.turningTo;
      this.turningTo = null;
      this.useCopy(this.copyOn);
    }
  }

  /**
   * A record's turn, as drawn: turned as two hands turn it, the far edge coming up and over toward
   * whoever stands at the deck (the bottom of the picture), about a line recordTurnAxisDeg off
   * straight across. Past edge-on it is the other side that is seen, coming round from
   * edge-on to flat.
   *
   * @param {number} turnedDeg From 0 to 180.
   * @returns {string} A CSS transform; none for a record that is flat.
   */
  turnAt(turnedDeg) {
    if (turnedDeg === 0) {
      return '';
    }
    const seenDeg = turnedDeg < 90 ? turnedDeg : turnedDeg - 180;
    const axis = (this.art.recordTurnAxisDeg * Math.PI) / 180;
    return ` perspective(${this.art.recordTurnEyeDistancePx}px) rotate3d(${Math.cos(axis)}, ${Math.sin(axis)}, 0, ${-seenDeg}deg)`;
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
    const fraction = this.status === Turntable.STATUS.PLAYING ? this.sideFraction() : null;
    if (fraction !== null) {
      this.arm.track(fraction);
    }
    const pose = this.arm.move(seconds);
    const carried = this.hand.move(seconds);
    this.showOtherSide(carried.turnedDeg);
    if (this.container.getClientRects().length > 0) {
      const lifted = 1 + (carried.raised * this.art.recordLiftedGrowPercent) / 100;
      this.disc.style.transform = `translateX(${carried.xPx}px) scale(${lifted})${this.turnAt(carried.turnedDeg)}`;
      this.disc.style.setProperty('--record-raised', String(carried.raised));
      this.disc.classList.toggle('tv-disc-raised', carried.raised > 0);
      this.frameBox.classList.toggle('tv-frame-open', this.hand.isMoving());   // the record may leave the deck
      const grow = 1 + (pose.raised * this.art.armLiftedGrowPercent) / 100;
      this.armImage.style.transform = `rotate(${pose.angleDeg}deg) scale(${grow})`;
      this.armImage.style.setProperty('--arm-raised', String(pose.raised));
      this.rimTurning.style.transform = `rotate(${rim.turnDeg}deg)`;
      this.rimBlurred.style.opacity = String(rim.blur);
      if (this.copyToPrint && this.fontsLoaded) {
        this.labelPrinter.print(this.labelSvg, this.copyToPrint, this.labelToPrint, this.side);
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
