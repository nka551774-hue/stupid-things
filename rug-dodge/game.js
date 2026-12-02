/* ============================================================================
 * RUG DODGE — a one-thumb arcade dodger for play.fun
 * Dodge the rugs, stack SOL, don't get rekt.
 *
 * Stack: Phaser 3 (vendored phaser.min.js) + raw WebAudio synth.
 * All art is procedural (no image files), all audio is synthesized
 * (no audio files). The game is fully playable offline.
 * ========================================================================== */

/* --- Play.fun SDK config -------------------------------------------------- *
 * PLACEHOLDER: the game is not registered on play.fun yet. When LALA creates
 * the game on play.fun (Create Game), replace YOUR_GAME_ID below and the
 * YOUR_API_KEY in the <meta name="x-ogp-key"> tag in index.html with the real
 * values. Until then every SDK call is skipped and the game plays fully
 * offline with local scoring (see ogp* guards below).
 * -------------------------------------------------------------------------- */
const OGP_CONFIG = {
  gameId: 'YOUR_GAME_ID',   // <-- replace after registering on play.fun
  apiKey: 'YOUR_API_KEY',   // <-- same value as the x-ogp-key meta tag
};

let ogp = null;
let ogpReady = false;

function ogpInit() {
  try {
    if (typeof OpenGameSDK === 'undefined') {
      console.info('[ogp] SDK script not loaded — offline mode');
      return;
    }
    if (!OGP_CONFIG.gameId || OGP_CONFIG.gameId === 'YOUR_GAME_ID') {
      console.info('[ogp] placeholder gameId — offline mode, local scoring only');
      return;
    }
    ogp = new OpenGameSDK({ ui: { usePointsWidget: true, theme: 'dark' }, logLevel: 'warn' });
    ogp.on('OnReady', () => { ogpReady = true; console.info('[ogp] ready'); });
    ogp.on('LoginSuccess', () => console.info('[ogp] logged in as', ogp.playerId));
    ogp.on('SavePointsSuccess', () => console.info('[ogp] points saved'));
    ogp.on('SavePointsFailed', () => console.warn('[ogp] points save failed'));
    ogp.init({ gameId: OGP_CONFIG.gameId });
  } catch (e) {
    console.warn('[ogp] init failed — offline mode', e);
    ogp = null;
    ogpReady = false;
  }
}

/** Guarded: add points during play. No-op when the SDK is not live. */
function ogpAddPoints(n) {
  if (ogpReady && ogp && n > 0) {
    try { ogp.addPoints(Math.floor(n)); } catch (e) { /* offline-safe */ }
  }
}

/** Guarded: commit points at game over. Fire-and-forget; never blocks UI. */
function ogpEndGame() {
  if (ogpReady && ogp) {
    try {
      const p = ogp.endGame();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch (e) { /* offline-safe: endGame throws with no points */ }
  }
}

/* --- Procedural audio (WebAudio synth, no files) -------------------------- */
const AudioSys = {
  ctx: null,
  muted: false,
  musicTimer: null,
  step: 0,
  ensure() {
    if (!this.ctx) {
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        this.ctx = new AC();
      } catch (e) { this.ctx = null; }
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
    return this.ctx;
  },
  tone(freq, dur, type, vol, slideTo) {
    if (this.muted) return;
    const ctx = this.ensure();
    if (!ctx) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
    g.gain.setValueAtTime(vol || 0.12, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(ctx.destination);
    o.start(t);
    o.stop(t + dur + 0.02);
  },
  noise(dur, vol, lowpass) {
    if (this.muted) return;
    const ctx = this.ensure();
    if (!ctx) return;
    const t = ctx.currentTime;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol || 0.15, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    let node = src;
    if (lowpass) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = lowpass;
      src.connect(f);
      node = f;
    }
    node.connect(g).connect(ctx.destination);
    src.start(t);
  },
  coin(combo) {
    const base = 660 * Math.pow(1.059463, Math.min(combo || 1, 8));
    this.tone(base, 0.09, 'sine', 0.14);
    this.tone(base * 1.5, 0.12, 'sine', 0.1);
  },
  jump() { this.tone(320, 0.12, 'sine', 0.08, 640); },
  hit() {
    this.tone(220, 0.25, 'sawtooth', 0.16, 55);
    this.noise(0.18, 0.18, 900);
  },
  power() {
    [523, 659, 784, 1047].forEach((f, i) => {
      setTimeout(() => this.tone(f, 0.12, 'triangle', 0.12), i * 55);
    });
  },
  over() {
    [392, 330, 262, 196].forEach((f, i) => {
      setTimeout(() => this.tone(f, 0.22, 'triangle', 0.14), i * 130);
    });
  },
  start() {
    [784, 988, 1175].forEach((f, i) => {
      setTimeout(() => this.tone(f, 0.1, 'triangle', 0.11), i * 70);
    });
  },
  // Tiny 16-step bass loop, A-minor-ish. Scheduled by the scene's timer.
  musicStep() {
    if (this.muted) return;
    const bass = [110, 0, 110, 0, 130.81, 0, 98, 0, 110, 0, 110, 0, 146.83, 130.81, 98, 0];
    const arp = [440, 0, 523, 0, 659, 0, 523, 0, 440, 0, 523, 0, 587, 659, 587, 0];
    const i = this.step % 16;
    if (bass[i]) this.tone(bass[i], 0.16, 'triangle', 0.055);
    if (arp[i] && this.step % 2 === 0) this.tone(arp[i], 0.09, 'sine', 0.03);
    if (this.step % 4 === 2) this.noise(0.03, 0.025, 6000);
    this.step++;
  },
};

/* --- Game constants ------------------------------------------------------- */
const W = 480;
const H = 800;
const LANES = [110, 240, 370];
const PLAYER_Y = 660;
const BEST_KEY = 'rugdodge.best';

/* --- Phaser scene --------------------------------------------------------- */
class RugDodgeScene extends Phaser.Scene {
  constructor() {
    super({ key: 'RugDodge' });
    this.state = 'menu'; // menu | playing | gameover
    this.score = 0;
    this.coins = 0;
    this.best = 0;
    this.lives = 3;
    this.combo = 1;
    this.comboTimer = 0;
    this.moonTimer = 0;
    this.hasShield = false;
    this.speed = 260;
    this.elapsed = 0;
    this.spawnAcc = 0;
    this.invulnUntil = 0;
    this.ogpFlushed = 0; // points already sent to the SDK
  }

  preload() {
    // Textures are generated in create(); nothing to load from disk.
  }

  create() {
    const loading = document.getElementById('loading');
    if (loading) loading.remove();
    this.best = parseInt(localStorage.getItem(BEST_KEY) || '0', 10) || 0;

    this.makeTextures();
    this.buildBackground();
    this.buildPlayer();
    this.buildHud();

    this.obstacles = this.physics.add.group();
    this.pickups = this.physics.add.group();
    this.physics.add.overlap(this.player, this.obstacles, (p, o) => this.onHitObstacle(o));
    this.physics.add.overlap(this.player, this.pickups, (p, c) => this.onPickup(c));

    this.cursors = this.input.keyboard.createCursorKeys();
    this.input.keyboard.on('keydown-LEFT', () => this.moveLane(-1));
    this.input.keyboard.on('keydown-A', () => this.moveLane(-1));
    this.input.keyboard.on('keydown-RIGHT', () => this.moveLane(1));
    this.input.keyboard.on('keydown-D', () => this.moveLane(1));
    this.input.keyboard.on('keydown-M', () => this.toggleMute());
    this.input.keyboard.on('keydown-SPACE', () => this.primaryAction());
    this.input.keyboard.on('keydown-ENTER', () => this.primaryAction());
    this.input.on('pointerdown', (pointer) => this.onTap(pointer));

    this.game.events.on(Phaser.Core.Events.BLUR, () => this.autoPause(true));
    this.game.events.on(Phaser.Core.Events.FOCUS, () => this.autoPause(false));
    document.addEventListener('visibilitychange', () => {
      this.autoPause(document.hidden);
    });

    // Music sequencer: 150 ms steps while playing.
    this.time.addEvent({
      delay: 150, loop: true,
      callback: () => { if (this.state === 'playing') AudioSys.musicStep(); },
    });

    this.showMenu();
    ogpInit();

    // QA / debug handle (harmless in production).
    window.RUGDODGE = {
      scene: this,
      state: () => this.state,
      score: () => Math.floor(this.score),
      start: () => this.primaryAction(),
      move: (d) => this.moveLane(d),
      kill: () => { this.lives = 0; this.endGame(); },
      ogpReady: () => ogpReady,
    };
  }

  /* ----- procedural textures -------------------------------------------- */
  makeTextures() {
    const g = this.make.graphics({ x: 0, y: 0, add: false });

    // Player: golden SOL coin character with a face.
    g.fillStyle(0xffc93c, 1);
    g.fillCircle(26, 26, 24);
    g.fillStyle(0xf5a623, 1);
    g.fillCircle(26, 26, 19);
    g.fillStyle(0x7a4d00, 1);
    g.fillCircle(19, 22, 3);
    g.fillCircle(33, 22, 3);
    g.fillStyle(0x7a4d00, 1);
    g.fillCircle(26, 31, 2);
    g.lineStyle(2, 0x7a4d00, 1);
    g.beginPath();
    g.arc(26, 30, 8, 0.15 * Math.PI, 0.85 * Math.PI);
    g.strokePath();
    g.lineStyle(3, 0xfff3b0, 1);
    g.strokeCircle(26, 26, 22);
    g.generateTexture('player', 52, 52);
    g.clear();

    // Red rug (rolled carpet): red rect, darker border, gold fringe.
    g.fillStyle(0xd21f3c, 1);
    g.fillRoundedRect(0, 0, 96, 46, 6);
    g.fillStyle(0x9e1030, 1);
    g.fillRect(0, 0, 96, 8);
    g.fillRect(0, 38, 96, 8);
    g.fillStyle(0xffd166, 1);
    for (let x = 6; x < 96; x += 12) { g.fillRect(x, 44, 3, 6); g.fillRect(x, -4, 3, 4); }
    g.lineStyle(2, 0xff5c73, 1);
    g.strokeRoundedRect(2, 2, 92, 42, 6);
    g.generateTexture('rug', 96, 52);
    g.clear();

    // Red candle (bearish candlestick).
    g.fillStyle(0xff3b30, 1);
    g.fillRect(6, 12, 20, 44);
    g.fillStyle(0xc81e1e, 1);
    g.fillRect(6, 12, 20, 6);
    g.fillStyle(0x8a8a8a, 1);
    g.fillRect(15, 0, 2, 12);
    g.fillRect(15, 56, 2, 10);
    g.generateTexture('candle', 32, 66);
    g.clear();

    // Void hole: black pit with a purple rim.
    g.fillStyle(0x7b2ff7, 1);
    g.fillEllipse(40, 26, 80, 52);
    g.fillStyle(0x05010d, 1);
    g.fillEllipse(40, 26, 66, 40);
    g.fillStyle(0x2a0a4a, 1);
    g.fillEllipse(40, 22, 40, 18);
    g.generateTexture('void', 80, 52);
    g.clear();

    // SOL coin pickup.
    g.fillStyle(0xffd700, 1);
    g.fillCircle(16, 16, 15);
    g.fillStyle(0xb8860b, 1);
    g.fillCircle(16, 16, 11);
    g.fillStyle(0xfff8c6, 1);
    g.fillCircle(16, 16, 8);
    g.fillStyle(0x8a6508, 1);
    g.fillRect(13, 8, 6, 16);
    g.fillRect(8, 11, 16, 6);
    g.generateTexture('coin', 32, 32);
    g.clear();

    // Diamond hands (shield).
    g.fillStyle(0x4fc3f7, 1);
    g.fillTriangle(20, 2, 38, 16, 20, 38);
    g.fillTriangle(20, 2, 2, 16, 20, 38);
    g.fillStyle(0xb3e5fc, 1);
    g.fillTriangle(20, 2, 30, 16, 20, 30);
    g.generateTexture('diamond', 40, 40);
    g.clear();

    // Moon (2x points).
    g.fillStyle(0xfff176, 1);
    g.fillCircle(20, 20, 17);
    g.fillStyle(0x0b0620, 1);
    g.fillCircle(27, 15, 14);
    g.fillStyle(0xfff176, 1);
    g.fillCircle(12, 10, 2);
    g.fillCircle(30, 32, 2);
    g.generateTexture('moon', 40, 40);
    g.clear();

    // Heart.
    g.fillStyle(0xff4d6d, 1);
    g.fillCircle(11, 11, 9);
    g.fillCircle(25, 11, 9);
    g.fillTriangle(3, 15, 33, 15, 18, 33);
    g.generateTexture('heart', 36, 36);
    g.clear();

    // Heart (lost): dark outline only.
    g.lineStyle(2, 0x5a5a72, 1);
    g.strokeCircle(11, 11, 9);
    g.strokeCircle(25, 11, 9);
    g.strokeTriangle(3, 15, 33, 15, 18, 33);
    g.generateTexture('heart-off', 36, 36);
    g.clear();

    // Soft round particle dot.
    g.fillStyle(0xffffff, 1);
    g.fillCircle(6, 6, 6);
    g.generateTexture('dot', 12, 12);
    g.clear();

    // Background candle (chart), green and red variants, 16x54.
    [['bg-candle-green', 0x19c37d], ['bg-candle-red', 0xe5484d]].forEach(([key, color]) => {
      g.fillStyle(0x888888, 0.7);
      g.fillRect(7, 0, 2, 54);
      g.fillStyle(color, 0.55);
      g.fillRect(0, 12, 16, 30);
      g.generateTexture(key, 16, 54);
      g.clear();
    });

    // Star.
    g.fillStyle(0xffffff, 1);
    g.fillCircle(3, 3, 3);
    g.generateTexture('star', 6, 6);
    g.clear();

    g.destroy();
  }

  /* ----- background ------------------------------------------------------ */
  buildBackground() {
    // Vertical gradient via a generated texture.
    const g = this.make.graphics({ x: 0, y: 0, add: false });
    for (let y = 0; y < H; y += 4) {
      const t = y / H;
      const r = Math.round(11 + 26 * t);
      const gr = Math.round(6 + 10 * t);
      const b = Math.round(32 + 30 * t);
      g.fillStyle(Phaser.Display.Color.GetColor(r, gr, b), 1);
      g.fillRect(0, y, W, 4);
    }
    g.generateTexture('bg-grad', W, H);
    g.destroy();
    this.add.image(W / 2, H / 2, 'bg-grad').setDepth(-10);

    // Lane guides.
    const laneG = this.add.graphics().setDepth(-5);
    laneG.lineStyle(2, 0xffffff, 0.06);
    for (let i = 0; i < 3; i++) {
      const x = LANES[i];
      laneG.lineBetween(x - 52, 90, x - 52, H - 60);
      laneG.lineBetween(x + 52, 90, x + 52, H - 60);
    }

    // Scrolling chart candles + stars.
    this.bgCandles = [];
    for (let i = 0; i < 14; i++) {
      const key = Math.random() < 0.5 ? 'bg-candle-green' : 'bg-candle-red';
      const c = this.add.image(
        Phaser.Math.Between(10, W - 10),
        Phaser.Math.Between(-40, H),
        key,
      ).setDepth(-8).setAlpha(0.5);
      c.setScale(Phaser.Math.FloatBetween(0.8, 1.6));
      this.bgCandles.push(c);
    }
    this.stars = [];
    for (let i = 0; i < 36; i++) {
      const s = this.add.image(
        Phaser.Math.Between(0, W),
        Phaser.Math.Between(0, H),
        'star',
      ).setDepth(-9).setAlpha(Phaser.Math.FloatBetween(0.25, 0.9));
      s.setScale(Phaser.Math.FloatBetween(0.5, 1.2));
      this.stars.push(s);
    }

    // Big faint SOL watermark.
    this.add.text(W / 2, 300, 'SOL', {
      fontSize: '150px', fontStyle: 'bold', color: '#ffffff',
    }).setOrigin(0.5).setAlpha(0.04).setDepth(-7);
  }

  /* ----- player & HUD ---------------------------------------------------- */
  buildPlayer() {
    this.player = this.physics.add.sprite(LANES[1], PLAYER_Y, 'player');
    this.player.setDepth(5);
    this.player.body.setCircle(22, 4, 4);
    this.player.setCollideWorldBounds(true);
    this.laneIndex = 1;
    this.trail = this.add.particles(0, 0, 'dot', {
      speed: 10, lifespan: 350, scale: { start: 0.5, end: 0 },
      alpha: { start: 0.5, end: 0 }, tint: 0xffc93c, emitting: false,
    }).setDepth(4);
    this.coinBurst = this.add.particles(0, 0, 'dot', {
      speed: { min: 60, max: 180 }, lifespan: 450,
      scale: { start: 0.8, end: 0 }, tint: [0xffd700, 0xfff3b0, 0xffffff],
      emitting: false,
    }).setDepth(6);
    this.hitBurst = this.add.particles(0, 0, 'dot', {
      speed: { min: 120, max: 320 }, lifespan: 550,
      scale: { start: 1, end: 0 }, tint: [0xff3b30, 0xff8a80, 0xffffff],
      emitting: false,
    }).setDepth(6);
  }

  buildHud() {
    this.scoreText = this.add.text(W / 2, 26, '0', {
      fontSize: '42px', fontStyle: 'bold', color: '#ffffff',
    }).setOrigin(0.5, 0).setDepth(10);
    this.scoreText.setShadow(0, 2, '#000000', 4, true, true);

    this.bestText = this.add.text(W / 2, 72, '', {
      fontSize: '15px', color: '#b8a9ff',
    }).setOrigin(0.5, 0).setDepth(10);

    this.heartIcons = [];
    for (let i = 0; i < 3; i++) {
      const h = this.add.image(28 + i * 36, 34, 'heart').setDepth(10).setScale(0.85);
      this.heartIcons.push(h);
    }

    this.comboText = this.add.text(W / 2, 108, '', {
      fontSize: '18px', fontStyle: 'bold', color: '#ffd700',
    }).setOrigin(0.5, 0).setDepth(10);

    this.moonText = this.add.text(W - 16, 108, '', {
      fontSize: '16px', fontStyle: 'bold', color: '#fff176',
    }).setOrigin(1, 0).setDepth(10);

    this.shieldIcon = this.add.image(W - 24, 40, 'diamond')
      .setDepth(10).setScale(0.7).setVisible(false);

    this.muteBtn = this.add.text(W - 16, 62, 'SOUND ON', {
      fontSize: '13px', color: '#8f86b8',
    }).setOrigin(1, 0).setDepth(10).setInteractive({ useHandCursor: true });
    this.muteBtn.on('pointerdown', () => this.toggleMute());

    this.centerText = this.add.text(W / 2, H / 2 - 40, '', {
      fontSize: '44px', fontStyle: 'bold', color: '#ffffff', align: 'center',
      lineSpacing: 12,
    }).setOrigin(0.5).setDepth(20);
    this.centerText.setShadow(0, 3, '#000000', 6, true, true);

    this.subText = this.add.text(W / 2, H / 2 + 90, '', {
      fontSize: '18px', color: '#cfc6ff', align: 'center', lineSpacing: 8,
    }).setOrigin(0.5).setDepth(20);
    this.subText.setShadow(0, 2, '#000000', 4, true, true);
  }

  /* ----- menus ----------------------------------------------------------- */
  showMenu() {
    this.state = 'menu';
    this.clearField();
    this.player.setVisible(true).setPosition(LANES[1], PLAYER_Y);
    this.laneIndex = 1;
    this.updateHearts();
    this.scoreText.setText('0');
    this.bestText.setText(this.best > 0 ? `BEST  ${this.best}` : '');
    this.comboText.setText('');
    this.moonText.setText('');
    this.centerText.setText('RUG DODGE');
    this.subText.setText(
      'Don\'t get rugged. Stack SOL.\n\n' +
      '◀ ▶  or TAP left / right to switch lanes\n' +
      'Dodge rugs, candles & voids — grab SOL coins\n' +
      '3 hearts. Combo coins for up to 5x.\n\n' +
      'TAP TO START',
    );
  }

  showGameOver() {
    this.state = 'gameover';
    const score = Math.floor(this.score);
    const isBest = score > this.best;
    if (isBest) {
      this.best = score;
      localStorage.setItem(BEST_KEY, String(score));
    }
    this.bestText.setText(`BEST  ${this.best}`);
    this.centerText.setText(isBest ? 'NEW BEST!' : 'REKT!');
    this.subText.setText(
      `SCORE  ${score}\n` +
      `SOL COLLECTED  ${this.coins}\n` +
      `SURVIVED  ${this.elapsed.toFixed(1)}s\n\n` +
      'TAP TO PLAY AGAIN',
    );
  }

  startGame() {
    this.clearField();
    this.state = 'playing';
    this.score = 0;
    this.coins = 0;
    this.elapsed = 0;
    this.lives = 3;
    this.combo = 1;
    this.comboTimer = 0;
    this.moonTimer = 0;
    this.hasShield = false;
    this.speed = 260;
    this.spawnAcc = 0;
    this.invulnUntil = 0;
    this.ogpFlushed = 0;
    this.laneIndex = 1;
    this.player.clearTint();
    this.player.setAlpha(1);
    this.player.setVisible(true).setPosition(LANES[1], PLAYER_Y);
    this.centerText.setText('');
    this.subText.setText('');
    this.updateHearts();
    this.shieldIcon.setVisible(false);
    AudioSys.ensure();
    AudioSys.start();
  }

  endGame() {
    if (this.state !== 'playing') return;
    AudioSys.over();
    this.hitBurst.explode(26, this.player.x, this.player.y);
    this.player.setVisible(false);
    // Commit points to play.fun (guarded no-op until registered).
    const score = Math.floor(this.score);
    if (score > this.ogpFlushed) {
      ogpAddPoints(score - this.ogpFlushed);
      this.ogpFlushed = score;
    }
    ogpEndGame();
    this.showGameOver();
  }

  clearField() {
    this.obstacles.clear(true, true);
    this.pickups.clear(true, true);
  }

  /* ----- input ----------------------------------------------------------- */
  primaryAction() {
    AudioSys.ensure();
    if (this.state === 'menu' || this.state === 'gameover') this.startGame();
  }

  onTap(pointer) {
    if (this.state === 'menu' || this.state === 'gameover') {
      this.primaryAction();
      return;
    }
    if (this.state !== 'playing') return;
    if (pointer.y < 130) return; // taps on the HUD do nothing
    this.moveLane(pointer.x < W / 2 ? -1 : 1);
  }

  moveLane(dir) {
    if (this.state !== 'playing') return;
    const next = Phaser.Math.Clamp(this.laneIndex + dir, 0, 2);
    if (next === this.laneIndex) return;
    this.laneIndex = next;
    AudioSys.jump();
    this.tweens.add({
      targets: this.player,
      x: LANES[this.laneIndex],
      duration: 140,
      ease: 'Quad.easeOut',
    });
    this.tweens.add({
      targets: this.player,
      y: PLAYER_Y - 16,
      duration: 70,
      yoyo: true,
      ease: 'Quad.easeOut',
    });
    this.trail.emitParticleAt(this.player.x, this.player.y + 18, 4);
  }

  toggleMute() {
    AudioSys.muted = !AudioSys.muted;
    this.muteBtn.setText(AudioSys.muted ? 'SOUND OFF' : 'SOUND ON');
  }

  autoPause(paused) {
    if (this.state !== 'playing') return;
    this.physics.world.pause();
    this.time.paused = paused;
    if (!paused) {
      this.physics.world.resume();
    }
  }

  /* ----- spawning -------------------------------------------------------- */
  update(time, delta) {
    const dt = Math.min(delta / 1000, 0.05);

    // Scroll the chart background.
    for (const c of this.bgCandles) {
      c.y += 26 * dt;
      if (c.y > H + 40) {
        c.y = -40;
        c.x = Phaser.Math.Between(10, W - 10);
        c.setTexture(Math.random() < 0.5 ? 'bg-candle-green' : 'bg-candle-red');
      }
    }
    for (const s of this.stars) {
      s.y += 12 * dt;
      if (s.y > H) { s.y = -4; s.x = Phaser.Math.Between(0, W); }
    }

    if (this.state !== 'playing') return;

    this.elapsed += dt;
    this.score += dt * 10; // survival points
    if (this.moonTimer > 0) this.moonTimer -= dt;
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.combo = 1;
    }
    if (this.invulnUntil > 0 && time > this.invulnUntil) {
      this.invulnUntil = 0;
      this.player.clearTint();
      this.player.setAlpha(1);
    }

    // Difficulty ramp: faster + denser, capped for fairness.
    this.speed = Math.min(260 + this.elapsed * 14, 620);
    const spawnDelay = Math.max(900 - this.elapsed * 22, 420);

    this.spawnAcc += delta;
    if (this.spawnAcc >= spawnDelay) {
      this.spawnAcc = 0;
      this.spawnRow();
    }

    // Move everything down at the current speed.
    const step = this.speed * dt;
    for (const o of this.obstacles.getChildren()) {
      o.y += step;
      if (o.y > H + 60) o.destroy();
    }
    for (const c of this.pickups.getChildren()) {
      c.y += step;
      if (c.y > H + 40) c.destroy();
    }

    // HUD.
    this.scoreText.setText(String(Math.floor(this.score)));
    this.comboText.setText(this.combo > 1 ? `COMBO x${this.combo}` : '');
    this.moonText.setText(this.moonTimer > 0 ? `MOON 2x ${Math.ceil(this.moonTimer)}s` : '');

    // Trail sparkle while moving fast.
    if (Math.random() < 0.3) {
      this.trail.emitParticleAt(this.player.x, this.player.y + 20, 1);
    }
  }

  spawnRow() {
    // Choose 1-2 lanes to block, never all 3; sometimes a coin run instead.
    const roll = Math.random();
    if (roll < 0.3) {
      this.spawnCoinRun();
      return;
    }
    const lanes = [0, 1, 2].sort(() => Math.random() - 0.5);
    const blocks = roll < 0.75 ? 1 : 2;
    for (let i = 0; i < blocks; i++) {
      this.spawnObstacle(lanes[i], -60);
    }
    // A coin in a free lane keeps the board rewarding.
    if (Math.random() < 0.55) {
      const free = lanes[blocks];
      this.spawnPickup('coin', LANES[free], -60);
    }
    // Rare power-ups.
    const pr = Math.random();
    if (pr < 0.05 && !this.hasShield) {
      this.spawnPickup('diamond', LANES[lanes[blocks]], -140);
    } else if (pr < 0.1) {
      this.spawnPickup('moon', LANES[lanes[blocks]], -140);
    }
  }

  spawnCoinRun() {
    const lane = Phaser.Math.Between(0, 2);
    for (let i = 0; i < 4; i++) {
      this.spawnPickup('coin', LANES[lane], -60 - i * 56);
    }
  }

  spawnObstacle(lane, y) {
    const kinds = ['rug', 'candle', 'void'];
    const kind = kinds[Phaser.Math.Between(0, kinds.length - 1)];
    const o = this.obstacles.create(LANES[lane], y, kind);
    o.setDepth(3);
    o.setData('kind', kind);
    if (kind === 'rug') o.body.setSize(88, 40);
    else if (kind === 'candle') o.body.setSize(26, 56);
    else o.body.setSize(66, 40);
    return o;
  }

  spawnPickup(kind, x, y) {
    const c = this.pickups.create(x, y, kind);
    c.setDepth(3);
    c.setData('kind', kind);
    c.body.setCircle(kind === 'coin' ? 14 : 17, kind === 'coin' ? 2 : 3, kind === 'coin' ? 2 : 3);
    if (kind === 'coin') {
      this.tweens.add({ targets: c, angle: 360, duration: 1400, repeat: -1 });
      this.tweens.add({ targets: c, scaleX: 0.85, scaleY: 1.15, duration: 320, yoyo: true, repeat: -1 });
    } else {
      this.tweens.add({ targets: c, y: '+=8', duration: 500, yoyo: true, repeat: -1 });
    }
    return c;
  }

  /* ----- collisions ------------------------------------------------------ */
  onHitObstacle(o) {
    if (this.state !== 'playing') return;
    const now = this.time.now;
    if (now < this.invulnUntil) return;
    o.destroy();
    if (this.hasShield) {
      this.hasShield = false;
      this.shieldIcon.setVisible(false);
      this.invulnUntil = now + 1200;
      this.player.setTint(0x4fc3f7);
      this.cameras.main.flash(90, 80, 180, 255);
      AudioSys.power();
      return;
    }
    this.lives -= 1;
    this.combo = 1;
    this.comboTimer = 0;
    this.updateHearts();
    AudioSys.hit();
    this.cameras.main.shake(160, 0.01);
    this.cameras.main.flash(130, 255, 60, 60);
    this.hitBurst.explode(18, this.player.x, this.player.y);
    if (this.lives <= 0) {
      this.endGame();
      return;
    }
    this.invulnUntil = now + 1500;
    this.player.setTint(0xff8080);
    this.tweens.add({
      targets: this.player, alpha: 0.25, duration: 110, yoyo: true, repeat: 5,
      onComplete: () => this.player.setAlpha(1),
    });
  }

  onPickup(c) {
    if (this.state !== 'playing') return;
    const kind = c.getData('kind');
    const x = c.x;
    const y = c.y;
    c.destroy();
    if (kind === 'coin') {
      const mult = this.combo * (this.moonTimer > 0 ? 2 : 1);
      const pts = 10 * mult;
      this.score += pts;
      this.coins += 1;
      this.combo = Math.min(this.combo + 1, 5);
      this.comboTimer = 3;
      ogpAddPoints(pts);
      AudioSys.coin(this.combo);
      this.coinBurst.explode(8, x, y);
    } else if (kind === 'diamond') {
      this.hasShield = true;
      this.shieldIcon.setVisible(true);
      AudioSys.power();
      this.coinBurst.explode(12, x, y);
    } else if (kind === 'moon') {
      this.moonTimer = 8;
      AudioSys.power();
      this.coinBurst.explode(14, x, y);
    }
  }

  updateHearts() {
    this.heartIcons.forEach((h, i) => {
      h.setTexture(i < this.lives ? 'heart' : 'heart-off');
    });
  }
}

const config = {
  type: Phaser.AUTO,
  parent: 'game-container',
  width: W,
  height: H,
  backgroundColor: '#0b0620',
  physics: {
    default: 'arcade',
    arcade: { debug: false },
  },
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  scene: [RugDodgeScene],
};

/* Boot once Phaser is available (CDN script loads async). Retries for 15s. */
(function boot(attempts) {
  if (typeof Phaser !== 'undefined') {
    new Phaser.Game(config);
    return;
  }
  if (attempts <= 0) {
    const el = document.getElementById('loading');
    if (el) el.textContent = 'FAILED TO LOAD — check your connection and reload.';
    return;
  }
  setTimeout(function () { boot(attempts - 1); }, 100);
})(150);
