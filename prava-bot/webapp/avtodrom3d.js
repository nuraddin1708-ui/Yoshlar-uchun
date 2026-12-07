// 3D avtodrom: "B" toifa mashqlari IIV 27-son buyrug'i (2024) talablari bo'yicha.
// Birliklar: metr va soniya. Mashina boshida -z (shimol) yo'nalishiga qarab turadi.
import * as THREE from "three";
import { GLTFLoader } from "./vendor/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "./vendor/jsm/libs/meshopt_decoder.module.js";
import { Sky } from "./vendor/jsm/objects/Sky.js";

// ---------- MASHINALAR (past poligonli, logotipsiz) ----------
// O'lchamlar (metr) ishlab chiqaruvchi va ma'lumotnoma saytlaridagi qiymatlar bo'yicha: uzunlik, kenglik, o'q oralig'i.
// model — 3D fayl (CC-BY-4.0, mualliflar CREDITS.md da), yaw — modelni oldi −z ga qaratish uchun burilish.
export const CARS = {
  gentra: { name: "Gentra", color: 0x111111, len: 4.515, wid: 1.725, wb: 2.6, acc: 2.9, type: "sedan", model: "gentra", yaw: 0 },
  cobalt: { name: "Cobalt", color: 0xf4f4f2, len: 4.479, wid: 1.735, wb: 2.62, acc: 3.0, type: "sedan", cabH: 0.6 },   // balandligi 1,514 m
  malibu: { name: "Malibu", color: 0xdcdcdc, len: 4.933, wid: 1.854, wb: 2.829, acc: 3.4, type: "sedan", model: "malibu", yaw: Math.PI },
  spark: { name: "Spark", color: 0xd8262f, len: 3.64, wid: 1.597, wb: 2.375, acc: 2.6, type: "hatch", cabH: 0.6 },
  damas: { name: "Damas", color: 0xfafafa, len: 3.485, wid: 1.4, wb: 1.84, acc: 2.2, type: "van", model: "damas", yaw: -Math.PI / 2 },
};

const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
const modelCache = {};
function loadModel(name) { return modelCache[name] ||= loader.loadAsync(`models/${name}.glb`).then(g => g.scene); }

// ---------- MASHINA GRAFIKASI: materiallar, aks ettirish, chiroqlar ----------
// Zaif telefonlarda (≤ 4 yadro yoki ≤ 2 GB xotira) yaltiroq lak qatlami (clearcoat) o'chiriladi
// Kompyuter (Telegram Desktop, macOS, Web yoki sichqonchali brauzer): alohida interfeys va yuqori sifatli grafika
export const DESK = (() => { try { const p = window.Telegram?.WebApp?.platform;
  if (["tdesktop", "macos", "web", "weba", "webk", "unigram"].includes(p)) return true;
  if (["android", "android_x", "ios"].includes(p)) return false;
  return matchMedia("(pointer: fine)").matches && !navigator.maxTouchPoints; } catch (e) { return false; } })();
const LOWQ = !DESK && typeof navigator !== "undefined" && ((navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 2);
let ENV = null;   // mashina bo'yog'i va oynalari uchun arzon aks ettirish xaritasi (PMREM, bir marta yasaladi)
export function setCarEnv(renderer) {
  if (ENV || !renderer) return ENV;
  const s = new THREE.Scene(), geo = new THREE.SphereGeometry(10, 24, 12), p = geo.attributes.position, col = [];
  const top = new THREE.Color(0x5d8fcf), hor = new THREE.Color(0xdfe9f2), gnd = new THREE.Color(0x3f4a38), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) { const y = p.getY(i) / 10;
    if (y > 0) c.copy(hor).lerp(top, Math.pow(y, 0.55)); else c.copy(hor).lerp(gnd, Math.min(1, -y * 5)); col.push(c.r, c.g, c.b); }
  geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  s.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  // yorug' panellar: quyosh va osmon "softbox"i — bo'yoqda yaltiroq yo'llar beradi
  const lm = new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 4.8, 4.4), side: THREE.DoubleSide });
  const sun = new THREE.Mesh(new THREE.CircleGeometry(1.2, 16), lm); sun.position.setFromSphericalCoords(9, THREE.MathUtils.degToRad(55), THREE.MathUtils.degToRad(200)); sun.lookAt(0, 0, 0);
  const box = new THREE.Mesh(new THREE.PlaneGeometry(9, 2.5), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.7, 1.8), side: THREE.DoubleSide }));
  box.position.y = 9; box.rotation.x = Math.PI / 2; s.add(sun, box);
  const pm = new THREE.PMREMGenerator(renderer); ENV = pm.fromScene(s, 0.03).texture; pm.dispose();
  s.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); });
  return ENV;
}
// lak bo'yoq: oq/och ranglar — metallsiz, to'q ranglar — "metallik"
export function paintMat(color, extra = {}) {
  const c = new THREE.Color(color), lum = c.r * 0.3 + c.g * 0.6 + c.b * 0.1;
  const m = new (LOWQ ? THREE.MeshStandardMaterial : THREE.MeshPhysicalMaterial)({ color, metalness: lum > 0.6 ? 0.05 : 0.45, roughness: lum > 0.6 ? 0.32 : 0.38, envMap: ENV, envMapIntensity: 1, ...extra });
  if (!LOWQ) Object.assign(m, { clearcoat: 1, clearcoatRoughness: 0.07 });
  return m;
}
function carMats(spec) {
  const S = (o) => new THREE.MeshStandardMaterial({ envMap: ENV, ...o });
  return {
    paint: paintMat(spec.color),
    glass: S({ color: 0x0a0f15, metalness: 0, roughness: 0.04, envMapIntensity: 2.2 }),
    trim: S({ color: 0x0f1011, metalness: 0.1, roughness: 0.55, envMapIntensity: 0.6 }),
    under: new THREE.MeshStandardMaterial({ color: 0x0c0c0c, roughness: 0.95 }),
    chrome: S({ color: 0xd9dee3, metalness: 1, roughness: 0.12 }),
    bezel: S({ color: 0x2c3035, metalness: 0.7, roughness: 0.22 }),
    rim: S({ color: 0xb8bdc3, metalness: 0.85, roughness: 0.27 }),
    tyre: new THREE.MeshStandardMaterial({ color: 0x171717, roughness: 0.9, side: THREE.DoubleSide }),
  };
}

// bir nechta geometriyani bitta (indekssiz, position + normal) geometriyaga birlashtiradi — kam draw call
function mergeGeo(list) {
  let n = 0; const gs = list.map(g => { g = g.index ? g.toNonIndexed() : g; if (!g.attributes.normal) g.computeVertexNormals(); n += g.attributes.position.count; return g; });
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3); let o = 0;
  for (const g of gs) { pos.set(g.attributes.position.array, o); nor.set(g.attributes.normal.array, o); o += g.attributes.position.count * 3; }
  const r = new THREE.BufferGeometry(); r.setAttribute("position", new THREE.BufferAttribute(pos, 3)); r.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  return r;
}
// yumaloq burchakli yassi plastinka (chiroq oynasi, panjara, nomer): +z tomonga qaragan
function plateGeo(w, h, d = 0.02, r = Math.min(w, h) * 0.35) {
  const s = new THREE.Shape(), x = w / 2, y = h / 2;
  s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.quadraticCurveTo(x, -y, x, -y + r); s.lineTo(x, y - r); s.quadraticCurveTo(x, y, x - r, y);
  s.lineTo(-x + r, y); s.quadraticCurveTo(-x, y, -x, y - r); s.lineTo(-x, -y + r); s.quadraticCurveTo(-x, -y, -x + r, -y);
  return new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: 3 }).translate(0, 0, -d / 2);
}
// geometriyani p nuqtaga, +z ni n normal bo'yicha qaratib joylaydi
const _up = new THREE.Vector3(0, 1, 0), _m4 = new THREE.Matrix4();
function placeGeo(geo, p, n) { _m4.lookAt(n, new THREE.Vector3(), Math.abs(n.y) > 0.95 ? new THREE.Vector3(0, 0, -1) : _up).setPosition(p); return geo.applyMatrix4(_m4); }
// sirtga nur: mashina tashqarisidan ichkariga, birinchi tegish nuqtasi va tashqi normal (g mahalliy koordinatalarida)
const _ray = new THREE.Raycaster();
function hitSurf(g, objs, o, d) {
  g.updateMatrixWorld(true); const inv = g.matrixWorld.clone().invert();
  _ray.set(o.clone().applyMatrix4(g.matrixWorld), d.clone().transformDirection(g.matrixWorld));
  const h = _ray.intersectObjects(objs, true).find(h => h.face && h.object.visible); if (!h) return null;
  const n = h.face.normal.clone().transformDirection(h.object.matrixWorld).transformDirection(inv);
  if (n.dot(d) > 0) n.negate();   // ikki tomonlama materialda ichki normal bo'lishi mumkin
  return { p: h.point.applyMatrix4(inv), n };
}
// yaltirash (glow) uchun dumaloq tekstura — bitta, keshlangan
let GLOW = null;
function glowTex() {
  if (GLOW) return GLOW;
  const c = document.createElement("canvas"); c.width = c.height = 64; const g = c.getContext("2d"), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, "rgba(255,255,255,1)"); r.addColorStop(0.25, "rgba(255,255,255,0.55)"); r.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = r; g.fillRect(0, 0, 64, 64); GLOW = new THREE.CanvasTexture(c); GLOW.colorSpace = THREE.SRGBColorSpace; return GLOW;
}
// mashina tagidagi yumshoq soya (kontakt soyasi)
let SHADOW = null;
function contactShadow(W, L) {
  if (!SHADOW) { const c = document.createElement("canvas"); c.width = 64; c.height = 128; const g = c.getContext("2d");
    g.setTransform(1, 0, 0, 2, 0, 0); const r = g.createRadialGradient(32, 32, 4, 32, 32, 32);
    r.addColorStop(0, "rgba(0,0,0,0.85)"); r.addColorStop(0.55, "rgba(0,0,0,0.6)"); r.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = r; g.fillRect(0, 0, 64, 64); SHADOW = new THREE.CanvasTexture(c); }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(W * 1.3, L * 1.12), new THREE.MeshBasicMaterial({ map: SHADOW, transparent: true, depthWrite: false, opacity: 0.75, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  m.rotation.x = -Math.PI / 2; m.position.y = 0.02; m.renderOrder = 1; return m;
}
// O'zbekiston davlat raqami (namuna: 01 A 777 AA)
let PLATE = null;
function plateTex() {
  if (PLATE) return PLATE;
  const c = document.createElement("canvas"); c.width = 256; c.height = 56; const g = c.getContext("2d");
  g.fillStyle = "#fff"; g.fillRect(0, 0, 256, 56); g.strokeStyle = "#111"; g.lineWidth = 4; g.strokeRect(2, 2, 252, 52);
  g.fillRect?.call(g, 0, 0, 0, 0); g.fillStyle = "#111"; g.fillRect(52, 6, 3, 44);
  g.font = "bold 36px Arial, sans-serif"; g.textBaseline = "middle"; g.fillText("01", 8, 30); g.fillText("A 777 AA", 62, 30);
  [["#0099b5", 8], ["#fff", 14], ["#1eb53a", 20]].forEach(([cl, y]) => { g.fillStyle = cl; g.fillRect(222, y, 26, 6); });
  g.fillStyle = "#111"; g.font = "bold 13px Arial, sans-serif"; g.fillText("UZ", 225, 40);
  PLATE = new THREE.CanvasTexture(c); PLATE.colorSpace = THREE.SRGBColorSpace; return PLATE;
}

// Chiroqlar joylashuvi (metr): x — yarim kenglikdan ulush, y — balandlik; F — old, R — orqa, S — yon (z — o'qdan ulush)
// k: head (fara + kunduzgi chiroq), ind (povorotnik), tail (gabarit + tormoz), rev (orqaga yurish), chm (3-tormoz chirog'i)
const LAMPS = {
  sedan: [["F", "head", 0.62, 0.68, 0.4, 0.15], ["F", "ind", 0.84, 0.6, 0.1, 0.05], ["R", "tail", 0.66, 0.93, 0.3, 0.1], ["R", "ind", 0.66, 0.855, 0.3, 0.05],
    ["R", "rev", 0.66, 0.8, 0.24, 0.045], ["R", "chm", 0, 1.08, 0.24, 0.03], ["S", "ind", -0.19, 0.78, 0.08, 0.03]],
  hatch: [["F", "head", 0.6, 0.77, 0.42, 0.19], ["F", "ind", 0.8, 0.64, 0.1, 0.05], ["R", "tail", 0.83, 1.07, 0.15, 0.13], ["R", "ind", 0.83, 0.975, 0.15, 0.07],
    ["R", "rev", 0.83, 0.91, 0.14, 0.055], ["R", "chm", 0, 1.47, 0.28, 0.03], ["S", "ind", -0.2, 0.8, 0.08, 0.03]],
  van: [["F", "head", 0.66, 0.78, 0.26, 0.16], ["F", "ind", 0.66, 0.66, 0.26, 0.06], ["R", "tail", 0.85, 0.86, 0.14, 0.16], ["R", "ind", 0.85, 0.72, 0.14, 0.1],
    ["R", "rev", 0.85, 0.62, 0.14, 0.07], ["S", "ind", -0.15, 0.75, 0.08, 0.03]],
  // 3D modellar: o'z chiroqlari bor, ustidan faqat yonganda ko'rinadigan nurli qatlam (o'rinlar ekran rasmlari bo'yicha tekshirilgan)
  gentra: [["F", "ind", 0.85, 0.70, 0.1, 0.06], ["R", "tail", 0.72, 0.93, 0.3, 0.1], ["R", "ind", 0.72, 0.86, 0.26, 0.05], ["R", "rev", 0.55, 0.88, 0.12, 0.05],
    ["R", "chm", 0, 1.12, 0.22, 0.03], ["S", "ind", -0.19, 0.8, 0.08, 0.03]],
  malibu: [["F", "ind", 0.84, 0.74, 0.12, 0.05], ["R", "tail", 0.74, 0.95, 0.34, 0.08], ["R", "ind", 0.74, 0.89, 0.3, 0.045], ["R", "rev", 0.5, 0.9, 0.14, 0.04],
    ["R", "chm", 0, 1.16, 0.22, 0.03], ["S", "ind", -0.185, 0.82, 0.08, 0.03]],
  damas: [["F", "ind", 0.72, 0.62, 0.14, 0.06], ["R", "tail", 0.86, 0.95, 0.12, 0.14], ["R", "ind", 0.86, 0.8, 0.12, 0.1], ["R", "rev", 0.86, 0.68, 0.12, 0.07],
    ["S", "ind", -0.15, 0.78, 0.08, 0.03]],
};
// chiroq materiallari va boshqaruv: car.userData.lights.set({ left, right, hazard, brake, reverse })
// left/right/hazard — shu daqiqada yonib turganmi (miltillash fazasini chaqiruvchi beradi)
function makeLights(g) {
  const E = (col, em, i) => new THREE.MeshStandardMaterial({ color: col, emissive: em, emissiveIntensity: i, roughness: 0.2, metalness: 0, envMap: ENV, envMapIntensity: 0.4 });
  const mats = { L: E(0x6a3204, 0xff8a00, 0), R: E(0x6a3204, 0xff8a00, 0), tail: E(0x5a0606, 0xff0500, 0.5), chm: E(0x3a0505, 0xff0500, 0), rev: E(0xd8dde2, 0xffffff, 0), head: E(0xc9d3de, 0xfff4e0, 0.35) };
  const ON = { L: 5, R: 5, tail: 2.6, chm: 2.6, rev: 2.5 }, OFF = { L: 0, R: 0, tail: 0.5, chm: 0, rev: 0 };
  const st = {}, L = { mats, meshes: { L: [], R: [], tail: [], chm: [], rev: [] }, glow: { L: [], R: [], tail: [], chm: [], rev: [] }, hideOff: false,
    set(s) {
      const want = { L: !!(s.left || s.hazard), R: !!(s.right || s.hazard), tail: !!s.brake, chm: !!s.brake, rev: !!s.reverse };
      for (const k in want) { if (st[k] === want[k]) continue; st[k] = want[k];
        mats[k].emissiveIntensity = want[k] ? ON[k] : OFF[k];
        L.glow[k].forEach(q => q.visible = want[k]); if (L.hideOff) L.meshes[k].forEach(q => q.visible = want[k]); }
    },
    reset() { for (const k in st) delete st[k]; } };
  g.userData.lights = L; return L;
}
// chiroqlarni kuzov sirtiga joylaydi (nur bilan): hideOff — 3D modelda o'chiq chiroq ko'rinmaydi (modelning o'z chirog'i qoladi)
function buildLamps(g, objs, spec, layout, hideOff) {
  const L = g.userData.lights, W = spec.wid, Lh = spec.len, old = g.getObjectByName("lamps"); if (old) { g.remove(old); old.traverse(q => q.geometry?.dispose()); }
  const grp = new THREE.Group(); grp.name = "lamps"; g.add(grp); L.hideOff = hideOff;
  for (const k in L.meshes) { L.meshes[k] = []; L.glow[k] = []; }
  const parts = {}, glowCol = { L: 0xffa020, R: 0xffa020, tail: 0xff2a1a, chm: 0xff2a1a, rev: 0xffffff }, gsz = { L: 0.42, R: 0.42, tail: 0.5, chm: 0.32, rev: 0.32 };
  for (const [side, kind, xf, y, w, h] of layout) {
    if (hideOff && kind === "head") continue;
    for (const sx of xf === 0 && side !== "S" ? [0] : [-1, 1]) {
      let hit;
      if (side === "S") hit = hitSurf(g, objs, new THREE.Vector3(sx * W, y, xf * Lh), new THREE.Vector3(-sx, 0, 0));
      else { const fz = side === "F" ? -1 : 1; hit = hitSurf(g, objs, new THREE.Vector3(sx * xf * W / 2, y, fz * Lh), new THREE.Vector3(0, 0, -fz)); }
      if (!hit) continue;
      const key = kind === "ind" ? (sx < 0 ? "L" : "R") : kind === "chm" ? "chm" : kind;
      if (side !== "S") { hit.n.z += (side === "F" ? -0.5 : 0.5); hit.n.normalize(); }   // chiroq oynasi ko'proq oldinga/orqaga qarasin
      const p = hit.p.clone().addScaledVector(hit.n, hideOff ? 0.012 : 0.008);
      if (!hideOff && kind !== "chm") (parts.bezel ||= []).push(placeGeo(plateGeo(w + 0.025, h + 0.02, 0.012), hit.p.clone().addScaledVector(hit.n, 0.003), hit.n));
      (parts[key] ||= []).push(placeGeo(plateGeo(w, h, 0.014), p, hit.n));
      if (glowCol[key] !== undefined) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: glowCol[key], blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
        sp.position.copy(p).addScaledVector(hit.n, 0.04); sp.scale.setScalar(gsz[key] * (side === "S" ? 0.6 : 1)); sp.visible = false; grp.add(sp); L.glow[key].push(sp); }
    }
  }
  for (const k in parts) { const m = new THREE.Mesh(mergeGeo(parts[k]), k === "bezel" ? g.userData.mats?.bezel || L.mats.tail : L.mats[k]);
    grp.add(m); if (L.meshes[k]) { L.meshes[k].push(m); if (hideOff) m.visible = false; } }
  L.reset();
}

// ---------- PROTSEDURAL MASHINA (Cobalt, Spark; 3D model yuklanmaguncha boshqalar ham) ----------
// Yon profil: s — oldidan orqagacha ulush (0..1), qiymat — metr. top — kuzov ust chizig'i (kapot, belbog' chizig'i, yukxona),
// bot — pastki chiziq, wid — yarim kenglikdan ulush (tepadan qaraganda burchaklar yumaloq). gh — oyna qismi:
// a → a2 old oyna, a2 → c2 tom, c2 → c orqa oyna; bp — o'rta (B) ustun, side — yon oynalar tugaydigan joy; doors — eshik choklari
const SHAPE = {
  sedan: { top: [[0, 0.63], [0.01, 0.69], [0.03, 0.735], [0.09, 0.78], [0.2, 0.86], [0.29, 0.93], [0.34, 0.95], [0.7, 0.99], [0.78, 1.02], [0.95, 1.03], [0.985, 0.98], [1, 0.87]],
    bot: [[0, 0.3], [0.03, 0.25], [0.1, 0.21], [0.9, 0.21], [0.97, 0.27], [1, 0.4]],
    wid: [[0, 0.8], [0.012, 0.89], [0.04, 0.96], [0.1, 0.99], [0.2, 1], [0.85, 1], [0.95, 0.97], [0.99, 0.9], [1, 0.8]],
    roof: 1.475, gh: { a: 0.3, a2: 0.47, c2: 0.69, c: 0.835, bp: [0.535, 0.555], side: 0.675 }, doors: [0.305, 0.545, 0.705], tyre: 0.31, tw: 0.2, rim: 0.19, spokes: 5 },
  hatch: { top: [[0, 0.65], [0.012, 0.72], [0.035, 0.77], [0.1, 0.83], [0.2, 0.9], [0.26, 0.94], [0.32, 0.95], [0.75, 1.0], [0.9, 1.03], [0.965, 1.04], [0.99, 0.99], [1, 0.9]],
    bot: [[0, 0.32], [0.03, 0.26], [0.12, 0.21], [0.88, 0.21], [0.97, 0.28], [1, 0.45]],
    wid: [[0, 0.79], [0.015, 0.89], [0.05, 0.96], [0.12, 0.99], [0.22, 1], [0.86, 1], [0.95, 0.97], [0.99, 0.91], [1, 0.84]],
    roof: 1.485, gh: { a: 0.26, a2: 0.475, c2: 0.925, c: 0.985, bp: [0.535, 0.56], side: 0.825 }, doors: [0.31, 0.55, 0.72], tyre: 0.29, tw: 0.17, rim: 0.18, spokes: 8 },
  van: { top: [[0, 0.62], [0.02, 0.9], [0.05, 0.98], [1, 0.98]], bot: [[0, 0.32], [0.04, 0.24], [0.96, 0.24], [1, 0.32]],
    wid: [[0, 0.9], [0.03, 0.98], [0.08, 1], [0.97, 1], [1, 0.95]],
    roof: 1.86, gh: { a: 0.035, a2: 0.17, c2: 0.985, c: 1.0, bp: [0.42, 0.44], side: 0.99 }, doors: [0.2, 0.44, 0.75], tyre: 0.27, tw: 0.16, rim: 0.16, spokes: 6 },
};
const lerpP = (P, s) => { if (s <= P[0][0]) return P[0][1]; for (let i = 1; i < P.length; i++) if (s <= P[i][0]) { const [a, va] = P[i - 1], [b, vb] = P[i]; return va + (vb - va) * (s - a) / (b - a); } return P[P.length - 1][1]; };
// kuzov kesimi (o'ng yarmi, pastki markazdan ustki markazgacha 15 nuqta): yumaloq burchaklar, tepaga torayish (tumblehome)
function bodyHalf(w, y0, y1, crown) {
  const h = y1 - y0, rb = Math.min(0.07, h * 0.25), rt = Math.min(0.14, h * 0.4), wt = w - 0.05 * Math.min(1, h / 0.5), R = [[0, y0], [(w - rb) * 0.5, y0]], d = Math.PI / 180;
  for (const a of [-90, -60, -30, 0]) R.push([w - rb + rb * Math.cos(a * d), y0 + rb + rb * Math.sin(a * d)]);
  for (const t of [0.3, 0.6, 0.85]) R.push([w + (wt - w) * t * t, y0 + rb + (h - rb - rt) * t]);
  for (const a of [0, 30, 60, 90]) R.push([wt - rt + rt * Math.cos(a * d), y1 - rt + rt * Math.sin(a * d)]);
  R.push([(wt - rt) * 0.5, y1 + crown * 0.75], [0, y1 + crown]);
  return R;
}
// kesimlar bo'ylab sirt (loft): groupOf(k, j) — k va k+1 kesim orasidagi j-bo'lak qaysi materialga tegishli
function loft(rings, zs, closed, flip, groupOf, nG, caps) {
  const n = rings[0].length, pos = [], idx = Array.from({ length: nG }, () => []);
  rings.forEach((r, k) => r.forEach(([x, y]) => pos.push(x, y, zs[k])));
  const segs = closed ? n : n - 1;
  for (let k = 0; k < rings.length - 1; k++) for (let j = 0; j < segs; j++) {
    const a = k * n + j, b = k * n + (j + 1) % n, c = a + n, d = b + n, I = idx[groupOf(k, j)];
    flip ? I.push(a, c, b, b, c, d) : I.push(a, b, c, b, d, c);
  }
  if (caps) for (const k of [0, rings.length - 1]) {   // uchlarini yopish (markazdan yelpig'ich)
    const r = rings[k]; let cx = 0, cy = 0; r.forEach(([x, y]) => { cx += x / n; cy += y / n; }); const ci = pos.length / 3; pos.push(cx, cy, zs[k]);
    for (let j = 0; j < n; j++) { const a = k * n + j, b = k * n + (j + 1) % n; k === 0 ? idx[0].push(ci, b, a) : idx[0].push(ci, a, b); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  const all = []; idx.forEach((I, gi) => { g.addGroup(all.length, I.length, gi); all.push(...I); }); g.setIndex(all); g.computeVertexNormals();
  return g;
}
function wheel(sh, sx) {
  const R = sh.tyre, tw = sh.tw, rr = sh.rim, c = 0.04, prof = [], d = Math.PI / 180;
  prof.push(new THREE.Vector2(rr, -tw / 2));
  for (const a of [-90, -60, -30, 0]) prof.push(new THREE.Vector2(R - c + c * Math.cos(a * d), -tw / 2 + c + c * Math.sin(a * d)));
  for (const a of [0, 30, 60, 90]) prof.push(new THREE.Vector2(R - c + c * Math.cos(a * d), tw / 2 - c + c * Math.sin(a * d)));
  prof.push(new THREE.Vector2(rr, tw / 2));
  const tyre = mergeGeo([new THREE.LatheGeometry(prof, 22).rotateZ(-Math.PI / 2),
    new THREE.CylinderGeometry(rr, rr, tw * 0.9, 18, 1, true).rotateZ(-Math.PI / 2),           // gardish (ichi qora)
    new THREE.CircleGeometry(rr, 18).rotateY(Math.PI / 2).translate(-tw * 0.05, 0, 0)]);      // tormoz diski tomoni
  const parts = [new THREE.TorusGeometry(rr, 0.013, 5, 22).rotateY(Math.PI / 2).translate(tw * 0.42, 0, 0),
    new THREE.CylinderGeometry(rr * 0.27, rr * 0.33, 0.05, 12).rotateZ(-Math.PI / 2).translate(tw * 0.36, 0, 0)];
  for (let i = 0; i < sh.spokes; i++) { const a = i / sh.spokes * Math.PI * 2;
    parts.push(new THREE.BoxGeometry(0.03, rr * 0.72, sh.spokes > 6 ? 0.03 : 0.055).translate(tw * 0.33, rr * 0.6, 0).rotateX(a)); }
  const w = new THREE.Group(); w.add(new THREE.Mesh(tyre, null), new THREE.Mesh(mergeGeo(parts), null)); w.scale.x = sx;
  return w;
}
function procCar(spec) {
  const g = new THREE.Group(), L = spec.len, W = spec.wid, sh = SHAPE[spec.type] || SHAPE.sedan, M = g.userData.mats = carMats(spec), G = sh.gh;
  const zOf = s => -L / 2 + s * L, wz = [0.5 - spec.wb / 2 / L, 0.5 + spec.wb / 2 / L], Ra = sh.tyre + 0.065;
  const at = s => { let y0 = lerpP(sh.bot, s); for (const c of wz) { const dz = (s - c) * L; if (Math.abs(dz) < Ra) y0 = Math.max(y0, sh.tyre + Math.sqrt(Ra * Ra - dz * dz)); }
    return { w: W / 2 * lerpP(sh.wid, s), y0, y1: lerpP(sh.top, s) }; };
  // kesim o'rinlari: uchlarda va g'ildirak o'yiqlarida zichroq
  let ss = [0, 0.004, 0.012, 0.025, 0.04, 0.06, 0.09, 0.13, 0.18, 0.23, 0.27, 0.32, 0.37, 0.43, 0.5, 0.57, 0.63, 0.69, 0.74, 0.8, 0.85, 0.9, 0.93, 0.955, 0.975, 0.988, 0.996, 1];
  for (const c of wz) for (let i = -8; i <= 8; i++) ss.push(c + i / 8 * (Ra + 0.004) / L);
  ss = ss.filter(s => s >= 0 && s <= 1).sort((a, b) => a - b).filter((s, i, a) => i === 0 || s - a[i - 1] > 0.003);
  const full = R => [...R, ...R.slice(1, 14).reverse().map(([x, y]) => [-x, y])];
  const halves = ss.map(s => { const q = at(s); return bodyHalf(q.w, q.y0, q.y1, 0.025); });
  const body = new THREE.Mesh(loft(halves.map(full), ss.map(zOf), true, false, (k, j) => (j <= 2 || j >= 25 ? 1 : 0), 2, true), [M.paint, M.under]);
  g.add(body);
  const surfX = (s, y) => { const R = bodyHalf(at(s).w, at(s).y0, at(s).y1, 0.025); for (let i = 3; i < 13; i++) { const [x0, y0] = R[i - 1], [x1, y1] = R[i]; if (y >= y0 && y <= y1) return x0 + (x1 - x0) * (y - y0) / (y1 - y0 || 1); } return R[8][0]; };
  // oyna qismi (greenhouse): yon oynalar, old va orqa oyna, tom, ustunlar
  const belt = s => at(s).y1 - 0.065, roofAt = s => sh.roof - 0.03 * ((s - (G.a2 + G.c2) / 2) / ((G.c2 - G.a2) / 2)) ** 2;
  const ease = t => 1 - (1 - Math.max(0, Math.min(1, t))) ** 1.6;
  let gs = []; for (let i = 0; i <= 6; i++) gs.push(G.a + (G.a2 - G.a) * i / 6); for (let i = 1; i < 7; i++) gs.push(G.a2 + (G.c2 - G.a2) * i / 7); for (let i = 0; i <= 5; i++) gs.push(G.c2 + (G.c - G.c2) * i / 5);
  gs.push(...G.bp, G.side); gs = gs.sort((a, b) => a - b).filter((s, i, a) => i === 0 || s - a[i - 1] > 0.002);
  const ghRings = gs.map(s => {
    const yb = belt(s), H = roofAt(Math.max(G.a2, Math.min(G.c2, s))) - yb, f = s < G.a2 ? ease((s - G.a) / (G.a2 - G.a)) : s > G.c2 ? ease((G.c - s) / (G.c - G.c2)) : 1;
    const h = Math.max(0.004, H * f), wb = at(s).w - 0.075, wt = wb - 0.15 * Math.min(1, h / 0.3), rc = Math.min(0.1, h * 0.5), yt = yb + h, d = Math.PI / 180, R = [];
    for (const t of [0, 0.07, 0.5, 1]) R.push([wb + (wt - wb) * t, yb + (h - rc) * t]);
    for (const a of [30, 60, 90]) R.push([wt - rc + rc * Math.cos(a * d), yt - rc + rc * Math.sin(a * d)]);
    R.push([(wt - rc) * 0.5, yt + 0.03 * f], [0, yt + 0.04 * f]);
    return [...R.slice(0, 8).map(([x, y]) => [-x, y]), R[8], ...R.slice(0, 8).reverse()];
  });
  const ghGroup = (k, j) => {
    const s = (gs[k] + gs[k + 1]) / 2, q = j < 8 ? j : 15 - j, reg = s < G.a2 ? 0 : s < G.c2 ? 1 : 2;
    if (q >= 6) return reg === 1 ? 0 : 1;                       // tom — bo'yoq; old/orqa oyna — oyna
    if (q >= 3) return 0;                                       // ustunlar (A, C) — bo'yoq
    if (s > G.bp[0] && s < G.bp[1]) return 2;                   // B ustun — qora
    if (s > G.side || reg === 2) return 0;                      // C/D ustun
    return q === 0 ? 2 : 1;                                     // pastki zichlagich — qora, qolgani yon oyna
  };
  const gh = new THREE.Mesh(loft(ghRings, gs.map(zOf), false, true, ghGroup, 3, false), [M.paint, M.glass, M.trim]);
  g.add(gh);
  // mayda detallar: eshik choklari, tutqichlar, ko'zgular, panjara, nomer — material bo'yicha birlashtiriladi
  const P = { trim: [], paint: [], chrome: [], glass: [] };
  for (const sx of [-1, 1]) {
    for (const s of sh.doors) {      // eshik choklari: kuzov kesimi bo'ylab ingichka qora tasma
      const R = bodyHalf(at(s).w, at(s).y0, at(s).y1, 0.025), pts = R.slice(3, 12).filter(([, y]) => y > at(s).y0 + 0.05 && y < at(s).y1 - 0.02), pos = [], z = zOf(s);
      for (let i = 0; i < pts.length - 1; i++) { const [x0, y0] = pts[i], [x1, y1] = pts[i + 1], X0 = sx * (x0 + 0.004), X1 = sx * (x1 + 0.004);
        pos.push(X0, y0, z - 0.004, X1, y1, z - 0.004, X1, y1, z + 0.004, X0, y0, z - 0.004, X1, y1, z + 0.004, X0, y0, z + 0.004); }
      const sg = new THREE.BufferGeometry(); sg.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); sg.computeVertexNormals(); P.trim.push(sg);
    }
    for (const s of [sh.doors[1] - 0.045, sh.doors[2] - 0.045]) { const y = at(s).y1 - 0.13, z = zOf(s);   // eshik tutqichlari
      P.chrome.push(placeGeo(plateGeo(0.12, 0.028, 0.02), new THREE.Vector3(sx * (surfX(s, y) + 0.006), y, z), new THREE.Vector3(sx, 0, 0))); }
    { const s = G.a + 0.04, y = at(s).y1 + 0.08, x = sx * (surfX(s, at(s).y1 - 0.05) + 0.1), z = zOf(s);   // yon ko'zgu
      P.trim.push(new THREE.SphereGeometry(1, 12, 8).scale(0.095, 0.058, 0.045).translate(x, y, z));
      P.trim.push(new THREE.BoxGeometry(0.09, 0.03, 0.05).translate(x - sx * 0.07, y - 0.035, z));
      P.chrome.push(placeGeo(plateGeo(0.16, 0.085, 0.004, 0.03), new THREE.Vector3(x, y, z + 0.043), new THREE.Vector3(0, 0, 1))); }
  }
  g.updateMatrixWorld(true);
  const T = [body, gh], put = (arr, side, x, y, w, h, d = 0.016, off = 0.006) => { const fz = side === "F" ? -1 : 1, hit = hitSurf(g, T, new THREE.Vector3(x, y, fz * L), new THREE.Vector3(0, 0, -fz));
    if (hit) arr.push(placeGeo(plateGeo(w, h, d), hit.p.addScaledVector(hit.n, off), hit.n)); return hit; };
  const k = W / 1.735;
  if (spec.type !== "van") { put(P.trim, "F", 0, 0.55, 0.52 * k, 0.1); put(P.chrome, "F", 0, 0.605, 0.56 * k, 0.018, 0.01, 0.01); put(P.trim, "F", 0, 0.38, 0.9 * k, 0.11); }
  else put(P.trim, "F", 0, 0.5, 0.9, 0.12);
  put(P.trim, "R", 0, 0.47, 1.1 * k, 0.07);
  const plates = [];
  for (const [side, y] of [["F", spec.type === "van" ? 0.38 : 0.44], ["R", spec.type === "hatch" ? 0.72 : spec.type === "van" ? 0.45 : 0.66]]) {
    const hit = hitSurf(g, T, new THREE.Vector3(0, y, (side === "F" ? -1 : 1) * L), new THREE.Vector3(0, 0, side === "F" ? 1 : -1));
    if (hit) plates.push(placeGeo(new THREE.PlaneGeometry(0.52, 0.114), hit.p.addScaledVector(hit.n, 0.014), hit.n)); }
  for (const key in P) if (P[key].length) g.add(new THREE.Mesh(mergeGeo(P[key]), M[key]));
  for (const pg of plates) g.add(new THREE.Mesh(pg, new THREE.MeshStandardMaterial({ map: plateTex(), roughness: 0.4 })));   // nomerlar (UV saqlanadi)
  // g'ildiraklar (render() har kadrda bolalarini x o'qi atrofida aylantiradi, oldingilarini buradi)
  g.wheels = [];
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const w = wheel(sh, sx); w.children[0].material = M.tyre; w.children[1].material = M.rim;
    w.position.set(sx * (W / 2 - sh.tw / 2 - 0.035), sh.tyre, sz * spec.wb / 2); g.add(w); g.wheels.push(w); w.front = sz < 0;
  }
  g.userData.lampTargets = T;
  return g;
}

// 3D modelni yuklab, real uzunlikka masshtablaydi va g guruhiga joylaydi; materiallarni yaxshilaydi, chiroqlarni joylaydi
const _phys = new WeakMap();
function attachModel(g, spec) {
  loadModel(spec.model).then(src => {
    const o = src.clone(true), piv = new THREE.Group();
    piv.add(o); piv.rotation.y = spec.yaw; piv.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(piv), size = box.getSize(new THREE.Vector3());
    const k = spec.len / Math.max(size.x, size.z); piv.scale.setScalar(k); piv.updateMatrixWorld(true);
    const b2 = new THREE.Box3().setFromObject(piv), c = b2.getCenter(new THREE.Vector3());
    piv.position.set(-c.x, -b2.min.y, -c.z);
    o.traverse(m => { if (!m.isMesh) return; m.castShadow = !LOWQ;   // yuqori poligonli model soyasi zaif telefonda o'chiq (kontakt soyasi qoladi)
      m.material = [].concat(m.material).map(mt => {
        if (/paint|primary/i.test(mt.name) && !LOWQ && !mt.isMeshPhysicalMaterial) {   // kuzov bo'yog'i — lak qatlami bilan
          if (!_phys.has(mt)) { const pm = new THREE.MeshPhysicalMaterial(); THREE.MeshStandardMaterial.prototype.copy.call(pm, mt); Object.assign(pm, { clearcoat: 1, clearcoatRoughness: 0.07 }); _phys.set(mt, pm); }
          mt = _phys.get(mt); }
        if (ENV && "envMap" in mt && !mt.envMap) { mt.envMap = ENV; mt.envMapIntensity = /glass/i.test(mt.name) ? 2 : 1; if (/glass/i.test(mt.name)) mt.roughness = Math.min(mt.roughness, 0.06); mt.needsUpdate = true; }
        return mt; });
      if (!Array.isArray(m.material) || m.material.length === 1) m.material = [].concat(m.material)[0]; });
    g.add(piv); g.remove(g.placeholder);
    buildLamps(g, [piv], spec, LAMPS[spec.model] || LAMPS[spec.type], true);
  }).catch(e => console.warn("model", e));   // yuklanmasa, oddiy model qoladi
}

// Yon profil [z, y] nuqtalaridan (old tomoni −z) kenglik bo'yicha cho'zilgan jism yasaydi
function prism(pts, width, mat) {
  const s = new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(-z, y)));
  const g = new THREE.ExtrudeGeometry(s, { depth: width, bevelEnabled: false });
  g.rotateY(Math.PI / 2); g.translate(-width / 2, 0, 0);
  return new THREE.Mesh(g, mat);
}

// mashina: protsedural kuzov (3D modelli mashinada — model yuklanguncha), chiroqlar, kontakt soyasi
function carMesh(spec) {
  const g = new THREE.Group(), pc = procCar(spec); makeLights(g);
  g.add(pc); g.wheels = pc.wheels; g.userData.mats = pc.userData.mats;
  g.brake = { emissiveIntensity: 0 };   // eski API (tormoz chirog'i endi userData.lights orqali)
  buildLamps(g, pc.userData.lampTargets, spec, LAMPS[spec.type] || LAMPS.sedan, false);
  if (spec.model) { g.placeholder = pc; attachModel(g, spec); }
  g.add(contactShadow(spec.wid, spec.len));
  return g;
}


// ---------- AVTODROM SXEMASI ----------
// Manba: IIV vazirining 2024-yil 18-yanvardagi 27-son buyrug'i (Adliya vazirligida 01.02.2024, 3494-son ro'yxatga olingan),
// "O'quv avtodromiga qo'yiladigan talablar": 3-band (mashqlar ketma-ketligi), 4-ilova 2-bob ("B" toifa o'lchamlari).
// Sxemalardagi belgilar: V — mashinaning gabarit kengligi, D — gabarit uzunligi, K — g'ildirak koleyasi.
const PX = 10;              // yer teksturasi: 1 m = 10 piksel
// baholash (o'yin sharti): 100 balldan boshlanadi, har xato uchun jarima ball ayriladi, 70 dan kam bo'lsa — o'tmadi;
// qo'pol xato (qizil chiroq, piyodaga yo'l bermaslik, mashqni bajarmaslik, yo'ldan chiqish, vaqt tugashi) — imtihon darhol to'xtaydi
const PASS_SCORE = 70;
// alohida mashq ro'yxati va instruktor maslahatlari (YHQ va IIV 27-son buyrug'i talablari asosida)
const MOD_LIST = [["start", "Harakatni boshlash (START)"], ["zebra", "Piyodalar o'tish joyi"], ["ramp", "Estakada"], ["turn90", "90° burilishlar"],
  ["box", "Boksga orqa bilan kirish"], ["cross2", "Svetoforli chorraha"], ["snake", "Ilon izi"], ["park", "Parallel parkovka"],
  ["rail", "Temir yo'l kesishmasi"], ["accel", "Tezlashish bo'lagi"], ["emerg", "Avariya holatda to'xtash"], ["finish", "FINISH"]];
const TIPS = {
  start: "Kamarni taqing, tormozni bosib uzatmani D ga qo'ying, chap burilish chirog'ini yoqing va sekin yuring.",
  zebra: "Piyodalar o'tish joyiga yaqinlashganda sekinlang. Piyoda o'tayotgan bo'lsa — to'xtab, yo'l bering.",
  ramp: "Estakadada to'xtash chizig'i oldida to'liq to'xtang. Keyin orqaga ketmasdan, gazni ohista bosib qo'zg'aling.",
  turn90: "Burilishga sekin kiring. Rulni burilish boshlanganda aylantiring, chegara chizig'iga tegmang.",
  cross1: "Chorrahadan to'g'riga o'ting, svetoforga e'tibor bering.",
  box: "Boks yonidan o'tib to'xtang. Uzatmani R ga qo'yib, rulni burib, boksga orqa bilan kiring. Keyin oldinga chiqing.",
  cross2: "Svetoforga qarang: qizilda to'xtash chizig'i oldida to'xtang. O'ngga burilishdan oldin o'ng burilish chirog'ini yoqing.",
  snake: "Ilon izida tezlikni kamaytiring va rulni silliq aylantiring.",
  park: "O'ng burilish chirog'ini yoqing. Joydan biroz o'tib to'xtang, R ga qo'yib orqa bilan kiring. Chiqishda chap chiroqni yoqing.",
  rail: "STOP belgisida to'xtash chizig'i oldida to'liq to'xtang, keyin o'ting.",
  accel: "Tezlashish bo'lagida tezlikni 20 km/soatdan oshiring, lekin 40 dan oshirmang. Belgigacha yana 20 gacha sekinlashing.",
  emerg: "Qizil chiroq yonishi bilan darhol — 1 soniya ichida — tormoz bering va to'liq to'xtang.",
  finish: "Finish maydonida, 10 metr ichida to'xtang.",
};
// qo'pol xato — imtihon darhol to'xtaydi (ball ayrilmaydi, natija "o'tmadi")
const GROSS = /qizil ishora|piyodaga yo'l bermadingiz|bajarilmadi/i;
// boshqa xatolar og'irligi: jiddiy −20, o'rtacha −10, yengil −5
function penalty(why) {
  if (/STOP|kech tormoz|to'liq to'xtamadingiz|Qarama-qarshi/i.test(why)) return 20;
  if (/Chegara chizig'i|20 km\/soatdan oshmasligi/i.test(why)) return 5;
  return 10;
}
const TIME_LIMIT = 900;     // 15 daqiqa
const STEER = 0.66;         // old g'ildiraklarning eng katta burilish burchagi (≈38°; burilish diametri ≈ 10,5–12 m)
const KMH = 3.6;
const GRAV = 9.81;          // m/s²
const CREEP_A = 1.2;        // D/R da gazsiz "sudralish" tezlanishi joyida (m/s²); tekis yo'lda ≈ 6 km/soat da barqarorlashadi
const CREEP_V = 2.2;        // sudralish kuchi shu tezlikda (m/s) nolga tushadi
const BRAKE_MAX = 8;        // tormoz pedali to'liq bosilganda sekinlanish (m/s² ≈ 0,8 g)

// lokal koordinatalar: f = {x, z, h} — nuqta va yo'nalish; u — o'ngga, v — oldinga (metr)
const L2W = (f, u, v) => [f.x + Math.cos(f.h) * u + Math.sin(f.h) * v, f.z + Math.sin(f.h) * u - Math.cos(f.h) * v];
const W2L = (f, x, z) => { const dx = x - f.x, dz = z - f.z; return [dx * Math.cos(f.h) + dz * Math.sin(f.h), dx * Math.sin(f.h) - dz * Math.cos(f.h)]; };
const adv = (f, u, v, dh = 0) => { const [x, z] = L2W(f, u, v); return { x, z, h: f.h + dh }; };
const angDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

// ---------- YO'L BELGILARI (soddalashtirilgan rasm) ----------
const signTex = {};
const SIGN_FILE = { "5.16": "5.16.1" };
function signTexture(type) {
  if (signTex[type]) return signTex[type];
  // rasmiy belgi (belgilar/<kod>.svg); raqamli belgilarda (3.24-20, 4.7-20) raqam almashtiriladi
  { const [code, num] = type.split("-"), file = SIGN_FILE[code] || code;
    const cv = document.createElement("canvas"); cv.width = cv.height = 256; const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    fetch(`belgilar/${file}.svg`).then(r => r.ok ? r.text() : Promise.reject()).then(t => {
      if (num) t = t.replace(/>\s*50\s*</, `>${num}<`);
      if (code === "1.13" || code === "1.14") t = t.replace(/>\s*12%\s*</, ">16%<");   // estakada qiyaligi 16 % (13-band)
      // SVG da faqat viewBox bor: o'lcham berilmasa, brauzer 300×150 deb olib, belgini kichraytiradi
      const vb = t.match(/viewBox="\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)/);
      if (vb && !/<svg[^>]*\swidth=/.test(t)) t = t.replace("<svg", `<svg width="${vb[1] * 4}" height="${vb[2] * 4}"`);
      const img = new Image(); img.onload = () => { const g = cv.getContext("2d"), iw = img.naturalWidth || 256, ih = img.naturalHeight || 256, k = Math.min(256 / iw, 256 / ih);
        g.clearRect(0, 0, 256, 256); g.drawImage(img, (256 - iw * k) / 2, (256 - ih * k) / 2, iw * k, ih * k); tex.needsUpdate = true; };
      img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(t);
    }).catch(() => { const old = signTextureOld(type); cv.getContext("2d").drawImage(old.image, 0, 0, 256, 256); tex.needsUpdate = true; });
    return (signTex[type] = tex); }
}
function signTextureOld(type) {
  const cv = document.createElement("canvas"); cv.width = cv.height = 128; const g = cv.getContext("2d");
  const circle = (fill, ring, r2 = 47) => { g.beginPath(); g.arc(64, 64, 60, 0, 7); g.fillStyle = ring; g.fill(); g.beginPath(); g.arc(64, 64, r2, 0, 7); g.fillStyle = fill; g.fill(); };
  const tri = () => { g.beginPath(); g.moveTo(64, 8); g.lineTo(122, 112); g.lineTo(6, 112); g.closePath(); g.fillStyle = "#d32f2f"; g.fill();
    g.beginPath(); g.moveTo(64, 32); g.lineTo(102, 100); g.lineTo(26, 100); g.closePath(); g.fillStyle = "#fff"; g.fill(); };
  const txt = (t, size, col, y = 66) => { g.fillStyle = col; g.font = `bold ${size}px sans-serif`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(t, 64, y); };
  const stroke = (pts, w = 6, col = "#111") => { g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.lineWidth = w; g.strokeStyle = col; g.lineJoin = "round"; g.stroke(); };
  const walker = (dx = 0, col = "#111") => { g.fillStyle = col; g.beginPath(); g.arc(64 + dx, 40, 7, 0, 7); g.fill();
    stroke([[64 + dx, 48], [62 + dx, 72]], 7, col); stroke([[62 + dx, 72], [52 + dx, 92]], 6, col); stroke([[62 + dx, 72], [74 + dx, 92]], 6, col);
    stroke([[63 + dx, 54], [50 + dx, 66]], 5, col); stroke([[63 + dx, 54], [76 + dx, 64]], 5, col); };
  if (type.startsWith("3.24")) { circle("#fff", "#d32f2f"); txt(type.split("-")[1], 50, "#111"); }
  else if (type.startsWith("4.7")) { circle("#1565c0", "#fff", 55); txt(type.split("-")[1], 50, "#fff", 60); stroke([[42, 88], [86, 88]], 5, "#fff"); }
  else if (type === "5.16") { g.fillStyle = "#1565c0"; g.fillRect(4, 4, 120, 120); g.beginPath(); g.moveTo(64, 14); g.lineTo(116, 112); g.lineTo(12, 112); g.closePath(); g.fillStyle = "#fff"; g.fill();
    g.fillStyle = "#111"; for (let i = 0; i < 4; i++) g.fillRect(40 + i * 13, 98, 7, 10); walker(0); }
  else if (type === "5.15") { g.fillStyle = "#1565c0"; g.fillRect(4, 4, 120, 120); txt("P", 90, "#fff", 68); }
  else if (type === "1.14" || type === "1.13") { tri(); g.beginPath(); if (type === "1.14") { g.moveTo(36, 96); g.lineTo(92, 96); g.lineTo(92, 64); } else { g.moveTo(36, 64); g.lineTo(36, 96); g.lineTo(92, 96); }
    g.closePath(); g.fillStyle = "#111"; g.fill(); txt("16%", 22, "#111", 52); }
  else if (type === "1.12.2") { tri(); stroke([[56, 98], [56, 80], [76, 64], [56, 46]], 7); }
  else if (type === "1.12.1") { tri(); stroke([[72, 98], [72, 80], [52, 64], [72, 46]], 7); }
  else if (type === "1.2") { tri(); g.fillStyle = "#111"; g.fillRect(36, 70, 52, 22); g.fillRect(70, 56, 18, 14); g.fillRect(40, 58, 8, 12);
    g.beginPath(); g.arc(46, 95, 6, 0, 7); g.arc(78, 95, 6, 0, 7); g.fill(); }
  else if (type === "1.3.1") { g.translate(64, 64); for (const a of [0.6, -0.6]) { g.save(); g.rotate(a); g.fillStyle = "#d32f2f"; g.fillRect(-60, -11, 120, 22);
    g.fillStyle = "#fff"; for (let i = -54; i < 54; i += 36) g.fillRect(i, -8, 18, 16); g.restore(); } }
  else if (type === "2.5") { g.beginPath(); for (let i = 0; i < 8; i++) { const a = Math.PI / 8 + i * Math.PI / 4; g.lineTo(64 + 60 * Math.cos(a), 64 + 60 * Math.sin(a)); }
    g.closePath(); g.fillStyle = "#fff"; g.fill(); g.beginPath(); for (let i = 0; i < 8; i++) { const a = Math.PI / 8 + i * Math.PI / 4; g.lineTo(64 + 54 * Math.cos(a), 64 + 54 * Math.sin(a)); }
    g.closePath(); g.fillStyle = "#d32f2f"; g.fill(); txt("STOP", 34, "#fff"); }
  return new THREE.CanvasTexture(cv);
}

// ---------- AVTODROMNI QURISH (mashina o'lchamiga qarab — 16-band) ----------
function makeCourse(spec) {
  const V = spec.wid, D = spec.len, K = V - 0.25;
  const W = Math.max(3.0, Math.floor(V * 2.5 * 10) / 10);    // mashq yo'laklari: 2÷2,5·V (rasmiy oraliqning yuqori chegarasi)
  const RW = Math.max(3.5, W);                              // oddiy yo'l: kamida 3,0 m (2-bob 6-band)
  const shapes = [], paints = [], mods = [], lights = [], ramps = [], path = [];
  const root = new THREE.Group();
  const grp = f => { const g = new THREE.Group(); g.position.set(f.x, 0, f.z); g.rotation.y = -f.h; root.add(g); return g; };
  const rect = (f, u0, u1, v0, v1, z = 0) => shapes.push({ t: "r", f, u0, u1, v0, v1, z });
  const ann = (f, cu, cv, r0, r1, a0, a1, z = 0) => shapes.push({ t: "a", f, cu, cv, r0, r1, a0, a1, z });
  const fil = (f, cu, cv, du, dv, r, z = 0) => shapes.push({ t: "f", f, cu, cv, du, dv, r, z });
  const paint = (f, fn) => paints.push({ f, fn });
  const pts = (f, list, o = {}) => list.forEach(([u, v]) => { const [x, z] = L2W(f, u, v); path.push({ x, z, ...o }); });
  const M = o => { o.st = {}; mods.push(o); return o; };
  const mat = c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.8 });
  const box = (g, w, h, d, x, y, z, m) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); g.add(b); return b; };
  const poleMat = mat(0x9aa3a8), backMat = mat(0xb0b5b8);
  // belgi: lokal (u, v) nuqtada, kelayotgan haydovchiga qaragan; back=true — teskari yo'nalishga
  // orqa tomoni — belgi shaklidagi kulrang tunuka (uchburchak, sakkizburchak, doira yoki kvadrat)
  const backGeo = t => { const c = t.split("-")[0];
    if (c === "1.3.1") return null;
    if (c[0] === "1") return new THREE.CircleGeometry(0.385, 3, Math.PI / 2).translate(0, -0.11, 0);
    if (c === "2.5") return new THREE.CircleGeometry(0.34, 8, Math.PI / 8);
    if (c[0] === "3" || c[0] === "4") return new THREE.CircleGeometry(0.34, 24);
    return new THREE.PlaneGeometry(0.68, 0.68); };
  // rear — ikki tomonlama belgining orqa yuzidagi belgilar (qarama-qarshi yo'nalish uchun)
  const sign = (f, u, v, types, back = false, rear = null) => {
    const g = grp(f), s = new THREE.Group(); s.position.set(u, 0, -v); if (back) s.rotation.y = Math.PI; g.add(s);
    const top = 2.6 + 0.72 * (types.length - 1);          // ustun yuqori belgining tepasigacha; pastki belgi cheti ≈ 1,95 m
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, top, 8), poleMat); pole.position.y = top / 2; s.add(pole);
    types.forEach((t, i) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.7), new THREE.MeshBasicMaterial({ map: signTexture(t), transparent: true, alphaTest: 0.05 }));
      m.position.set(0, 2.3 + 0.72 * (types.length - 1 - i), 0.06); s.add(m);
      const rt = rear?.[i], bg = rt ? new THREE.PlaneGeometry(0.7, 0.7) : backGeo(t); if (!bg) return;
      const bk = new THREE.Mesh(bg, rt ? new THREE.MeshBasicMaterial({ map: signTexture(rt), transparent: true, alphaTest: 0.05 }) : backMat);
      bk.rotation.y = Math.PI; bk.position.set(0, m.position.y, rt ? -0.06 : 0.045); s.add(bk); });
    return s;
  };
  // chizish yordamchilari (lokal metrlarda)
  const D_ = {
    bar(c, u0, v0, u1, v1, col) { c.fillStyle = col; c.fillRect(Math.min(u0, u1), Math.min(v0, v1), Math.abs(u1 - u0), Math.abs(v1 - v0)); },
    dashU(c, u0, u1, v, w, col, s = 0.5) { c.fillStyle = col; for (let u = u0; u < u1; u += 2 * s) c.fillRect(u, v - w / 2, Math.min(s, u1 - u), w); },
    dashV(c, u, v0, v1, w, col, s = 0.5, gap = s) { c.fillStyle = col; for (let v = v0; v < v1; v += s + gap) c.fillRect(u - w / 2, v, w, Math.min(s, v1 - v)); },
    zebra(c, u0, u1, v0, v1) { c.fillStyle = "#f4f4f4"; for (let u = u0 + 0.25; u < u1 - 0.3; u += 1.0) c.fillRect(u, v0, 0.5, v1 - v0); },  // 1.14.1
    zebraU(c, u0, u1, v0, v1) { c.fillStyle = "#f4f4f4"; for (let v = v0 + 0.25; v < v1 - 0.3; v += 1.0) c.fillRect(u0, v, u1 - u0, 0.5); },
    text(c, s, u, v, h, col = "#fff", rot = 0) { c.save(); c.translate(u, v); c.scale(1 / 40, -1 / 40); c.rotate(rot); c.fillStyle = col;
      c.font = `bold ${h * 40}px sans-serif`; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(s, 0, 0); c.restore(); },
  };
  const YEL = "#f2c200", WHT = "#ffffff";
  let P = { x: 0, z: 0, h: 0 };
  // ikki tomonlama yo'l: chapda qarama-qarshi harakat tasmasi, o'rtada 1.5 uzuq chiziq; mashq maydonchalari o'zgarmaydi
  const two = [];
  const twoWay = (f, v0, v1, zone = 0) => { rect(f, -RW * 1.5, -RW / 2, v0, v1, zone); two.push({ f, v0, v1 });
    paint(f, c => D_.dashV(c, -RW / 2, v0 + 0.5, v1 - 0.5, 0.1, WHT, 1.0, 3.0)); };   // 1.5: shtrix 1 m, oraliq 3 m (1:3), eni 0,1 m
  // 1.18 yo'nalish strelkasi (oldinga): har ikki tasmada, harakat yo'nalishiga qarab
  const laneArrow = (f, u, v, back = false) => paint(f, c => { c.save(); c.translate(u, v); if (back) c.rotate(Math.PI); c.fillStyle = WHT;
    c.fillRect(-0.09, -1.4, 0.18, 2.0); c.beginPath(); c.moveTo(0, 1.4); c.lineTo(-0.45, 0.55); c.lineTo(0.45, 0.55); c.closePath(); c.fill(); c.restore(); });
  const arrows = (f, v0, v1, tw = true) => { const L = v1 - v0; if (L < 5) return; const n = Math.max(1, Math.floor(L / 14));
    for (let i = 0; i < n; i++) { const v = v0 + L * (i + 0.5) / n; laneArrow(f, 0, v); if (tw) laneArrow(f, -RW, v, true); } };
  // tw=false — bir tasmali mashq maydonchalari orasidagi qisqa ulanish: alohida 4–8 m li "qarama-qarshi tasma" bo'lagi chizilmaydi
  const road = (len, zone = 0, tw = true) => { const f = P; rect(f, -RW / 2, RW / 2, 0, len, zone); if (tw) twoWay(f, 0, len, zone); arrows(f, 0, len, tw); pts(f, [[0, len]]); P = adv(f, 0, len); return f; };
  const exitAt = (o, fe) => { o.fe = fe; return o; };

  // 1. Harakatni boshlash (START) — 2-bob 7–10-bandlar
  { const f = P; rect(f, -RW / 2, RW / 2, -D - 3, 12); twoWay(f, -D - 3, 12); laneArrow(f, -RW, 4, true);
    paint(f, c => { D_.bar(c, -RW / 2, 0, RW / 2, 0.4, WHT); D_.dashU(c, -RW / 2, RW / 2, 10, 0.15, YEL); D_.text(c, "START", -RW / 2 - 1.9, 0.6, 0.8, WHT, -Math.PI / 2); });
    sign(f, RW / 2 + 0.8, 10, ["3.24-20"]);
    pts(f, [[0, 0], [0, 12]]); P = adv(f, 0, 12);
    exitAt(M({ id: "start", name: "Harakatni boshlash (START)", tick(d) {   // YHQ 45-band: harakatni boshlashdan oldin ishora
      const st = this.st; if (d.ctl.sigL) st.sigT = d.t;
      if (!st.moved && Math.abs(d.car.v) > 0.3) { st.moved = true;
        if (!d.ctl.belt) { d.beltErr = true; d.err("9-band: harakatni boshlashdan oldin xavfsizlik kamarini taqmadingiz"); if (!d.run) return; }
        // ishora qo'zg'alish paytida yoniq bo'lishi kerak (yoqib-o'chirib qo'yish hisoblanmaydi; 2 s — o'zi o'chib qolgan holat uchun)
        if (!(st.sigT != null && d.t - st.sigT < 2)) d.err("45-band: harakatni boshlashdan oldin chap burilish chirog'ini yoqmadingiz"); }
    } }), P); }

  // 2. Piyodalar o'tish joyi — 14-band (5.16 belgilari, 1.14.1 chizig'i)
  { const f = P; rect(f, -RW / 2, RW / 2, 0, 10);
    paint(f, c => D_.zebra(c, -RW / 2, RW / 2, 4, 7));
    // 5.16.1 — o'ngda, o'tish joyining yaqin chegarasida; 5.16.2 — chapda, uzoq chegarasida (ikkalasi ham kelayotgan haydovchiga qaragan)
    sign(f, RW / 2 + 0.8, 4, ["5.16.1"]); sign(f, -RW / 2 - 0.8, 7, ["5.16.2"]);
    const g = grp(f), ped = new THREE.Group();
    const cloth = mat(0x1e88e5), skin = mat(0xd7a679), dark = mat(0x333333);
    box(ped, 0.42, 0.62, 0.26, 0, 1.18, 0, cloth); const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 10), skin); head.position.y = 1.62; ped.add(head);
    const legs = [-0.1, 0.1].map(x => { const l = box(ped, 0.14, 0.86, 0.16, x, 0.43, 0, dark); l.geometry.translate(0, -0.43, 0); l.position.y = 0.86; return l; });
    ped.position.set(-RW / 2 - 2, 0, -5.5); ped.rotation.y = -Math.PI / 2; g.add(ped);
    pts(f, [[0, 10]]); P = adv(f, 0, 10);
    // piyoda mashina o'tish joyidan 7 m oldinda bo'lganda yura boshlaydi (oldingi mashq paytida ham — ahead)
    const walk = (st, d, dt) => {
      if (!st.go && W2L(f, ...d.front())[1] > -3) st.go = true;
      if (st.go && ped.position.x < RW / 2 + 2) { ped.position.x += 1.3 * dt; st.ph = (st.ph || 0) + dt * 7; legs[0].rotation.x = Math.sin(st.ph) * 0.5; legs[1].rotation.x = -Math.sin(st.ph) * 0.5; } };
    exitAt(M({ id: "zebra", name: "Piyodalar o'tish joyi", ped, f, ahead(d, dt) { walk(this.st, d, dt); }, tick(d, dt) {
      const st = this.st, fr = W2L(f, ...d.front()), rr = W2L(f, ...d.rear()); walk(st, d, dt);
      // YHQ 109-band: piyoda yo'lda (yoki unga qadam qo'yayotgan) paytda o'tish joyiga kirish — yo'l bermaslik
      const px = ped.position.x, onRoad = st.go && px > -RW / 2 - 0.8 && px < RW / 2 + 0.3, onZ = fr[1] > 4 && rr[1] < 7;
      if (onZ && !st.onZ && onRoad && !st.err) { st.err = true; d.err("Piyodalar o'tish joyida piyodaga yo'l bermadingiz"); }
      st.onZ = onZ;
    } }), P); }

  // 3. To'xtash va tik balandlikka ko'tarilish (estakada) — 11–13-bandlar
  { const f = P, s = 0.16, a = 6 / Math.hypot(1, s), H = a * s, v0 = 4, v1 = v0 + a, v2 = v1 + 4, v3 = v2 + a, cs = 1 / Math.hypot(1, s);
    const L0 = v1 - 1.4 * cs, L1 = v1 - 1.0 * cs;          // 1.12 to'xtash chizig'i: eni 0,4 m, ko'tarilish oxirigacha 1,0 m
    rect(f, -RW / 2, RW / 2, 0, 24);
    const hAt = v => v <= v0 ? 0 : v <= v1 ? (v - v0) * s : v <= v2 ? H : v <= v3 ? (v3 - v) * s : 0;
    ramps.push({ f, hw: RW / 2 + 0.1, v0, v3, hAt });
    const g = grp(f), conc = mat(0xb9b3a8), bar = mat(0xd84315), wbar = mat(0xf5f5f5);
    // estakada — yaxlit beton tana (havoda osilgan plita emas); usti hAt() bilan bir xil, eni to'siqlarning tashqi chetigacha
    g.add(prism([[-v0, 0], [-v1, H], [-v2, H], [-v3, 0]], RW + 0.8, conc));
    // himoya to'siqlari: balandligi 0,5 m, qalinligi 0,3 m (12-band), chiziqdan 0,1 m nari (6-band)
    for (const sx of [-1, 1]) for (const [va, vb, ha, hb] of [[v0 - 1, v0, 0, 0], [v0, v1, 0, H], [v1, v2, H, H], [v2, v3, H, 0], [v3, v3 + 1, 0, 0]]) {
      const len = Math.hypot(vb - va, hb - ha), n = Math.max(1, Math.round(len / 1));
      for (let i = 0; i < n; i++) { const t0 = i / n, t1 = (i + 1) / n, vm = va + (vb - va) * (t0 + t1) / 2, hm = ha + (hb - ha) * (t0 + t1) / 2;
        const m = box(g, 0.3, 0.5, len / n, sx * (RW / 2 + 0.25), hm + 0.25, -vm, i % 2 ? wbar : bar); m.rotation.x = Math.atan2(hb - ha, vb - va); } }
    const line = box(g, RW, 0.02, 0.4, 0, 0, 0, new THREE.MeshBasicMaterial({ color: 0xffffff }));
    line.position.set(0, ((L0 + L1) / 2 - v0) * s + 0.005, -(L0 + L1) / 2); line.rotation.x = Math.atan2(s, 1);
    sign(f, RW / 2 + 1.0, v0 - 3, ["1.14"]); sign(f, RW / 2 + 1.0, v2 - 3, ["1.13"]);
    pts(f, [[0, L0 - 0.3]], { stopFront: L0 - 0.25, hold: 1.5 }); pts(f, [[0, 24]]); P = adv(f, 0, 24);
    exitAt(M({ id: "ramp", name: "Estakada (tik balandlikda to'xtab, joyidan qo'zg'alish)", line: L0, f, tick(d, dt) {
      const st = this.st, fv = W2L(f, ...d.front())[1], cvv = W2L(f, d.car.x, d.car.z)[1];
      if (st.stop == null) {
        if (d.stopFor(st, "t", fv <= L0 && fv >= L0 - 2.0 && cvv > v0, dt, 0.5)) { st.stop = st.top = cvv; d.say("✅ To'xtadingiz. Endi orqaga ketmasdan joyidan qo'zg'aling"); }
        if (fv > L0 + 0.05 && !st.miss) { st.miss = true; d.err("Estakadada to'xtash chizig'i oldida to'xtamadingiz"); }
      } else {   // orqaga ketish — to'xtagandan keyingi eng oldingi holatdan, qiyalikda (cho'qqidan pastga tushguncha) o'lchanadi
        st.top = Math.max(st.top, cvv);
        if (!st.roll && cvv < v2 && st.top - cvv > 0.3) { st.roll = true; d.err("Estakadada orqaga ketib qoldingiz (0,3 m dan ko'p)"); } }
    } }), P); }

  road(6, 0, false);
  // 4. 90 gradus burchak ostida burilishlar ("B" toifa sxemasi: 11,5 m, R 1 m, yo'lak 2÷2,5·V) — 15-band
  { const f = P, T = 11.5;
    rect(f, -W / 2, W / 2, 0, D + W, 1); rect(f, W / 2 - T, W / 2, D, D + W, 1); rect(f, W / 2 - T, W / 2 - T + W, D, 2 * D + W, 1);
    fil(f, -W / 2, D, -1, -1, 1, 1); fil(f, 1.5 * W - T, D + W, 1, 1, 1, 1);
    paint(f, c => { D_.dashU(c, -W / 2, W / 2, 0.1, 0.15, YEL, 0.25); D_.dashU(c, W / 2 - T, W / 2 - T + W, 2 * D + W - 0.1, 0.15, YEL, 0.25); });
    sign(f, RW / 2 + 0.8, -3, ["1.12.2"]);
    const cu = W - T;  // chiqish o'qi
    pts(f, [[0, 0.5], [0.15 * W, D + 0.1 * W], [cu * 0.5, D + W * 0.5], [cu - 0.15 * W, D + 0.9 * W], [cu, 2 * D + W]], { spd: 2.2 });
    P = adv(f, cu, 2 * D + W);
    exitAt(M({ id: "turn90", name: "90 gradus burchak ostida burilishlar", f, T }), P); }

  road(6, 0, false);
  // 5–6. Boks va chorraha. Chorraha: burilish radiusi > 4,0 m, 1.12 chizig'i 0,4 m, piyodalar o'tish joyi — 19-band
  const La = 12, Lw = 22, Lb = 12, Rx = 4.5;
  const X = P;
  { const f = X, sq0 = La, sq1 = La + RW;
    rect(f, -RW / 2, RW / 2, 0, sq1 + Lb); rect(f, -RW / 2 - Lw, RW / 2 + 6, sq0, sq1);
    fil(f, RW / 2, sq0, 1, -1, Rx); fil(f, -RW / 2, sq0, -1, -1, Rx); fil(f, RW / 2, sq1, 1, 1, Rx); fil(f, -RW / 2, sq1, -1, 1, Rx);
    const zS = [sq0 - Rx - 1 - 3, sq0 - Rx - 1], zN = [sq1 + Rx + 1, sq1 + Rx + 4];
    const stopS = zS[0] - 1.0 - 0.4, stopN = zN[1] + 1.0 + 0.4;   // to'xtash chizig'i — piyodalar yo'lagidan kamida 1,0 m oldin
    paint(f, c => { D_.zebra(c, -RW / 2, RW / 2, zS[0], zS[1]); D_.zebra(c, -RW / 2, RW / 2, zN[0], zN[1]);
      D_.zebraU(c, -RW / 2 - Rx - 4, -RW / 2 - Rx - 1, sq0, sq1);
      D_.bar(c, -RW / 2, stopS, RW / 2, stopS + 0.4, WHT); D_.bar(c, -RW / 2, stopN - 0.4, RW / 2, stopN, WHT); });
    // svetoforlar: shimolga va janubga harakat uchun bitta faza
    const mkLight = (u, v, back) => { const g = grp(f), s = new THREE.Group(); s.position.set(u, 0, -v); if (back) s.rotation.y = Math.PI; g.add(s);
      const dark = mat(0x1c1c1c);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 2.3, 10), poleMat); pole.position.y = 1.15; s.add(pole);
      box(s, 0.32, 1.0, 0.22, 0, 2.75, 0, dark);                                   // korpus
      box(s, 0.6, 1.24, 0.015, 0, 2.75, -0.12, mat(0xf2f2f2)); box(s, 0.54, 1.18, 0.02, 0, 2.75, -0.115, dark);   // oq hoshiyali qora ekran
      const lamps = [0xff2a2a, 0xffc400, 0x22dd55].map((col, i) => { const m = new THREE.MeshStandardMaterial({ color: 0x333333, emissive: col, emissiveIntensity: 0.05 });
        const y = 3.05 - i * 0.3, l = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.02, 20).rotateX(Math.PI / 2), m); l.position.set(0, y, 0.115); s.add(l);
        const hood = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.16, 12, 1, true, Math.PI / 2, Math.PI).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x1c1c1c, side: THREE.DoubleSide }));
        hood.position.set(0, y, 0.19); s.add(hood); return m; });                // linza va soyabon (kozirek)
      return lamps; };
    const lampsS = mkLight(RW / 2 + 0.7, stopS, false), lampsN = mkLight(-RW / 2 - 0.7, stopN, true);
    const off = Math.random() * 20;
    const L = { f, stopS, stopN, phase(t) { const k = (t + off) % 20; return k < 9 ? "green" : k < 12 ? "yellow" : "red"; },
      show(t) { const p = this.phase(t); [lampsS, lampsN].forEach(ls => ls.forEach((m, i) => m.emissiveIntensity = (["red", "yellow", "green"][i] === p) ? 2.2 : 0.05)); } };
    lights.push(L);
    // sharq tomoni berk: 3.1 "Kirish taqiqlangan"
    const gs = grp(f); for (let i = 0; i < 4; i++) box(gs, 0.25, 0.8, RW / 4 - 0.05, RW / 2 + 5.7, 0.4, -(sq0 + RW / 8 + i * RW / 4), i % 2 ? mat(0xffffff) : mat(0xd32f2f));
    sign(adv(f, RW / 2 + 5.7, sq0, Math.PI / 2), 0.9, -0.5, ["3.1"]);   // sharqqa buriladiganga qaragan, o'ng tomonda
    pts(f, [[0, sq1 + Lb]], {});
    M({ id: "cross1", hide: true, name: "Chorraha", msg: "Chorrahadan to'g'riga o'tib, boksga boring (svetoforga e'tibor bering)", fe: adv(f, 0, sq1 + Lb), tick(d) {
      if (W2L(f, d.car.x, d.car.z)[0] < -RW / 2 - 2) d.end(false, "Marshrutdan chetga chiqdingiz: avval boks mashqini bajaring");
    } });
    P = adv(f, 0, sq1 + Lb);
  }

  // 5. Tor joyda qayrilib olish uchun boksga kirish ("B" toifa: R 1 m; boks chuqurligi D+1, kengligi 2÷2,5·V) — 17-band
  { const f = P, Hb = D + 1, Lmax = (D + 1) + W + D, ctrl = -W / 2 - Hb + 1.0 + 0.5;
    rect(f, -W / 2, W / 2, 0, Lmax, 2); rect(f, -W / 2 - Hb, -W / 2, D, D + W, 2);
    fil(f, -W / 2, D, -1, -1, 1, 2); fil(f, -W / 2, D + W, -1, 1, 1, 2);
    paint(f, c => { D_.dashU(c, -W / 2, W / 2, 0.1, 0.15, YEL, 0.25);
      D_.bar(c, ctrl - 0.5, D, ctrl - 0.5 + 0.1, D + W, WHT); D_.bar(c, ctrl - 0.1, D, ctrl, D + W, WHT); });
    const fe = { x: f.x, z: f.z, h: f.h + Math.PI };
    pts(f, [[0, Lmax - 1]]);
    M({ id: "box", name: "Tor joyda qayrilib olish (boksga orqa bilan kirish)", fe, f, Hb, Lmax, ctrl, boxV: [D, D + W], tick(d) {
      const st = this.st, rc = d.rearCorners().map(([x, z]) => W2L(f, x, z));
      if (!st.ok && rc.every(([u, v]) => u <= ctrl && v > D && v < D + W)) { st.ok = true; d.say("✅ Boksga kirdingiz. Endi chiqib, chorrahaga qayting"); }
      if (W2L(fe, d.car.x, d.car.z)[1] > 0.5) { if (!st.ok) return d.err("Boksga kirish mashqi bajarilmadi"); this.done = true; }   // qo'pol xato — xaritada belgilanadi
    }, custom: true });
  }

  // 6. Chorrahaga qaytish va o'ngga burilish
  { const f = X, sq0 = La, sq1 = La + RW, fe = adv(f, -RW / 2 - Lw, sq0 + RW / 2, -Math.PI / 2);
    const rt = Rx + RW / 2, arc = [[0, sq1 + Rx + 2]];   // o'ngga burilish: bordyur radiusi 4,5 m bilan konsentrik
    for (let i = 0; i <= 10; i++) { const t = i / 10 * Math.PI / 2; arc.push([-rt + rt * Math.cos(t), sq1 + Rx - rt * Math.sin(t)]); }
    arc.push([-RW / 2 - Lw, sq0 + RW / 2]); pts(f, arc);
    M({ id: "cross2", name: "Harakat tartibga solingan chorraha (o'ngga burilish)", fe, tick(d) {
      const st = this.st, [cu, cv] = W2L(f, d.car.x, d.car.z);
      if (cv < sq0 - 2) return d.end(false, "Chorrahada o'ngga burilish kerak edi (marshrut)");
      if (d.ctl.sigR && W2L(f, ...d.front())[1] > sq1) st.sig = true;   // YHQ 45, 46-band: ishora chorrahaga kirishdan (burilishdan) oldin
      if (!st.chk && cu < -RW / 2 - 0.5) { st.chk = true; if (!st.sig) d.err("45-band: o'ngga burilishdan oldin o'ng burilish chirog'ini yoqmadingiz"); }
    } });
    P = fe;
  }
  // chapga burilish (janubga)
  { const f = P, R = 8; ann(f, -R, 0, R - RW / 2, R + RW / 2, 0, Math.PI / 2);
    const arc = []; for (let i = 1; i <= 8; i++) { const a = i / 8 * Math.PI / 2; arc.push([-R + R * Math.cos(a), R * Math.sin(a)]); } pts(f, arc);
    P = adv(f, -R, R, -Math.PI / 2); M({ id: "bend", hide: true, name: "Yo'l", fe: P }); }
  road(8, 0, false);

  // 7. Ilon izi ("B" toifa: tashqi radius 7,65 m, 135° yoylar, yo'lak 2÷2,5·V) — 16-band
  { const f = P, Rc = 7.65 - W / 2, k = Math.SQRT1_2, c2u = -Rc - 2 * Rc * k, c2v = 2 * Rc * k;
    ann(f, -Rc, 0, Rc - W / 2, Rc + W / 2, 0, 3 * Math.PI / 4, 3); ann(f, c2u, c2v, Rc - W / 2, Rc + W / 2, -Math.PI, -Math.PI / 4, 3);
    rect(f, -W / 2, W / 2, -0.5, 0.3, 3); rect(f, c2u - Rc - W / 2, c2u - Rc + W / 2, c2v - 0.3, c2v + 0.5, 3);
    paint(f, c => { D_.dashU(c, -W / 2, W / 2, 0.1, 0.15, YEL, 0.25); D_.dashU(c, c2u - Rc - W / 2, c2u - Rc + W / 2, c2v - 0.1, 0.15, YEL, 0.25); });
    sign(f, RW / 2 + 0.8, -3, ["1.12.2"]);
    // tavsiya etilgan chiziq (orqa o'q): ichki bordyur va old burchakning tashqi chizig'i orasida
    const rIn = Rc - W / 2 + V / 2, rOut = Math.sqrt(7.65 ** 2 - ((D + spec.wb) / 2) ** 2) - V / 2, r = Math.min(Rc, (rIn + rOut) / 2);
    const rr = t => r + (Rc - r) * Math.max(0, 1 - t / 0.25, (t - 0.75) / 0.25);   // uchlarida o'q chizig'iga qaytadi
    const arc = []; for (let i = 1; i <= 16; i++) { const t = i / 16, a = t * 3 * Math.PI / 4; arc.push([-Rc + rr(t) * Math.cos(a), rr(t) * Math.sin(a)]); }
    for (let i = 1; i <= 16; i++) { const t = i / 16, a = -Math.PI / 4 - t * 3 * Math.PI / 4; arc.push([c2u + rr(t) * Math.cos(a), c2v + rr(t) * Math.sin(a)]); }
    pts(f, arc, { spd: 3 });
    P = adv(f, c2u - Rc, c2v);
    exitAt(M({ id: "snake", name: "Ilon izi" }), P); }
  road(6, 0, false);

  // 8. Orqaga harakatlanib parallel to'xtash ("B": cho'ntak uzunligi 1,8÷2,2·D, chuqurligi ≥ V+1) — 18-band
  { const f = P, Lp = 2.0 * D, Dp = V + 1, a = 3, Lt = a + Lp + D + 4, edge = RW / 2 + Dp, ctrlD = 0.4 * K;
    rect(f, -RW / 2, RW / 2, 0, Lt, 4); rect(f, RW / 2, edge, a, a + Lp, 4);
    paint(f, c => { D_.dashV(c, RW / 2, a, a + Lp, 0.15, YEL, 0.25); D_.bar(c, edge - ctrlD - 0.1, a, edge - ctrlD, a + Lp, WHT); });
    sign(f, edge + 0.7, a, ["5.15"]);
    pts(f, [[0, Lt]]);
    P = adv(f, 0, Lt);
    M({ id: "park", name: "Orqaga harakatlanib parallel to'xtash (parkovka)", fe: P, f, a, Lp, edge, ctrlD, tick(d, dt) {
      const st = this.st, cs = d.corners().map(([x, z]) => W2L(f, x, z)), dh = angDiff(d.car.h, f.h);
      const inside = cs.every(([u, v]) => u > RW / 2 && u < edge && v > a && v < a + Lp);
      // YHQ 45-band: to'xtash joyiga kirishdan (to'xtashdan) oldin o'ng, chiqishdan (harakatni boshlashdan) oldin chap ishora
      if (d.ctl.sigR) st.sigIn = true;
      if (!st.chkIn && cs.some(([u, v]) => u > RW / 2 + 0.2 && v > a && v < a + Lp)) { st.chkIn = true; if (!st.sigIn) d.err("45-band: to'xtash joyiga kirishdan oldin o'ng burilish chirog'ini yoqmadingiz"); }
      if (st.ok && d.ctl.sigL) st.sigOut = true;
      if (st.ok && !st.chkOut && cs.every(([u]) => u < RW / 2)) { st.chkOut = true; if (!st.sigOut) d.err("45-band: to'xtash joyidan chiqishdan oldin chap burilish chirog'ini yoqmadingiz"); }
      if (!st.ok && d.stopFor(st, "t", inside && Math.abs(dh) < 0.12, dt, 0.5)) {   // butunlay cho'ntak ichida, to'g'ri, to'liq to'xtagan
        const gap = edge - Math.max(...cs.map(c => c[0]));
        if (gap <= ctrlD) { st.ok = true; d.say("✅ Parkovka bajarildi. Endi yo'lga chiqib, davom eting"); }
        else if (!st.hint) { st.hint = true; d.say("Mashinani bordyurga yaqinroq (nazorat chizig'idan o'tib) qo'ying"); }
      }
      if (!st.ok && !st.miss && W2L(f, d.car.x, d.car.z)[1] > Lt - 1) { st.miss = true; d.err("Parkovka mashqi bajarilmadi"); }
    } });
  }
  road(4);

  // 9. Tartibga solinmagan temir yo'l kesishmasi — 20-band (1.12 chizig'i kesishmadan ≥ 2,0 m oldin; 1.2, 1.3.1, 2.5 belgilari)
  { const f = P, sl = 6, r1 = sl + 0.4 + 2.5, gauge = 1.52, r2 = r1 + gauge + 0.073;   // 1520 mm — rels kallaklarining ichki qirralari orasidagi masofa (kallak eni ≈ 73 mm)
    rect(f, -RW / 2, RW / 2, 0, 16); twoWay(f, 0, 16);
    const uL = -1.5 * RW - 1, uR = RW / 2 + 1, ext = 3.5;          // kesishma qoplamasi yo'ldan 1 m keng; undan keyin 3,5 m izi ko'rinadi (daraxtlar 5 m dan nari)
    paint(f, c => { D_.bar(c, -RW / 2, sl, RW / 2, sl + 0.4, WHT);
      for (const [a, b] of [[uL - ext, uL], [uR, uR + ext]]) D_.bar(c, a, r1 - 1.3, b, r2 + 1.3, "#7a736a");   // shag'al (ballast)
      D_.bar(c, uL, r1 - 0.8, uR, r2 + 0.8, "#6d6a63");                                                     // kesishma qoplamasi
      D_.bar(c, uL, r1 + 0.036, uR, r1 + 0.11, "#2b2b2b"); D_.bar(c, uL, r2 - 0.11, uR, r2 - 0.036, "#2b2b2b"); });   // gardish tirqishlari
    const g = grp(f), steel = new THREE.MeshStandardMaterial({ color: 0x9a9a9a, metalness: 0.6, roughness: 0.4 }), conc = mat(0x9e9e98);
    for (const rv of [r1, r2]) {
      box(g, uR - uL, 0.015, 0.073, (uL + uR) / 2, 0.0125, -rv, steel);                                   // qoplama ichida — u bilan bir tekis
      for (const [a, b] of [[uL - ext, uL], [uR, uR + ext]]) box(g, b - a, 0.065, 0.073, (a + b) / 2, 0.0375, -rv, steel); }   // shpallar ustida
    { const us = []; for (const [a, b] of [[uL - ext, uL], [uR, uR + ext]]) for (let u = a + 0.3; u < b - 0.1; u += 0.55) us.push(u);
      const sim = new THREE.InstancedMesh(new THREE.BoxGeometry(0.25, 0.03, 2.7), conc, us.length), mm = new THREE.Matrix4();   // temir-beton shpallar
      us.forEach((u, i) => sim.setMatrixAt(i, mm.makeTranslation(u, 0.02, -(r1 + r2) / 2))); g.add(sim); }
    sign(f, RW / 2 + 0.8, 0.5, ["1.2"]); sign(f, RW / 2 + 0.8, sl + 0.4, ["1.3.1", "2.5"]);
    pts(f, [[0, sl - 0.3]], { stopFront: sl - 0.3, hold: 1.2 }); pts(f, [[0, 16]]); P = adv(f, 0, 16);
    exitAt(M({ id: "rail", name: "Temir yo'l kesishmasi (tartibga solinmagan)", f, sl, tick(d, dt) {
      const st = this.st, fv = W2L(f, ...d.front())[1];
      // YHQ 119-band, 2.5 belgisi: chiziq oldida to'liq to'xtash (≥ 1 s)
      if (!st.ok && d.stopFor(st, "t", fv <= sl && fv >= sl - 3, dt, 1.0)) { st.ok = true; d.say("✅ To'xtadingiz. Poyezd yo'qligiga ishonch hosil qilib, o'ting"); }
      if (!st.ok && !st.miss && fv > sl + 0.05) { st.miss = true; d.err("2.5 \"STOP\" belgisi: to'xtash chizig'i oldida to'xtamadingiz"); }
    } }), P); }
  road(4);

  // 10. Tezlashish bo'lagi — 21-band (buyruqda "4.6", amaldagi YHQ 1-ilovasida "Eng kam tezlik" — 4.7: "20", 3.24 "40", oxirida 3.24 "20"; kamida 40 m)
  { const f = P, z0 = 2, z1 = 42;
    rect(f, -RW / 2, RW / 2, 0, 50); twoWay(f, 0, 50);
    sign(f, RW / 2 + 0.8, z0, ["4.7-20", "3.24-40"]); sign(f, RW / 2 + 0.8, z1, ["3.24-20"]);
    pts(f, [[0, z0 + 1]], {}); pts(f, [[0, z1 - 14]], { spd: 8.5 }); pts(f, [[0, 50]], { spd: 5 });
    P = adv(f, 0, 50);
    exitAt(M({ id: "accel", name: "Tezlashish bo'lagi", fast(d) { const fv = W2L(f, ...d.front())[1]; return fv > z0 && (fv < z1 || !this.st.end); }, tick(d) {
      const st = this.st, fv = W2L(f, ...d.front())[1], kmh = Math.abs(d.car.v) * KMH;
      if (fv > z0 && fv < z1) { st.max = Math.max(st.max || 0, kmh); if (kmh > 40.5 && !st.over) { st.over = true; d.err("3.24: tezlik 40 km/soatdan oshdi"); } }
      if (fv >= z1 && !st.end) { st.end = true;
        if ((st.max || 0) < 20) d.err("4.7: eng kam tezlikka (20 km/soat) erishmadingiz");
        else if (kmh > 20.5) { d.speeding = true; d.err("3.24: belgigacha 20 km/soatgacha sekinlashmadingiz"); }   // umumiy 20 km/soat xatosi bilan ikki marta emas
        else d.say("✅ Tezlashish bo'lagi bajarildi"); }
    } }), P); }
  road(6);

  // 11. Avariya holatda to'xtash — 22-band (sxemada o'lcham berilmagan; signal va 1 soniya reaksiya — o'yin sharti)
  { const f = P, g = grp(f);
    rect(f, -RW / 2, RW / 2, 0, 34); twoWay(f, 0, 34);
    box(g, 0.1, 2.6, 0.1, RW / 2 + 1, 1.3, -16, poleMat);
    const lampM = new THREE.MeshStandardMaterial({ color: 0x441111, emissive: 0xff1a1a, emissiveIntensity: 0.05 });
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 12), lampM); lamp.position.set(RW / 2 + 1, 2.9, -16); g.add(lamp);
    pts(f, [[0, 34]], { spd: 5, emerg: true }); P = adv(f, 0, 34);
    exitAt(M({ id: "emerg", name: "Avariya holatda to'xtash", tick(d, dt) {
      const st = this.st, fv = W2L(f, ...d.front())[1], kmh = Math.abs(d.car.v) * KMH;
      if (!st.trig && fv > 6 && (kmh >= 15 || fv > 24)) { st.trig = true; st.t0 = d.t; lampM.emissiveIntensity = 3; d.say("🛑 XAVF! Zudlik bilan to'xtang!");
        window.Telegram?.WebApp?.HapticFeedback?.notificationOccurred("error");
        if (kmh < 15) { st.slow = true; d.err("Avariya mashqi uchun tezlik kamida 15 km/soat bo'lishi kerak"); } }
      if (st.trig && !st.react && d.brakeV > 0.2) st.react = true;   // pedal bosilsa bas (eng yengil bosish 0,25)
      if (st.trig && !st.react && !st.late && d.t - st.t0 > 1.0) { st.late = true; d.err("Avariya signalida kech tormoz berdingiz (1 soniyadan ko'p)"); if (!d.run) return; }
      if (st.trig && !st.ok && d.stopFor(st, "t", true, dt, 0.5)) { st.ok = true; lampM.emissiveIntensity = 0.05; d.say("✅ To'xtadingiz. Finishga boring"); }
      // tormozni bosib, to'xtamasdan davom etish — aylanib o'tish yo'li yopiladi
      if (st.trig && !st.ok && !st.nostop && W2L(f, d.car.x, d.car.z)[1] > 33) { st.nostop = true; lampM.emissiveIntensity = 0.05; d.err("Avariya signalida to'liq to'xtamadingiz"); if (!d.run) return; }
      d.alarmOn = st.trig && !st.ok;
    } }), P); }
  road(4);

  // 12. Harakatni yakunlash (FINISH) — 23-band (finish maydoni kamida 10 m, keyin to'xtab turish joyi)
  { const f = P, fl = 2, fz = fl + 0.4 + 10;
    rect(f, -RW / 2, RW / 2, 0, fz + 5); twoWay(f, 0, fz + 5); rect(f, RW / 2, RW / 2 + 3, fz + 0.5, fz + 5);
    paint(f, c => { D_.bar(c, -RW / 2, fl, RW / 2, fl + 0.4, WHT); D_.dashU(c, -RW / 2, RW / 2, fz, 0.15, YEL); D_.text(c, "FINISH", -RW / 2 - 1.9, fl + 1.2, 0.8, WHT, -Math.PI / 2);
      D_.text(c, "P", RW / 2 + 1.5, fz + 2.7, 1.6, WHT); });
    pts(f, [[0, fl + 0.4 + D / 2 + 3]], { stopCenter: fl + 0.4 + D / 2 + 3 });
    M({ id: "finish", name: "Harakatni yakunlash (FINISH)", f, fl, custom: true, tick(d, dt) {
      const st = this.st, rv = Math.min(...d.rearCorners().map(([x, z]) => W2L(f, x, z)[1])), fv = W2L(f, ...d.front())[1];
      if (d.stopFor(st, "t", rv > fl + 0.4, dt, 0.5)) return d.end(true);   // FINISH chizig'idan to'liq o'tib, to'liq to'xtash
      if (fv > fz && !st.over) { st.over = true; d.err("Finish maydonida (10 m) to'xtamadingiz"); }
    } });
  }

  // ---------- yer teksturasi va harakatlanish mumkin bo'lgan maydon (maska) ----------
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  const ext = (f, u, v) => { const [x, z] = L2W(f, u, v); x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); };
  for (const s of shapes) {
    if (s.t === "r") { ext(s.f, s.u0, s.v0); ext(s.f, s.u1, s.v0); ext(s.f, s.u0, s.v1); ext(s.f, s.u1, s.v1); }
    else if (s.t === "a") for (const a of [-1, 1]) for (const b of [-1, 1]) ext(s.f, s.cu + a * s.r1, s.cv + b * s.r1);
    else { ext(s.f, s.cu, s.cv); ext(s.f, s.cu + s.du * s.r, s.cv + s.dv * s.r); }
  }
  const X0 = Math.floor(x0 - 14), Z0 = Math.floor(z0 - 14), cw = Math.ceil((x1 + 14 - X0) * PX), ch = Math.ceil((z1 + 14 - Z0) * PX);
  const setT = (c, f) => { const co = Math.cos(f.h), si = Math.sin(f.h); c.setTransform(PX * co, PX * si, PX * si, -PX * co, PX * (f.x - X0), PX * (f.z - Z0)); };
  const mk = document.createElement("canvas"); mk.width = cw; mk.height = ch; const mc = mk.getContext("2d");
  mc.fillStyle = "#000"; mc.fillRect(0, 0, cw, ch);
  for (const s of shapes) {
    setT(mc, s.f); mc.fillStyle = `rgb(255,${s.z * 40},0)`;
    if (s.t === "r") mc.fillRect(s.u0, s.v0, s.u1 - s.u0, s.v1 - s.v0);
    else if (s.t === "a") { mc.beginPath(); mc.arc(s.cu, s.cv, s.r1, s.a0, s.a1, false); mc.arc(s.cu, s.cv, s.r0, s.a1, s.a0, true); mc.closePath(); mc.fill(); }
    else { const ux = Math.min(s.cu, s.cu + s.du * s.r), vy = Math.min(s.cv, s.cv + s.dv * s.r);
      mc.save(); mc.beginPath(); mc.rect(ux, vy, s.r, s.r); mc.clip(); mc.beginPath(); mc.rect(ux, vy, s.r, s.r); mc.arc(s.cu + s.du * s.r, s.cv + s.dv * s.r, s.r, 0, 7); mc.fill("evenodd"); mc.restore(); }
  }
  mc.setTransform(1, 0, 0, 1, 0, 0);
  const md = mc.getImageData(0, 0, cw, ch).data, N = cw * ch, road01 = new Uint8Array(N), zone = new Uint8Array(N);
  for (let i = 0; i < N; i++) { road01[i] = md[i * 4] > 128 ? 1 : 0; zone[i] = md[i * 4 + 1] > 20 ? 1 : 0; }
  // chegaragacha masofa (piksel, chamfer)
  const dist = (inside) => { const d = new Float32Array(N).fill(99);
    for (let i = 0; i < N; i++) if (road01[i] !== inside) d[i] = 0;
    for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) { const i = y * cw + x; if (!d[i]) continue;
      let m = d[i]; if (x) m = Math.min(m, d[i - 1] + 1); if (y) { m = Math.min(m, d[i - cw] + 1); if (x) m = Math.min(m, d[i - cw - 1] + 1.41); if (x < cw - 1) m = Math.min(m, d[i - cw + 1] + 1.41); } d[i] = m; }
    for (let y = ch - 1; y >= 0; y--) for (let x = cw - 1; x >= 0; x--) { const i = y * cw + x; if (!d[i]) continue;
      let m = d[i]; if (x < cw - 1) m = Math.min(m, d[i + 1] + 1); if (y < ch - 1) { m = Math.min(m, d[i + cw] + 1); if (x < cw - 1) m = Math.min(m, d[i + cw + 1] + 1.41); if (x) m = Math.min(m, d[i + cw - 1] + 1.41); } d[i] = m; }
    return d; };
  const dIn = dist(1), dOut = dist(0);
  const tex = document.createElement("canvas"); tex.width = cw; tex.height = ch; const tc = tex.getContext("2d");
  const img = tc.createImageData(cw, ch), px = img.data;
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < N; i++) {
    let r, g, b; const n = (rnd() - 0.5) * 10;
    if (road01[i]) {
      if (dIn[i] <= 1.5) [r, g, b] = zone[i] ? [242, 194, 0] : [245, 245, 245];      // 1.4 (sariq) yoki 1.1 (oq) chiziq
      else [r, g, b] = [86 + n, 90 + n, 96 + n];
    } else if (dOut[i] <= 1.5) [r, g, b] = [96 + n, 100 + n, 104 + n];                // chiziqdan bordyurgacha 0,1 m
    else if (dOut[i] <= 4.5) { const x = i % cw, y = (i / cw) | 0, s = ((x + y) / 10 | 0) % 2; [r, g, b] = s ? [235, 235, 235] : [40, 40, 40]; }  // bordyur
    else [r, g, b] = [100 + n, 160 + n, 80 + n];
    px[i * 4] = r; px[i * 4 + 1] = g; px[i * 4 + 2] = b; px[i * 4 + 3] = 255;
  }
  tc.putImageData(img, 0, 0);
  for (const p of paints) { setT(tc, p.f); p.fn(tc); }
  tc.setTransform(1, 0, 0, 1, 0, 0);
  const texture = new THREE.CanvasTexture(tex); texture.anisotropy = 8; texture.colorSpace = THREE.SRGBColorSpace;
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(cw / PX, ch / PX), new THREE.MeshStandardMaterial({ map: texture, roughness: 0.95 }));
  ground.rotation.x = -Math.PI / 2; ground.position.set(X0 + cw / PX / 2, 0.005, Z0 + ch / PX / 2); root.add(ground);
  const drivable = (x, z) => { const i = Math.floor((x - X0) * PX), j = Math.floor((z - Z0) * PX); return i >= 0 && j >= 0 && i < cw && j < ch && road01[j * cw + i] === 1; };
  const nearRoad = (x, z, r) => { for (let a = -r; a <= r; a += 2) for (let b = -r; b <= r; b += 2) if (drivable(x + a, z + b)) return true; return false; };
  // daraxtlar
  const trunk = mat(0x6d4c41), leaf = mat(0x2e7d32);
  for (let i = 0, n = 0; i < 400 && n < 70; i++) {
    const x = X0 + rnd() * cw / PX, z = Z0 + rnd() * ch / PX; if (nearRoad(x, z, 5) || (x > 3 && x < 30 && z > -26 && z < 10)) continue; n++;
    const t = new THREE.Group(); box(t, 0.3, 1.6, 0.3, 0, 0.8, 0, trunk);
    const lf = new THREE.Mesh(new THREE.ConeGeometry(1.4, 3.4, 8), leaf); lf.position.y = 3; t.add(lf); t.position.set(x, 0, z); root.add(t);
  }
  // 3D bordyurlar: chiziqdan 0,15–0,45 m nariroqda, oq-qora bo'laklar
  { const pts3 = [];
    for (let y = 2; y < ch; y += 4) for (let x = 2; x < cw; x += 4) { const i = y * cw + x; if (!road01[i] && dOut[i] > 1.5 && dOut[i] <= 4.5) pts3.push([x, y]); }
    const im = new THREE.InstancedMesh(new THREE.BoxGeometry(0.42, 0.14, 0.42), new THREE.MeshStandardMaterial({ roughness: 0.7 }), pts3.length);
    const mtx = new THREE.Matrix4(), col = new THREE.Color();
    pts3.forEach(([x, y], n) => { mtx.makeTranslation(X0 + x / PX, 0.07, Z0 + y / PX); im.setMatrixAt(n, mtx);
      im.setColorAt(n, col.set(((x + y) / 10 | 0) % 2 ? 0xeeeeee : 0x2b2b2b)); });
    im.castShadow = im.receiveShadow = true; root.add(im); }
  // avtodrom panjarasi — balandligi 2,0 m (talablarning 9-bandi)
  { const fc = document.createElement("canvas"); fc.width = fc.height = 64; const g = fc.getContext("2d");
    g.strokeStyle = "#9aa4a8"; g.lineWidth = 3; for (let k = -64; k < 128; k += 16) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k + 64, 64); g.moveTo(k + 64, 0); g.lineTo(k, 64); g.stroke(); }
    const ft = new THREE.CanvasTexture(fc); ft.wrapS = ft.wrapT = THREE.RepeatWrapping;
    const fx0 = X0 + 4, fx1 = X0 + cw / PX - 4, fz0 = Z0 + 4, fz1 = Z0 + ch / PX - 4, postM = mat(0x6f7a80);
    const side = (ax, az, bx, bz) => { const len = Math.hypot(bx - ax, bz - az), t = ft.clone(); t.repeat.set(len / 1.2, 2 / 1.2); t.needsUpdate = true;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(len, 2), new THREE.MeshStandardMaterial({ map: t, transparent: true, alphaTest: 0.3, side: THREE.DoubleSide }));
      const fm = m.material; fm.alphaMap = null; m.position.set((ax + bx) / 2, 1, (az + bz) / 2); m.rotation.y = -Math.atan2(bz - az, bx - ax); root.add(m);
      for (let k = 0; k <= len; k += 3) box(root, 0.08, 2.1, 0.08, ax + (bx - ax) * k / len, 1.05, az + (bz - az) * k / len, postM); };
    ft.colorSpace = THREE.SRGBColorSpace;
    { const c2 = document.createElement("canvas"); c2.width = c2.height = 64; const g2 = c2.getContext("2d"); g2.drawImage(fc, 0, 0);
      // fon shaffof bo'lsin: faqat sim chiziqlari ko'rinadi
      const id = g2.getImageData(0, 0, 64, 64); for (let q = 0; q < id.data.length; q += 4) id.data[q + 3] = id.data[q] > 0 ? 255 : 0; g2.putImageData(id, 0, 0); ft.image = c2; }
    side(fx0, fz0, fx1, fz0); side(fx1, fz0, fx1, fz1); side(fx1, fz1, fx0, fz1); side(fx0, fz1, fx0, fz0); }
  // chiroq ustunlari (tungi yoritgichlar — 14-band)
  { const pm = mat(0x8a949a), lm = new THREE.MeshStandardMaterial({ color: 0xfffbe6, emissive: 0xfff3c4, emissiveIntensity: 0.6 });
    for (let i = 6; i < path.length; i += 9) { const a = path[i], b = path[Math.min(i + 1, path.length - 1)], dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz) || 1;
      const ox = a.x - dz / L * (RW / 2 + 1.6), oz = a.z + dx / L * (RW / 2 + 1.6);
      if (nearRoad(ox, oz, 1)) continue;
      // kronshteyn ustundan yo'l tomonga (dz, −dx) yo'nalishida chiqadi, chiroq uning uchida
      box(root, 0.14, 6, 0.14, ox, 3, oz, pm); const arm = box(root, 0.08, 0.08, 1.3, ox + dz / L * 0.65, 5.95, oz - dx / L * 0.65, pm); arm.rotation.y = Math.atan2(dz, -dx);
      const lamp = box(root, 0.25, 0.12, 0.5, ox + dz / L * 1.2, 5.88, oz - dx / L * 1.2, lm); lamp.rotation.y = arm.rotation.y; } }
  // soyalar
  root.traverse(o => { if (o.isMesh && o !== ground) { o.castShadow = true; o.receiveShadow = true; } });
  ground.receiveShadow = true;
  const height = (x, z) => { for (const r of ramps) { const [u, v] = W2L(r.f, x, z); if (Math.abs(u) <= r.hw && v > r.v0 && v < r.v3) return r.hAt(v); } return 0; };
  return { root, mods, lights, path, drivable, two, height, W, RW, start: { x: 0, z: D / 2 + 0.6, h: 0 }, bounds: { X0, Z0, w: cw / PX, h: ch / PX } };
}

function buildWorld(scene) {
  // osmon (fizik modeldagi quyosh nuri tarqalishi)
  const sky = new Sky(); sky.scale.setScalar(900); scene.add(sky);
  const sunDir = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(55), THREE.MathUtils.degToRad(200));
  Object.assign(sky.material.uniforms, {}); sky.material.uniforms.sunPosition.value.copy(sunDir);
  sky.material.uniforms.turbidity.value = 6; sky.material.uniforms.rayleigh.value = 1.6;
  sky.material.uniforms.mieCoefficient.value = 0.004; sky.material.uniforms.mieDirectionalG.value = 0.8;
  scene.fog = new THREE.Fog(0xc9dcea, 90, 260);
  scene.add(new THREE.HemisphereLight(0xdfefff, 0x55703a, 0.75));
  const sun = new THREE.DirectionalLight(0xfff4e0, 2.2); sun.castShadow = true;
  sun.shadow.mapSize.set(DESK ? 4096 : 2048, DESK ? 4096 : 2048); Object.assign(sun.shadow.camera, { left: -28, right: 28, top: 28, bottom: -28, near: 1, far: 120 });
  sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.03; sun.userData.dir = sunDir; scene.add(sun, sun.target);
  // o't (shovqinli tekstura)
  const gc = document.createElement("canvas"); gc.width = gc.height = 256; const g = gc.getContext("2d");
  g.fillStyle = "#5f9a45"; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 9000; i++) { const v = Math.random(); g.fillStyle = v < 0.5 ? "rgba(40,90,30,0.35)" : v < 0.85 ? "rgba(120,170,80,0.3)" : "rgba(150,140,80,0.25)"; g.fillRect(Math.random() * 256, Math.random() * 256, 2, 2); }
  const gt = new THREE.CanvasTexture(gc); gt.wrapS = gt.wrapT = THREE.RepeatWrapping; gt.repeat.set(220, 220); gt.colorSpace = THREE.SRGBColorSpace; gt.anisotropy = 8;
  // polygonOffset: uzoqdan avtodrom yer teksturasi (y = 0,005) bilan miltillamasligi uchun (z-fighting)
  const grass = new THREE.Mesh(new THREE.PlaneGeometry(1200, 1200), new THREE.MeshStandardMaterial({ map: gt, roughness: 1, polygonOffset: true, polygonOffsetFactor: 4, polygonOffsetUnits: 4 }));
  grass.rotation.x = -Math.PI / 2; grass.position.y = -0.03; grass.receiveShadow = true; scene.add(grass);
  // o'quv binosi va bayroq (yo'llardan sharqda)
  const bld = new THREE.Group(); bld.position.set(22, 0, -12); scene.add(bld);
  const wall = new THREE.Mesh(new THREE.BoxGeometry(9, 7, 20), new THREE.MeshStandardMaterial({ color: 0xf1ede4 })); wall.position.y = 3.5; bld.add(wall);
  const roofB = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.5, 20.6), new THREE.MeshStandardMaterial({ color: 0x2e6fbd })); roofB.position.y = 7.2; bld.add(roofB);
  const glass = new THREE.MeshStandardMaterial({ color: 0x5d88a8, roughness: 0.15, metalness: 0.4 });
  for (let fl = 0; fl < 2; fl++) for (let k = 0; k < 6; k++) { const w = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.4, 2), glass); w.position.set(-4.52, 1.8 + fl * 3, -7.5 + k * 3); bld.add(w); }
  bld.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
  // bayroq ustuni panjara (x ≈ 12) ichida; O'zbekiston bayrog'i 1:2, ko'k-oq-yashil, qizil hoshiyalar, oy va 12 yulduz
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 9), new THREE.MeshStandardMaterial({ color: 0xcfd8dc })); pole.position.set(9.5, 4.5, 4); pole.castShadow = true; scene.add(pole);
  { const fc = document.createElement("canvas"); fc.width = 128; fc.height = 64; const q = fc.getContext("2d");
    [["#0099b5", 0, 20], ["#ce1126", 20, 2], ["#ffffff", 22, 20], ["#ce1126", 42, 2], ["#1eb53a", 44, 20]].forEach(([c, y, h]) => { q.fillStyle = c; q.fillRect(0, y, 128, h); });
    q.fillStyle = "#fff"; q.beginPath(); q.arc(16, 10, 7, 0, 7); q.fill(); q.fillStyle = "#0099b5"; q.beginPath(); q.arc(19, 10, 6.2, 0, 7); q.fill();
    q.fillStyle = "#fff"; [[3, 4], [4, 9.5], [5, 15]].forEach(([n, y]) => { for (let i = 0; i < n; i++) { q.beginPath(); q.arc(46 - i * 5.2, y, 1.3, 0, 7); q.fill(); } });
    const ftx = new THREE.CanvasTexture(fc); ftx.colorSpace = THREE.SRGBColorSpace;
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.9), new THREE.MeshStandardMaterial({ map: ftx, side: THREE.DoubleSide }));
    flag.position.set(9.5 + 0.07 + 0.9, 8.5, 4); flag.castShadow = true; scene.add(flag); }
  // yo'l harakati xodimi — start oldida, yo'ldan tashqarida (bezak)
  loadModel("police").then(src => {
    const o = src.clone(true), piv = new THREE.Group(); piv.add(o);
    const box = new THREE.Box3().setFromObject(piv), k = 1.8 / box.getSize(new THREE.Vector3()).y;
    piv.scale.setScalar(k); piv.updateMatrixWorld(true);
    const b2 = new THREE.Box3().setFromObject(piv), c = b2.getCenter(new THREE.Vector3());
    piv.position.set(7 - c.x, -b2.min.y, 1 - c.z); piv.traverse(m => { if (m.isMesh) m.castShadow = true; }); scene.add(piv);
    const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.12, 20), new THREE.MeshStandardMaterial({ color: 0xffffff }));
    stand.position.set(7, 0.06, 1); scene.add(stand);
  }).catch(() => {});
  return { sun };
}

// ---------- OVOZ (WebAudio: dvigatel, povorotnik, signal, zarba) ----------
const Sound = {
  ctx: null, on: true,
  init() {
    try { const s = localStorage.getItem("snd"); if (s !== null) this.on = s === "1"; } catch (e) {}
    clearTimeout(this.susT);   // oldingi chiqishdagi "suspend" yangi o'yinni o'chirib qo'ymasin
    if (this.ctx) { this.ctx.resume?.(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    const x = this.ctx = new AC();
    this.master = x.createGain(); this.master.gain.value = this.on ? 0.6 : 0; this.master.connect(x.destination);
    this.lp = x.createBiquadFilter(); this.lp.type = "lowpass"; this.lp.frequency.value = 600; this.lp.Q.value = 2;
    this.eng = x.createGain(); this.eng.gain.value = 0; this.lp.connect(this.eng).connect(this.master);
    this.o1 = x.createOscillator(); this.o1.type = "sawtooth"; this.o2 = x.createOscillator(); this.o2.type = "triangle";
    const g2 = x.createGain(); g2.gain.value = 0.6; this.o1.connect(this.lp); this.o2.connect(g2).connect(this.lp);
    this.o1.frequency.value = 27; this.o2.frequency.value = 13.5; this.o1.start(); this.o2.start();
    const n = x.createBuffer(1, x.sampleRate * 0.03, x.sampleRate), d = n.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
    this.noise = n;
  },
  toggle() { this.on = !this.on; try { localStorage.setItem("snd", this.on ? "1" : "0"); } catch (e) {} if (this.master) this.master.gain.value = this.on ? 0.6 : 0; return this.on; },
  engine(rpm, load) {
    if (!this.ctx) return; const t = this.ctx.currentTime, f = rpm / 60 * 2;   // 4 silindr: aylanishiga 2 ta yonish
    this.o1.frequency.setTargetAtTime(f, t, 0.06); this.o2.frequency.setTargetAtTime(f / 2, t, 0.06);
    this.lp.frequency.setTargetAtTime(300 + load * 700 + rpm / 5, t, 0.08); this.eng.gain.setTargetAtTime(0.05 + load * 0.06, t, 0.1);
  },
  click(hi) {
    if (!this.ctx) return; const x = this.ctx, s = x.createBufferSource(), bp = x.createBiquadFilter(), g = x.createGain();
    s.buffer = this.noise; bp.type = "bandpass"; bp.frequency.value = hi ? 2600 : 1700; bp.Q.value = 4; g.gain.value = 0.9;
    s.connect(bp).connect(g).connect(this.master); s.start();
  },
  thump() {
    if (!this.ctx) return; const x = this.ctx, o = x.createOscillator(), g = x.createGain(), t = x.currentTime;
    o.frequency.setValueAtTime(90, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.2);
    g.gain.setValueAtTime(0.5, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.25); o.connect(g).connect(this.master); o.start(); o.stop(t + 0.3);
  },
  horn(on) {
    if (!this.ctx) return; const x = this.ctx;
    if (on && !this.hornG) { this.hornG = x.createGain(); this.hornG.gain.value = 0.12; this.hornG.connect(this.master);
      this.hornO = [415, 520].map(fq => { const o = x.createOscillator(); o.type = "square"; o.frequency.value = fq; o.connect(this.hornG); o.start(); return o; }); }
    else if (!on && this.hornG) { this.hornO.forEach(o => o.stop()); this.hornG.disconnect(); this.hornG = null; }
  },
  beep() {
    if (!this.ctx) return; const x = this.ctx, o = x.createOscillator(), g = x.createGain(), t = x.currentTime;
    o.type = "sine"; o.frequency.value = 1400; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.18, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18); o.connect(g).connect(this.master); o.start(); o.stop(t + 0.2);
  },
  // chiqishda: dvigatel ovozi so'nadi, keyin kontekst to'xtatiladi (ossillyatorlar fonda protsessorni band qilmasin)
  silence() { if (this.ctx) { this.eng.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05); this.horn(false);
    clearTimeout(this.susT); this.susT = setTimeout(() => this.ctx.suspend?.(), 400); } },
};

// ---------- O'YIN ----------
const ui = id => document.getElementById(id);
const haptic = (kind, v) => { const h = window.Telegram?.WebApp?.HapticFeedback; if (!h) return; kind === "impact" ? h.impactOccurred(v) : kind === "sel" ? h.selectionChanged() : h.notificationOccurred(v); };
const WHEEL_MAX = 540;      // rul g'ildiragi: chapga/o'ngga 1,5 aylanish (≈ 14:1 uzatish)
const Drive = {
  keys: {}, run: false, camMode: 1, mirrorsOn: false, carId: "cobalt",
  ctl: { wheel: 0, touch: false, gas: 0, brake: 0, gear: "P", sigL: false, sigR: false, hazard: false, horn: false, belt: false },
  init() {
    if (this.renderer) return;
    const cv = ui("cv");
    const r = this.renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true });
    r.setPixelRatio(Math.min(devicePixelRatio, 2));
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 0.85;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(60, 1, 0.05, 1200);
    this.world = buildWorld(this.scene);
    // ko'zgular: alohida kameralar → kichik teksturalar → ekran ustidagi qatlam (ko'zgu sifatida teskari)
    this.mirrors = [["rear", 512, 160, 40], ["left", 256, 160, 36], ["right", 256, 160, 36]].map(([id, w, h, fov]) => {
      const rt = new THREE.WebGLRenderTarget(w, h, { samples: 2 }); rt.texture.colorSpace = THREE.SRGBColorSpace;
      const tex = rt.texture; tex.repeat.x = -1; tex.offset.x = 1; tex.wrapS = THREE.RepeatWrapping;
      const frame = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0x111111 }));
      const glass = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
      return { id, rt, cam: new THREE.PerspectiveCamera(fov, w / h, 0.1, 300), frame, glass };
    });
    this.hud = new THREE.Scene(); this.hudCam = new THREE.OrthographicCamera(0, 1, 1, 0, -1, 1);
    this.mirrors.forEach(m => this.hud.add(m.frame, m.glass));
    addEventListener("resize", () => { this.resize(); this.checkOrient(); });
    // (init bir marta chaqiriladi — quyidagi tinglovchilar qayta start'da ko'paymaydi)
    // fokus yo'qolsa (boshqa ilova, qo'ng'iroq) — klaviatura/pedal "yopishib" qolmasin, signal o'chsin
    const release = () => { this.keys = {}; Object.assign(this.ctl, { gas: 0, brake: 0, touch: false }); if (this.ctl.horn) this.horn(false); };
    addEventListener("blur", release);
    // fonga o'tganda ovoz to'xtaydi, qaytganda (o'yin davom etsa) yana yoqiladi
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) { release(); Sound.ctx?.suspend?.(); }
      else if (this.run) { Sound.ctx?.resume?.(); this.last = performance.now(); }
    });
    // iOS/Telegram: AudioContext faqat foydalanuvchi teginishida yoqiladi (start() kutishdan keyin yaratiladi)
    const wake = () => { if (this.run && Sound.ctx && Sound.ctx.state !== "running") Sound.ctx.resume?.(); };
    addEventListener("pointerdown", wake, true); addEventListener("keydown", wake, true);
  },
  // yuklanish ekrani: og'ir qurilishdan oldin ko'rsatiladi, birinchi kadrlar chizilgach yo'qoladi
  loading(p) { const el = ui("gLoad"); if (!el) return; if (p === false) return el.classList.remove("on");
    el.classList.add("on"); ui("gLoadBar").style.width = Math.round(p * 100) + "%"; ui("gLoadTxt").textContent = Math.round(p * 100) + "%"; },
  // faqat gorizontal rejim: tik holatda o'girish so'raladi va harakat to'xtatib turiladi
  checkOrient() {
    const el = ui("gRot"); if (!el) return;
    const tw = window.Telegram?.WebApp;
    // kompyuter (Telegram Desktop, macOS, Web): ekranni burib bo'lmaydi — "telefonni o'giring" ko'rsatilmaydi,
    // o'yin oyna shakliga moslashadi; iloji bo'lsa to'liq ekran so'raladi
    const desk = DESK;
    const tik = innerHeight > innerWidth && !desk;
    const inGame = ui("game").style.display === "block";
    el.classList.toggle("on", tik && inGame);
    if (desk && tw && inGame && !this._deskFs) { this._deskFs = 1; try { tw.expand?.(); if (tw.isVersionAtLeast?.("8.0") && !tw.isFullscreen) tw.requestFullscreen?.(); } catch (e) {} }
    // to'liq ekran va qulf faqat avtodromda (boshqa sahifalarda burilganda emas)
    if (!tik && !desk && tw && inGame) { try { if (tw.isVersionAtLeast?.("8.0")) { tw.isFullscreen || tw.requestFullscreen?.(); tw.lockOrientation?.(); } } catch (e) {} }
  },
  async start(carId) {
    if (carId) this.carId = carId;
    ui("game").style.display = "block"; ui("game").classList.toggle("desk", DESK); this.loading(0.05); this.checkOrient();
    const tick = () => new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)));
    await tick();
    this.init(); Sound.init(); this.loading(0.3); await tick();
    this.resize();
    { const spec = CARS[this.carId], need = ["police", spec.model].filter(Boolean); let done = 0;
      await Promise.all(need.map(n => loadModel(n).catch(() => null).then(() => this.loading(0.3 + 0.4 * (++done / need.length))))); }
    await tick();
    const spec = CARS[this.carId];
    if (this.course) { this.scene.remove(this.course.root); this.course.root.traverse(o => { o.geometry?.dispose(); o.material?.map?.dispose?.(); }); }
    this.course = makeCourse(spec); this.scene.add(this.course.root);
    // eski mashina va kapotni GPU xotirasidan bo'shatish (qayta start'larda xotira to'planib qolmasin)
    const free = obj => obj?.traverse(q => { q.geometry?.dispose(); [].concat(q.material || []).forEach(mt => mt.dispose()); });
    if (this.carObj) { this.scene.remove(this.carObj); free(this.carObj); free(this.carObj.placeholder); }
    if (this.hood) free(this.hood);
    setCarEnv(this.renderer);   // bo'yoq/oyna aks ettirishi (bir marta)
    this.carObj = carMesh(spec); this.scene.add(this.carObj); this.spec = spec;
    this.carObj.traverse(o => { if (o.isMesh && o.material?.blending !== THREE.AdditiveBlending && !o.material?.transparent) o.castShadow = true; });
    // burilish chiroqlari (povorotnik), tormoz, orqaga yurish chiroqlari — carMesh ichida: this.carObj.userData.lights
    // kabinadan ko'rinadigan kapot
    if (this.hood) this.scene.remove(this.hood);
    this.hood = null;
    if (spec.type !== "van") {
      // kapot: oldinga torayib, pastga egilgan sirt (haydovchi o'rnidan ko'rinadigan qismi)
      const hl = spec.len / 2 - 0.6, w0 = spec.wid - 0.2, w1 = spec.wid - 0.5, g = new THREE.BufferGeometry();
      const v = [-w0 / 2, 0, -0.6, w0 / 2, 0, -0.6, w1 / 2, -0.1, -0.6 - hl, -w1 / 2, -0.1, -0.6 - hl];
      g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3)); g.setIndex([0, 2, 1, 0, 3, 2]); g.computeVertexNormals();
      this.hood = new THREE.Mesh(g, paintMat(spec.color, { side: THREE.DoubleSide }));
      // kapot chetidagi povorotnik qaytargichlari — kabinadan ko'rinadi (asboblar panelidagi strelkalar bilan bir vaqtda miltillaydi)
      const LM = this.carObj.userData.lights?.mats;
      if (LM) for (const [sx, k] of [[-1, "L"], [1, "R"]]) { const m = new THREE.Mesh(plateGeo(0.18, 0.045, 0.012), LM[k]);
        m.position.set(sx * (w1 / 2 - 0.1), -0.09, -0.6 - hl + 0.08); m.rotation.x = -Math.PI / 2 + 0.4; this.hood.add(m); }
      this.scene.add(this.hood);
    }
    // alohida mashq: oldingi mashq tugagan joydan boshlanadi
    const C = this.course, o = this.opts || {}; let s0 = C.start, mi = 0; this.target = null;
    if (o.only) { const k = C.mods.findIndex(m => m.id === o.only);
      if (k >= 0) { this.target = k; mi = k > 1 && C.mods[k - 1].hide ? k - 1 : k;
        // piyodalar o'tish joyi mashq boshidan 4 m da — mashina o'tish joyi ustida paydo bo'lmasin: START yo'lida, 5 m oldinda qo'yiladi
        // ilon izi oldidagi burilish (bend) yoyi fe dan boshlanadi — to'g'ri turgan mashina yoydan chiqib qolmasin: fe dan oldinroqda (chorraha yo'lida)
        const dv = C.mods[mi].id === "zebra" ? -(spec.len / 2 + 5) : C.mods[mi].id === "bend" ? -(spec.len / 2 + 0.3) : spec.len / 2 + 0.6;
        const prev = C.mods[mi - 1]; if (prev && prev.fe) s0 = { ...adv(prev.fe, 0, dv), h: prev.fe.h }; } }
    // instruktor rejimi: yo'nalish chizig'i (yashil tasma)
    if (this.guide) { this.scene.remove(this.guide); this.guide.geometry.dispose(); this.guide = null; }
    if (false && o.instr && C.path.length > 1) {   // yashil chiziq o'rniga yo'lda 1.18 strelkalar va belgilar
      const v = [], P = C.path, w = 0.3;
      for (let i = 0; i < P.length - 1; i++) { const a = P[i], b = P[i + 1], dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz); if (L < 0.01 || L > 40) continue;
        const nx = -dz / L * w, nz = dx / L * w, y = 0.16 + Math.max(C.height(a.x, a.z), C.height(b.x, b.z));
        v.push(a.x + nx, y, a.z + nz, b.x + nx, y, b.z + nz, b.x - nx, y, b.z - nz, a.x + nx, y, a.z + nz, b.x - nx, y, b.z - nz, a.x - nx, y, a.z - nz); }
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3));
      this.guide = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0x22ff66, transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
      this.guide.renderOrder = 5;
      this.scene.add(this.guide);
    }
    this.car = { x: s0.x, z: s0.z, h: s0.h, v: 0, steer: 0, y: 0 };
    Object.assign(this.ctl, { wheel: 0, touch: false, gas: 0, brake: 0, gear: "P", sigL: false, sigR: false, hazard: false, horn: false, cancel: false, belt: false });
    Object.assign(this, { t: 0, pen: 0, mi: 0, log: [], edge: false, edgeT: 0, speeding: false, alarmOn: false, prevFv: null, result: null, keys: {}, blink: 0, frame: 0, beltErr: false, chime: 0, score: 100, oppOn: false });
    this.mi = mi; this.track = []; this.trackT = 0; this.syncScore(); this.buildMap();
    if (this.target !== null && mi > 0) { this.ctl.belt = true; const mk = MOD_LIST.findIndex(([id]) => id === C.mods[this.target].id), cm = C.mods[mi];
      this.say(`Mashq: ${C.mods[this.target].name}. ${o.instr ? TIPS[cm.id] || "" : "Uzatmani D ga qo'yib, boshlang."}`, 8,
        [mk === 0 ? "START" : `M${mk + 1}`, o.instr ? (cm.msg || (TIPS[cm.id] ? `T:${cm.id}` : null)) : null]); }
    else this.say(`1-mashq: ${this.course.mods[0].name}. Kamarni taqing, tormozni bosib uzatmani D ga qo'ying, chap burilish chirog'ini yoqing. Tezlik — 20 km/soatgacha`, 8, ["START"]);
    this.syncUI(); this.loading(0.9);
    this.run = true; this.last = performance.now(); const gen = this.gen = (this.gen || 0) + 1;
    requestAnimationFrame(t => this.loop(t, gen));
    await tick(); await tick(); this.loading(1); setTimeout(() => this.loading(false), 250);
  },
  resize() {
    if (!this.renderer) return;
    const G = ui("game"), w = G.clientWidth || innerWidth, h = G.clientHeight || innerHeight;
    this.renderer.setSize(w, h, false); ui("cv").style.width = w + "px"; ui("cv").style.height = h + "px";
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    Object.assign(this.hudCam, { left: 0, right: w, top: h, bottom: 0 }); this.hudCam.updateProjectionMatrix();
    // ko'zgular joylashuvi (piksel): salon ko'zgusi tepada o'rtada, yon ko'zgular chetlarda
    const rw = Math.min(w * 0.3, 360), rh = rw / 3.2, sw = Math.min(w * 0.17, 200), sh = sw / 1.6;
    const place = (m, cx, cy, ww, hh) => { m.glass.position.set(cx, cy, 0); m.glass.scale.set(ww, hh, 1); m.frame.position.set(cx, cy, -0.1); m.frame.scale.set(ww + 8, hh + 8, 1); };
    // portretda salon ko'zgusi HUD qatoridan (1/12) pastroqda turadi; tablo esa ko'zgu ostiga tushadi
    const top0 = 32;
    place(this.mirrors[0], w / 2, h - top0 - rh / 2, rw, rh);
    ui("game")?.style.setProperty("--mirB", Math.round(top0 + rh + 10) + "px");
    // landshaftda chap/o'ng chetlar tablo, pedal va tugmalar bilan band — salonda yon ko'zgular pastda o'rtada (aks holda HUD ostida qolib ko'rinmaydi; tepada salon ko'zgusi)
    if (this.camMode === 0 && h > w) { place(this.mirrors[1], 6 + sw / 2, h * 0.665, sw, sh); place(this.mirrors[2], w - 6 - sw / 2, h * 0.665, sw, sh); }
    else { const mw = Math.min(w * 0.14, 190), mh = mw / 1.75, y = this.camMode === 0 ? 12 + mh / 2 : h - 12 - mh / 2; place(this.mirrors[1], w * 0.5 - mw * 0.58, y, mw, mh); place(this.mirrors[2], w * 0.5 + mw * 0.58, y, mw, mh); }
  },
  // kamera: orqadan (1) → kabina (0) → tepadan (2)
  toggleCam() { this.camMode = { 1: 0, 0: 2, 2: 1 }[this.camMode]; this.syncUI(); this.resize(); },
  toggleMirrors() { this.mirrorsOn = !this.mirrorsOn; haptic("sel"); this.syncUI(); this.resize(); },
  hazard() { const c = this.ctl; c.hazard = !c.hazard; Sound.click(true); haptic("sel"); this.syncUI(); },
  // jonli mini-xarita: avtodrom yo'llari bir marta chiziladi, har kadrda mashina atrofi ko'rsatiladi
  buildMap() {
    const C = this.course, B = C.bounds, S = 3, W = Math.ceil(B.w * S), H = Math.ceil(B.h * S);
    const cv = document.createElement("canvas"); cv.width = W; cv.height = H; const g = cv.getContext("2d"), img = g.createImageData(W, H);
    for (let py = 0; py < H; py++) for (let px = 0; px < W; px++) { const i = (py * W + px) * 4;
      if (C.drivable(B.X0 + px / S, B.Z0 + py / S)) { img.data[i] = 92; img.data[i + 1] = 98; img.data[i + 2] = 108; img.data[i + 3] = 255; }
      else { img.data[i] = 46; img.data[i + 1] = 84; img.data[i + 2] = 52; img.data[i + 3] = 255; } }
    g.putImageData(img, 0, 0);
    if (C.path.length > 1) { g.strokeStyle = "rgba(255,213,79,.55)"; g.lineWidth = 1.5; g.setLineDash([4, 4]); g.beginPath();
      C.path.forEach((q, i) => { const x = (q.x - B.X0) * S, y = (q.z - B.Z0) * S; i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke(); }
    this.mapImg = { cv, S };
  },
  drawMap() {
    const m = ui("mmap"); if (!m || !this.mapImg) return; const g = m.getContext("2d"), r = devicePixelRatio || 1, w = Math.round(m.clientWidth * r), h = Math.round(m.clientHeight * r);
    if (!w || !h) return;                                            // xarita yashirin
    if (m.width !== w || m.height !== h) { m.width = w; m.height = h; }   // butun son — har kadrda canvas qayta yaratilmasin
    const { cv, S } = this.mapImg, B = this.course.bounds, c = this.car, span = 100, k = w / span;   // ~70 m ko'rinadi
    g.fillStyle = "#2e5434"; g.fillRect(0, 0, w, h);
    const sx = (c.x - B.X0) * S - span * S / 2, sy = (c.z - B.Z0) * S - span * S / 2 * h / w;
    g.imageSmoothingEnabled = true; g.drawImage(cv, sx, sy, span * S, span * S * h / w, 0, 0, w, h);
    const [fx, fz] = this.fwd(); g.save(); g.translate(w / 2, h / 2); g.rotate(Math.atan2(fz, fx) + Math.PI / 2);
    const a = 2.4 * k, b = 1.2 * k; g.fillStyle = "#38bdf8"; g.strokeStyle = "#fff"; g.lineWidth = 2 * r;
    g.beginPath(); if (g.roundRect) g.roundRect(-b, -a, 2 * b, 2 * a, b * 0.6); else g.rect(-b, -a, 2 * b, 2 * a);   // eski WebView (Safari < 16) da roundRect yo'q
    g.fill(); g.stroke();
    g.fillStyle = "#fff"; g.beginPath(); g.moveTo(0, -a - 3 * r); g.lineTo(-b * 0.7, -a + b); g.lineTo(b * 0.7, -a + b); g.closePath(); g.fill(); g.restore();
  },
  toggleSound() { const on = Sound.toggle(); ui("bSnd").innerHTML = window.ic(on ? "volume-2" : "volume-x"); window.Voice?.set(on); },
  setGear(g) {
    const c = this.ctl; if (!this.run || g === c.gear) return;
    if (Math.abs(this.car.v) > 0.3) return this.say("Uzatmani almashtirishdan oldin to'liq to'xtang");
    if (c.brake < 0.2 && !this.keys.brake) return this.say(DESK ? "Uzatmani almashtirish uchun tormozni (S yoki ↓) bosib turing" : "Uzatmani almashtirish uchun tormoz pedalini bosib turing");
    c.gear = g; haptic("sel"); Sound.click(false); this.syncUI();
  },
  signal(side) {
    const c = this.ctl;
    if (side === "L") { c.sigL = !c.sigL; c.sigR = false; } else { c.sigR = !c.sigR; c.sigL = false; }
    c.cancel = false; Sound.click(true); haptic("sel"); this.syncUI();
  },
  horn(on) { this.ctl.horn = on; Sound.horn(on); },
  belt() {
    const c = this.ctl; c.belt = !c.belt; Sound.click(false); haptic(c.belt ? "impact" : "sel", "medium");
    if (c.belt) this.beltErr = false;   // taqildi — keyingi yechish yangi xato hisoblanadi
    else if (Math.abs(this.car.v) > 0.3 && !this.beltErr) { this.beltErr = true; this.err("9-band: harakat vaqtida xavfsizlik kamarini yechdingiz"); }
    this.syncUI();
  },
  syncUI() {
    const c = this.ctl;
    document.querySelectorAll("#gearbox button").forEach(b => b.classList.toggle("on", b.dataset.g === c.gear));
    ui("bSigL")?.classList.toggle("on", c.sigL); ui("bSigR")?.classList.toggle("on", c.sigR); ui("bHaz")?.classList.toggle("on", c.hazard);
    ui("bMir")?.classList.toggle("on", this.mirrorsOn || this.camMode === 0);
    ui("bBelt")?.classList.toggle("on", c.belt); if (ui("bBelt")) ui("bBelt").title = c.belt ? "Kamar taqilgan" : "Kamarni taqing";
    ui("game")?.classList.toggle("cabin", this.camMode === 0);
    if (ui("gearInd")) ui("gearInd").textContent = c.gear;
  },
  say(t, sec = 4, voice) { const m = ui("hMsg"); m.textContent = t; m.style.display = "block"; this.msgT = sec; window.Voice?.say(voice || t); },
  err(why) {
    if (!this.run) return;
    const gross = GROSS.test(why), p = gross ? 0 : penalty(why);
    this.pen += 1; this.score -= p; this.log.push({ why, p, gross, x: this.car.x, z: this.car.z });
    if (gross) { this.say(`⛔ ${why} — qo'pol xato`, 5, ["Xato.", why]); haptic("note", "error"); return this.end(false, `Qo'pol xato: ${why}`); }
    this.say(`⚠️ ${why} (−${p} ball)`, 5, ["Xato.", why, `Minus ${p} ball.`]);
    haptic("note", "warning"); this.syncScore();
    if (this.score < PASS_SCORE) this.end(false, `Ball ${PASS_SCORE} dan kam bo'lib qoldi`);
  },
  // to'liq to'xtash: |v| < 0.1 m/s kamida sec soniya (cond bajarilib turganda); qisqa "tegib o'tish" hisoblanmaydi
  stopFor(st, key, cond, dt, sec = 0.5) { st[key] = cond && Math.abs(this.car.v) < 0.1 ? (st[key] || 0) + dt : 0; return st[key] >= sec; },
  // chegara nazorati uchun mashina konturi: burchaklar + yon tomonlar bo'ylab har ≤ 0,75 m da nuqta (ichki burchak/yoydan "kesib o'tish" ham sezilsin)
  outline() {
    const c = this.car, [fx, fz] = this.fwd(), rx = -fz, rz = fx, L = this.spec.len / 2, W = this.spec.wid / 2, n = Math.ceil(2 * L / 0.75), p = [];
    for (let i = 0; i <= n; i++) { const a = -L + 2 * L * i / n; for (const b of [W, -W]) p.push([c.x + fx * a + rx * b, c.z + fz * a + rz * b]); }
    for (const a of [L, -L]) p.push([c.x + fx * a, c.z + fz * a]);
    return p;
  },
  syncScore() { const h = ui("hPen"); if (h) { h.textContent = `Ball: ${this.score}`; h.style.color = this.score >= 90 ? "#7dff9c" : this.score >= PASS_SCORE ? "#ffd54f" : "#ff6b6b"; } },
  loop(now, gen) {
    if (!this.run || gen !== this.gen) return;
    // rAF vaqti performance.now() dan biroz oldin bo'lishi mumkin — manfiy dt bo'lmasin; uzun pauzadan keyin (fon, sekin kadr) 50 ms bilan cheklanadi
    const dt = Math.max(0, Math.min(0.05, (now - this.last) / 1000)); this.last = Math.max(this.last, now);
    if (!ui("gRot")?.classList.contains("on")) { this.update(dt); if (!this.run) return; }   // tik holatda — pauza
    this.render(dt);
    requestAnimationFrame(t => this.loop(t, gen));
  },
  fwd() { return [Math.sin(this.car.h), -Math.cos(this.car.h)]; },
  front() { const [fx, fz] = this.fwd(), L = this.spec.len / 2; return [this.car.x + fx * L, this.car.z + fz * L]; },
  rear() { const [fx, fz] = this.fwd(), L = this.spec.len / 2; return [this.car.x - fx * L, this.car.z - fz * L]; },
  corners() {
    const c = this.car, [fx, fz] = this.fwd(), rx = -fz, rz = fx, L = this.spec.len / 2, W = this.spec.wid / 2;
    return [[L, W], [L, -W], [-L, W], [-L, -W]].map(([a, b]) => [c.x + fx * a + rx * b, c.z + fz * a + rz * b]);
  },
  rearCorners() { return this.corners().slice(2); },
  update(dt) {
    const c = this.car, k = this.keys, s = this.spec, C = this.course, ctl = this.ctl;
    this.t += dt;
    if (this.msgT > 0 && (this.msgT -= dt) <= 0) ui("hMsg").style.display = "none";
    for (const L of C.lights) L.show(this.t);
    // --- boshqaruv: sensorli rul/pedallar yoki (sinov va klaviatura uchun) keys ---
    if (k.gas || k.reverse) ctl.gear = k.reverse ? "R" : "D";
    const gasV = Math.max(ctl.gas, k.gas || k.reverse ? 1 : 0), brakeV = Math.max(ctl.brake, k.brake ? 1 : 0);
    if (k.left || k.right) ctl.wheel += (k.right ? 1 : -1) * 900 * dt;
    else if (!ctl.touch) ctl.wheel -= Math.sign(ctl.wheel) * Math.min(Math.abs(ctl.wheel), Math.min(1, Math.abs(c.v) / 4) * 300 * dt);   // harakatda rul o'zi qaytadi
    ctl.wheel = Math.max(-WHEEL_MAX, Math.min(WHEEL_MAX, ctl.wheel));
    c.steer = ctl.wheel / WHEEL_MAX * STEER;
    // povorotnik: burilishdan keyin rul qaytganda o'zi o'chadi (46-band)
    // (haqiqiy mashinadagidek: faqat o'sha tomonga burilib, rul qaytgandagina o'chadi)
    if ((ctl.sigL && ctl.wheel < -200) || (ctl.sigR && ctl.wheel > 200)) ctl.cancel = true;
    if (ctl.cancel && Math.abs(ctl.wheel) < 40) { ctl.sigL = ctl.sigR = false; ctl.cancel = false; this.syncUI(); }
    // --- fizika: avtomat uzatma, tormoz, qiyalik ---
    // Kichik qadamlarda (≤ 8 ms) hisoblanadi: natija kadr tezligiga bog'liq emas va tez yurganda bordyurdan "sakrab" o'tib ketmaydi.
    const dir = ctl.gear === "D" ? 1 : ctl.gear === "R" ? -1 : 0;
    const axleH = () => { const [ux, uz] = this.fwd(), b = s.wb / 2; return [C.height(c.x + ux * b, c.z + uz * b), C.height(c.x - ux * b, c.z - uz * b)]; };
    const offN = () => { let n = 0; for (const [x, z] of this.corners()) if (!C.drivable(x, z)) n++; return n; };
    const nSub = Math.max(1, Math.ceil(dt / 0.008)), hs = dt / nSub;
    let nOff = offN(), offAny = nOff > 0, offCenter = false;
    for (let i = 0; i < nSub; i++) {
      const [hF0, hR0] = axleH(), dh = hF0 - hR0, sinS = dh / Math.hypot(s.wb, dh);   // >0 — tepaga qarab turibdi
      let a = -GRAV * sinS;                                                             // qiyalik: g·sin θ
      if (dir) {
        const vd = c.v * dir;
        a += dir * CREEP_A * Math.max(0, 1 - vd / CREEP_V);                           // "sudralish" (gidrotransformator)
        if (gasV > 0.02) a += dir * s.acc * gasV * Math.max(0, 1 - vd / (dir > 0 ? 14 : 4));
        else if (vd > CREEP_V) a -= dir * 0.4 * Math.min(1, (vd - CREEP_V) / 1.5);    // dvigatel bilan tormozlash
      }
      if (ctl.gear === "P") c.v = 0;                                                  // P — uzatma qulflangan
      else {
        c.v += a * hs;
        // tormoz, dumalash qarshiligi va bordyur/o't — ishqalanish: tezlikni faqat nolgacha kamaytiradi (to'xtaganda titramaydi, qiyalikda ushlab turadi)
        const res = BRAKE_MAX * brakeV + 0.25 + nOff * 0.8;
        c.v -= Math.sign(c.v) * Math.min(Math.abs(c.v), res * hs);
      }
      // velosiped modeli: orqa o'q yon tomonga sirpanmaydi, mashina orqa o'q atrofida buriladi (ω = v·tan δ / L)
      const [fx0, fz0] = this.fwd(), rx = c.x - fx0 * s.wb / 2 + fx0 * c.v * hs, rz = c.z - fz0 * s.wb / 2 + fz0 * c.v * hs;
      c.h += (c.v / s.wb) * Math.tan(c.steer) * hs;
      c.x = rx + Math.sin(c.h) * s.wb / 2; c.z = rz - Math.cos(c.h) * s.wb / 2;
      // bordyurga urilish: yangi burchak chiziqdan chiqsa, zarba tezlikni pasaytiradi
      const n2 = offN(); if (n2 > nOff && Math.abs(c.v) > 0.5) c.v *= 0.5;
      nOff = n2; if (n2) offAny = true; if (!C.drivable(c.x, c.z)) offCenter = true;
    }
    const [hF, hR] = axleH(), [fx, fz] = this.fwd();
    c.y = (hF + hR) / 2; c.pitch = Math.atan2(hF - hR, s.wb);
    this.gasV = gasV; this.brakeV = brakeV; this.offAny = offAny; this.offCenter = offCenter;
    // ovoz: dvigatel aylanishlari (avtomat qutining 3 pog'onasi)
    const av = Math.abs(c.v), steps = [0, 4.5, 9, 14], gi = Math.min(2, steps.findIndex((x, i) => av < steps[i + 1]) < 0 ? 2 : steps.findIndex((x, i) => av < steps[i + 1]));
    const rpm = dir ? 800 + (av - steps[gi]) / (steps[gi + 1] - steps[gi]) * 2400 + gasV * 600 : 800 + gasV * 3200;
    Sound.engine(rpm, gasV);
    this.blink += dt; const on = (this.blink % 0.8) < 0.4;
    if ((ctl.sigL || ctl.sigR || ctl.hazard) && on !== this.blinkOn) Sound.click(on); this.blinkOn = on;
    // yo'ldan chiqish va chegara chizig'ini bosish
    if (this.offCenter || !C.drivable(c.x, c.z)) return this.end(false, "Mashina avtodrom yo'lidan chiqib ketdi");
    if (this.offAny || this.outline().some(([x, z]) => !C.drivable(x, z))) {
      if (!this.edge) { this.edge = true; Sound.thump(); haptic("impact", "heavy"); this.err("Chegara chizig'ini bosdingiz (bordyurga tegdingiz)"); if (!this.run) return; }
      this.edgeT = 0;
    } else if (this.edge && (this.edgeT += dt) > 0.7) this.edge = false;
    // ikki tomonlama yo'lda qarama-qarshi harakat tasmasiga chiqish (YHQ: harakat o'ng tomondan)
    { let opp = false; for (const g of C.two || []) { const [u, v] = W2L(g.f, c.x, c.z); if (v > g.v0 && v < g.v1 && u < -C.RW / 2 - 0.2 && u > -C.RW * 1.5 - 1) { opp = true; break; } }
      if (opp && !this.oppOn) { this.oppOn = true; this.err("Qarama-qarshi harakat tasmasiga chiqdingiz — harakat yo'lning o'ng tomonidan"); if (!this.run) return; }
      if (!opp) this.oppOn = false; }
    // svetofor: qizil ishorada to'xtash chizig'idan o'tish
    const [fxp, fzp] = this.front();
    for (const L of C.lights) {
      const [fu, fv] = W2L(L.f, fxp, fzp), pv = this.prevFv?.get(L) ?? fv; (this.prevFv ||= new Map()).set(L, fv);
      const p = L.phase(this.t);
      // YHQ 31, 41-band: mashinaning eng oldingi nuqtasi to'xtash chizig'ini kesib o'tishi (faqat shu chorrahaning shimol-janub yo'lida)
      if (p === "red" && Math.abs(fu) < C.RW / 2 + 1 && ((pv < L.stopS && fv >= L.stopS) || (pv > L.stopN && fv <= L.stopN))) this.err("Svetoforning qizil ishorasida to'xtash chizig'idan o'tdingiz");
      if (!this.run) return;
    }
    // mashqlar
    const m = C.mods[this.mi], kmh = Math.abs(c.v) * KMH;
    if (kmh < 18) this.speeding = false;
    else if (kmh > 20.5 && !(m.fast && m.fast(this)) && !this.speeding) { this.speeding = true; this.err("Avtodromda tezlik 20 km/soatdan oshmasligi kerak (3.24 belgisi)"); if (!this.run) return; }
    m.tick?.(this, dt); if (!this.run) return;
    C.mods[this.mi + 1]?.ahead?.(this, dt);          // keyingi mashq oldindan boshlanadigan hodisalar (piyoda)
    // YHQ 9-band: kamarsiz harakatlanish (to'xtab yechib, keyin yurib ketish ham)
    if (!ctl.belt && Math.abs(c.v) > 0.3 && !this.beltErr) { this.beltErr = true; this.err("9-band: xavfsizlik kamarini taqmasdan harakatlandingiz"); if (!this.run) return; }
    if ((this.trackT += dt) > 0.25) { this.trackT = 0; if (this.track.length < 8000) this.track.push([c.x, c.z]); }
    if (!m.custom && m.fe && W2L(m.fe, c.x, c.z)[1] > 0) m.done = true;
    if (m.done && this.target !== null && this.mi >= this.target) return this.end(true, "");
    if (m.done && this.mi < C.mods.length - 1) {
      this.mi++; const n = C.mods[this.mi], tip = this.opts?.instr && TIPS[n.id] ? " " + TIPS[n.id] : "";
      const k = C.mods.filter((x, i) => i <= this.mi && !x.hide).length;
      if (n.msg) this.say(n.msg + tip, tip ? 7 : 4, [n.msg]);
      else if (!n.hide) this.say(`${k}-mashq: ${n.name}.${tip}`, tip ? 7 : 4, [k === 1 ? "START" : `M${k}`, tip ? `T:${n.id}` : null]);
    }
    if (this.t > TIME_LIMIT) return this.end(false, `Vaqt tugadi (${TIME_LIMIT / 60} daqiqa)`);
    const shown = C.mods.filter(x => !x.hide), idx = C.mods.slice(0, this.mi + 1).filter(x => !x.hide).length;
    { const left = Math.max(0, TIME_LIMIT - this.t); ui("hTime").textContent = `${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, "0")}`; }
    ui("hStep").textContent = this.target !== null ? "Mashq" : `${Math.max(1, idx)}/${shown.length}`;

    // asboblar paneli
    const nd = ui("needle"); if (nd) nd.setAttribute("transform", `rotate(${-120 + Math.min(100, kmh) * 2.4} 60 60)`);
    if (ui("spd")) ui("spd").textContent = Math.round(kmh);
    const bL = (ctl.sigL || ctl.hazard) && on, bR = (ctl.sigR || ctl.hazard) && on;
    ui("tlL")?.classList.toggle("on", bL); ui("tlR")?.classList.toggle("on", bR); ui("bHaz")?.classList.toggle("blink", ctl.hazard && on);
    this.carObj.userData.lights?.set({ left: bL, right: bR, brake: brakeV > 0.1, reverse: ctl.gear === "R" });   // mashina chiroqlari (miltillash ovoz bilan bir fazada)
    if ((this.mapT = (this.mapT || 0) + 1) % 3 === 0) this.drawMap();
    ui("tlB")?.classList.toggle("on", brakeV > 0.1 || ctl.gear === "P");
    ui("tlS")?.classList.toggle("on", !ctl.belt && (on || Math.abs(c.v) < 0.3));
    // kamar taqilmagan bo'lsa, yurganda ogohlantiruv ovozi (haqiqiy mashinalardagidek)
    if (!ctl.belt && Math.abs(c.v) > 0.5 && (this.chime -= dt) <= 0) { this.chime = 0.6; Sound.beep(); }
    const wh = ui("wheel"); if (wh) wh.style.transform = `rotate(${ctl.wheel}deg)`;
  },
  render(dt) {
    const c = this.car, o = this.carObj, s = this.spec, r = this.renderer;
    o.position.set(c.x, c.y, c.z); o.rotation.set(0, 0, 0); o.rotateY(-c.h); o.rotateX(c.pitch || 0);
    o.wheels.forEach(w => { if (w.front) w.rotation.y = -c.steer; w.children.forEach(m => m.rotation.x -= c.v * dt / 0.31); });
    const [fx, fz] = this.fwd(), rx = -fz, rz = fx, cam = this.camera, P = (f, rr, up) => new THREE.Vector3(c.x + fx * f + rx * rr, c.y + up, c.z + fz * f + rz * rr);
    // mashinaga bog'langan nuqta (qiyalikda kuzov bilan birga egiladi): kabina ko'zi, kapot, ko'zgular
    const cp = Math.cos(c.pitch || 0), sp = Math.sin(c.pitch || 0), PB = (f, rr, up) => P(f * cp - up * sp, rr, f * sp + up * cp);
    if (this.hood) { this.hood.position.copy(PB(0, 0, 0.86)); this.hood.rotation.set(0, 0, 0); this.hood.rotateY(-c.h); this.hood.rotateX(c.pitch || 0); }
    const eyeH = s.type === "van" ? 1.42 : s.type === "hatch" ? 1.2 : 1.14;
    let tp, look;
    if (this.camMode === 0) { tp = PB(-0.25, -0.36, eyeH); look = PB(12, -0.36, eyeH - 1.1); cam.fov = 72; }        // haydovchi o'rni (chap tomonda — chap rulli mashina)
    else if (this.camMode === 1) { tp = P(-7, 0, 3.2); look = P(4, 0, 0.8); cam.fov = 60; }
    else { tp = new THREE.Vector3(c.x, c.y + 22, c.z + 0.01); look = new THREE.Vector3(c.x, 0, c.z); cam.fov = 60; }
    if (cam.fov !== this.camFov) { this.camFov = cam.fov; cam.updateProjectionMatrix(); }
    if (this.camMode === 0 || this.camMode === 2) cam.position.copy(tp); else cam.position.lerp(tp, 1 - Math.exp(-5 * dt));   // kadr tezligiga bog'liq bo'lmagan silliqlash
    cam.lookAt(look);
    // quyosh soyasi mashina atrofida
    const sun = this.world.sun; sun.target.position.set(c.x, 0, c.z); sun.position.copy(sun.target.position).addScaledVector(sun.userData.dir, 60);
    const cabin = this.camMode === 0;
    o.visible = !cabin; if (this.hood) this.hood.visible = cabin;
    r.autoClear = true; r.render(this.scene, cam);
    const showM = cabin || this.mirrorsOn; this.mirrors[0].frame.visible = this.mirrors[0].glass.visible = cabin;
    if (!showM) return;
    // ko'zgular (har ikkinchi kadrda yangilanadi)
    if ((this.frame = (this.frame + 1) % 2) === 0) {
      const sideY = eyeH - 0.15, conf = {
        rear: [PB(0.1, 0, eyeH + 0.1), PB(-30, 0, eyeH - 0.6), false],
        left: [PB(0.55, -(s.wid / 2 + 0.1), sideY), PB(-30, -(s.wid / 2 + 5), sideY - 0.9), true],
        right: [PB(0.55, s.wid / 2 + 0.1, sideY), PB(-30, s.wid / 2 + 5, sideY - 0.9), true] };
      for (const m of this.mirrors) { if (m.id === "rear" && !cabin) continue; const [pos, lk, showCar] = conf[m.id]; m.cam.position.copy(pos); m.cam.lookAt(lk);
        o.visible = showCar; if (this.hood) this.hood.visible = false;
        r.setRenderTarget(m.rt); r.render(this.scene, m.cam); }
      r.setRenderTarget(null); o.visible = !cabin; if (this.hood) this.hood.visible = cabin;
    }
    r.autoClear = false; r.clearDepth(); r.render(this.hud, this.hudCam); r.autoClear = true;
  },
  async end(passed, reason) {
    if (!this.run) return; this.run = false; Sound.silence();
    if (passed && this.score < PASS_SCORE) { passed = false; reason = `Ball ${PASS_SCORE} dan kam`; }
    const practice = this.target !== null;
    // alohida mashq: faqat yengil xatolar (−5) bilan "bajarildi" deyiladi
    if (passed && practice && this.log.some(x => x.p >= 10)) { passed = false; reason = "Mashqda xato qildingiz"; }
    if (this.track && this.car) this.track.push([this.car.x, this.car.z]);   // xaritada yo'l oxirgi joygacha (xato nuqtasigacha) chizilsin
    const time = Math.round(this.t); this.result = { passed, reason, time, pen: this.pen, score: this.score, log: [...this.log], track: this.track, practice,
      modName: practice ? this.course.mods[this.target].name : "" };
    window.Mist?.addDrive(this.log.map(x => x.why));
    window.Voice?.say([practice ? (passed ? "MOK" : "MFAIL") : passed ? "PASS" : "FAIL"]);
    if (passed && !practice && window.api) { try { window.setMe(await window.api("/api/result", { kind: "drive", passed: true, time })); } catch (e) {} }
    ui("game").style.display = "none";
    window.showDriveResult?.(passed, reason, time, this.score, this.log, PASS_SCORE);
  },
  stop() { this.run = false; this._deskFs = 0; Sound.silence(); window.Voice?.stop(); ui("game").style.display = "none"; window.home(); },
};
Drive.opts = { only: null, instr: false };
window.Drive = Drive; window.MOD_LIST = MOD_LIST;
window.CARS = CARS; window.DESK = DESK;
