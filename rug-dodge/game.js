/* Rug Dodge v2 — rebuilt via the DeepSeek -> GPT -> DeepSeek pipeline.
 * Part 1: config, Play.fun SDK guards, audio. Part 2: scene + gameplay.
 * Part 3: QA handle + boot. All game code was written by model API calls.
 */

// Rug Dodge — Part 1 of 3: configuration, SDK guards, audio, and helpers.

const GAME_WIDTH = 480;
const GAME_HEIGHT = 800;
const LANE_X = [120, 240, 360];
const LOCAL_BEST_KEY = 'rugDodgeBestScore';
const GAME_CONFIG = { gameId: 'YOUR_GAME_ID', apiKey: 'YOUR_API_KEY' };

let ogpReady = false;
let ogpInstance = null;

function ogpInit() {
  if (typeof OpenGameSDK === 'undefined' || GAME_CONFIG.gameId === 'YOUR_GAME_ID') {
    return;
  }

  try {
    ogpInstance = new OpenGameSDK({
      ui: { usePointsWidget: true, theme: 'dark' },
      logLevel: 'warn'
    });

    try {
      ogpInstance.on('OnReady', function () {
        ogpReady = true;
      });
    } catch (error) {
      // SDK event registration is optional if unavailable.
    }

    ogpInstance.init({ gameId: GAME_CONFIG.gameId });
  } catch (error) {
    ogpInstance = null;
    ogpReady = false;
  }
}

function ogpAddPoints(n) {
  if (
    GAME_CONFIG.gameId === 'YOUR_GAME_ID' ||
    !ogpInstance ||
    !ogpReady
  ) {
    return;
  }

  try {
    if (typeof ogpInstance.addPoints === 'function') {
      ogpInstance.addPoints(n);
    }
  } catch (error) {
    // Scoring must remain playable if the SDK call fails.
  }
}

function ogpEndGame() {
  if (
    GAME_CONFIG.gameId === 'YOUR_GAME_ID' ||
    !ogpInstance ||
    !ogpReady
  ) {
    return;
  }

  try {
    if (typeof ogpInstance.endGame === 'function') {
      ogpInstance.endGame();
    }
  } catch (error) {
    // Game-over rendering must never depend on the SDK.
  }
}

const AudioSys = {
  _context: null,
  _master: null,
  _musicTimer: null,
  _musicStep: 0,
  _muted: false,

  init() {
    if (this._context) return;

    try {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return;

      this._context = new AudioContextClass();
      this._master = this._context.createGain();
      this._master.gain.value = this._muted ? 0 : 0.22;
      this._master.connect(this._context.destination);
    } catch (error) {
      this._context = null;
      this._master = null;
    }
  },

  resume() {
    this.init();
    if (!this._context) return;

    try {
      if (this._context.state === 'suspended') {
        const result = this._context.resume();
        if (result && typeof result.catch === 'function') result.catch(function () {});
      }
    } catch (error) {
      // WebAudio may be unavailable or blocked by browser policy.
    }
  },

  setMuted(value) {
    this._muted = Boolean(value);
    this.init();

    if (!this._context || !this._master) return;

    try {
      const now = this._context.currentTime;
      this._master.gain.cancelScheduledValues(now);
      this._master.gain.setValueAtTime(this._muted ? 0 : 0.22, now);
    } catch (error) {
      // Muting remains recorded even if the audio graph is unavailable.
    }
  },

  toggleMute() {
    this.setMuted(!this._muted);
    this.resume();
    return this._muted;
  },

  isMuted() {
    return this._muted;
  },

  playMusic() {
    this.init();
    if (!this._context || this._musicTimer) return;

    this.resume();
    this._musicStep = 0;

    const notes = [55, 82.41, 110, 82.41, 65.41, 98, 130.81, 98];
    const playStep = () => {
      if (!this._context || !this._master || this._muted) return;

      try {
        const now = this._context.currentTime;
        const frequency = notes[this._musicStep % notes.length];

        const bass = this._context.createOscillator();
        const bassGain = this._context.createGain();
        bass.type = 'triangle';
        bass.frequency.setValueAtTime(frequency, now);
        bassGain.gain.setValueAtTime(0.0001, now);
        bassGain.gain.exponentialRampToValueAtTime(0.14, now + 0.025);
        bassGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
        bass.connect(bassGain);
        bassGain.connect(this._master);
        bass.start(now);
        bass.stop(now + 0.3);

        if (this._musicStep % 2 === 0) {
          const arp = this._context.createOscillator();
          const arpGain = this._context.createGain();
          arp.type = 'sine';
          arp.frequency.setValueAtTime(frequency * 4, now);
          arpGain.gain.setValueAtTime(0.0001, now);
          arpGain.gain.exponentialRampToValueAtTime(0.055, now + 0.015);
          arpGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
          arp.connect(arpGain);
          arpGain.connect(this._master);
          arp.start(now);
          arp.stop(now + 0.18);
        }

        this._musicStep += 1;
      } catch (error) {
        // Ignore synthesis errors and keep the game running.
      }
    };

    playStep();
    this._musicTimer = window.setInterval(playStep, 300);
  },

  stopMusic() {
    if (this._musicTimer !== null) {
      try {
        window.clearInterval(this._musicTimer);
      } catch (error) {
        // Nothing to stop.
      }
      this._musicTimer = null;
    }
  },

  playCoin() {
    this._playTone([880, 1320], 0.18, 'sine', 0.2);
  },

  playSwitch() {
    this._playTone([420, 620], 0.09, 'triangle', 0.12);
  },

  playHit() {
    this._playNoise(0.2, 0.28, 180);
    this._playTone([190, 95], 0.24, 'sawtooth', 0.16);
  },

  playShieldBreak() {
    this._playTone([1000, 700, 420], 0.3, 'triangle', 0.2);
    this._playNoise(0.12, 0.12, 2400);
  },

  playMoon() {
    this._playTone([523.25, 659.25, 783.99, 1046.5], 0.38, 'sine', 0.17);
  },

  playGameOver() {
    this._playTone([392, 311.13, 233.08, 196], 0.55, 'triangle', 0.2);
  },

  _playTone(frequencies, duration, type, volume) {
    this.init();
    if (!this._context || !this._master || this._muted) return;

    try {
      const now = this._context.currentTime;
      const step = duration / frequencies.length;

      frequencies.forEach((frequency, index) => {
        const start = now + index * step;
        const oscillator = this._context.createOscillator();
        const gain = this._context.createGain();

        oscillator.type = type;
        oscillator.frequency.setValueAtTime(frequency, start);
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(volume, start + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + step * 0.92);

        oscillator.connect(gain);
        gain.connect(this._master);
        oscillator.start(start);
        oscillator.stop(start + step);
      });
    } catch (error) {
      // Effects are best-effort only.
    }
  },

  _playNoise(duration, volume, filterFrequency) {
    this.init();
    if (!this._context || !this._master || this._muted) return;

    try {
      const sampleRate = this._context.sampleRate;
      const buffer = this._context.createBuffer(
        1,
        Math.max(1, Math.floor(sampleRate * duration)),
        sampleRate
      );
      const data = buffer.getChannelData(0);

      for (let i = 0; i < data.length; i += 1) {
        data[i] = Phaser.Math.RND.frac() * 2 - 1;      }

      const source = this._context.createBufferSource();
      const filter = this._context.createBiquadFilter();
      const gain = this._context.createGain();
      const now = this._context.currentTime;

      source.buffer = buffer;
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(filterFrequency, now);
      gain.gain.setValueAtTime(volume, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      source.connect(filter);
      filter.connect(gain);
      gain.connect(this._master);
      source.start(now);
      source.stop(now + duration);
    } catch (error) {
      // Effects are best-effort only.
    }
  }
};

let _bestScoreMemoryFallback = 0;

function loadBestScore() {
  try {
    const stored = window.localStorage.getItem(LOCAL_BEST_KEY);
    const parsed = Number.parseInt(stored, 10);
    if (Number.isFinite(parsed) && parsed >= 0) {
      _bestScoreMemoryFallback = parsed;
    }
  } catch (error) {
    // Use the last known in-memory value when storage is unavailable.
  }
  return _bestScoreMemoryFallback;
}

function saveBestScore(value) {
  const score = Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
  _bestScoreMemoryFallback = score;

  try {
    window.localStorage.setItem(LOCAL_BEST_KEY, String(score));
  } catch (error) {
    // Keep the in-memory best score when storage is unavailable.
  }
}

/* --- Part 2: scene + gameplay --- */

class RugDodgeScene extends Phaser.Scene {
  constructor() {
    super({ key: 'RugDodgeScene' });

    this.gameState = 'menu';
    this.playerLane = 1;
    this.player = null;
    this.obstacles = [];
    this.coins = [];
    this.powerups = [];

    this.elapsedMs = 0;
    this.score = 0;
    this.coinsCollected = 0;
    this.combo = 1;
    this.hearts = 3;
    this.moonRemainingMs = 0;
    this.shieldActive = false;
    this.invulnerableRemainingMs = 0;
    this.survivalPointRemainderMs = 0;
    this.obstacleSpawnRemainingMs = 0;
    this.coinSpawnRemainingMs = 0;
    this.powerupSpawnRemainingMs = 0;
    this.bestScore = 0;
    this.isNewBest = false;

    this.random = null;
    this.scrollSpeed = 190;
    this.obstacleSpawnIntervalMs = 1250;
    this.hudObjects = [];
    this.effectObjects = new Set();
    this.flashRemainingMs = 0;

    this.pointerHandler = null;
    this.keyHandler = null;
  }

  create() {
    this.random = this.sys.game.rnd || Phaser.Math.RND;
    this.cameras.main.setBackgroundColor('#0b0620');

    const graphics = this.add.graphics();
    graphics.fillStyle(0x160e30, 1);
    graphics.fillRect(48, 0, 384, GAME_HEIGHT);
    graphics.lineStyle(2, 0x39285e, 0.75);
    graphics.lineBetween(180, 0, 180, GAME_HEIGHT);
    graphics.lineBetween(300, 0, 300, GAME_HEIGHT);
    graphics.lineStyle(1, 0x33244f, 0.65);
    for (let y = 0; y < GAME_HEIGHT; y += 48) {
      graphics.lineBetween(48, y, 432, y);
    }

    this.bestScore = loadBestScore();
    this.showMenu();

    this.keyHandler = (event) => {
      if (event.code === 'ArrowLeft' || event.code === 'KeyA') {
        event.preventDefault();
        this.moveLane(-1);
      } else if (event.code === 'ArrowRight' || event.code === 'KeyD') {
        event.preventDefault();
        this.moveLane(1);
      } else if (event.code === 'KeyM') {
        AudioSys.toggleMute();
        this.refreshMuteIndicator();
      }
    };
    this.input.keyboard.on('keydown', this.keyHandler);

    this.pointerHandler = (pointer) => {
      if (this.gameState === 'menu') {
        this.startRun();
        return;
      }
      if (this.gameState === 'gameover') {
        this.startRun();
        return;
      }

      const x = pointer.x;
      this.moveLane(x < GAME_WIDTH / 2 ? -1 : 1);
    };
    this.input.on('pointerdown', this.pointerHandler);

    this.events.once('shutdown', () => {
      this.input.keyboard.off('keydown', this.keyHandler);
      this.input.off('pointerdown', this.pointerHandler);
    });
  }

  makeText(x, y, text, size, color, options) {
    const style = Object.assign({
      fontFamily: 'Arial, sans-serif',
      fontSize: `${size}px`,
      color: color,
      align: 'center',
      stroke: '#0b0620',
      strokeThickness: 3
    }, options || {});
    const object = this.add.text(x, y, text, style).setOrigin(0.5);
    return object;
  }

  clearScreen() {
    if (this.player) {
      this.destroyPlayer();
    }
    this.hudObjects.forEach((object) => {
      if (object && object.destroy) object.destroy();
    });
    this.hudObjects.length = 0;
    this.clearEntities(this.obstacles);
    this.clearEntities(this.coins);
    this.clearEntities(this.powerups);
    this.children.list.slice().forEach((object) => {
      if (object && object !== this.children.list[0] && object.type !== 'Graphics') {
        // Individual screen objects are tracked separately; leave the lane background intact.
      }
    });
  }

  showMenu() {
    this.gameState = 'menu';
    this.hudObjects.forEach((object) => object.destroy());
    this.hudObjects.length = 0;

    this.hudObjects.push(
      this.makeText(240, 245, 'RUG DODGE', 46, '#ffd84d', { fontStyle: 'bold' }),
      this.makeText(240, 305, 'Dodge the chaos. Collect the SOL.', 19, '#d8cafa'),
      this.makeText(240, 385, `BEST  ${this.bestScore}`, 22, '#fff0a8'),
      this.makeText(240, 490, 'TAP TO START', 28, '#ffffff', { fontStyle: 'bold' }),
      this.makeText(240, 555, '← / A and → / D to move  •  M to mute', 16, '#b8a8d8')
    );
  }

  makePlayer() {
    const container = this.add.container(LANE_X[this.playerLane], 690);
    const shadow = this.add.circle(0, 4, 26, 0x000000, 0.35);
    const outer = this.add.circle(0, 0, 25, 0xf0a91e, 1);
    outer.setStrokeStyle(3, 0xffe88a, 1);
    const inner = this.add.circle(0, 0, 19, 0xd9810c, 1);
    inner.setStrokeStyle(2, 0xffd24c, 1);
    const symbol = this.add.text(0, 0, 'SOL', {
      fontFamily: 'Arial, sans-serif',
      fontSize: '12px',
      fontStyle: 'bold',
      color: '#fff5bd'
    }).setOrigin(0.5);
    container.add([shadow, outer, inner, symbol]);
    container.setDepth(10);
    this.player = container;
  }

  destroyPlayer() {
    if (this.player) {
      this.player.destroy();
      this.player = null;
    }
  }

  startRun() {
    if (this.gameState !== 'menu' && this.gameState !== 'gameover') return;

    this.clearEffects();
    AudioSys.resume();
    this.hudObjects.forEach((object) => object.destroy());

    this.hudObjects.length = 0;
    this.clearEntities(this.obstacles);
    this.clearEntities(this.coins);
    this.clearEntities(this.powerups);
    this.destroyPlayer();

    this.gameState = 'playing';
    this.playerLane = 1;
    this.elapsedMs = 0;
    this.score = 0;
    this.coinsCollected = 0;
    this.combo = 1;
    this.hearts = 3;
    this.moonRemainingMs = 0;
    this.shieldActive = false;
    this.invulnerableRemainingMs = 0;
    this.survivalPointRemainderMs = 0;
    this.scrollSpeed = 190;
    this.obstacleSpawnIntervalMs = 1250;
    this.obstacleSpawnRemainingMs = 1000;
    this.coinSpawnRemainingMs = 700;
    this.powerupSpawnRemainingMs = 4500;
    this.isNewBest = false;
    this.flashRemainingMs = 0;

    this.makePlayer();
    this.createHud();
    AudioSys.playMusic();
  }

  moveLane(d) {
    if (this.gameState !== 'playing' || !this.player || !d) return;
    const direction = d < 0 ? -1 : 1;
    const nextLane = Phaser.Math.Clamp(this.playerLane + direction, 0, 2);
    if (nextLane === this.playerLane) return;

    this.playerLane = nextLane;
    this.tweens.killTweensOf(this.player);
    this.tweens.add({
      targets: this.player,
      x: LANE_X[this.playerLane],
      duration: 120,
      ease: 'Sine.Out'
    });
    AudioSys.playSwitch();
  }

  createHud() {
    this.hudObjects.push(
      this.makeText(70, 38, 'SCORE', 13, '#b8a8d8'),
      this.makeText(70, 62, '0', 26, '#ffffff', { fontStyle: 'bold' }),
      this.makeText(240, 45, '♥ ♥ ♥', 24, '#ff647d'),
      this.makeText(410, 38, 'COMBO', 13, '#b8a8d8'),
      this.makeText(410, 62, 'x1', 23, '#ffe36e', { fontStyle: 'bold' })
    );
    this.scoreText = this.hudObjects[1];
    this.heartsText = this.hudObjects[2];
    this.comboText = this.hudObjects[4];

    const barBg = this.add.rectangle(240, 100, 190, 9, 0x35264f, 1);
    const bar = this.add.rectangle(145, 100, 0, 5, 0x9b74ff, 1).setOrigin(0, 0.5);
    const moonText = this.makeText(240, 119, 'MOON', 11, '#c9b8ff');
    this.moonBar = bar;
    this.moonText = moonText;
    this.muteText = this.makeText(425, 145, '', 13, '#c9b8ff');
    this.hudObjects.push(barBg, bar, moonText, this.muteText);
    this.refreshMuteIndicator();
  }

  refreshMuteIndicator() {
    if (this.muteText && this.muteText.active) {
      this.muteText.setText(AudioSys.isMuted() ? 'MUTED' : 'SOUND ON');
    }
  }

  clearEntities(array) {
    while (array.length) {
      const entity = array.pop();
      if (entity && entity.display && entity.display.active) entity.display.destroy();
    }
  }

  laneIsClear(lane, y, gap) {
    const arrays = [this.obstacles, this.coins, this.powerups];
    for (const array of arrays) {
      for (const entity of array) {
        if (entity.lane === lane && Math.abs(entity.y - y) < gap) return false;
      }
    }
    return true;
  }

  randomInt(min, max) {
    if (this.random && typeof this.random.between === 'function') {
      return this.random.between(min, max);
    }
    return Phaser.Math.Between(min, max);
  }

  spawnObstacle() {
    const lanes = [0, 1, 2];
    for (let i = lanes.length - 1; i > 0; i -= 1) {
      const j = this.randomInt(0, i);
      [lanes[i], lanes[j]] = [lanes[j], lanes[i]];
    }
    const lane = lanes.find((candidate) => this.laneIsClear(candidate, -30, 115));
    if (lane === undefined) return;

    const type = this.randomInt(0, 2);
    const x = LANE_X[lane];
    const y = -45;
    const display = this.add.container(x, y);
    if (type === 0) {
      const carpet = this.add.rectangle(0, 0, 82, 35, 0xb52d43, 1).setStrokeStyle(3, 0xff6673);
      const pattern = this.add.text(0, 0, '◆  ◆  ◆', {
        fontFamily: 'Arial, sans-serif',
        fontSize: '11px',
        color: '#ffd0a1'
      }).setOrigin(0.5);
      display.add([carpet, pattern]);
    } else if (type === 1) {
      display.add([
        this.add.rectangle(0, 0, 24, 42, 0xc73447, 1).setStrokeStyle(2, 0xff8a8a),
        this.add.rectangle(0, -29, 3, 19, 0xff8585, 1),
        this.add.rectangle(0, 29, 3, 19, 0xff8585, 1)
      ]);
    } else {
      display.add([
        this.add.circle(0, 0, 29, 0x090613, 1).setStrokeStyle(5, 0x8a4cda),
        this.add.circle(0, 0, 19, 0x120b27, 1).setStrokeStyle(3, 0x512c99),
        this.add.arc(0, 0, 22, 35, 250, false, 0xcea2ff, 3)
      ]);
    }
    display.setDepth(3);
    this.obstacles.push({ lane: lane, y: y, display: display, radius: type === 0 ? 15 : 16 });
  }

  spawnCoin() {
    const lane = this.randomInt(0, 2);
    if (!this.laneIsClear(lane, -30, 85)) return;
    const display = this.add.container(LANE_X[lane], -35);
    display.add([
      this.add.circle(0, 0, 16, 0xffc83d, 1).setStrokeStyle(3, 0xfff1a1),
      this.add.circle(0, 0, 11, 0xd9810c, 1).setStrokeStyle(1, 0xffe477),
      this.add.text(0, 0, 'S', {
        fontFamily: 'Arial, sans-serif',
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#fff5bc'
      }).setOrigin(0.5)
    ]);
    display.setDepth(4);
    this.coins.push({ lane: lane, y: -35, display: display, radius: 12 });
  }

  spawnPowerup() {
    const lane = this.randomInt(0, 2);
    if (!this.laneIsClear(lane, -30, 110)) return;
    const type = this.randomInt(0, 1) === 0 ? 'shield' : 'moon';
    const display = this.add.container(LANE_X[lane], -35);
    if (type === 'shield') {
      display.add([
        this.add.polygon(0, 0, [0, -20, 17, -7, 12, 12, 0, 21, -12, 12, -17, -7], 0x43d8ee, 1)
          .setStrokeStyle(3, 0xb7f8ff),
        this.add.text(0, 0, '◇', {
          fontFamily: 'Arial, sans-serif',
          fontSize: '18px',
          color: '#ffffff'
        }).setOrigin(0.5)
      ]);
    } else {
      display.add([
        this.add.circle(0, 0, 18, 0x7d54ce, 1).setStrokeStyle(3, 0xd9bcff),
        this.add.text(0, 0, '☾', {
          fontFamily: 'Arial, sans-serif',
          fontSize: '24px',
          color: '#fff2aa'
        }).setOrigin(0.5)
      ]);
    }
    display.setDepth(4);
    this.powerups.push({ lane: lane, y: -35, display: display, radius: 13, type: type });
  }

  awardPoints(points) {
    const awardedPoints = Math.max(0, Math.floor(points));
    if (awardedPoints <= 0) return;
    this.score += awardedPoints;
    ogpAddPoints(awardedPoints);
  }

  collectCoin(entity, index) {
    const points = 10 * this.combo * (this.moonRemainingMs > 0 ? 2 : 1);
    this.awardPoints(points);
    this.coinsCollected += 1;
    this.combo = Math.min(5, this.combo + 1);
    this.createPickupEffect(entity.display.x, entity.display.y, `+${points}`, 0xffe36e);
    AudioSys.playCoin();
    entity.display.destroy();
    this.coins.splice(index, 1);
  }

  collectPowerup(entity, index) {
    if (entity.type === 'shield') {
      this.shieldActive = true;
      this.createPickupEffect(entity.display.x, entity.display.y, 'SHIELD', 0x78efff);
    } else {
      this.moonRemainingMs = 8000;
      this.createPickupEffect(entity.display.x, entity.display.y, 'MOON', 0xd9bcff);
      AudioSys.playMoon();
    }
    entity.display.destroy();
    this.powerups.splice(index, 1);
  }

  clearEffects() {
    this.effectObjects.forEach((object) => {
      if (object && object.active) object.destroy();
    });
    this.effectObjects.clear();
    this.tweens.killAll();
  }

  createPickupEffect(x, y, label, color) {
    const popup = this.makeText(x, y - 12, label, 18, color, { fontStyle: 'bold' }).setDepth(20);
    this.effectObjects.add(popup);
    this.tweens.add({
      targets: popup,
      y: y - 58,
      alpha: 0,
      duration: 600,
      onComplete: () => {
        this.effectObjects.delete(popup);
        popup.destroy();
      }
    });


    for (let i = 0; i < 8; i += 1) {
      const particle = this.add.circle(x, y, 3, color, 1).setDepth(19);
      this.effectObjects.add(particle);
      this.tweens.add({
        targets: particle,
        x: x + this.randomInt(-35, 35),
        y: y + this.randomInt(-35, 35),
        alpha: 0,
        scale: 0,
        duration: 420,
        onComplete: () => {
          this.effectObjects.delete(particle);
          particle.destroy();
        }
      });
    }

  }

  handleHit() {
    if (this.invulnerableRemainingMs > 0 || this.gameState !== 'playing') return;
    this.combo = 1;
    this.invulnerableRemainingMs = 1500;
    this.flashRemainingMs = 1500;
    if (this.shieldActive) {
      this.shieldActive = false;
      this.createPickupEffect(this.player.x, this.player.y, 'BREAK!', 0x78efff);
      AudioSys.playShieldBreak();
    } else {
      this.hearts -= 1;
      AudioSys.playHit();
    }
    this.cameras.main.shake(180, 0.012);
    if (this.hearts <= 0) this.forceGameOver();
  }

  removePassed(array) {
    for (let i = array.length - 1; i >= 0; i -= 1) {
      const entity = array[i];
      if (entity.y > GAME_HEIGHT + 50) {
        entity.display.destroy();
        array.splice(i, 1);
      }
    }
  }

  updateHud() {
    if (!this.scoreText || !this.scoreText.active) return;
    this.scoreText.setText(String(this.score));
    this.heartsText.setText(`${'♥ '.repeat(Math.max(0, this.hearts))}`.trim() || '—');
    this.comboText.setText(`x${this.combo}`);
    const ratio = Phaser.Math.Clamp(this.moonRemainingMs / 8000, 0, 1);
    this.moonBar.width = 190 * ratio;
    this.moonBar.setFillStyle(ratio > 0 ? 0x9b74ff : 0x51456b);
    this.moonText.setText(ratio > 0 ? `MOON  ${(this.moonRemainingMs / 1000).toFixed(1)}s` : 'MOON');
    this.refreshMuteIndicator();
  }

  forceGameOver() {
    if (this.gameState !== 'playing') return;
    this.gameState = 'gameover';
    this.isNewBest = this.score > this.bestScore;
    if (this.isNewBest) {
      this.bestScore = this.score;
      saveBestScore(this.bestScore);
    }

    AudioSys.playGameOver();
    AudioSys.stopMusic();
    ogpEndGame();
    this.clearEffects();


    this.clearEntities(this.obstacles);
    this.clearEntities(this.coins);
    this.clearEntities(this.powerups);
    this.destroyPlayer();
    this.hudObjects.forEach((object) => object.destroy());
    this.hudObjects.length = 0;

    this.hudObjects.push(
      this.makeText(240, 230, 'GAME OVER', 42, '#ff6b83', { fontStyle: 'bold' }),
      this.makeText(240, 320, `SCORE  ${this.score}`, 28, '#ffffff', { fontStyle: 'bold' }),
      this.makeText(240, 375, `COINS  ${this.coinsCollected}`, 21, '#ffd96a'),
      this.makeText(240, 420, `SURVIVED  ${(this.elapsedMs / 1000).toFixed(1)}s`, 19, '#d8cafa'),
      this.makeText(240, 485, this.isNewBest ? 'NEW BEST' : '', 25, '#ffe36e', { fontStyle: 'bold' }),
      this.makeText(240, 570, 'TAP TO RESTART', 26, '#ffffff', { fontStyle: 'bold' })
    );
  }

  getState() {
    return this.gameState;
  }

  getScore() {
    return this.score;
  }

  update(time, delta) {
    if (this.gameState !== 'playing') return;
    const dt = Math.min(50, Math.max(0, delta));
    this.elapsedMs += dt;

    const t = this.elapsedMs / 1000;
    this.scrollSpeed = Math.min(260, 190 + 0.65 * t);
    this.obstacleSpawnIntervalMs = Math.max(520, 1250 - 5.0 * t);



    if (this.invulnerableRemainingMs > 0) {
      this.invulnerableRemainingMs = Math.max(0, this.invulnerableRemainingMs - dt);
      this.flashRemainingMs = Math.max(0, this.flashRemainingMs - dt);
      if (this.player) this.player.setAlpha(Math.floor(this.flashRemainingMs / 100) % 2 ? 0.35 : 1);
    } else if (this.player) {
      this.player.setAlpha(1);
    }

    this.obstacleSpawnRemainingMs -= dt;
    this.coinSpawnRemainingMs -= dt;
    this.powerupSpawnRemainingMs -= dt;
    if (this.obstacleSpawnRemainingMs <= 0) {
      this.spawnObstacle();
      this.obstacleSpawnRemainingMs += this.obstacleSpawnIntervalMs;
    }
    if (this.coinSpawnRemainingMs <= 0) {
      this.spawnCoin();
      this.coinSpawnRemainingMs += Math.max(250, 1500 * (0.8 + this.randomInt(0, 400) / 1000));
    }
    if (this.powerupSpawnRemainingMs <= 0) {
      this.spawnPowerup();
      this.powerupSpawnRemainingMs += Math.max(1000, 9000 * (0.8 + this.randomInt(0, 400) / 1000));
    }

    const distance = this.scrollSpeed * dt / 1000;
    for (const entity of this.obstacles) {
      entity.y += distance;
      entity.display.y = entity.y;
    }
    for (const entity of this.coins) {
      entity.y += distance;
      entity.display.y = entity.y;
    }
    for (const entity of this.powerups) {
      entity.y += distance;
      entity.display.y = entity.y;
    }

    let damagedThisFrame = false;
    for (let i = this.obstacles.length - 1; i >= 0; i -= 1) {
      const entity = this.obstacles[i];
      if (
        !damagedThisFrame &&
        entity.lane === this.playerLane &&
        Math.abs(entity.y - this.player.y) < entity.radius + 13
      ) {
        this.handleHit();
        damagedThisFrame = true;
        entity.display.destroy();
        this.obstacles.splice(i, 1);
        if (this.gameState !== 'playing') break;
      }
    }

    if (this.gameState === 'playing') {
      for (let i = this.coins.length - 1; i >= 0; i -= 1) {
        const entity = this.coins[i];
        if (entity.lane === this.playerLane && Math.abs(entity.y - this.player.y) < entity.radius + 12) {
          this.collectCoin(entity, i);
        }
      }
      for (let i = this.powerups.length - 1; i >= 0; i -= 1) {
        const entity = this.powerups[i];
        if (entity.lane === this.playerLane && Math.abs(entity.y - this.player.y) < entity.radius + 12) {
          this.collectPowerup(entity, i);
        }
      }
    }

    let remainingDt = dt;
    while (remainingDt > 0) {
      const segment = this.moonRemainingMs > 0
        ? Math.min(remainingDt, this.moonRemainingMs)
        : remainingDt;
      const multiplier = this.moonRemainingMs > 0 ? 2 : 1;

      this.survivalPointRemainderMs += segment;
      const completedTicks = Math.floor(this.survivalPointRemainderMs / 100);
      if (completedTicks > 0) {
        this.survivalPointRemainderMs -= completedTicks * 100;
        this.awardPoints(completedTicks * multiplier);
      }

      if (this.moonRemainingMs > 0) {
        this.moonRemainingMs = Math.max(0, this.moonRemainingMs - segment);
      }
      remainingDt -= segment;
    }

    this.removePassed(this.obstacles);

    this.removePassed(this.coins);
    this.removePassed(this.powerups);
    if (this.gameState === 'playing') this.updateHud();
  }
}

/* --- Part 3: QA handle + boot --- */

let game;

function getScene() {
  if (!game) return null;

  try {
    const scene = game.scene.getScene('RugDodgeScene');
    return scene instanceof RugDodgeScene ? scene : null;
  } catch (error) {
    return null;
  }
}

window.RUGDODGE = {
  state() {
    const scene = getScene();
    return scene ? scene.getState() : 'menu';
  },

  score() {
    const scene = getScene();
    return scene ? scene.getScore() : 0;
  },

  start() {
    const scene = getScene();
    if (scene) scene.startRun();
  },

  move(d) {
    const scene = getScene();
    if (scene) scene.moveLane(d);
  },

  kill() {
    const scene = getScene();
    if (scene) scene.forceGameOver();
  },

  ogpReady() {
    return Boolean(ogpReady);
  }
};

try {
  ogpInit();
} catch (error) {
  // SDK initialization must not prevent offline play.
}

game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game-container',
  width: GAME_WIDTH,
  height: GAME_HEIGHT,
  backgroundColor: '#0b0620',
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH
  },
  scene: RugDodgeScene
});

function hideLoadingOverlay() {
  const loading = document.getElementById('loading');
  if (loading) loading.style.display = 'none';
}

game.events.once('ready', hideLoadingOverlay);

let loadingPollAttempts = 0;
const loadingPoll = window.setInterval(function () {
  loadingPollAttempts += 1;

  if (getScene()) {
    hideLoadingOverlay();
    window.clearInterval(loadingPoll);
  } else if (loadingPollAttempts >= 40) {
    window.clearInterval(loadingPoll);
  }
}, 100);
