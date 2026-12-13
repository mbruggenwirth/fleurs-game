// ─────────────────────────────────────────────────────────────
//  Unicorn Eiland — het spel zelf
//  1. Vliegen over het eiland en muntjes pakken (links/rechts)
//  2. Na genoeg muntjes komt de vuurspuwende draak (eindbaas)
//  3. SPATIE = charge met de hoorn = ijs-aanval. 3x raak = gewonnen!
// ─────────────────────────────────────────────────────────────
import * as S from "./sprites.js";
import { sfx } from "../sound.js";

// ─── Instellingen (lekker mee spelen!) ───────────────────────
export const SETTINGS = {
  coinsNeeded: 20,   // hoeveel muntjes voordat de draak komt
  hearts: 3,         // levens tijdens het draakgevecht
  dragonHp: 3,       // hoe vaak je de draak moet prikken
  playerSpeed: 95,   // hoe snel de unicorn opzij vliegt
  chargeSpeed: 240,  // hoe snel de charge gaat
  chargeHelp: 70,    // hoe sterk de charge vanzelf naar de draak buigt (0 = geen hulp)
  fireSpeed: 55,     // hoe snel de vuurballen gaan
};

const W = 160;
const H = 240;
const PLAYER_Y = H - 40;

// ─── Hulpjes ─────────────────────────────────────────────────
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rand = (a, b) => a + Math.random() * (b - a);
const hash = (n, seed = 0) => {
  const s = Math.sin(n * 127.1 + seed * 311.7) * 43758.5453;
  return s - Math.floor(s);
};

function makeSprite(rows, swap = {}) {
  const w = Math.max(...rows.map((r) => r.length));
  const c = document.createElement("canvas");
  c.width = w;
  c.height = rows.length;
  const g = c.getContext("2d");
  rows.forEach((row, y) =>
    [...row].forEach((ch, x) => {
      const col = S.PALETTE[swap[ch] ?? ch];
      if (col) {
        g.fillStyle = col;
        g.fillRect(x, y, 1, 1);
      }
    })
  );
  return c;
}

// ─── Opzet ───────────────────────────────────────────────────
let canvas, ctx, spr, ui;
let state = null;
let running = false;
let lastTime = 0;
const keys = new Set();

export function initGame() {
  canvas = document.getElementById("game");
  canvas.width = W;
  canvas.height = H;
  ctx = canvas.getContext("2d");
  ctx.imageSmoothingEnabled = false;

  spr = {
    unicorn: [makeSprite(S.UNICORN_A), makeSprite(S.UNICORN_B)],
    coin: S.COIN.map((f) => makeSprite(f)),
    dragon: makeSprite(S.DRAGON),
    dragonFrozen: makeSprite(S.DRAGON, S.FROZEN_SWAP),
    fire: makeSprite(S.FIREBALL),
  };

  ui = {
    coins: document.getElementById("hud-coins"),
    hearts: document.getElementById("hud-hearts"),
    dragon: document.getElementById("hud-dragon"),
    message: document.getElementById("message"),
    messageText: document.getElementById("message-text"),
    messageButton: document.getElementById("message-button"),
    iceButton: document.getElementById("btn-ice"),
  };

  // Toetsenbord
  window.addEventListener("keydown", (e) => {
    if (!running) return;
    if (["ArrowLeft", "KeyA"].includes(e.code)) keys.add("left");
    if (["ArrowRight", "KeyD"].includes(e.code)) keys.add("right");
    if (e.code === "Space") {
      e.preventDefault();
      tryCharge();
    }
  });
  window.addEventListener("keyup", (e) => {
    if (["ArrowLeft", "KeyA"].includes(e.code)) keys.delete("left");
    if (["ArrowRight", "KeyD"].includes(e.code)) keys.delete("right");
  });

  // Aanraakknoppen (tablet)
  const hold = (id, key) => {
    const el = document.getElementById(id);
    el.addEventListener("pointerdown", (e) => { e.preventDefault(); keys.add(key); });
    ["pointerup", "pointerleave", "pointercancel"].forEach((ev) =>
      el.addEventListener(ev, () => keys.delete(key))
    );
  };
  hold("btn-left", "left");
  hold("btn-right", "right");
  ui.iceButton.addEventListener("pointerdown", (e) => { e.preventDefault(); tryCharge(); });

  ui.messageButton.addEventListener("click", () => startGame());

  window.addEventListener("resize", fitCanvas);
  fitCanvas();
}

// Canvas groot maken met scherpe pixels (hele vermenigvuldiging)
function fitCanvas() {
  const scale = Math.max(1, Math.floor(Math.min(window.innerWidth / W, window.innerHeight / H)));
  canvas.style.width = `${W * scale}px`;
  canvas.style.height = `${H * scale}px`;
}

export function startGame() {
  state = {
    phase: "fly", // fly → bossIntro → boss → win   (of oops)
    t: 0,
    scroll: 0,
    speed: 30,
    coins: 0,
    hearts: SETTINGS.hearts,
    player: { x: W / 2, y: PLAYER_Y, mode: "normal", invuln: 0, cooldown: 0 },
    coinList: [],
    coinTimer: 0,
    dragon: null,
    fireballs: [],
    particles: [],
    phaseTimer: 0,
  };
  hideMessage();
  updateHud();
  if (!running) {
    running = true;
    lastTime = performance.now();
    requestAnimationFrame(loop);
  }
}

// Handig om te testen in de browserconsole: __fleur.state.coins = 19
window.__fleur = { get state() { return state; }, SETTINGS };

export function stopGame() {
  running = false;
  keys.clear();
}

function loop(now) {
  if (!running) return;
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  update(dt);
  draw();
  requestAnimationFrame(loop);
}

// ─── Het eiland ──────────────────────────────────────────────
function islandAt(wy) {
  const cx = W / 2 + Math.sin(wy * 0.011) * 14;
  const hw = 54 + Math.sin(wy * 0.021) * 12 + Math.sin(wy * 0.057) * 5;
  return { cx, hw };
}

// ─── Update ──────────────────────────────────────────────────
function update(dt) {
  const s = state;
  s.t += dt;
  s.scroll += s.speed * dt;

  updatePlayer(dt);
  if (s.phase === "fly") updateCoins(dt);
  updateDragon(dt);
  updateFireballs(dt);
  updateParticles(dt);

  // Fase-wissels met een timer
  if (s.phaseTimer > 0) {
    s.phaseTimer -= dt;
    if (s.phaseTimer <= 0) {
      if (s.phase === "bossIntro") {
        s.phase = "boss";
        showMessage("Druk op SPATIE\nvoor een ijs-aanval! ❄️", { duration: 2.5 });
      } else if (s.phase === "oops") {
        restartBoss();
      }
    }
  }
  if (s.messageTimer > 0) {
    s.messageTimer -= dt;
    if (s.messageTimer <= 0) hideMessage();
  }
  ui.iceButton.classList.toggle("ready", s.phase === "boss" && s.player.mode === "normal");
}

function updatePlayer(dt) {
  const p = state.player;
  let dir = 0;
  if (keys.has("left")) dir -= 1;
  if (keys.has("right")) dir += 1;
  if (p.mode !== "charge" && state.phase !== "win") p.x += dir * SETTINGS.playerSpeed * dt;
  p.x = clamp(p.x, 8, W - 8);
  if (p.invuln > 0) p.invuln -= dt;
  if (p.cooldown > 0) p.cooldown -= dt;

  if (p.mode === "charge") {
    p.y -= SETTINGS.chargeSpeed * dt;
    const d = state.dragon;
    // een beetje hulp: de charge buigt mee naar de draak
    if (d) p.x += clamp(d.x - p.x, -1, 1) * Math.min(Math.abs(d.x - p.x), SETTINGS.chargeHelp * dt);
    if (d && d.hp > 0 && Math.abs(p.x - d.x) < 18 && p.y - 8 < d.y + 10) {
      hitDragon();
      p.mode = "return";
    } else if (p.y < 6) {
      p.mode = "return";
    }
    // ijs-spoor
    for (let i = 0; i < 3; i++)
      addParticle(p.x + rand(-3, 3), p.y + rand(0, 10), 0, 20, 0.4, Math.random() < 0.5 ? S.PALETTE.B : S.PALETTE.W);
  } else if (p.mode === "return") {
    p.y += 140 * dt;
    if (p.y >= PLAYER_Y) {
      p.y = PLAYER_Y;
      p.mode = "normal";
      p.cooldown = 0.3;
    }
  } else if (Math.random() < 0.6) {
    // glitterspoor
    addParticle(p.x + rand(-2, 2), p.y + 8, 0, state.speed + 25, 0.5,
      Math.random() < 0.5 ? S.PALETTE.P : S.PALETTE.Y);
  }
}

function tryCharge() {
  const p = state?.player;
  if (!p || state.phase !== "boss") return;
  if (p.mode !== "normal" || p.cooldown > 0) return;
  p.mode = "charge";
  sfx.charge();
}

function updateCoins(dt) {
  const s = state;
  s.coinTimer -= dt;
  if (s.coinTimer <= 0) {
    s.coinTimer = 0.55;
    const { cx, hw } = islandAt(-8 - s.scroll);
    s.coinList.push({ x: clamp(cx + rand(-1, 1) * (hw - 12), 8, W - 8), y: -8 });
  }
  const p = s.player;
  for (const c of s.coinList) {
    c.y += s.speed * dt;
    if (Math.abs(c.x - p.x) < 9 && Math.abs(c.y - p.y) < 10) {
      c.taken = true;
      s.coins++;
      sfx.coin();
      for (let i = 0; i < 8; i++)
        addParticle(c.x, c.y, rand(-40, 40), rand(-40, 40), 0.4, S.PALETTE.Y);
      updateHud();
      if (s.coins >= SETTINGS.coinsNeeded) startBossIntro();
    }
  }
  s.coinList = s.coinList.filter((c) => !c.taken && c.y < H + 10);
}

function startBossIntro() {
  const s = state;
  s.phase = "bossIntro";
  s.phaseTimer = 2.5;
  s.speed = 15;
  s.coinList = [];
  s.dragon = { x: W / 2, y: -20, hp: SETTINGS.dragonHp, frozen: 0, fireTimer: 1.2, wave: 0 };
  sfx.dragon();
  showMessage("Pas op!\nEen vuurdraak! 🐉🔥");
  updateHud();
}

function restartBoss() {
  const s = state;
  s.hearts = SETTINGS.hearts;
  s.fireballs = [];
  s.player.invuln = 1.5;
  s.dragon.hp = SETTINGS.dragonHp;
  s.dragon.frozen = 0;
  s.dragon.fireTimer = 1.5;
  s.phase = "boss";
  hideMessage();
  updateHud();
}

function updateDragon(dt) {
  const d = state.dragon;
  if (!d) return;
  const s = state;
  if (s.phase === "bossIntro") {
    d.y += (36 - d.y) * Math.min(1, dt * 2);
    return;
  }
  if (s.phase === "win") {
    d.y -= 12 * dt;
    if (Math.random() < 0.3) addParticle(d.x + rand(-12, 12), d.y + rand(-10, 10), 0, -10, 0.8, S.PALETTE.B);
    return;
  }
  if (s.phase !== "boss") return;
  if (d.frozen > 0) {
    d.frozen -= dt;
    return;
  }
  const angry = SETTINGS.dragonHp - d.hp; // hoe vaker geraakt, hoe sneller
  d.wave += dt * (0.9 + angry * 0.35);
  d.x = W / 2 + Math.sin(d.wave) * (W / 2 - 22);
  d.fireTimer -= dt;
  if (d.fireTimer <= 0) {
    d.fireTimer = 1.6 - angry * 0.3;
    const p = s.player;
    s.fireballs.push({
      x: d.x,
      y: d.y + 12,
      vx: clamp((p.x - d.x) * 0.4, -30, 30),
      vy: SETTINGS.fireSpeed + angry * 8,
    });
    sfx.fire();
  }
}

function hitDragon() {
  const s = state;
  const d = s.dragon;
  d.hp--;
  d.frozen = 1.2;
  s.fireballs = [];
  sfx.ice();
  for (let i = 0; i < 30; i++)
    addParticle(d.x, d.y + 6, rand(-70, 70), rand(-70, 50), rand(0.4, 0.9),
      Math.random() < 0.5 ? S.PALETTE.B : S.PALETTE.W);
  updateHud();
  if (d.hp <= 0) {
    s.phase = "win";
    s.speed = 30;
    sfx.win();
    showMessage("Gewonnen! 🎉\nDe draak is bevroren! ❄️", { button: "Nog een keer!" });
  }
}

function updateFireballs(dt) {
  const s = state;
  const p = s.player;
  for (const f of s.fireballs) {
    f.x += f.vx * dt;
    f.y += f.vy * dt;
    if (Math.random() < 0.5) addParticle(f.x, f.y - 3, 0, -5, 0.25, S.PALETTE.O);
    if (s.phase === "boss" && p.mode === "normal" && p.invuln <= 0 &&
        Math.abs(f.x - p.x) < 6 && Math.abs(f.y - p.y) < 7) {
      f.gone = true;
      playerHit();
    }
  }
  s.fireballs = s.fireballs.filter((f) => !f.gone && f.y < H + 10);
}

function playerHit() {
  const s = state;
  s.hearts--;
  s.player.invuln = 1.5;
  sfx.ouch();
  for (let i = 0; i < 12; i++)
    addParticle(s.player.x, s.player.y, rand(-50, 50), rand(-50, 50), 0.5, S.PALETTE.O);
  updateHud();
  if (s.hearts <= 0) {
    s.phase = "oops";
    s.phaseTimer = 2.5;
    s.fireballs = [];
    showMessage("Oei! Au, heet! 🔥\nProbeer het nog eens!");
  }
}

function addParticle(x, y, vx, vy, life, color) {
  state.particles.push({ x, y, vx, vy, life, max: life, color });
}
function updateParticles(dt) {
  for (const q of state.particles) {
    q.x += q.vx * dt;
    q.y += q.vy * dt;
    q.life -= dt;
  }
  state.particles = state.particles.filter((q) => q.life > 0);
}

// ─── Tekenen ─────────────────────────────────────────────────
function draw() {
  drawBackground();
  const s = state;

  // muntjes
  const coinFrame = Math.floor(s.t * 8) % 4;
  for (const c of s.coinList)
    ctx.drawImage(spr.coin[coinFrame], Math.round(c.x - 3), Math.round(c.y - 3));

  // draak
  const d = s.dragon;
  if (d) {
    const bob = Math.round(Math.sin(s.t * 4) * 1.5);
    const img = d.frozen > 0 || s.phase === "win" ? spr.dragonFrozen : spr.dragon;
    ctx.drawImage(img, Math.round(d.x - 12), Math.round(d.y - 11 + bob));
    // gloed in de bek vlak voor het vuurspugen
    if (s.phase === "boss" && d.frozen <= 0 && d.fireTimer < 0.35) {
      ctx.fillStyle = Math.floor(s.t * 20) % 2 ? S.PALETTE.Y : S.PALETTE.O;
      ctx.fillRect(Math.round(d.x - 1), Math.round(d.y + 11 + bob), 3, 2);
    }
  }

  // vuurballen
  for (const f of s.fireballs) ctx.drawImage(spr.fire, Math.round(f.x - 2), Math.round(f.y - 2));

  // unicorn (knippert als ze geraakt is)
  const p = s.player;
  if (!(p.invuln > 0 && Math.floor(s.t * 12) % 2)) {
    const frame = Math.floor(s.t * (p.mode === "charge" ? 16 : 6)) % 2;
    ctx.drawImage(spr.unicorn[frame], Math.round(p.x - 7), Math.round(p.y - 8));
    if (p.mode === "charge") {
      // ijs-hoorn
      ctx.fillStyle = S.PALETTE.B;
      ctx.fillRect(Math.round(p.x - 1), Math.round(p.y - 12), 1, 4);
      ctx.fillRect(Math.round(p.x + 1), Math.round(p.y - 12), 1, 4);
      ctx.fillStyle = S.PALETTE.W;
      ctx.fillRect(Math.round(p.x), Math.round(p.y - 13), 1, 5);
    }
  }

  // deeltjes
  for (const q of s.particles) {
    ctx.globalAlpha = Math.max(0, q.life / q.max);
    ctx.fillStyle = q.color;
    ctx.fillRect(Math.round(q.x), Math.round(q.y), 1, 1);
  }
  ctx.globalAlpha = 1;
}

function drawBackground() {
  const s = state;
  // zee
  ctx.fillStyle = "#4fb6e8";
  ctx.fillRect(0, 0, W, H);
  // golfjes
  ctx.fillStyle = "#86d4f7";
  const wscroll = s.scroll * 0.6;
  for (let y = (wscroll % 16) - 16; y < H; y += 16) {
    const k = Math.round((y - wscroll) / 16);
    for (let i = 0; i < 4; i++) {
      const x = Math.floor(hash(k, i) * W);
      ctx.fillRect(x, Math.round(y), 4, 1);
      ctx.fillRect(x + 1, Math.round(y) - 1, 2, 1);
    }
  }

  // eiland, in blokjes van 4 pixels hoog
  for (let y = (s.scroll % 4) - 4; y < H; y += 4) {
    const wy = Math.round(y - s.scroll);
    const { cx, hw } = islandAt(wy);
    const yy = Math.round(y);
    ctx.fillStyle = "#c8f0ff"; // schuim
    ctx.fillRect(Math.round(cx - hw - 7), yy, Math.round(2 * hw + 14), 4);
    ctx.fillStyle = "#f4d58d"; // zand
    ctx.fillRect(Math.round(cx - hw - 4), yy, Math.round(2 * hw + 8), 4);
    ctx.fillStyle = "#6cc96c"; // gras
    ctx.fillRect(Math.round(cx - hw), yy, Math.round(2 * hw), 4);
  }

  // bomen en bloemetjes
  for (let y = (s.scroll % 12) - 12; y < H + 12; y += 12) {
    const k = Math.round((y - s.scroll) / 12);
    if (hash(k, 1) > 0.65) continue;
    const { cx, hw } = islandAt(Math.round(y - s.scroll));
    const x = Math.round(cx + (hash(k, 2) * 2 - 1) * (hw - 10));
    const yy = Math.round(y);
    if (hash(k, 3) < 0.45) drawTree(x, yy);
    else drawFlower(x, yy, hash(k, 4) < 0.5 ? S.PALETTE.P : S.PALETTE.p);
  }
}

function drawTree(x, y) {
  ctx.fillStyle = "#3a9a46";
  ctx.fillRect(x - 3, y - 2, 7, 5);
  ctx.fillRect(x - 2, y - 3, 5, 7);
  ctx.fillStyle = "#5fbf5f";
  ctx.fillRect(x - 2, y - 2, 2, 2);
}

function drawFlower(x, y, color) {
  ctx.fillStyle = color;
  ctx.fillRect(x - 1, y, 3, 1);
  ctx.fillRect(x, y - 1, 1, 3);
  ctx.fillStyle = S.PALETTE.Y;
  ctx.fillRect(x, y, 1, 1);
}

// ─── HUD en berichten ────────────────────────────────────────
function updateHud() {
  const s = state;
  ui.coins.textContent = `🪙 ${s.coins} / ${SETTINGS.coinsNeeded}`;
  const bossTime = s.dragon !== null;
  ui.hearts.style.display = bossTime ? "" : "none";
  ui.dragon.style.display = bossTime ? "" : "none";
  ui.hearts.textContent = "❤️".repeat(Math.max(0, s.hearts)) + "🤍".repeat(SETTINGS.hearts - Math.max(0, s.hearts));
  if (s.dragon)
    ui.dragon.textContent = "🐉 " + "🔥".repeat(s.dragon.hp) + "❄️".repeat(SETTINGS.dragonHp - s.dragon.hp);
}

function showMessage(text, { duration = 0, button = null } = {}) {
  ui.messageText.textContent = text;
  ui.messageButton.textContent = button ?? "";
  ui.messageButton.style.display = button ? "" : "none";
  ui.message.classList.add("show");
  state.messageTimer = duration;
}

function hideMessage() {
  ui.message.classList.remove("show");
  if (state) state.messageTimer = 0;
}
