// ─────────────────────────────────────────────────────────────
//  Pixel-tekeningen van het spel.
//  Elke letter is één pixel, de kleur staat in PALETTE.
//  "." = doorzichtig.  We tekenen alleen de LINKERhelft (incl. het
//  middelste streepje); mirror() maakt er een symmetrisch plaatje van.
//  Fleur kan hier kleuren aanpassen! (bv. P = roze manen)
// ─────────────────────────────────────────────────────────────

export const PALETTE = {
  W: "#ffffff", // wit
  w: "#c9c4f2", // lichtpaars (schaduw)
  P: "#ff7ac8", // roze
  p: "#a05cff", // paars
  Y: "#ffd23f", // goud
  y: "#e09a1a", // donker goud
  K: "#3b2a4a", // omlijning
  B: "#9be7ff", // ijsblauw
  b: "#4aa8ff", // blauw
  R: "#e8433a", // rood
  r: "#9c2a3a", // donkerrood
  O: "#ff9a2a", // oranje
};

// Als de draak bevroren is, worden deze kleuren omgewisseld
export const FROZEN_SWAP = { R: "B", r: "b", O: "W", Y: "W" };

const mirror = (half) =>
  half.map((row) => row + [...row.slice(0, -1)].reverse().join(""));

// Unicorn van bovenaf, hoorn naar boven. Twee plaatjes = vleugels klapperen.
const UNICORN_TOP = [
  ".......Y",
  ".......Y",
  "......KY",
  ".....KWW",
  ".....KKW",
  ".....KWP",
  "......KP",
];
const UNICORN_BOTTOM = [
  "....KWWW",
  "....KWWW",
  ".....KWW",
  "......Pp",
  ".......p",
];
export const UNICORN_A = mirror([
  ...UNICORN_TOP,
  "WW...KWP",
  "wWW.KWWP",
  ".wWWKWWP",
  "..wwKWWW",
  ...UNICORN_BOTTOM,
]);
export const UNICORN_B = mirror([
  ...UNICORN_TOP,
  ".....KWP",
  "...WKWWP",
  "..wWKWWP",
  "..wWKWWW",
  ...UNICORN_BOTTOM,
]);

// Muntje dat ronddraait (4 plaatjes)
const COIN_0 = mirror(["..YY", ".YYY", "YYyY", "YYyY", "YYyY", ".YYY", "..YY"]);
const COIN_1 = mirror(["...Y", "..YY", "..Yy", "..Yy", "..Yy", "..YY", "...Y"]);
const COIN_2 = mirror(["...Y", "...Y", "...y", "...y", "...y", "...Y", "...Y"]);
export const COIN = [COIN_0, COIN_1, COIN_2, COIN_1];

// De draak van bovenaf, kop naar beneden (naar de unicorn toe)
export const DRAGON = mirror([
  "............r",
  "............R",
  "...........rR",
  "r..........RR",
  "Rr........rRR",
  "RRr.......RRR",
  "RORr.....rRRO",
  "ROORr...rRRRO",
  "rROORr.rRRROO",
  ".rROORrRRRROO",
  "..rROORRRRROO",
  "...rRORRRRRRO",
  "....rrRRRRRRR",
  "......YrRRRRR",
  "......rRRRRRR",
  ".......rRRRRR",
  ".......rRYKRR",
  "........rRRRR",
  "........rRRRR",
  ".........rRRR",
  "..........rKR",
  "...........rr",
]);

// Vuurbal
export const FIREBALL = mirror(["..O", ".OY", "OYY", ".OY", "..O"]);
