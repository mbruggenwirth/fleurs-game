import { initGame, startGame, stopGame } from "./game.js";

const screens = {
  start: document.getElementById("start-screen"),
  game: document.getElementById("game-screen"),
};

function showScreen(name) {
  Object.values(screens).forEach((s) => s.classList.remove("active"));
  screens[name].classList.add("active");
}

initGame();

document.getElementById("start-button").addEventListener("click", () => {
  showScreen("game");
  startGame();
});

document.getElementById("home-button").addEventListener("click", () => {
  stopGame();
  showScreen("start");
});

// Ook met Enter of spatie starten vanaf het startscherm
window.addEventListener("keydown", (e) => {
  if (screens.start.classList.contains("active") && (e.code === "Enter" || e.code === "Space")) {
    e.preventDefault();
    document.getElementById("start-button").click();
  }
});
