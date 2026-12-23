/* js/render3d.js — яркий Three.js VICE-режим: город 18000×18000, риги, машины, эффекты */
import {
  S3, WORLD_W, WORLD_H, ROAD_COORDS, ROAD_W, COLORS, VEHICLE_TYPES, OUTFITS, WEAPONS, EGGS, MAX_PEDS,
  clamp, lerp, rnd, dist, settings, flags, game, timers, input, camera, photoCam, weather, heli, session, turfs, beat, eggsFound,
  getActiveWeapon, weaponById, player, vehicles, peds, footCops, army, bullets, projectiles, particles, fires, shockwaves
} from './state.js';
import {
  buildings, locations, lamps, trees, boards, checkpoints, extras, WATER,
  districtById, districtForCell, groundColorOf, getNightFactor, getTimePhase, pickups } from './map.js';

const S = S3;
const FOOT_CAP = 48;
let THREE = null, gl = null, scene = null, cam = null, composer = null, bloomPass = null, gradePass = null;
let inited = false, loading = null, active = false;
let skyColor = null;
let cityGroup = null, playerRig = null, rig = null, heliGroup = null, waterMesh = null;
let sunLight = null, hemiLight = null, ambLight = null, neonPoints = [];
let pedInst = null, pedHeadInst = null, footInst = null, footHeadInst = null, armyInst = null;
let bulletLines = null, bulletPos = null, partPoints = null, partPos = null, partCol = null;
let fireMeshes = [], projMeshes = [], pickupMeshes = [], eggMeshes = [], laserLine = null;
let cityRefs = [];
const vehGroups = new Map();
const matCache = new Map();
const geoCache = new Map();
const texCache = new Map();
const dummy = { pos: null, quat: null, scl: null };
let animT = 0;

function lam(hex) {
  const k = 'L' + hex;
  let m = matCache.get(k);
  if (!m) { m = new THREE.MeshLambertMaterial({ color: new THREE.Color(hex || '#888888') }); matCache.set(k, m); }
  return m;
}
function bas(hex, opt) {
  const k = 'B' + hex + JSON.stringify(opt || {});
  let m = matCache.get(k);
  if (!m) { m = new THREE.MeshBasicMaterial(Object.assign({ color: new THREE.Color(hex || '#ffffff') }, opt || {})); matCache.set(k, m); }
  return m;
}
function box(w, h, d) {
  const k = `box:${w.toFixed(2)}:${h.toFixed(2)}:${d.toFixed(2)}`;
  let g = geoCache.get(k); if (!g) { g = new THREE.BoxGeometry(w, h, d); geoCache.set(k, g); } return g;
}
function mesh(geo, mat, x = 0, y = 0, z = 0, shadow = false) {
  const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); if (shadow) { m.castShadow = true; m.receiveShadow = true; } return m;
}
function disposeGroup(g) {
  if (!g) return;
  g.traverse(o => { if (o.isMesh && o.geometry && !o.geometry.userData.shared) { /* shared geos kept in geoCache */ } });
  if (g.parent) g.parent.remove(g);
}

/* ============================================================
   ЗАГРУЗКА THREE.JS
   ============================================================ */
async function loadThree(onStep) {
  if (THREE) return true;
  const step = (p, txt) => { try { onStep && onStep(p, txt); } catch (e) { /* ignore */ } };
  step(0.15, 'Загрузка Three.js…');
  THREE = await import('three');
  dummy.pos = new THREE.Vector3(); dummy.quat = new THREE.Quaternion(); dummy.scl = new THREE.Vector3(1, 1, 1);
  return true;
}
async function loadAddons(onStep) {
  const step = (p, txt) => { try { onStep && onStep(p, txt); } catch (e) { /* ignore */ } };
  try {
    step(0.55, 'Пост-обработка: Bloom + грейдинг…');
    const [{ EffectComposer }, { RenderPass }, { UnrealBloomPass }, { ShaderPass }, { OutputPass }] = await Promise.all([
      import('three/addons/postprocessing/EffectComposer.js'),
      import('three/addons/postprocessing/RenderPass.js'),
      import('three/addons/postprocessing/UnrealBloomPass.js'),
      import('three/addons/postprocessing/ShaderPass.js'),
      import('three/addons/postprocessing/OutputPass.js')
    ]);
    const GradeShader = {
      uniforms: { tDiffuse: { value: null }, uSat: { value: 1.1 }, uCon: { value: 1.05 }, uTint: { value: new THREE.Vector3(1, 1, 1) }, uScan: { value: 0 }, uVig: { value: 0.22 }, uTime: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: [
        'uniform sampler2D tDiffuse; uniform float uSat, uCon, uScan, uVig, uTime; uniform vec3 uTint; varying vec2 vUv;',
        'void main(){',
        '  vec2 uv = vUv;',
        '  if (uScan > 0.0) uv.x += sin(uv.y * 140.0 + uTime * 7.0) * 0.0014 * uScan;',
        '  vec4 c = texture2D(tDiffuse, uv);',
        '  vec3 col = c.rgb;',
        '  float l = dot(col, vec3(0.299, 0.587, 0.114));',
        '  col = mix(vec3(l), col, uSat);',
        '  col = (col - 0.5) * uCon + 0.5;',
        '  col *= uTint;',
        '  if (uScan > 0.0) col *= 1.0 - uScan * 0.4 * step(0.5, fract(gl_FragCoord.y * 0.5));',
        '  vec2 d = uv - 0.5; col *= 1.0 - dot(d, d) * uVig;',
        '  gl_FragColor = vec4(clamp(col, 0.0, 4.0), c.a);',
        '}'
      ].join('\n')
    };
    const w = Math.max(2, window.innerWidth), h = Math.max(2, window.innerHeight);
    composer = new EffectComposer(gl);
    composer.setPixelRatio(gl.getPixelRatio());
    composer.setSize(w, h);
    composer.addPass(new RenderPass(scene, cam));
    bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 0.38, 0.5, 0.82);
    composer.addPass(bloomPass);
    gradePass = new ShaderPass(GradeShader);
    composer.addPass(gradePass);
    composer.addPass(new OutputPass());
    step(0.85, 'Сборка города…');
    return true;
  } catch (e) {
    console.warn('[3D] пост-обработка недоступна, прямой рендер:', e && e.message);
    composer = null; bloomPass = null; gradePass = null;
    return false;
  }
}

/* ============================================================
   СВЕТ И НЕБО
   ============================================================ */
function setupLights() {
  hemiLight = new THREE.HemisphereLight(0xd6ecff, 0x7a6a9a, 0.95);
  scene.add(hemiLight);
  ambLight = new THREE.AmbientLight(0xffffff, 0.28);
  scene.add(ambLight);
  sunLight = new THREE.DirectionalLight(0xfff2d8, 1.45);
  sunLight.position.set(60, 90, 40);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(settings.quality === 'low' ? 1024 : 2048, settings.quality === 'low' ? 1024 : 2048);
  const sc = sunLight.shadow.camera;
  sc.left = -55; sc.right = 55; sc.top = 55; sc.bottom = -55; sc.near = 1; sc.far = 240;
  sunLight.shadow.bias = -0.0006;
  sunLight.shadow.normalBias = 0.03;
  scene.add(sunLight);
  scene.add(sunLight.target);
}
function updateSky() {
  if (!THREE) return;
  const phase = getTimePhase();
  const cols = {
    dawn: { sky: 0xffc7a6, hemiSky: 0xffe2cc, hemiGnd: 0x8a6f9a, sun: 0xffd2a8, hi: 0.9, di: 1.15, amb: 0.3, fog: 0xffc9b0 },
    day: { sky: 0x9ed9ff, hemiSky: 0xd9efff, hemiGnd: 0x8a8f9a, sun: 0xfff4dc, hi: 1.0, di: 1.5, amb: 0.32, fog: 0xbfe4ff },
    sunset: { sky: 0xff9a6b, hemiSky: 0xffd0b0, hemiGnd: 0x8a5f7a, sun: 0xffb066, hi: 0.88, di: 1.3, amb: 0.3, fog: 0xffab7e },
    night: { sky: 0x24316e, hemiSky: 0xa8bcff, hemiGnd: 0x5a5480, sun: 0xbfd0ff, hi: 0.72, di: 0.62, amb: 0.36, fog: 0x2a3568 }
  };
  const c = cols[phase] || cols.day;
  skyColor = new THREE.Color(c.sky);
  scene.background = skyColor;
  scene.fog = new THREE.Fog(c.fog, 190, 640);
  hemiLight.color.setHex(c.hemiSky); hemiLight.groundColor.setHex(c.hemiGnd); hemiLight.intensity = c.hi;
  sunLight.color.setHex(c.sun); sunLight.intensity = c.di;
  ambLight.intensity = c.amb;
  gl.toneMappingExposure = phase === 'night' ? 1.2 : 1.12;
}

/* ============================================================
   ГОРОД
   ============================================================ */
function signTexture(text, color) {
  const key = text + '|' + color;
  let t = texCache.get(key);
  if (t) return t;
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 96;
  const c = cv.getContext('2d');
  c.fillStyle = 'rgba(16,8,36,0.88)'; c.fillRect(0, 0, 512, 96);
  c.strokeStyle = color || '#ffd83d'; c.lineWidth = 6; c.strokeRect(4, 4, 504, 88);
  c.font = '700 46px Righteous, Rajdhani, Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.shadowColor = color || '#ffd83d'; c.shadowBlur = 18; c.fillStyle = color || '#ffd83d';
  let str = String(text).toUpperCase();
  while (c.measureText(str).width > 470 && str.length > 3) str = str.slice(0, -2);
  c.fillText(str, 256, 51);
  t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.userData && (t.userData.shared = true);
  texCache.set(key, t);
  return t;
}

function rebuildCityInternal() {
  if (cityGroup) { scene.remove(cityGroup); }
  cityGroup = new THREE.Group(); scene.add(cityGroup);
  cityRefs = []; neonPoints = []; pickupMeshes = []; eggMeshes = [];
  // земля по районам (9×9)
  for (let gx = 0; gx < 9; gx++) for (let gy = 0; gy < 9; gy++) {
    const cx = 1800 + gx * 1800, cy = 1800 + gy * 1800;
    const d = districtById(districtForCell(gx, gy));
    const col = groundColorOf(d) || '#3a3f55';
    const m = new THREE.Mesh(new THREE.PlaneGeometry(90, 90), lam(col));
    m.rotation.x = -Math.PI / 2; m.position.set(cx * S, 0, cy * S); m.receiveShadow = true;
    cityGroup.add(m);
  }
  // вода и набережная
  const wW = (WATER.x1 - WATER.x0) * S, wD = (WORLD_H - WATER.y0) * S;
  waterMesh = new THREE.Mesh(new THREE.PlaneGeometry(wW, wD), new THREE.MeshLambertMaterial({ color: 0x1c8fc4, emissive: 0x0a3a5c, emissiveIntensity: 0.5 }));
  waterMesh.rotation.x = -Math.PI / 2; waterMesh.position.set((WATER.x0 + WATER.x1) / 2 * S, 0.06, (WATER.y0 + WORLD_H) / 2 * S);
  cityGroup.add(waterMesh);
  const emb = mesh(new THREE.BoxGeometry(wW + 4, 0.4, 2.4), lam('#e8dcc0'), (WATER.x0 + WATER.x1) / 2 * S, 0.2, WATER.y0 * S, true); cityGroup.add(emb);
  // дороги
  const roadMat = lam('#6c61a6'), curbMat = lam('#9990d0'), lineMat = lam('#ffd166');
  const L = WORLD_W * S;
  for (const rc of ROAD_COORDS) {
    cityGroup.add(mesh(new THREE.BoxGeometry(L, 0.12, ROAD_W * S + 1.6), curbMat, L / 2, 0.03, rc * S, false));
    cityGroup.add(mesh(new THREE.BoxGeometry(L, 0.16, ROAD_W * S), roadMat, L / 2, 0.05, rc * S, false));
    cityGroup.add(mesh(new THREE.BoxGeometry(ROAD_W * S + 1.6, 0.12, L), curbMat, rc * S, 0.03, L / 2, false));
    cityGroup.add(mesh(new THREE.BoxGeometry(ROAD_W * S, 0.16, L), roadMat, rc * S, 0.05, L / 2, false));
  }
  // разметка (прерывистая, дешёвая)
  const dashGeo = new THREE.BoxGeometry(2.2, 0.03, 0.45);
  const dashes = new THREE.InstancedMesh(dashGeo, lineMat, ROAD_COORDS.length * 2 * 90);
  let di = 0;
  for (const rc of ROAD_COORDS) for (let k = 0; k < 9; k++) for (let j = 0; j < 10; j++) {
    const pos = (k * 1800 + 180 + j * 150 + 300) * S;
    if (pos > L - 2) continue;
    if (di >= dashes.count) break;
    dummy.pos.set(pos, 0.16, rc * S); dummy.quat.setFromEuler(new THREE.Euler(0, 0, 0)); dummy.scl.set(1, 1, 1); dummy.pos && dashes.setMatrixAt(di++, makeMat(pos, 0.16, rc * S, 0, 1));
    if (di >= dashes.count) break;
    dashes.setMatrixAt(di++, makeMat(rc * S, 0.16, pos, Math.PI / 2, 1));
  }
  dashes.count = di; dashes.instanceMatrix.needsUpdate = true; cityGroup.add(dashes);

  // здания
  for (const b of buildings) {
    const hgt = Math.max(2.2, (b.height || 40) * S * 1.35);
    const w = b.w * S, d = b.h * S;
    const g = new THREE.Group();
    const bodyMat = new THREE.MeshLambertMaterial({ color: new THREE.Color(b.color || '#7d86bd') });
    const body = mesh(new THREE.BoxGeometry(w, hgt, d), bodyMat, 0, hgt / 2, 0, true);
    g.add(body);
    const roof = mesh(new THREE.BoxGeometry(w * 0.86, 0.35, d * 0.86), lam(b.roof || '#2d2a52'), 0, hgt + 0.17, 0, false);
    g.add(roof);
    // акценты-окна: светящиеся полосы ночью
    if (b.type === 'landmark' || hgt > 4) {
      const stripMat = bas(b.type === 'landmark' ? (b.neon || b.accent || '#ff2e88') : (getNightFactor() > 0.3 ? '#ffd88a' : '#8fb8ff'), { toneMapped: false });
      const strip = mesh(new THREE.BoxGeometry(w * 0.9, 0.16, 0.08), stripMat, 0, hgt * 0.72, d / 2 + 0.05);
      strip.material.transparent = true; strip.material.opacity = b.type === 'landmark' ? 0.95 : 0.55;
      g.add(strip);
    }
    if (b.type === 'landmark' && b.sign) {
      const tex = signTexture(b.sign, b.neon || '#ffd83d');
      const sp = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(w * 0.85, 13), 2.2), new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false }));
      sp.position.set(0, hgt * 0.72, d / 2 + 0.6);
      g.add(sp);
      const pl = new THREE.PointLight(new THREE.Color(b.neon || '#ffd83d'), 26, 42, 1.6);
      pl.position.set(b.x * S, hgt * 0.7 + 1, b.y * S + d / 2 + 2);
      cityGroup.add(pl); neonPoints.push(pl);
    }
    g.position.set(b.x * S, 0, b.y * S);
    g.userData.b = b; g.visible = !b.destroyed;
    cityGroup.add(g); cityRefs.push(g);
  }
  // деревья (instanced)
  const pines = trees.filter(t => t.type === 'pine'), rounds = trees.filter(t => t.type !== 'pine');
  if (pines.length) {
    const im = new THREE.InstancedMesh(new THREE.ConeGeometry(1.15, 3.0, 6), new THREE.MeshLambertMaterial({ color: 0xffffff }), pines.length);
    im.castShadow = true;
    pines.forEach((t, i) => { const s = (t.s || 1) * 1.0; const mm = new THREE.Matrix4().compose(new THREE.Vector3(t.x * S, 1.6 * s, t.y * S), new THREE.Quaternion(), new THREE.Vector3(s, s, s)); im.setMatrixAt(i, mm); im.setColorAt(i, new THREE.Color(i % 3 === 0 ? 0x2f8a5a : 0x24704a)); });
    im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; cityGroup.add(im);
  }
  if (rounds.length) {
    const im = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1.25, 0), new THREE.MeshLambertMaterial({ color: 0xffffff }), rounds.length);
    im.castShadow = true;
    rounds.forEach((t, i) => { const s = (t.s || 1) * 1.0; const mm = new THREE.Matrix4().compose(new THREE.Vector3(t.x * S, 2.1 * s, t.y * S), new THREE.Quaternion(), new THREE.Vector3(s, s, s)); im.setMatrixAt(i, mm); im.setColorAt(i, new THREE.Color(t.type === 'palm' ? 0x3fc47a : (i % 2 ? 0x43b678 : 0x2f9a62))); });
    im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; cityGroup.add(im);
  }
  // фонари
  if (lamps.length) {
    const im = new THREE.InstancedMesh(new THREE.SphereGeometry(0.22, 8, 6), bas('#ffe9a0', { toneMapped: false }), lamps.length);
    lamps.forEach((l, i) => im.setMatrixAt(i, makeMat(l.x * S, 3.0, l.y * S, 0, l.down ? 0.001 : 1)));
    im.instanceMatrix.needsUpdate = true; cityGroup.add(im);
    const pole = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.07, 0.09, 3.0, 5), lam('#4a4560'), lamps.length);
    lamps.forEach((l, i) => pole.setMatrixAt(i, makeMat(l.x * S, 1.5, l.y * S, 0, 1)));
    pole.instanceMatrix.needsUpdate = true; cityGroup.add(pole);
  }
  // билборды
  for (const bd of boards) {
    const tex = signTexture(bd.text, bd.color || '#ff2e88');
    const p = new THREE.Mesh(new THREE.PlaneGeometry(Math.max(4, (bd.w || 140) * S), Math.max(2, (bd.h || 70) * S)), new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false }));
    p.position.set(bd.x * S, 4.2, bd.y * S); p.rotation.y = -(bd.rot || 0) + Math.PI;
    cityGroup.add(p);
    const leg = mesh(new THREE.CylinderGeometry(0.1, 0.12, 4.2, 5), lam('#3a3550'), bd.x * S, 2.1, bd.y * S);
    cityGroup.add(leg);
  }
  // КПП
  for (const cp of checkpoints) {
    const g = new THREE.Group();
    g.add(mesh(new THREE.BoxGeometry(2.0, 2.4, 2.0), lam('#5a6b48'), 0, 1.2, 0, true));
    g.add(mesh(new THREE.BoxGeometry(2.2, 0.35, 2.2), lam('#ffd83d'), 0, 2.55, 0));
    g.add(mesh(new THREE.BoxGeometry(0.16, 3.4, 0.16), lam('#d8d4e8'), 0, 1.7, 2.4));
    g.add(mesh(new THREE.BoxGeometry(2.0, 0.6, 0.1), bas('#ff4863', { toneMapped: false }), 0, 3.3, 2.4));
    g.position.set(cp.x * S, 0, cp.y * S); cityGroup.add(g);
  }
  // экстракты
  for (const ex of extras) {
    const ty = ex.type, g = new THREE.Group();
    const col = ex.color || '#9a94b0';
    if (ty === 'chimney') { g.add(mesh(new THREE.CylinderGeometry(1.1, 1.5, 9, 8), lam(col), 0, 4.5, 0, true)); g.add(mesh(new THREE.CylinderGeometry(1.15, 1.15, 0.5, 8), lam('#ff4863'), 0, 8.8, 0)); }
    else if (ty === 'crane') { g.add(mesh(new THREE.BoxGeometry(0.6, 10, 0.6), lam(col), 0, 5, 0, true)); g.add(mesh(new THREE.BoxGeometry(8, 0.45, 0.5), lam(col), 3.2, 9.8, 0, true)); g.add(mesh(new THREE.BoxGeometry(1.4, 1.0, 1.2), bas('#19e6ff', { toneMapped: false }), 0.4, 9.0, 0)); }
    else if (ty === 'watchtower') { g.add(mesh(new THREE.BoxGeometry(2.2, 4.2, 2.2), lam(col), 0, 2.1, 0, true)); g.add(mesh(new THREE.BoxGeometry(3.0, 0.4, 3.0), lam('#3a4a2e'), 0, 4.35, 0, true)); g.add(mesh(new THREE.BoxGeometry(2.6, 0.5, 2.6), bas('#ffd166', { toneMapped: false, transparent: true, opacity: 0.8 }), 0, 4.75, 0)); }
    else if (ty === 'barrier') { g.add(mesh(new THREE.BoxGeometry(3.2, 0.5, 0.4), lam(col || '#e0a53a'), 0, 0.7, 0, true)); g.add(mesh(new THREE.BoxGeometry(0.2, 0.7, 0.2), lam('#2a2540'), -1.2, 0.35, 0)); g.add(mesh(new THREE.BoxGeometry(0.2, 0.7, 0.2), lam('#2a2540'), 1.2, 0.35, 0)); }
    else if (ty === 'tankStatic' || ty === 'btrStatic') { g.add(mesh(new THREE.BoxGeometry(2.4, 1.1, 4.4), lam(col || '#6d8158'), 0, 0.9, 0, true)); g.add(mesh(new THREE.BoxGeometry(1.5, 0.7, 1.8), lam('#5a6c48'), 0, 1.75, -0.2, true)); g.add(mesh(new THREE.CylinderGeometry(0.13, 0.13, 3.6, 6), lam('#3e4a32'), 0, 1.85, 2.2)); g.rotation.y = Math.PI / 2 - (ex.rot || 0); }
    else if (ty === 'pipe') { const m = mesh(new THREE.CylinderGeometry(0.42, 0.42, 6.5, 8), lam(col), 0, 0.5, 0, true); m.rotation.z = Math.PI / 2; g.add(m); g.rotation.y = -(ex.rot || 0); }
    else { g.add(mesh(box(1.6, 1.6, 1.6), lam(col), 0, 0.8, 0, true)); }
    g.position.set(ex.x * S, 0, ex.y * S); cityGroup.add(g);
  }
  // маркеры пасхалок
  const eggGeo = new THREE.TorusGeometry(0.32, 0.09, 6, 14);
  for (const eg of EGGS) {
    const m = new THREE.Mesh(eggGeo, bas('#ff5fb0', { toneMapped: false, transparent: true, opacity: 0.9 }));
    m.position.set(eg.x * S, 1.2, eg.y * S); m.rotation.x = Math.PI / 2;
    const core = mesh(new THREE.SphereGeometry(0.16, 8, 6), bas('#fff0fa', { toneMapped: false }), 0, 0, 0); m.add(core);
    cityGroup.add(m); eggMeshes.push({ eg, m });
  }
  // пикапы
  for (const p of pickups) {
    const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), bas('#ffd166', { toneMapped: false }));
    m.position.set(p.x * S, 0.8, p.y * S); cityGroup.add(m); pickupMeshes.push({ p, m });
  }
}
function makeMat(x, y, z, ry, s) {
  dummy.pos.set(x, y, z); dummy.scl.set(s, s, s);
  if (ry) dummy.quat.setFromEuler(new THREE.Euler(0, ry, 0)); else dummy.quat.set(0, 0, 0, 1);
  return new THREE.Matrix4().compose(dummy.pos, dummy.quat, dummy.scl);
}

/* ============================================================
   РИГ ИГРОКА (процедурный, по аутфиту)
   ============================================================ */
function buildPlayerRig() {
  if (!THREE) return;
  if (playerRig) { scene.remove(playerRig); playerRig = null; }
  const o = OUTFITS.find(x => x.id === player.outfit) || OUTFITS[0];
  const g = new THREE.Group();
  const shirt = o.shirt, pants = o.pants, skin = o.skin, hair = o.hair;
  const fat = o.puffer ? 1.22 : o.armorVest || o.army ? 1.1 : 1.0;
  // ноги
  const legL = new THREE.Group(), legR = new THREE.Group();
  const legGeo = new THREE.BoxGeometry(0.3, 0.95, 0.34);
  legL.add(mesh(legGeo, lam(pants), 0, -0.47, 0, true)); legR.add(mesh(legGeo, lam(pants), 0, -0.47, 0, true));
  legL.add(mesh(box(0.32, 0.16, 0.46), lam('#1a1526'), 0, -0.93, 0.08)); legR.add(mesh(box(0.32, 0.16, 0.46), lam('#1a1526'), 0, -0.93, 0.08));
  legL.position.set(-0.2 * fat, 1.0, 0); legR.position.set(0.2 * fat, 1.0, 0);
  g.add(legL); g.add(legR);
  // торс
  const torso = mesh(new THREE.BoxGeometry(0.78 * fat, 1.0, 0.46 * fat), lam(shirt), 0, 1.5, 0, true);
  g.add(torso);
  if (o.puffer) {
    const fur = mesh(box(0.86, 0.2, 0.56), lam('#e0d6c6'), 0, 2.02, 0); g.add(fur);
    for (let k = 0; k < 3; k++) g.add(mesh(box(0.8 * fat, 0.05, 0.5 * fat), lam('#2a1444'), 0, 1.25 + k * 0.26, 0));
  }
  if (o.armorVest || o.army) g.add(mesh(new THREE.BoxGeometry(0.84 * fat, 0.68, 0.54 * fat), lam(o.army ? '#55663f' : '#2c3a5c'), 0, 1.55, 0.01, true));
  if (o.whiteShirt) g.add(mesh(box(0.28, 0.5, 0.05), lam('#f6f2ff'), 0, 1.72, 0.25 * fat));
  if (o.tie || o.bowtie) g.add(mesh(box(0.1, 0.42, 0.05), lam(o.bowtie ? '#ff2e88' : '#140b2b'), 0, 1.66, 0.26 * fat));
  if (o.goldTrim || o.goldSuit) g.add(mesh(box(0.8 * fat, 0.08, 0.5 * fat), lam('#ffd83d'), 0, 1.12, 0));
  if (o.chains) { const ch = mesh(new THREE.TorusGeometry(0.2, 0.035, 6, 14), lam('#ffd83d'), 0, 1.86, 0.27 * fat); ch.rotation.x = 0.25; g.add(ch); }
  if (o.neonStripes) { g.add(mesh(box(0.06, 0.96, 0.03), bas('#19e6ff', { toneMapped: false }), -0.22, 1.5, 0.26)); g.add(mesh(box(0.06, 0.96, 0.03), bas('#ff2e88', { toneMapped: false }), 0.22, 1.5, 0.26)); }
  if (o.hawaii) for (let i = 0; i < 6; i++) g.add(mesh(box(0.12, 0.12, 0.04), lam(i % 2 ? '#ffe066' : '#ff2e88'), -0.26 + (i % 3) * 0.26, 1.3 + Math.floor(i / 3) * 0.36, 0.245 * fat));
  // руки
  const armL = new THREE.Group(), armR = new THREE.Group();
  const armGeo = new THREE.BoxGeometry(0.24, 0.85, 0.28);
  armL.add(mesh(armGeo, lam(shirt), 0, -0.4, 0, true)); armR.add(mesh(armGeo, lam(shirt), 0, -0.4, 0, true));
  armL.add(mesh(box(0.22, 0.18, 0.24), lam(skin), 0, -0.86, 0)); armR.add(mesh(box(0.22, 0.18, 0.24), lam(skin), 0, -0.86, 0));
  armL.position.set(-0.52 * fat, 1.94, 0); armR.position.set(0.52 * fat, 1.94, 0);
  g.add(armL); g.add(armR);
  if (o.goldShoulders) { g.add(mesh(box(0.34, 0.12, 0.4), lam('#ffd83d'), -0.52 * fat, 2.02, 0)); g.add(mesh(box(0.34, 0.12, 0.4), lam('#ffd83d'), 0.52 * fat, 2.02, 0)); }
  // голова
  const head = new THREE.Group(); head.position.set(0, 2.36, 0);
  head.add(mesh(new THREE.SphereGeometry(0.29, 12, 10), lam(skin), 0, 0, 0, true));
  // волосы
  head.add(mesh(new THREE.SphereGeometry(0.305, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), lam(hair), 0, 0.03, -0.02));
  if (o.fedora) { head.add(mesh(new THREE.CylinderGeometry(0.46, 0.5, 0.07, 12), lam('#1a1424'), 0, 0.22, 0)); head.add(mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.28, 12), lam('#2a2038'), 0, 0.36, 0)); }
  if (o.copCap || o.cap) { head.add(mesh(box(0.56, 0.16, 0.56), lam(o.copCap ? '#25407a' : shirt), 0, 0.24, 0)); head.add(mesh(box(0.5, 0.05, 0.24), lam(o.copCap ? '#16284a' : shadeHex(shirt, 0.7)), 0, 0.2, 0.34)); head.add(mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.04, 8), lam('#ffd83d'), 0, 0.28, 0.28)); }
  if (o.beret || o.army) { head.add(mesh(new THREE.SphereGeometry(0.33, 10, 6), lam('#5b6b45'), 0.03, 0.18, 0)); head.add(mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.03, 8), lam('#ffd83d'), 0, 0.24, 0.28)); }
  if (o.crown) {
    const crown = mesh(new THREE.CylinderGeometry(0.3, 0.34, 0.22, 8, 1, true), lam('#ffd83d'), 0, 0.36, 0); g.add && head.add(crown);
    for (let k = 0; k < 5; k++) { const a = k / 5 * Math.PI * 2; head.add(mesh(new THREE.ConeGeometry(0.07, 0.2, 4), lam('#ffd83d'), Math.cos(a) * 0.3, 0.54, Math.sin(a) * 0.3)); }
  }
  if (o.glasses || o.neonGlasses || o.visor) {
    const gm = bas(o.neonGlasses ? '#ff2e88' : o.visor ? '#19e6ff' : '#141024', { toneMapped: false, transparent: true, opacity: o.visor ? 0.78 : 0.92 });
    head.add(mesh(box(0.48, o.visor ? 0.16 : 0.1, 0.06), gm, 0, 0.03, 0.27));
  }
  if (o.army || o.patch42 || o.badge) head.add(mesh(box(0.2, 0.06, 0.04), lam('#ffd83d'), 0, -0.16, 0.27));
  g.add(head);
  // плащ
  if (o.cape) {
    const capeMat = new THREE.MeshLambertMaterial({ color: new THREE.Color(o.capeColor || '#7a1f2e'), side: THREE.DoubleSide });
    const cape = mesh(new THREE.PlaneGeometry(0.95, 1.35), capeMat, 0, 1.45, -0.32, true);
    cape.rotation.x = 0.14; g.add(cape); g.userData.cape = cape;
  }
  // пушка в правой руке
  const gun = new THREE.Group();
  gun.add(mesh(box(0.12, 0.16, 0.75), lam('#2a2540'), 0, -0.92, 0.32));
  gun.add(mesh(box(0.08, 0.26, 0.12), lam('#1a1628'), 0, -1.04, 0.02));
  armR.add(gun);
  let blade = null;
  if (o.sigma) { /* золотая аура */ }
  g.userData = Object.assign(g.userData || {}, { legL, legR, armL, armR, head, torso, gun, cape: g.userData.cape || null, blade, out: o.id });
  g.scale.setScalar(1.05);
  scene.add(g);
  playerRig = g; rig = g.userData;
}
function shadeHex(hex, f) {
  if (typeof hex !== 'string' || hex[0] !== '#' || hex.length < 7) return hex || '#555';
  const n = parseInt(hex.slice(1, 7), 16); const r = Math.min(255, Math.round(((n >> 16) & 255) * f)), g = Math.min(255, Math.round(((n >> 8) & 255) * f)), b = Math.min(255, Math.round((n & 255) * f));
  return '#' + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1);
}
function updatePlayerRig(dt, t) {
  if (!playerRig || !rig) return;
  if (player.vehicle) { playerRig.visible = false; return; }
  playerRig.visible = true;
  const alt = player.flying ? 0.4 + player.z * S * 1.2 : 0;
  playerRig.position.set(player.x * S, alt, player.y * S);
  playerRig.rotation.y = Math.PI / 2 - (player.aimAngle ?? player.angle);
  const ph = player.walkPhase || 0, mv = player.moving ? 1 : 0.12;
  const amp = (player.sprinting ? 0.85 : 0.6) * mv * (player.flying ? 0.15 : 1);
  rig.legL.rotation.x = Math.sin(ph) * amp;
  rig.legR.rotation.x = -Math.sin(ph) * amp;
  rig.armL.rotation.x = -Math.sin(ph) * amp * 0.8;
  let armR = Math.sin(ph) * amp * 0.4 - 0.35;
  if (player.punchAnim > 0) armR = -1.6 * Math.min(1, player.punchAnim);
  rig.armR.rotation.x = armR;
  if (rig.cape) rig.cape.rotation.x = 0.14 + Math.sin(t * 3 + ph) * 0.08 + (player.flying ? 0.5 : 0) + Math.min(0.5, Math.hypot(player.vx || 0, player.vy || 0) * 0.002);
  const w = getActiveWeapon();
  const useGun = w && w.kind !== 'melee' && w.kind !== 'throw' && w.kind !== 'fists';
  rig.gun.visible = !!useGun;
  rig.armR.rotation.x = useGun ? -1.25 : armR;
  if (player.recoil > 0.05 && useGun) rig.armR.rotation.x += player.recoil * 0.18;
  if (player.emoteT > 0) { rig.armL.rotation.z = Math.sin(t * 9) * 0.6; rig.armR.rotation.z = -0.8; } else { rig.armL.rotation.z = 0; rig.armR.rotation.z = 0; }
  if (player.spawnProtect > 0) playerRig.scale.setScalar(1.05 + Math.sin(t * 8) * 0.02); else playerRig.scale.setScalar(1.05);
}

/* ============================================================
   ЧАСТЬ 2: МАШИНЫ, ТОЛПА, ЭФФЕКТЫ, КАМЕРА, РЕНДЕР
   ============================================================ */
let zeroMat = null, styleExpMul = 1, tmpCol = null;

function setupEffects() {
  zeroMat = new THREE.Matrix4().makeScale(0.001, 0.001, 0.001);
  tmpCol = new THREE.Color();
  // --- вертолёт ---
  if (!heliGroup) {
    heliGroup = new THREE.Group();
    heliGroup.add(mesh(box(1.7, 1.1, 3.2), lam('#22305c'), 0, 0, 0, true));
    heliGroup.add(mesh(box(1.35, 0.7, 1.2), bas('#9fd8ff', { transparent: true, opacity: 0.82 }), 0, 0.1, 1.15));
    heliGroup.add(mesh(box(0.28, 0.4, 2.4), lam('#22305c'), 0, 0.2, -2.6));
    const rotor = new THREE.Group();
    rotor.add(mesh(box(7.4, 0.06, 0.24), lam('#c8d0e8'), 0, 0, 0));
    rotor.add(mesh(box(0.24, 0.06, 7.4), lam('#c8d0e8'), 0, 0, 0));
    rotor.position.set(0, 0.86, 0); heliGroup.add(rotor); heliGroup.userData.rotor = rotor;
    const sMat = [new THREE.MeshBasicMaterial({ color: 0xff2e5a, toneMapped: false }), new THREE.MeshBasicMaterial({ color: 0x3a8dff, toneMapped: false })];
    heliGroup.add(mesh(box(0.22, 0.18, 0.22), sMat[0], -1.1, 0.5, 0.6));
    heliGroup.add(mesh(box(0.22, 0.18, 0.22), sMat[1], 1.1, 0.5, 0.6));
    heliGroup.userData.sirenMats = sMat;
    scene.add(heliGroup);
  }
  // --- пули ---
  if (!bulletLines) {
    const g = new THREE.BufferGeometry();
    bulletPos = new Float32Array(300 * 2 * 3);
    g.setAttribute('position', new THREE.BufferAttribute(bulletPos, 3));
    bulletLines = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xfff3a0, transparent: true, opacity: 0.95, toneMapped: false }));
    bulletLines.frustumCulled = false; scene.add(bulletLines);
  }
  // --- частицы ---
  if (!partPoints) {
    const g = new THREE.BufferGeometry();
    partPos = new Float32Array(900 * 3); partCol = new Float32Array(900 * 3);
    g.setAttribute('position', new THREE.BufferAttribute(partPos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(partCol, 3));
    partPoints = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.34, vertexColors: true, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    partPoints.frustumCulled = false; scene.add(partPoints);
  }
  // --- огонь ---
  if (!fireMeshes.length) {
    const fm = bas('#ff8a3d', { toneMapped: false, transparent: true, opacity: 0.82 });
    const fg = new THREE.SphereGeometry(0.5, 8, 6);
    for (let i = 0; i < 18; i++) { const m = mesh(fg, fm, 0, -50, 0); scene.add(m); fireMeshes.push(m); }
  }
  // --- снаряды ---
  if (!projMeshes.length) {
    const pg = new THREE.SphereGeometry(0.18, 8, 6);
    for (let i = 0; i < 20; i++) { const m = mesh(pg, new THREE.MeshBasicMaterial({ color: 0xffd83d, toneMapped: false }), 0, -50, 0); scene.add(m); projMeshes.push(m); }
  }
  // --- лазер ---
  if (!laserLine) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
    laserLine = new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0xff2e88, transparent: true, opacity: 0.92, toneMapped: false }));
    laserLine.frustumCulled = false; laserLine.visible = false; scene.add(laserLine);
  }
  // --- инстансы: прохожие ---
  if (!pedInst) {
    const cap = Math.max(1, Math.min(MAX_PEDS, 160));
    pedInst = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.27, 0.72, 3, 8), new THREE.MeshLambertMaterial({ color: 0xffffff }), cap);
    pedInst.castShadow = true; pedInst.frustumCulled = false; scene.add(pedInst);
    pedHeadInst = new THREE.InstancedMesh(new THREE.SphereGeometry(0.24, 8, 6), new THREE.MeshLambertMaterial({ color: 0xffffff }), cap);
    pedHeadInst.frustumCulled = false; scene.add(pedHeadInst);
  }
  // --- инстансы: копы / солдаты / бандиты / боссы ---
  if (!footInst) {
    footInst = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.3, 0.76, 3, 8), new THREE.MeshLambertMaterial({ color: 0xffffff }), FOOT_CAP);
    footInst.castShadow = true; footInst.frustumCulled = false; scene.add(footInst);
    footHeadInst = new THREE.InstancedMesh(new THREE.SphereGeometry(0.25, 8, 6), new THREE.MeshLambertMaterial({ color: 0xffffff }), FOOT_CAP);
    footHeadInst.frustumCulled = false; scene.add(footHeadInst);
  }
  // --- инстансы: армия 42 (count всегда 42) ---
  if (!armyInst) {
    const body = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.3, 0.78, 3, 8), new THREE.MeshLambertMaterial({ color: 0xffffff }), 42);
    body.castShadow = true; body.frustumCulled = false; scene.add(body);
    const head = new THREE.InstancedMesh(new THREE.SphereGeometry(0.24, 8, 6), new THREE.MeshLambertMaterial({ color: 0xf0c8a0 }), 42);
    head.frustumCulled = false; scene.add(head);
    for (let i = 0; i < 42; i++) {
      body.setColorAt(i, tmpCol.set(i % 2 ? 0x6f8055 : 0x627349));
      head.setColorAt(i, tmpCol.set('#f0c8a0'));
      body.setMatrixAt(i, zeroMat); head.setMatrixAt(i, zeroMat);
    }
    body.instanceMatrix.needsUpdate = true; head.instanceMatrix.needsUpdate = true;
    if (body.instanceColor) body.instanceColor.needsUpdate = true;
    if (head.instanceColor) head.instanceColor.needsUpdate = true;
    armyInst = { body, head };
  }
}

/* ============================================================
   МАШИНЫ
   ============================================================ */
function buildVehicleGroup(v) {
  const t = VEHICLE_TYPES[v.type] || VEHICLE_TYPES.sedan;
  const W = Math.max(0.9, (v.w || t.w) * S), L = Math.max(1.6, (v.h || t.h) * S);
  const H = Math.max(0.95, t.height3D || 1.5);
  const g = new THREE.Group();
  const rawCol = v.police ? '#f2f0ff' : (v.color || (t.colors && t.colors[0]) || '#8d9bb0');
  const cTmp = new THREE.Color(rawCol), cLum = cTmp.r * 0.299 + cTmp.g * 0.587 + cTmp.b * 0.114;
  const col = cLum < 0.42 ? shadeHex(rawCol, Math.min(2.1, 0.8 / Math.max(0.14, cLum))) : rawCol;
  const paint = new THREE.MeshLambertMaterial({ color: new THREE.Color(col) });
  const paintD = new THREE.MeshLambertMaterial({ color: new THREE.Color(shadeHex(col, 0.72)) });
  const dark = lam('#15121f'), glass = new THREE.MeshLambertMaterial({ color: 0x1d3158, emissive: 0x0a1630, emissiveIntensity: 0.7 });
  const gold = lam('#ffd83d'), tire = lam('#12101c'), hub = lam('#8a90a8');
  const glowHead = bas('#fff3c0', { toneMapped: false }), glowTail = bas('#ff3344', { toneMapped: false });
  const wheels = [], sirenMats = [];
  const add = (geo, mat, x, y, z, sh) => { const m = mesh(geo, mat, x, y, z, sh); g.add(m); return m; };
  const addWheel = (x, z, r, w) => {
    const wg = new THREE.Group();
    const ty = mesh(new THREE.CylinderGeometry(r, r, w, 10), tire, 0, 0, 0); ty.rotation.z = Math.PI / 2; wg.add(ty);
    const hb = mesh(new THREE.CylinderGeometry(r * 0.52, r * 0.52, w + 0.04, 8), hub, 0, 0, 0); hb.rotation.z = Math.PI / 2; wg.add(hb);
    wg.position.set(x, r, z); g.add(wg); wheels.push(wg);
  };
  const ty = v.type;
  const wheelR = ty === 'tank' ? 0.36 : ty === 'btr' ? 0.4 : ty === 'truck' ? 0.38 : ty === 'moto' ? 0.3 : ty === 'sport' ? 0.3 : 0.32;

  if (ty === 'tank') {
    add(box(0.52, 0.72, L * 0.98), dark, -(W / 2 - 0.22), 0.42, 0, true);
    add(box(0.52, 0.72, L * 0.98), dark, (W / 2 - 0.22), 0.42, 0, true);
    add(box(W * 0.62, 0.62, L * 0.9), paint, 0, 0.68, 0, true);
    const tur = add(new THREE.CylinderGeometry(W * 0.24, W * 0.28, 0.42, 8), paintD, 0, 1.14, -L * 0.04, true);
    const brl = add(new THREE.CylinderGeometry(0.07, 0.075, L * 0.62, 6), paintD, 0, 1.16, L * 0.32); brl.rotation.x = Math.PI / 2;
    add(box(0.3, 0.1, 0.3), gold, 0, 1.38, -L * 0.04);
    add(box(0.3, 0.1, 0.06), glowHead, -W * 0.26, 0.74, L * 0.452); add(box(0.3, 0.1, 0.06), glowHead, W * 0.26, 0.74, L * 0.452);
    add(box(0.26, 0.08, 0.05), glowTail, -W * 0.24, 0.74, -L * 0.452); add(box(0.26, 0.08, 0.05), glowTail, W * 0.24, 0.74, -L * 0.452);
  } else if (ty === 'btr') {
    for (const z of [-L * 0.36, -L * 0.14, L * 0.14, L * 0.36]) for (const sx of [-1, 1]) addWheel(sx * (W / 2 - 0.02), z, wheelR, 0.26);
    add(box(W * 0.86, 0.72, L * 0.92), paint, 0, 0.66, 0, true);
    add(box(W * 0.66, 0.3, L * 0.72), paintD, 0, 1.12, -L * 0.02, true);
    add(new THREE.CylinderGeometry(0.38, 0.44, 0.3, 8), paintD, 0, 1.4, -L * 0.02);
    const brl = add(new THREE.CylinderGeometry(0.055, 0.06, L * 0.42, 6), paintD, 0, 1.42, L * 0.2); brl.rotation.x = Math.PI / 2;
    add(box(W * 0.5, 0.16, 0.06), glowHead, 0, 0.72, L * 0.462);
    add(box(0.3, 0.14, 0.05), glass, 0, 0.96, L * 0.44);
  } else if (ty === 'truck') {
    for (const z of [-L * 0.34, -L * 0.16, L * 0.34]) for (const sx of [-1, 1]) addWheel(sx * (W / 2 - 0.08), z, wheelR, 0.24);
    add(box(W, 1.0, L * 0.62), paint, 0, 1.12, -L * 0.17, true);
    add(box(W * 1.01, 0.14, L * 0.62), gold, 0, 1.4, -L * 0.17);
    add(box(W * 0.9, 0.86, L * 0.3), paintD, 0, 0.94, L * 0.33, true);
    add(box(W * 0.8, 0.34, 0.06), glass, 0, 1.16, L * 0.482);
    add(box(0.26, 0.14, 0.06), glowHead, -W * 0.32, 0.62, L * 0.482); add(box(0.26, 0.14, 0.06), glowHead, W * 0.32, 0.62, L * 0.482);
    add(box(0.26, 0.12, 0.05), glowTail, -W * 0.34, 0.8, -L * 0.482); add(box(0.26, 0.12, 0.05), glowTail, W * 0.34, 0.8, -L * 0.482);
  } else if (ty === 'moto') {
    addWheel(0, L * 0.36, wheelR, 0.14); addWheel(0, -L * 0.36, wheelR, 0.14);
    add(box(W * 0.56, 0.34, L * 0.66), paint, 0, 0.64, 0, true);
    add(box(W * 0.4, 0.2, L * 0.3), paintD, 0, 0.9, L * 0.14);
    add(box(0.34, 0.62, 0.3), lam('#2a2540'), 0, 1.2, -L * 0.08, true);
    add(new THREE.SphereGeometry(0.15, 8, 6), lam(col), 0, 1.62, -L * 0.08);
    add(box(0.16, 0.1, 0.06), glowHead, 0, 0.8, L * 0.45);
    add(box(0.12, 0.08, 0.05), glowTail, 0, 0.76, -L * 0.45);
  } else {
    const suv = ty === 'pajero' || ty === 'uaz';
    const ww = ty === 'sport' ? 0.27 : 0.23;
    for (const z of [-L * 0.31, L * 0.31]) for (const sx of [-1, 1]) addWheel(sx * (W / 2 - 0.05), z, wheelR, ww);
    const lowH = H * 0.42;
    add(box(W, lowH, L), paint, 0, 0.34 + lowH / 2, 0, true);
    const cabL = L * (ty === 'pickup' ? 0.42 : suv ? 0.6 : ty === 'limo' ? 0.64 : 0.5);
    const cabZ = ty === 'pickup' ? L * 0.13 : ty === 'limo' ? -L * 0.03 : -L * 0.03;
    const cabH = H * 0.36;
    const cabY = 0.34 + lowH + cabH / 2 - 0.02;
    add(box(W * 0.84, cabH, cabL), paint, 0, cabY, cabZ, true);
    add(box(W * 0.75, cabH * 0.6, 0.06), glass, 0, cabY + 0.02, cabZ + cabL / 2 + 0.012);
    add(box(W * 0.75, cabH * 0.55, 0.06), glass, 0, cabY + 0.02, cabZ - cabL / 2 - 0.012);
    if (ty === 'pickup') {
      add(box(0.07, H * 0.3, L * 0.36), paintD, -W * 0.455, 0.34 + lowH + H * 0.14, -L * 0.3, true);
      add(box(0.07, H * 0.3, L * 0.36), paintD, W * 0.455, 0.34 + lowH + H * 0.14, -L * 0.3, true);
      add(box(W * 0.95, H * 0.3, 0.07), paintD, 0, 0.34 + lowH + H * 0.14, -L * 0.47, true);
    }
    if (ty === 'sport') {
      add(box(0.08, 0.3, 0.1), dark, -W * 0.36, 0.34 + lowH + cabH + 0.13, -L * 0.44);
      add(box(0.08, 0.3, 0.1), dark, W * 0.36, 0.34 + lowH + cabH + 0.13, -L * 0.44);
      add(box(W * 1.04, 0.07, 0.36), dark, 0, 0.34 + lowH + cabH + 0.3, -L * 0.44, true);
      add(box(W * 0.9, 0.05, 0.3), dark, 0, 0.28, L * 0.52);
    }
    if (ty === 'taxi') {
      add(box(0.52, 0.2, 0.24), bas('#ffd166', { toneMapped: false }), 0, 0.34 + lowH + cabH + 0.12, cabZ);
      add(box(W * 1.005, 0.08, L * 0.16), dark, 0, 0.34 + lowH * 0.55, 0);
    }
    if (ty === 'pajero') {
      add(box(W * 0.98, 0.06, L * 0.88), gold, 0, 0.42, 0);
      const spare = add(new THREE.CylinderGeometry(0.3, 0.3, 0.16, 10), tire, 0, 0.9, -L / 2 - 0.08); spare.rotation.x = Math.PI / 2;
      add(box(W * 0.72, 0.07, L * 0.36), dark, 0, 0.34 + lowH + cabH + 0.06, cabZ);
      add(box(W * 0.92, 0.13, 0.1), lam('#c8d0e0'), 0, 0.52, L / 2 + 0.04);
    }
    if (ty === 'uaz') {
      const spare = add(new THREE.CylinderGeometry(0.28, 0.28, 0.14, 10), tire, 0, 0.95, -L / 2 - 0.07); spare.rotation.x = Math.PI / 2;
      add(new THREE.CylinderGeometry(0.26, 0.3, 0.16, 8), paintD, 0, 0.34 + lowH + cabH + 0.08, -L * 0.08);
      const brl = add(new THREE.CylinderGeometry(0.045, 0.05, L * 0.34, 6), lam('#3a4030'), 0, 0.34 + lowH + cabH + 0.12, L * 0.06); brl.rotation.x = Math.PI / 2;
    }
    if (ty === 'limo') {
      add(box(W * 0.985, 0.06, L * 0.96), gold, 0, 0.42, 0);
      add(box(W * 0.86, 0.06, L * 0.64), glass, 0, 0.34 + lowH + cabH * 0.94, cabZ);
      add(box(0.05, 0.5, 0.05), gold, -W * 0.25, 1.35, L * 0.36);
      add(box(0.05, 0.5, 0.05), gold, W * 0.25, 1.35, L * 0.36);
    }
    add(box(0.24, 0.13, 0.06), glowHead, -W * 0.32, 0.34 + lowH * 0.62, L / 2 + 0.01);
    add(box(0.24, 0.13, 0.06), glowHead, W * 0.32, 0.34 + lowH * 0.62, L / 2 + 0.01);
    add(box(0.22, 0.1, 0.05), glowTail, -W * 0.32, 0.34 + lowH * 0.62, -L / 2 - 0.01);
    add(box(0.22, 0.1, 0.05), glowTail, W * 0.32, 0.34 + lowH * 0.62, -L / 2 - 0.01);
    if (v.police || ty === 'limo' || v.convoy || v.ally) {
      const topY = 0.34 + lowH + cabH + 0.16;
      const mR = new THREE.MeshBasicMaterial({ color: 0xff2e5a, toneMapped: false });
      const mB = new THREE.MeshBasicMaterial({ color: 0x3a8dff, toneMapped: false });
      add(box(0.12, 0.12, 0.24), mR, -0.2, topY, cabZ + (ty === 'limo' ? L * 0.12 : 0.02));
      add(box(0.12, 0.12, 0.24), mB, 0.2, topY, cabZ + (ty === 'limo' ? L * 0.12 : 0.02));
      if (v.police) { add(box(0.62, 0.07, 0.28), dark, 0, topY - 0.09, cabZ); sirenMats.push(mR, mB); }
      else if (ty === 'limo' || v.isBoss) sirenMats.push(mR, mB);
    }
  }
  if (v.ally) { add(box(W * 1.02, 0.06, 0.1), gold, 0, 0.28, L / 2 + 0.02); add(box(W * 1.02, 0.06, 0.1), gold, 0, 0.28, -L / 2 - 0.02); }
  g.userData = { wheels, sirenMats, v };
  return g;
}

function updateVehicles(dt, t) {
  const seen = new Set();
  for (const v of vehicles) {
    if (v.removed) continue;
    if (v.dead && (v.deadT || 0) > 13) continue;
    let g = vehGroups.get(v);
    if (!g) { g = buildVehicleGroup(v); scene.add(g); vehGroups.set(v, g); }
    seen.add(v);
    g.position.set(v.x * S, v.dead ? -0.18 : 0, v.y * S);
    g.rotation.set(v.dead ? 0.1 : 0, Math.PI / 2 - (v.angle || 0), v.dead ? 0.12 : 0);
    const spin = (v.wheelSpin || 0) * 0.08 + (v.speed || 0) * dt * 0.06;
    for (const w of g.userData.wheels) w.rotation.x = spin;
    const sm = g.userData.sirenMats;
    if (sm && sm.length >= 2) {
      const ph = Math.floor(t * 7) % 2;
      sm[0].color.setHex(ph ? 0xff2e5a : 0x3a8dff);
      sm[1].color.setHex(ph ? 0x3a8dff : 0xff2e5a);
    }
  }
  for (const [k, g] of vehGroups) {
    if (!seen.has(k)) { if (g.parent) g.parent.remove(g); vehGroups.delete(k); }
  }
}

/* ============================================================
   ТОЛПА, КОПЫ, АРМИЯ
   ============================================================ */
function footColor(p) {
  if (p.boss === 'terminator') return '#4a5068';
  if (p.faction === 'boss' || p.faction === 'army' || p.ally || p.faction === 'ally') return '#6f8055';
  if (p.faction === 'arena') return '#ffb81f';
  if (p.faction === 'gang') return p.color || '#3a1c5c';
  return '#2b4a8a';
}
function updateCrowd(dt, t) {
  if (!pedInst || !zeroMat) return;
  // прохожие
  const pn = Math.min(peds.length, pedInst.instanceMatrix.count);
  pedInst.count = Math.min(peds.length, MAX_PEDS);
  pedHeadInst.count = pedInst.count;
  for (let i = 0; i < pn; i++) {
    const p = peds[i];
    if (p.dead) { pedInst.setMatrixAt(i, zeroMat); pedHeadInst.setMatrixAt(i, zeroMat); continue; }
    const bob = Math.sin((p.walkPhase || 0) * 2) * 0.05;
    const wob = p.panic ? Math.sin(t * 16 + i) * 0.08 : 0;
    pedInst.setMatrixAt(i, makeMat(p.x * S, 0.92 + bob, p.y * S, Math.PI / 2 - (p.angle || 0), 1));
    pedHeadInst.setMatrixAt(i, makeMat(p.x * S, 1.72 + bob + wob, p.y * S, 0, 1));
    pedInst.setColorAt(i, tmpCol.set(p.shirt || '#19e6ff'));
    pedHeadInst.setColorAt(i, tmpCol.set(p.skin || '#f6cda8'));
  }
  pedInst.instanceMatrix.needsUpdate = true; pedHeadInst.instanceMatrix.needsUpdate = true;
  if (pedInst.instanceColor) pedInst.instanceColor.needsUpdate = true;
  if (pedHeadInst.instanceColor) pedHeadInst.instanceColor.needsUpdate = true;
  // копы / солдаты / боссы
  if (footInst) {
    const fn = Math.min(footCops.length, FOOT_CAP);
    footInst.count = fn; footHeadInst.count = fn;
    for (let i = 0; i < fn; i++) {
      const p = footCops[i];
      if (p.dead) { footInst.setMatrixAt(i, zeroMat); footHeadInst.setMatrixAt(i, zeroMat); continue; }
      const sc = Math.max(0.6, p.scale || 1);
      const bob = Math.sin((p.walkPhase || 0) * 2) * 0.05 * sc;
      footInst.setMatrixAt(i, makeMat(p.x * S, 0.95 * sc + bob, p.y * S, Math.PI / 2 - (p.angle || 0), sc));
      footHeadInst.setMatrixAt(i, makeMat(p.x * S, (1.76 + Math.sin(t * 10 + i) * (p.stunT > 0 ? 0.12 : 0)) * sc + bob, p.y * S, 0, sc));
      footInst.setColorAt(i, tmpCol.set(footColor(p)));
      footHeadInst.setColorAt(i, tmpCol.set(p.boss === 'terminator' ? '#9aa2bd' : (p.skin || '#f6cda8')));
    }
    footInst.instanceMatrix.needsUpdate = true; footHeadInst.instanceMatrix.needsUpdate = true;
    if (footInst.instanceColor) footInst.instanceColor.needsUpdate = true;
    if (footHeadInst.instanceColor) footHeadInst.instanceColor.needsUpdate = true;
  }
  // Армия 42: count всегда 42, лишние слоты спрятаны масштабом
  if (armyInst) {
    const body = armyInst.body, head = armyInst.head;
    for (let i = 0; i < 42; i++) {
      const a = army[i];
      if (!a) { body.setMatrixAt(i, zeroMat); head.setMatrixAt(i, zeroMat); continue; }
      const bob = Math.sin((a.walkPhase || 0) * 2 + i) * 0.06;
      const yaw = Math.PI / 2 - (a.angle || 0);
      body.setMatrixAt(i, makeMat(a.x * S, 0.95 + bob, a.y * S, yaw, 1));
      head.setMatrixAt(i, makeMat(a.x * S, 1.78 + bob, a.y * S, yaw, 1));
    }
    body.count = 42; if (head) head.count = 42;
    body.instanceMatrix.needsUpdate = true; if (head) head.instanceMatrix.needsUpdate = true;
  }
}

/* ============================================================
   ЭФФЕКТЫ
   ============================================================ */
const PROJ_COL = { golda: 0xffd83d, rocket: 0xffe9a0, shell: 0xffb14a, molotov: 0xff8a3d, grenade: 0x43e08a };
function updateFx(dt, t) {
  // город
  for (const g of cityRefs) { const b = g.userData.b; if (b) g.visible = !b.destroyed; }
  if (waterMesh) waterMesh.position.y = 0.06 + Math.sin(t * 1.2) * 0.035;
  // пасхалки
  for (const { eg, m } of eggMeshes) {
    const on = !eggsFound.includes(eg.id);
    m.visible = on;
    if (on) { m.position.set(eg.x * S, 1.25 + Math.sin(t * 2.6 + eg.x) * 0.14, eg.y * S); m.rotation.y = t * 1.5 + eg.x; }
  }
  // пикапы
  for (const { p, m } of pickupMeshes) {
    m.visible = !!p.active;
    if (p.active) { m.position.set(p.x * S, 0.85 + Math.sin(t * 3 + (p.id || 0)) * 0.16, p.y * S); m.rotation.y = t * 2.2; }
  }
  // вертолёт
  if (heliGroup) {
    heliGroup.visible = !!heli.active;
    if (heli.active) {
      heliGroup.position.set(heli.x * S, 7.6 + Math.sin(t * 2) * 0.35, heli.y * S);
      heliGroup.rotation.y = Math.PI / 2 - (heli.angle || 0);
      if (heliGroup.userData.rotor) heliGroup.userData.rotor.rotation.y = heli.rotor || t * 22;
      const sm = heliGroup.userData.sirenMats;
      if (sm) { const ph = Math.floor(t * 6) % 2; sm[0].color.setHex(ph ? 0xff2e5a : 0x3a8dff); sm[1].color.setHex(ph ? 0x3a8dff : 0xff2e5a); }
    }
  }
  // пули
  if (bulletLines) {
    let n = 0;
    for (const b of bullets) {
      if (n >= 300) break;
      const k = n * 6, vx = b.vx || 0, vy = b.vy || 0;
      bulletPos[k] = (b.x - vx * 0.022) * S; bulletPos[k + 1] = 1.05; bulletPos[k + 2] = (b.y - vy * 0.022) * S;
      bulletPos[k + 3] = b.x * S; bulletPos[k + 4] = 1.05; bulletPos[k + 5] = b.y * S;
      n++;
    }
    bulletLines.geometry.setDrawRange(0, n * 2);
    bulletLines.geometry.attributes.position.needsUpdate = true;
  }
  // частицы
  if (partPoints) {
    let n = 0;
    for (const p of particles) {
      if (n >= 900) break;
      const k = n * 3, kk = n * 3;
      partPos[k] = p.x * S; partPos[k + 1] = 0.55 + (p.z || 0) * S; partPos[k + 2] = p.y * S;
      tmpCol.set(p.color || '#ffffff');
      partCol[kk] = tmpCol.r; partCol[kk + 1] = tmpCol.g; partCol[kk + 2] = tmpCol.b;
      n++;
    }
    partPoints.geometry.setDrawRange(0, n);
    partPoints.geometry.attributes.position.needsUpdate = true;
    partPoints.geometry.attributes.color.needsUpdate = true;
  }
  // огонь
  for (let i = 0; i < fireMeshes.length; i++) {
    const f = fires[i], m = fireMeshes[i];
    if (!f) { m.visible = false; continue; }
    const s = Math.max(0.45, (f.r || 40) * S * 0.55) * (0.82 + 0.24 * Math.sin(t * 15 + i * 1.7));
    m.visible = true; m.position.set(f.x * S, s * 0.4, f.y * S); m.scale.set(s, s * 1.25, s);
  }
  // снаряды
  for (let i = 0; i < projMeshes.length; i++) {
    const p = projectiles[i], m = projMeshes[i];
    if (!p) { m.visible = false; continue; }
    m.visible = true;
    const h = p.z > 0 ? p.z * S : 0.55;
    m.position.set(p.x * S, 0.6 + h, p.y * S);
    const s = p.kind === 'golda' ? 1.9 : p.kind === 'rocket' || p.kind === 'shell' ? 1.3 : 1.0;
    m.scale.setScalar(s);
    m.material.color.setHex(PROJ_COL[p.kind] ?? (p.gold ? 0xffd83d : 0x43e08a));
  }
  // лазер
  if (laserLine) {
    const on = !!player.laserActive && !player.vehicle;
    laserLine.visible = on;
    if (on) {
      const a = player.aimAngle ?? player.angle, hit = player.laserHit;
      const hx = (hit && hit.x !== undefined) ? hit.x : player.x + Math.cos(a) * 560;
      const hy = (hit && hit.y !== undefined) ? hit.y : player.y + Math.sin(a) * 560;
      const arr = laserLine.geometry.attributes.position.array;
      arr[0] = player.x * S; arr[1] = 1.3; arr[2] = player.y * S;
      arr[3] = hx * S; arr[4] = 1.3; arr[5] = hy * S;
      laserLine.geometry.attributes.position.needsUpdate = true;
      laserLine.material.color.setHex(flags.laserBlue ? 0x3a8dff : 0xff2e88);
    }
  }
}

/* ============================================================
   КАМЕРА
   ============================================================ */
function syncCamera(dt, t) {
  if (!cam) return;
  const tv = player.vehicle && !player.vehicle.removed ? player.vehicle : null;
  let tx = tv ? tv.x : player.x, ty = tv ? tv.y : player.y;
  let yaw = input.camYaw || 0, pitch = clamp(input.camPitch ?? 0.36, 0.06, 1.2);
  let d = tv ? 11.5 : 8.8, baseH = tv ? 1.35 : 1.55;
  if (player.flying) baseH += player.z * S * 1.2;
  if (game.phase === 'photo') {
    yaw = photoCam.yaw ?? yaw; pitch = clamp(photoCam.pitch ?? 0.35, 0.05, 1.3); d = photoCam.dist || 14;
    if (Number.isFinite(photoCam.x)) tx = photoCam.x; if (Number.isFinite(photoCam.y)) ty = photoCam.y;
    baseH = 1.4;
  }
  const dist = Math.cos(pitch) * d, height = baseH + Math.sin(pitch) * d;
  const sh = camera.shake || 0;
  cam.position.set(
    tx * S - Math.cos(yaw) * dist + (Math.random() - 0.5) * sh * 0.06,
    Math.max(0.7, height + (Math.random() - 0.5) * sh * 0.06),
    ty * S - Math.sin(yaw) * dist + (Math.random() - 0.5) * sh * 0.06
  );
  cam.lookAt(tx * S, baseH + 0.45, ty * S);
  if (sunLight) {
    const ph = getTimePhase();
    const off = ph === 'sunset' ? [-70, 38, 46] : ph === 'night' ? [36, 72, -36] : ph === 'dawn' ? [70, 32, 22] : [60, 90, 40];
    sunLight.position.set(tx * S + off[0], off[1], ty * S + off[2]);
    sunLight.target.position.set(tx * S, 0, ty * S);
    sunLight.target.updateMatrixWorld();
  }
}

/* ============================================================
   СТИЛИ (пост-грейдинг)
   ============================================================ */
const STYLE3D = {
  neon: { sat: 1.22, con: 1.05, tint: [1, 0.98, 1.04], scan: 0, vig: 0.22, bloom: 0.42, exp: 1.12 },
  toon: { sat: 1.5, con: 1.14, tint: [1.03, 1, 1.02], scan: 0, vig: 0.16, bloom: 0.24, exp: 1.18 },
  rtx: { sat: 1.06, con: 1.07, tint: [1.02, 1, 0.98], scan: 0, vig: 0.2, bloom: 0.34, exp: 1.14 },
  vhs: { sat: 1.14, con: 1.03, tint: [1.03, 1, 0.94], scan: 0.5, vig: 0.34, bloom: 0.5, exp: 1.1 },
  noir: { sat: 0.03, con: 1.24, tint: [0.98, 0.99, 1.04], scan: 0, vig: 0.4, bloom: 0.5, exp: 1.16 },
  cel: { sat: 1.34, con: 1.2, tint: [1, 1, 1.02], scan: 0, vig: 0.16, bloom: 0.22, exp: 1.16 },
  cyber: { sat: 1.46, con: 1.08, tint: [0.95, 1.02, 1.09], scan: 0.12, vig: 0.28, bloom: 0.55, exp: 1.1 },
  ps1: { sat: 1.08, con: 1.1, tint: [0.98, 1, 0.96], scan: 0.6, vig: 0.3, bloom: 0.18, exp: 1.14 },
  sunset: { sat: 1.2, con: 1.04, tint: [1.09, 0.99, 0.9], scan: 0, vig: 0.24, bloom: 0.46, exp: 1.12 }
};

/* ============================================================
   ПУБЛИЧНЫЙ ИНТЕРФЕЙС
   ============================================================ */
export const renderer3D = {
  get ready() { return inited; },
  get camera() { return cam; },
  get canvas() { return gl ? gl.domElement : document.getElementById('threeCanvas'); },
  get gl() { return gl; },
  get scene() { return scene; },
  get pedInst() { return pedInst; },
  get armyInst() { return armyInst; },
  get active() { return active; },

  async ensureLoaded(onStep) {
    if (inited) return true;
    if (loading) return loading;
    const step = (p, txt) => { try { onStep && onStep(p, txt); } catch (e) { /* ignore */ } };
    loading = (async () => {
      try {
        step(0.08, 'Загрузка Three.js r160…');
        await loadThree(onStep);
        step(0.32, 'Создание WebGL-рендера…');
        const canvas = document.getElementById('threeCanvas') || document.createElement('canvas');
        if (!canvas.id) { canvas.id = 'threeCanvas'; document.body.appendChild(canvas); }
        gl = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
        const pr = settings.quality === 'low' ? 0.75 : settings.quality === 'med' ? 1 : Math.min(window.devicePixelRatio || 1, 1.5);
        gl.setPixelRatio(pr);
        gl.setSize(Math.max(2, window.innerWidth), Math.max(2, window.innerHeight));
        gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.PCFSoftShadowMap;
        gl.toneMapping = THREE.ACESFilmicToneMapping; gl.toneMappingExposure = 1.12;
        gl.outputColorSpace = THREE.SRGBColorSpace;
        scene = new THREE.Scene();
        cam = new THREE.PerspectiveCamera(60, Math.max(0.2, window.innerWidth / Math.max(1, window.innerHeight)), 0.1, 900);
        step(0.42, 'Свет, тени, город…');
        setupLights();
        await loadAddons(onStep);
        step(0.92, 'Строим город 18000×18000…');
        inited = true;
        rebuildCityInternal();
        buildPlayerRig();
        setupEffects();
        renderer3D.applyStyle();
        updateSky();
        step(1, 'Готово!');
        game.threeReady = true;
        return true;
      } catch (e) {
        console.warn('[3D] init failed:', e && (e.stack || e.message || e));
        loading = null; inited = false; game.threeReady = false;
        try { if (gl && gl.domElement) gl.domElement.style.display = 'none'; } catch (e2) { /* ignore */ }
        return false;
      }
    })();
    return loading;
  },
  warm() { return this.ensureLoaded(); },

  resize() {
    if (!gl || !cam) return;
    const w = Math.max(2, window.innerWidth), h = Math.max(2, window.innerHeight);
    const pr = settings.quality === 'low' ? 0.75 : settings.quality === 'med' ? 1 : Math.min(window.devicePixelRatio || 1, 1.5);
    gl.setPixelRatio(pr); gl.setSize(w, h);
    if (composer) { composer.setPixelRatio(pr); composer.setSize(w, h); }
    cam.aspect = w / h; cam.updateProjectionMatrix();
  },

  setActive(v) {
    active = !!v;
    if (gl && gl.domElement) gl.domElement.style.display = active ? 'block' : 'none';
    if (active) this.resize();
  },

  applyStyle() {
    const st = STYLE3D[settings.style] || STYLE3D.neon;
    styleExpMul = st.exp / 1.12;
    if (gradePass && gradePass.uniforms) {
      const u = gradePass.uniforms;
      if (u.uSat) u.uSat.value = st.sat;
      if (u.uCon) u.uCon.value = st.con;
      if (u.uTint && u.uTint.value) u.uTint.value.set(st.tint[0], st.tint[1], st.tint[2]);
      if (u.uScan) u.uScan.value = st.scan;
      if (u.uVig) u.uVig.value = st.vig;
    }
    if (bloomPass) bloomPass.strength = settings.quality === 'low' ? st.bloom * 0.6 : st.bloom;
    if (gl) gl.toneMappingExposure = (getTimePhase() === 'night' ? 1.2 : 1.12) * styleExpMul;
  },

  rebuildCity() { if (inited) { rebuildCityInternal(); setupEffects(); renderer3D.applyStyle(); updateSky(); } },
  rebuildPlayerRig() {
    if (!inited) return;
    if (playerRig) { scene.remove(playerRig); playerRig = null; rig = null; }
    buildPlayerRig();
  },
  syncPedCapacity() { if (pedInst) pedInst.count = Math.min(peds.length, MAX_PEDS); },

  render(dt) {
    if (!inited || !active || !gl) return;
    const step = Math.min(0.05, dt || 0.016);
    animT += step; const t = animT;
    this._skyT = (this._skyT || 0) + step;
    if (this._skyT > 0.35) { this._skyT = 0; updateSky(); }
    gl.toneMappingExposure = (getTimePhase() === 'night' ? 1.2 : 1.12) * styleExpMul;
    updatePlayerRig(step, t);
    updateVehicles(step, t);
    updateCrowd(step, t);
    updateFx(step, t);
    syncCamera(step, t);
    if (gradePass && gradePass.uniforms && gradePass.uniforms.uTime) gradePass.uniforms.uTime.value = t;
    if (composer) composer.render(step); else gl.render(scene, cam);
  },

  dispose() {
    for (const [, g] of vehGroups) { if (g.parent) g.parent.remove(g); }
    vehGroups.clear();
    if (gl) { try { gl.dispose(); } catch (e) { /* ignore */ } }
    gl = null; scene = null; cam = null; composer = null; bloomPass = null; gradePass = null;
    inited = false; loading = null; active = false; game.threeReady = false;
  }
};
