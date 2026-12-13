// ─────────────────────────────────────────────────────────────
//  Unicorn Eiland — 3D-versie (Three.js)
//  Camera schuin van bovenaf, pastel- en regenboogwereld.
//  1. Vlieg over het eiland en pak de muntjes (◂ ▸ of A/D)
//  2. Na genoeg muntjes komt de vuurspuwende draak
//  3. SPATIE = charge met de hoorn = ijs-aanval. 3x raak = gewonnen!
// ─────────────────────────────────────────────────────────────
import * as THREE from "three";
import { sfx } from "./sound.js";

// ─── Instellingen (lekker mee spelen!) ───────────────────────
export const SETTINGS = {
  coinsNeeded: 20,  // muntjes voordat de draak komt
  hearts: 3,        // levens tijdens het draakgevecht
  dragonHp: 3,      // hoe vaak je de draak moet prikken
  flySpeed: 14,     // hoe snel de unicorn vooruit vliegt
  sideSpeed: 17,    // hoe snel ze opzij vliegt
  fireSpeed: 14,    // hoe snel de vuurballen gaan
  fireEvery: 1.6,   // seconden tussen vuurballen
  chargeSpeed: 48,  // snelheid van de ijs-charge
  chargeHelp: 10,   // hoe sterk de charge naar de draak buigt
  input: "toetsenbord", // "toetsenbord" of "controller" (kies je in het menu)
};

export const LEVELS = {
  MAKKELIJK: { fireSpeed: 10, fireEvery: 2.1, hearts: 5 },
  NORMAAL: { fireSpeed: 14, fireEvery: 1.6, hearts: 3 },
  PITTIG: { fireSpeed: 19, fireEvery: 1.2, hearts: 3 },
};

// ─── Kleuren ─────────────────────────────────────────────────
const RAINBOW = ["#ff5f8f", "#ff9f5a", "#ffd84d", "#6fdc8c", "#5ab8ff", "#a979ff"];
const BLOSSOM = ["#ff9ccf", "#c9a3ff", "#ffc3a1", "#ffb3e0", "#b7a6ff"];
const CRYSTAL = ["#ffb3e0", "#b8e8ff", "#d9c2ff", "#c2ffe4", "#fff0a8"];
const ICE = new THREE.Color("#bdefff");

const FLY_Y = 5;
const DRAGON_AHEAD = 26;
const CHUNK_L = 60, CHUNK_W = 170, SEG_X = 68, SEG_Z = 24, N_CHUNKS = 4;

// ─── Hulpjes ─────────────────────────────────────────────────
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const pad = (n) => String(n).padStart(2, "0");
function hash2(x, z) { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); }
function noise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash2(xi, zi), b = hash2(xi + 1, zi), c = hash2(xi, zi + 1), d = hash2(xi + 1, zi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const fbm = (x, z) => noise(x, z) * 0.55 + noise(x * 2.03, z * 2.03) * 0.3 + noise(x * 4.1, z * 4.1) * 0.15;

// ─── Het eiland ──────────────────────────────────────────────
const pathCenter = (z) => Math.sin(z * 0.018) * 10 + Math.sin(z * 0.041) * 4;
const roadX = (z) => pathCenter(z) + Math.sin(z * 0.05 + 1) * 7;
const halfWidth = (z) => 24 + Math.sin(z * 0.03) * 5;
function groundHeight(x, z) {
  const d = Math.abs(x - pathCenter(z));
  const hw = halfWidth(z);
  const land = 1 - smooth(hw - 5, hw + 3, d);
  let h = land * (0.5 + fbm(x * 0.08, z * 0.08) * 1.4) - (1 - land) * 1.5;
  if (d > hw + 5) h = Math.max(h, (fbm(x * 0.05 + 40, z * 0.05) - 0.62) * 14); // kleine eilandjes
  return h;
}

const mat = (color, extra = {}) =>
  new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.7, ...extra });

function glowTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d");
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, "rgba(255,255,255,1)");
  gr.addColorStop(0.35, "rgba(255,255,255,0.5)");
  gr.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

// ─── Variabelen ──────────────────────────────────────────────
let renderer, scene, camera, sun, water, glowTex;
let chunks = [], clouds = [];
let unicorn, dragonModel, particles, trail, chargeGlow;
let ui, state, camX = 0, last = 0;
const keys = new Set();
const dummy = new THREE.Object3D();
const tmp = new THREE.Vector3();

// ─── Opstarten ───────────────────────────────────────────────
export function initGame() {
  const canvas = document.getElementById("scene");
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.NeutralToneMapping;

  scene = new THREE.Scene();
  scene.background = new THREE.Color("#ffd9ec");
  scene.fog = new THREE.Fog("#ffd9ec", 75, 135);
  camera = new THREE.PerspectiveCamera(45, 1, 1, 300);
  glowTex = glowTexture();

  scene.add(new THREE.HemisphereLight("#fff3fb", "#bdefff", 1.3));
  sun = new THREE.DirectionalLight("#fff1e2", 2.3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -55, right: 55, top: 55, bottom: -55, near: 1, far: 120 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  scene.add(sun, sun.target);

  water = new THREE.Mesh(
    new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: "#8ee6f2", roughness: 0.25 })
  );
  water.receiveShadow = true;
  scene.add(water);

  buildChunks();
  buildClouds();
  unicorn = buildUnicorn();
  scene.add(unicorn.group);
  dragonModel = buildDragon();
  dragonModel.group.visible = false;
  scene.add(dragonModel.group);
  particles = buildParticles();
  trail = buildTrail();
  chargeGlow = makeGlow("#7fd8ff", 9);
  scene.add(chargeGlow);

  ui = {
    menu: document.getElementById("menu"),
    hud: document.getElementById("hud"),
    coins: document.getElementById("hud-coins"),
    bar: document.getElementById("hud-bar"),
    dragonBox: document.getElementById("hud-dragon-box"),
    dragon: document.getElementById("hud-dragon"),
    hearts: document.getElementById("hud-hearts"),
    objective: document.getElementById("hud-objective"),
    msg: document.getElementById("message"),
    msgTitle: document.getElementById("message-title"),
    msgSub: document.getElementById("message-sub"),
    msgButton: document.getElementById("message-button"),
    iceButton: document.getElementById("btn-ice"),
  };

  setupInput();
  window.addEventListener("resize", resize);
  resize();
  state = newState("menu");
  requestAnimationFrame(loop);
}

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.fov = camera.aspect < 1 ? 62 : 45; // staand scherm: wat meer zien
  camera.updateProjectionMatrix();
}

function setupInput() {
  window.addEventListener("keydown", (e) => {
    if (["ArrowLeft", "KeyA"].includes(e.code)) keys.add("left");
    if (["ArrowRight", "KeyD"].includes(e.code)) keys.add("right");
    if (state.phase === "menu") {
      if (["ArrowUp", "KeyW"].includes(e.code)) { e.preventDefault(); menuEvent("up"); }
      if (["ArrowDown", "KeyS"].includes(e.code)) { e.preventDefault(); menuEvent("down"); }
      if (e.code === "Space" || e.code === "Enter") { e.preventDefault(); menuEvent("select"); }
      return;
    }
    if (e.code === "Space") { e.preventDefault(); tryCharge(); }
    if (e.code === "Enter" && state.phase === "win") startGame();
    if (e.code === "Escape") goToMenu();
  });
  window.addEventListener("keyup", (e) => {
    if (["ArrowLeft", "KeyA"].includes(e.code)) keys.delete("left");
    if (["ArrowRight", "KeyD"].includes(e.code)) keys.delete("right");
  });
  const hold = (id, key) => {
    const el = document.getElementById(id);
    el.addEventListener("pointerdown", (e) => { e.preventDefault(); keys.add(key); });
    ["pointerup", "pointerleave", "pointercancel"].forEach((ev) => el.addEventListener(ev, () => keys.delete(key)));
  };
  hold("btn-left", "left");
  hold("btn-right", "right");
  ui.iceButton.addEventListener("pointerdown", (e) => { e.preventDefault(); tryCharge(); });
  ui.msgButton.addEventListener("click", () => startGame());
  document.getElementById("home-button").addEventListener("click", () => goToMenu());
}

// ─── Spelstatus ──────────────────────────────────────────────
function newState(phase) {
  const prev = state?.player;
  return {
    phase, // menu → fly → bossIntro → boss → win  (of oops)
    t: 0,
    coins: 0,
    hearts: SETTINGS.hearts,
    coinList: [],
    coinTimer: 0.5,
    fireballs: [],
    dragon: null,
    phaseTimer: 0,
    messageTimer: 0,
    shake: 0,
    player: {
      x: prev?.x ?? 0, vx: 0, baseZ: prev?.baseZ ?? 0, offset: 0,
      mode: "normal", invuln: 0, cooldown: 0, bank: 0,
    },
  };
}

function clearObjects() {
  if (!state) return;
  state.coinList.forEach((c) => scene.remove(c.mesh));
  state.fireballs.forEach((f) => { scene.remove(f.group); scene.remove(f.decal); });
  dragonModel.group.visible = false;
}

export function startGame() {
  clearObjects();
  state = newState("fly");
  ui.menu.classList.remove("active");
  ui.hud.classList.add("active");
  hideMessage();
  updateHud();
}

export function goToMenu() {
  if (state.phase === "menu") return;
  clearObjects();
  state = newState("menu");
  ui.hud.classList.remove("active");
  ui.menu.classList.add("active");
  hideMessage();
  document.dispatchEvent(new CustomEvent("unicorn-menu"));
}

export function getRecord() {
  try { return Number(localStorage.getItem("unicorn-eiland-draken") || 0); } catch { return 0; }
}
function addRecord() {
  try { localStorage.setItem("unicorn-eiland-draken", String(getRecord() + 1)); } catch { /* niks */ }
}

// Handig om te testen in de browserconsole: __fleur.state.coins = 19
window.__fleur = { get state() { return state; }, SETTINGS };

// ─── Controller (PlayStation, Xbox, ...) ─────────────────────
// Knoppen in de "standaard" indeling van de browser:
const PAD = { CROSS: 0, CIRCLE: 1, OPTIONS: 9, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };
const padPrev = { buttons: [], y: 0 };

function getPad() {
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  for (const p of pads) if (p && p.connected) return p;
  return null;
}
export const controllerConnected = () => !!getPad();
export function setInputMode(mode) { SETTINGS.input = mode; }
const chargeKeyName = () => (SETTINGS.input === "controller" ? "✕" : "SPATIE");

function pollPad() {
  const out = { x: 0, pressed: new Set() };
  const pad = getPad();
  if (!pad) return out;
  let x = pad.axes[0] || 0;
  if (Math.abs(x) < 0.25) x = 0;
  if (pad.buttons[PAD.LEFT]?.pressed) x = -1;
  if (pad.buttons[PAD.RIGHT]?.pressed) x = 1;
  out.x = x;
  pad.buttons.forEach((b, i) => {
    if (b.pressed && !padPrev.buttons[i]) out.pressed.add(i);
    padPrev.buttons[i] = b.pressed;
  });
  // stick omhoog/omlaag telt in het menu als ▲▼
  const y = pad.axes[1] || 0;
  const yDir = y < -0.6 ? -1 : y > 0.6 ? 1 : 0;
  if (yDir && yDir !== padPrev.y) out.pressed.add(yDir < 0 ? PAD.UP : PAD.DOWN);
  padPrev.y = yDir;
  return out;
}

function handlePadButtons(pad) {
  const has = (b) => pad.pressed.has(b);
  if (state.phase === "menu") {
    if (has(PAD.UP)) menuEvent("up");
    if (has(PAD.DOWN)) menuEvent("down");
    if (has(PAD.CROSS) || has(PAD.OPTIONS)) menuEvent("select");
    return;
  }
  if (has(PAD.CROSS)) {
    if (state.phase === "win") startGame();
    else tryCharge();
  }
  if (has(PAD.OPTIONS) || has(PAD.CIRCLE) && state.phase === "win") goToMenu();
}

// Trillen (werkt in Chrome/Edge, niet in elke browser)
function rumble(strong, weak, ms) {
  if (SETTINGS.input !== "controller") return;
  try {
    getPad()?.vibrationActuator?.playEffect("dual-rumble", {
      duration: ms, strongMagnitude: strong, weakMagnitude: weak,
    });
  } catch { /* geen trilfunctie */ }
}

function menuEvent(type) {
  document.dispatchEvent(new CustomEvent("menu-input", { detail: type }));
}

// ─── Hoofdlus ────────────────────────────────────────────────
function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000 || 0);
  last = now;
  update(dt);
  renderer.render(scene, camera);
  requestAnimationFrame(loop);
}

function update(dt) {
  const s = state, p = s.player;
  const pad = pollPad();
  handlePadButtons(pad);
  if (state !== s) return; // er is net een nieuw spel of het menu gestart
  s.t += dt;
  p.baseZ -= SETTINGS.flySpeed * (s.phase === "menu" ? 0.7 : 1) * dt;
  const pc = pathCenter(p.baseZ);

  // sturen
  let dir = 0;
  if (s.phase === "menu") dir = clamp((roadX(p.baseZ - 6) - p.x) * 0.25, -1, 1);
  else {
    if (keys.has("left")) dir -= 1;
    if (keys.has("right")) dir += 1;
    dir = clamp(dir + pad.x, -1, 1); // controller: linker stick of pijltjes
  }
  const targetVx = p.mode === "charge" ? 0 : dir * SETTINGS.sideSpeed;
  p.vx += (targetVx - p.vx) * Math.min(1, dt * 7);
  p.x = clamp(p.x + p.vx * dt, pc - 22, pc + 22);
  p.bank += ((-p.vx / SETTINGS.sideSpeed) * 0.5 - p.bank) * Math.min(1, dt * 6);
  if (p.invuln > 0) p.invuln -= dt;
  if (p.cooldown > 0) p.cooldown -= dt;

  updateCharge(dt);
  if (s.phase === "fly") updateCoins(dt);
  updateDragon(dt);
  updateFireballs(dt);
  updateTimers(dt);
  placeUnicorn();
  updateTrail();
  updateParticles(dt);
  updateWorld(dt);
  updateCamera(dt);
  ui.iceButton.classList.toggle("ready", s.phase === "boss" && p.mode === "normal");
}

function updateTimers(dt) {
  const s = state;
  if (s.phaseTimer > 0) {
    s.phaseTimer -= dt;
    if (s.phaseTimer <= 0) {
      if (s.phase === "bossIntro") {
        s.phase = "boss";
        showMessage(`DRUK OP ${chargeKeyName()}`, "VOOR EEN IJS-AANVAL ❄", { duration: 2.6 });
      } else if (s.phase === "oops") restartBoss();
    }
  }
  if (s.messageTimer > 0) {
    s.messageTimer -= dt;
    if (s.messageTimer <= 0) hideMessage();
  }
}

// ─── Unicorn ─────────────────────────────────────────────────
function placeUnicorn() {
  const s = state, p = s.player, g = unicorn.group;
  g.position.set(p.x, FLY_Y + Math.sin(s.t * 2.2) * 0.35, p.baseZ + p.offset);
  g.rotation.set(p.mode === "charge" ? -0.15 : 0.05, 0, p.bank);
  const flap = Math.sin(s.t * (p.mode === "charge" ? 22 : 9)) * 0.55;
  unicorn.wings[0].rotation.z = -flap;
  unicorn.wings[1].rotation.z = flap;
  g.visible = !(p.invuln > 0 && Math.floor(s.t * 12) % 2);
  unicorn.hornMat.emissive.set(p.mode === "charge" ? "#7fd8ff" : "#ffb300");
  unicorn.hornMat.emissiveIntensity = p.mode === "charge" ? 1.5 : 0.4;

  chargeGlow.visible = p.mode !== "normal";
  chargeGlow.position.set(p.x, Math.max(0, groundHeight(p.x, g.position.z)) + 0.15, g.position.z);

  // regenboog-glittertjes
  if (Math.random() < 0.35) {
    unicorn.tail.getWorldPosition(tmp);
    emit(tmp.x + rand(-0.5, 0.5), tmp.y, tmp.z, rand(-1, 1), rand(-1, 1), rand(1, 3), 0.8, pick(RAINBOW));
  }
}

function tryCharge() {
  const p = state.player;
  if (state.phase !== "boss" || p.mode !== "normal" || p.cooldown > 0) return;
  p.mode = "charge";
  sfx.charge();
}

function updateCharge(dt) {
  const s = state, p = s.player, d = s.dragon;
  if (p.mode === "charge") {
    p.offset -= SETTINGS.chargeSpeed * dt;
    if (d) {
      const dx = d.x - p.x;
      p.x += Math.sign(dx) * Math.min(Math.abs(dx), SETTINGS.chargeHelp * dt);
      if (d.hp > 0 && p.baseZ + p.offset <= d.z + 3.5 && Math.abs(dx) < 4.5) {
        hitDragon();
        p.mode = "return";
      }
    }
    if (p.offset < -(DRAGON_AHEAD + 10)) p.mode = "return";
    for (let i = 0; i < 4; i++)
      emit(p.x + rand(-1, 1), FLY_Y + rand(-0.5, 0.5), p.baseZ + p.offset + rand(0, 3),
        0, 0, rand(2, 6), 0.5, Math.random() < 0.5 ? "#bdefff" : "#ffffff");
  } else if (p.mode === "return") {
    p.offset += 32 * dt;
    if (p.offset >= 0) { p.offset = 0; p.mode = "normal"; p.cooldown = 0.3; }
  }
}

// ─── Muntjes ─────────────────────────────────────────────────
const coinGeo = new THREE.CylinderGeometry(1.0, 1.0, 0.28, 20).rotateX(Math.PI / 2);
const coinMat = mat("#ffd23f", { metalness: 0.55, roughness: 0.3, emissive: "#b07400", emissiveIntensity: 0.45, flatShading: false });

function spawnCoin(x, z) {
  const mesh = new THREE.Mesh(coinGeo, coinMat);
  mesh.castShadow = true;
  mesh.position.set(x, FLY_Y, z);
  scene.add(mesh);
  state.coinList.push({ mesh, x, z, taken: false });
}

function updateCoins(dt) {
  const s = state, p = s.player;
  s.coinTimer -= dt;
  if (s.coinTimer <= 0) {
    s.coinTimer = rand(1.3, 1.9);
    const z0 = p.baseZ - 70;
    const onRoad = Math.random() < 0.6;
    const n = Math.floor(rand(3, 6));
    const x0 = onRoad ? roadX(z0) : pathCenter(z0) + rand(-16, 16);
    const slope = rand(-1.2, 1.2);
    for (let i = 0; i < n; i++) {
      const z = z0 - i * 3.2;
      const x = onRoad ? roadX(z) : x0 + i * slope;
      spawnCoin(clamp(x, pathCenter(z) - 20, pathCenter(z) + 20), z);
    }
  }
  const uz = p.baseZ + p.offset;
  for (const c of s.coinList) {
    c.mesh.rotation.y += dt * 4;
    c.mesh.position.y = FLY_Y + Math.sin(s.t * 3 + c.z) * 0.3;
    if (!c.taken && Math.abs(c.x - p.x) < 2.3 && Math.abs(c.z - uz) < 2.3) {
      c.taken = true;
      s.coins++;
      sfx.coin();
      rumble(0, 0.35, 70);
      for (let i = 0; i < 14; i++)
        emit(c.x, FLY_Y, c.z, rand(-6, 6), rand(-2, 6), rand(-6, 6), 0.6, i % 2 ? "#ffd23f" : pick(RAINBOW));
      updateHud();
      if (s.coins >= SETTINGS.coinsNeeded) { startBossIntro(); return; }
    }
  }
  s.coinList = s.coinList.filter((c) => {
    const keep = !c.taken && c.z < p.baseZ + 15;
    if (!keep) scene.remove(c.mesh);
    return keep;
  });
}

// ─── De draak ────────────────────────────────────────────────
function startBossIntro() {
  const s = state, p = s.player;
  s.coinList.forEach((c) => scene.remove(c.mesh));
  s.coinList = [];
  s.phase = "bossIntro";
  s.phaseTimer = 3;
  s.shake = 0.6;
  s.dragon = { x: pathCenter(p.baseZ), y: FLY_Y + 15, z: p.baseZ - 120, hp: SETTINGS.dragonHp,
    frozen: 0, freeze: 0, wave: 0, fireTimer: 1.5, intro: 0 };
  dragonModel.group.visible = true;
  sfx.dragon();
  rumble(0.8, 0.3, 700);
  showMessage("PAS OP!", "DE VUURDRAAK KOMT ERAAN");
  updateHud();
}

function restartBoss() {
  const s = state;
  s.hearts = SETTINGS.hearts;
  s.fireballs.forEach((f) => { scene.remove(f.group); scene.remove(f.decal); });
  s.fireballs = [];
  s.player.invuln = 1.5;
  Object.assign(s.dragon, { hp: SETTINGS.dragonHp, frozen: 0, fireTimer: 1.5 });
  s.phase = "boss";
  hideMessage();
  updateHud();
}

function updateDragon(dt) {
  const s = state, d = s.dragon, p = s.player;
  if (!d) return;
  const g = dragonModel.group;
  const targetZ = p.baseZ - DRAGON_AHEAD;
  if (s.phase === "bossIntro") {
    d.intro = Math.min(1, d.intro + dt / 2.5);
    const e = 1 - Math.pow(1 - d.intro, 3);
    d.z = targetZ - 90 * (1 - e);
    d.y = FLY_Y + 1.5 + 14 * (1 - e);
    d.x += (pathCenter(d.z) - d.x) * Math.min(1, dt * 2);
  } else if (s.phase === "boss" || s.phase === "oops") {
    d.z = targetZ;
    if (d.frozen > 0) d.frozen -= dt;
    else if (s.phase === "boss") {
      const angry = SETTINGS.dragonHp - d.hp; // hoe vaker geraakt, hoe sneller
      d.wave += dt * (0.8 + angry * 0.3);
      d.x = pathCenter(d.z) + Math.sin(d.wave) * 14;
      d.fireTimer -= dt;
      if (d.fireTimer <= 0) {
        d.fireTimer = Math.max(0.7, SETTINGS.fireEvery - angry * 0.25);
        shootFire();
      }
    }
    d.y = FLY_Y + 1.5 + Math.sin(s.t * 2) * 0.5;
  } else if (s.phase === "win") {
    d.y -= 5 * dt; // bevroren draak plonst in zee
    if (d.y < -8) g.visible = false;
  }

  d.freeze += ((d.frozen > 0 || s.phase === "win" ? 1 : 0) - d.freeze) * Math.min(1, dt * 8);
  for (const m of dragonModel.mats) m.mat.color.copy(m.base).lerp(ICE, d.freeze);
  dragonModel.eyeMat.emissiveIntensity = 1.4 * (1 - d.freeze);

  g.position.set(d.x, d.y, d.z);
  g.rotation.y = clamp((p.x - d.x) * 0.03, -0.4, 0.4);
  const flap = d.freeze > 0.5 ? 0.1 : Math.sin(s.t * 5) * 0.5;
  dragonModel.wings[0].rotation.z = -flap;
  dragonModel.wings[1].rotation.z = flap;
  dragonModel.mouthGlow.visible = s.phase === "boss" && d.frozen <= 0 && d.fireTimer < 0.45;
}

function hitDragon() {
  const s = state, d = s.dragon;
  d.hp--;
  d.frozen = 1.3;
  s.shake = 0.9;
  rumble(0.6, 0.8, 280);
  s.fireballs.forEach((f) => { scene.remove(f.group); scene.remove(f.decal); });
  s.fireballs = [];
  sfx.ice();
  for (let i = 0; i < 70; i++)
    emit(d.x, d.y, d.z, rand(-12, 12), rand(-4, 12), rand(-12, 12), rand(0.5, 1.1), Math.random() < 0.5 ? "#bdefff" : "#ffffff");
  updateHud();
  if (d.hp <= 0) {
    s.phase = "win";
    sfx.win();
    setTimeout(() => rumble(0.3, 1, 600), 300);
    addRecord();
    for (let i = 0; i < 120; i++)
      emit(s.player.x, FLY_Y, s.player.baseZ - 8, rand(-14, 14), rand(0, 16), rand(-14, 14), rand(0.8, 1.6), pick(RAINBOW));
    showMessage("GEWONNEN!", "DE DRAAK IS BEVROREN ❄", { button: "› NOG EEN KEER" });
  }
}

// ─── Vuurballen ──────────────────────────────────────────────
const fireCoreGeo = new THREE.IcosahedronGeometry(0.6, 1);
const fireHaloGeo = new THREE.IcosahedronGeometry(1.2, 1);
const fireCoreMat = new THREE.MeshBasicMaterial({ color: "#fff3b0" });
const fireHaloMat = new THREE.MeshBasicMaterial({ color: "#ff6a2a", transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false });

function makeGlow(color, size) {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: glowTex, color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  m.visible = false;
  return m;
}

function shootFire() {
  const s = state, p = s.player;
  const m = dragonModel.mouth.getWorldPosition(new THREE.Vector3());
  const T = Math.max(0.5, (p.baseZ - m.z) / SETTINGS.fireSpeed);
  const group = new THREE.Group();
  group.add(new THREE.Mesh(fireCoreGeo, fireCoreMat), new THREE.Mesh(fireHaloGeo, fireHaloMat));
  const decal = makeGlow("#ff7a2e", 7);
  decal.visible = true;
  scene.add(group, decal);
  s.fireballs.push({
    group, decal, x: m.x, y: m.y, z: m.z,
    vx: ((p.x - m.x) / T) * 0.6, vy: (FLY_Y - m.y) / T, vz: -SETTINGS.flySpeed + SETTINGS.fireSpeed,
  });
  sfx.fire();
}

function updateFireballs(dt) {
  const s = state, p = s.player;
  const uz = p.baseZ + p.offset;
  for (const f of s.fireballs) {
    f.x += f.vx * dt;
    f.y = Math.max(FLY_Y, f.y + f.vy * dt);
    f.z += f.vz * dt;
    f.group.position.set(f.x, f.y, f.z);
    f.group.rotation.y += dt * 6;
    f.decal.position.set(f.x, Math.max(0, groundHeight(f.x, f.z)) + 0.12, f.z);
    if (Math.random() < 0.7) emit(f.x, f.y, f.z, rand(-1, 1), rand(0, 2), rand(1, 4), 0.35, Math.random() < 0.5 ? "#ff9f3a" : "#ffd84d");
    if (s.phase === "boss" && p.mode === "normal" && p.invuln <= 0 &&
        Math.abs(f.x - p.x) < 1.7 && Math.abs(f.z - uz) < 1.9) {
      f.gone = true;
      playerHit();
    }
  }
  s.fireballs = s.fireballs.filter((f) => {
    const keep = !f.gone && f.z < p.baseZ + 18;
    if (!keep) { scene.remove(f.group); scene.remove(f.decal); }
    return keep;
  });
}

function playerHit() {
  const s = state, p = s.player;
  s.hearts--;
  p.invuln = 1.6;
  s.shake = 0.6;
  rumble(1, 0.4, 350);
  sfx.ouch();
  for (let i = 0; i < 20; i++) emit(p.x, FLY_Y, p.baseZ, rand(-6, 6), rand(0, 6), rand(-6, 6), 0.6, "#ff8a3a");
  updateHud();
  if (s.hearts <= 0) {
    s.phase = "oops";
    s.phaseTimer = 2.6;
    s.fireballs.forEach((f) => { scene.remove(f.group); scene.remove(f.decal); });
    s.fireballs = [];
    showMessage("OEI! AU, HEET!", "PROBEER HET NOG EENS");
  }
}

// ─── Wereld: eiland in stukken die meeschuiven ───────────────
const terrainMat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.9 });
const roadMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 });
const trunkGeo = new THREE.CylinderGeometry(0.28, 0.4, 1.8, 6).translate(0, 0.9, 0);
const crownGeo = new THREE.IcosahedronGeometry(1.35, 1).scale(1, 0.85, 1).translate(0, 2.6, 0);
const crystalGeo = new THREE.OctahedronGeometry(0.8, 0).scale(1, 2, 1).translate(0, 1.3, 0);
const flowerGeo = new THREE.IcosahedronGeometry(0.28, 0).translate(0, 0.3, 0);
const rockGeo = new THREE.DodecahedronGeometry(0.9, 0).translate(0, 0.25, 0);
const DECOR = {
  trunk: { geo: trunkGeo, mat: mat("#d9a48c"), max: 45, shadow: true },
  crown: { geo: crownGeo, mat: mat("#ffffff", { roughness: 0.85 }), max: 45, shadow: true },
  crystal: { geo: crystalGeo, mat: mat("#ffffff", { roughness: 0.2, emissive: "#552255", emissiveIntensity: 0.25 }), max: 22, shadow: true },
  flower: { geo: flowerGeo, mat: mat("#ffffff"), max: 70, shadow: false },
  rock: { geo: rockGeo, mat: mat("#dccbf5"), max: 16, shadow: true },
};

const C = (hex) => new THREE.Color(hex);
const SAND = C("#ffe2c4"), GRASS1 = C("#bdf2cb"), GRASS2 = C("#a3e6bc"), MEADOW = C("#ead9ff"), DEEP = C("#7fd0dd");

function buildChunks() {
  for (let i = 0; i < N_CHUNKS; i++) {
    const chunk = { zc: 20 - i * CHUNK_L, decor: {} };
    chunk.mesh = new THREE.Mesh(new THREE.BufferGeometry(), terrainMat);
    chunk.mesh.receiveShadow = true;
    chunk.road = new THREE.Mesh(new THREE.BufferGeometry(), roadMat);
    chunk.road.receiveShadow = true;
    scene.add(chunk.mesh, chunk.road);
    for (const [name, d] of Object.entries(DECOR)) {
      const im = new THREE.InstancedMesh(d.geo, d.mat, d.max);
      im.castShadow = d.shadow;
      im.receiveShadow = true;
      for (let k = 0; k < d.max; k++) im.setColorAt(k, C("#ffffff"));
      chunk.decor[name] = im;
      scene.add(im);
    }
    fillChunk(chunk);
    chunks.push(chunk);
  }
}

function fillChunk(chunk) {
  const zc = chunk.zc;
  // grond
  const geo = new THREE.PlaneGeometry(CHUNK_W, CHUNK_L, SEG_X, SEG_Z).rotateX(-Math.PI / 2).translate(0, 0, zc);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const col = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const h = groundHeight(x, z);
    pos.setY(i, h);
    if (h < -0.2) col.copy(DEEP);
    else if (h < 0.35) col.copy(SAND);
    else {
      col.copy(GRASS1).lerp(GRASS2, noise(x * 0.15, z * 0.15));
      if (fbm(x * 0.04 + 9, z * 0.04) > 0.68) col.lerp(MEADOW, 0.8);
    }
    col.toArray(colors, i * 3);
  }
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  chunk.mesh.geometry.dispose();
  chunk.mesh.geometry = geo;

  // regenboogweg
  chunk.road.geometry.dispose();
  chunk.road.geometry = makeRoad(zc + CHUNK_L / 2 + 1, zc - CHUNK_L / 2 - 1);

  // bomen, kristallen, bloemen, stenen
  const n = { trunk: 0, crystal: 0, flower: 0, rock: 0 };
  const put = (name, x, y, z, s, color, rotY = rand(0, 6.28)) => {
    const im = chunk.decor[name];
    if (n[name] >= im.instanceMatrix.count) return;
    dummy.position.set(x, y, z);
    dummy.rotation.set(0, rotY, 0);
    dummy.scale.setScalar(s);
    dummy.updateMatrix();
    im.setMatrixAt(n[name], dummy.matrix);
    if (color) im.setColorAt(n[name], C(color));
    if (name === "trunk") {
      chunk.decor.crown.setMatrixAt(n[name], dummy.matrix);
      chunk.decor.crown.setColorAt(n[name], C(pick(BLOSSOM)));
    }
    n[name]++;
  };
  for (let tries = 0; tries < 300; tries++) {
    const z = zc + rand(-CHUNK_L / 2, CHUNK_L / 2);
    const x = pathCenter(z) + rand(-40, 40);
    const h = groundHeight(x, z);
    if (h < 0.4 || Math.abs(x - roadX(z)) < 4.2) continue;
    const r = Math.random();
    if (r < 0.14) put("trunk", x, h - 0.1, z, rand(0.8, 1.3));
    else if (r < 0.2) put("crystal", x, h - 0.2, z, rand(0.6, 1.2), pick(CRYSTAL));
    else if (r < 0.24) put("rock", x, h - 0.2, z, rand(0.6, 1.4));
    else if (r < 0.5) put("flower", x, h, z, rand(0.7, 1.1), pick(RAINBOW));
  }
  for (const [name, im] of Object.entries(chunk.decor)) {
    im.count = name === "crown" ? n.trunk : n[name];
    im.instanceMatrix.needsUpdate = true;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
    im.computeBoundingSphere();
  }
}

function makeRoad(zNear, zFar) {
  const BW = 0.85, step = 1.5;
  const rows = Math.ceil((zNear - zFar) / step) + 1;
  const positions = [], colors = [], index = [];
  const col = new THREE.Color();
  for (let b = 0; b < 6; b++) {
    col.set(RAINBOW[b]).lerp(C("#ffffff"), 0.2);
    for (let i = 0; i < rows; i++) {
      const z = zNear - i * step;
      const cx = roadX(z);
      const y = Math.max(groundHeight(cx, z), 0.3) + 0.08;
      const x0 = cx + (b - 3) * BW;
      positions.push(x0, y, z, x0 + BW, y, z);
      colors.push(col.r, col.g, col.b, col.r, col.g, col.b);
      if (i > 0) {
        const a = (b * rows + i) * 2;
        index.push(a - 2, a, a - 1, a - 1, a, a + 1);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}

// ─── Wolkjes ─────────────────────────────────────────────────
const cloudMat = mat("#ffffff", { emissive: "#ffd6ec", emissiveIntensity: 0.35, transparent: true, opacity: 0.8 });
const cloudGeo = new THREE.IcosahedronGeometry(1, 1);
function buildClouds() {
  for (let i = 0; i < 6; i++) {
    const g = new THREE.Group();
    const n = Math.floor(rand(4, 7));
    for (let k = 0; k < n; k++) {
      const m = new THREE.Mesh(cloudGeo, cloudMat);
      m.position.set(rand(-3, 3), rand(-0.5, 0.8), rand(-2, 2));
      m.scale.setScalar(rand(1.2, 2.4));
      m.castShadow = true;
      g.add(m);
    }
    placeCloud(g, -rand(0, 120));
    scene.add(g);
    clouds.push(g);
  }
}
function placeCloud(g, z) {
  const side = Math.random() < 0.5 ? -1 : 1;
  g.position.set(pathCenter(z) + side * rand(12, 34), rand(14, 17), z);
}

function updateWorld(dt) {
  const p = state.player;
  for (const c of chunks) {
    if (c.zc - CHUNK_L / 2 > camera.position.z + 4) {
      c.zc = Math.min(...chunks.map((k) => k.zc)) - CHUNK_L;
      fillChunk(c);
    }
  }
  for (const g of clouds) {
    g.position.z += dt * 2;
    if (g.position.z > camera.position.z - 6) placeCloud(g, p.baseZ - rand(70, 110));
  }
  water.position.set(camera.position.x, 0, camera.position.z - 40);
  sun.target.position.set(camX, 0, p.baseZ - 8);
  sun.position.copy(sun.target.position).add(tmp.set(-18, 40, 14));
}

function updateCamera(dt) {
  const s = state, p = s.player;
  camX += (p.x * 0.55 + pathCenter(p.baseZ) * 0.45 - camX) * Math.min(1, dt * 3);
  s.shake = Math.max(0, s.shake - dt * 1.5);
  const sx = (Math.random() - 0.5) * s.shake, sz = (Math.random() - 0.5) * s.shake;
  camera.position.set(camX + sx, 44, p.baseZ + 22 + sz);
  camera.lookAt(camX + sx, 0, p.baseZ - 15 + sz);
}

// ─── Modellen ────────────────────────────────────────────────
function sphere(material, sx, sy, sz, x, y, z, detail = 1) {
  const m = new THREE.Mesh(new THREE.IcosahedronGeometry(1, detail), material);
  m.scale.set(sx, sy, sz);
  m.position.set(x, y, z);
  return m;
}

function buildUnicorn() {
  const g = new THREE.Group();
  const white = mat("#ffffff");
  const blush = mat("#ffe3f1");
  const hornMat = mat("#ffd966", { emissive: "#ffb300", emissiveIntensity: 0.4, metalness: 0.3 });
  const rainbow = RAINBOW.map((c) => mat(c));

  g.add(sphere(white, 0.78, 0.72, 1.35, 0, 0, 0));                 // lijf
  const neck = sphere(white, 0.4, 0.55, 0.45, 0, 0.55, -1.05);
  neck.rotation.x = 0.5;
  g.add(neck);
  g.add(sphere(white, 0.42, 0.44, 0.62, 0, 0.95, -1.45));          // hoofd
  g.add(sphere(blush, 0.3, 0.28, 0.35, 0, 0.82, -1.95));           // snoet
  const horn = new THREE.Mesh(new THREE.ConeGeometry(0.15, 1.1, 6), hornMat);
  horn.position.set(0, 1.5, -1.8);
  horn.rotation.x = -1.0;
  g.add(horn);
  for (const s of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.35, 4), white);
    ear.position.set(s * 0.2, 1.35, -1.3);
    g.add(ear);
  }
  // regenboogmanen
  [[0, 1.3, -1.2], [0.08, 1.22, -0.95], [-0.05, 1.1, -0.7], [0.06, 0.98, -0.45], [-0.04, 0.85, -0.2], [0.03, 0.75, 0.05]]
    .forEach(([x, y, z], i) => g.add(sphere(rainbow[i], 0.24, 0.24, 0.24, x, y, z, 0)));
  // pootjes (opgevouwen)
  for (const [x, z] of [[-0.38, -0.65], [0.38, -0.65], [-0.38, 0.65], [0.38, 0.65]]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.1, 0.8, 5), white);
    leg.position.set(x, -0.55, z + 0.2);
    leg.rotation.x = 0.9;
    g.add(leg);
  }
  // regenboogstaart
  const tail = new THREE.Group();
  tail.position.set(0, 0.3, 1.3);
  RAINBOW.forEach((_, i) => tail.add(sphere(rainbow[i], 0.26 - i * 0.02, 0.26 - i * 0.02, 0.26, (i % 2 ? 0.1 : -0.1), -i * 0.09, i * 0.3, 0)));
  g.add(tail);
  // vleugels
  const shape = new THREE.Shape();
  shape.moveTo(0, 0.5); shape.lineTo(1.6, 1.0); shape.lineTo(2.9, 0.7); shape.lineTo(2.5, 0.15);
  shape.lineTo(3.0, -0.25); shape.lineTo(2.2, -0.55); shape.lineTo(2.4, -1.0); shape.lineTo(1.3, -0.9); shape.lineTo(0, -0.5);
  const wingGeo = new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2);
  const wingMat = mat("#ffffff", { side: THREE.DoubleSide, emissive: "#ffd6f0", emissiveIntensity: 0.25 });
  const tipMat = mat("#e2d4ff", { side: THREE.DoubleSide });
  const wings = [-1, 1].map((s) => {
    const pivot = new THREE.Group();
    pivot.position.set(s * 0.55, 0.45, -0.2);
    const w = new THREE.Mesh(wingGeo, wingMat);
    const tip = new THREE.Mesh(wingGeo, tipMat);
    tip.scale.set(0.75, 1, 0.75);
    tip.position.set(0, -0.03, 0.15);
    w.scale.x = s;
    tip.scale.x *= s;
    pivot.add(w, tip);
    g.add(pivot);
    return pivot;
  });
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  g.scale.setScalar(1.5);
  return { group: g, wings, hornMat, tail };
}

function buildDragon() {
  const g = new THREE.Group();
  const red = mat("#e0484e"), dark = mat("#8e2840"), belly = mat("#ffa45c");
  const wingM = mat("#ff8a5c", { side: THREE.DoubleSide });
  const eyeMat = mat("#ffe14d", { emissive: "#ffcc00", emissiveIntensity: 1.4 });
  const hornM = mat("#fff1d6");
  g.add(sphere(red, 1.2, 1.0, 1.9, 0, 0, 0));
  g.add(sphere(belly, 0.95, 0.7, 1.5, 0, -0.35, 0.15));
  const neck = sphere(red, 0.6, 0.6, 0.9, 0, 0.45, 1.6);
  neck.rotation.x = -0.4;
  g.add(neck);
  g.add(sphere(red, 0.78, 0.66, 0.9, 0, 0.8, 2.4));
  const snout = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.5, 0.9), red);
  snout.position.set(0, 0.62, 3.1);
  g.add(snout);
  for (const s of [-1, 1]) {
    g.add(sphere(eyeMat, 0.17, 0.17, 0.17, s * 0.4, 1.08, 2.85, 0));
    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.9, 5), hornM);
    horn.position.set(s * 0.35, 1.4, 2.15);
    horn.rotation.x = -0.93;
    g.add(horn);
    const nostril = sphere(dark, 0.08, 0.08, 0.08, s * 0.22, 0.9, 3.5, 0);
    g.add(nostril);
  }
  [1.0, 0.3, -0.4, -1.1].forEach((z) => {
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.6, 4), dark);
    spike.position.set(0, 1.0, z);
    spike.rotation.x = -0.93;
    g.add(spike);
  });
  [[0, -2.0, 0.55], [-0.1, -2.8, 0.42], [-0.2, -3.5, 0.32], [-0.25, -4.1, 0.24]].forEach(([y, z, r]) => g.add(sphere(red, r, r, r * 1.3, 0, y, z)));
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.7, 4), dark);
  tip.position.set(0, -0.3, -4.6);
  tip.rotation.x = -Math.PI / 2;
  g.add(tip);
  const mouth = new THREE.Object3D();
  mouth.position.set(0, 0.55, 3.7);
  g.add(mouth);
  const mouthGlow = new THREE.Mesh(new THREE.IcosahedronGeometry(0.45, 1),
    new THREE.MeshBasicMaterial({ color: "#ffb347", transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending }));
  mouthGlow.position.copy(mouth.position);
  g.add(mouthGlow);
  const shape = new THREE.Shape();
  shape.moveTo(0, 0.6); shape.lineTo(2.2, 1.6); shape.lineTo(4.6, 2.0); shape.lineTo(4.0, 0.6); shape.lineTo(3.2, -0.4);
  shape.lineTo(2.3, 0.2); shape.lineTo(1.6, -0.6); shape.lineTo(0.8, 0); shape.lineTo(0, -0.6);
  const wingGeo = new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2);
  const wings = [-1, 1].map((s) => {
    const pivot = new THREE.Group();
    pivot.position.set(s * 1.0, 0.5, 0.2);
    const w = new THREE.Mesh(wingGeo, wingM);
    w.scale.x = s;
    pivot.add(w);
    g.add(pivot);
    return pivot;
  });
  g.traverse((o) => { if (o.isMesh && o !== mouthGlow) o.castShadow = true; });
  g.scale.setScalar(2.3);
  const mats = [red, dark, belly, wingM, hornM].map((m) => ({ mat: m, base: m.color.clone() }));
  return { group: g, wings, mouth, mouthGlow, mats, eyeMat };
}

// ─── Glitters en regenboogspoor ──────────────────────────────
function buildParticles() {
  const MAX = 900;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(MAX * 3), 3));
  geo.setAttribute("color", new THREE.BufferAttribute(new Float32Array(MAX * 3), 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({
    size: 0.9, map: glowTex, vertexColors: true, transparent: true,
    blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  pts.frustumCulled = false;
  scene.add(pts);
  return { pts, list: [], MAX };
}

function emit(x, y, z, vx, vy, vz, life, color) {
  if (particles.list.length >= particles.MAX) return;
  particles.list.push({ x, y, z, vx, vy, vz, life, max: life, c: new THREE.Color(color) });
}

function updateParticles(dt) {
  const { list, pts } = particles;
  const pos = pts.geometry.attributes.position.array;
  const col = pts.geometry.attributes.color.array;
  let n = 0;
  for (let i = list.length - 1; i >= 0; i--) {
    const q = list[i];
    q.life -= dt;
    if (q.life <= 0) { list.splice(i, 1); continue; }
    q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt;
    q.vy -= 6 * dt;
    const a = q.life / q.max;
    pos[n * 3] = q.x; pos[n * 3 + 1] = q.y; pos[n * 3 + 2] = q.z;
    col[n * 3] = q.c.r * a; col[n * 3 + 1] = q.c.g * a; col[n * 3 + 2] = q.c.b * a;
    n++;
  }
  pts.geometry.setDrawRange(0, n);
  pts.geometry.attributes.position.needsUpdate = true;
  pts.geometry.attributes.color.needsUpdate = true;
}

const TRAIL_N = 36;
function buildTrail() {
  const verts = 6 * TRAIL_N * 2;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(verts * 3), 3));
  geo.setAttribute("color", new THREE.BufferAttribute(new Float32Array(verts * 4), 4));
  const index = [];
  for (let b = 0; b < 6; b++)
    for (let i = 1; i < TRAIL_N; i++) {
      const a = (b * TRAIL_N + i) * 2;
      index.push(a - 2, a, a - 1, a - 1, a, a + 1);
    }
  geo.setIndex(index);
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
    vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide,
  }));
  mesh.frustumCulled = false;
  scene.add(mesh);
  return { mesh, history: [], colors: RAINBOW.map((c) => new THREE.Color(c)) };
}

function updateTrail() {
  unicorn.tail.getWorldPosition(tmp);
  const h = trail.history;
  h.unshift(tmp.clone());
  if (h.length > TRAIL_N) h.pop();
  const pos = trail.mesh.geometry.attributes.position.array;
  const col = trail.mesh.geometry.attributes.color.array;
  const W = 0.3;
  for (let b = 0; b < 6; b++) {
    const c = trail.colors[b];
    for (let i = 0; i < TRAIL_N; i++) {
      const p = h[Math.min(i, h.length - 1)];
      const off = (b - 2.5) * W;
      const v = (b * TRAIL_N + i) * 2;
      pos.set([p.x + off - W / 2, p.y - 0.2, p.z, p.x + off + W / 2, p.y - 0.2, p.z], v * 3);
      const a = (1 - i / (TRAIL_N - 1)) * 0.85;
      col.set([c.r, c.g, c.b, a, c.r, c.g, c.b, a], v * 4);
    }
  }
  trail.mesh.geometry.attributes.position.needsUpdate = true;
  trail.mesh.geometry.attributes.color.needsUpdate = true;
  trail.mesh.visible = unicorn.group.visible;
}

// ─── HUD en berichten ────────────────────────────────────────
function updateHud() {
  const s = state;
  ui.coins.textContent = `${pad(Math.min(s.coins, SETTINGS.coinsNeeded))}/${pad(SETTINGS.coinsNeeded)}`;
  ui.bar.style.width = `${Math.min(100, (s.coins / SETTINGS.coinsNeeded) * 100)}%`;
  const boss = !!s.dragon;
  ui.dragonBox.style.display = boss ? "" : "none";
  ui.hearts.style.display = boss ? "" : "none";
  if (boss)
    ui.dragon.innerHTML = Array.from({ length: SETTINGS.dragonHp }, (_, i) => `<i class="${i < s.dragon.hp ? "on" : ""}"></i>`).join("");
  ui.hearts.innerHTML = Array.from({ length: SETTINGS.hearts }, (_, i) => `<span class="${i < s.hearts ? "" : "lost"}">♥</span>`).join("");
  ui.objective.innerHTML = boss ? "<b>DOEL</b> / BEVRIES DE DRAAK MET IJS" : "<b>DOEL</b> / PAK DE MUNTJES";
}

function showMessage(title, sub, { duration = 0, button = null } = {}) {
  ui.msgTitle.textContent = title;
  ui.msgSub.textContent = sub;
  ui.msgButton.textContent = button ?? "";
  ui.msgButton.style.display = button ? "" : "none";
  ui.msg.classList.remove("show");
  void ui.msg.offsetWidth; // animatie opnieuw starten
  ui.msg.classList.add("show");
  state.messageTimer = duration;
}

function hideMessage() {
  ui.msg.classList.remove("show");
  if (state) state.messageTimer = 0;
}
