# Unicorn Eiland 🦄🌈

Een eigen spelletje, gemaakt door papa en Fleur.

## Het spel

1. De unicorn vliegt over het unicorn-eiland, langs de regenboogweg. Pak met ◂ ▸ (of A/D) de muntjes.
2. Na 20 muntjes komt de **vuurspuwende draak** (de eindbaas). Ontwijk de vuurballen!
3. Druk op **SPATIE** voor een *charge*: de unicorn prikt de draak met haar hoorn = ijs-aanval ❄.
4. Na 3 ijs-aanvallen is de draak bevroren en heb je gewonnen.

In het menu kun je kiezen: besturing (toetsenbord of controller), aantal muntjes (10/20/30) en moeilijkheid.

### Besturing

| | Toetsenbord | PlayStation-controller |
|---|---|---|
| Vliegen | ◂ ▸ of A / D | linker stick of ◂ ▸ |
| IJs-aanval | SPATIE | ✕ |
| Menu | ESC | OPTIONS |
| Door het menu | ▲ ▼ + Enter | ▲ ▼ + ✕ |

Sluit je een controller aan, dan kiest het spel vanzelf "controller". De browser ziet de
controller pas nadat je één keer op een knop hebt gedrukt. Trillen werkt in Chrome en Edge.

## Starten

```bash
npm install     # na elke wijziging in package.json (nu: three + lettertypes erbij)
npm run dev
```

- 3D-versie: http://localhost:5173
- oude pixelversie: http://localhost:5173/pixel.html

## Hoe het in elkaar zit

```
index.html            menu (tijdschrift-stijl), HUD en berichten
src/main.js           menu-knoppen (muntjes, moeilijkheid)
src/game3d.js         het spel in 3D (Three.js): eiland, unicorn, draak, muntjes
src/style.css         roze/regenboog tijdschrift-stijl
src/sound.js          8-bit geluidjes
src/pixel/            de eerste pixelversie (pixel.html)
src/rive-helper.js    voor later: Rive-animaties laden
```

Moeilijker of makkelijker? Kijk bovenaan `src/game3d.js` bij `SETTINGS`.
Kleuren? Ook bovenaan `src/game3d.js` (`RAINBOW`, `BLOSSOM`, `CRYSTAL`).

## Rive en de spelcode laten samenwerken

In de Rive-editor maak je een **State Machine** met:

- **Inputs**: hiermee stuurt de code de animatie aan.
  - *Trigger* (bv. `springen`): `game.input("springen").fire()`
  - *Boolean* (bv. `blij`): `game.input("blij").value = true`
  - *Number* (bv. `snelheid`): `game.input("snelheid").value = 3`
- **Events**: hiermee vertelt de animatie iets aan de code
  (bv. een event `punt` als er op een bloem getikt wordt). Die komen binnen in
  `handleRiveEvent()` in `src/main.js`.

Exporteer als `.riv`, zet het in `public/rive/fleur.riv`, en ververs de pagina.
In de browserconsole zie je welke inputs er gevonden zijn.
