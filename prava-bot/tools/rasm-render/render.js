// Rasmli savollar uchun 3D sahna (o'zimizning). Spec: questions.json -> pic.
// Birliklar — metr. Kamera janub (+z) tomonda, yuqoridan qiya qaraydi. S = kameraga yaqin tomon.
import * as THREE from 'three';
import { GLTFLoader } from './vendor/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from './vendor/jsm/libs/meshopt_decoder.module.js';

const COL = { red: 0xd32222, blue: 0x1b55c9, green: 0x1f9e45, yellow: 0xf2c200, white: 0xf2f2f2, black: 0x1a1a1a, orange: 0xef6c00 };
const CSS = c => '#' + (COL[c] ?? 0x888888).toString(16).padStart(6, '0');
const OUT = { S: [0, 1], N: [0, -1], E: [1, 0], W: [-1, 0] };
const neg = h => [-h[0], -h[1]];
const right = h => [-h[1], h[0]];
const left = h => [h[1], -h[0]];
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k];

const EXT = 44, PPM = 22, CW = EXT * 2 * PPM;                    // yer teksturasi: ±44 m, 22 px/m
const RW = 4;                                                    // chorrahada yo'l yarim kengligi (har yo'nalishga 1 polosa)
const LANE = 2;                                                  // o'ng polosa markazi
const SW = 3.2;                                                  // trotuar kengligi
const CR = 3;                                                    // burchak radiusi

// ---------- yordamchilar ----------
const std = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.55, metalness: 0.05, ...o });
function mesh(geo, m, x, y, z, parent) { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; parent.add(o); return o; }
function box(p, w, h, d, c, x, y, z, o) { return mesh(new THREE.BoxGeometry(w, h, d), c.isMaterial ? c : std(c, o), x, y, z, p); }
function rbox(p, w, h, d, r, c, x, y, z, o) {                 // yumaloq qirrali quti (yon tomondan)
  const s = new THREE.Shape(); const W = w / 2, H = h;
  s.moveTo(-W + r, 0); s.lineTo(W - r, 0); s.quadraticCurveTo(W, 0, W, r); s.lineTo(W, H - r); s.quadraticCurveTo(W, H, W - r, H);
  s.lineTo(-W + r, H); s.quadraticCurveTo(-W, H, -W, H - r); s.lineTo(-W, r); s.quadraticCurveTo(-W, 0, -W + r, 0);
  const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: 6 }); g.translate(0, 0, -d / 2);
  return mesh(g, c.isMaterial ? c : std(c, o), x, y, z, p);
}
function cyl(p, r, h, c, x, y, z, rx = 0, rz = 0, seg = 14) { const m = mesh(new THREE.CylinderGeometry(r, r, h, seg), c.isMaterial ? c : std(c), x, y, z, p); m.rotation.set(rx, 0, rz); return m; }
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

// porlash (burilish chirog'i, mayoq)
let glowTex;
function glow(p, x, y, z, color, size = 1.4) {
  if (!glowTex) { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.25, 'rgba(255,255,255,.8)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); glowTex = new THREE.CanvasTexture(c); }
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  s.position.set(x, y, z); s.scale.set(size, size, 1); p.add(s);
  mesh(new THREE.SphereGeometry(0.13, 10, 8), std(color, { emissive: color, emissiveIntensity: 2 }), x, y, z, p);
}

// ---------- modellar ----------
const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
const cache = {};
const loadModel = n => cache[n] ||= loader.loadAsync(`models/${n}.glb`).then(g => g.scene);
const MODELS = { car: { f: 'malibu', yaw: 0, len: 4.7, paint: /malibupaint/ }, amb: { f: 'damas', yaw: Math.PI / 2, len: 3.6, paint: null } };

async function modelCar(spec, color) {
  const src = await loadModel(spec.f);
  const o = src.clone(true);
  o.traverse(m => { if (m.isMesh) { m.castShadow = m.receiveShadow = true;
    if (Array.isArray(m.material)) m.material = m.material.map(x => x.clone()); else m.material = m.material.clone();
    const ms = Array.isArray(m.material) ? m.material : [m.material];
    for (const mt of ms) if (spec.paint && spec.paint.test(mt.name || '')) { mt.color.setHex(color); mt.metalness = 0.35; mt.roughness = 0.32; } } });
  const piv = new THREE.Group(); piv.add(o); o.rotation.y = spec.yaw; piv.updateMatrixWorld(true);
  const bx = new THREE.Box3().setFromObject(piv), sz = bx.getSize(new THREE.Vector3());
  const k = spec.len / Math.max(sz.x, sz.z); piv.scale.setScalar(k); piv.updateMatrixWorld(true);
  const b2 = new THREE.Box3().setFromObject(piv), c = b2.getCenter(new THREE.Vector3());
  piv.position.set(-c.x, -b2.min.y, -c.z);
  const g = new THREE.Group(); g.add(piv);
  const b3 = new THREE.Box3().setFromObject(g);
  return { g, w: b3.max.x - b3.min.x, l: b3.max.z - b3.min.z, h: b3.max.y };
}

function wheels(g, xs, zs, r = 0.5) { for (const z of zs) for (const x of xs) { cyl(g, r, 0.35, 0x151515, x, r, z, 0, Math.PI / 2, 16); cyl(g, r * 0.55, 0.37, 0x9aa0a6, x, r, z, 0, Math.PI / 2, 12); } }

function motoMesh(color) {
  const g = new THREE.Group();
  for (const z of [-0.75, 0.75]) { const w = mesh(new THREE.TorusGeometry(0.33, 0.11, 10, 20), std(0x151515), 0, 0.36, z, g); w.rotation.y = Math.PI / 2; }
  rbox(g, 0.42, 0.45, 1.3, 0.12, color, 0, 0.45, 0, { roughness: 0.35, metalness: 0.3 });
  box(g, 0.36, 0.12, 0.6, 0x222222, 0, 0.95, -0.2);
  box(g, 0.7, 0.05, 0.05, 0x333333, 0, 1.15, 0.55);
  box(g, 0.2, 0.12, 0.05, 0xfff6c8, 0, 0.9, 0.82, { emissive: 0xfff6c8 });
  const r = new THREE.Group(); g.add(r); r.position.set(0, 0.95, -0.15);
  rbox(r, 0.44, 0.62, 0.28, 0.08, 0x263238, 0, 0.05, 0); r.children[0].rotation.x = 0.35;
  mesh(new THREE.SphereGeometry(0.17, 14, 12), std(color, { roughness: 0.3 }), 0, 0.82, 0.12, r);
  for (const sx of [-1, 1]) { const a = box(r, 0.1, 0.5, 0.1, 0x263238, sx * 0.24, 0.42, 0.3); a.rotation.x = 1.1; const l = box(r, 0.13, 0.55, 0.14, 0x1e2a36, sx * 0.2, -0.2, 0.15); l.rotation.x = 0.9; }
  return { g, w: 0.8, l: 2.0, h: 1.9 };
}
function busMesh(color) {          // shahar avtobusi, oldi +z
  const g = new THREE.Group(), L = 11, W = 2.5;
  rbox(g, W, 2.9, L, 0.35, color, 0, 0.35, 0, { roughness: 0.4 });
  const glass = std(0x1c2630, { roughness: 0.15, metalness: 0.3 });
  box(g, W + 0.02, 1.0, L - 1.2, glass, 0, 2.05, -0.3);
  box(g, W - 0.2, 1.5, 0.05, glass, 0, 1.95, L / 2 + 0.01);
  box(g, W - 0.6, 0.3, 2.2, 0xd9dde0, 0, 3.32, -1.5);
  box(g, 1.4, 0.3, 0.05, 0x111111, 0, 3.0, L / 2 + 0.02);
  for (const s of [-1, 1]) { box(g, 0.35, 0.18, 0.05, 0xfff6c8, s * 0.9, 0.75, L / 2 + 0.02, { emissive: 0xfff6c8, emissiveIntensity: 1 }); box(g, 0.3, 0.3, 0.05, 0xc62828, s * 1.0, 0.8, -L / 2 - 0.02, { emissive: 0xc62828, emissiveIntensity: 0.6 }); }
  wheels(g, [-1.15, 1.15], [-3.4, 3.4], 0.5);
  return { g, w: W, l: L, h: 3.3 };
}
function truckMesh(color) {
  const g = new THREE.Group(), L = 8.5;
  rbox(g, 2.45, 2.4, 2.3, 0.25, color, 0, 0.55, L / 2 - 1.15, { roughness: 0.4 });
  box(g, 2.2, 0.9, 0.05, std(0x1c2630, { roughness: 0.15 }), 0, 2.15, L / 2 - 0.02);
  box(g, 2.5, 0.25, 6.0, 0x3a3a3a, 0, 0.7, -1.2);
  box(g, 2.5, 2.7, 6.0, 0xe9e4da, 0, 2.2, -1.25);
  box(g, 2.52, 0.4, 6.02, color, 0, 3.4, -1.25);
  for (const s of [-1, 1]) box(g, 0.35, 0.2, 0.05, 0xfff6c8, s * 0.85, 0.95, L / 2 + 0.01, { emissive: 0xfff6c8 });
  wheels(g, [-1.1, 1.1], [-3.3, -2.2, 2.9], 0.5);
  return { g, w: 2.5, l: L, h: 3.6 };
}
function tramMesh() {
  const g = new THREE.Group(), L = 15, W = 2.6;
  rbox(g, W, 3.1, L, 0.5, 0xf2c200, 0, 0.35, 0, { roughness: 0.4 });
  box(g, W + 0.02, 0.35, L - 0.2, 0xc62828, 0, 0.75, 0);
  box(g, W + 0.02, 1.1, L - 1.6, std(0x1c2630, { roughness: 0.15, metalness: 0.3 }), 0, 2.2, 0);
  box(g, W - 0.3, 1.3, 0.05, std(0x1c2630, { roughness: 0.15 }), 0, 2.2, L / 2 + 0.01);
  box(g, W - 0.6, 0.15, L - 2, 0xd0d0d0, 0, 3.5, 0);
  const pan = new THREE.Group(); g.add(pan); pan.position.set(0, 3.6, 1.5);
  box(pan, 0.08, 1.2, 0.08, 0x444444, 0, 0.55, 0).rotation.x = 0.6; box(pan, 1.6, 0.06, 0.1, 0x444444, 0, 1.05, 0.35);
  for (const s of [-1, 1]) box(g, 0.35, 0.2, 0.05, 0xfff6c8, s * 0.8, 0.95, L / 2 + 0.02, { emissive: 0xfff6c8, emissiveIntensity: 1.2 });
  wheels(g, [-1.0, 1.0], [-5, -3.8, 3.8, 5], 0.4);
  return { g, w: W, l: L, h: 3.6 };
}
function person(p, x, z, shirt = 0x2e6fb5, rotY = 0) {
  const g = new THREE.Group();
  const skin = 0xe0b48a;
  for (const s of [-1, 1]) { const leg = box(g, 0.18, 0.85, 0.2, 0x2b2f3a, s * 0.12, 0.43, s * 0.08); leg.rotation.x = s * 0.25; }
  rbox(g, 0.48, 0.7, 0.26, 0.08, shirt, 0, 0.85, 0);
  for (const s of [-1, 1]) { const a = box(g, 0.12, 0.62, 0.14, shirt, s * 0.31, 1.2, -s * 0.05); a.rotation.x = -s * 0.3; }
  mesh(new THREE.SphereGeometry(0.15, 14, 12), std(skin), 0, 1.72, 0, g);
  mesh(new THREE.SphereGeometry(0.155, 14, 12, 0, Math.PI * 2, 0, Math.PI / 2), std(0x3b2a20), 0, 1.75, -0.01, g);
  g.position.set(x, 0, z); g.rotation.y = rotY; g.scale.setScalar(1.35); p.add(g);
}

async function vehicle(scene, c, p, h) {
  const kind = c.kind || 'car', color = COL[c.c] ?? 0x888888;
  let v;
  if (kind === 'tram') v = tramMesh();
  else if (kind === 'moto') v = motoMesh(color);
  else if (kind === 'bus') v = busMesh(color);
  else if (kind === 'truck') v = truckMesh(color);
  else if (kind === 'amb') {
    v = await modelCar(MODELS.amb, 0xffffff);
    box(v.g, 1.1, 0.22, 0.4, 0x1e63d6, 0, v.h + 0.11, v.l * 0.12, { emissive: 0x1e63d6, emissiveIntensity: 1.5 });
    glow(v.g, -0.35, v.h + 0.25, v.l * 0.12, 0x3d7dff, 2.2); glow(v.g, 0.35, v.h + 0.25, v.l * 0.12, 0x3d7dff, 2.2);
    for (const s of [-1, 1]) { const cr = new THREE.Group(); v.g.add(cr); cr.position.set(s * (v.w / 2 + 0.02), v.h * 0.55, -0.2); cr.rotation.y = s * Math.PI / 2;
      box(cr, 0.9, 0.28, 0.02, 0xd32222, 0, 0, 0); box(cr, 0.28, 0.9, 0.02, 0xd32222, 0, 0, 0); }
  } else v = await modelCar(MODELS.car, color);
  if (c.hazard) for (const sx of [-1, 1]) { glow(v.g, sx * (v.w / 2 - 0.1), 0.95, v.l / 2 - 0.15, 0xffa000); glow(v.g, sx * (v.w / 2 - 0.1), 1.0, -v.l / 2 + 0.15, 0xffa000); }
  // burilish chiroqlari
  if (c.go === 'left' || c.go === 'right') {
    const sx = (c.go === 'left' ? 1 : -1) * (v.w / 2 - 0.1);  // lokal +z oldinga: chap tomoni +x
    glow(v.g, sx, 0.85, v.l / 2 - 0.15, 0xffa000); glow(v.g, sx, 0.95, -v.l / 2 + 0.15, 0xffa000);
  }
  v.g.position.set(p[0], 0, p[1]);
  v.g.rotation.y = Math.atan2(h[0], h[1]);
  scene.add(v.g);
  return v;
}

// ---------- belgilar ----------
const signTex = (code, fit = true) => new Promise(res => {
  const svg = window.ROADSIGN && window.ROADSIGN(code); if (!svg) return res(null);
  const xml = svg.includes('xmlns=') ? svg : svg.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
  const img = new Image(); img.onload = () => { const cv = document.createElement('canvas'); cv.width = cv.height = 512;
    const iw = img.naturalWidth || img.width || 300, ih = img.naturalHeight || img.height || 300, k = Math.min(512 / iw, 512 / ih), w = iw * k, h = ih * k; if (!fit) { cv.width = Math.round(w); cv.height = Math.round(h); } cv.getContext('2d').drawImage(img, fit ? (512 - w) / 2 : 0, fit ? (512 - h) / 2 : 0, w, h); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    const bv = document.createElement('canvas'); bv.width = bv.height = 512; const bc = bv.getContext('2d'); bc.drawImage(img, (512 - w) / 2, (512 - h) / 2, w, h); bc.globalCompositeOperation = 'source-in'; bc.fillStyle = '#9aa0a6'; bc.fillRect(0, 0, 512, 512);
    t.userData.back = new THREE.CanvasTexture(bv); t.userData.aspect = ih / iw; res(t); };
  img.onerror = () => res(null); img.src = (window.ROADSIGN_IMG && window.ROADSIGN_IMG(code)) || 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(xml);
});
async function signPost(scene, code, x, z, cam, size = 2.1, away = false) {
  const [code0, ...plates] = String(code).split('+'); code = code0;
  const g = new THREE.Group(); let lift = 0;
  for (const pc of plates.reverse()) { const pt = await signTex(pc, false); if (!pt) continue; const w = size * 0.95, h = w * (pt.userData.aspect || 0.4);
    const pm = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: pt, transparent: true, alphaTest: 0.05 })); pm.position.set(0, 2.5 + lift + h / 2, 0.1); g.add(pm); g.userData.plates = (g.userData.plates || []).concat(pm); lift += h + 0.08; }
  cyl(g, 0.08, 3.1 + lift, 0x8a8f94, 0, (3.1 + lift) / 2, 0, 0, 0, 10);
  const tex = await signTex(code);
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.05, side: THREE.FrontSide }));
  plate.position.set(0, 3.1 + lift + size * 0.35, 0.1); g.add(plate);
  const back = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshStandardMaterial({ map: tex?.userData.back, transparent: true, alphaTest: 0.05, side: THREE.BackSide, roughness: 0.6 }));
  back.position.copy(plate.position).setZ(0.07); g.add(back);
  g.position.set(x, 0, z); g.rotation.y = away ? Math.PI : Math.atan2(cam.x - x, cam.z - z);
  if (away) { scene.add(g); return; }
  const tilt = -Math.atan2(cam.y - plate.position.y, Math.hypot(cam.x - x, cam.z - z)) * 0.75; plate.rotation.x = back.rotation.x = tilt; for (const pm of g.userData.plates || []) pm.rotation.x = tilt;
  scene.add(g);
}

// ---------- muhit ----------
function tree(p, x, z, s = 1) {
  const g = new THREE.Group();
  cyl(g, 0.18 * s, 2.2 * s, 0x6b4a2f, 0, 1.1 * s, 0, 0, 0, 8);
  const greens = [0x3f8a3a, 0x4c9a40, 0x357a33];
  for (let i = 0; i < 4; i++) { const r = (1.1 + rnd() * 0.5) * s; mesh(new THREE.IcosahedronGeometry(r, 1), std(greens[i % 3], { flatShading: true, roughness: 0.9 }), (rnd() - 0.5) * 1.2 * s, (2.6 + rnd() * 1.0) * s, (rnd() - 0.5) * 1.2 * s, g); }
  g.position.set(x, 0, z); p.add(g);
}
function bush(p, x, z) { for (let i = 0; i < 3; i++) mesh(new THREE.IcosahedronGeometry(0.55 + rnd() * 0.3, 1), std(i % 2 ? 0x4f9a3e : 0x3c7f34, { flatShading: true, roughness: 0.9 }), x + (rnd() - 0.5) * 1.2, 0.4, z + (rnd() - 0.5) * 1.2, p); }
function building(p, x, z, w, d, h, col) {
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 512; const c = cv.getContext('2d');
  c.fillStyle = col; c.fillRect(0, 0, 256, 512);
  for (let fy = 20; fy < 500; fy += 46) for (let fx = 18; fx < 240; fx += 44) { c.fillStyle = '#2d3d4f'; c.fillRect(fx, fy, 26, 30); c.fillStyle = 'rgba(255,255,255,.25)'; c.fillRect(fx, fy, 26, 6); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(Math.max(1, w / 10), Math.max(1, h / 18));
  const m = std(0xffffff, { map: t, roughness: 0.8 }); const roof = std(0x8a8580);
  const b = mesh(new THREE.BoxGeometry(w, h, d), [m, m, roof, roof, m, m], x, h / 2, z, p);
  return b;
}

// ---------- yer teksturasi ----------
function groundCanvas() {
  const cv = document.createElement('canvas'); cv.width = cv.height = CW; const c = cv.getContext('2d');
  c.fillStyle = '#6aa04a'; c.fillRect(0, 0, CW, CW);
  for (let i = 0; i < 9000; i++) { c.fillStyle = `rgba(${rnd() < 0.5 ? '40,90,30' : '150,190,90'},${0.08 + rnd() * 0.12})`; c.fillRect(rnd() * CW, rnd() * CW, 3 + rnd() * 6, 3 + rnd() * 6); }
  return { cv, c };
}
const X = wx => (wx + EXT) * PPM, Z = wz => (wz + EXT) * PPM, M = m => m * PPM;
function rect(c, x1, z1, x2, z2, fill) { c.fillStyle = fill; c.fillRect(X(Math.min(x1, x2)), Z(Math.min(z1, z2)), M(Math.abs(x2 - x1)), M(Math.abs(z2 - z1))); }
function asphaltNoise(c, x1, z1, x2, z2) { for (let i = 0; i < 2500; i++) { c.fillStyle = `rgba(${rnd() < 0.5 ? '0,0,0' : '255,255,255'},${0.03 + rnd() * 0.04})`; c.fillRect(X(x1 + rnd() * (x2 - x1)), Z(z1 + rnd() * (z2 - z1)), 2, 2); } }
function tiles(c, x1, z1, x2, z2) { c.strokeStyle = 'rgba(0,0,0,.07)'; c.lineWidth = 1; for (let x = x1; x <= x2; x += 0.6) { c.beginPath(); c.moveTo(X(x), Z(z1)); c.lineTo(X(x), Z(z2)); c.stroke(); } for (let z = z1; z <= z2; z += 0.6) { c.beginPath(); c.moveTo(X(x1), Z(z)); c.lineTo(X(x2), Z(z)); c.stroke(); } }
function dashed(c, x1, z1, x2, z2, w, dash, gap, col = '#f4f4f4') {
  const L = Math.hypot(x2 - x1, z2 - z1), ux = (x2 - x1) / L, uz = (z2 - z1) / L; c.strokeStyle = col; c.lineWidth = M(w); c.lineCap = 'butt';
  for (let s = 0; s < L; s += dash + gap) { const e = Math.min(L, s + dash); c.beginPath(); c.moveTo(X(x1 + ux * s), Z(z1 + uz * s)); c.lineTo(X(x1 + ux * e), Z(z1 + uz * e)); c.stroke(); }
}
function line(c, x1, z1, x2, z2, w, col = '#f4f4f4') { c.strokeStyle = col; c.lineWidth = M(w); c.beginPath(); c.moveTo(X(x1), Z(z1)); c.lineTo(X(x2), Z(z2)); c.stroke(); }
// harakat strelkasi (yarim shaffof, yerga chizilgan)
function arrow(c, pts, col) {
  c.save(); c.globalAlpha = 0.78; c.strokeStyle = col; c.fillStyle = col; c.lineWidth = M(0.55); c.lineCap = 'round'; c.lineJoin = 'round';
  c.beginPath(); c.moveTo(X(pts[0][0]), Z(pts[0][1]));
  if (pts.length === 3) c.quadraticCurveTo(X(pts[1][0]), Z(pts[1][1]), X(pts[2][0]), Z(pts[2][1]));
  else if (pts.length > 3) { const P = i => pts[Math.max(0, Math.min(pts.length - 1, i))];
    for (let i = 0; i < pts.length - 1; i++) for (let t = 0.1; t <= 1.001; t += 0.1) { const a = P(i - 1), b = P(i), cc = P(i + 1), d = P(i + 2), t2 = t * t, t3 = t2 * t;
      const f = k => 0.5 * ((2 * b[k]) + (-a[k] + cc[k]) * t + (2 * a[k] - 5 * b[k] + 4 * cc[k] - d[k]) * t2 + (-a[k] + 3 * b[k] - 3 * cc[k] + d[k]) * t3);
      c.lineTo(X(f(0)), Z(f(1))); } pts = [pts[pts.length - 2], pts[pts.length - 1]]; }
  else for (const p of pts.slice(1)) c.lineTo(X(p[0]), Z(p[1]));
  const e = pts[pts.length - 1], pr = pts[pts.length - 2]; const a = Math.atan2(Z(e[1]) - Z(pr[1]), X(e[0]) - X(pr[0]));
  const back = M(1.3); c.lineTo(X(e[0]) - Math.cos(a) * back * 0.6, Z(e[1]) - Math.sin(a) * back * 0.6); c.stroke();
  c.beginPath(); c.moveTo(X(e[0]) + Math.cos(a) * M(0.2), Z(e[1]) + Math.sin(a) * M(0.2));
  c.lineTo(X(e[0]) - Math.cos(a) * back + Math.sin(a) * M(0.85), Z(e[1]) - Math.sin(a) * back - Math.cos(a) * M(0.85));
  c.lineTo(X(e[0]) - Math.cos(a) * back - Math.sin(a) * M(0.85), Z(e[1]) - Math.sin(a) * back + Math.cos(a) * M(0.85)); c.closePath(); c.fill();
  c.restore();
}
function groundMesh(scene, cv) {
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(EXT * 2, EXT * 2), new THREE.MeshStandardMaterial({ map: t, roughness: 0.95 }));
  m.rotation.x = -Math.PI / 2; m.receiveShadow = true; scene.add(m);
  const far = new THREE.Mesh(new THREE.PlaneGeometry(600, 600), std(0x6aa04a, { roughness: 1 })); far.rotation.x = -Math.PI / 2; far.position.y = -0.02; far.receiveShadow = true; scene.add(far);
}

// ---------- chorraha ----------
async function buildCross(scene, s, cam) {
  const { cv, c } = groundCanvas();
  const SWO = RW + SW, A = { S: s.tee !== 'S', N: s.tee !== 'N', E: s.tee !== 'E', W: s.tee !== 'W' };
  const vz0 = A.N ? -EXT : -RW, vz1 = A.S ? EXT : RW, hx0 = A.W ? -EXT : -RW, hx1 = A.E ? EXT : RW;
  rect(c, hx0, -SWO, hx1, SWO, '#c8c6c0'); rect(c, -SWO, A.N ? -EXT : -SWO, SWO, A.S ? EXT : SWO, '#c8c6c0');
  tiles(c, hx0, -SWO, hx1, SWO); tiles(c, -SWO, A.N ? -EXT : -SWO, SWO, A.S ? EXT : SWO);
  const ASP = '#4a4f55';
  rect(c, hx0, -RW, hx1, RW, ASP); rect(c, -RW, vz0, RW, vz1, ASP);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {        // yumaloq burchaklar (ikkala yo'l bo'lsa)
    if (!(A[sx > 0 ? 'E' : 'W'] && A[sz > 0 ? 'S' : 'N'])) continue;
    rect(c, sx * RW, sz * RW, sx * (RW + CR), sz * (RW + CR), ASP);
    const cx0 = X(sx * (RW + CR)), cz0 = Z(sz * (RW + CR)), a0 = Math.atan2(-sz, -sx);
    c.fillStyle = '#c8c6c0'; c.beginPath(); c.moveTo(cx0, cz0); c.arc(cx0, cz0, M(CR), a0 - Math.PI / 4 - 0.05, a0 + Math.PI / 4 + 0.05); c.closePath(); c.fill();
    c.strokeStyle = '#9b9a95'; c.lineWidth = M(0.22); c.beginPath(); c.arc(cx0, cz0, M(CR + 0.11), a0 - Math.PI / 4, a0 + Math.PI / 4); c.stroke();
  }
  asphaltNoise(c, hx0, -RW, hx1, RW); asphaltNoise(c, -RW, vz0, RW, vz1);
  // bordyur chiziqlari
  const CB = '#9b9a95', cb = RW + 0.11;
  for (const sg of [-1, 1]) {
    if (!A[sg > 0 ? 'S' : 'N']) line(c, hx0, sg * cb, hx1, sg * cb, 0.22, CB);
    else { if (A.W) line(c, -EXT, sg * cb, -(RW + CR), sg * cb, 0.22, CB); if (A.E) line(c, RW + CR, sg * cb, EXT, sg * cb, 0.22, CB); }
    if (!A[sg > 0 ? 'E' : 'W']) line(c, sg * cb, vz0, sg * cb, vz1, 0.22, CB);
    else { if (A.N) line(c, sg * cb, -EXT, sg * cb, -(RW + CR), 0.22, CB); if (A.S) line(c, sg * cb, RW + CR, sg * cb, EXT, 0.22, CB); }
  }
  // o'rta chiziq: asosiy yo'lda uzluksiz (1.1), boshqa joyda uzuq (1.5); through — chorraha orqali davom etadi
  const solidH = s.main === 'h', solidV = s.main === 'v', E0 = RW + CR + 0.5;
  const hl = (x1, x2) => solidH ? line(c, x1, 0, x2, 0, 0.15) : dashed(c, x1, 0, x2, 0, 0.15, 3, 3);
  if (s.through) hl(-EXT, EXT); else { if (A.W) hl(-EXT, -E0); if (A.E) hl(E0, EXT); }
  if (A.N) (solidV ? line(c, 0, -E0, 0, -EXT, 0.15) : dashed(c, 0, -E0, 0, -EXT, 0.15, 3, 3));
  if (A.S) (solidV ? line(c, 0, E0, 0, EXT, 0.15) : dashed(c, 0, E0, 0, EXT, 0.15, 3, 3));
  // to'xtash chiziqlari (o'ng polosada); T-chorrahada faqat yon yo'lda
  for (const d of ['S', 'N', 'E', 'W']) { if (!A[d] || (s.tee && OUT[d][0] !== 0) || s.noStop) continue;
    const o = OUT[d], h = neg(o), r = right(h); const a = add([0, 0], o, RW + CR + 0.3);
    const p1 = add(a, r, 0.1), p2 = add(a, r, RW - 0.1); line(c, p1[0], p1[1], p2[0], p2[1], 0.4); }
  // tramvay relslari (gorizontal yo'l bo'ylab)
  if (s.tram) for (const zc of [-1.6, 1.6]) { rect(c, -EXT, zc - 0.95, EXT, zc + 0.95, '#6f7378'); for (const dz of [-0.72, 0.72]) line(c, -EXT, zc + dz, EXT, zc + dz, 0.12, '#c9ced3'); }

  // transport va strelkalar
  const vs = [];
  for (const cc of s.cars || []) {
    const o = OUT[cc.from], h0 = neg(o), r0 = right(h0);
    if (cc.kind === 'tram') { vs.push(vehicle(scene, cc, add(add([0, 0], o, RW + CR + 10.5), r0, 1.6), h0));
      arrow(c, [add(add([0, 0], o, RW + CR + 1), r0, 1.6), add(add([0, 0], h0, RW + CR + 5), r0, 1.6)], '#f2c200'); continue; }
    const D = cc.d ?? (RW + CR + 1.2 + (cc.kind === 'bus' ? 5.8 : cc.kind === 'truck' ? 4.6 : 2.6));
    const p0 = add(add([0, 0], o, D), r0, cc.edge ? RW - 1.1 : LANE);
    vs.push(vehicle(scene, cc, p0, h0));
    if (cc.go === 'none' || cc.go === 'stop') continue;
    const start = add(add([0, 0], o, RW + CR - 0.5), r0, LANE);
    let h1 = h0; if (cc.go === 'left') h1 = left(h0); else if (cc.go === 'right') h1 = right(h0);
    const r1 = right(h1), end = add(add([0, 0], h1, RW + CR + (s.tram ? 1 : 4)), r1, LANE);
    if (h1 === h0) arrow(c, [start, end], CSS(cc.c));
    else arrow(c, [start, add(add([0, 0], r0, LANE), r1, LANE), end], CSS(cc.c));
  }
  groundMesh(scene, cv);
  // belgilar: yaqinlashayotgan haydovchining o'ng tomonida, chorraha oldida
  const ss = [];
  for (const [d, code] of Object.entries(s.signs || {})) { const o = OUT[d], r = right(neg(o)); const p = add(add([0, 0], o, RW + CR - 0.2), r, RW + 2.3); ss.push(signPost(scene, code, p[0], p[1], cam)); }
  // tartibga soluvchi (YHXX inspektori): ctrl = { face: 'S'|'N'|'E'|'W' } — ko'kragi qaragan tomon
  if (s.ctrl) ss.push(loadModel('police').then(src => { const o = src.clone(true); o.traverse(m => { if (m.isMesh) m.castShadow = m.receiveShadow = true; });
    const piv = new THREE.Group(); piv.add(o); piv.updateMatrixWorld(true); let bx = new THREE.Box3().setFromObject(piv), sz = bx.getSize(new THREE.Vector3());
    piv.scale.setScalar(1.8 * 1.7 / sz.y); piv.updateMatrixWorld(true); bx = new THREE.Box3().setFromObject(piv); const cc = bx.getCenter(new THREE.Vector3()); piv.position.set(-cc.x, -bx.min.y, -cc.z);
    const g = new THREE.Group(); g.add(piv); const f = OUT[s.ctrl.face || 'S']; g.rotation.y = Math.atan2(f[0], f[1]) + (s.ctrl.yaw || 0); g.position.set(0, 0, 0); scene.add(g);
    mesh(new THREE.CylinderGeometry(0.5, 0.55, 0.25, 20), std(0xe8e8e8), 0, 0.12, 0, scene); }));
  // atrof
  building(scene, -24, -26, 16, 12, 16, '#d9c8a8'); building(scene, 22, -27, 14, 12, 21, '#c9d2d8');
  for (const [x, z] of [[-12, -13], [-18, -12], [13, -13], [19, -12.5], [-12.5, 13], [-19, 12.5], [12.5, 13.5], [19, 13], [-30, 12], [30, 13]]) tree(scene, x, z, 0.9 + rnd() * 0.3);
  for (const [x, z] of [[-9.5, 16], [16, 9.6], [-16, -9.5], [9.6, -17]]) bush(scene, x, z);
  await Promise.all([...vs, ...ss]);
}

// ---------- to'g'ri yo'l ----------
async function buildRoad(scene, s, cam) {
  const { cv, c } = groundCanvas();
  const n = s.lanes || 2, LW = 3.5, halfW = n * LW / 2, laneX = i => -halfW + (i + 0.5) * LW;
  const zOf = y => (y - 150) * 0.105;
  rect(c, -halfW - SW, -EXT, halfW + SW, EXT, '#c8c6c0'); tiles(c, -halfW - SW, -EXT, halfW + SW, EXT);
  rect(c, -halfW, -EXT, halfW, EXT, '#4a4f55'); asphaltNoise(c, -halfW, -EXT, halfW, EXT);
  for (const sg of [-1, 1]) line(c, sg * (halfW + 0.11), -EXT, sg * (halfW + 0.11), EXT, 0.22, '#9b9a95');
  for (const sg of [-1, 1]) line(c, sg * (halfW - 0.3), -EXT, sg * (halfW - 0.3), EXT, 0.12);   // chekka chiziq
  const zebraZ = 0, zebraH = 4;
  const gapAt = (z1, z2) => s.zebra ? [[z1, zebraZ - zebraH / 2 - 0.3], [zebraZ + zebraH / 2 + 0.3, z2]] : [[z1, z2]];
  if (s.oneway) { for (let i = 1; i < n; i++) for (const [a, b] of gapAt(-EXT, EXT)) dashed(c, -halfW + i * LW, a, -halfW + i * LW, b, 0.15, 3, 6); }
  else for (const [a, b] of gapAt(-EXT, EXT)) { if (s.solid) line(c, 0, a, 0, b, 0.15); else dashed(c, 0, a, 0, b, 0.15, 3, 6); }
  if (s.oneway) for (let i = 0; i < n; i++) for (const zc of [-14, 4]) { const x = laneX(i); c.fillStyle = '#f4f4f4';
    c.fillRect(X(x - 0.12), Z(zc), M(0.24), M(3)); c.beginPath(); c.moveTo(X(x), Z(zc - 1.3)); c.lineTo(X(x - 0.55), Z(zc + 0.05)); c.lineTo(X(x + 0.55), Z(zc + 0.05)); c.closePath(); c.fill(); }
  if (s.buslane != null) { const bx = laneX(s.buslane); c.save(); c.fillStyle = '#f4f4f4'; c.font = `900 ${M(2.6)}px Arial`; c.textAlign = 'center'; c.textBaseline = 'middle';
    for (const zc of [-16, -2, 12]) c.fillText('A', X(bx), Z(zc)); c.restore(); }
  if (s.zebra) for (let x = -halfW + 0.4; x < halfW - 0.3; x += 1.0) rect(c, x, zebraZ - zebraH / 2, x + 0.5, zebraZ + zebraH / 2, '#f4f4f4');
  if (s.stop) { const z = zOf(s.stop); c.strokeStyle = '#f2c200'; c.lineWidth = M(0.15); c.beginPath();       // bekat belgisi (1.17 zigzag)
    const x0 = halfW - 0.2, x1 = halfW - 2.6; c.moveTo(X(x0), Z(z - 13)); for (let k = 0; k <= 13; k++) c.lineTo(X(k % 2 ? x1 : x0), Z(z - 13 + k * 2)); c.stroke(); }
  if (s.rail) { const z = zOf(s.rail); rect(c, -EXT, z - 1.6, EXT, z + 1.6, '#7b766d'); }

  const vs = [];
  for (const cc of s.cars || []) {
    const up = cc.from === 'S', h = up ? [0, -1] : [0, 1];
    let x = cc.lane != null ? laneX(cc.lane) : (s.oneway ? laneX(n - 1) : (up ? LW / 2 : -LW / 2));
    if (cc.kind === 'bus' && s.stop) x = halfW - 1.5;
    if (cc.edge) x = up ? halfW - 1.45 : -halfW + 1.45;
    const z = cc.y != null ? zOf(cc.y) : (up ? 12 : -12);
    vs.push(vehicle(scene, cc, [x, z], h));
    const col = CSS(cc.c), L = cc.kind === 'bus' ? 5.6 : cc.kind === 'truck' ? 4.4 : 2.5;
    const f = d => [x, z + h[1] * d];
    if (cc.go === 'back') arrow(c, [[x, z - h[1] * (L + 0.5)], [x, z - h[1] * (L + 14)]], col);
    else if (cc.go === 'around') { const xo = -x; arrow(c, [f(L + 0.5), f(L + 3), [xo, z + h[1] * (L + 8)], [xo, z + h[1] * (L + 14)], [x, z + h[1] * (L + 19)], [x, z + h[1] * (L + 21)]], col); }
    else if (cc.go === 'left' || cc.go === 'right') { const sd = (cc.go === 'left' ? -1 : 1) * (up ? 1 : -1); arrow(c, [f(L + 0.5), [x, z + h[1] * (L + 5)], [x + sd * 3.5, z + h[1] * (L + 8)]], col); }
    else if (cc.go !== 'stop' && cc.go !== 'none') { let e = f(L + 12); const pedSide = s.peds === 'R' ? 1 : s.peds === 'L' ? -1 : 0;
      if (s.zebra && pedSide && Math.sign(x) === pedSide && up && z > zebraZ) e = [x, Math.max(e[1], zebraZ + zebraH / 2 + 1.2)];
      arrow(c, [f(L + 0.5), e], col); }
  }
  groundMesh(scene, cv);
  // 3D detallar
  if (s.zebra && s.peds) { const xs = s.peds === 'R' ? [halfW - 1.2, halfW - 2.6] : [-halfW + 1.2, -halfW + 2.6]; const dir = s.peds === 'R' ? -Math.PI / 2 : Math.PI / 2;
    person(scene, xs[0], zebraZ - 0.6, 0x2e6fb5, dir); person(scene, xs[1], zebraZ + 0.7, 0xc0392b, dir); }
  if (s.stop) { const z = zOf(s.stop), g = new THREE.Group(); g.position.set(halfW + 1.9, 0, z); scene.add(g);
    box(g, 1.6, 0.08, 4.5, 0x37474f, 0, 2.6, 0); for (const dz of [-2.1, 2.1]) box(g, 0.08, 2.6, 0.08, 0x37474f, 0.7, 1.3, dz);
    box(g, 0.05, 1.9, 4.2, std(0xa9cfe0, { transparent: true, opacity: 0.45 }), 0.75, 1.4, 0); box(g, 0.45, 0.45, 3.2, 0x8d6e63, 0.3, 0.45, 0); }
  if (s.rail) { const z = zOf(s.rail);
    for (let x = -EXT; x < EXT; x += 0.75) box(scene, 0.25, 0.12, 2.6, 0x5d4037, x, 0.06, z);
    for (const dz of [-0.76, 0.76]) box(scene, EXT * 2, 0.16, 0.08, 0xb0b6bb, 0, 0.16, z + dz, { metalness: 0.7, roughness: 0.3 });
    box(scene, 2 * halfW, 0.1, 3.2, 0x4a4f55, 0, 0.05, z); for (const dz of [-0.76, 0.76]) box(scene, 2 * halfW, 0.12, 0.08, 0xb0b6bb, 0, 0.11, z + dz, { metalness: 0.7 }); }
  if (s.obstacle) { const x = s.obstacle === 'N' ? -halfW / 2 : halfW / 2, z = -2;
    const bar = new THREE.Group(); bar.position.set(x, 0, z); scene.add(bar);
    for (let k = 0; k < 6; k++) box(bar, 0.53, 0.3, 0.12, k % 2 ? 0xffffff : 0xd32222, -1.3 + k * 0.53, 0.9, 0);
    for (const dx of [-1.4, 1.4]) box(bar, 0.1, 1.0, 0.1, 0x555555, dx, 0.5, 0);
    for (const [dx, dz] of [[-1.2, -2.5], [0, -2.8], [1.2, -2.5], [-1.4, 1.5], [1.4, 1.5]]) { const cn = mesh(new THREE.ConeGeometry(0.25, 0.75, 14), std(0xff6d00), x + dx, 0.38, z + dz, scene); mesh(new THREE.CylinderGeometry(0.17, 0.2, 0.1, 14), std(0xffffff), x + dx, 0.45, z + dz, scene); }
    mesh(new THREE.DodecahedronGeometry(0.9, 0), std(0x7d7d7d, { flatShading: true }), x - 0.3, 0.5, z + 2.4, scene); }
  const ss = [];
  for (const [pos, code] of Object.entries(s.signs || {})) { const x = pos === 'R' ? halfW + 1.3 : -halfW - 1.3; const z = s.signY ? zOf(s.signY) : (pos === 'R' ? 6 : -6); ss.push(signPost(scene, code, x, z, cam, 2.1, pos === 'L')); }
  for (let z = -40; z < 24; z += 7.5) for (const sg of [-1, 1]) { const tx = sg * (halfW + SW + 2.5 + rnd() * 2); if (s.rail && Math.abs(z - zOf(s.rail)) < 5) continue; if (s.stop && sg > 0 && Math.abs(z - zOf(s.stop)) < 5) continue; tree(scene, tx, z + rnd() * 3, 0.9 + rnd() * 0.3); }
  building(scene, -24, -30, 14, 12, 18, '#d9c8a8'); building(scene, 25, -32, 14, 12, 22, '#c9d2d8');
  await Promise.all([...vs, ...ss]);
}

// ---------- render ----------
let renderer, camera;
function ensureRenderer() {
  if (renderer) return;
  renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(2); renderer.setSize(800, 560);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  document.body.appendChild(renderer.domElement);
  camera = new THREE.PerspectiveCamera(40, 800 / 560, 0.5, 800);
}

window.renderScene = async id => {
  ensureRenderer(); seed = 7;
  const data = await (await fetch('./questions.json')).json();
  const q = data.find(x => x.id === id); if (!q?.pic) throw new Error('no spec ' + id);
  const s = q.pic, scene = new THREE.Scene();
  scene.background = new THREE.Color(0xa9d3f0); scene.fog = new THREE.Fog(0xa9d3f0, 70, 160);
  scene.add(new THREE.HemisphereLight(0xdfefff, 0x5a6a4a, 1.25));
  const sun = new THREE.DirectionalLight(0xfff3dc, 2.4); sun.position.set(-22, 48, 18); sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096); Object.assign(sun.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 1, far: 160 }); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
  scene.add(sun);
  if (s.t === 'x') { camera.position.set(0, 27, 25); camera.fov = 44; camera.updateProjectionMatrix(); camera.lookAt(0, 0, 0.5); await buildCross(scene, s, camera.position); }
  else { camera.position.set(0, 19, 21); camera.fov = 50; camera.updateProjectionMatrix(); camera.lookAt(0, 0, 3); await buildRoad(scene, s, camera.position); }
  renderer.render(scene, camera);
  return true;
};

(async () => {
  const data = await (await fetch('./questions.json')).json();
  window.IDS = data.filter(q => typeof q.id === 'string' && q.id.startsWith('R-') && q.pic && (q.pic.t === 'x' || q.pic.t === 'road')).map(q => q.id);
  window.READY = true;
})();
