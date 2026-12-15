<div align="center">

# 🦄 Unicorn Eiland 🌈

**Een regenboog-avontuur in 3D. Gemaakt door Fleur & papa.**

Galoppeer over de regenboogweg, vlieg naar de muntjes en bevries de vuurdraak met je ijshoorn!

![Unicorn Eiland: het menu](docs/screenshots/menu.png)

</div>

---

## Het spel

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/galopperen.png" alt="Galopperen over de regenboogweg"></td>
    <td width="50%"><img src="docs/screenshots/vliegen.png" alt="Vliegen om muntjes te pakken"></td>
  </tr>
  <tr>
    <td align="center"><b>1. Galopperen</b><br>De unicorn rent over de regenboogweg. Stuur met ◂ ▸.</td>
    <td align="center"><b>2. Vliegen</b><br>Met <b>SPATIE</b> ga je de lucht in: sommige muntjes zweven hoog.</td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/draak.png" alt="De vuurdraak verschijnt"></td>
    <td width="50%"><img src="docs/screenshots/gewonnen.png" alt="Gewonnen! De draak is bevroren"></td>
  </tr>
  <tr>
    <td align="center"><b>3. De vuurdraak</b><br>Na genoeg muntjes komt de draak. Ontwijk de vuurballen!</td>
    <td align="center"><b>4. Gewonnen!</b><br>Prik de draak 3× met je hoorn (<b>SPATIE</b>) en hij bevriest ❄</td>
  </tr>
</table>

1. De unicorn galoppeert over de regenboogweg, met de camera achter haar.
   Stuur vrij met ◂ ▸. Met **SPATIE** wissel je tussen **galopperen** en **vliegen**:
   sommige muntjes liggen op de grond, andere in de lucht, en soms in een boogje.
2. Na 20 muntjes komt de **vuurspuwende draak**. De camera draait naar boven (bovenaanzicht). Ontwijk de vuurballen!
3. Druk op **SPATIE** voor een *charge*: de unicorn prikt de draak met haar hoorn = ijs-aanval ❄.
4. Na 3 ijs-aanvallen is de draak bevroren en heb je gewonnen.

In het menu kies je de besturing (toetsenbord of controller), het aantal muntjes (20/50/100) en de moeilijkheid
(makkelijk, normaal of pittig).

## Besturing

| | ⌨️ Toetsenbord | 🎮 PlayStation-controller |
|---|---|---|
| Sturen | ◂ ▸ of A / D | linker stick of ◂ ▸ |
| Vliegen ⇄ galopperen | SPATIE | ✕ |
| IJs-aanval (bij de draak) | SPATIE | ✕ |
| Menu | ESC | OPTIONS |
| Door het menu | ▲ ▼ + Enter | ▲ ▼ + ✕ |

Sluit je een controller aan, dan kiest het spel vanzelf "controller". De browser ziet de
controller pas nadat je één keer op een knop hebt gedrukt. Trillen werkt in Chrome en Edge.
Op een tablet of telefoon verschijnen aanraakknoppen.

## Demo
<a href="https://fleurs-game.vercel.app" target="_blank">Speel de demo</a>

## Starten

Je hebt [Node.js](https://nodejs.org) nodig.

```bash
npm install
npm run dev
```

- 3D-versie: http://localhost:5173
- oude pixelversie: http://localhost:5173/pixel.html

Omdat `npm run dev` met `--host` draait, kun je het spel ook op een tablet in hetzelfde wifi-netwerk openen:
gebruik het `Network:`-adres dat in de terminal staat.

Een versie om ergens neer te zetten maak je met `npm run build` (komt in `dist/`).

## Hoe het in elkaar zit

Gebouwd met [Three.js](https://threejs.org) en [Vite](https://vite.dev). Alle 3D-modellen zijn in code gemaakt,
er zijn geen plaatjes of modelbestanden nodig.

```
index.html            menu (tijdschrift-stijl), HUD en berichten
src/main.js           menu-knoppen (muntjes, moeilijkheid, besturing)
src/game3d.js         het spel in 3D: wereld, camera, spelregels
src/models.js         alle 3D-modellen: unicorn, draak, muntje, bomen, bloemen, wolken
src/style.css         roze/regenboog tijdschrift-stijl
src/sound.js          8-bit geluidjes
src/pixel/            de eerste pixelversie (pixel.html)
src/rive-helper.js    voor later: Rive-animaties laden
```

### Zelf dingen veranderen

- **Moeilijker of makkelijker?** Kijk bovenaan `src/game3d.js` bij `SETTINGS` en `LEVELS`.
- **Andere kleuren?** Ook bovenaan `src/game3d.js` (`BLOSSOM`, `CRYSTAL`) en in `src/models.js` (`RAINBOW`).
- **Snel testen?** Typ in de browserconsole bijvoorbeeld `__fleur.state.coins = 19` om meteen bijna bij de draak te zijn.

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
