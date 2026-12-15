// ─────────────────────────────────────────────────────────────
//  Alle 3D-modellen van Unicorn Eiland: unicorn, draak, muntje,
//  bomen, bloemen, kristallen, stenen, gras en wolken.
// ─────────────────────────────────────────────────────────────
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

export const RAINBOW = ["#ff5f8f", "#ff9f5a", "#ffd84d", "#6fdc8c", "#5ab8ff", "#a979ff"];

const V = (x, y, z) => new THREE.Vector3(x, y, z);

// glad materiaal (personages) en facet-materiaal (landschap)
export const smoothMat = (color, extra = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.55, ...extra });
export const facetMat = (color, extra = {}) =>
  new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.75, ...extra });

// geometrieën samenvoegen tot één (sneller tekenen)
export function merge(list) {
  return mergeGeometries(list.map((g) => (g.index ? g.toNonIndexed() : g)));
}

function mesh(geo, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  return m;
}

function ball(material, r, x, y, z, sx = 1, sy = 1, sz = 1) {
  const m = mesh(new THREE.SphereGeometry(r, 28, 20), material, x, y, z);
  m.scale.set(sx, sy, sz);
  return m;
}

// buis langs een kromme lijn, dunner naar het eind (voor manen, staart)
function strand(points, r0, r1, material) {
  const curve = new THREE.CatmullRomCurve3(points);
  const geo = new THREE.TubeGeometry(curve, 40, 1, 10, false);
  const pos = geo.attributes.position;
  const tmp = new THREE.Vector3();
  // dikte laten aflopen: elk ringetje naar het midden van de buis schalen
  const rings = 41, radial = 11;
  for (let i = 0; i < rings; i++) {
    const t = i / (rings - 1);
    const center = curve.getPointAt(t);
    const r = r0 + (r1 - r0) * t;
    for (let j = 0; j < radial; j++) {
      const k = i * radial + j;
      tmp.fromBufferAttribute(pos, k).sub(center).multiplyScalar(r).add(center);
      pos.setXYZ(k, tmp.x, tmp.y, tmp.z);
    }
  }
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, material);
}

// staafje tussen twee punten (botjes in de drakenvleugel)
function bone(a, b, r, material) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, dir.length(), 4, 8), material);
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(V(0, 1, 0), dir.normalize());
  return m;
}

// ═════════════════════════════════════════════════════════════
//  UNICORN  (kijkt naar -z)
// ═════════════════════════════════════════════════════════════
export function buildUnicorn() {
  const g = new THREE.Group();
  const white = smoothMat("#ffffff", { emissive: "#ffe6f3", emissiveIntensity: 0.08 });
  const blush = smoothMat("#ffe3f1");
  const pink = smoothMat("#ff9ccf");
  const dark = smoothMat("#3b2a4a", { roughness: 0.15 });
  const shine = new THREE.MeshBasicMaterial({ color: "#ffffff" });
  const gold = smoothMat("#ffd966", { emissive: "#ffb300", emissiveIntensity: 0.4, metalness: 0.35, roughness: 0.3 });
  const goldDark = smoothMat("#f0a92a", { metalness: 0.4, roughness: 0.3 });
  const rainbow = RAINBOW.map((c) => smoothMat(c, { roughness: 0.45 }));

  // lijf
  const body = mesh(new THREE.CapsuleGeometry(0.6, 1.2, 10, 24), white, 0, 0, 0.05);
  body.rotation.x = Math.PI / 2;
  body.scale.set(1.05, 1, 1);
  g.add(body);
  g.add(ball(white, 0.62, 0, 0.12, -0.58));          // borst
  g.add(ball(white, 0.66, 0, 0.08, 0.62));           // achterkant

  // nek en hoofd
  const neck = mesh(new THREE.CapsuleGeometry(0.3, 0.7, 8, 18), white, 0, 0.68, -0.95);
  neck.rotation.x = -0.7;
  g.add(neck);
  g.add(ball(white, 0.38, 0, 1.15, -1.38, 0.88, 0.92, 1.15));   // hoofd
  g.add(ball(blush, 0.26, 0, 1.0, -1.74, 0.95, 0.82, 1.1));     // snoet
  for (const s of [-1, 1]) {
    g.add(ball(dark, 0.035, s * 0.1, 1.02, -1.98));               // neusgaatje
    g.add(ball(dark, 0.085, s * 0.27, 1.22, -1.5));               // oog
    g.add(ball(shine, 0.025, s * 0.3, 1.26, -1.57));              // glimpje
    g.add(ball(pink, 0.07, s * 0.28, 1.06, -1.6, 1, 0.6, 1));     // wangetje
    const ear = mesh(new THREE.ConeGeometry(0.11, 0.34, 16), white, s * 0.17, 1.5, -1.26);
    ear.rotation.z = -s * 0.25;
    const inner = mesh(new THREE.ConeGeometry(0.06, 0.22, 12), pink, 0, -0.03, -0.05);
    ear.add(inner);
    g.add(ear);
  }

  // gedraaide gouden hoorn
  const horn = new THREE.Group();
  horn.position.set(0, 1.52, -1.55);
  horn.rotation.x = -1.0;
  horn.add(mesh(new THREE.ConeGeometry(0.11, 1.0, 24), gold, 0, 0.5, 0));
  const spiral = [];
  for (let i = 0; i <= 60; i++) {
    const t = i / 60, a = t * Math.PI * 2 * 4, r = 0.11 * (1 - t) + 0.004;
    spiral.push(V(Math.cos(a) * r, t * 0.98, Math.sin(a) * r));
  }
  horn.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(spiral), 120, 0.02, 6), goldDark));
  g.add(horn);

  // regenboogmanen: 6 lokken van hoofd tot rug
  RAINBOW.forEach((_, i) => {
    const xo = (i - 2.5) * 0.06;
    const wave = Math.sin(i * 1.7) * 0.05;
    g.add(strand([V(xo, 1.48, -1.28), V(xo * 1.3, 1.28, -0.98), V(xo * 1.6 + wave, 1.02, -0.62),
      V(xo * 1.4, 0.82, -0.3), V(xo + wave, 0.68, 0.0)], 0.1, 0.05, rainbow[i]));
  });
  // pony'tje
  RAINBOW.slice(0, 3).forEach((_, i) =>
    g.add(strand([V((i - 1) * 0.06, 1.5, -1.3), V((i - 1) * 0.09, 1.46, -1.5), V((i - 1) * 0.12, 1.32, -1.62)], 0.06, 0.025, rainbow[i])));

  // regenboogstaart
  const tail = new THREE.Object3D();
  tail.position.set(0, 0.0, 2.05);
  g.add(tail);
  RAINBOW.forEach((_, i) => {
    const xo = (i - 2.5) * 0.07;
    g.add(strand([V(xo * 0.5, 0.42, 1.15), V(xo, 0.5, 1.5), V(xo * 1.5, 0.3, 1.85), V(xo * 1.8 + Math.sin(i) * 0.08, -0.05, 2.05)],
      0.1, 0.035, rainbow[i]));
  });

  // pootjes (galopperen / opvouwen)
  const legGeo = new THREE.CapsuleGeometry(0.12, 0.72, 6, 14).translate(0, -0.5, 0);
  const hoofGeo = new THREE.CylinderGeometry(0.12, 0.15, 0.17, 20).translate(0, -1.0, 0);
  const legs = [[-0.36, -0.7, 0, 1.1], [0.36, -0.7, 0.5, 1.1], [-0.36, 0.7, Math.PI, -0.9], [0.36, 0.7, Math.PI + 0.5, -0.9]]
    .map(([x, z, phase, tuck]) => {
      const pivot = new THREE.Group();
      pivot.position.set(x, -0.3, z);
      pivot.add(new THREE.Mesh(legGeo, white), new THREE.Mesh(hoofGeo, gold));
      pivot.userData = { phase, tuck };
      g.add(pivot);
      return pivot;
    });

  // vleugels van losse veertjes
  const featherGeo = new THREE.SphereGeometry(1, 18, 8);
  const featherMats = ["#ffffff", "#fff3fa", "#ffe1f0", "#f1e4ff", "#e2d4ff"].map((c) =>
    smoothMat(c, { side: THREE.DoubleSide, emissive: "#ffd6f0", emissiveIntensity: 0.12 }));
  const makeWing = () => {
    const w = new THREE.Group();
    // lange slagpennen
    for (let i = 0; i < 9; i++) {
      const a = -0.2 + i * 0.13;
      const L = 2.6 - i * 0.14;
      const f = new THREE.Mesh(featherGeo, featherMats[Math.min(4, Math.floor(i / 2))]);
      f.scale.set(L / 2, 0.03, 0.16);
      f.position.set((Math.cos(a) * L) / 2, -i * 0.006, (Math.sin(a) * L) / 2);
      f.rotation.y = -a;
      w.add(f);
    }
    // kleine dekveren bij de schouder
    for (let i = 0; i < 6; i++) {
      const a = -0.1 + i * 0.18;
      const L = 1.2;
      const f = new THREE.Mesh(featherGeo, featherMats[0]);
      f.scale.set(L / 2, 0.05, 0.2);
      f.position.set((Math.cos(a) * L) / 2, 0.03, (Math.sin(a) * L) / 2 - 0.05);
      f.rotation.y = -a;
      w.add(f);
    }
    return w;
  };
  const wings = [-1, 1].map((s) => {
    const pivot = new THREE.Group();
    pivot.position.set(s * 0.5, 0.45, -0.25);
    const w = makeWing();
    w.scale.x = s;
    pivot.add(w);
    g.add(pivot);
    return pivot;
  });

  g.traverse((o) => { if (o.isMesh && o.material !== shine) o.castShadow = true; });
  g.scale.setScalar(1.5);
  return { group: g, wings, legs, hornMat: gold, tail };
}

// ═════════════════════════════════════════════════════════════
//  VUURDRAAK  (kijkt naar +z, naar de unicorn)
// ═════════════════════════════════════════════════════════════
export function buildDragon() {
  const g = new THREE.Group();
  const red = smoothMat("#e0484e", { roughness: 0.45 });
  const dark = smoothMat("#8e2840", { roughness: 0.5 });
  const belly = smoothMat("#ffa45c", { roughness: 0.6 });
  const wingM = smoothMat("#ff8a5c", { side: THREE.DoubleSide, roughness: 0.7 });
  const hornM = smoothMat("#fff1d6", { roughness: 0.4 });
  const eyeMat = smoothMat("#ffe14d", { emissive: "#ffcc00", emissiveIntensity: 1.4 });
  const black = smoothMat("#1d0f1f", { roughness: 0.2 });

  const body = mesh(new THREE.CapsuleGeometry(0.95, 1.5, 10, 24), red);
  body.rotation.x = Math.PI / 2;
  body.scale.set(1.1, 0.95, 1);
  g.add(body);
  const bellyM = mesh(new THREE.CapsuleGeometry(0.78, 1.3, 8, 20), belly, 0, -0.32, 0.1);
  bellyM.rotation.x = Math.PI / 2;
  bellyM.scale.set(1.0, 0.75, 1);
  g.add(bellyM);
  // buikschubben
  for (let i = 0; i < 6; i++) {
    const t = mesh(new THREE.TorusGeometry(0.62 - Math.abs(i - 2.5) * 0.05, 0.035, 8, 32, Math.PI), belly, 0, -0.38, -0.9 + i * 0.38);
    t.rotation.set(0, 0, Math.PI);
    g.add(t);
  }

  const neck = mesh(new THREE.CapsuleGeometry(0.48, 0.8, 8, 18), red, 0, 0.5, 1.5);
  neck.rotation.x = 0.8;
  g.add(neck);
  g.add(ball(red, 0.7, 0, 0.95, 2.3, 1, 0.85, 1.1));     // hoofd
  const snout = mesh(new THREE.CapsuleGeometry(0.4, 0.5, 8, 18), red, 0, 0.75, 2.95);
  snout.rotation.x = Math.PI / 2;
  snout.scale.set(1.05, 0.8, 1);
  g.add(snout);
  for (const s of [-1, 1]) {
    g.add(ball(black, 0.06, s * 0.2, 0.92, 3.4));                  // neusgat
    g.add(ball(eyeMat, 0.17, s * 0.38, 1.15, 2.75));                // oog
    g.add(ball(black, 0.05, s * 0.4, 1.15, 2.9, 0.6, 2.2, 0.6));    // spleetpupil
    const brow = mesh(new THREE.CapsuleGeometry(0.06, 0.3, 4, 8), dark, s * 0.36, 1.32, 2.72);
    brow.rotation.set(0, 0, Math.PI / 2 - s * 0.35);
    g.add(brow);
    // gebogen horens
    const hornPts = [V(s * 0.32, 1.35, 2.2), V(s * 0.45, 1.75, 1.9), V(s * 0.5, 1.95, 1.45), V(s * 0.42, 2.0, 1.15)];
    g.add(strand(hornPts, 0.15, 0.02, hornM));
    g.add(strand([V(s * 0.6, 1.1, 2.0), V(s * 0.85, 1.25, 1.7), V(s * 0.95, 1.3, 1.45)], 0.08, 0.015, hornM));
    // tandjes
    for (let k = 0; k < 3; k++) {
      const tooth = mesh(new THREE.ConeGeometry(0.05, 0.16, 10), hornM, s * (0.18 + k * 0.08), 0.5, 3.35 - k * 0.15);
      tooth.rotation.x = Math.PI;
      g.add(tooth);
    }
    // pootjes met klauwtjes
    for (const z of [0.8, -0.8]) {
      const leg = mesh(new THREE.CapsuleGeometry(0.2, 0.5, 6, 12), red, s * 0.75, -0.75, z);
      leg.rotation.x = 0.4;
      g.add(leg);
      for (let c = -1; c <= 1; c++) {
        const claw = mesh(new THREE.ConeGeometry(0.05, 0.18, 8), hornM, s * 0.75 + c * 0.1, -1.1, z + 0.2);
        claw.rotation.x = 1.4;
        g.add(claw);
      }
    }
  }
  // stekels op de rug en staart
  const spikes = [[1.0, 1.0], [0.35, 1.05], [-0.3, 1.02], [-0.95, 0.95], [-1.6, 0.6], [-2.3, 0.35], [-2.9, 0.15]];
  spikes.forEach(([z, y], i) => {
    const sp = mesh(new THREE.ConeGeometry(0.2 - i * 0.02, 0.6 - i * 0.05, 16), dark, 0, y, z);
    sp.rotation.x = -0.9;
    g.add(sp);
  });
  // staart (aflopende buis) met pijlpunt
  g.add(strand([V(0, 0.1, -1.4), V(0, -0.05, -2.3), V(0.25, -0.2, -3.2), V(0.1, -0.3, -4.0), V(-0.2, -0.3, -4.5)], 0.5, 0.12, red));
  const tip = mesh(new THREE.ConeGeometry(0.32, 0.75, 4), dark, -0.25, -0.3, -4.75);
  tip.rotation.x = -Math.PI / 2;
  tip.scale.set(1, 0.35, 1);
  g.add(tip);

  // bek (waar het vuur uitkomt)
  const mouth = new THREE.Object3D();
  mouth.position.set(0, 0.55, 3.6);
  g.add(mouth);
  const mouthGlow = new THREE.Mesh(new THREE.SphereGeometry(0.45, 20, 14),
    new THREE.MeshBasicMaterial({ color: "#ffb347", transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending }));
  mouthGlow.position.copy(mouth.position);
  g.add(mouthGlow);

  // vleermuisvleugels met botjes
  const shape = new THREE.Shape();
  shape.moveTo(0, 0.6);
  shape.lineTo(2.2, 1.6);
  shape.lineTo(4.6, 2.0);
  shape.quadraticCurveTo(3.7, 1.0, 4.4, 0.4);
  shape.quadraticCurveTo(3.4, 0.1, 3.3, -0.7);
  shape.quadraticCurveTo(2.5, -0.2, 1.9, -0.9);
  shape.quadraticCurveTo(1.0, -0.3, 0, -0.6);
  shape.closePath();
  const wingGeo = new THREE.ShapeGeometry(shape, 24).rotateX(-Math.PI / 2);
  const P = (x, y) => V(x, 0.02, -y);
  const wrist = P(2.2, 1.6);
  const wings = [-1, 1].map((s) => {
    const pivot = new THREE.Group();
    pivot.position.set(s * 0.95, 0.55, 0.2);
    const w = new THREE.Group();
    w.add(new THREE.Mesh(wingGeo, wingM));
    w.add(bone(P(0, 0.6), wrist, 0.09, dark));
    for (const [x, y] of [[4.6, 2.0], [4.4, 0.4], [3.3, -0.7], [1.9, -0.9]]) w.add(bone(wrist, P(x, y), 0.05, dark));
    const claw = mesh(new THREE.ConeGeometry(0.06, 0.25, 8), hornM, wrist.x, 0.15, wrist.z);
    w.add(claw);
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

// ═════════════════════════════════════════════════════════════
//  MUNTJE met rand en ster
// ═════════════════════════════════════════════════════════════
const coinMat = smoothMat("#ffd23f", { metalness: 0.6, roughness: 0.28, emissive: "#b07400", emissiveIntensity: 0.45 });
const coinEdgeMat = smoothMat("#f2a81d", { metalness: 0.6, roughness: 0.3, emissive: "#8a5600", emissiveIntensity: 0.4 });
function starShape(outer, inner) {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? inner : outer, a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    if (i === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  s.closePath();
  return s;
}
const coinParts = {
  face: new THREE.CylinderGeometry(1.0, 1.0, 0.22, 48).rotateX(Math.PI / 2),
  rim: new THREE.TorusGeometry(0.95, 0.09, 12, 48),
  star: new THREE.ExtrudeGeometry(starShape(0.55, 0.24), {
    depth: 0.06, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 3,
  }).translate(0, 0, 0.08),
};
export function buildCoin() {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(coinParts.face, coinMat), new THREE.Mesh(coinParts.rim, coinEdgeMat));
  const front = new THREE.Mesh(coinParts.star, coinEdgeMat);
  const back = new THREE.Mesh(coinParts.star, coinEdgeMat);
  back.rotation.y = Math.PI;
  g.add(front, back);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return g;
}

// ═════════════════════════════════════════════════════════════
//  LANDSCHAP (worden heel vaak getekend, dus samengevoegd)
// ═════════════════════════════════════════════════════════════
export function buildDecorGeometries() {
  // boomstam met twee takjes
  const trunk = merge([
    new THREE.CylinderGeometry(0.22, 0.36, 2.0, 10).translate(0, 1.0, 0),
    new THREE.CylinderGeometry(0.07, 0.1, 0.8, 6).rotateZ(0.8).translate(0.35, 1.5, 0),
    new THREE.CylinderGeometry(0.06, 0.09, 0.7, 6).rotateZ(-0.9).translate(-0.3, 1.7, 0.05),
  ]);
  // boomkroon van 4 bollen
  const crown = merge([
    new THREE.IcosahedronGeometry(1.15, 2).translate(0, 2.7, 0),
    new THREE.IcosahedronGeometry(0.8, 2).translate(0.75, 2.4, 0.2),
    new THREE.IcosahedronGeometry(0.75, 2).translate(-0.7, 2.45, -0.15),
    new THREE.IcosahedronGeometry(0.7, 2).translate(0.1, 3.4, -0.1),
  ]);
  // kristalcluster
  const crystal = merge([
    new THREE.OctahedronGeometry(0.7, 0).scale(1, 2.2, 1).translate(0, 1.4, 0),
    new THREE.OctahedronGeometry(0.45, 0).scale(1, 2.0, 1).rotateZ(0.45).translate(0.55, 0.8, 0.1),
    new THREE.OctahedronGeometry(0.38, 0).scale(1, 1.9, 1).rotateZ(-0.5).rotateY(1).translate(-0.45, 0.7, -0.2),
  ]);
  // bloem: 5 blaadjes + hartje
  const petals = [];
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    petals.push(new THREE.SphereGeometry(0.16, 10, 6).scale(1, 0.4, 0.7).translate(Math.cos(a) * 0.17, 0.62, Math.sin(a) * 0.17));
  }
  petals.push(new THREE.SphereGeometry(0.1, 10, 6).translate(0, 0.66, 0));
  const flower = merge(petals);
  const stem = merge([
    new THREE.CylinderGeometry(0.03, 0.04, 0.62, 6).translate(0, 0.31, 0),
    new THREE.SphereGeometry(0.1, 8, 4).scale(1.4, 0.3, 0.6).rotateZ(0.5).translate(0.1, 0.25, 0),
  ]);
  // steen
  const rock = new THREE.DodecahedronGeometry(0.9, 1).scale(1, 0.7, 1).translate(0, 0.2, 0);
  // graspolletje
  const blades = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    blades.push(new THREE.ConeGeometry(0.06, 0.55, 4).rotateZ(Math.cos(a) * 0.35).rotateX(Math.sin(a) * 0.35)
      .translate(Math.cos(a) * 0.1, 0.27, Math.sin(a) * 0.1));
  }
  const grass = merge(blades);
  return { trunk, crown, crystal, flower, stem, rock, grass };
}

export const cloudGeometry = () => new THREE.IcosahedronGeometry(1, 3);
