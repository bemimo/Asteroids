// ============================================================
//  ASTEROIDS  –  Atari Arcade Clone  (Canvas / Vanilla JS)
// ============================================================

const canvas = document.getElementById('canvas');
const ctx    = canvas.getContext('2d');

// --- Resize canvas to fill window (keeping 4:3-ish ratio) ---
function resize() {
  const h = Math.min(window.innerHeight - 60, 800);
  const w = Math.min(window.innerWidth,  Math.round(h * 1.33));
  canvas.width  = w;
  canvas.height = Math.round(w / 1.33);
}
resize();
window.addEventListener('resize', resize);

// ============================================================
//  Constants
// ============================================================
const SHIP_SIZE       = 20;
const SHIP_THRUST     = 0.15;
const SHIP_ROTATE     = 0.065;
const FRICTION        = 0.985;
const BULLET_SPEED    = 9;
const BULLET_TTL      = 55;      // frames bullet lives
const MAX_BULLETS     = 4;
const INVINCIBLE_TTL  = 180;     // frames of invincibility after spawn
const HYPERSPACE_CD   = 120;     // frames between hyperspace uses
const LARGE_AST_SCORE = 20;
const MED_AST_SCORE   = 50;
const SMALL_AST_SCORE = 100;
const UFO_SCORE_SMALL = 1000;
const UFO_SCORE_LARGE = 200;
const EXTRA_LIFE_AT   = 10000;

// ============================================================
//  Game state
// ============================================================
let score        = 0;
let highScore    = Number(localStorage.getItem('asteroidsHigh') || 0);
let lives        = 3;
let level        = 1;
let gameState    = 'title';  // 'title' | 'playing' | 'paused' | 'gameover' | 'levelclear'
let lastExtraLife = 0;
let levelClearTimer = 0;

let ship, bullets, asteroids, particles, ufo, ufoTimer, ufoInterval;

// ============================================================
//  Input
// ============================================================
const keys = {};
document.addEventListener('keydown', e => {
  keys[e.code] = true;

  if (e.code === 'Enter') {
    if (gameState === 'title' || gameState === 'gameover') startGame();
    return;
  }
  if (e.code === 'KeyP') {
    if (gameState === 'playing') { gameState = 'paused'; showOverlay('PAUSED', 'PRESS P TO CONTINUE'); }
    else if (gameState === 'paused') { gameState = 'playing'; hideOverlay(); }
    return;
  }
  if (e.code === 'Space' && gameState === 'playing') fire();
  if (e.code === 'KeyH' && gameState === 'playing') hyperspace();

  // Prevent scrolling
  if (['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code)) e.preventDefault();
});
document.addEventListener('keyup', e => { keys[e.code] = false; });

// ============================================================
//  Overlay helpers
// ============================================================
const overlay   = document.getElementById('overlay');
const ol_title  = overlay.querySelector('h1');
const ol_sub    = overlay.querySelector('p');
const ol_ctrl   = overlay.querySelector('.controls');

function showOverlay(title, sub, showControls = false) {
  ol_title.textContent = title;
  ol_sub.textContent   = sub;
  ol_ctrl.style.display = showControls ? 'block' : 'none';
  overlay.style.display = 'flex';
}
function hideOverlay() { overlay.style.display = 'none'; }

// ============================================================
//  HUD
// ============================================================
function updateHUD() {
  document.getElementById('score').textContent = score;
  document.getElementById('level-display').textContent = `LEVEL ${level}`;

  const livesDiv = document.getElementById('lives-display');
  livesDiv.innerHTML = '';
  for (let i = 0; i < lives; i++) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('width', '18'); svg.setAttribute('height', '22');
    const poly = document.createElementNS('http://www.w3.org/2000/svg', 'polygon');
    poly.setAttribute('points', '9,0 0,18 4,14 14,14 18,18');
    poly.setAttribute('fill', 'none');
    poly.setAttribute('stroke', '#fff');
    poly.setAttribute('stroke-width', '1.5');
    svg.appendChild(poly);
    livesDiv.appendChild(svg);
  }
}

// ============================================================
//  Ship
// ============================================================
function createShip() {
  return {
    x:          canvas.width  / 2,
    y:          canvas.height / 2,
    vx:         0,
    vy:         0,
    angle:      -Math.PI / 2,   // pointing up
    thrusting:  false,
    invincible: INVINCIBLE_TTL,
    hyperspaceCD: 0,
    dead:       false,
    blinkTimer: 0,
  };
}

function drawShip(s) {
  if (s.dead) return;
  // blink while invincible
  if (s.invincible > 0) {
    s.blinkTimer++;
    if (s.blinkTimer % 6 < 3) return;
  }

  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.rotate(s.angle);
  ctx.strokeStyle = '#fff';
  ctx.lineWidth   = 1.5;
  ctx.shadowColor = '#fff';
  ctx.shadowBlur  = 6;
  ctx.beginPath();
  ctx.moveTo(SHIP_SIZE,         0);
  ctx.lineTo(-SHIP_SIZE * 0.7,  SHIP_SIZE * 0.6);
  ctx.lineTo(-SHIP_SIZE * 0.4,  0);
  ctx.lineTo(-SHIP_SIZE * 0.7, -SHIP_SIZE * 0.6);
  ctx.closePath();
  ctx.stroke();

  // Thrust flame
  if (s.thrusting) {
    ctx.strokeStyle = `rgba(255,${100 + Math.random()*155 | 0},0,0.9)`;
    ctx.shadowColor = '#f80';
    ctx.shadowBlur  = 12;
    ctx.beginPath();
    ctx.moveTo(-SHIP_SIZE * 0.4,  SHIP_SIZE * 0.3);
    ctx.lineTo(-SHIP_SIZE * 0.4 - (8 + Math.random() * 14), 0);
    ctx.lineTo(-SHIP_SIZE * 0.4, -SHIP_SIZE * 0.3);
    ctx.stroke();
  }
  ctx.restore();
}

function updateShip(s) {
  if (s.dead) return;

  // Rotation
  if (keys['ArrowLeft'])  s.angle -= SHIP_ROTATE;
  if (keys['ArrowRight']) s.angle += SHIP_ROTATE;

  // Thrust
  s.thrusting = keys['ArrowUp'];
  if (s.thrusting) {
    s.vx += Math.cos(s.angle) * SHIP_THRUST;
    s.vy += Math.sin(s.angle) * SHIP_THRUST;
  }

  // Friction / drag
  s.vx *= FRICTION;
  s.vy *= FRICTION;

  // Clamp speed
  const spd = Math.hypot(s.vx, s.vy);
  if (spd > 8) { s.vx = s.vx / spd * 8; s.vy = s.vy / spd * 8; }

  // Move + wrap
  s.x = wrap(s.x + s.vx, canvas.width);
  s.y = wrap(s.y + s.vy, canvas.height);

  if (s.invincible > 0)  s.invincible--;
  if (s.hyperspaceCD > 0) s.hyperspaceCD--;
}

// ============================================================
//  Bullets
// ============================================================
function fire() {
  if (!ship || ship.dead) return;
  if (bullets.length >= MAX_BULLETS) return;
  bullets.push({
    x:   ship.x + Math.cos(ship.angle) * SHIP_SIZE,
    y:   ship.y + Math.sin(ship.angle) * SHIP_SIZE,
    vx:  Math.cos(ship.angle) * BULLET_SPEED + ship.vx,
    vy:  Math.sin(ship.angle) * BULLET_SPEED + ship.vy,
    ttl: BULLET_TTL,
  });
  playSound('fire');
}

function updateBullets() {
  for (let i = bullets.length - 1; i >= 0; i--) {
    const b = bullets[i];
    b.x = wrap(b.x + b.vx, canvas.width);
    b.y = wrap(b.y + b.vy, canvas.height);
    b.ttl--;
    if (b.ttl <= 0) bullets.splice(i, 1);
  }
}

function drawBullets() {
  ctx.fillStyle   = '#fff';
  ctx.shadowColor = '#fff';
  ctx.shadowBlur  = 8;
  for (const b of bullets) {
    ctx.beginPath();
    ctx.arc(b.x, b.y, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.shadowBlur = 0;
}

// ============================================================
//  Hyperspace
// ============================================================
function hyperspace() {
  if (!ship || ship.dead) return;
  if (ship.hyperspaceCD > 0) return;
  ship.x = Math.random() * canvas.width;
  ship.y = Math.random() * canvas.height;
  ship.vx = 0; ship.vy = 0;
  ship.invincible   = 60;
  ship.hyperspaceCD = HYPERSPACE_CD;
  spawnParticles(ship.x, ship.y, '#88f', 12, 3);
  playSound('hyperspace');
}

// ============================================================
//  Asteroids
// ============================================================
function randomAsteroidShape(radius) {
  const pts  = 10 + Math.floor(Math.random() * 5);
  const verts = [];
  for (let i = 0; i < pts; i++) {
    const angle = (i / pts) * Math.PI * 2;
    const r     = radius * (0.75 + Math.random() * 0.45);
    verts.push({ x: Math.cos(angle) * r, y: Math.sin(angle) * r });
  }
  return verts;
}

function createAsteroid(x, y, size) {
  // size: 3=large, 2=medium, 1=small
  const radii = { 3: 50, 2: 28, 1: 13 };
  const r     = radii[size];
  const speed = (0.4 + Math.random() * 0.8) * (4 - size) * 0.7;
  const angle = Math.random() * Math.PI * 2;
  return {
    x, y,
    vx:    Math.cos(angle) * speed,
    vy:    Math.sin(angle) * speed,
    spin:  (Math.random() - 0.5) * 0.03,
    angle: 0,
    size,
    radius: r,
    verts:  randomAsteroidShape(r),
  };
}

function spawnAsteroids() {
  asteroids = [];
  const count = 2 + level + Math.floor(level * 0.5);
  for (let i = 0; i < count; i++) {
    // Spawn away from the ship center
    let x, y;
    do {
      x = Math.random() * canvas.width;
      y = Math.random() * canvas.height;
    } while (Math.hypot(x - canvas.width / 2, y - canvas.height / 2) < 150);
    asteroids.push(createAsteroid(x, y, 3));
  }
}

function updateAsteroids() {
  for (const a of asteroids) {
    a.x     = wrap(a.x + a.vx, canvas.width);
    a.y     = wrap(a.y + a.vy, canvas.height);
    a.angle += a.spin;
  }
}

function drawAsteroid(a) {
  ctx.save();
  ctx.translate(a.x, a.y);
  ctx.rotate(a.angle);
  ctx.strokeStyle = '#fff';
  ctx.lineWidth   = 1.5;
  ctx.shadowColor = '#fff';
  ctx.shadowBlur  = 4;
  ctx.beginPath();
  ctx.moveTo(a.verts[0].x, a.verts[0].y);
  for (let i = 1; i < a.verts.length; i++) ctx.lineTo(a.verts[i].x, a.verts[i].y);
  ctx.closePath();
  ctx.stroke();
  ctx.restore();
}

function splitAsteroid(a) {
  const scoreMap = { 3: LARGE_AST_SCORE, 2: MED_AST_SCORE, 1: SMALL_AST_SCORE };
  addScore(scoreMap[a.size]);
  spawnParticles(a.x, a.y, '#fff', 8 + a.size * 4, a.radius * 0.4);
  playSound(a.size === 1 ? 'bangSmall' : a.size === 2 ? 'bangMedium' : 'bangLarge');

  if (a.size > 1) {
    for (let i = 0; i < 2; i++) asteroids.push(createAsteroid(a.x, a.y, a.size - 1));
  }
}

// ============================================================
//  UFO
// ============================================================
function createUFO() {
  const small  = level > 3 && Math.random() < 0.4;
  const side   = Math.random() < 0.5 ? 0 : canvas.width;
  const speed  = small ? 2.5 : 1.8;
  return {
    x:       side,
    y:       Math.random() * canvas.height * 0.8 + canvas.height * 0.1,
    vx:      side === 0 ? speed : -speed,
    vy:      0,
    small,
    radius:  small ? 14 : 22,
    fireCD:  0,
    waveTimer: 60,
  };
}

function drawUFO(u) {
  ctx.save();
  ctx.translate(u.x, u.y);
  ctx.strokeStyle = '#0ff';
  ctx.lineWidth   = 1.5;
  ctx.shadowColor = '#0ff';
  ctx.shadowBlur  = 8;
  const r = u.radius;

  ctx.beginPath();
  ctx.moveTo(-r, 0);
  ctx.lineTo(-r * 0.4, -r * 0.5);
  ctx.lineTo( r * 0.4, -r * 0.5);
  ctx.lineTo( r, 0);
  ctx.closePath();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(-r * 0.6,  0);
  ctx.lineTo(-r * 0.25, -r * 0.9);
  ctx.lineTo( r * 0.25, -r * 0.9);
  ctx.lineTo( r * 0.6,  0);
  ctx.stroke();

  ctx.beginPath();
  ctx.ellipse(0, 0, r, r * 0.3, 0, 0, Math.PI * 2);
  ctx.stroke();

  ctx.restore();
}

function updateUFO(u) {
  // Sine-wave movement
  u.waveTimer++;
  u.y += Math.sin(u.waveTimer * 0.04) * 1.2;
  u.x  = wrap(u.x + u.vx, canvas.width + u.radius * 2) - u.radius;

  // UFO fire
  u.fireCD--;
  if (u.fireCD <= 0) {
    u.fireCD = u.small ? 60 : 90;
    ufoFire(u);
  }

  // Despawn if off-screen (after crossing fully)
  if (u.x < -u.radius * 3 || u.x > canvas.width + u.radius * 3) ufo = null;
}

function ufoFire(u) {
  let angle;
  if (u.small && ship && !ship.dead) {
    // Small UFO aims at player (with slight inaccuracy)
    angle = Math.atan2(ship.y - u.y, ship.x - u.x) + (Math.random() - 0.5) * 0.4;
  } else {
    angle = Math.random() * Math.PI * 2;
  }
  bullets.push({
    x: u.x, y: u.y,
    vx: Math.cos(angle) * BULLET_SPEED * 0.8,
    vy: Math.sin(angle) * BULLET_SPEED * 0.8,
    ttl: BULLET_TTL,
    fromUFO: true,
  });
}

// ============================================================
//  Particles
// ============================================================
function spawnParticles(x, y, color, count, speed) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const spd   = Math.random() * speed;
    particles.push({
      x, y,
      vx:  Math.cos(angle) * spd,
      vy:  Math.sin(angle) * spd,
      ttl: 40 + Math.random() * 40 | 0,
      maxTTL: 80,
      color,
      size: 1 + Math.random() * 2,
    });
  }
}

function updateParticles() {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx; p.y += p.vy;
    p.vx *= 0.97; p.vy *= 0.97;
    p.ttl--;
    if (p.ttl <= 0) particles.splice(i, 1);
  }
}

function drawParticles() {
  for (const p of particles) {
    const alpha = p.ttl / p.maxTTL;
    ctx.globalAlpha = alpha;
    ctx.fillStyle   = p.color;
    ctx.shadowColor = p.color;
    ctx.shadowBlur  = 4;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.shadowBlur  = 0;
}

// ============================================================
//  Collision detection
// ============================================================
function dist(ax, ay, bx, by) { return Math.hypot(ax - bx, ay - by); }

function checkCollisions() {
  // Bullets vs Asteroids
  for (let bi = bullets.length - 1; bi >= 0; bi--) {
    const b = bullets[bi];
    if (b.fromUFO) continue;
    for (let ai = asteroids.length - 1; ai >= 0; ai--) {
      const a = asteroids[ai];
      if (dist(b.x, b.y, a.x, a.y) < a.radius) {
        bullets.splice(bi, 1);
        splitAsteroid(a);
        asteroids.splice(ai, 1);
        break;
      }
    }
  }

  // Bullets vs UFO
  if (ufo) {
    for (let bi = bullets.length - 1; bi >= 0; bi--) {
      const b = bullets[bi];
      if (b.fromUFO) continue;
      if (dist(b.x, b.y, ufo.x, ufo.y) < ufo.radius) {
        bullets.splice(bi, 1);
        addScore(ufo.small ? UFO_SCORE_SMALL : UFO_SCORE_LARGE);
        spawnParticles(ufo.x, ufo.y, '#0ff', 20, 4);
        playSound('bangMedium');
        ufo = null;
        break;
      }
    }
  }

  if (!ship || ship.dead || ship.invincible > 0) return;

  // Ship vs Asteroids
  for (const a of asteroids) {
    if (dist(ship.x, ship.y, a.x, a.y) < a.radius + SHIP_SIZE * 0.6) {
      killShip();
      return;
    }
  }

  // Ship vs UFO bullets
  for (let bi = bullets.length - 1; bi >= 0; bi--) {
    const b = bullets[bi];
    if (!b.fromUFO) continue;
    if (dist(b.x, b.y, ship.x, ship.y) < SHIP_SIZE * 0.7) {
      bullets.splice(bi, 1);
      killShip();
      return;
    }
  }

  // Ship vs UFO body
  if (ufo && dist(ship.x, ship.y, ufo.x, ufo.y) < ufo.radius + SHIP_SIZE * 0.6) {
    killShip();
  }
}

function killShip() {
  ship.dead = true;
  spawnParticles(ship.x, ship.y, '#fff', 30, 5);
  spawnParticles(ship.x, ship.y, '#f80', 15, 3);
  playSound('bangLarge');
  lives--;
  updateHUD();

  if (lives <= 0) {
    setTimeout(() => {
      if (score > highScore) { highScore = score; localStorage.setItem('asteroidsHigh', highScore); }
      gameState = 'gameover';
      showOverlay('GAME OVER', `SCORE: ${score}  |  BEST: ${highScore}`);
      ol_ctrl.style.display = 'block';
      ol_ctrl.textContent   = 'PRESS ENTER TO PLAY AGAIN';
    }, 1800);
  } else {
    setTimeout(() => {
      ship = createShip();
    }, 1800);
  }
}

// ============================================================
//  Score
// ============================================================
function addScore(n) {
  score += n;
  if (Math.floor(score / EXTRA_LIFE_AT) > Math.floor(lastExtraLife / EXTRA_LIFE_AT)) {
    lives++;
    lastExtraLife = score;
    playSound('extraLife');
  }
  updateHUD();
}

// ============================================================
//  Wrap-around helper
// ============================================================
function wrap(val, max) {
  if (val < 0)   return val + max;
  if (val >= max) return val - max;
  return val;
}

// ============================================================
//  Web Audio – synthesised sounds (no external files needed)
// ============================================================
const audioCtx = new (window.AudioContext || window.webkitAudioContext)();

function playSound(type) {
  try {
    const now = audioCtx.currentTime;
    switch (type) {
      case 'fire': {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.connect(gain); gain.connect(audioCtx.destination);
        osc.type = 'square';
        osc.frequency.setValueAtTime(800, now);
        osc.frequency.exponentialRampToValueAtTime(200, now + 0.08);
        gain.gain.setValueAtTime(0.25, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
        osc.start(now); osc.stop(now + 0.1);
        break;
      }
      case 'bangLarge': noise(now, 0.6, 0.6, 80);  break;
      case 'bangMedium': noise(now, 0.35, 0.45, 150); break;
      case 'bangSmall':  noise(now, 0.2, 0.3, 250);  break;
      case 'hyperspace': {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.connect(gain); gain.connect(audioCtx.destination);
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(400, now);
        osc.frequency.linearRampToValueAtTime(1200, now + 0.3);
        gain.gain.setValueAtTime(0.3, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
        osc.start(now); osc.stop(now + 0.35);
        break;
      }
      case 'extraLife': {
        [523, 659, 784, 1047].forEach((f, i) => {
          const osc = audioCtx.createOscillator();
          const gain = audioCtx.createGain();
          osc.connect(gain); gain.connect(audioCtx.destination);
          osc.frequency.value = f;
          gain.gain.setValueAtTime(0.2, now + i * 0.1);
          gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.1 + 0.15);
          osc.start(now + i * 0.1); osc.stop(now + i * 0.1 + 0.15);
        });
        break;
      }
    }
  } catch(e) {}
}

function noise(now, vol, dur, freq) {
  const bufLen = audioCtx.sampleRate * dur | 0;
  const buf    = audioCtx.createBuffer(1, bufLen, audioCtx.sampleRate);
  const data   = buf.getChannelData(0);
  for (let i = 0; i < bufLen; i++) data[i] = Math.random() * 2 - 1;

  const src  = audioCtx.createBufferSource();
  const filt = audioCtx.createBiquadFilter();
  const gain = audioCtx.createGain();
  src.buffer  = buf;
  filt.type   = 'lowpass';
  filt.frequency.value = freq;
  src.connect(filt); filt.connect(gain); gain.connect(audioCtx.destination);
  gain.gain.setValueAtTime(vol, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
  src.start(now); src.stop(now + dur);
}

// Heartbeat (low-high alternating thump)
let heartbeatPhase = 0;
let heartbeatTimer = 0;
let heartbeatInterval = 60;

function updateHeartbeat() {
  heartbeatTimer++;
  if (heartbeatTimer >= heartbeatInterval) {
    heartbeatTimer = 0;
    heartbeatPhase = 1 - heartbeatPhase;
    const freq = heartbeatPhase === 0 ? 82 : 62;
    const now  = audioCtx.currentTime;
    const osc  = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.connect(gain); gain.connect(audioCtx.destination);
    osc.type = 'sine';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.3, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    osc.start(now); osc.stop(now + 0.1);
    // Speed up as fewer asteroids remain
    const ratio = Math.max(0.25, (asteroids ? asteroids.length : 10) / 12);
    heartbeatInterval = Math.round(30 + 50 * ratio);
  }
}

// ============================================================
//  Stars (background)
// ============================================================
let stars = [];
function initStars() {
  stars = [];
  for (let i = 0; i < 120; i++) {
    stars.push({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      r: Math.random() * 1.2,
      a: 0.3 + Math.random() * 0.7,
    });
  }
}

function drawStars() {
  for (const s of stars) {
    ctx.globalAlpha = s.a;
    ctx.fillStyle   = '#fff';
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// ============================================================
//  Game flow
// ============================================================
function startGame() {
  score    = 0;
  lives    = 3;
  level    = 1;
  lastExtraLife = 0;
  bullets  = [];
  particles = [];
  ufo      = null;
  ufoTimer = 0;
  ufoInterval = 600 - level * 30;

  ship = createShip();
  spawnAsteroids();
  initStars();
  updateHUD();
  hideOverlay();
  gameState = 'playing';
  audioCtx.resume();
}

function nextLevel() {
  level++;
  bullets  = [];
  ufo      = null;
  ufoTimer = 0;
  ufoInterval = Math.max(200, 600 - level * 30);
  ship.invincible   = INVINCIBLE_TTL;
  ship.hyperspaceCD = 0;
  ship.vx = 0; ship.vy = 0;
  ship.x  = canvas.width  / 2;
  ship.y  = canvas.height / 2;
  spawnAsteroids();
  updateHUD();
  gameState = 'playing';
  hideOverlay();
}

// ============================================================
//  Main loop
// ============================================================
let lastTime = 0;

function loop(ts) {
  requestAnimationFrame(loop);

  // Clear
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  drawStars();

  if (gameState === 'title') {
    drawParticles(); updateParticles();
    return;
  }
  if (gameState === 'gameover') {
    drawParticles(); updateParticles();
    return;
  }
  if (gameState === 'paused') {
    // Draw static state
    for (const a of asteroids) drawAsteroid(a);
    drawBullets();
    if (ship && !ship.dead) drawShip(ship);
    if (ufo) drawUFO(ufo);
    drawParticles();
    return;
  }

  // --- PLAYING ---

  // UFO spawn
  ufoTimer++;
  if (!ufo && ufoTimer >= ufoInterval) {
    ufoTimer = 0;
    ufoInterval = Math.max(200, 600 - level * 30);
    ufo = createUFO();
  }

  updateShip(ship);
  updateBullets();
  updateAsteroids();
  if (ufo) updateUFO(ufo);
  updateParticles();
  checkCollisions();
  updateHeartbeat();

  // Draw
  for (const a of asteroids) drawAsteroid(a);
  drawBullets();
  if (!ship.dead) drawShip(ship);
  if (ufo) drawUFO(ufo);
  drawParticles();

  // Level clear
  if (asteroids.length === 0 && !ufo && gameState === 'playing') {
    if (!ship.dead) {
      gameState = 'levelclear';
      levelClearTimer = 0;
      showOverlay(`LEVEL ${level} CLEAR`, 'PRESS ENTER FOR NEXT LEVEL');
      document.addEventListener('keydown', function onEnter(e) {
        if (e.code === 'Enter') { document.removeEventListener('keydown', onEnter); nextLevel(); }
      }, { once: false });
      // Auto-advance after 3 seconds
      setTimeout(() => { if (gameState === 'levelclear') nextLevel(); }, 3000);
    }
  }
}

// ============================================================
//  Init
// ============================================================
initStars();
showOverlay('ASTEROIDS', 'PRESS ENTER TO START', true);
requestAnimationFrame(loop);
