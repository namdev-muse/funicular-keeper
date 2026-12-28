// The Funicular Keeper v0.4.0 — Three.js shell over the pure
// sim in physics.js. Alpine dawn: pine slope, snow ridge, red
// and cream cabins on one cable, ticket-stub UI. Discrete taps
// only (clicks / key taps); no oracle — the ticket shows
// weights, daylight and par, never a suggested line.
import * as THREE from 'three';
import {
  VERSION, LEVELS, createState, applyAction, cabinPos,
  cabinWeights, effectiveWeights, gustDue, turnsToGust,
  isIced, rankFor,
} from './physics.js?v=0.4.0';

const $ = (id) => document.getElementById(id);
const ROMAN = ['I','II','III','IV','V','VI','VII','VIII','IX','X','XI','XII'];
const params = new URLSearchParams(location.search);
const unlockAll = params.get('unlock') === '1';

// ---------- persistence ----------
const store = {
  get(k, d) { try { const v = localStorage.getItem('funicular-' + k);
    return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('funicular-' + k, JSON.stringify(v)); } catch {} },
};
let progress = store.get('progress', { cleared: 0, ranks: {} });
let settings = { sound: true, volume: 70, shake: false, flash: false,
  ...store.get('settings', {}) };

// ---------- audio (Web Audio, all synthesized) ----------
let actx = null;
function audio() {
  if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)();
  if (actx.state === 'suspended') actx.resume();
  return actx;
}
function tone(freq, dur, type = 'sine', gain = 0.16, slide = 0) {
  if (!settings.sound) return;
  try {
    const ctx = audio(), t = ctx.currentTime;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
    g.gain.setValueAtTime(gain * settings.volume / 100, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + dur);
  } catch {}
}
const sfx = {
  click: () => tone(880, 0.06, 'triangle', 0.08),
  board: () => { tone(520, 0.12, 'triangle', 0.14); tone(780, 0.14, 'triangle', 0.1); },
  deliver: () => { tone(660, 0.16, 'sine', 0.16); setTimeout(() => tone(990, 0.22, 'sine', 0.16), 110); },
  bell: () => tone(1568, 0.5, 'sine', 0.12),
  haul: () => tone(140, 0.7, 'sawtooth', 0.05, 60),
  denied: () => tone(150, 0.22, 'square', 0.09, -50),
  slip: () => tone(900, 0.35, 'sawtooth', 0.07, -650),
  win: () => [523, 659, 784, 1046].forEach((f, i) =>
    setTimeout(() => tone(f, 0.4, 'triangle', 0.16), i * 140)),
  lose: () => [392, 330, 262].forEach((f, i) =>
    setTimeout(() => tone(f, 0.4, 'triangle', 0.14), i * 180)),
};

// ---------- renderer / scene ----------
const canvas = $('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xbcd6e8);
scene.fog = new THREE.Fog(0xc8dcec, 55, 130);
const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 300);
let trauma = 0;
function resize() {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();
canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); });
canvas.addEventListener('webglcontextrestored', () => resize());

scene.add(new THREE.HemisphereLight(0xd8ecff, 0x5d7263, 0.95));
const sun = new THREE.DirectionalLight(0xffe3b3, 2.1);
sun.position.set(-22, 30, 20); sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -34; sun.shadow.camera.right = 34;
sun.shadow.camera.top = 30; sun.shadow.camera.bottom = -18;
scene.add(sun);
const rim = new THREE.DirectionalLight(0xa8c8e8, 0.5);
rim.position.set(24, 14, -18); scene.add(rim);

// ---------- materials (one alpine palette) ----------
const M = {
  snow: new THREE.MeshStandardMaterial({ color: 0xf2f5f7, roughness: 0.95 }),
  slope: new THREE.MeshStandardMaterial({ color: 0xdfe9ee, roughness: 1 }),
  pine: new THREE.MeshStandardMaterial({ color: 0x2e5d43, roughness: 0.9 }),
  pineDark: new THREE.MeshStandardMaterial({ color: 0x1d3d2c, roughness: 0.9 }),
  trunk: new THREE.MeshStandardMaterial({ color: 0x5d4030, roughness: 1 }),
  rock: new THREE.MeshStandardMaterial({ color: 0x7d8894, roughness: 1, flatShading: true }),
  timber: new THREE.MeshStandardMaterial({ color: 0x8a6844, roughness: 0.95 }),
  timberDark: new THREE.MeshStandardMaterial({ color: 0x64472c, roughness: 0.95 }),
  red: new THREE.MeshStandardMaterial({ color: 0xb23a2e, roughness: 0.55 }),
  cream: new THREE.MeshStandardMaterial({ color: 0xfdf6e3, roughness: 0.6 }),
  brass: new THREE.MeshStandardMaterial({ color: 0xc49a3f, roughness: 0.35, metalness: 0.7 }),
  iron: new THREE.MeshStandardMaterial({ color: 0x3a4148, roughness: 0.5, metalness: 0.6 }),
  glass: new THREE.MeshStandardMaterial({ color: 0xffd98a, roughness: 0.2,
    emissive: 0xffb84d, emissiveIntensity: 0.55 }),
  cable: new THREE.MeshStandardMaterial({ color: 0xd8e4ea, roughness: 0.35, metalness: 0.4 }),
};
const box = (w, h, d, mat, x = 0, y = 0, z = 0) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; return m;
};
const cyl = (r1, r2, h, mat, x = 0, y = 0, z = 0, seg = 14) => {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, seg), mat);
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; return m;
};
// deterministic scatter (visual only)
let seed = 7;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

function makePine(s = 1) {
  const g = new THREE.Group();
  g.add(cyl(0.09, 0.13, 0.8, M.trunk, 0, 0.4, 0));
  [[1.05, 1.7, 1.5], [0.8, 1.45, 2.5], [0.52, 1.2, 3.4]].forEach(([r, h, y], i) => {
    const c = new THREE.Mesh(new THREE.ConeGeometry(r, h, 9), i % 2 ? M.pine : M.pineDark);
    c.position.y = y; c.castShadow = true; g.add(c);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(r * 0.55, h * 0.4, 9), M.snow);
    cap.position.y = y + h * 0.32; g.add(cap);
  });
  g.scale.setScalar(s); return g;
}
function makeChalet(w = 3.4) {
  const g = new THREE.Group();
  g.add(box(w, 1.9, 2.6, M.timber, 0, 0.95, 0));
  const roof = box(w + 0.9, 0.18, 3.4, M.timberDark, 0, 2.45, 0);
  roof.rotation.z = 0.0; g.add(roof);
  const roofL = box(w + 0.9, 0.14, 2.1, M.snow, 0, 2.75, -0.8); roofL.rotation.x = 0.62; g.add(roofL);
  const roofR = box(w + 0.9, 0.14, 2.1, M.snow, 0, 2.75, 0.8); roofR.rotation.x = -0.62; g.add(roofR);
  g.add(box(0.7, 1.2, 0.08, M.timberDark, -w / 4, 0.6, 1.32));
  [-w / 3, w / 3].forEach((x) => g.add(box(0.55, 0.55, 0.08, M.glass, x, 1.25, 1.32)));
  g.add(box(0.4, 1.1, 0.4, M.rock, w / 3, 3.0, -0.5));
  return g;
}
function signTexture(text) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 128;
  const x = c.getContext('2d');
  x.fillStyle = '#f6ecd7'; x.fillRect(0, 0, 512, 128);
  x.strokeStyle = '#1d3d2c'; x.lineWidth = 10; x.strokeRect(8, 8, 496, 112);
  x.fillStyle = '#1d3d2c'; x.font = 'bold 54px Georgia, serif';
  x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(text.toUpperCase(), 256, 68);
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t;
}

// ---------- world (rebuilt per journey) ----------
let world = null, cabinA = null, cabinB = null, itemMeshes = new Map();
let windsock = null, brakeDrum = null, cableMesh = null, snowPts = null;
let brakeSpin = 0;
const SLOPE = { x0: -15, x1: 15, y0: 0, y1: 13 };
const stationXY = (level, i) => {
  const t = level.stations.length === 1 ? 0 : i / (level.stations.length - 1);
  return { x: SLOPE.x0 + (SLOPE.x1 - SLOPE.x0) * t,
           y: SLOPE.y0 + (SLOPE.y1 - SLOPE.y0) * t };
};
const TRACK_Z = { A: -1.25, B: 1.25 };

function makeCabin(bodyMat, trimMat) {
  const g = new THREE.Group();
  const body = box(2.5, 1.7, 2.0, bodyMat, 0, 1.25, 0); g.add(body);
  g.add(box(2.7, 0.22, 2.2, trimMat, 0, 0.32, 0));           // skirt
  g.add(box(2.56, 0.62, 2.06, M.glass, 0, 1.62, 0));          // window band
  g.add(box(0.1, 0.66, 2.08, bodyMat, 0, 1.62, 0));           // mullion
  const roof = new THREE.Mesh(new THREE.ConeGeometry(2.05, 0.85, 4), M.timberDark);
  roof.position.y = 2.52; roof.rotation.y = Math.PI / 4;
  roof.scale.set(1, 1, 0.78); roof.castShadow = true; g.add(roof);
  const snowCap = new THREE.Mesh(new THREE.ConeGeometry(1.5, 0.6, 4), M.snow);
  snowCap.position.y = 2.78; snowCap.rotation.y = Math.PI / 4;
  snowCap.scale.set(1, 1, 0.78); g.add(snowCap);
  g.add(cyl(0.07, 0.07, 1.0, M.iron, 0, 3.2, 0));             // cable arm
  const wheel = cyl(0.34, 0.34, 0.14, M.brass, 0, 3.72, 0);
  wheel.rotation.x = Math.PI / 2; g.add(wheel); g.userData.wheel = wheel;
  [[-0.85, -0.8], [0.85, -0.8], [-0.85, 0.8], [0.85, 0.8]].forEach(([x, z]) => {
    const w = cyl(0.3, 0.3, 0.14, M.iron, x, 0.3, z);
    w.rotation.x = Math.PI / 2; g.add(w);
  });
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), M.glass);
  lamp.position.set(1.35, 1.5, 0); g.add(lamp);
  g.add(box(0.7, 0.5, 0.06, M.cream, 0, 0.85, 1.03));         // number plate
  return g;
}
function makeItemMesh(def) {
  const g = new THREE.Group();
  if (def.kind === 'passenger') {
    const coat = new THREE.MeshStandardMaterial({
      color: [0x2e5d43, 0x7d4a8c, 0x31456e, 0xb2762e, 0x8c2b4a, 0x3d6e6e][def.id.length % 6],
      roughness: 0.9 });
    const body = cyl(0.2, 0.3, 0.85, coat, 0, 0.45, 0); g.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.21, 12, 10),
      new THREE.MeshStandardMaterial({ color: 0xe8b48c, roughness: 0.8 }));
    head.position.y = 1.08; head.castShadow = true; g.add(head);
    g.add(cyl(0.3, 0.32, 0.07, M.timberDark, 0, 1.26, 0));   // hat brim
    g.add(cyl(0.19, 0.19, 0.24, M.timberDark, 0, 1.4, 0));   // hat crown
    g.add(box(0.34, 0.42, 0.16, M.timber, 0.34, 0.24, 0));   // suitcase
  } else {
    const s = 0.55 + def.weight * 0.14;
    g.add(box(s, s, s, M.timber, 0, s / 2, 0));
    g.add(box(s + 0.04, 0.1, s + 0.04, M.timberDark, 0, s * 0.5, 0));
    g.add(box(0.1, s + 0.04, s + 0.04, M.timberDark, 0, s / 2, 0));
    g.add(box(s * 0.7, 0.08, s * 0.7, M.snow, 0, s + 0.03, 0));
  }
  return g;
}

function buildWorld(level) {
  if (world) { scene.remove(world); }
  world = new THREE.Group(); scene.add(world);
  itemMeshes = new Map(); seed = 100 + level.n * 37;
  const N = level.stations.length;
  const ang = Math.atan2(SLOPE.y1 - SLOPE.y0, SLOPE.x1 - SLOPE.x0);
  const len = Math.hypot(SLOPE.x1 - SLOPE.x0, SLOPE.y1 - SLOPE.y0);

  // slope + valley floor + ridge
  const slope = box(len + 26, 1.2, 26, M.slope, 0, 0, -4);
  slope.position.set(0, (SLOPE.y0 + SLOPE.y1) / 2 - 1.1, -8);
  slope.rotation.z = ang; slope.castShadow = false; world.add(slope);
  const floor = box(90, 1, 60, M.snow, 0, -1.6, 6); floor.castShadow = false; world.add(floor);
  for (let i = 0; i < 7; i++) { // background peaks
    const h = 15 + rnd() * 13;
    const peak = new THREE.Mesh(new THREE.ConeGeometry(9 + rnd() * 6, h, 6), M.rock);
    peak.position.set(-42 + i * 14 + rnd() * 5, h / 2 - 2, -30 - rnd() * 12);
    world.add(peak);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(4.2, h * 0.38, 6), M.snow);
    cap.position.set(peak.position.x, h - 2 - h * 0.19, peak.position.z); world.add(cap);
  }
  // pines on the slope, clear of the track
  for (let i = 0; i < 58; i++) {
    const t = rnd(), x = -24 + t * 48;
    const y = SLOPE.y0 + (SLOPE.y1 - SLOPE.y0) * ((x - SLOPE.x0) / (SLOPE.x1 - SLOPE.x0));
    const z = (rnd() < 0.85 ? -1 : 1) * (5.5 + rnd() * 11);
    if (x < SLOPE.x0 - 4 && z > 0) continue;
    const pine = makePine((z > 0 ? 0.45 : 0.65) + rnd() * 0.55);
    pine.position.set(x, y - 0.4 + (z < 0 ? 0.6 : -0.2), z);
    pine.rotation.y = rnd() * Math.PI; world.add(pine);
  }
  // track: two rails pairs + sleepers + cable
  for (const z of [TRACK_Z.A, TRACK_Z.B]) {
    for (const dz of [-0.55, 0.55]) {
      const rail = box(len + 3, 0.12, 0.12, M.iron, 0, 0, z + dz);
      rail.position.set(0, (SLOPE.y0 + SLOPE.y1) / 2 + 0.18, z + dz);
      rail.rotation.z = ang; world.add(rail);
    }
  }
  for (let i = 0; i <= 44; i++) {
    const t = i / 44, x = SLOPE.x0 - 1 + t * (len * Math.cos(ang) + 2);
    const y = SLOPE.y0 - 1 * Math.tan(ang) + t * (len * Math.sin(ang) + 2 * Math.tan(ang));
    const sl = box(0.42, 0.12, 4.6, M.timberDark, x, y + 0.05, 0);
    sl.rotation.z = ang; world.add(sl);
  }
  const cablePts = [];
  for (const z of [TRACK_Z.A, TRACK_Z.B]) {
    cablePts.push(new THREE.Vector3(SLOPE.x0 - 1.5, SLOPE.y0 + 3.75, z),
      new THREE.Vector3(SLOPE.x1 + 1.5, SLOPE.y1 + 3.75, z));
  }
  cableMesh = new THREE.LineSegments(
    new THREE.BufferGeometry().setFromPoints(cablePts),
    new THREE.LineBasicMaterial({ color: 0xe8f2f8 })); // pale = ice tell
  world.add(cableMesh);
  // stations: platform, sign, lamp, shelter at termini
  level.stations.forEach((name, i) => {
    const { x, y } = stationXY(level, i);
    const g = new THREE.Group(); g.position.set(x, y, 0);
    g.add(box(4.6, 0.35, 6.4, M.timber, 0, -0.05, 0));
    g.add(box(4.6, 0.1, 6.4, M.snow, 0, 0.16, 0));
    const sign = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.65, 0.1),
      new THREE.MeshStandardMaterial({ map: signTexture(name), roughness: 0.8 }));
    sign.position.set(0, 2.5, 3.1); sign.castShadow = true; g.add(sign);
    g.add(cyl(0.06, 0.06, 2.5, M.timberDark, -1.1, 1.25, 3.1));
    g.add(cyl(0.06, 0.06, 2.5, M.timberDark, 1.1, 1.25, 3.1));
    g.add(cyl(0.05, 0.05, 2.3, M.iron, 2.0, 1.15, -3.0));
    const lampBall = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 10), M.glass);
    lampBall.position.set(2.0, 2.45, -3.0); g.add(lampBall);
    if (i === 0 || i === N - 1) {
      const ch = makeChalet(i === 0 ? 4.2 : 3.6);
      ch.position.set(i === 0 ? -3.4 : 3.2, 0.1, -4.6); g.add(ch);
    } else {
      g.add(box(2.2, 0.14, 1.6, M.timberDark, 0, 2.15, -3.2));
      g.add(cyl(0.06, 0.06, 2.1, M.timberDark, -0.95, 1.05, -3.2));
      g.add(cyl(0.06, 0.06, 2.1, M.timberDark, 0.95, 1.05, -3.2));
      g.add(box(1.8, 0.1, 0.45, M.timber, 0, 0.65, -3.2));
    }
    world.add(g);
  });
  // depth-system tells (drawn, sealed): windsock + brake drum at summit
  const top = stationXY(level, N - 1);
  windsock = new THREE.Group(); windsock.position.set(top.x + 2.6, top.y, 3.4);
  windsock.add(cyl(0.05, 0.05, 3.4, M.iron, 0, 1.7, 0));
  const sock = new THREE.Group();
  const sockCone = new THREE.Mesh(new THREE.ConeGeometry(0.34, 1.5, 10), M.red);
  sockCone.castShadow = true; sock.add(sockCone);
  const sockBand = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.55, 10), M.cream);
  sockBand.position.y = 0.28; sock.add(sockBand);
  sock.rotation.z = Math.PI / 2.25; sock.position.set(0.72, 3.3, 0);
  windsock.add(sock); windsock.userData.sock = sock;
  world.add(windsock);
  brakeDrum = new THREE.Group(); brakeDrum.position.set(top.x + 1.8, top.y + 1.1, -3.2);
  const drum = cyl(0.85, 0.85, 0.7, M.iron.clone(), 0, 0, 0, 20); brakeDrum.userData.drum = drum; drum.rotation.x = Math.PI / 2;
  brakeDrum.add(drum);
  for (let i = 0; i < 6; i++) {
    const spoke = box(0.12, 1.9, 0.1, M.brass, 0, 0, 0.42);
    spoke.rotation.z = i * Math.PI / 3; brakeDrum.add(spoke);
  }
  brakeDrum.add(box(0.25, 1.4, 0.25, M.timberDark, -0.7, -0.9, 0));
  brakeDrum.add(box(0.25, 1.4, 0.25, M.timberDark, 0.7, -0.9, 0));
  world.add(brakeDrum);
  // village + clouds + snowfall
  [[-21, 6], [-24, -3], [-19, -8]].forEach(([x, z]) => {
    const ch = makeChalet(3 + rnd() * 1.4); ch.position.set(x, -1.1, z);
    ch.rotation.y = rnd() * 0.6 - 0.3; world.add(ch);
  });
  for (let i = 0; i < 9; i++) {
    const cl = new THREE.Group();
    for (let j = 0; j < 4; j++) {
      const s = new THREE.Mesh(new THREE.SphereGeometry(1.6 + rnd() * 1.6, 12, 9),
        new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, flatShading: true }));
      s.position.set(j * 1.9 - 2.8, rnd() * 0.7, rnd() * 1.2); s.scale.y = 0.55; cl.add(s);
    }
    cl.position.set(-38 + rnd() * 76, 21 + rnd() * 7, -24 - rnd() * 14);
    cl.userData.drift = 0.14 + rnd() * 0.2; world.add(cl);
    (world.userData.clouds ||= []).push(cl);
  }
  const snowGeo = new THREE.BufferGeometry();
  const pts = new Float32Array(700 * 3);
  for (let i = 0; i < 700; i++) {
    pts[i * 3] = -34 + rnd() * 68; pts[i * 3 + 1] = rnd() * 26; pts[i * 3 + 2] = -16 + rnd() * 30;
  }
  snowGeo.setAttribute('position', new THREE.BufferAttribute(pts, 3));
  snowPts = new THREE.Points(snowGeo, new THREE.PointsMaterial({
    color: 0xffffff, size: 0.14, transparent: true, opacity: 0.85 }));
  world.add(snowPts);
  // cabins + items
  cabinA = makeCabin(M.red, M.cream); cabinB = makeCabin(M.cream, M.red);
  cabinA.scale.setScalar(1.22); cabinB.scale.setScalar(1.22);
  world.add(cabinA, cabinB);
  for (const def of level.items) {
    const mesh = makeItemMesh(def); itemMeshes.set(def.id, mesh); world.add(mesh);
  }
}

// ---------- game state ----------
let mode = 'menu'; // menu | playing | paused | end
let level = LEVELS[0], state = createState(level);
let displayP = 0, animT = 0, endTimer = null;

function cabinXYZ(levelRef, pFloat, which) {
  const N = levelRef.stations.length;
  const idx = which === 'A' ? pFloat : (N - 1 - pFloat);
  const t = N === 1 ? 0 : idx / (N - 1);
  return { x: SLOPE.x0 + (SLOPE.x1 - SLOPE.x0) * t,
           y: SLOPE.y0 + (SLOPE.y1 - SLOPE.y0) * t + 0.22,
           z: TRACK_Z[which] };
}
function placeActors(time) {
  const a = cabinXYZ(level, displayP, 'A'), b = cabinXYZ(level, displayP, 'B');
  const bob = Math.sin(time * 1.7) * 0.03;
  cabinA.position.set(a.x, a.y + bob, a.z);
  cabinB.position.set(b.x, b.y - bob, b.z);
  const ang = Math.atan2(SLOPE.y1 - SLOPE.y0, SLOPE.x1 - SLOPE.x0);
  cabinA.rotation.z = cabinB.rotation.z = 0; // cabins ride level
  cabinA.userData.wheel.rotation.y = cabinB.userData.wheel.rotation.y = displayP * 2.4;
  // items: aboard follow cabin, waiting stand on platform, done gather at station
  const aboardCount = { A: 0, B: 0 }, waitCount = {};
  state.items.forEach((it, i) => {
    const mesh = itemMeshes.get(it.id); if (!mesh) return;
    const def = level.items[i];
    if (it.loc === 'A' || it.loc === 'B') {
      const c = it.loc === 'A' ? a : b, k = aboardCount[it.loc]++;
      mesh.position.set(c.x - 0.65 + (k % 3) * 0.65, c.y + 0.45, c.z + (k > 2 ? 0.4 : -0.1));
      mesh.scale.setScalar(0.82);
    } else {
      const st = it.loc === 'done' ? def.to : it.station;
      const { x, y } = stationXY(level, st);
      const k = (waitCount[st] = (waitCount[st] || 0) + 1) - 1;
      mesh.position.set(x - 1.5 + k * 0.85, y + 0.22, 2.55);
      mesh.scale.setScalar(1);
      mesh.rotation.y = Math.sin(time * 0.9 + i * 2.1) * 0.14;
    }
  });
  void ang;
}

// ---------- HUD ----------
function chipsHTML() {
  const r = level.rules;
  const chip = (on, label, cls = '') =>
    `<span class="chip ${on ? 'live ' + cls : 'sealed'}">${on ? label : '? ' + label}</span>`;
  let wind = 'the wind', windCls = '';
  if (r.wind) {
    const t = turnsToGust(level, state);
    wind = t === 0 ? 'wind — GUST this haul: upper cabin +2'
      : `wind — gust in ${t} turn${t === 1 ? '' : 's'}`;
    if (t === 0) windCls = 'urgent';
  }
  let ice = 'ice on the cable', iceCls = '';
  if (r.ice) {
    if (isIced(level, state)) { ice = 'ice — ICED: sand her (F) before hauling'; iceCls = 'urgent'; }
    else if (state.sanded) ice = 'ice — sanded, she will bite';
    else ice = `ice — ${state.idle}/3 idle turns`;
  }
  let brake = 'the hot brake', brakeCls = '';
  if (r.brake) {
    brake = state.heat >= 3 ? 'brake — GLOWING: cool a turn (load, unload or .)'
      : `brake — heat ${state.heat}/3`;
    if (state.heat >= 3) brakeCls = 'urgent';
  }
  return chip(r.wind, wind, windCls) + chip(r.ice, ice, iceCls) +
    chip(r.brake, brake, brakeCls);
}
function refreshHUD(message, denied = false) {
  $('journey-name').textContent = level.name;
  $('journey-sub').textContent = `${level.sub} · cabins hold ${level.capacity} · cable allows ±${level.balance}`;
  $('turn-count').textContent = `${state.turn} / ${level.limit}`;
  $('turn-sub').textContent = `daylight · par ${level.par}`;
  $('daylight-fill').style.width =
    Math.max(0, 100 * (1 - state.turn / level.limit)) + '%';
  const w = effectiveWeights(level, state), raw = cabinWeights(level, state);
  $('weight-a').textContent = w.A; $('weight-b').textContent = w.B;
  const diff = w.A - w.B;
  $('beam').style.transform = `rotate(${Math.max(-16, Math.min(16, diff * 5))}deg)`;
  const note = $('balance-note');
  const gustNote = w.gust
    ? ` · gust on ${w.gust === 'A' ? 'red' : 'cream'} (upper) +2` : '';
  if (Math.abs(diff) > level.balance) {
    note.textContent = `difference ${Math.abs(diff)} — cable holds${gustNote}`;
    note.classList.add('bad');
  } else if (gustNote) {
    note.textContent = `difference ${Math.abs(diff)} of ${level.balance} allowed${gustNote}`;
    note.classList.remove('bad');
  } else {
    note.textContent = diff === 0 ? 'even — haul away' :
      `difference ${Math.abs(diff)} of ${level.balance} allowed`;
    note.classList.remove('bad');
  }
  void raw;
  $('hint').textContent = level.hint;
  const pos = cabinPos(level, state);
  $('manifest').innerHTML = state.items.map((it, i) => {
    const def = level.items[i];
    const where = it.loc === 'done' ? 'delivered ✓'
      : it.loc === 'A' ? 'red cabin' : it.loc === 'B' ? 'cream cabin'
      : `at ${level.stations[it.station]}`;
    const cls = it.loc === 'done' ? 'done'
      : it.loc === 'A' ? 'aboard-red' : it.loc === 'B' ? 'aboard-cream' : '';
    const bothHere = it.loc === 'wait' && pos.A === it.station && pos.B === it.station;
    const choices = bothHere
      ? `<span class="cabin-choices">
           <button class="choice red" data-item="${def.id}" data-cabin="A">→ red</button>
           <button class="choice cream" data-item="${def.id}" data-cabin="B">→ cream</button>
         </span>` : '';
    return `<div class="manifest-line ${cls}">
      <button class="manifest-main" data-item="${def.id}"
        ${it.loc === 'done' ? 'disabled' : ''}>
      <span class="num">${i + 1}</span>
      <span class="who">${def.kind === 'passenger' ? '🧣' : '📦'} ${def.name}
        <span class="route">${level.stations[def.from]} → ${level.stations[def.to]}</span></span>
      <span class="pips" title="weight ${def.weight}">${'●'.repeat(def.weight)}</span>
      <span class="where">${where}</span></button>${choices}</div>`;
  }).join('');
  document.querySelectorAll('.manifest-main').forEach((el) =>
    el.addEventListener('click', () => toggleItem(el.dataset.item)));
  document.querySelectorAll('.cabin-choices .choice').forEach((el) =>
    el.addEventListener('click', () => toggleItem(el.dataset.item, el.dataset.cabin)));
  $('rule-chips').innerHTML = chipsHTML();
  const sandBtn = $('sand-btn');
  sandBtn.classList.toggle('urgent', isIced(level, state));
  sandBtn.querySelector('span').textContent =
    isIced(level, state) ? 'Sand her!' : 'Sand';
  if (message !== undefined) {
    const ro = $('readout');
    ro.textContent = message;
    ro.classList.toggle('denied', denied);
  }
  void pos;
}
function floater(text, bad = false) {
  const el = document.createElement('div');
  el.className = 'floater' + (bad ? ' bad' : '');
  el.textContent = text;
  el.style.left = (46 + Math.random() * 14) + '%';
  el.style.top = '34%';
  $('floaters').appendChild(el);
  setTimeout(() => el.remove(), 1600);
}
function banner(text) {
  const b = $('banner'); b.textContent = text; b.classList.remove('hidden');
  setTimeout(() => b.classList.add('hidden'), 1700);
}

// ---------- flow ----------
function show(id) {
  for (const o of ['menu', 'how', 'settings', 'pause', 'end'])
    $(o).classList.toggle('hidden', o !== id);
  $('hud').classList.toggle('hidden', !(mode === 'playing' || mode === 'paused'));
}
function buildCards() {
  $('journey-cards').innerHTML = Array.from({ length: 12 }, (_, i) => {
    const lv = LEVELS[i];
    const open = unlockAll || i <= progress.cleared;
    const rank = progress.ranks[i + 1];
    return `<button class="journey-card" data-level="${i + 1}" ${open && lv ? '' : 'disabled'}>
      <span class="rn">${ROMAN[i]}</span>
      <span class="nm">${lv ? lv.name : 'not yet punched'}</span>
      ${rank ? `<span class="seal">${rank}</span>` : ''}</button>`;
  }).join('');
  document.querySelectorAll('.journey-card').forEach((el) =>
    el.addEventListener('click', () => startLevel(+el.dataset.level)));
}
function toMenu() {
  mode = 'menu'; buildCards(); show('menu');
  level = LEVELS[Math.min(progress.cleared, LEVELS.length - 1)];
  state = createState(level); buildWorld(level); displayP = 0;
}
function startLevel(n) {
  level = LEVELS[n - 1]; if (!level) return;
  state = createState(level); buildWorld(level); displayP = 0;
  mode = 'playing'; show(null);
  refreshHUD('The cabins wait on your word, keeper. Click a manifest line to load.');
  sfx.bell();
}
function endJourney() {
  mode = 'end';
  const won = state.status === 'won';
  const rank = won ? rankFor(level, state.turn) : null;
  if (won) {
    progress.cleared = Math.max(progress.cleared, level.n);
    const prev = progress.ranks[level.n];
    if (!prev || rank < prev) progress.ranks[level.n] = rank;
    store.set('progress', progress);
    sfx.win(); banner('Every fare home!');
  } else { sfx.lose(); banner('The daylight is gone'); }
  $('rank-seal').textContent = won ? rank : '✕';
  $('end-title').textContent = won ? 'Every fare home' : 'The daylight ran out';
  $('end-text').textContent = won
    ? `${level.name} settled in ${state.turn} turns against a par of ${level.par} — rank ${rank}. The keeper punches the ticket and banks the stove.`
    : `${level.name} needed more daylight than ${level.limit} turns. The fares bed down at the halts; work the journey anew (R).`;
  $('next-btn').style.display = won && LEVELS[level.n] ? '' : 'none';
  show('end');
}
function act(action) {
  if (mode !== 'playing') return { ok: false };
  const r = applyAction(level, state, action);
  if (!r.ok) {
    refreshHUD(r.message, true); sfx.denied();
    if (!settings.shake) trauma = Math.min(1, trauma + 0.18);
    floater('the cable holds', true);
    return r;
  }
  state = r.state;
  if (action.type === 'dispatch') {
    sfx.bell(); sfx.haul();
    brakeSpin = action.dir === 'down' ? -5.5 : 5.5; // drum spokes turn with the haul
    if (!settings.shake) trauma = Math.min(1, trauma + 0.1);
  } else if (state.lastEvent === 'deliver') { sfx.deliver(); floater('delivered ✓'); }
  else if (state.lastEvent === 'slip') { sfx.slip(); floater('she slips — sand her (F)!', true); }
  else if (state.lastEvent === 'sand') { sfx.board(); floater('sanded — she will bite'); }
  else sfx.board();
  refreshHUD(r.message);
  if (state.status !== 'playing') {
    clearTimeout(endTimer);
    endTimer = setTimeout(endJourney, action.type === 'dispatch' ? 950 : 550);
  }
  return r;
}
function toggleItem(id, cabin) {
  const it = state.items.find((i) => i.id === id);
  if (!it || it.loc === 'done') return;
  act(it.loc === 'wait' ? { type: 'load', id, cabin } : { type: 'unload', id });
}

// ---------- wiring ----------
$('play-btn').addEventListener('click', () => {
  sfx.click();
  startLevel(Math.min(progress.cleared + 1, LEVELS.length));
});
$('how-btn').addEventListener('click', () => { sfx.click(); show('how'); });
$('settings-btn').addEventListener('click', () => { sfx.click(); show('settings'); });
document.querySelectorAll('.close-btn').forEach((b) =>
  b.addEventListener('click', () => { sfx.click(); show(mode === 'menu' ? 'menu' : null); }));
$('up-btn').addEventListener('click', () => act({ type: 'dispatch', dir: 'up' }));
$('down-btn').addEventListener('click', () => act({ type: 'dispatch', dir: 'down' }));
$('wait-btn').addEventListener('click', () => act({ type: 'wait' }));
$('sand-btn').addEventListener('click', () => act({ type: 'sand' }));
$('restart-btn').addEventListener('click', () => startLevel(level.n));
$('pause-btn').addEventListener('click', pauseGame);
$('mute-btn').addEventListener('click', toggleMute);
$('menu-btn').addEventListener('click', toMenu);
$('resume-btn').addEventListener('click', resumeGame);
$('pause-restart-btn').addEventListener('click', () => startLevel(level.n));
$('pause-menu-btn').addEventListener('click', toMenu);
$('next-btn').addEventListener('click', () => startLevel(level.n + 1));
$('end-retry-btn').addEventListener('click', () => startLevel(level.n));
$('end-menu-btn').addEventListener('click', toMenu);
function pauseGame() { if (mode === 'playing') { mode = 'paused'; show('pause'); } }
function resumeGame() { if (mode === 'paused') { mode = 'playing'; show(null); } }
function toggleMute() {
  settings.sound = !settings.sound; store.set('settings', settings);
  $('set-sound').checked = settings.sound;
  $('mute-btn').textContent = settings.sound ? 'Snd' : 'Mut';
}
for (const [id, key, parse] of [['set-sound', 'sound', (e) => e.checked],
    ['set-volume', 'volume', (e) => +e.value],
    ['set-shake', 'shake', (e) => e.checked],
    ['set-flash', 'flash', (e) => e.checked]]) {
  const el = $(id);
  if (el.type === 'checkbox') el.checked = !!settings[key]; else el.value = settings[key];
  el.addEventListener('change', () => {
    settings[key] = parse(el); store.set('settings', settings);
    if (key === 'sound') $('mute-btn').textContent = settings.sound ? 'Snd' : 'Mut';
  });
}
if (!settings.sound) $('mute-btn').textContent = 'Mut';

addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (k === 'm') { toggleMute(); return; }
  if (mode === 'paused') { if (k === 'p' || k === 'escape') resumeGame(); return; }
  if (mode !== 'playing') {
    if (k === 'escape' && mode === 'menu') show('menu');
    return;
  }
  if (k === 'e' || k === 'arrowup' || k === 'arrowright') act({ type: 'dispatch', dir: 'up' });
  else if (k === 'q' || k === 'arrowdown' || k === 'arrowleft') act({ type: 'dispatch', dir: 'down' });
  else if (k === '.') act({ type: 'wait' });
  else if (k === 'f') act({ type: 'sand' });
  else if (k === 'r') startLevel(level.n);
  else if (k === 'p') pauseGame();
  else if (k === 'escape') toMenu();
  else if (/^[1-9]$/.test(k) || /^Digit[1-9]$/.test(e.code)) {
    const digit = /^[1-9]$/.test(k) ? +k : +e.code.slice(5);
    const it = state.items[digit - 1];
    if (it) toggleItem(it.id, e.shiftKey ? 'B' : undefined);
  } else return;
  e.preventDefault();
});

// ---------- main loop ----------
const clock = new THREE.Clock();
function frame() {
  requestAnimationFrame(frame);
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;
  if (mode === 'menu') {
    const N = level.stations.length;
    displayP = (N - 1) / 2 + Math.sin(t * 0.22) * (N - 1) / 2.4;
  } else {
    const target = state.p;
    displayP += (target - displayP) * Math.min(1, dt * 2.6);
    if (Math.abs(target - displayP) < 0.002) displayP = target;
  }
  placeActors(t);
  if (windsock) { // sock streams harder as the gust beat nears
    const sock = windsock.userData.sock;
    const gustNear = level.rules.wind && mode === 'playing'
      ? (gustDue(level, state) ? 1 : turnsToGust(level, state) === 1 ? 0.55 : 0.2)
      : 0.2;
    sock.rotation.y = Math.sin(t * (1.3 + gustNear * 2.2)) * (0.4 + gustNear * 0.35);
    sock.rotation.z = Math.PI / 2.25 - gustNear * 0.22 +
      Math.sin(t * (2.7 + gustNear * 4)) * 0.09;
    sock.scale.set(1, 1 + gustNear * 0.25 + Math.sin(t * 3.9) * 0.07, 1);
  }
  if (cableMesh) { // cable pales as ice builds; sanded reads brass-warm
    const sheen = 0.82 + Math.sin(t * 1.8) * 0.18;
    if (level.rules.ice && mode === 'playing' && isIced(level, state))
      cableMesh.material.color.setRGB(0.92, 0.97, 1);
    else if (level.rules.ice && mode === 'playing' && state.sanded)
      cableMesh.material.color.setRGB(0.85, 0.72, 0.45);
    else cableMesh.material.color.setRGB(sheen, sheen * 0.98 + 0.02, 1);
  }
  if (brakeDrum?.userData.drum) { // drum glows with brake heat
    const heat = level.rules.brake && mode === 'playing' ? state.heat / 3 : 0;
    brakeDrum.userData.drum.material.emissive.setRGB(heat * 0.85, heat * 0.22, 0);
  }
  if (brakeDrum && brakeSpin) {
    brakeDrum.rotation.z += brakeSpin * dt;
    brakeSpin *= Math.max(0, 1 - dt * 1.6);
    if (Math.abs(brakeSpin) < 0.02) brakeSpin = 0;
  }
  if (snowPts) {
    snowPts.position.y = -(t * 0.55 % 4);
    snowPts.position.x = Math.sin(t * 0.24) * 1.2;
  }
  for (const cl of world?.userData.clouds || []) {
    cl.position.x += cl.userData.drift * dt;
    if (cl.position.x > 48) cl.position.x = -48;
  }
  trauma = Math.max(0, trauma - dt * 1.8);
  const sh = settings.shake ? 0 : trauma * trauma * 0.35;
  const aspect = innerWidth / innerHeight;
  const dist = aspect < 0.8 ? 54 : aspect < 1.3 ? 44 : 38;
  camera.position.set(Math.sin(t * 0.05) * 1.4 + (Math.random() - 0.5) * sh,
    11.5 + (Math.random() - 0.5) * sh, dist);
  camera.lookAt(1.6, 6.4, 0);
  renderer.render(scene, camera);
  animT = t; void animT;
}

// ---------- boot + test hook ----------
buildWorld(level); buildCards(); show('menu'); frame();
const startParam = parseInt(params.get('level') || '', 10);
if (startParam >= 1 && LEVELS[startParam - 1]) startLevel(startParam);
window.__funicular = {
  version: VERSION,
  state: () => ({ mode, level: level.n, turn: state.turn, p: state.p,
    status: state.status, heat: state.heat, idle: state.idle, sanded: state.sanded,
    items: state.items.map((i) => ({ ...i })),
    weights: cabinWeights(level, state) }),
  start: (n) => startLevel(n),
  act: (a) => act(a),
};
