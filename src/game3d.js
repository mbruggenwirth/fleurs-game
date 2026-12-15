// ─────────────────────────────────────────────────────────────
//  Unicorn Eiland — 3D-versie (Three.js)
//  Camera schuin van bovenaf, pastel- en regenboogwereld.
//  1. Vlieg over het eiland en pak de muntjes (◂ ▸ of A/D)
//  2. Na genoeg muntjes komt de vuurspuwende draak
//  3. SPATIE = charge met de hoorn = ijs-aanval. 3x raak = gewonnen!
// ─────────────────────────────────────────────────────────────
import * as THREE from "three";
import { sfx } from "./sound.js";
import { RAINBOW, buildUnicorn, buildDragon, buildCoin, buildDecorGeometries, cloudGeometry, facetMat, smoothMat } from "./models.js";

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
  roamWidth: 9,     // hoe ver je naast de regenboogweg mag (achteraanzicht)
  input: "toetsenbord", // "toetsenbord" of "controller" (kies je in het menu)
};

export const LEVELS = {
  MAKKELIJK: { fireSpeed: 10, fireEvery: 2.1, hearts: 5 },
  NORMAAL: { fireSpeed: 14, fireEvery: 1.6, hearts: 3 },
  PITTIG: { fireSpeed: 19, fireEvery: 1.2, hearts: 3 },
};

// ─── Kleuren ─────────────────────────────────────────────────
const BLOSSOM = ["#ff9ccf", "#c9a3ff", "#ffc3a1", "#ffb3e0", "#b7a6ff"];
const CRYSTAL = ["#ffb3e0", "#b8e8ff", "#d9c2ff", "#c2ffe4", "#fff0a8"];
const ICE = new THREE.Color("#bdefff");

const FLY_Y = 6.5;  // vlieghoogte
const ROAD_H = 0.7; // hoogte van de regenboogweg
const HOOF = 1.7;   // hoe hoog het lijf boven de weg zit tijdens galopperen
const DRAGON_AHEAD = 26;
const CHUNK_L = 60, CHUNK_W = 170, SEG_X = 136, SEG_Z = 48, N_CHUNKS = 4;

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
  // de grond rond de regenboogweg plat maken
  const k = 1 - smooth(4.5, 11, Math.abs(x - roadX(z)));
  return h * (1 - k) + ROAD_H * k;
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
let renderer, scene, camera, sun, water, sky, glowTex;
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
  sun.shadow.mapSize.set(4096, 4096);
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
  buildSky();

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
    modeBox: document.getElementById("hud-mode-box"),
    mode: document.getElementById("hud-mode"),
    modeKey: document.getElementById("hud-mode-key"),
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
    if (e.code === "Space") { e.preventDefault(); actionButton(); }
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
  ui.iceButton.addEventListener("pointerdown", (e) => { e.preventDefault(); actionButton(); });
  ui.msgButton.addEventListener("click", () => startGame());
  document.getElementById("home-button").addEventListener("click", () => goToMenu());
}

// ─── Spelstatus ──────────────────────────────────────────────
function newState(phase) {
  const prev = state?.player;
  return {
    phase, // menu → run (galopperen/vliegen) → bossIntro → boss → win  (of oops)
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
    camBlend: state?.camBlend ?? 0, // 0 = achter de unicorn, 1 = van bovenaf
    player: {
      x: prev?.x ?? 0, vx: 0, baseZ: prev?.baseZ ?? 0, offset: 0,
      mode: "normal", invuln: 0, cooldown: 0, bank: 0,
      side: 0,                  // afstand tot het midden van de regenboogweg
      flying: false, airT: 0,   // galopperen (0) of vliegen (1)
      y: ROAD_H + HOOF, stride: 0, hoofStep: 0,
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
  state = newState("run");
  ui.menu.classList.remove("active");
  ui.hud.classList.add("active");
  updateHud();
  showMessage("GALOPPEREN!", `${chargeKeyName()} = VLIEGEN`, { duration: 2.4 });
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
window.__fleur = { get state() { return state; }, get chunks() { return chunks; }, SETTINGS };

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
    else actionButton();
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

  // sturen: vrij naar links en rechts
  let dir = 0;
  if (s.phase === "menu") dir = clamp((Math.sin(s.t * 0.5) * 5 - p.side) * 0.3, -1, 1);
  else {
    if (keys.has("left")) dir -= 1;
    if (keys.has("right")) dir += 1;
    dir = clamp(dir + pad.x, -1, 1); // controller: linker stick of pijltjes
  }
  const targetVx = p.mode === "charge" ? 0 : dir * SETTINGS.sideSpeed;
  p.vx += (targetVx - p.vx) * Math.min(1, dt * 7);
  p.bank += ((-p.vx / SETTINGS.sideSpeed) * 0.5 - p.bank) * Math.min(1, dt * 6);
  if (s.phase === "run" || s.phase === "menu") {
    // achteraanzicht: je stuurt ten opzichte van de regenboogweg (die bochten maakt)
    p.side = clamp(p.side + p.vx * dt, -SETTINGS.roamWidth, SETTINGS.roamWidth);
    p.x = roadX(p.baseZ) + p.side;
    if (s.phase === "menu" && Math.random() < dt / 2.5) p.flying = !p.flying; // in het menu speelt ze zelf
  } else {
    // van bovenaf (draak)
    p.x = clamp(p.x + p.vx * dt, pc - 22, pc + 22);
    p.flying = true;
  }
  p.airT += ((p.flying ? 1 : 0) - p.airT) * Math.min(1, dt * 5);
  updateHeight(dt);
  if (p.invuln > 0) p.invuln -= dt;
  if (p.cooldown > 0) p.cooldown -= dt;

  updateCharge(dt);
  if (s.phase === "run") updateCoins(dt);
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

// ─── Galopperen en vliegen ───────────────────────────────────
function updateHeight(dt) {
  const s = state, p = s.player;
  p.stride += dt * SETTINGS.flySpeed * 0.6;
  const air = smooth(0, 1, p.airT);
  const bounce = Math.abs(Math.sin(p.stride)) * 0.4;
  const groundY = Math.max(groundHeight(p.x, p.baseZ), ROAD_H);
  p.y = (groundY + HOOF + bounce) * (1 - air) + (FLY_Y + Math.sin(s.t * 2.2) * 0.35) * air;
  // hoefjes: geluid en stofwolkjes
  const step = Math.floor(p.stride / Math.PI);
  if (step !== p.hoofStep) {
    p.hoofStep = step;
    if (p.airT < 0.3) {
      if (s.phase !== "menu") sfx.hoof(step);
      for (let i = 0; i < 3; i++)
        emit(p.x + rand(-0.6, 0.6), groundY + 0.2, p.baseZ + rand(0, 1.5), rand(-1, 1), rand(0.5, 2), rand(1, 3), 0.5,
          Math.random() < 0.5 ? "#ffffff" : "#ffc4e4");
    }
  }
}

// SPATIE / ✕: wisselen tussen galopperen en vliegen, bij de draak = ijs-aanval
function actionButton() {
  if (state.phase === "run") toggleFly();
  else tryCharge();
}

function toggleFly() {
  const p = state.player;
  p.flying = !p.flying;
  if (p.flying) sfx.flyUp(); else sfx.land();
  rumble(0.2, 0.4, 90);
  for (let i = 0; i < 16; i++)
    emit(p.x, p.y, p.baseZ, rand(-5, 5), rand(-1, 5), rand(-3, 3), 0.6, pick(RAINBOW));
  updateHud();
}

// ─── Unicorn ─────────────────────────────────────────────────
function placeUnicorn() {
  const s = state, p = s.player, g = unicorn.group;
  const air = smooth(0, 1, p.airT);
  g.position.set(p.x, p.y, p.baseZ + p.offset);
  const runner = s.phase === "run" || s.phase === "menu";
  const yaw = runner ? -Math.atan(roadX(p.baseZ - 1) - roadX(p.baseZ)) : 0; // weg volgen
  g.rotation.set((p.mode === "charge" ? -0.15 : 0.05) + Math.sin(p.stride * 2) * 0.07 * (1 - air), yaw, p.bank);
  // pootjes: galopperen op de grond, opvouwen in de lucht
  for (const leg of unicorn.legs)
    leg.rotation.x = Math.sin(p.stride + leg.userData.phase) * 0.85 * (1 - air) + leg.userData.tuck * air;
  // vleugels: klein ingevouwen op de grond, groot in de lucht
  const ws = 0.4 + 0.6 * air;
  unicorn.wings.forEach((w) => w.scale.setScalar(ws));
  const flap = Math.sin(s.t * (p.mode === "charge" ? 22 : 9)) * 0.55 * (0.15 + 0.85 * air);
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

function spawnCoin(x, y, z) {
  const mesh = buildCoin();
  mesh.position.set(x, y, z);
  scene.add(mesh);
  state.coinList.push({ mesh, x, y, z, taken: false });
}

function updateCoins(dt) {
  const s = state, p = s.player;
  s.coinTimer -= dt;
  if (s.coinTimer <= 0) {
    // losse muntjes, verspreid over de hele breedte: op de grond of in de lucht
    s.coinTimer = rand(0.35, 0.7);
    const z = p.baseZ - 75;
    const side = rand(-SETTINGS.roamWidth + 1, SETTINGS.roamWidth - 1);
    const y = Math.random() < 0.55 ? ROAD_H + HOOF : FLY_Y;
    spawnCoin(roadX(z) + side, y, z);
  }
  const uz = p.baseZ + p.offset;
  for (const c of s.coinList) {
    c.mesh.rotation.y += dt * 4;
    c.mesh.position.y = c.y + Math.sin(s.t * 3 + c.z) * 0.25;
    if (!c.taken && Math.abs(c.x - p.x) < 1.8 && Math.abs(c.y - p.y) < 1.7 && Math.abs(c.z - uz) < 1.8) {
      c.taken = true;
      s.coins++;
      sfx.coin();
      rumble(0, 0.35, 70);
      for (let i = 0; i < 14; i++)
        emit(c.x, c.y, c.z, rand(-6, 6), rand(-2, 6), rand(-6, 6), 0.6, i % 2 ? "#ffd23f" : pick(RAINBOW));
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
  p.flying = true; // de lucht in, de camera draait naar boven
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
const fireCoreGeo = new THREE.IcosahedronGeometry(0.6, 3);
const fireHaloGeo = new THREE.IcosahedronGeometry(1.2, 3);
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
const DG = buildDecorGeometries();
const DECOR = {
  trunk: { geo: DG.trunk, mat: smoothMat("#d9a48c", { roughness: 0.8 }), max: 45, shadow: true },
  crown: { geo: DG.crown, mat: facetMat("#ffffff", { roughness: 0.85 }), max: 45, shadow: true },
  crystal: { geo: DG.crystal, mat: facetMat("#ffffff", { roughness: 0.15, metalness: 0.1, emissive: "#552255", emissiveIntensity: 0.25 }), max: 22, shadow: true },
  flower: { geo: DG.flower, mat: smoothMat("#ffffff"), max: 110, shadow: false },
  stem: { geo: DG.stem, mat: smoothMat("#6fc48a"), max: 110, shadow: false },
  rock: { geo: DG.rock, mat: facetMat("#dccbf5"), max: 16, shadow: true },
  grass: { geo: DG.grass, mat: facetMat("#8fd9a3"), max: 260, shadow: false },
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
  const n = { trunk: 0, crystal: 0, flower: 0, rock: 0, grass: 0 };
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
    if (name === "flower") chunk.decor.stem.setMatrixAt(n[name], dummy.matrix);
    n[name]++;
  };
  for (let tries = 0; tries < 700; tries++) {
    const z = zc + rand(-CHUNK_L / 2, CHUNK_L / 2);
    const x = pathCenter(z) + rand(-40, 40);
    const h = groundHeight(x, z);
    const fromRoad = Math.abs(x - roadX(z));
    if (h < 0.4 || fromRoad < 3.3) continue;
    const r = Math.random();
    if (fromRoad > 10.5) {
      // grote dingen niet te dicht bij de weg
      if (r < 0.07) { put("trunk", x, h - 0.1, z, rand(0.8, 1.3)); continue; }
      if (r < 0.1) { put("crystal", x, h - 0.2, z, rand(0.6, 1.2), pick(CRYSTAL)); continue; }
      if (r < 0.12) { put("rock", x, h - 0.2, z, rand(0.6, 1.4)); continue; }
    }
    if (r < 0.3) put("flower", x, h, z, rand(0.8, 1.3), pick(RAINBOW));
    else if (r < 0.7) put("grass", x, h - 0.05, z, rand(0.8, 1.5));
  }
  for (const [name, im] of Object.entries(chunk.decor)) {
    im.count = name === "crown" ? n.trunk : name === "stem" ? n.flower : n[name];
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
      const y = ROAD_H + 0.06;
      const x0 = cx + (b - 3) * BW;
      positions.push(x0, y, z, x0 + BW, y, z);
      colors.push(col.r, col.g, col.b, col.r, col.g, col.b);
      if (i > 0) {
        const a = (b * rows + i) * 2;
        index.push(a - 2, a - 1, a, a - 1, a + 1, a); // bovenkant naar boven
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
const cloudMat = smoothMat("#ffffff", { emissive: "#ffd6ec", emissiveIntensity: 0.35, transparent: true, opacity: 0.85, roughness: 0.9 });
const cloudGeo = cloudGeometry();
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
  g.position.set(pathCenter(z) + side * rand(18, 40), rand(14, 17), z);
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
  sun.target.position.set(p.x, 0, p.baseZ - 8 - 14 * (1 - smooth(0, 1, state.camBlend)));
  sky.position.copy(camera.position);
  cloudMat.opacity = 0.85 - 0.5 * smooth(0, 1, state.camBlend); // van bovenaf: wolkjes doorzichtiger
  sun.position.copy(sun.target.position).add(tmp.set(-18, 40, 14));
}

const camA = new THREE.Vector3(), camB = new THREE.Vector3(), camC = new THREE.Vector3(), camD = new THREE.Vector3();
function updateCamera(dt) {
  const s = state, p = s.player;
  const runner = s.phase === "run" || s.phase === "menu";
  s.camBlend += ((runner ? 0 : 1) - s.camBlend) * Math.min(1, dt * 1.4);
  const b = smooth(0, 1, s.camBlend);
  camX += (p.x * 0.55 + pathCenter(p.baseZ) * 0.45 - camX) * Math.min(1, dt * 3);
  s.shake = Math.max(0, s.shake - dt * 1.5);
  const sx = (Math.random() - 0.5) * s.shake, sz = (Math.random() - 0.5) * s.shake;

  // 1. achter de unicorn (muntjes verzamelen)
  const air = smooth(0, 1, p.airT);
  const bz = p.baseZ + 10;
  camA.set(roadX(bz) + p.side * 0.7, ROAD_H + 4.2 + air * 3.2, bz);
  camB.set(roadX(p.baseZ - 14) + p.side * 0.7, ROAD_H + 2.2 + air * 3.5, p.baseZ - 14);
  // 2. van bovenaf (draak)
  camC.set(camX, 44, p.baseZ + 22);
  camD.set(camX, 0, p.baseZ - 15);

  camA.lerp(camC, b);
  camB.lerp(camD, b);
  camera.position.set(camA.x + sx, camA.y, camA.z + sz);
  camera.lookAt(camB.x + sx, camB.y, camB.z + sz);
  const portrait = camera.aspect < 1;
  const fov = (portrait ? 72 : 62) * (1 - b) + (portrait ? 62 : 45) * b;
  if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); }
}

// ─── Lucht ───────────────────────────────────────────────────
function buildSky() {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      top: { value: new THREE.Color("#a9b8ff") },
      mid: { value: new THREE.Color("#ffc4e4") },
      bottom: { value: new THREE.Color("#ffd9ec") },
    },
    vertexShader: `varying vec3 vDir;
      void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform vec3 top; uniform vec3 mid; uniform vec3 bottom; varying vec3 vDir;
      void main() {
        float h = vDir.y;
        vec3 c = mix(bottom, mid, smoothstep(0.0, 0.12, h));
        c = mix(c, top, smoothstep(0.12, 0.6, h));
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  sky = new THREE.Mesh(new THREE.SphereGeometry(250, 32, 16), material);
  sky.renderOrder = -1;
  sky.frustumCulled = false;
  scene.add(sky);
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
  trail.mesh.visible = unicorn.group.visible && state.player.airT > 0.5;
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
  ui.modeBox.style.display = boss ? "none" : "";
  ui.mode.textContent = s.player.flying ? "VLIEGEN" : "GALOPPEREN";
  ui.modeKey.textContent = `${chargeKeyName()} = ${s.player.flying ? "GALOPPEREN" : "VLIEGEN"}`;
}

function showMessage(title, sub, { duration = 0, button = null } = {}) {
  ui.msgTitle.textContent = title;
  ui.msgSub.textContent = sub;
  ui.msgButton.textContent = button ?? "";
  ui.msgButton.style.display = button ? "" : "none";
  ui.msg.classList.toggle("high", state.phase === "run");
  ui.msg.classList.remove("show");
  void ui.msg.offsetWidth; // animatie opnieuw starten
  ui.msg.classList.add("show");
  state.messageTimer = duration;
}

function hideMessage() {
  ui.msg.classList.remove("show");
  if (state) state.messageTimer = 0;
}
