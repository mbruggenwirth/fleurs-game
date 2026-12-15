// Simpele 8-bit geluidjes, zonder geluidsbestanden
let ac;
function audio() {
  if (!ac) ac = new (window.AudioContext || window.webkitAudioContext)();
  if (ac.state === "suspended") ac.resume();
  return ac;
}

function tone(freq, dur, { type = "square", vol = 0.08, slide = 0, delay = 0 } = {}) {
  try {
    const a = audio();
    const t0 = a.currentTime + delay;
    const o = a.createOscillator();
    const g = a.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    if (slide) o.frequency.linearRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(a.destination);
    o.start(t0);
    o.stop(t0 + dur + 0.02);
  } catch {
    /* geen geluid beschikbaar, geeft niks */
  }
}

export const sfx = {
  coin() { tone(988, 0.08); tone(1319, 0.15, { delay: 0.07 }); },
  charge() { tone(300, 0.25, { type: "sawtooth", slide: 700, vol: 0.05 }); },
  ice() {
    tone(1400, 0.35, { type: "triangle", slide: -700, vol: 0.12 });
    tone(2000, 0.2, { type: "triangle", delay: 0.06, vol: 0.07 });
  },
  fire() { tone(160, 0.2, { type: "sawtooth", slide: -70, vol: 0.035 }); },
  ouch() { tone(240, 0.3, { type: "square", slide: -140, vol: 0.07 }); },
  dragon() { tone(110, 0.7, { type: "sawtooth", slide: -40, vol: 0.09 }); },
  hoof(i) { tone(i % 2 ? 620 : 820, 0.05, { type: "triangle", vol: 0.05 }); },
  flyUp() { tone(400, 0.3, { type: "sine", slide: 700, vol: 0.08 }); tone(800, 0.25, { type: "triangle", slide: 600, vol: 0.04, delay: 0.05 }); },
  land() { tone(500, 0.2, { type: "sine", slide: -300, vol: 0.08 }); },
  win() { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.22, { delay: i * 0.12 })); },
};
