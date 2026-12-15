import "@fontsource/anton";
import "@fontsource/space-mono/400.css";
import "@fontsource/space-mono/700.css";
import {
  initGame, startGame, SETTINGS, LEVELS, getRecord, setInputMode, controllerConnected,
} from "./game3d.js";

initGame();

// ─── Record ──────────────────────────────────────────────────
const record = document.getElementById("record");
const showRecord = () => (record.textContent = getRecord());
showRecord();
document.addEventListener("unicorn-menu", showRecord);

// ─── Menu-knoppen ────────────────────────────────────────────
const startBtn = document.getElementById("start-button");
const inputBtn = document.getElementById("opt-input");
const coinBtn = document.getElementById("opt-coins");
const levelBtn = document.getElementById("opt-level");

startBtn.addEventListener("click", () => startGame());

const coinOptions = [20, 50, 100];
coinBtn.addEventListener("click", () => {
  const next = coinOptions[(coinOptions.indexOf(SETTINGS.coinsNeeded) + 1) % coinOptions.length];
  SETTINGS.coinsNeeded = next;
  coinBtn.querySelector("b").textContent = next;
});

const levelNames = Object.keys(LEVELS);
let level = "NORMAAL";
levelBtn.addEventListener("click", () => {
  level = levelNames[(levelNames.indexOf(level) + 1) % levelNames.length];
  Object.assign(SETTINGS, LEVELS[level]);
  levelBtn.querySelector("b").textContent = level;
});

// ─── Besturing: toetsenbord of controller ────────────────────
const CONTROLS = {
  toetsenbord: [["◂ ▸ / A D", "STUREN"], ["SPATIE", "VLIEGEN / GALOPPEREN"], ["SPATIE BIJ DRAAK", "IJS-AANVAL"], ["ESC", "MENU"]],
  controller: [["L-STICK / ◂ ▸", "STUREN"], ['<span class="ps-cross">✕</span>', "VLIEGEN / GALOPPEREN"],
    ['<span class="ps-cross">✕</span> BIJ DRAAK', "IJS-AANVAL"], ["OPTIONS", "MENU"]],
};

function loadInputMode() {
  try { return localStorage.getItem("unicorn-eiland-besturing") || null; } catch { return null; }
}
function saveInputMode(mode) {
  try { localStorage.setItem("unicorn-eiland-besturing", mode); } catch { /* niks */ }
}

function applyInputMode(mode) {
  setInputMode(mode);
  saveInputMode(mode);
  inputBtn.querySelector("b").textContent = mode.toUpperCase();
  document.getElementById("controls-rows").innerHTML = CONTROLS[mode]
    .map(([k, v]) => `<div class="row"><span>${k}</span><b>${v}</b></div>`).join("");
  document.getElementById("home-label").textContent = mode === "controller" ? "OPTIONS · MENU" : "ESC · MENU";
  updatePadStatus();
}

function updatePadStatus() {
  const el = document.getElementById("pad-status");
  if (SETTINGS.input !== "controller") { el.textContent = ""; return; }
  const ok = controllerConnected();
  el.textContent = ok ? "● CONTROLLER VERBONDEN" : "○ DRUK OP EEN KNOP VAN DE CONTROLLER";
  el.classList.toggle("missing", !ok);
}

inputBtn.addEventListener("click", () =>
  applyInputMode(SETTINGS.input === "controller" ? "toetsenbord" : "controller"));

// Controller aangesloten? Dan meteen naar controller-besturing.
window.addEventListener("gamepadconnected", () => applyInputMode("controller"));
window.addEventListener("gamepaddisconnected", updatePadStatus);

applyInputMode(loadInputMode() ?? "toetsenbord");

// ─── Door het menu lopen met ▲▼ en ✕ / Enter ────────────────
const menuItems = [startBtn, inputBtn, coinBtn, levelBtn];
let focus = 0;
const showFocus = () => menuItems.forEach((b, i) => b.classList.toggle("focused", i === focus));
showFocus();

document.addEventListener("menu-input", (e) => {
  if (e.detail === "up") focus = (focus + menuItems.length - 1) % menuItems.length;
  if (e.detail === "down") focus = (focus + 1) % menuItems.length;
  if (e.detail === "select") menuItems[focus].click();
  showFocus();
});

document.addEventListener("unicorn-menu", () => { focus = 0; showFocus(); updatePadStatus(); });
