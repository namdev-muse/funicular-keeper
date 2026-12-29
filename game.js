// The Funicular Keeper v0.5.0 — Three.js shell over the pure
// sim in physics.js. Alpine dawn: pine slope, snow ridge, red
// and cream cabins on one cable, ticket-stub UI. Discrete taps
// only (clicks / key taps); no oracle — the ticket shows
// weights, daylight and par, never a suggested line.
import * as THREE from 'three';
import {
  VERSION, LEVELS, createState, applyAction, cabinPos,
  cabinWeights, effectiveWeights, gustDue, turnsToGust,
  isIced, rankFor,
} from './physics.js?v=0.5.0';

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
renderer.toneMappingExposure = 1.18;
renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xa9c8e2);
scene.fog = new THREE.Fog(0xd8e2ea, 70, 165);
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

scene.add(new THREE.HemisphereLight(0xcfe4f7, 0x6d7f6a, 1.05));
const sun = new THREE.DirectionalLight(0xffd9a0, 2.7);
sun.position.set(26, 30, 26); sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -30; sun.shadow.camera.right = 30;
sun.shadow.camera.top = 28; sun.shadow.camera.bottom = -16;
sun.shadow.camera.far = 110; sun.shadow.bias = -0.0006;
scene.add(sun);
const rim = new THREE.DirectionalLight(0xa8c8e8, 0.65);
rim.position.set(-24, 16, -14); scene.add(rim);
const bounce = new THREE.DirectionalLight(0xffe8c8, 0.35);
bounce.position.set(-8, 6, 30); scene.add(bounce);

// ---------- procedural textures (M5 PEAK pass) ----------
// deterministic scatter (visual only)
let seed = 7;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
function canvasTexture(draw, size = 256) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  return tex;
}
const snowTex = canvasTexture((g, s) => {
  g.fillStyle = '#eef3f6'; g.fillRect(0, 0, s, s);
  for (let i = 0; i < 26; i++) { // drift shading
    g.fillStyle = `rgba(168,192,214,${0.05 + rnd() * 0.1})`;
    g.beginPath(); g.ellipse(rnd() * s, rnd() * s, 30 + rnd() * 70, 8 + rnd() * 16, rnd() * 0.6 - 0.3, 0, 7); g.fill();
  }
  for (let i = 0; i < 2200; i++) {
    g.fillStyle = rnd() > 0.4 ? 'rgba(255,255,255,.9)' : 'rgba(150,175,200,.35)';
    g.fillRect(rnd() * s, rnd() * s, 1.6, 1.6);
  }
});
snowTex.repeat.set(7, 7);
const plankTex = canvasTexture((g, s) => {
  g.fillStyle = '#6e4e30'; g.fillRect(0, 0, s, s);
  for (let p = 0; p < 5; p++) {
    const y = (p * s) / 5, sh = 104 + Math.floor(rnd() * 34);
    g.fillStyle = `rgb(${sh + 22},${sh - 14},${sh - 52})`;
    g.fillRect(0, y + 2, s, s / 5 - 4);
    g.strokeStyle = 'rgba(52,32,16,.55)'; g.lineWidth = 1.4;
    for (let i = 0; i < 8; i++) {
      g.beginPath(); const gy = y + 5 + rnd() * (s / 5 - 10);
      g.moveTo(0, gy); g.bezierCurveTo(s * 0.3, gy + 3, s * 0.7, gy - 3, s, gy); g.stroke();
    }
    g.fillStyle = 'rgba(40,26,14,.8)';
    g.beginPath(); g.arc(12, y + s / 10, 2.4, 0, 7); g.arc(s - 12, y + s / 10, 2.4, 0, 7); g.fill();
  }
});
const shingleTex = canvasTexture((g, s) => {
  g.fillStyle = '#4a3428'; g.fillRect(0, 0, s, s);
  for (let r = 0; r < 7; r++) for (let cx = 0; cx < 7; cx++) {
    const sh = 66 + Math.floor(rnd() * 30);
    g.fillStyle = `rgb(${sh + 26},${sh - 2},${sh - 18})`;
    g.fillRect(cx * (s / 7) + 2 + (r % 2) * 8, r * (s / 7) + 2, s / 7 - 4, s / 7 - 3);
    g.fillStyle = 'rgba(255,240,220,.12)';
    g.fillRect(cx * (s / 7) + 2 + (r % 2) * 8, r * (s / 7) + 2, s / 7 - 4, 3);
  }
});
const rockTex = canvasTexture((g, s) => {
  g.fillStyle = '#68727e'; g.fillRect(0, 0, s, s);
  for (let r = 0; r < 9; r++) {
    const y = (r * s) / 9, sh = 92 + Math.floor(rnd() * 42);
    g.fillStyle = `rgb(${sh - 6},${sh + 4},${sh + 16})`;
    g.beginPath(); g.moveTo(0, y + rnd() * 6);
    for (let x = 0; x <= s; x += 32) g.lineTo(x, y + rnd() * 9);
    g.lineTo(s, y + s / 9); g.lineTo(0, y + s / 9); g.fill();
  }
  for (let i = 0; i < 1600; i++) {
    g.fillStyle = rnd() > 0.5 ? 'rgba(34,42,52,.3)' : 'rgba(226,234,240,.18)';
    g.fillRect(rnd() * s, rnd() * s, 2.4, 2);
  }
});
rockTex.repeat.set(5, 2);
function panelTexture(base, dark, light) {
  return canvasTexture((g, s) => {
    g.fillStyle = base; g.fillRect(0, 0, s, s);
    for (let p = 0; p < 6; p++) {
      const x = (p * s) / 6;
      g.fillStyle = p % 2 ? dark : light; g.globalAlpha = 0.16;
      g.fillRect(x, 0, s / 6, s); g.globalAlpha = 1;
      g.strokeStyle = dark; g.lineWidth = 3;
      g.strokeRect(x + 5, 12, s / 6 - 10, s - 24);
      g.fillStyle = 'rgba(30,24,18,.75)';
      for (const y of [22, s - 22]) { g.beginPath(); g.arc(x + s / 12, y, 2.6, 0, 7); g.fill(); }
    }
    g.fillStyle = 'rgba(255,246,224,.85)'; g.fillRect(0, s * 0.62, s, 7);
    g.fillStyle = dark; g.fillRect(0, s * 0.62 + 7, s, 3);
  });
}
const redPanelTex = panelTexture('#b23a2e', '#6e2016', '#d4695a');
const creamPanelTex = panelTexture('#f3e5c3', '#a8895a', '#fffaf0');
const glowTex = canvasTexture((g, s) => {
  const grad = g.createRadialGradient(s / 2, s / 2, 2, s / 2, s / 2, s / 2);
  grad.addColorStop(0, 'rgba(255,224,160,1)');
  grad.addColorStop(0.35, 'rgba(255,190,100,.55)');
  grad.addColorStop(1, 'rgba(255,170,80,0)');
  g.fillStyle = grad; g.fillRect(0, 0, s, s);
}, 128);
function glowSprite(scale, opacity = 0.8) {
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTex, transparent: true, opacity, depthWrite: false }));
  sp.scale.setScalar(scale); return sp;
}

// ---------- materials (one alpine palette) ----------
const M = {
  snow: new THREE.MeshStandardMaterial({ map: snowTex, roughness: 0.92 }),
  slope: new THREE.MeshStandardMaterial({ map: snowTex, color: 0xe8f0f4, roughness: 1 }),
  pine: new THREE.MeshStandardMaterial({ color: 0x2e5d43, roughness: 0.9, flatShading: true }),
  pineDark: new THREE.MeshStandardMaterial({ color: 0x1d4030, roughness: 0.9, flatShading: true }),
  pineBlue: new THREE.MeshStandardMaterial({ color: 0x2a4d4a, roughness: 0.9, flatShading: true }),
  trunk: new THREE.MeshStandardMaterial({ map: plankTex, color: 0x9a7a5c, roughness: 1 }),
  rock: new THREE.MeshStandardMaterial({ map: rockTex, color: 0xc3ccd4, roughness: 1, flatShading: true }),
  peak: new THREE.MeshStandardMaterial({ color: 0x71869c, roughness: 1, flatShading: true }),
  peakFar: new THREE.MeshStandardMaterial({ color: 0x7e97ad, roughness: 1, flatShading: true }),
  timber: new THREE.MeshStandardMaterial({ map: plankTex, roughness: 0.95 }),
  timberDark: new THREE.MeshStandardMaterial({ map: plankTex, color: 0x8a6a4c, roughness: 0.95 }),
  shingle: new THREE.MeshStandardMaterial({ map: shingleTex, roughness: 0.95 }),
  red: new THREE.MeshStandardMaterial({ map: redPanelTex, roughness: 0.5 }),
  redPlain: new THREE.MeshStandardMaterial({ color: 0xb23a2e, roughness: 0.5 }),
  cream: new THREE.MeshStandardMaterial({ map: creamPanelTex, roughness: 0.55 }),
  creamPlain: new THREE.MeshStandardMaterial({ color: 0xfdf3d8, roughness: 0.55 }),
  brass: new THREE.MeshStandardMaterial({ color: 0xc49a3f, roughness: 0.32, metalness: 0.75 }),
  iron: new THREE.MeshStandardMaterial({ color: 0x343b44, roughness: 0.45, metalness: 0.65 }),
  steel: new THREE.MeshStandardMaterial({ color: 0x9fb2c2, roughness: 0.28, metalness: 0.85 }),
  glass: new THREE.MeshStandardMaterial({ color: 0xffd98a, roughness: 0.18,
    emissive: 0xffb84d, emissiveIntensity: 0.75 }),
  cable: new THREE.MeshStandardMaterial({ color: 0x2e343c, roughness: 0.4, metalness: 0.7 }),
  ballast: new THREE.MeshStandardMaterial({ map: rockTex, color: 0x8d99a4, roughness: 1 }),
  cloud: new THREE.MeshStandardMaterial({ color: 0xfff6ec, roughness: 1, flatShading: true,
    emissive: 0xf7d9c0, emissiveIntensity: 0.22 }),
};
const box = (w, h, d, mat, x = 0, y = 0, z = 0) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; return m;
};
const cyl = (r1, r2, h, mat, x = 0, y = 0, z = 0, seg = 14) => {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, seg), mat);
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; return m;
};
function makePine(s = 1) {
  const g = new THREE.Group();
  g.add(cyl(0.09, 0.15, 0.9, M.trunk, 0, 0.45, 0));
  const mats = [M.pineDark, M.pine, M.pineBlue];
  [[1.12, 1.8, 1.55], [0.86, 1.55, 2.6], [0.56, 1.3, 3.55]].forEach(([r, h, y], i) => {
    const c = new THREE.Mesh(new THREE.ConeGeometry(r, h, 8), mats[i % 3]);
    c.position.y = y; c.rotation.y = rnd() * 0.8; c.castShadow = true; g.add(c);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(r * 0.52, h * 0.42, 8), M.snow);
    cap.position.y = y + h * 0.33; cap.rotation.y = c.rotation.y; g.add(cap);
  });
  g.scale.setScalar(s); return g;
}
function makeChalet(w = 3.4) {
  const g = new THREE.Group();
  g.add(box(w, 0.5, 2.8, M.rock, 0, 0.25, 0));                 // stone footing
  g.add(box(w, 1.9, 2.6, M.timber, 0, 1.35, 0));
  g.add(box(w + 0.16, 0.16, 2.76, M.timberDark, 0, 2.32, 0));  // eaves beam
  const roofL = box(w + 1.0, 0.16, 2.2, M.shingle, 0, 3.05, -0.82); roofL.rotation.x = 0.6; g.add(roofL);
  const roofR = box(w + 1.0, 0.16, 2.2, M.shingle, 0, 3.05, 0.82); roofR.rotation.x = -0.6; g.add(roofR);
  const snowL = box(w + 1.02, 0.1, 1.5, M.snow, 0, 3.38, -0.55); snowL.rotation.x = 0.6; g.add(snowL);
  const snowR = box(w + 1.02, 0.1, 1.5, M.snow, 0, 3.38, 0.55); snowR.rotation.x = -0.6; g.add(snowR);
  g.add(box(w + 1.0, 0.14, 0.3, M.snow, 0, 3.66, 0));          // ridge snow
  g.add(box(0.72, 1.35, 0.1, M.timberDark, -w / 4, 1.05, 1.32));
  g.add(box(0.5, 0.08, 0.34, M.snow, -w / 4, 1.78, 1.36));
  [-w / 3, w / 3].forEach((x) => {
    g.add(box(0.66, 0.66, 0.1, M.timberDark, x, 1.6, 1.32));
    g.add(box(0.54, 0.54, 0.12, M.glass, x, 1.6, 1.33));
    g.add(box(0.7, 0.09, 0.2, M.snow, x, 1.98, 1.36));
    const glow = glowSprite(1.15, 0.5); glow.position.set(x, 1.6, 1.55); g.add(glow);
  });
  g.add(box(0.42, 1.2, 0.42, M.rock, w / 3, 3.55, -0.5));
  g.add(box(0.54, 0.14, 0.54, M.snow, w / 3, 4.2, -0.5));
  // woodpile against the wall
  for (let i = 0; i < 5; i++) {
    const log = cyl(0.13, 0.13, 0.9, M.trunk, w / 2 + 0.25, 0.18 + (i > 2 ? 0.26 : 0), -0.5 + (i % 3) * 0.3, 8);
    log.rotation.x = Math.PI / 2; g.add(log);
  }
  return g;
}
function signTexture(text) {
  const c = document.createElement('canvas'); c.width = 640; c.height = 144;
  const x = c.getContext('2d');
  x.fillStyle = '#f6ecd7'; x.fillRect(0, 0, 640, 144);
  x.fillStyle = '#b23a2e'; x.fillRect(0, 0, 640, 16); x.fillRect(0, 128, 640, 16);
  x.strokeStyle = '#1d3d2c'; x.lineWidth = 8; x.strokeRect(7, 7, 626, 130);
  x.fillStyle = '#1d3d2c'; x.font = 'bold 58px Georgia, serif';
  x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(text.toUpperCase(), 320, 76);
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4;
  t.colorSpace = THREE.SRGBColorSpace; return t;
}
function plateTexture(letter, bg, fg) {
  const c = document.createElement('canvas'); c.width = c.height = 160;
  const x = c.getContext('2d');
  x.fillStyle = bg; x.beginPath(); x.arc(80, 80, 76, 0, 7); x.fill();
  x.strokeStyle = fg; x.lineWidth = 7; x.beginPath(); x.arc(80, 80, 66, 0, 7); x.stroke();
  x.fillStyle = fg; x.font = 'bold 92px Georgia, serif';
  x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(letter, 80, 86);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// ---------- world (rebuilt per journey) ----------
let world = null, cabinA = null, cabinB = null, itemMeshes = new Map();
let windsock = null, brakeDrum = null, cableMesh = null, snowPts = null;
let brakeSpin = 0;
const SLOPE = { x0: -12.5, x1: 13.5, y0: 0, y1: 12.6 };
const stationXY = (level, i) => {
  const t = level.stations.length === 1 ? 0 : i / (level.stations.length - 1);
  return { x: SLOPE.x0 + (SLOPE.x1 - SLOPE.x0) * t,
           y: SLOPE.y0 + (SLOPE.y1 - SLOPE.y0) * t };
};
const TRACK_Z = { A: -1.25, B: 1.25 };

function makeCabin(bodyMat, trimMat, roofMat, letter, plateBg, plateFg) {
  const g = new THREE.Group();
  g.add(box(2.5, 1.75, 2.0, bodyMat, 0, 1.28, 0));            // panelled body
  g.add(box(2.72, 0.24, 2.22, trimMat, 0, 0.36, 0));          // skirt
  g.add(box(2.6, 0.14, 2.1, M.brass, 0, 0.52, 0));            // brass waist rail
  g.add(box(2.54, 0.66, 2.04, M.glass, 0, 1.68, 0));          // lit window band
  for (const mx of [-0.84, 0, 0.84]) g.add(box(0.11, 0.7, 2.08, trimMat, mx, 1.68, 0));
  for (const mz of [-0.66, 0.66]) g.add(box(2.58, 0.7, 0.11, trimMat, 0, 1.68, mz));
  g.add(box(0.8, 1.56, 0.06, trimMat, -0.62, 1.18, 1.02));    // door frame
  g.add(box(0.66, 1.44, 0.08, bodyMat, -0.62, 1.18, 1.04));   // door
  g.add(box(0.5, 0.5, 0.1, M.glass, -0.62, 1.62, 1.04));
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), M.brass);
  knob.position.set(-0.34, 1.15, 1.1); g.add(knob);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(2.1, 0.9, 4), roofMat);
  roof.position.y = 2.6; roof.rotation.y = Math.PI / 4;
  roof.scale.set(1, 1, 0.8); roof.castShadow = true; g.add(roof);
  const snowCap = new THREE.Mesh(new THREE.ConeGeometry(1.45, 0.62, 4), M.snow);
  snowCap.position.y = 2.88; snowCap.rotation.y = Math.PI / 4;
  snowCap.scale.set(1, 1, 0.8); g.add(snowCap);
  g.add(cyl(0.05, 0.09, 0.34, M.brass, 0, 3.3, 0));            // finial
  g.add(cyl(0.07, 0.07, 0.95, M.iron, 0, 3.55, 0));           // cable arm
  g.add(box(0.5, 0.12, 0.12, M.iron, 0, 3.95, 0));
  const wheel = cyl(0.36, 0.36, 0.15, M.brass, 0, 4.02, 0);
  wheel.rotation.x = Math.PI / 2; g.add(wheel); g.userData.wheel = wheel;
  [[-0.88, -0.8], [0.88, -0.8], [-0.88, 0.8], [0.88, 0.8]].forEach(([x, z]) => {
    const w = cyl(0.32, 0.32, 0.15, M.iron, x, 0.32, z);
    w.rotation.x = Math.PI / 2; g.add(w);
    const hub = cyl(0.12, 0.12, 0.18, M.brass, x, 0.32, z);
    hub.rotation.x = Math.PI / 2; g.add(hub);
  });
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 10), M.glass);
  lamp.position.set(1.38, 1.55, 0); g.add(lamp);
  const lampGlow = glowSprite(1.5, 0.75); lampGlow.position.copy(lamp.position); g.add(lampGlow);
  const lamp2 = lamp.clone(); lamp2.position.x = -1.38; g.add(lamp2);
  const plate = new THREE.Mesh(new THREE.CircleGeometry(0.34, 24),
    new THREE.MeshStandardMaterial({ map: plateTexture(letter, plateBg, plateFg),
      transparent: true, roughness: 0.5 }));
  plate.position.set(0.62, 0.95, 1.05); g.add(plate);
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
    const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.09, 8, 14), M.redPlain);
    scarf.rotation.x = Math.PI / 2; scarf.position.y = 0.92; g.add(scarf);
    g.add(box(0.16, 0.34, 0.06, M.redPlain, 0.14, 0.68, 0.24)); // scarf tail
    g.add(box(0.34, 0.42, 0.16, M.timber, 0.34, 0.24, 0));   // suitcase
  } else {
    const s = 0.55 + def.weight * 0.14;
    g.add(box(s, s, s, M.timber, 0, s / 2, 0));
    g.add(box(s + 0.04, 0.1, s + 0.04, M.timberDark, 0, s * 0.5, 0));
    g.add(box(0.1, s + 0.04, s + 0.04, M.timberDark, 0, s / 2, 0));
    g.add(box(s * 0.7, 0.08, s * 0.7, M.snow, 0, s + 0.03, 0));
    g.add(box(s * 0.62, s * 0.3, 0.04, M.creamPlain, 0, s * 0.52, s / 2 + 0.02)); // waybill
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

  // ---- sky dome, dawn sun, layered ridges (M5) ----
  const skyTex = canvasTexture((g, sz) => {
    const grad = g.createLinearGradient(0, 0, 0, sz);
    grad.addColorStop(0, '#6f9fc6'); grad.addColorStop(0.38, '#a9c8e2');
    grad.addColorStop(0.58, '#f2cf9e'); grad.addColorStop(0.72, '#f7e3bc');
    grad.addColorStop(1, '#e9eef0');
    g.fillStyle = grad; g.fillRect(0, 0, sz, sz);
  }, 256);
  const sky = new THREE.Mesh(new THREE.SphereGeometry(150, 24, 14),
    new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false }));
  sky.position.y = 8; world.add(sky);
  const sunGlow = glowSprite(46, 0.95); sunGlow.position.set(40, 25, -62); world.add(sunGlow);
  const sunDisc = glowSprite(15, 1); sunDisc.position.set(40, 25, -61); world.add(sunDisc);
  // jagged ridge silhouettes, far (pale) then near (slate), snow on the crests
  const ridge = (z, baseY, amp, mat, snowMat) => {
    const shape = new THREE.Shape(); shape.moveTo(-95, baseY - 14);
    let x = -95; const crests = [];
    while (x < 95) {
      const wdt = 9 + rnd() * 13, h = baseY + amp * (0.45 + rnd() * 0.75);
      shape.lineTo(x + wdt * 0.5, h); crests.push([x + wdt * 0.5, h]);
      shape.lineTo(x + wdt, baseY + amp * rnd() * 0.25); x += wdt;
    }
    shape.lineTo(95, baseY - 14); shape.closePath();
    const mesh = new THREE.Mesh(new THREE.ShapeGeometry(shape), mat);
    mesh.position.z = z; world.add(mesh);
    if (snowMat) for (const [cx, cy] of crests) {
      const cap = new THREE.Mesh(new THREE.ConeGeometry(2.6 + rnd() * 2, 3.2 + rnd() * 2, 5), snowMat);
      cap.position.set(cx, cy - 1.1, z + 0.4); cap.scale.z = 0.3; world.add(cap);
    }
  };
  ridge(-62, 7, 15, new THREE.MeshBasicMaterial({ color: 0xb3c9dc, fog: false }), null);
  ridge(-46, 0, 12, M.peakFar, null);
  // pine forest along the ridge base
  for (let i = 0; i < 42; i++) {
    const pine = makePine(0.9 + rnd() * 0.9);
    pine.position.set(-46 + rnd() * 92, -1.6 + rnd() * 2.2, -26 - rnd() * 9);
    world.add(pine);
  }
  // ---- terrain: undulating snow slope + rock cliff + valley floor ----
  const slopeGeo = new THREE.PlaneGeometry(len + 34, 34, 48, 18);
  {
    const pos = slopeGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const lx = pos.getX(i), ly = pos.getY(i);
      const edge = Math.max(0, Math.abs(ly) - 4.5) / 12; // keep track bed flat
      pos.setZ(i, edge * (Math.sin(lx * 0.35 + ly * 0.8) * 0.9 + rnd() * 0.7));
    }
    slopeGeo.computeVertexNormals();
  }
  const slope = new THREE.Mesh(slopeGeo, M.slope);
  slope.rotation.x = -Math.PI / 2; slope.rotation.z = 0;
  const slopeGroup = new THREE.Group();
  slopeGroup.add(slope);
  slopeGroup.position.set(0.5, (SLOPE.y0 + SLOPE.y1) / 2 - 0.55, -7);
  slopeGroup.rotation.z = ang; slope.receiveShadow = true; world.add(slopeGroup);
  // rock outcrops breaking the snowfield (authored, snow-capped)
  for (let i = 0; i < 11; i++) {
    const x = -20 + rnd() * 44;
    const t = Math.max(-0.2, Math.min(1.2, (x - SLOPE.x0) / (SLOPE.x1 - SLOPE.x0)));
    const y = SLOPE.y0 + (SLOPE.y1 - SLOPE.y0) * t;
    const z = 3.9 + rnd() * 1.8, sc = 0.35 + rnd() * 0.5;
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(sc, 0), M.rock);
    rock.position.set(x, y - 1.85 - rnd() * 0.5, z);
    rock.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
    rock.castShadow = true; rock.receiveShadow = true; world.add(rock);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(sc * 0.72, 10, 7), M.snow);
    cap.scale.y = 0.35; cap.position.set(x, rock.position.y + sc * 0.78, z); world.add(cap);
  }
  const floor = box(110, 1, 64, M.snow, 0, -2.1, 14); floor.castShadow = false; world.add(floor);
  // snowdrifts + foreground fence with lamps (bottom of frame dressing)
  for (let i = 0; i < 22; i++) {
    const drift = new THREE.Mesh(new THREE.SphereGeometry(1.6 + rnd() * 2.6, 12, 8), M.snow);
    drift.scale.y = 0.32;
    drift.position.set(-30 + rnd() * 62, -1.75, 9 + rnd() * 15);
    drift.receiveShadow = true; world.add(drift);
  }
  for (let i = 0; i <= 10; i++) {
    const fx = -24 + i * 5.2;
    world.add(box(0.14, 1.15, 0.14, M.timberDark, fx, -1.05, 11.5));
    if (i < 10) {
      const rail1 = box(5.2, 0.09, 0.09, M.timber, fx + 2.6, -0.72, 11.5);
      const rail2 = box(5.2, 0.09, 0.09, M.timber, fx + 2.6, -1.18, 11.5);
      world.add(rail1, rail2);
      world.add(box(5.2, 0.07, 0.16, M.snow, fx + 2.6, -0.64, 11.5));
    }
    if (i % 3 === 1) {
      world.add(cyl(0.06, 0.08, 2.6, M.iron, fx, -0.3, 10.6));
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), M.glass);
      ball.position.set(fx, 1.15, 10.6); world.add(ball);
      const gl = glowSprite(2.0, 0.7); gl.position.copy(ball.position); world.add(gl);
    }
  }
  // pines: dense behind the track, clear corridor in front of it
  for (let i = 0; i < 86; i++) {
    const x = -27 + rnd() * 56;
    const t = (x - SLOPE.x0) / (SLOPE.x1 - SLOPE.x0);
    const y = SLOPE.y0 + (SLOPE.y1 - SLOPE.y0) * Math.max(-0.25, Math.min(1.25, t));
    const back = true;
    const z = back ? -(5.2 + rnd() * 12) : 7.5 + rnd() * 6;
    if (!back && x < 2) continue; // keep valley + ticket sightline clear
    const pine = makePine((back ? 0.62 : 0.5) + rnd() * 0.6);
    pine.position.set(x, y - 0.5 + (back ? 0.9 : -2.6), z);
    pine.rotation.y = rnd() * Math.PI; world.add(pine);
  }
  // foreground: sled track to the valley, corner pines, waiting sled
  for (let i = 0; i < 9; i++) {
    const t = i / 8, px = -14 + t * 10, pz = 15.5 - t * 6;
    for (const off of [-0.45, 0.45]) {
      const rut = box(1.7, 0.05, 0.22, M.ballast, px + off, -1.52, pz);
      rut.rotation.y = -0.55; rut.castShadow = false; world.add(rut);
    }
  }
  for (const [x, z, sc] of [[-23, 10, 1.5], [-20.5, 13, 1.15], [23.5, 12, 1.35]]) {
    const pine = makePine(sc); pine.position.set(x, -1.9, z); world.add(pine);
  }
  const sled = new THREE.Group(); sled.position.set(9.5, -1.55, 12.5); sled.rotation.y = -0.5;
  sled.add(box(2.2, 0.14, 1.0, M.timber, 0, 0.32, 0));
  for (const dz of [-0.42, 0.42]) sled.add(box(2.5, 0.1, 0.12, M.timberDark, 0, 0.08, dz));
  sled.add(box(0.85, 0.85, 0.85, M.timber, -0.4, 0.82, 0));
  sled.add(box(0.65, 0.65, 0.65, M.timber, 0.55, 0.72, 0.1));
  sled.add(box(0.7, 0.1, 0.7, M.snow, -0.4, 1.3, 0));
  world.add(sled);
  // two framing pines at the right edge
  for (const [x, z, sc] of [[24.5, 6, 1.7], [27.5, 2, 2.1]]) {
    const pine = makePine(sc); pine.position.set(x, -1.9, z); world.add(pine);
  }

  // ---- track: ballast bed, sleepers, steel rails, dark cable ----
  const bed = box(len + 4, 0.34, 5.4, M.ballast, 0, 0, 0);
  bed.position.set(0.5, (SLOPE.y0 + SLOPE.y1) / 2 - 0.12, 0);
  bed.rotation.z = ang; world.add(bed);
  const bedSnow = box(len + 4, 0.1, 0.7, M.snow, 0, 0, 0);
  bedSnow.position.set(0.5 - Math.sin(ang) * 0.2, (SLOPE.y0 + SLOPE.y1) / 2 + 0.02, 0);
  bedSnow.rotation.z = ang; world.add(bedSnow);
  for (const z of [TRACK_Z.A, TRACK_Z.B]) {
    for (const dz of [-0.58, 0.58]) {
      const rail = box(len + 3.4, 0.13, 0.11, M.steel, 0, 0, z + dz);
      rail.position.set(0.5, (SLOPE.y0 + SLOPE.y1) / 2 + 0.22, z + dz);
      rail.rotation.z = ang; world.add(rail);
    }
  }
  for (let i = 0; i <= 46; i++) {
    const t = i / 46, x = SLOPE.x0 - 1.2 + t * (SLOPE.x1 - SLOPE.x0 + 2.4);
    const y = SLOPE.y0 + (x - SLOPE.x0) * Math.tan(ang);
    const sl = box(0.44, 0.13, 4.7, M.timberDark, x, y + 0.08, 0);
    sl.rotation.z = ang; world.add(sl);
  }
  // cable as real geometry (dark iron; pales when iced, brass when sanded)
  cableMesh = new THREE.Group();
  const cableMat = M.cable.clone(); cableMesh.userData.mat = cableMat;
  for (const z of [TRACK_Z.A, TRACK_Z.B]) {
    const from = new THREE.Vector3(SLOPE.x0 - 1.6, SLOPE.y0 + 5.35, z);
    const to = new THREE.Vector3(SLOPE.x1 + 1.6, SLOPE.y1 + 5.35, z);
    const dir = to.clone().sub(from), cl = dir.length();
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, cl, 7), cableMat);
    tube.position.copy(from).add(to).multiplyScalar(0.5);
    tube.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    cableMesh.add(tube);
    // support posts along the line
    for (let i = 1; i < N; i++) {
      const { x, y } = stationXY(level, i);
      const post = cyl(0.07, 0.09, 5.3, M.timberDark, x + 1.9, y + 2.65, z);
      cableMesh.add(post);
      cableMesh.add(box(0.1, 0.1, 0.9, M.timberDark, x + 1.9, y + 5.25, z));
    }
  }
  world.add(cableMesh);
  // stations: platform, painted edge, big sign, lamp, shelter / chalet
  level.stations.forEach((name, i) => {
    const { x, y } = stationXY(level, i);
    const g = new THREE.Group(); g.position.set(x, y, 0);
    g.add(box(4.8, 0.4, 6.6, M.timber, 0, -0.08, 0));
    g.add(box(4.8, 0.12, 6.6, M.snow, 0, 0.16, 0));
    g.add(box(4.8, 0.16, 0.34, i % 2 ? M.creamPlain : M.redPlain, 0, 0.2, 3.15)); // painted edge
    const sign = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.72, 0.1),
      new THREE.MeshStandardMaterial({ map: signTexture(name), roughness: 0.75 }));
    sign.position.set(0, 4.45, 3.25); sign.castShadow = true; g.add(sign);
    g.add(cyl(0.07, 0.07, 4.5, M.timberDark, -1.35, 2.25, 3.25));
    g.add(cyl(0.07, 0.07, 4.5, M.timberDark, 1.35, 2.25, 3.25));
    g.add(box(3.3, 0.12, 0.3, M.snow, 0, 4.86, 3.25));
    g.add(cyl(0.06, 0.08, 2.6, M.iron, 2.15, 1.3, -3.0));
    const lampBall = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), M.glass);
    lampBall.position.set(2.15, 2.75, -3.0); g.add(lampBall);
    const lampGlow = glowSprite(1.9, 0.75); lampGlow.position.copy(lampBall.position); g.add(lampGlow);
    // platform dressing: barrels + crate stack
    const barrel = cyl(0.3, 0.34, 0.78, M.timber, -2.0, 0.55, 2.6, 12); g.add(barrel);
    g.add(cyl(0.34, 0.34, 0.09, M.iron, -2.0, 0.78, 2.6, 12));
    g.add(box(0.62, 0.62, 0.62, M.timber, 2.05, 0.5, 2.65));
    g.add(box(0.5, 0.08, 0.5, M.snow, 2.05, 0.85, 2.65));
    if (i === 0 || i === N - 1) {
      const ch = makeChalet(i === 0 ? 4.4 : 3.8);
      ch.position.set(i === 0 ? -3.6 : 3.4, 0.15, -4.9); g.add(ch);
    } else {
      g.add(box(2.5, 1.15, 0.12, M.timber, 0, 0.85, -3.85));   // shelter back
      const sroof = box(2.8, 0.14, 1.9, M.shingle, 0, 2.3, -3.3);
      sroof.rotation.x = 0.34; g.add(sroof);
      const sroofSnow = box(2.8, 0.09, 1.3, M.snow, 0, 2.48, -3.45);
      sroofSnow.rotation.x = 0.34; g.add(sroofSnow);
      g.add(cyl(0.07, 0.07, 2.2, M.timberDark, -1.1, 1.1, -2.75));
      g.add(cyl(0.07, 0.07, 2.2, M.timberDark, 1.1, 1.1, -2.75));
      g.add(box(1.9, 0.11, 0.5, M.timber, 0, 0.68, -3.35));    // bench
      g.add(box(1.9, 0.09, 0.42, M.snow, 0, 0.78, -3.35));
    }
    for (const sx of [-1.9, 1.9]) {
      const strut = box(0.16, 2.6, 0.16, M.timberDark, sx, -1.25, 2.9);
      strut.rotation.x = 0.28; g.add(strut);
    }
    world.add(g);
  });
  // depth-system tells (drawn, sealed): windsock + brake drum at summit
  const top = stationXY(level, N - 1);
  windsock = new THREE.Group(); windsock.position.set(top.x + 1.9, top.y, 3.9);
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
  brakeDrum.add(box(2.3, 2.5, 0.18, M.timber, 0, 0.1, -0.55));
  brakeDrum.add(box(2.5, 0.16, 0.9, M.snow, 0, 1.42, -0.35));
  brakeDrum.add(box(0.25, 1.4, 0.25, M.timberDark, -0.7, -0.9, 0));
  brakeDrum.add(box(0.25, 1.4, 0.25, M.timberDark, 0.7, -0.9, 0));
  world.add(brakeDrum);
  // village foreground (right, clear of the ticket) + clouds + snowfall
  [[25, 6, 3.2], [30, 10, 3.0], [-29, 9, 3.4]].forEach(([x, z, w]) => {
    const ch = makeChalet(w); ch.position.set(x, -1.65, z);
    ch.rotation.y = (rnd() - 0.5) * 0.5; world.add(ch);
  });
  for (let i = 0; i < 8; i++) {
    const cl = new THREE.Group();
    for (let j = 0; j < 4; j++) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(1.7 + rnd() * 1.7, 11, 8), M.cloud);
      puff.position.set(j * 2.0 - 3, rnd() * 0.8, rnd() * 1.4);
      puff.scale.y = 0.5; cl.add(puff);
    }
    cl.position.set(-42 + rnd() * 84, 30 + rnd() * 7, -38 - rnd() * 16);
    cl.userData.drift = 0.16 + rnd() * 0.22; world.add(cl);
    (world.userData.clouds ||= []).push(cl);
  }
  const snowGeo = new THREE.BufferGeometry();
  const pts = new Float32Array(800 * 3);
  for (let i = 0; i < 800; i++) {
    pts[i * 3] = -36 + rnd() * 72; pts[i * 3 + 1] = rnd() * 28; pts[i * 3 + 2] = -16 + rnd() * 32;
  }
  snowGeo.setAttribute('position', new THREE.BufferAttribute(pts, 3));
  snowPts = new THREE.Points(snowGeo, new THREE.PointsMaterial({
    map: glowTex, color: 0xffffff, size: 0.32, transparent: true, opacity: 0.8,
    depthWrite: false }));
  world.add(snowPts);
  // cabins + items
  cabinA = makeCabin(M.red, M.timberDark, M.pineDark, 'A', '#f6ecd7', '#8c2b21');
  cabinB = makeCabin(M.cream, M.redPlain, M.redPlain, 'B', '#b23a2e', '#f6ecd7');
  cabinA.scale.setScalar(1.3); cabinB.scale.setScalar(1.3);
  world.add(cabinA, cabinB);
  for (const def of level.items) {
    const mesh = makeItemMesh(def); itemMeshes.set(def.id, mesh); world.add(mesh);
  }
}

// ---------- particle bursts (delivery / win) ----------
const burstPool = [];
function spawnBurst(x, y, z, color = 0xf2c14e, n = 42) {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(n * 3), vel = [];
  for (let i = 0; i < n; i++) {
    pos.set([x, y, z], i * 3);
    const a = Math.random() * Math.PI * 2, sp = 1.6 + Math.random() * 3.2;
    vel.push([Math.cos(a) * sp, 2.4 + Math.random() * 3.4, Math.sin(a) * sp * 0.6]);
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({
    map: glowTex, color, size: 0.42, transparent: true, opacity: 1, depthWrite: false }));
  scene.add(pts); burstPool.push({ pts, vel, life: 0 });
}
function updateBursts(dt) {
  for (let i = burstPool.length - 1; i >= 0; i--) {
    const b = burstPool[i]; b.life += dt;
    const pos = b.pts.geometry.attributes.position;
    for (let j = 0; j < b.vel.length; j++) {
      b.vel[j][1] -= 7.5 * dt;
      pos.setXYZ(j, pos.getX(j) + b.vel[j][0] * dt,
        pos.getY(j) + b.vel[j][1] * dt, pos.getZ(j) + b.vel[j][2] * dt);
    }
    pos.needsUpdate = true;
    b.pts.material.opacity = Math.max(0, 1 - b.life / 1.15);
    if (b.life > 1.15) { scene.remove(b.pts); burstPool.splice(i, 1); }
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
  const gap = Math.abs(a.x - b.x);
  if (gap < 2.6) { const spread = (2.6 - gap) / 2.6 * 0.95; a.x -= spread; b.x += spread; }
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
  $('beam').style.transform = `rotate(${Math.max(-10, Math.min(10, diff * 3.4))}deg)`;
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
      <span class="who"><span class="fare-icon" aria-hidden="true">${def.kind === 'passenger'
        ? '<svg viewBox="0 0 24 24"><circle cx="12" cy="6" r="3.4"/><path d="M5 21c0-4 3-6.5 7-6.5S19 17 19 21Z"/><path class="scarf" d="M8.5 11.5h7l-1 2.6h-5Z"/></svg>'
        : '<svg viewBox="0 0 24 24"><path d="M4 8.5 12 4l8 4.5v8L12 21l-8-4.5Z"/><path class="scarf" d="M4 8.5 12 13l8-4.5M12 13v8"/></svg>'}</span> ${def.name}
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
  const live = $('floaters').children.length;
  el.style.left = (52 + (live % 3) * 9) + '%';
  el.style.top = (30 + (live % 3) * 7) + '%';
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
      ${lv ? `<span class="card-meta">${'●'.repeat(lv.stations.length)} par ${lv.par}</span>` : ''}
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
    for (const st of [0, level.stations.length - 1]) {
      const { x, y } = stationXY(level, st); spawnBurst(x, y + 4, 1.6, 0xf2c14e, 60);
    }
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
  if (!it) return;
  if (it.loc === 'done') {
    const def = level.items.find((d) => d.id === id);
    refreshHUD(`${def.name} is already home at ${level.stations[def.to]} — no turn spent.`, true);
    sfx.denied(); return;
  }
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
  if (cableMesh?.userData.mat) { // dark iron; pales iced, brass-warm sanded
    const cm = cableMesh.userData.mat;
    if (level.rules.ice && mode === 'playing' && isIced(level, state)) {
      cm.color.setRGB(0.78, 0.88, 0.97); cm.emissive.setRGB(0.1, 0.16, 0.22);
    } else if (level.rules.ice && mode === 'playing' && state.sanded) {
      cm.color.setRGB(0.72, 0.55, 0.3); cm.emissive.setRGB(0.08, 0.05, 0);
    } else { cm.color.setRGB(0.18, 0.2, 0.24); cm.emissive.setRGB(0, 0, 0); }
  }
  updateBursts(dt);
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
  const dist = aspect < 0.8 ? 64 : aspect < 1.3 ? 46 : 38.5;
  const focusX = mode === 'menu' ? 0.5 : (aspect < 0.8 ? 0.5 : -5.0);
  camera.position.set(focusX + Math.sin(t * 0.05) * 1.2 + (Math.random() - 0.5) * sh,
    11.8 + (Math.random() - 0.5) * sh, dist);
  camera.lookAt(focusX, aspect < 0.8 ? 5.0 : 6.1, 0);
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
