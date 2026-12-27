/**
 * SoundEffects: the turntable's sounds (needle drop, needle lift, scratch, crackle, and the
 * records being taken off, put on and turned over).
 *
 * Each kind of sound is a list of variants from the settings; each play picks one at random.
 * A variant is the file plus its volume and any cue times the turntable times itself by (for
 * example, when the needle lands in the drop sound). Sounds play through the Web Audio API,
 * which loops the crackle without a gap.
 *
 * The crackle has two switches: the turntable asks for it (startCrackle / stopCrackle) and the
 * listener can turn it off (setCrackleEnabled). It plays only when both are on. It starts and
 * stops abruptly, as a needle does. The needle-drop recording carries on into crackle of its
 * own, so when the turntable stops the crackle (the needle leaves the record) a drop sound still
 * playing stops with it.
 *
 * All the sounds go through one master volume (setVolume), which follows the music's volume.
 * A variant may start partway into its file (playFromSeconds). Listeners hear each sound start
 * and stop (onSound), for the debug log.
 *
 * Usable in the browser as a plain script (defines the global SoundEffects) and in Node for
 * tests (module.exports). Needs the global ValueCheck.
 */
class SoundEffects {
  /** The kinds of sound, as named in the settings. */
  static KINDS = Object.freeze(['needleDrop', 'needleLift', 'scratch', 'crackle', 'recordUnload', 'recordLoad', 'recordFlip']);

  /**
   * @param {object} options
   * @param {object} options.sounds The checked sound settings: for each kind, a list of variants
   *   ({file, volumePercent, ...cues}).
   * @param {Function} options.AudioContextClass The browser's AudioContext, injectable for tests.
   * @param {number} [options.volume=1] The master volume, from 0 to 1.
   * @param {Function} [options.fetchFn] fetch(), injectable for tests.
   * @param {Function} [options.random] Math.random, injectable for tests.
   */
  constructor({ sounds, AudioContextClass, volume = 1, fetchFn = (...args) => globalThis.fetch(...args), random = Math.random }) {
    this.sounds = sounds;
    this.volume = ValueCheck.number(volume, { name: 'SoundEffects volume', min: 0, max: 1, fallback: 1 });
    this.master = null;         // the master volume's gain node, made with the audio context
    this.AudioContextClass = AudioContextClass;
    this.fetchFn = fetchFn;
    this.random = random;
    this.context = null;
    this.buffers = new Map();   // file -> decoded AudioBuffer
    this.crackleWanted = false;
    this.crackleEnabled = true;
    this.crackleSource = null;
    this.dropSource = null;     // the needle-drop sound while it plays, with its variant: {source, variant}
    this.soundListeners = [];
  }

  /**
   * Listen to sounds starting and stopping.
   *
   * @param {Function} listener Called with ('start' or 'stop', the sound's file).
   */
  onSound(listener) {
    this.soundListeners.push(listener);
  }

  /**
   * Tell the listeners about a sound.
   *
   * @param {string} action 'start' or 'stop'.
   * @param {string} file
   */
  report(action, file) {
    this.soundListeners.forEach((listener) => listener(action, file));
  }

  /**
   * Fetch and decode every sound file once. A file that fails is warned about and stays silent.
   *
   * @returns {Promise<void>}
   */
  async load() {
    const context = this.audioContext();
    const files = new Set();
    for (const kind of SoundEffects.KINDS) {
      (this.sounds[kind] || []).forEach((variant) => files.add(variant.file));
    }
    await Promise.all([...files].map(async (file) => {
      try {
        const response = await this.fetchFn(file);
        if (!response.ok) {
          throw new Error(`status ${response.status}`);
        }
        this.buffers.set(file, await context.decodeAudioData(await response.arrayBuffer()));
      } catch (err) {
        const why = err && err.message ? err.message : String(err);
        console.warn(`SoundEffects: ${file} could not be loaded (${why}); it will be silent.`);
      }
    }));
  }

  /**
   * Let the browser play sound. Call from a click: browsers keep audio off until one.
   */
  unlock() {
    const context = this.audioContext();
    if (context.state === 'suspended') {
      context.resume();
    }
  }

  /**
   * Pick a variant of a kind of sound, at random.
   *
   * @param {string} kind One of SoundEffects.KINDS.
   * @returns {object|null} The variant, or null when the kind has none.
   */
  choose(kind) {
    const variants = this.sounds[kind];
    if (!Array.isArray(variants) || variants.length === 0) {
      console.warn(`SoundEffects: no ${kind} sounds.`);
      return null;
    }
    return variants[Math.floor(this.random() * variants.length)];
  }

  /**
   * Play a variant once.
   *
   * @param {object|null} variant From choose().
   * @returns {boolean} Whether it started (false when null or its file did not load).
   */
  play(variant) {
    const source = this.start(variant, false);
    if (source !== null && this.isNeedleDrop(variant)) {
      const playing = { source, variant };
      this.dropSource = playing;
      source.onended = () => {
        if (this.dropSource === playing) {
          this.dropSource = null;
        }
      };
    }
    return source !== null;
  }

  /**
   * Whether a variant is one of the needle-drop sounds.
   *
   * @param {object} variant
   * @returns {boolean}
   */
  isNeedleDrop(variant) {
    const drops = this.sounds.needleDrop;
    return Array.isArray(drops) && drops.includes(variant);
  }

  /**
   * Set the master volume of all the sounds.
   *
   * @param {number} volume From 0 to 1.
   */
  setVolume(volume) {
    this.volume = ValueCheck.number(volume, { name: 'SoundEffects setVolume', min: 0, max: 1, fallback: this.volume });
    if (this.master !== null) {
      this.master.gain.value = this.volume;
    }
  }

  /** The turntable wants the crackle: it plays if the listener has it on. */
  startCrackle() {
    this.crackleWanted = true;
    this.syncCrackle();
  }

  /** The turntable stops the crackle: the loop, and the tail of a drop sound still playing. */
  stopCrackle() {
    this.crackleWanted = false;
    this.syncCrackle();
    if (this.dropSource !== null) {
      this.dropSource.source.stop();
      this.report('stop', this.dropSource.variant.file);
      this.dropSource = null;
    }
  }

  /**
   * The listener turns the crackle on or off.
   *
   * @param {boolean} enabled
   */
  setCrackleEnabled(enabled) {
    this.crackleEnabled = ValueCheck.boolean(enabled, {
      name: 'SoundEffects crackle enabled', fallback: true,
    });
    this.syncCrackle();
  }

  /** @returns {boolean} Whether the listener has the crackle on. */
  isCrackleEnabled() {
    return this.crackleEnabled;
  }

  /** Start or stop the crackle loop to match both switches. */
  syncCrackle() {
    const shouldPlay = this.crackleWanted && this.crackleEnabled;
    if (shouldPlay && this.crackleSource === null) {
      this.crackleSource = this.start(this.choose('crackle'), true);
    } else if (!shouldPlay && this.crackleSource !== null) {
      this.crackleSource.stop();
      this.crackleSource = null;
      this.report('stop', 'crackle');
    }
  }

  /**
   * Start a variant's sound at its volume.
   *
   * @param {object|null} variant
   * @param {boolean} loop Whether to loop it.
   * @returns {object|null} The playing source, or null when nothing started.
   */
  start(variant, loop) {
    if (variant === null) {
      return null;
    }
    const buffer = this.buffers.get(variant.file);
    if (!buffer) {
      return null;
    }
    const context = this.audioContext();
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.loop = loop;
    const gain = context.createGain();
    gain.gain.value = variant.volumePercent / 100;
    source.connect(gain);
    gain.connect(this.master);
    source.start(0, variant.playFromSeconds || 0);
    this.report('start', variant.file);
    return source;
  }

  /** @returns {object} The audio context, made on first use with the master volume. */
  audioContext() {
    if (this.context === null) {
      this.context = new this.AudioContextClass();
      this.master = this.context.createGain();
      this.master.gain.value = this.volume;
      this.master.connect(this.context.destination);
    }
    return this.context;
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = SoundEffects;
}
