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
  cobalt: { name: "Cobalt", color: 0xf4f4f2, len: 4.479, wid: 1.735, wb: 2.62, acc: 3.0, type: "sedan", model: "cobalt", yaw: 0, cabH: 0.52 },
  malibu: { name: "Malibu", color: 0xdcdcdc, len: 4.933, wid: 1.854, wb: 2.829, acc: 3.4, type: "sedan", model: "malibu", yaw: Math.PI },
  spark: { name: "Spark", color: 0xd8262f, len: 3.64, wid: 1.597, wb: 2.375, acc: 2.6, type: "hatch", cabH: 0.6 },
  damas: { name: "Damas", color: 0xfafafa, len: 3.485, wid: 1.4, wb: 1.84, acc: 2.2, type: "van", model: "damas", yaw: -Math.PI / 2 },
};

const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
const modelCache = {};
const modelResources = new WeakSet();
function loadModel(name) {
  return modelCache[name] ||= loader.loadAsync(`models/${name}.glb`).then(({ scene }) => {
    scene.traverse(node => {
      if (node.geometry) modelResources.add(node.geometry);
      for (const material of [].concat(node.material || [])) {
        modelResources.add(material);
        if (material.map) modelResources.add(material.map);
      }
    });
    return scene;
  }).catch(error => { delete modelCache[name]; throw error; });
}

// Imported models and sign textures are reused across sessions.
function removeSessionObject(scene, root) {
  if (!root) return;
  scene.remove(root);
  const resources = new Set(), signs = new Set(Object.values(signTex));
  root.traverse(node => {
    if (node.isInstancedMesh) node.dispose();
    if (node.geometry && !modelResources.has(node.geometry)) resources.add(node.geometry);
    for (const material of [].concat(node.material || [])) {
      if (modelResources.has(material)) continue;
      resources.add(material);
      if (material.bumpMap && !modelResources.has(material.bumpMap)) resources.add(material.bumpMap);
      if (material.map && !modelResources.has(material.map) && !signs.has(material.map)) resources.add(material.map);
    }
  });
  for (const resource of resources) resource.dispose();
}

// 3D modelni yuklab, real uzunlikka masshtablaydi va g guruhiga joylaydi
function attachModel(g, spec, src) {
  const o = src.clone(true), piv = new THREE.Group();
  piv.add(o); piv.rotation.y = spec.yaw; piv.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(piv), size = box.getSize(new THREE.Vector3());
  const k = spec.len / Math.max(size.x, size.z); piv.scale.setScalar(k); piv.updateMatrixWorld(true);
  const b2 = new THREE.Box3().setFromObject(piv), c = b2.getCenter(new THREE.Vector3());
  piv.position.set(-c.x, -b2.min.y, -c.z);
  g.add(piv);
  g.updateMatrixWorld(true);
  const axles = [];
  piv.traverse(node => {
    if (/^wheel_rf_dummy|^(front|rear)_right_wheel[.\d_]*$/i.test(node.name.replace(/\s/g, ""))) axles.push(node);
  });
  for (const node of axles) {
    const bounds = new THREE.Box3().setFromObject(node, true);
    if (bounds.isEmpty()) continue;
    const axle = new THREE.Group(), spin = new THREE.Group();
    bounds.getCenter(axle.position);
    axle.front = axle.position.z < 0;
    axle.radius = Math.max(0.15, (bounds.max.y - bounds.min.y) / 2);
    g.add(axle); axle.add(spin); spin.attach(node);
    g.wheels.push(axle);
  }
}

// Yon profil [z, y] nuqtalaridan (old tomoni −z) kenglik bo'yicha cho'zilgan jism yasaydi
function prism(pts, width, mat) {
  const s = new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(-z, y)));
  const g = new THREE.ExtrudeGeometry(s, { depth: width, bevelEnabled: true, bevelThickness: Math.min(width * 0.02, 0.03), bevelSize: Math.min(width * 0.02, 0.03), bevelSegments: 2 });
  g.rotateY(Math.PI / 2); g.translate(-width / 2, 0, 0);
  return new THREE.Mesh(g, mat);
}

function profiles(spec) {
  const L = spec.len, h = L / 2, top = (spec.type === "van" ? 0.95 : 0.86) + spec.cabH;
  if (spec.type === "sedan") return {
    body: [[-h, 0.34], [-h, 0.66], [-h + 0.15, 0.72], [-h + 1.0, 0.86], [h - 0.85, 0.9], [h - 0.1, 0.84], [h, 0.7], [h, 0.34]],
    glass: [[-L * 0.24, 0.86], [-L * 0.1, top], [L * 0.19, top], [L * 0.33, 0.88]], roof: [-L * 0.1, L * 0.19], top };
  if (spec.type === "hatch") return {
    body: [[-h, 0.34], [-h, 0.66], [-h + 0.15, 0.72], [-h + 0.75, 0.86], [h, 0.9], [h, 0.34]],
    glass: [[-L * 0.27, 0.86], [-L * 0.06, top], [L * 0.44, top], [L * 0.49, 0.9]], roof: [-L * 0.06, L * 0.44], top };
  return { // miniven
    body: [[-h, 0.3], [-h, 0.95], [h, 0.95], [h, 0.3]],
    glass: [[-h + 0.03, 0.95], [-h + 0.25, top], [h - 0.01, top], [h - 0.01, 0.95]], roof: [-h + 0.25, h - 0.01], top };
}

function carMesh(spec, src) {
  if (!src) return simpleCar({ cabH: spec.type === "van" ? 0.9 : 0.52, ...spec });
  const g = new THREE.Group();
  g.wheels = [];
  attachModel(g, spec, src);
  if (["gentra", "malibu", "cobalt"].includes(spec.model)) bindModelLamps(g, spec.model);
  else addLamps(g, spec, true);
  return g;
}

// Keep the authored lens mesh, texture and unlit appearance. A shared mesh
// may contain both indicators; car-local X selects the illuminated side.
function bindModelLamps(car, model) {
  const levels = { head: { value: 0 }, brake: { value: 0 }, left: { value: 0 }, right: { value: 0 } };
  car.nativeLamps = levels;
  car.traverse(mesh => {
    if (!mesh.isMesh) return;
    const name = mesh.name.toLowerCase(), source = mesh.material;
    let role;
    if (model === "gentra") {
      if (/povorotnikler|^povo_/.test(name)) role = "indicator";
      else if (/^faralar_on|^fara_glass/.test(name)) role = "head";
      else if (/^arxa[_ ]stop/.test(name) || source.name === "right_rear_light") role = "brake";
    } else if (model === "cobalt") {
      if (/^fara_(left|right)/.test(name)) role = "head";
      else if (/^(ascende_(left|right)|luzdefreio_)/.test(name)) role = "brake";
      else if (/^bump_front_ok.*(left|right).*light/.test(name)) role = "indicator";
    } else {
      role = { malibuorange: "indicator", malibured: "brake", tled: "running" }[source.name];
    }
    if (!role) return;
    const material = mesh.material = source.clone();
    const matrix = mesh.matrixWorld.clone();
    material.customProgramCacheKey = () => "native-lens-" + role;
    material.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, { lampFrame: { value: matrix }, lampHead: levels.head,
        lampBrake: levels.brake, lampLeft: levels.left, lampRight: levels.right });
      shader.vertexShader = "uniform mat4 lampFrame; varying vec3 lampPoint;\n" + shader.vertexShader
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nlampPoint = (lampFrame * vec4(transformed, 1.0)).xyz;");
      const emission = {
        head: "vec3(1.0,0.91,0.76)*lampHead",
        brake: "vec3(1.0,0.025,0.008)*lampBrake",
        running: "(lampPoint.z < 0.0 ? vec3(1.0,0.91,0.76)*lampHead : vec3(1.0,0.025,0.008)*lampBrake)",
        indicator: "vec3(1.0,0.35,0.012)*(lampPoint.x < 0.0 ? lampLeft : lampRight)"
      }[role];
      shader.fragmentShader = "varying vec3 lampPoint; uniform float lampHead,lampBrake,lampLeft,lampRight;\n" + shader.fragmentShader
        .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += " + emission + ";");
    };
  });
}

// Sample the actual bumper surface so each lens follows the car's taper.
function addLamps(car, spec, imported = false) {
  const lens = (color, emission) => new THREE.MeshStandardMaterial({
    color, emissive: emission, emissiveIntensity: 0, side: THREE.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1
  });
  car.head = lens(0xdce3e8, 0xffefd8);
  car.brake = lens(0x751818, 0xff2010);
  car.indicators = { L: lens(0x97552a, 0xff900c), R: lens(0x97552a, 0xff900c) };
  car.updateMatrixWorld(true);
  const surfaces = car.children.slice();
  const ray = new THREE.Raycaster();
  const half = spec.len / 2;
  for (const end of [-1, 1]) {
    const height = spec.type === "van" ? (end < 0 ? 0.65 : 0.84) : (end < 0 ? 0.62 : 0.76);
    for (const side of [-1, 1]) {
      const width = spec.wid;
      for (const [inner, outer, material] of [
        [0.27, 0.385, end < 0 ? car.head : car.brake],
        [0.39, 0.437, car.indicators[side < 0 ? "L" : "R"]]
      ]) {
        const vertices = [], indices = [];
        for (let i = 0; i <= 4; i++) {
          const t = i / 4, x = side * width * (inner + (outer - inner) * t);
          for (const edge of [-1, 1]) {
            const y = height + 0.025 * t + edge * (0.028 - 0.009 * t);
            ray.set(new THREE.Vector3(x, y, end * (half + 0.3)), new THREE.Vector3(0, 0, -end));
            const hit = ray.intersectObjects(surfaces, true)[0];
            if (!hit || hit.point.z * end < half * 0.66) break;
            vertices.push(x, y, hit.point.z + end * 0.006);
          }
          if (vertices.length !== (i + 1) * 6) break;
          if (i) { const j = i * 2; indices.push(j - 2, j - 1, j, j, j - 1, j + 1); }
        }
        if (!indices.length) continue;
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
        geometry.setIndex(indices); geometry.computeVertexNormals();
        car.add(new THREE.Mesh(geometry, material));
      }
    }
  }
  car.importedLamps = imported;
}

function simpleCar(spec) {
  const g = new THREE.Group(), L = spec.len, W = spec.wid, P = profiles(spec);
  const paint = new THREE.MeshStandardMaterial({ color: spec.color, roughness: 0.3, metalness: 0.45 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x718a94, roughness: 0.15, transparent: true, opacity: 0.36, depthWrite: false });
  const black = new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.85 });
  const body = prism(P.body, W, paint);
  const vertices = body.geometry.attributes.position;
  for (let i = 0; i < vertices.count; i++) {
    const end = Math.abs(vertices.getZ(i)) / (L / 2);
    vertices.setX(i, vertices.getX(i) * (1 - 0.12 * end ** 4));
  }
  body.geometry.computeVertexNormals();
  g.add(body);
  g.add(prism(P.glass, W * 0.9, glass));
  const roof = prism([[P.roof[0], P.top], [P.roof[0], P.top + 0.05], [P.roof[1], P.top + 0.05], [P.roof[1], P.top]], W * 0.88, paint); g.add(roof);
  // ustunchalar (stoykalar)
  for (const sx of [-1, 1]) {
    const pil = prism([[P.glass[0][0], P.glass[0][1]], [P.glass[1][0], P.top], [P.glass[1][0] + 0.08, P.top], [P.glass[0][0] + 0.1, P.glass[0][1]]], 0.04, paint);
    pil.position.x = sx * (W * 0.45); g.add(pil);
    const mirror = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 6), paint);
    mirror.scale.set(0.12, 0.075, 0.105);
    mirror.position.set(sx * (W / 2 + 0.04), 0.91, P.glass[0][0] + 0.16);
    g.add(mirror);
  }
  // Kabina ichidagi o‘rindiq va suyanchiqlar old oynadan ham ko‘rinadi.
  const seatFabric = new THREE.MeshStandardMaterial({ color: 0x383c40, roughness: 0.92 });
  for (const row of [-0.09, 0.20]) for (const side of [-1, 1]) {
    const back = new THREE.Mesh(new THREE.BoxGeometry(W * 0.29, 0.33, 0.12), seatFabric);
    back.position.set(side * W * 0.21, 0.99, L * row); back.rotation.x = 0.14; g.add(back);
    const rest = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 6), seatFabric);
    rest.scale.set(0.13, 0.09, 0.075); rest.position.copy(back.position);
    rest.position.y += 0.21; rest.position.z += 0.035; g.add(rest);
  }
  const dashboard = new THREE.Mesh(new THREE.BoxGeometry(W * 0.79, 0.12, 0.23), black);
  dashboard.position.set(0, 0.89, P.glass[0][0] + 0.23); g.add(dashboard);
  const steering = new THREE.Mesh(new THREE.TorusGeometry(0.155, 0.022, 6, 24), black);
  steering.position.set(-W * 0.21, 0.98, dashboard.position.z + 0.2);
  steering.rotation.x = -0.43; g.add(steering);
  for (const sx of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.045, P.top - 0.86, 0.066), black);
    post.position.set(sx * W * 0.45, (P.top + 0.86) / 2, 0.05 * L); g.add(post);
  }
  const fascia = new THREE.Mesh(new THREE.BoxGeometry(W * 0.61, 0.16, 0.025), black);
  fascia.position.set(0, 0.54, -L / 2 - 0.022); g.add(fascia);
  for (let i = 0; i < 3; i++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(W * 0.58, 0.012, 0.018), paint);
    slat.position.set(0, 0.49 + i * 0.047, fascia.position.z - 0.015); g.add(slat);
  }
  // bamperlar
  const bump = new THREE.MeshStandardMaterial({ color: 0x2b2b2b, roughness: 0.7 });
  for (const sz of [-1, 1]) { const b = new THREE.Mesh(new THREE.BoxGeometry(W * 1.01, 0.16, 0.12), bump); b.position.set(0, 0.4, sz * (L / 2 - 0.02)); g.add(b); }
  // g'ildiraklar
  const wg = new THREE.CylinderGeometry(0.31, 0.31, 0.22, 18); wg.rotateZ(Math.PI / 2);
  const rimM = new THREE.MeshStandardMaterial({ color: 0xa7adb3, metalness: 0.85, roughness: 0.25 });
  g.wheels = [];
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const w = new THREE.Group(), tire = new THREE.Mesh(wg, black), rim = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.23, 10).rotateZ(Math.PI / 2), rimM);
    w.add(tire, rim); w.position.set(sx * (W / 2 - 0.1), 0.31, sz * spec.wb / 2); g.add(w); g.wheels.push(w);
    w.front = sz < 0;
  }
  addLamps(g, spec);
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.12, 0.02), new THREE.MeshStandardMaterial({ color: 0xffffff }));
  plate.position.set(0, 0.52, L / 2 + 0.03); g.add(plate);
  return g;
}


// ---------- AVTODROM SXEMASI ----------
// Manba: IIV vazirining 2024-yil 18-yanvardagi 27-son buyrug'i (Adliya vazirligida 01.02.2024, 3494-son ro'yxatga olingan),
// "O'quv avtodromiga qo'yiladigan talablar": 3-band (mashqlar ketma-ketligi), 4-ilova 2-bob ("B" toifa o'lchamlari).
// Sxemalardagi belgilar: V — mashinaning gabarit kengligi, D — gabarit uzunligi, K — g'ildirak koleyasi.
const PX = 10;              // yer teksturasi: 1 m = 10 piksel
const MAX_ERR = 3;          // (eski) — endi ball tizimi ishlatiladi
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
  emerg: "Qizil chiroq yonishi bilan darhol tormoz bering — 1 soniya ichida.",
  finish: "Finish maydonida, 10 metr ichida to'xtang.",
};      // o'yin sharti: 100 balldan boshlanadi, 70 dan kam bo'lsa — o'tmadi
// xato og'irligi: jiddiy −20, o'rtacha −10, yengil −5
function penalty(why) {
  if (/qizil|piyodaga yo'l bermadingiz|kech tormoz|STOP|bajarilmadi/i.test(why)) return 20;
  if (/Chegara chizig'i|20 km\/soatdan oshmasligi/i.test(why)) return 5;
  return 10;
}
const TIME_LIMIT = 900;     // 15 daqiqa
const STEER = 0.66;         // old g'ildiraklarning eng katta burilish burchagi (≈38°; burilish diametri ≈ 10,5–12 m)
const KMH = 3.6;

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
// A metre-scale pedestrian facing local -Z. Shared geometry keeps the rig small.
function makePedestrian() {
  const root = new THREE.Group();
  const material = color => new THREE.MeshStandardMaterial({ color, roughness: 0.86 });
  const skin = material(0xb78161), hair = material(0x302824), jacket = material(0x365951);
  const denim = material(0x344352), shoe = material(0x362f2c), cuff = material(0x283f39);
  const round = new THREE.SphereGeometry(1, 12, 10);
  function joint(parent, x, y, z) {
    const node = new THREE.Group();
    parent.add(node); node.position.set(x, y, z);
    return node;
  }
  function oval(parent, surface, x, y, z, width, height, depth) {
    const mesh = new THREE.Mesh(round, surface);
    mesh.position.set(x,y,z); mesh.scale.set(width,height,depth);
    parent.add(mesh);
    return mesh;
  }
  const hips = joint(root, 0, 0.9, 0), chest = joint(hips, 0, 0.06, 0);
  oval(hips, denim, 0, 0.02, 0, 0.167, 0.126, 0.116);
  const outline = [[0.136,-0.03],[0.162,0.005],[0.147,0.14],[0.181,0.31],[0.19,0.39],[0.15,0.44],[0.082,0.46]];
  const torso = new THREE.Mesh(new THREE.LatheGeometry(outline.map(([r,y]) => new THREE.Vector2(r,y)),16), jacket);
  torso.scale.z = 0.69; chest.add(torso);
  oval(chest, cuff, 0,0.436,0,0.087,0.043,0.073);
  const neck = joint(chest, 0,0.455,0);
  oval(neck,skin,0,0.035,0,0.055,0.075,0.056);
  oval(neck,skin,0,0.158,-0.01,0.091,0.125,0.094);
  oval(neck,hair,0,0.224,0.005,0.095,0.077,0.098);
  oval(neck,skin,0,0.151,-0.096,0.023,0.03,0.027);
  const limbs = [-1,1].map(side => {
    oval(neck,skin,side*0.089,0.162,0,0.015,0.027,0.017);
    const hip = joint(hips,side*0.084,0,0), knee = joint(hip,0,-0.425,0);
    oval(hip,denim,0,-0.2,0,0.089,0.243,0.093);
    oval(knee,denim,0,-0.19,0,0.068,0.224,0.067);
    const ankle = joint(knee,0,-0.425,0);
    oval(ankle,shoe,0,-0.003,-0.046,0.069,0.048,0.133);
    const shoulder = joint(chest,side*0.172,0.36,0);
    shoulder.rotation.z = side*0.09;
    const elbow = joint(shoulder,0,-0.282,0);
    oval(shoulder,jacket,0,-0.129,0,0.069,0.177,0.073);
    oval(elbow,jacket,0,-0.121,0,0.055,0.15,0.054);
    oval(elbow,skin,0,-0.289,0,0.042,0.08,0.037);
    return {hip,knee,ankle,shoulder,elbow};
  });
  return {root, pose(distance, stride, glance) {
    const phase = distance * 2*Math.PI / 1.42;
    hips.position.y = 0.886 + (1-Math.cos(2*phase))*0.009*stride;
    chest.rotation.y = -0.09*Math.sin(phase)*stride;
    neck.rotation.y = glance - chest.rotation.y*0.7;
    limbs.forEach(({hip,knee,ankle,shoulder,elbow},i) => {
      const theta = phase + i*Math.PI;
      const reach = Math.sin(theta)*0.305*stride;
      const lift = Math.max(0,Math.cos(theta))**2*0.1*stride;
      const drop = hips.position.y - 0.052 - lift;
      // Solve hip and knee to keep the shoe sole on the ground in stance.
      const bend = 2*Math.acos(Math.min(1, Math.hypot(reach,drop)/0.85));
      hip.rotation.x = Math.atan2(reach,drop) + bend/2;
      knee.rotation.x = -bend;
      ankle.rotation.x = -hip.rotation.x-knee.rotation.x;
      shoulder.rotation.x = -0.34*Math.sin(theta)*stride;
      elbow.rotation.x = 0.16 + 0.13*(1-Math.sin(theta))*stride;
    });
  }};
}

function makeCourse(spec, parkedModels) {
  let advancePedestrian;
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
  const sign = (f, u, v, types, back = false) => {
    const g = grp(f), s = new THREE.Group(); s.position.set(u, 0, -v); if (back) s.rotation.y = Math.PI; g.add(s);
    box(s, 0.07, 2.2 + 0.7 * (types.length - 1), 0.07, 0, 1.1 + 0.35 * (types.length - 1), 0, poleMat);
    types.forEach((t, i) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.7), new THREE.MeshBasicMaterial({ map: signTexture(t), transparent: true, toneMapped: false }));
      m.position.set(0, 2.3 + 0.72 * (types.length - 1 - i), 0.05); s.add(m);
      const bk = new THREE.Mesh(new THREE.PlaneGeometry(0.66, 0.66), backMat); bk.rotation.y = Math.PI; bk.position.set(0, m.position.y, 0.03); s.add(bk); });
    return s;
  };
  // chizish yordamchilari (lokal metrlarda)
  const D_ = {
    bar(c, u0, v0, u1, v1, col) { c.fillStyle = col; c.fillRect(Math.min(u0, u1), Math.min(v0, v1), Math.abs(u1 - u0), Math.abs(v1 - v0)); },
    dashU(c, u0, u1, v, w, col, s = 0.5) { c.fillStyle = col; for (let u = u0; u < u1; u += 2 * s) c.fillRect(u, v - w / 2, Math.min(s, u1 - u), w); },
    dashV(c, u, v0, v1, w, col, s = 0.5) { c.fillStyle = col; for (let v = v0; v < v1; v += 2 * s) c.fillRect(u - w / 2, v, w, Math.min(s, v1 - v)); },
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
    paint(f, c => D_.dashV(c, -RW / 2, v0 + 0.5, v1 - 0.5, 0.12, WHT, 1.0)); };
  // 1.18 yo'nalish strelkasi (oldinga): har ikki tasmada, harakat yo'nalishiga qarab
  const laneArrow = (f, u, v, back = false) => paint(f, c => { c.save(); c.translate(u, v); if (back) c.rotate(Math.PI); c.fillStyle = WHT;
    c.fillRect(-0.09, -1.4, 0.18, 2.0); c.beginPath(); c.moveTo(0, 1.4); c.lineTo(-0.45, 0.55); c.lineTo(0.45, 0.55); c.closePath(); c.fill(); c.restore(); });
  const arrows = (f, v0, v1) => { const L = v1 - v0; if (L < 5) return; const n = Math.max(1, Math.floor(L / 14));
    for (let i = 0; i < n; i++) { const v = v0 + L * (i + 0.5) / n; laneArrow(f, 0, v); laneArrow(f, -RW, v, true); } };
  const road = (len, zone = 0) => { const f = P; rect(f, -RW / 2, RW / 2, 0, len, zone); twoWay(f, 0, len, zone); arrows(f, 0, len); pts(f, [[0, len]]); P = adv(f, 0, len); return f; };
  const exitAt = (o, fe) => { o.fe = fe; return o; };

  // 1. Harakatni boshlash (START) — 2-bob 7–10-bandlar
  { const f = P; rect(f, -RW / 2, RW / 2, -D - 3, 12); twoWay(f, -D - 3, 12); laneArrow(f, -RW, 4, true);
    paint(f, c => { D_.bar(c, -RW / 2, 0, RW / 2, 0.4, WHT); D_.dashU(c, -RW / 2, RW / 2, 10, 0.15, YEL); D_.text(c, "START", -RW / 2 - 1.9, 0.6, 0.8, WHT, -Math.PI / 2); });
    sign(f, RW / 2 + 0.8, 10, ["3.24-20"]);
    pts(f, [[0, 0], [0, 12]]); P = adv(f, 0, 12);
    exitAt(M({ id: "start", name: "Harakatni boshlash (START)", tick(d) {   // YHQ 45-band: harakatni boshlashdan oldin ishora
      const st = this.st; if (d.ctl.sigL) st.sig = true;
      if (!st.moved && Math.abs(d.car.v) > 0.3) { st.moved = true;
        if (!d.ctl.belt) { d.beltErr = true; d.err("9-band: harakatni boshlashdan oldin xavfsizlik kamarini taqmadingiz"); if (!d.run) return; }
        if (!st.sig) d.err("45-band: harakatni boshlashdan oldin chap burilish chirog'ini yoqmadingiz"); }
    } }), P); }

  // 2. Piyodalar o'tish joyi — 14-band (5.16 belgilari, 1.14.1 chizig'i)
  { const f = P; rect(f, -RW / 2, RW / 2, 0, 10);
    paint(f, c => D_.zebra(c, -RW / 2, RW / 2, 4, 7));
    sign(f, RW / 2 + 0.8, 4, ["5.16"]); sign(f, -RW / 2 - 0.8, 4, ["5.16"]);
    const g = grp(f), pedestrian = makePedestrian(), ped = pedestrian.root;
    const startX = -RW / 2 - 2, endX = RW / 2 + 2;
    ped.position.set(startX, 0, -5.5); ped.rotation.y = -Math.PI / 2; g.add(ped);
    pedestrian.pose(0,0,-0.38);
    let crossing = false, elapsed = 0;
    advancePedestrian = dt => {
      if (!crossing || ped.position.x >= endX) return;
      elapsed += dt;
      const look = Math.sin(Math.min(1, elapsed / 0.65)*Math.PI);
      const speed = 1.3 * Math.min(1, Math.max(0,(elapsed-0.55)/0.4));
      ped.position.x = Math.min(endX, ped.position.x + speed*dt);
      const distance = ped.position.x-startX;
      const stride = Math.min(1, distance/0.32, (endX-ped.position.x)/0.38);
      pedestrian.pose(distance, stride, -0.38*Math.max(0,1-elapsed/0.65)+0.48*look);
    };
    pts(f, [[0, 10]]); P = adv(f, 0, 10);
    exitAt(M({ id: "zebra", name: "Piyodalar o'tish joyi", ped, f, tick(d, dt) {
      const st = this.st, fr = W2L(f, ...d.front()), rr = W2L(f, ...d.rear());
      if (fr[1] > -7) crossing = true;
      const onRoad = ped.position.x > -RW / 2 - 0.3 && ped.position.x < RW / 2 + 0.3;
      if (onRoad && fr[1] > 4 && rr[1] < 7 && !st.err) { st.err = true; d.err("Piyodalar o'tish joyida piyodaga yo'l bermadingiz"); }
    } }), P); }

  // 3. To'xtash va tik balandlikka ko'tarilish (estakada) — 11–13-bandlar
  { const f = P, s = 0.16, a = 6 / Math.hypot(1, s), H = a * s, v0 = 4, v1 = v0 + a, v2 = v1 + 4, v3 = v2 + a, cs = 1 / Math.hypot(1, s);
    const L0 = v1 - 1.4 * cs, L1 = v1 - 1.0 * cs;          // 1.12 to'xtash chizig'i: eni 0,4 m, ko'tarilish oxirigacha 1,0 m
    rect(f, -RW / 2, RW / 2, 0, 24);
    const hAt = v => v <= v0 ? 0 : v <= v1 ? (v - v0) * s : v <= v2 ? H : v <= v3 ? (v3 - v) * s : 0;
    ramps.push({ f, hw: RW / 2 + 0.1, v0, v3, hAt });
    const g = grp(f), conc = mat(0xb9b3a8), bar = mat(0xd84315), wbar = mat(0xf5f5f5);
    const slab = (va, vb, ha, hb) => { const len = Math.hypot(vb - va, hb - ha), m = box(g, RW, 0.14, len, 0, (ha + hb) / 2 - 0.07, -(va + vb) / 2, conc); m.rotation.x = Math.atan2(hb - ha, vb - va); return m; };
    slab(v0, v1, 0, H); slab(v1, v2, H, H); slab(v2, v3, H, 0);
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
        if (Math.abs(d.car.v) < 0.05 && fv <= L0 && fv >= L0 - 2.0 && cvv > v0) { st.t = (st.t || 0) + dt; if (st.t > 0.5) { st.stop = cvv; d.say("✅ To'xtadingiz. Endi orqaga ketmasdan joyidan qo'zg'aling"); } }
        else st.t = 0;
        if (fv > L0 + 0.05 && !st.miss) { st.miss = true; d.err("Estakadada to'xtash chizig'i oldida to'xtamadingiz"); }
      } else if (!st.roll && st.stop - cvv > 0.3) { st.roll = true; d.err("Estakadada orqaga ketib qoldingiz (0,3 m dan ko'p)"); }
    } }), P); }

  road(6);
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

  road(6);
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
      box(s, 0.1, 2.4, 0.1, 0, 1.2, 0, poleMat); box(s, 0.36, 0.95, 0.24, 0, 2.75, 0, mat(0x222222));
      const lamps = [0xff2a2a, 0xffc400, 0x22dd55].map((col, i) => { const m = new THREE.MeshStandardMaterial({ color: 0x333333, emissive: col, emissiveIntensity: 0.05 });
        const l = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 10), m); l.position.set(0, 3.05 - i * 0.3, 0.13); s.add(l); return m; });
      return lamps; };
    const lampsS = mkLight(RW / 2 + 0.7, stopS, false), lampsN = mkLight(-RW / 2 - 0.7, stopN, true);
    const off = Math.random() * 20;
    const L = { f, stopS, stopN, phase(t) { const k = (t + off) % 20; return k < 9 ? "green" : k < 12 ? "yellow" : "red"; },
      show(t) { const p = this.phase(t); [lampsS, lampsN].forEach(ls => ls.forEach((m, i) => m.emissiveIntensity = (["red", "yellow", "green"][i] === p) ? 2.2 : 0.05)); } };
    lights.push(L);
    // sharq tomoni berk: 3.1 "Kirish taqiqlangan"
    const gs = grp(f); for (let i = 0; i < 4; i++) box(gs, 0.25, 0.8, RW / 4 - 0.05, RW / 2 + 5.7, 0.4, -(sq0 + RW / 8 + i * RW / 4), i % 2 ? mat(0xffffff) : mat(0xd32f2f));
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
      if (W2L(fe, d.car.x, d.car.z)[1] > 0.5) { if (!st.ok) return d.end(false, "Boksga kirish mashqi bajarilmadi"); this.done = true; }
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
      if (d.ctl.sigR && cv > sq0) st.sig = true;                      // YHQ 45-band: burilishdan oldin ishora
      if (!st.chk && cu < -RW / 2 - 0.5) { st.chk = true; if (!st.sig) d.err("45-band: o'ngga burilishdan oldin o'ng burilish chirog'ini yoqmadingiz"); }
    } });
    P = fe;
  }
  // chapga burilish (janubga)
  { const f = P, R = 8; ann(f, -R, 0, R - RW / 2, R + RW / 2, 0, Math.PI / 2);
    const arc = []; for (let i = 1; i <= 8; i++) { const a = i / 8 * Math.PI / 2; arc.push([-R + R * Math.cos(a), R * Math.sin(a)]); } pts(f, arc);
    P = adv(f, -R, R, -Math.PI / 2); M({ id: "bend", hide: true, name: "Yo'l", fe: P }); }
  road(8);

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
  road(6);

  // 8. Orqaga harakatlanib parallel to'xtash ("B": cho'ntak uzunligi 1,8÷2,2·D, chuqurligi ≥ V+1) — 18-band
  { const f = P, Lp = 2.0 * D, Dp = V + 1, a = 3, Lt = a + Lp + D + 4, edge = RW / 2 + Dp, ctrlD = 0.4 * K;
    rect(f, -RW / 2, RW / 2, 0, Lt, 4); rect(f, RW / 2, edge, a, a + Lp, 4);
    paint(f, c => { D_.dashV(c, RW / 2, a, a + Lp, 0.15, YEL, 0.25); D_.bar(c, edge - ctrlD - 0.1, a, edge - ctrlD, a + Lp, WHT); });
    sign(f, edge + 0.7, a, ["5.15"]);
    const parking = grp(f);
    for (const [carSpec, station] of [[CARS.gentra, a - CARS.gentra.len / 2 - 0.45],
                                     [CARS.cobalt, a + Lp + CARS.cobalt.len / 2 + 0.45]]) {
      const pad = new THREE.Mesh(new THREE.PlaneGeometry(Dp - 0.2, carSpec.len + 0.6), mat(0x5b6065));
      pad.rotation.x = -Math.PI / 2;
      pad.position.set(edge - Dp / 2, 0.012, -station);
      parking.add(pad);
      const parked = carMesh(carSpec, parkedModels[carSpec.model]);
      parked.position.set(edge - Dp / 2, 0, -station);
      parking.add(parked);
    }
    pts(f, [[0, Lt]]);
    P = adv(f, 0, Lt);
    M({ id: "park", name: "Orqaga harakatlanib parallel to'xtash (parkovka)", fe: P, f, a, Lp, edge, ctrlD, tick(d) {
      const st = this.st, cs = d.corners().map(([x, z]) => W2L(f, x, z)), dh = angDiff(d.car.h, f.h);
      const inside = cs.every(([u, v]) => u > RW / 2 && u < edge && v > a && v < a + Lp);
      // YHQ 45-band: to'xtash joyiga kirishdan (to'xtashdan) oldin o'ng, chiqishdan (harakatni boshlashdan) oldin chap ishora
      if (d.ctl.sigR) st.sigIn = true;
      if (!st.chkIn && cs.some(([u, v]) => u > RW / 2 + 0.2 && v > a && v < a + Lp)) { st.chkIn = true; if (!st.sigIn) d.err("45-band: to'xtash joyiga kirishdan oldin o'ng burilish chirog'ini yoqmadingiz"); }
      if (st.ok && d.ctl.sigL) st.sigOut = true;
      if (st.ok && !st.chkOut && cs.every(([u]) => u < RW / 2)) { st.chkOut = true; if (!st.sigOut) d.err("45-band: to'xtash joyidan chiqishdan oldin chap burilish chirog'ini yoqmadingiz"); }
      if (!st.ok && inside && Math.abs(d.car.v) < 0.05 && Math.abs(dh) < 0.12) {
        const gap = edge - Math.max(...cs.map(c => c[0]));
        if (gap <= ctrlD) { st.ok = true; d.say("✅ Parkovka bajarildi. Endi yo'lga chiqib, davom eting"); }
        else if (!st.hint) { st.hint = true; d.say("Mashinani bordyurga yaqinroq (nazorat chizig'idan o'tib) qo'ying"); }
      }
      if (!st.ok && !st.miss && W2L(f, d.car.x, d.car.z)[1] > Lt - 1) { st.miss = true; d.err("Parkovka mashqi bajarilmadi"); }
    } });
  }
  road(4);

  // 9. Tartibga solinmagan temir yo'l kesishmasi — 20-band (1.12 chizig'i kesishmadan ≥ 2,0 m oldin; 1.2, 1.3.1, 2.5 belgilari)
  { const f = P, sl = 6, r1 = sl + 0.4 + 2.5, gauge = 1.52;
    rect(f, -RW / 2, RW / 2, 0, 16);
    paint(f, c => { D_.bar(c, -RW / 2, sl, RW / 2, sl + 0.4, WHT); D_.bar(c, -RW / 2 - 1, r1 - 0.8, RW / 2 + 1, r1 + gauge + 0.8, "#6d6a63"); });
    const g = grp(f), steel = mat(0x8d8d8d), wood = mat(0x5d4037);
    for (const rv of [r1, r1 + gauge]) box(g, RW + 8, 0.12, 0.08, 0, 0.06, -rv, steel);
    for (let u = -RW / 2 - 4; u <= RW / 2 + 4; u += 0.6) box(g, 0.25, 0.05, gauge + 1.0, u, 0.025, -(r1 + gauge / 2), wood);
    sign(f, RW / 2 + 0.8, 0.5, ["1.2"]); sign(f, RW / 2 + 0.8, sl + 0.4, ["1.3.1", "2.5"]);
    pts(f, [[0, sl - 0.3]], { stopFront: sl - 0.3, hold: 1.2 }); pts(f, [[0, 16]]); P = adv(f, 0, 16);
    exitAt(M({ id: "rail", name: "Temir yo'l kesishmasi (tartibga solinmagan)", f, sl, tick(d) {
      const st = this.st, fv = W2L(f, ...d.front())[1];
      if (!st.ok && Math.abs(d.car.v) < 0.05 && fv <= sl && fv >= sl - 3) { st.ok = true; d.say("✅ To'xtadingiz. Poyezd yo'qligiga ishonch hosil qilib, o'ting"); }
      if (!st.ok && !st.miss && fv > sl + 0.05) { st.miss = true; d.err("2.5 \"STOP\" belgisi: to'xtash chizig'i oldida to'xtamadingiz"); }
    } }), P); }
  road(4);

  // 10. Tezlashish bo'lagi — 21-band (buyruqda "4.6", amaldagi YHQ 1-ilovasida "Eng kam tezlik" — 4.7: "20", 3.24 "40", oxirida 3.24 "20"; kamida 40 m)
  { const f = P, z0 = 2, z1 = 42;
    rect(f, -RW / 2, RW / 2, 0, 50);
    sign(f, RW / 2 + 0.8, z0, ["4.7-20", "3.24-40"]); sign(f, RW / 2 + 0.8, z1, ["3.24-20"]);
    pts(f, [[0, z0 + 1]], {}); pts(f, [[0, z1 - 14]], { spd: 8.5 }); pts(f, [[0, 50]], { spd: 5 });
    P = adv(f, 0, 50);
    exitAt(M({ id: "accel", name: "Tezlashish bo'lagi", fast(d) { const fv = W2L(f, ...d.front())[1]; return fv > z0 && fv < z1; }, tick(d) {
      const st = this.st, fv = W2L(f, ...d.front())[1], kmh = Math.abs(d.car.v) * KMH;
      if (fv > z0 && fv < z1) { st.max = Math.max(st.max || 0, kmh); if (kmh > 40.5 && !st.over) { st.over = true; d.err("3.24: tezlik 40 km/soatdan oshdi"); } }
      if (fv >= z1 && !st.end) { st.end = true;
        if ((st.max || 0) < 20) d.err("4.7: eng kam tezlikka (20 km/soat) erishmadingiz");
        else if (kmh > 20.5) d.err("3.24: belgigacha 20 km/soatgacha sekinlashmadingiz"); else d.say("✅ Tezlashish bo'lagi bajarildi"); }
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
      if (st.trig && !st.react && d.brakeV > 0.3) st.react = true;
      if (st.trig && !st.react && !st.late && d.t - st.t0 > 1.0) { st.late = true; d.err("Avariya signalida kech tormoz berdingiz (1 soniyadan ko'p)"); }
      if (st.trig && !st.ok && Math.abs(d.car.v) < 0.05) { st.ok = true; lampM.emissiveIntensity = 0.05; d.say("✅ To'xtadingiz. Finishga boring"); }
      d.alarmOn = st.trig && !st.ok;
    } }), P); }
  road(4);

  // 12. Harakatni yakunlash (FINISH) — 23-band (finish maydoni kamida 10 m, keyin to'xtab turish joyi)
  { const f = P, fl = 2, fz = fl + 0.4 + 10;
    rect(f, -RW / 2, RW / 2, 0, fz + 5); rect(f, RW / 2, RW / 2 + 3, fz + 0.5, fz + 5);
    paint(f, c => { D_.bar(c, -RW / 2, fl, RW / 2, fl + 0.4, WHT); D_.dashU(c, -RW / 2, RW / 2, fz, 0.15, YEL); D_.text(c, "FINISH", -RW / 2 - 1.9, fl + 1.2, 0.8, WHT, -Math.PI / 2);
      D_.text(c, "P", RW / 2 + 1.5, fz + 2.7, 1.6, WHT); });
    pts(f, [[0, fl + 0.4 + D / 2 + 3]], { stopCenter: fl + 0.4 + D / 2 + 3 });
    M({ id: "finish", name: "Harakatni yakunlash (FINISH)", f, fl, custom: true, tick(d) {
      const st = this.st, rv = Math.min(...d.rearCorners().map(([x, z]) => W2L(f, x, z)[1])), fv = W2L(f, ...d.front())[1];
      if (rv > fl + 0.4 && Math.abs(d.car.v) < 0.05) return d.end(true);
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
  // Interpolate a coarse field once into the course map. Surface wear stays
  // anchored to the track as the camera moves, including in light mode.
  const cell = 32, cols = Math.ceil(cw / cell) + 1;
  const patches = Float32Array.from({ length: cols * (Math.ceil(ch / cell) + 1) }, () => rnd() - 0.5);
  for (let i = 0; i < N; i++) {
    const x = i % cw, y = Math.floor(i / cw);
    const corner = Math.floor(y / cell) * cols + Math.floor(x / cell);
    const u = (x % cell) / cell, v = (y % cell) / cell;
    const mix = THREE.MathUtils.lerp;
    const patch = mix(mix(patches[corner], patches[corner+1], u),
      mix(patches[corner+cols], patches[corner+cols+1], u), v);
    let r, g, b; const n = (rnd() - 0.5) * 10;
    if (road01[i]) {
      if (dIn[i] <= 1.5) [r, g, b] = zone[i] ? [242, 194, 0] : [245, 245, 245];      // 1.4 (sariq) yoki 1.1 (oq) chiziq
      else {
        const shoulder = Math.max(0, 1 - dIn[i] / 9) * 9;
        const edgeDistance = dIn[i] / PX;
        const wheelWear = Math.max(0, 1 - Math.abs(edgeDistance - 0.85) / 0.38)
          + Math.max(0, 1 - Math.abs(edgeDistance - 2.35) / 0.38);
        r = 77 + shoulder + n + patch * 15 - wheelWear * 5; g = r + 1; b = r + 3;
      }
    } else if (dOut[i] <= 1.5) [r, g, b] = [96 + n, 100 + n, 104 + n];                // chiziqdan bordyurgacha 0,1 m
    else if (dOut[i] <= 4.5) { const x = i % cw, y = (i / cw) | 0, s = ((x + y) / 10 | 0) % 2; [r, g, b] = s ? [235, 235, 235] : [40, 40, 40]; }  // bordyur
    else {
      const mottling = patch * 27;
      r = 96 + n + mottling; g = 116 + n + mottling; b = 64 + n + patch * 12;
    }
    px[i * 4] = r; px[i * 4 + 1] = g; px[i * 4 + 2] = b; px[i * 4 + 3] = 255;
  }
  tc.putImageData(img, 0, 0);
  for (const p of paints) { setT(tc, p.f); p.fn(tc); }
  tc.setTransform(1, 0, 0, 1, 0, 0);
  const texture = new THREE.CanvasTexture(tex); texture.anisotropy = 8; texture.colorSpace = THREE.SRGBColorSpace;
  // Repeat fine aggregate in metre space so close camera views retain detail.
  const grainCanvas = document.createElement("canvas");
  grainCanvas.width = grainCanvas.height = 128;
  const grainContext = grainCanvas.getContext("2d");
  const grain = grainContext.createImageData(128, 128);
  for (let i = 0; i < grain.data.length; i += 4) {
    const value = 90 + Math.floor(rnd() * 100);
    grain.data.set([value, value, value, 255], i);
  }
  grainContext.putImageData(grain, 0, 0);
  const aggregate = new THREE.CanvasTexture(grainCanvas);
  aggregate.wrapS = aggregate.wrapT = THREE.RepeatWrapping;
  aggregate.repeat.set(cw / PX, ch / PX);
  aggregate.anisotropy = 4;
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(cw / PX, ch / PX),
    new THREE.MeshStandardMaterial({ map: texture, bumpMap: aggregate, bumpScale: 0.012, roughness: 0.96 }));
  ground.rotation.x = -Math.PI / 2; ground.position.set(X0 + cw / PX / 2, 0.005, Z0 + ch / PX / 2); root.add(ground);
  const drivable = (x, z) => { const i = Math.floor((x - X0) * PX), j = Math.floor((z - Z0) * PX); return i >= 0 && j >= 0 && i < cw && j < ch && road01[j * cw + i] === 1; };
  const nearRoad = (x, z, r) => { for (let a = -r; a <= r; a += 2) for (let b = -r; b <= r; b += 2) if (drivable(x + a, z + b)) return true; return false; };
  // daraxtlar
  const maxTrees = 94;
  const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.12,0.19,2.5,8),mat(0x655143),maxTrees);
  // Shade the underside of each leaf cluster and break up its silhouette.
  const canopy = new THREE.IcosahedronGeometry(1, 2);
  const vertices = canopy.attributes.position, shades = [];
  for (let i = 0; i < vertices.count; i++) {
    const x = vertices.getX(i), y = vertices.getY(i), z = vertices.getZ(i);
    const radius = 1 + 0.11 * Math.sin(7*x + 4*z) * Math.cos(5*y - 3*z);
    vertices.setXYZ(i, x*radius, y*radius, z*radius);
    const light = 0.71 + 0.18*y + 0.09*Math.sin(9*z + 5*x);
    shades.push(light, light, light*0.93);
  }
  canopy.computeVertexNormals();
  canopy.setAttribute("color", new THREE.Float32BufferAttribute(shades, 3));
  const crowns = new THREE.InstancedMesh(canopy, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }), maxTrees * 3);
  const pose = new THREE.Object3D(), foliage = new THREE.Color();
  // Keep the foliage clear of crossing equipment, signs and exercise props.
  const keepClear = root.children.filter(item => item !== ground)
    .map(item => new THREE.Box3().setFromObject(item).expandByScalar(3.5));
  const planted = [];
  let trees = 0;
  for (let i = 0; i < 1800 && trees < maxTrees; i++) {
    // Reserve the first pass for grass within the driving course's bounds.
    const inset = i < 600 && trees < 24 ? 14 : 7.5;
    const x = X0 + inset + rnd() * (cw / PX - 2 * inset);
    const z = Z0 + inset + rnd() * (ch / PX - 2 * inset);
    const cell = Math.floor((z - Z0) * PX) * cw + Math.floor((x - X0) * PX);
    if (dOut[cell] < 6 * PX || (x > 3 && x < 30 && z > -26 && z < 10)) continue;
    if (keepClear.some(b => x >= b.min.x && x <= b.max.x && z >= b.min.z && z <= b.max.z)) continue;
    if (planted.some(p => (p.x-x)**2 + (p.z-z)**2 < 25)) continue;
    planted.push({ x, z });
    const size = 0.78 + rnd() * 0.84;
    pose.position.set(x,1.25*size,z); pose.rotation.set(0,0,0); pose.scale.setScalar(size);
    pose.updateMatrix(); trunks.setMatrixAt(trees,pose.matrix);
    for (let j = 0; j < 3; j++) {
      const angle = (j * 2.1 + i) % (2*Math.PI);
      pose.position.set(x+Math.cos(angle)*0.54*size,(3.0+0.34*j)*size,z+Math.sin(angle)*0.54*size);
      pose.rotation.set(0,angle,0.12*Math.sin(i)); pose.scale.set(1.25*size,1.45*size,1.13*size);
      pose.updateMatrix(); crowns.setMatrixAt(3*trees+j,pose.matrix);
      foliage.setHSL(0.22 + rnd()*0.035,0.34,0.135 + 0.024*j);
      crowns.setColorAt(3*trees+j,foliage);
    }
    trees++;
  }
  trunks.count = trees; crowns.count = trees * 3; root.add(trunks,crowns);
  // 3D bordyurlar: chiziqdan 0,15–0,45 m nariroqda, oq-qora bo'laklar
  // Masofa xaritasidagi kontur bo‘ylab uzluksiz beton bordyur.
  const curbVertices = [], curbColors = [], curbIndices = [];
  const curbColor = new THREE.Color(), step = 2, level = 3;
  for (let y = 0; y < ch - step; y += step) for (let x = 0; x < cw - step; x += step) {
    const i = y * cw + x, top = dOut[i], right = dOut[i + step];
    const bottom = dOut[i + step * cw], corner = dOut[i + step * cw + step];
    if (Math.min(top, right, bottom, corner) > level || Math.max(top, right, bottom, corner) <= level) continue;
    const points = [];
    const edge = (a, b, ax, ay, bx, by) => {
      if ((a > level) === (b > level)) return;
      const t = (level - a) / (b - a);
      points.push([X0 + (x + ax + (bx - ax) * t) / PX, Z0 + (y + ay + (by - ay) * t) / PX]);
    };
    edge(top, right, 0, 0, step, 0); edge(right, corner, step, 0, step, step);
    edge(corner, bottom, step, step, 0, step); edge(bottom, top, 0, step, 0, 0);
    for (let k = 0; k + 1 < points.length; k += 2) {
      const [a, b] = [points[k], points[k + 1]], dx = b[0] - a[0], dz = b[1] - a[1];
      const length = Math.hypot(dx, dz); if (length < 0.001) continue;
      const nx = -dz / length * 0.135, nz = dx / length * 0.135;
      const base = curbVertices.length / 3;
      curbColor.set(((Math.floor((x + y) / PX)) & 1) ? 0xdddcd4 : 0x414449);
      for (const [px, pz] of [a,b]) {
        for (const [offset, h] of [[-1,0],[-1,0.125],[-0.82,0.15],[0.82,0.15],[1,0.125],[1,0]]) {
          curbVertices.push(px + nx * offset, h, pz + nz * offset);
          curbColors.push(curbColor.r, curbColor.g, curbColor.b);
        }
      }
      for (let j = 0; j < 5; j++) curbIndices.push(base+j,base+j+1,base+j+6,base+j+1,base+j+7,base+j+6);
    }
  }
  const curbGeometry = new THREE.BufferGeometry();
  curbGeometry.setAttribute("position", new THREE.Float32BufferAttribute(curbVertices,3));
  curbGeometry.setAttribute("color", new THREE.Float32BufferAttribute(curbColors,3));
  curbGeometry.setIndex(curbIndices); curbGeometry.computeVertexNormals();
  root.add(new THREE.Mesh(curbGeometry,new THREE.MeshStandardMaterial({ vertexColors:true, roughness:0.93, side:THREE.DoubleSide })));
  // avtodrom panjarasi — balandligi 2,0 m (talablarning 9-bandi)
  { const fc = document.createElement("canvas"); fc.width = fc.height = 64; const g = fc.getContext("2d");
    g.strokeStyle = "#9aa4a8"; g.lineWidth = 1.6; for (let k = -64; k < 128; k += 16) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k + 64, 64); g.moveTo(k + 64, 0); g.lineTo(k, 64); g.stroke(); }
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
      box(root, 0.14, 6, 0.14, ox, 3, oz, pm); const arm = box(root, 0.08, 0.08, 1.4, ox + dz / L * 0.6, 5.95, oz - dx / L * 0.6, pm); arm.rotation.y = Math.atan2(dz, -dx);
      const lamp = box(root, 0.5, 0.12, 0.25, ox + dz / L * 1.2, 5.88, oz - dx / L * 1.2, lm); lamp.rotation.y = arm.rotation.y; } }
  // soyalar
  root.traverse(o => { if (o.isMesh && o !== ground) { o.castShadow = true; o.receiveShadow = true; } });
  ground.receiveShadow = true;
  const height = (x, z) => { for (const r of ramps) { const [u, v] = W2L(r.f, x, z); if (Math.abs(u) <= r.hw && v > r.v0 && v < r.v3) return r.hAt(v); } return 0; };
  return { root, mods, lights, advancePedestrian, path, drivable, two, height, W, RW, start: { x: 0, z: D / 2 + 0.6, h: 0 }, bounds: { X0, Z0, w: cw / PX, h: ch / PX } };
}

function makeContactShadow(spec) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext("2d");
  const shade = ctx.createRadialGradient(64, 64, 12, 64, 64, 64);
  shade.addColorStop(0, "rgba(0,0,0,0.55)");
  shade.addColorStop(0.65, "rgba(0,0,0,0.38)");
  shade.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = shade; ctx.fillRect(0, 0, 128, 128);
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(spec.wid * 1.26, spec.len * 1.16),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true,
      depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.024;
  return mesh;
}

function buildWorld(scene) {
  // osmon (fizik modeldagi quyosh nuri tarqalishi)
  const sky = new Sky(); sky.scale.setScalar(900); scene.add(sky);
  const sunDir = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(55), THREE.MathUtils.degToRad(110));
  Object.assign(sky.material.uniforms, {}); sky.material.uniforms.sunPosition.value.copy(sunDir);
  sky.material.uniforms.turbidity.value = 2.4; sky.material.uniforms.rayleigh.value = 1.6;
  sky.material.uniforms.mieCoefficient.value = 0.004; sky.material.uniforms.mieDirectionalG.value = 0.8;
  scene.fog = new THREE.Fog(0xa8c6da, 130, 350);
  scene.add(new THREE.HemisphereLight(0xdfefff, 0x48523d, 0.65));
  const sun = new THREE.DirectionalLight(0xfff4e0, 1.8); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -28, right: 28, top: 28, bottom: -28, near: 1, far: 120 });
  sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.03; sun.userData.dir = sunDir; scene.add(sun, sun.target);
  // o't (shovqinli tekstura)
  const gc = document.createElement("canvas"); gc.width = gc.height = 256; const g = gc.getContext("2d");
  g.fillStyle = "#5f9a45"; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 9000; i++) { const v = Math.random(); g.fillStyle = v < 0.5 ? "rgba(40,90,30,0.35)" : v < 0.85 ? "rgba(120,170,80,0.3)" : "rgba(150,140,80,0.25)"; g.fillRect(Math.random() * 256, Math.random() * 256, 2, 2); }
  const gt = new THREE.CanvasTexture(gc); gt.wrapS = gt.wrapT = THREE.RepeatWrapping; gt.repeat.set(220, 220); gt.colorSpace = THREE.SRGBColorSpace; gt.anisotropy = 8;
  const grass = new THREE.Mesh(new THREE.PlaneGeometry(1200, 1200), new THREE.MeshStandardMaterial({ map: gt, roughness: 1 }));
  grass.renderOrder = -2; grass.material.depthWrite = false;
  grass.rotation.x = -Math.PI / 2; grass.position.y = -0.01; grass.receiveShadow = true; scene.add(grass);
  // o'quv binosi va bayroq (yo'llardan sharqda)
  const bld = new THREE.Group(); bld.position.set(22, 0, -12); scene.add(bld);
  const wall = new THREE.Mesh(new THREE.BoxGeometry(9, 7, 20), new THREE.MeshStandardMaterial({ color: 0xf1ede4 })); wall.position.y = 3.5; bld.add(wall);
  const roofB = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.5, 20.6), new THREE.MeshStandardMaterial({ color: 0x2e6fbd })); roofB.position.y = 7.2; bld.add(roofB);
  const glass = new THREE.MeshStandardMaterial({ color: 0x5d88a8, roughness: 0.15, metalness: 0.4 });
  for (let fl = 0; fl < 2; fl++) for (let k = 0; k < 6; k++) { const w = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.4, 2), glass); w.position.set(-4.52, 1.8 + fl * 3, -7.5 + k * 3); bld.add(w); }
  bld.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 9), new THREE.MeshStandardMaterial({ color: 0xcfd8dc })); pole.position.set(12, 4.5, 4); pole.castShadow = true; scene.add(pole);
  [0x1eb4e6, 0xffffff, 0x1eb53a].forEach((c, i) => { const f = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.4, 0.02), new THREE.MeshStandardMaterial({ color: c, side: THREE.DoubleSide }));
    f.position.set(12.95, 8.6 - i * 0.42, 4); scene.add(f); });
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
  silence() { if (this.ctx) { this.eng.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05); this.horn(false); } },
};

// ---------- O'YIN ----------
const ui = id => document.getElementById(id);
const haptic = (kind, v) => { const h = window.Telegram?.WebApp?.HapticFeedback; if (!h) return; kind === "impact" ? h.impactOccurred(v) : kind === "sel" ? h.selectionChanged() : h.notificationOccurred(v); };
const WHEEL_MAX = 540;      // rul g'ildiragi: chapga/o'ngga 1,5 aylanish (≈ 14:1 uzatish)
const Drive = {
  keys: {}, run: false, camMode: 1, mirrorsOn: false, cabinSideMirrorsOn: true, carId: "cobalt",
  ctl: { wheel: 0, touch: false, gas: 0, brake: 0, gear: "P", sigL: false, sigR: false, hazard: false, horn: false, belt: false },
  init() {
    if (this.hudCam) return;
    this.renderer?.dispose();
    const cv = ui("cv");
    const r = this.renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true });
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 0.72;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(60, 1, 0.05, 1200);
    this.world = buildWorld(this.scene);
    // Bake daylight once for paint, chrome and glass across all camera angles.
    const environment = new THREE.Scene();
    const sky = this.scene.children.find(child => child instanceof Sky);
    environment.add(sky.clone());
    // A shaded ground hemisphere gives side windows and chrome a horizon.
    const horizon = new THREE.Mesh(new THREE.CircleGeometry(850, 48),
      new THREE.MeshBasicMaterial({ color: 0x636556 }));
    horizon.rotation.x = -Math.PI / 2;
    horizon.position.y = -1.5;
    environment.add(horizon);
    const probe = new THREE.PMREMGenerator(r);
    this.scene.environment = probe.fromScene(environment, 0, 0.1, 1600).texture;
    this.scene.environmentIntensity = 0.30;
    probe.dispose();
    horizon.geometry.dispose(); horizon.material.dispose();
    this.lowBeams = [-1, 1].map(side => {
      const light = new THREE.SpotLight(0xffefd5, 32, 30, 0.43, 0.65, 1.4);
      this.scene.add(light, light.target);
      return { side, light };
    });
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
    const hudSize = new ResizeObserver(() => this.resize());
    hudSize.observe(ui("game"));
    ui("game").querySelectorAll(".gtop, .gstatus").forEach(panel => hudSize.observe(panel));
    addEventListener("resize", () => { this.resize(); this.checkOrient(); });
  },
  // yuklanish ekrani: og'ir qurilishdan oldin ko'rsatiladi, birinchi kadrlar chizilgach yo'qoladi
  loading(p) { const el = ui("gLoad"); if (!el) return; if (p === false) return el.classList.remove("on");
    el.classList.add("on"); ui("gLoadBar").style.width = Math.round(p * 100) + "%"; ui("gLoadTxt").textContent = Math.round(p * 100) + "%"; },
  // faqat gorizontal rejim: tik holatda o'girish so'raladi va harakat to'xtatib turiladi
  checkOrient() {
    if (ui("game").style.display !== "block") return;
    const tik = innerHeight > innerWidth, el = ui("gRot"); if (!el) return;
    el.classList.toggle("on", tik && ui("game").style.display === "block");
    if (tik && this.run) this.pause();
    ui("resumeDrive").disabled = tik;
    ui("pauseHint").textContent = tik ? "Davom etish uchun telefonni yotiq holatga o‘giring." : "Vaqt va ball saqlandi.";

  },
  leaveDisplay() {
    ui("game").style.display = "none";
    ui("gRot").classList.remove("on");
    const tw = window.Telegram?.WebApp;
    if (tw?.isOrientationLocked) tw.unlockOrientation?.();
    if (this.fullscreenRequested) {
      this.fullscreenRequested = false;
      tw?.exitFullscreen?.();
    }
  },
  async start(carId) {
    if (this.starting || this.run) return;
    this.starting = true;
    try {
      await this.startSession(carId);
    } catch (error) {
      console.error("Avtodrom", error);
      this.run = false;
      this.closePause();
      this.loading(false);
      this.leaveDisplay();
      window.carSelect();
      const message = document.createElement("p");
      message.setAttribute("role", "alert");
      message.textContent = "3D avtodrom ochilmadi. Yengil grafikani tanlab qayta urinib ko‘ring.";
      ui("app").prepend(message);
    } finally {
      this.starting = false;
    }
  },
  async startSession(carId) {
    if (carId) this.carId = carId;
    const tw = window.Telegram?.WebApp;
    if (tw?.isVersionAtLeast?.("8.0") && !tw.isFullscreen) {
      try { tw.requestFullscreen(); this.fullscreenRequested = true; } catch {}
    }
    ui("game").style.display = "block"; this.loading(0.05); this.checkOrient();
    const tick = () => new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)));
    await tick();
    this.init();
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, this.opts.light ? 1 : 2));
    this.renderer.shadowMap.enabled = !this.opts.light;
    Sound.init(); this.loading(0.3); await tick();
    this.resize();
    let carSource;
    { const spec = CARS[this.carId], need = ["police", spec.model].filter(Boolean); let done = 0;
      await Promise.all(need.map(n => loadModel(n).catch(() => null).then(src => { if (n === spec.model) carSource = src; this.loading(0.3 + 0.4 * (++done / need.length)); }))); }
    await tick();
    const spec = CARS[this.carId];
    removeSessionObject(this.scene, this.course?.root);
    const parkedModels = Object.fromEntries(await Promise.all(["gentra", "cobalt"].map(async name =>
      [name, await loadModel(name).catch(() => null)])));
    this.course = makeCourse(spec, parkedModels); this.scene.add(this.course.root);
    removeSessionObject(this.scene, this.carObj);
    this.nativeCabin = Boolean(carSource && spec.model === "cobalt");
    this.carObj = carMesh(spec, carSource); this.cameraReady = false; this.scene.add(this.carObj); this.spec = spec;
    this.carObj.traverse(o => { if (o.isMesh) o.castShadow = true; });
    this.carObj.add(makeContactShadow(spec));
    // kabinadan ko'rinadigan kapot
    removeSessionObject(this.scene, this.hood);
    this.hood = null;
    if (spec.type !== "van") {
      // kapot: oldinga torayib, pastga egilgan sirt (haydovchi o'rnidan ko'rinadigan qismi)
      const hl = spec.len / 2 - 0.6, w0 = spec.wid - 0.2, w1 = spec.wid - 0.5, g = new THREE.BufferGeometry();
      const v = [-w0 / 2, 0, -0.6, w0 / 2, 0, -0.6, w1 / 2, -0.1, -0.6 - hl, -w1 / 2, -0.1, -0.6 - hl];
      g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3)); g.setIndex([0, 2, 1, 0, 3, 2]); g.computeVertexNormals();
      this.hood = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: spec.color, roughness: 0.3, metalness: 0.55, side: THREE.DoubleSide }));
      this.scene.add(this.hood);
    }
    // alohida mashq: oldingi mashq tugagan joydan boshlanadi
    const C = this.course, o = this.opts || {}; let s0 = C.start, mi = 0; this.target = null;
    if (o.only) { const k = C.mods.findIndex(m => m.id === o.only);
      if (k >= 0) { this.target = k; mi = k > 1 && C.mods[k - 1].hide ? k - 1 : k;
        const prev = C.mods[mi - 1]; if (prev && prev.fe) s0 = { ...adv(prev.fe, 0, spec.len / 2 + 0.6), h: prev.fe.h }; } }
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
    Object.assign(this, { t: 0, pen: 0, mi: 0, log: [], edge: false, edgeT: 0, speeding: false, alarmOn: false, prevFv: null, result: null, keys: {}, blink: 0, frame: 0, beltErr: false, chime: 0, score: 100 });
    this.mi = mi; this.track = []; this.trackT = 0; this.syncScore(); this.buildMap();
    if (this.target !== null && mi > 0) { this.ctl.belt = true; const mk = MOD_LIST.findIndex(([id]) => id === C.mods[this.target].id), cm = C.mods[mi];
      this.say(`Mashq: ${C.mods[this.target].name}. ${o.instr ? TIPS[cm.id] || "" : "Uzatmani D ga qo'yib, boshlang."}`, 8,
        [mk === 0 ? "START" : `M${mk + 1}`, o.instr ? (cm.msg || (TIPS[cm.id] ? `T:${cm.id}` : null)) : null]); }
    else this.say(`1-mashq: ${this.course.mods[0].name}. Kamarni taqing, tormozni bosib uzatmani D ga qo'ying, chap burilish chirog'ini yoqing. Tezlik — 20 km/soatgacha`, 8, ["START"]);
    this.syncUI(); this.loading(0.9);
    this.run = true; this.last = performance.now(); const gen = this.gen = (this.gen || 0) + 1;
    this.checkOrient();
    if (document.hidden) this.pause();
    if (!this.paused) requestAnimationFrame(t => this.loop(t, gen));
    await tick(); await tick(); this.loading(false);
  },
  resize() {
    if (!this.hudCam || ui("game").style.display !== "block") return;
    const G = ui("game"), w = G.clientWidth || innerWidth, h = G.clientHeight || innerHeight;
    this.renderer.setSize(w, h, false); ui("cv").style.width = w + "px"; ui("cv").style.height = h + "px";
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    Object.assign(this.hudCam, { left: 0, right: w, top: h, bottom: 0 }); this.hudCam.updateProjectionMatrix();
    this.layoutMirrors(G, w, h);
  },
  layoutMirrors(game, w, h) {
    const leftTop = game.querySelector(".gtop.gl"), rightTop = game.querySelector(".gtop.gr");
    const status = game.querySelector(".gstatus");
    const statusBottom = status.offsetTop + status.offsetHeight;
    const gutter = leftTop.offsetLeft;
    const place = (m, left, top, width, height) => {
      const x = left + width / 2, y = h - top - height / 2;
      m.glass.position.set(x, y, 0); m.glass.scale.set(width, height, 1);
      m.frame.position.set(x, y, -0.1); m.frame.scale.set(width + 4, height + 4, 1);
    };
    // Markaziy ko'zgu yuqori panellar orasiga, yon ko'zgular boshqaruvlar orasiga sig'adi.
    const rearLeft = leftTop.offsetLeft + leftTop.offsetWidth + 6;
    const rearRight = rightTop.offsetLeft - 6;
    const rearWidth = Math.max(0, Math.min(w * 0.22, 184, h * 0.55, rearRight - rearLeft));
    const rearHeight = rearWidth / 3.2;
    const rearX = Math.max(rearLeft, Math.min((w - rearWidth) / 2, rearRight - rearWidth));
    place(this.mirrors[0], rearX, leftTop.offsetTop + 2, rearWidth, rearHeight);
    const side = (mirror, panelBottom, controls, right) => {
      const top = panelBottom + 5, bottom = controls.offsetTop - 5;
      const height = Math.max(0, Math.min(w * 0.11 / 1.6, 62, bottom - top));
      const width = height * 1.6;
      const y = Math.max(top, Math.min(h * 0.34, bottom - height));
      place(mirror, right ? w - gutter - width : gutter, y, width, height);
    };
    side(this.mirrors[1], statusBottom, game.querySelector(".drive-left"), false);
    const rightTopBottom = rightTop.offsetTop + rightTop.offsetHeight;
    side(this.mirrors[2], rightTopBottom, game.querySelector(".drive-right"), true);
    game.style.setProperty("--top-bottom", Math.max(leftTop.offsetTop + leftTop.offsetHeight, rightTopBottom) + "px");
    game.style.setProperty("--status-right", status.offsetLeft + status.offsetWidth + "px");
    game.style.setProperty("--mirror-bottom", (this.camMode === 0 ? leftTop.offsetTop + rearHeight + 4 : 0) + "px");
  },
  // Kamera: orqadan → kabina → tepadan → old-yon tomondan.
  toggleLamps() { this.lampsOn = !this.lampsOn; this.syncUI(); },
  toggleCam() { this.cameraReady = false; this.camMode = { 1: 0, 0: 2, 2: 3, 3: 1 }[this.camMode]; this.syncUI(); this.resize(); },
  toggleMirrors() {
    if (this.camMode === 0) this.cabinSideMirrorsOn = !this.cabinSideMirrorsOn;
    else this.mirrorsOn = !this.mirrorsOn;
    haptic("sel");
    this.syncUI();
  },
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
    if (m.width !== w || m.height !== h) { m.width = w; m.height = h; }
    const { cv, S } = this.mapImg, B = this.course.bounds, c = this.car, span = 100, k = w / span;
    g.fillStyle = "#2e5434"; g.fillRect(0, 0, w, h);
    const sx = (c.x - B.X0) * S - span * S / 2, sy = (c.z - B.Z0) * S - span * S / 2 * h / w;
    g.imageSmoothingEnabled = true; g.drawImage(cv, sx, sy, span * S, span * S * h / w, 0, 0, w, h);
    const [fx, fz] = this.fwd(); g.save(); g.translate(w / 2, h / 2); g.rotate(Math.atan2(fz, fx) + Math.PI / 2);
    const a = Math.max(2.4 * k, 3 * r), b = a / 2;
    g.fillStyle = "#38bdf8"; g.strokeStyle = "#fff"; g.lineWidth = 1.5 * r;
    g.beginPath(); g.roundRect(-b, -a, 2 * b, 2 * a, b * 0.6); g.fill(); g.stroke();
    g.fillStyle = "#fff"; g.beginPath(); g.moveTo(0, -a - 3 * r); g.lineTo(-b * 0.7, -a + b); g.lineTo(b * 0.7, -a + b); g.closePath(); g.fill(); g.restore();
  },
  toggleSound() { const on = Sound.toggle(); ui("bSnd").innerHTML = window.ic(on ? "volume-2" : "volume-x"); window.Voice?.set(on); },
  setGear(g) {
    const c = this.ctl; if (!this.run || g === c.gear) return;
    if (Math.abs(this.car.v) > 0.3) return this.say("Uzatmani almashtirishdan oldin to'liq to'xtang");
    if (c.brake < 0.2 && !this.keys.brake && !this.keys.spaceBrake) return this.say("Uzatmani almashtirish uchun tormoz pedalini bosib turing");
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
    if (!c.belt && Math.abs(this.car.v) > 0.3 && !this.beltErr) { this.beltErr = true; this.err("9-band: harakat vaqtida xavfsizlik kamarini yechdingiz"); }
    this.syncUI();
  },
  syncUI() {
    const c = this.ctl;
    document.querySelectorAll("#gearbox button").forEach(b => b.classList.toggle("on", b.dataset.g === c.gear));
    ui("bSigL")?.classList.toggle("on", c.sigL); ui("bSigR")?.classList.toggle("on", c.sigR); ui("bHaz")?.classList.toggle("on", c.hazard);
    ui("bLamps").setAttribute("aria-pressed", String(!!this.lampsOn));
    const sideMirrors = this.camMode === 0 ? this.cabinSideMirrorsOn : this.mirrorsOn;
    ui("bMir").classList.toggle("on", sideMirrors);
    ui("bMir").setAttribute("aria-pressed", String(sideMirrors));
    ui("bBelt")?.classList.toggle("on", c.belt); if (ui("bBelt")) ui("bBelt").title = c.belt ? "Kamar taqilgan" : "Kamarni taqing";
    if (ui("gearInd")) ui("gearInd").textContent = c.gear;
  },
  say(t, sec = 4, voice) { const m = ui("hMsg"); m.textContent = t; m.style.display = "block"; this.msgT = sec; window.Voice?.say(voice || t); },
  err(why) {
    const p = penalty(why); this.pen += 1; this.score -= p; this.log.push({ why, p, x: this.car.x, z: this.car.z });
    this.say(`⚠️ ${why} (−${p} ball)`, 5, ["Xato.", why, `Minus ${p} ball.`]);
    haptic("note", "warning"); this.syncScore();
    if (this.score < PASS_SCORE) this.end(false, `Ball ${PASS_SCORE} dan kam bo'lib qoldi`);
  },
  syncScore() { const h = ui("hPen"); if (h) { h.textContent = `Ball: ${this.score}`; h.style.color = this.score >= 90 ? "#7dff9c" : this.score >= PASS_SCORE ? "#ffd54f" : "#ff6b6b"; } },
  releaseInputs() {
    this.keys = {};
    Object.assign(this.ctl, { wheel: 0, touch: false, gas: 0, brake: 0, horn: false });
    window.dispatchEvent(new Event("drive-input-reset"));
  },
  pause() {
    if (!this.run || this.paused) return;
    this.paused = true;
    this.gen++;
    this.releaseInputs();
    Sound.silence();
    window.Voice?.stop();
    ui("drivePause").showModal();
  },
  resume() {
    if (!this.run || !this.paused || document.hidden || innerHeight > innerWidth) return;
    this.closePause();
    this.last = performance.now();
    const gen = this.gen;
    requestAnimationFrame(t => this.loop(t, gen));
  },
  closePause() {
    this.paused = false;
    if (ui("drivePause").open) ui("drivePause").close();
  },
  loop(now, gen) {
    if (!this.run || this.paused || gen !== this.gen) return;
    const dt = Math.min(0.05, (now - this.last) / 1000); this.last = now;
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
    const gasV = Math.max(ctl.gas, k.accelerator || k.gas || k.reverse ? 1 : 0), brakeV = Math.max(ctl.brake, k.brake || k.spaceBrake ? 1 : 0);
    if (k.left || k.right) ctl.wheel += (k.right ? 1 : -1) * 900 * dt;
    else if (!ctl.touch) ctl.wheel -= Math.sign(ctl.wheel) * Math.min(Math.abs(ctl.wheel), Math.min(1, Math.abs(c.v) / 4) * 300 * dt);   // harakatda rul o'zi qaytadi
    ctl.wheel = Math.max(-WHEEL_MAX, Math.min(WHEEL_MAX, ctl.wheel));
    c.steer = ctl.wheel / WHEEL_MAX * STEER;
    // povorotnik: burilishdan keyin rul qaytganda o'zi o'chadi (46-band)
    // (haqiqiy mashinadagidek: faqat o'sha tomonga burilib, rul qaytgandagina o'chadi)
    if ((ctl.sigL && ctl.wheel < -200) || (ctl.sigR && ctl.wheel > 200)) ctl.cancel = true;
    if (ctl.cancel && Math.abs(ctl.wheel) < 40) { ctl.sigL = ctl.sigR = false; ctl.cancel = false; this.syncUI(); }
    // --- fizika: avtomat uzatma, tormoz, qiyalik ---
    const [fx, fz] = this.fwd();
    const hF = C.height(c.x + fx * s.wb / 2, c.z + fz * s.wb / 2), hR = C.height(c.x - fx * s.wb / 2, c.z - fz * s.wb / 2);
    const slope = Math.atan2(hF - hR, s.wb);                 // >0 — tepaga qarab turibdi
    const dir = ctl.gear === "D" ? 1 : ctl.gear === "R" ? -1 : 0;
    let a = 0;
    if (dir) {
      const vd = c.v * dir, vmax = dir > 0 ? 14 : 4;
      if (gasV > 0.02) a += dir * s.acc * gasV * Math.max(0, 1 - vd / vmax) * (vd < 0 ? 1.5 : 1);
      else if (brakeV < 0.05) a += vd < (dir > 0 ? 1.4 : 1.1) ? dir * 0.9 : -dir * 0.5;   // "sudralish" va dvigatel bilan tormozlash
    }
    c.v += a * dt;
    if (brakeV > 0) c.v -= Math.sign(c.v) * Math.min(Math.abs(c.v), 8 * brakeV * dt);
    c.v -= Math.sign(c.v) * Math.min(Math.abs(c.v), 0.25 * dt);                       // dumalash qarshiligi
    const hold = ctl.gear === "P" || (brakeV > 0.3 && gasV < 0.05 && Math.abs(c.v) < 0.15);
    if (hold) c.v = 0; else c.v -= 9.8 * Math.sin(slope) * dt * 0.75;                  // qiyalikda orqaga ketish
    // velosiped modeli: orqa o'q yon tomonga sirpanmaydi, mashina orqa o'q atrofida buriladi
    const rx = c.x - fx * s.wb / 2 + fx * c.v * dt, rz = c.z - fz * s.wb / 2 + fz * c.v * dt;
    c.h += (c.v / s.wb) * Math.tan(c.steer) * dt;
    c.x = rx + Math.sin(c.h) * s.wb / 2; c.z = rz - Math.cos(c.h) * s.wb / 2;
    c.y = (hF + hR) / 2; c.pitch = slope;
    this.gasV = gasV; this.brakeV = brakeV;
    // ovoz: dvigatel aylanishlari (avtomat qutining 3 pog'onasi)
    const av = Math.abs(c.v), steps = [0, 4.5, 9, 14], gi = Math.min(2, steps.findIndex((x, i) => av < steps[i + 1]) < 0 ? 2 : steps.findIndex((x, i) => av < steps[i + 1]));
    const rpm = dir ? 800 + (av - steps[gi]) / (steps[gi + 1] - steps[gi]) * 2400 + gasV * 600 : 800 + gasV * 3200;
    Sound.engine(rpm, gasV);
    this.blink += dt; const on = (this.blink % 0.8) < 0.4;
    if ((ctl.sigL || ctl.sigR || ctl.hazard) && on !== this.blinkOn) Sound.click(on); this.blinkOn = on;
    // yo'ldan chiqish va chegara chizig'ini bosish
    if (!C.drivable(c.x, c.z)) return this.end(false, "Mashina avtodrom yo'lidan chiqib ketdi");
    if (this.corners().some(([x, z]) => !C.drivable(x, z))) {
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
      const fv = W2L(L.f, fxp, fzp)[1], pv = this.prevFv?.get(L) ?? fv; (this.prevFv ||= new Map()).set(L, fv);
      const p = L.phase(this.t);
      if (p === "red" && ((pv < L.stopS && fv >= L.stopS) || (pv > L.stopN && fv <= L.stopN))) this.err("Svetoforning qizil ishorasida to'xtash chizig'idan o'tdingiz");
      if (!this.run) return;
    }
    // mashqlar
    const m = C.mods[this.mi], kmh = Math.abs(c.v) * KMH;
    if (kmh < 18) this.speeding = false;
    else if (kmh > 20.5 && !(m.fast && m.fast(this)) && !this.speeding) { this.speeding = true; this.err("Avtodromda tezlik 20 km/soatdan oshmasligi kerak (3.24 belgisi)"); if (!this.run) return; }
    C.advancePedestrian(dt);
    m.tick?.(this, dt); if (!this.run) return;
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
    const native = this.carObj.nativeLamps;
    if (native) {
      native.left.value = bL ? 3 : 0; native.right.value = bR ? 3 : 0;
    } else {
      const lamps = this.carObj.indicators;
      lamps.L.emissiveIntensity = bL ? 3 : 0;
      lamps.R.emissiveIntensity = bR ? 3 : 0;
      if (this.carObj.importedLamps) { lamps.L.visible = bL; lamps.R.visible = bR; }
    }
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
    o.wheels.forEach(w => { if (w.front) w.rotation.y = -Math.atan2(s.wb * Math.sin(c.steer), s.wb * Math.cos(c.steer) - w.position.x * Math.sin(c.steer)); w.children.forEach(m => m.rotation.x -= c.v * dt / (w.radius || 0.31)); });
    if (o.nativeLamps) {
      o.nativeLamps.head.value = this.lampsOn ? 2.5 : 0;
      o.nativeLamps.brake.value = this.brakeV > 0.1 ? 1.4 : 0;
    } else {
      o.brake.emissiveIntensity = this.brakeV > 0.1 ? 1.4 : 0.05;
      o.head.emissiveIntensity = this.lampsOn ? 2.5 : 0.08;
    }
    if (this.hood) { this.hood.position.set(c.x, c.y + 0.86, c.z); this.hood.rotation.set(0, 0, 0); this.hood.rotateY(-c.h); this.hood.rotateX(c.pitch || 0); }
    const [fx, fz] = this.fwd(), rx = -fz, rz = fx, cam = this.camera, P = (f, rr, up) => new THREE.Vector3(c.x + fx * f + rx * rr, c.y + up, c.z + fz * f + rz * rr);
    if (o.importedLamps) { o.head.visible = !!this.lampsOn; o.brake.visible = this.brakeV > 0.1; }
    for (const { side, light } of this.lowBeams) {
      light.visible = !!this.lampsOn;
      if (!light.visible) continue;
      const height = 0.65 + s.len / 2 * Math.sin(c.pitch || 0);
      light.position.copy(P(s.len / 2, side * s.wid * 0.33, height));
      light.target.position.copy(P(s.len / 2 + 12, side * 0.95, height + 12 * Math.sin(c.pitch || 0) - 0.6));
    }
    const eyeH = s.type === "van" ? 1.42 : s.type === "hatch" ? 1.2 : 1.14;
    let tp, look;
    if (this.camMode === 0) { tp = P(-0.25, -0.36, eyeH); look = P(12, -0.36, eyeH - 0.62); cam.fov = 60; }          // haydovchi o'rni (chap tomonda)
    else if (this.camMode === 1) { tp = P(-7, 0, 3.2); look = P(4, 0, 0.8); cam.fov = 60; }
    else if (this.camMode === 3) { tp = P(s.len / 2 + 4.1, -2.2, 1.65); look = P(0, 0, 0.75); cam.fov = 46; }
    else { tp = new THREE.Vector3(c.x, c.y + 22, c.z + 0.01); look = new THREE.Vector3(c.x, 0, c.z); cam.fov = 60; }
    cam.updateProjectionMatrix();
    if (!this.cameraReady || this.camMode === 0 || this.camMode === 2) cam.position.copy(tp); else cam.position.lerp(tp, Math.min(1, dt * 5));
    this.cameraReady = true;
    cam.lookAt(look);
    // quyosh soyasi mashina atrofida
    const sun = this.world.sun; sun.target.position.set(c.x, 0, c.z); sun.position.copy(sun.target.position).addScaledVector(sun.userData.dir, 60);
    const cabin = this.camMode === 0;
    o.visible = !cabin || this.nativeCabin; if (this.hood) this.hood.visible = cabin && !this.nativeCabin;
    r.autoClear = true; r.render(this.scene, cam);
    const sides = cabin ? this.cabinSideMirrorsOn : this.mirrorsOn;
    for (const m of this.mirrors) {
      m.frame.visible = m.glass.visible = (m.id === "rear" ? cabin : sides) && m.glass.scale.x > 0;
    }
    if (!cabin && !sides) return;
    const mirrorInterval = this.opts.light ? 4 : 2;
    if ((this.frame = (this.frame + 1) % mirrorInterval) === 0) {
      const sideY = eyeH - 0.15, conf = {
        rear: [P(0.1, 0, eyeH + 0.1), P(-30, 0, eyeH - 0.6), false],
        left: [P(0.55, -(s.wid / 2 + 0.1), sideY), P(-30, -(s.wid / 2 + 5), sideY - 0.9), true],
        right: [P(0.55, s.wid / 2 + 0.1, sideY), P(-30, s.wid / 2 + 5, sideY - 0.9), true] };
      for (const m of this.mirrors) { if (!m.glass.visible) continue; const [pos, lk, showCar] = conf[m.id]; m.cam.position.copy(pos); m.cam.lookAt(lk);
        o.visible = showCar; if (this.hood) this.hood.visible = false;
        r.setRenderTarget(m.rt); r.render(this.scene, m.cam); }
      r.setRenderTarget(null); o.visible = !cabin || this.nativeCabin; if (this.hood) this.hood.visible = cabin && !this.nativeCabin;
    }
    r.autoClear = false; r.clearDepth(); r.render(this.hud, this.hudCam); r.autoClear = true;
  },
  async end(passed, reason) {
    if (!this.run) return; this.run = false; this.closePause(); this.releaseInputs(); Sound.silence();
    this.leaveDisplay();
    if (passed && this.score < PASS_SCORE) { passed = false; reason = `Ball ${PASS_SCORE} dan kam`; }
    const practice = this.target !== null;
    const time = Math.round(this.t); this.result = { passed, reason, time, pen: this.pen, score: this.score, log: [...this.log], track: this.track, practice,
      modName: practice ? this.course.mods[this.target].name : "" };
    window.Mist?.addDrive(this.log.map(x => x.why));
    window.Voice?.say([practice ? (passed ? "MOK" : "MFAIL") : passed ? "PASS" : "FAIL"]);
    window.showDriveResult?.(passed, reason, time, this.score, this.log, PASS_SCORE);
    if (passed && !practice && window.api) { try { window.setMe(await window.api("/api/result", { kind: "drive", passed: true, time })); } catch (e) {} }
  },
  stop() { this.run = false; this.closePause(); this.releaseInputs(); Sound.silence(); window.Voice?.stop(); this.leaveDisplay(); window.home(); },
};
Drive.opts = { only: null, instr: false };
window.Drive = Drive; window.MOD_LIST = MOD_LIST;
window.CARS = CARS;

document.addEventListener("visibilitychange", () => { if (document.hidden) Drive.pause(); });
window.addEventListener("blur", () => Drive.pause());
