/* js/main.js — NEON VICE: Sunset Heist — ULTIMATE 42 v4.1
   Точка входа: UI, ввод, миссии, диалоги, пауза/механики, петля. */
import {
  WORLD_W, WORLD_H, ROAD_COORDS, DAY_LEN, FIXED_DT, S3, MAX_PEDS, COLORS, VEHICLE_TYPES, WEAPONS, WCATS, QUICK, OUTFITS,
  BAR_DRINKS, RADIO, MISSIONS, STYLES, TRACKS, TURF_DEF, EGGS, EGG_IDS, DEFAULT_FLAGS, MECH,
  clamp, lerp, fin, rnd, pick, dist, fmt, bus, toast, bubble, sfx, memePop, killAdd,
  settings, stats, records, flags, resetFlags, loadRecords, saveRecords, game, weather, timers, police, beat, heli, camera, photoCam, input, session,
  eggsFound, player, resetPlayerRuntime, vehicles, peds, cops, footCops, roadblocks, army, bullets, projectiles, particles, decals, shells, slashes,
  fires, shockwaves, skidMarks, tracers, airstrikes, turfs, resetTurfs,
  getActiveWeapon, weaponById, migrateSave, buildSaveObj, saveGame, loadSave, applySaveData
} from './state.js';
import {
  buildings, locations, lamps, trees, boards, checkpoints, WATER, districtAt, districtById, clockStr, setGameTime, generateWorld,
  surfaceAt, locationAt, isRoad, pushOutOfBuildings
} from './map.js';
import * as E from './entities.js';
import { radio, initAudio, updateMasterGain, setEngine, setSiren, setRain, setLaserLoop, playSfx, tickMusic, cycleRadio, setRadio } from './audio.js';
import { renderer2D } from './render2d.js';
import { renderer3D } from './render3d.js';

const $ = id => document.getElementById(id);
const TAU = Math.PI * 2;
const ARMY_N = 42;
const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
const getCanvas2D = () => renderer2D.canvas || $('gameCanvas');
const getCanvas3D = () => $('threeCanvas');
let RDT = FIXED_DT;
let hudAcc = 0, pruneT = 0, lastFxClass = null, keySeq = '', prevFireHeld = false, previewRaf = 0;
let switchT = 0, wipeT = 0;
const lastHud = { stars: '', pb: '', mh: '', money: '', district: '', clock: '', weapon: '' };
const bubblePool = [];
const bubbles = [];

/* ============================================================
   ВСПОМОГАТЕЛЬНОЕ: DOM, ВСПЛЫВАШКИ, ТОСТЫ, ЛЕНТА
   ============================================================ */
function setText(id, v) { const el = $(id); if (el && el.textContent !== String(v)) el.textContent = v; }
function setState(phase) { game.phase = phase; }

function pushBubbleDOM(b) {
  const layer = $('bubbleLayer'); if (!layer) return;
  let el = bubblePool.pop();
  if (!el) { el = document.createElement('div'); layer.appendChild(el); }
  el.className = 'bubble' + (b.cls ? ' ' + b.cls : '');
  el.textContent = b.text;
  el.style.display = 'block'; el.style.opacity = '1';
  const o = { x: b.x, y: b.y, ttl: b.ttl ?? 2.2, max: b.ttl ?? 2.2, z: b.z || 0, el, vy: 0, sx: -999, sy: -999 };
  bubbles.push(o);
  if (bubbles.length > 44) { const old = bubbles.shift(); recycleBubble(old); }
}
function recycleBubble(o) { if (!o || !o.el) return; o.el.style.display = 'none'; bubblePool.push(o.el); o.dead = true; }
function clearBubbles() { for (const b of bubbles) recycleBubble(b); bubbles.length = 0; if ($('bubbleLayer')) $('bubbleLayer').innerHTML = ''; bubblePool.length = 0; }

function updateBubblesDOM(dt) {
  if (!bubbles.length) return;
  const vw = window.innerWidth, vh = window.innerHeight;
  const cam3 = (game.mode === '3d' && renderer3D.ready) ? renderer3D.camera : null;
  const tmp = cam3 ? cam3.position.clone() : null;
  for (let i = bubbles.length - 1; i >= 0; i--) {
    const b = bubbles[i];
    b.ttl -= dt;
    if (b.ttl <= 0) { recycleBubble(b); bubbles.splice(i, 1); continue; }
    let sx, sy, vis = true;
    if (cam3) {
      tmp.set(b.x * S3, 2.3 + b.z * 0.06, b.y * S3).project(cam3);
      sx = (tmp.x * 0.5 + 0.5) * vw; sy = (-tmp.y * 0.5 + 0.5) * vh; vis = tmp.z < 1 && tmp.z > -1;
    } else {
      const p = renderer2D.worldToScreen(b.x, b.y - b.z * 0.5);
      sx = p.x; sy = p.y;
    }
    const k = clamp(b.ttl / Math.min(0.5, b.max), 0, 1);
    if (vis && Math.abs(sx - b.sx) + Math.abs(sy - b.sy) > 0.25) {
      b.sx = sx; b.sy = sy; b.el.style.left = sx.toFixed(1) + 'px'; b.el.style.top = sy.toFixed(1) + 'px';
    }
    b.el.style.opacity = (0.15 + 0.85 * k).toFixed(2);
    b.el.style.display = vis ? 'block' : 'none';
  }
}

let lastMemeAt = 0;
bus.on('bubble', b => pushBubbleDOM(b));
bus.on('toast', ({ text, color }) => {
  const a = $('toastArea'); if (!a) return;
  const el = document.createElement('div'); el.className = 'toast'; el.style.borderLeftColor = color || COLORS.cyan; el.textContent = text;
  a.appendChild(el); while (a.children.length > 4) a.removeChild(a.firstChild);
  setTimeout(() => { el.style.transition = 'opacity .25s'; el.style.opacity = '0'; setTimeout(() => el.remove(), 260); }, 2400);
});
bus.on('kill', text => {
  const k = $('killfeed'); if (!k) return;
  const el = document.createElement('div'); el.className = 'kill'; el.textContent = text;
  k.appendChild(el); while (k.children.length > 6) k.removeChild(k.firstChild);
  setTimeout(() => { el.style.transition = 'opacity .4s'; el.style.opacity = '0'; setTimeout(() => el.remove(), 420); }, 2900);
});
bus.on('meme', text => {
  const el = $('memePop'); if (!el) return;
  el.textContent = text; el.classList.add('on'); lastMemeAt = performance.now();
  clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove('on'), 1500);
});

/* ============================================================
   ГОЛОС (лёгкий TTS, не критичен для геймплея)
   ============================================================ */
let voices = [];
function loadVoices() { try { voices = window.speechSynthesis ? window.speechSynthesis.getVoices() : []; } catch (e) { voices = []; } }
if (typeof window !== 'undefined' && window.speechSynthesis) { loadVoices(); try { window.speechSynthesis.onvoiceschanged = loadVoices; } catch (e) { /* ignore */ } }
const sayLast = {};
function say(text, o = {}) {
  try {
    if (settings.muted || !window.speechSynthesis || typeof SpeechSynthesisUtterance === 'undefined') return;
    const now = performance.now(); const key = o.key || 'default';
    if (!o.priority && now - (sayLast[key] || 0) < (o.gap || 2500)) return;
    sayLast[key] = now;
    const u = new SpeechSynthesisUtterance(String(text).replace(/[^\p{L}\p{N} ,.!?—-]/gu, ' '));
    u.lang = 'ru-RU'; u.pitch = o.pitch ?? 1; u.rate = o.rate ?? 1.05; u.volume = clamp(settings.vol, 0, 1) * 0.9;
    const v = voices.find(x => /^ru/i.test(x.lang)); if (v) u.voice = v;
    window.speechSynthesis.speak(u);
  } catch (e) { /* ignore */ }
}
function cancelSpeech() { try { if (window.speechSynthesis) window.speechSynthesis.cancel(); } catch (e) { /* ignore */ } }

/* ============================================================
   HUD
   ============================================================ */
function turfAt(x, y) {
  let best = null, bd = 1e9;
  for (const t of turfs) { const d = Math.hypot(t.x - x, t.y - y); if (d < t.r && d < bd) { bd = d; best = t; } }
  return best;
}
function racePlace(race) {
  let place = 1;
  for (const r of race.rivals) { if (r.finished || (r.wpIdx || 0) > (race.next || 0)) place++; }
  return Math.min(place, race.rivals.length + 1);
}
function drawSpeedo() {
  const cv = $('speedo'); if (!cv) return;
  const c = cv.getContext('2d'); const W = cv.width, H = cv.height; c.clearRect(0, 0, W, H);
  const v = player.vehicle;
  const kmh = v ? Math.round(Math.abs(v.speed) * 0.42) : (player.flying ? Math.round(Math.hypot(player.vz || 0, player.flying ? 300 : 0) * 0.36) : 0);
  const max = 260;
  c.save();
  c.fillStyle = 'rgba(12,7,28,.72)'; c.beginPath(); c.roundRect ? c.roundRect(4, 10, W - 8, H - 16, 12) : c.rect(4, 10, W - 8, H - 16); c.fill();
  c.strokeStyle = 'rgba(25,230,255,.35)'; c.lineWidth = 1.5; c.stroke();
  const cx = W / 2, cy = H - 22, rr0 = 46;
  c.lineWidth = 7; c.lineCap = 'round';
  c.strokeStyle = 'rgba(255,255,255,.12)'; c.beginPath(); c.arc(cx, cy, rr0, Math.PI * 1.08, Math.PI * 1.92); c.stroke();
  const k = clamp(kmh / max, 0, 1);
  const gr = c.createLinearGradient(cx - rr0, 0, cx + rr0, 0); gr.addColorStop(0, '#19e6ff'); gr.addColorStop(0.6, '#ffd83d'); gr.addColorStop(1, '#ff2e88');
  c.strokeStyle = gr; c.beginPath(); c.arc(cx, cy, rr0, Math.PI * 1.08, Math.PI * (1.08 + 0.84 * k)); c.stroke();
  const na = Math.PI * (1.08 + 0.84 * k);
  c.strokeStyle = '#fff7ff'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + Math.cos(na) * (rr0 - 9), cy + Math.sin(na) * (rr0 - 9)); c.stroke();
  c.fillStyle = '#ff2e88'; c.beginPath(); c.arc(cx, cy, 5, 0, TAU); c.fill();
  c.fillStyle = '#fff7ff'; c.font = "700 24px Righteous, Rajdhani, sans-serif"; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText(String(kmh), cx, cy - 23);
  c.fillStyle = 'rgba(255,230,170,.85)'; c.font = "700 10px Rajdhani, sans-serif"; c.fillText(v ? (VEHICLE_TYPES[v.type] ? VEHICLE_TYPES[v.type].name.toUpperCase() : 'АВТО') : (player.flying ? 'ПОЛЁТ' : 'ПЕШКОМ'), cx, cy - 4);
  if (v) { c.fillStyle = 'rgba(255,255,255,.18)'; c.fillRect(14, H - 9, W - 28, 3); c.fillStyle = v.fuel < 20 ? '#ff4863' : '#43e08a'; c.fillRect(14, H - 9, (W - 28) * clamp((v.fuel ?? 100) / 100, 0, 1), 3); }
  c.restore();
}

function updateHUD() {
  setText('moneyTxt', '$' + Math.round(player.money).toLocaleString('ru-RU'));
  const hp = clamp(player.hp / player.maxHp * 100, 0, 100) + '%'; if ($('hpBar').style.width !== hp) $('hpBar').style.width = hp;
  const ar = clamp(player.armor / 100 * 100, 0, 100) + '%'; if ($('arBar').style.width !== ar) $('arBar').style.width = ar;
  const stb = clamp(player.stamina / player.maxStamina * 100, 0, 100) + '%'; if ($('stBar').style.width !== stb) $('stBar').style.width = stb;
  const w = getActiveWeapon();
  const wtxt = w.kind === 'melee' ? w.name.toUpperCase() : w.kind === 'throw' ? `${w.name} • ${flags.godAmmo ? '∞' : (player.mag[w.id] || player.ammo[w.id] || 0)}` : `${w.name.toUpperCase()} • ${flags.godAmmo ? '∞' : (player.mag[w.id] || 0) + '/' + (player.ammo[w.id] || 0)}`;
  if (lastHud.weapon !== wtxt) { lastHud.weapon = wtxt; setText('weaponTxt', wtxt); $('weaponTxt').style.color = w.gold ? COLORS.gold : ''; }
  $('vipBadge').style.display = player.vip ? 'inline-block' : 'none';
  $('godBadge').style.display = (flags.godImm || flags.godMoney || flags.godAmmo || player.flying || flags.laserOn) ? 'inline-block' : 'none';
  $('armyBadge').style.display = flags.armyActive ? 'inline-block' : 'none';
  $('btBadge').style.display = timers.btTimer > 0 ? 'inline-block' : 'none';
  const dist = districtAt(player.x, player.y);
  if (lastHud.district !== dist.name) { lastHud.district = dist.name; setText('districtTxt', dist.name); }
  const stars = player.wanted | 0;
  if (lastHud.stars !== stars) {
    lastHud.stars = stars; let sh = '';
    for (let i = 1; i <= 5; i++) sh += `<span class="${i <= stars ? 'star-on' : 'star-off'}">★</span>`;
    $('starsTxt').innerHTML = sh;
  }
  const ck = clockStr(); if (lastHud.clock !== ck) { lastHud.clock = ck; setText('clockTxt', ck); }
  const pb = $('promptBox');
  if (player.nearInteract && (game.phase === 'play')) {
    if (lastHud.pb !== player.nearInteract.label) { lastHud.pb = player.nearInteract.label; pb.textContent = player.nearInteract.label; }
    pb.classList.remove('hidden');
  } else pb.classList.add('hidden');
  const mh = $('missionHud'), md = session.missionData;
  let mt = '';
  if (session.race) {
    const race = session.race; const cp = Math.max(0, Math.min(race.next || 0, race.pts.length - 1));
    mt = `🏁 ${race.track.name}: ${racePlace(race)}/${race.rivals.length + 1} • CP ${cp}/${race.pts.length - 1} • ${(game.time - race.startT).toFixed(1)}с`;
  } else if (player.activeMission && md) mt = `${player.activeMission.title}: ${md.hint}${md.timer > 0 ? ' • ' + Math.ceil(md.timer) + 'с' : ''}`;
  else if (session.bouncerGig) mt = `Вышибала: ${session.bouncerGig.kicked}/5 • ${Math.ceil(session.bouncerGig.timer)}с`;
  else if (session.taxiRace) mt = `Такси: ${Math.ceil(session.taxiRace.timer)}с ($${session.taxiRace.reward})`;
  else { const t = turfAt(player.x, player.y); if (t && flags.turfWars) mt = `Район ${t.name}: ${Math.round(t.control)}%${t.captured ? ' • наш' : ''}`; }
  if (mt) { if (lastHud.mh !== mt) { lastHud.mh = mt; mh.textContent = mt; } mh.classList.remove('hidden'); } else mh.classList.add('hidden');
  const rb = $('radioBar'); if (rb) rb.classList.toggle('hidden', !player.vehicle);
  const tb = $('turfBar');
  if (tb) {
    if (tb.children.length !== turfs.length) tb.innerHTML = turfs.map(() => '<div><span></span></div>').join('');
    turfs.forEach((t, i) => { const sp = tb.children[i].firstChild; const wd = Math.round(t.control) + '%'; if (sp.style.width !== wd) sp.style.width = wd; tb.children[i].title = t.name + ' ' + Math.round(t.control) + '%'; });
  }
  setText('eggCountTxt', `Пасхалки: ${eggsFound.length}/${EGG_IDS.length}`);
  const sc = (input.rightDown && w.zoom && !player.vehicle && game.phase === 'play') ? 'block' : 'none';
  if ($('scopeOverlay').style.display !== sc) $('scopeOverlay').style.display = sc;
  drawSpeedo(); renderer2D.renderMinimap();
}

/* ============================================================
   СТИЛЬ / ОВЕРЛЕИ / ФОТО-ФИЛЬТРЫ
   ============================================================ */
function updateFxOverlay() {
  const cls = timers.btTimer > 0 ? 'bt' : (['vhs', 'noir', 'cel', 'cyber', 'ps1'].includes(settings.style) ? settings.style : '');
  if (cls !== lastFxClass) { lastFxClass = cls; const el = $('fxOverlay'); if (el) el.className = cls; }
  const c2 = getCanvas2D(), c3 = getCanvas3D();
  const drunk = player.drunkTimer > 0;
  [c2, c3].forEach(c => { if (c) { const on = drunk && ((c === c3) === (game.mode === '3d')); if (c.classList.contains('drunk') !== on) c.classList.toggle('drunk', on); } });
}
function applyStyle() {
  const s = settings.style;
  [getCanvas2D(), getCanvas3D(), $('accentCanvas')].forEach(c => {
    if (!c) return;
    c.classList.remove('st-neon', 'st-toon', 'st-rtx', 'st-vhs', 'st-noir', 'st-cel', 'st-cyber', 'st-ps1', 'st-sunset', 'ps1pix');
    c.classList.add('st-' + s); if (s === 'ps1' || flags.pixelate) c.classList.add('ps1pix');
  });
  const recBadge = $('recBadge'); if (recBadge) recBadge.style.display = (s === 'vhs' || flags.recBadge) ? 'block' : 'none';
  document.body.classList.toggle('drunk', player.drunkTimer > 0);
  renderer2D.resize();
  if (renderer3D.ready) { renderer3D.applyStyle(); renderer3D.resize(); }
  updateFxOverlay();
  const st = STYLES.find(x => x[0] === s); if (st && $('fxOverlay')) $('fxOverlay').dataset.style = s;
}
const PHOTO_FILTERS = { none: 'none', neon: 'contrast(1.22) saturate(1.45) hue-rotate(-8deg)', noir: 'grayscale(1) contrast(1.35)', sunset: 'sepia(.32) saturate(1.4) hue-rotate(-14deg)' };
const STYLE_FILTERS = {
  neon: 'saturate(1.2)', toon: 'saturate(1.55) contrast(1.2)', rtx: 'contrast(1.1)', vhs: 'sepia(.16) saturate(1.25)', noir: 'grayscale(1) contrast(1.42)',
  cel: 'saturate(1.35) contrast(1.3)', cyber: 'saturate(1.5) hue-rotate(14deg)', ps1: 'contrast(1.15)', sunset: 'saturate(1.2) sepia(.12)'
};


/* ============================================================
   РЕЖИМ 2D / 3D, ПРЕВЬЮ, ПАУЗА, МЕХАНИКИ
   ============================================================ */
let threeAvailable = true, worldDirty = true, drinksCount = 0, lastWeaponWheelState = 'play';

function rebuildPlayerRig() { if (renderer3D.ready) renderer3D.rebuildPlayerRig(); }
function exitPointerLock() { try { if (document.pointerLockElement && document.exitPointerLock) document.exitPointerLock(); } catch (e) { /* ignore */ } }
function clearInputs() {
  input.keys = {}; input.mouseDown = false; input.rightDown = false; input.joyX = 0; input.joyY = 0;
  input.touchFire = false; input.touchBrake = false; input.touchSprint = false; input.touchAim = false;
  prevFireHeld = false;
}

async function setMode(mode, wipe = true) {
  if (mode === game.mode && (mode === '2d' || renderer3D.ready)) return true;
  if (mode === '3d') {
    if (!threeAvailable) { toast('3D недоступен — играем в 2D', COLORS.amber); return false; }
    if (!renderer3D.ready) {
      const load = $('loading3D'); if (load) load.classList.remove('hidden');
      let ok = false;
      try {
        ok = await renderer3D.ensureLoaded((p, txt) => {
          const fill = $('load3DFill'); if (fill) fill.style.width = Math.round(clamp(p, 0, 1) * 100) + '%';
          if (txt) setText('load3DTxt', txt);
        });
      } catch (e) { ok = false; }
      finally { if (load) load.classList.add('hidden'); }
      if (!ok) { toast('3D требует WebGL. Играем в 2D', COLORS.amber); threeAvailable = false; updateModeButtons(); return false; }
      worldDirty = false;
    }
  }
  const apply = () => {
    game.mode = mode; settings.mode = mode; clearInputs();
    renderer2D.setActive(mode === '2d'); renderer3D.setActive(mode === '3d');
    if (mode === '2d') { exitPointerLock(); renderer2D.resize(); }
    else {
      if (worldDirty) { renderer3D.rebuildCity(); worldDirty = false; }
      renderer3D.rebuildPlayerRig(); renderer3D.syncPedCapacity(); renderer3D.resize();
    }
    applyStyle(); setText('modeBadge', mode.toUpperCase()); updateModeButtons(); saveGame();
    toast('РЕЖИМ: ' + (mode === '3d' ? '3D VICE' : '2D CLASSIC'), mode === '3d' ? COLORS.magenta : COLORS.cyan);
  };
  if (wipe) {
    const el = $('modeWipe'); if (el) el.classList.add('on');
    setTimeout(() => { apply(); setTimeout(() => { if (el) el.classList.remove('on'); }, 190); }, 200);
  } else apply();
  return true;
}
function updateModeButtons() {
  const b2 = $('seg2DBtn'), b3 = $('seg3DBtn'), card = $('pick3DCard');
  if (b2) b2.classList.toggle('active', game.mode === '2d');
  if (b3) { b3.classList.toggle('active', game.mode === '3d'); b3.disabled = !threeAvailable; }
  if (card) card.classList.toggle('disabled', !threeAvailable);
  if (!threeAvailable) setText('mode3DHint', '3D требует WebGL — попробуй Chrome/Edge с аппаратным ускорением');
  else if (renderer3D.ready) setText('mode3DHint', '3D готов: Three.js r160, Bloom, тени, стили');
}

function startModePreviews() {
  const c2el = $('preview2D'), c3el = $('preview3D');
  if (!c2el || !c3el) return;
  const c2 = c2el.getContext('2d'), c3 = c3el.getContext('2d');
  let t = 0;
  cancelAnimationFrame(previewRaf);
  function tick() {
    if (game.phase !== 'modesel') return;
    t += 0.025;
    const W = 340, H = 150;
    // 2D превью — неоновый перекрёсток
    c2.fillStyle = '#140929'; c2.fillRect(0, 0, W, H);
    c2.save(); c2.translate(170, 75); c2.rotate(Math.sin(t * 0.5) * 0.22);
    c2.fillStyle = '#2b2148'; c2.fillRect(-190, -22, 380, 44); c2.fillRect(-22, -100, 44, 200);
    c2.strokeStyle = COLORS.amber; c2.lineWidth = 2; c2.setLineDash([12, 10]);
    c2.beginPath(); c2.moveTo(-180, 0); c2.lineTo(180, 0); c2.stroke();
    c2.beginPath(); c2.moveTo(0, -95); c2.lineTo(0, 95); c2.stroke(); c2.setLineDash([]);
    [[-110, -78, 70, 42], [36, -78, 76, 42], [-110, 38, 70, 42], [36, 38, 76, 42]].forEach(([x, y, w, h], i) => {
      c2.fillStyle = '#2d1b52'; c2.fillRect(x, y, w, h);
      c2.strokeStyle = [COLORS.magenta, COLORS.cyan, COLORS.orange, COLORS.amber][i]; c2.lineWidth = 2; c2.strokeRect(x, y, w, h);
      c2.fillStyle = [COLORS.magenta, COLORS.cyan, COLORS.amber, COLORS.orange][i]; c2.fillRect(x + 8, y + 8, 10, 8); c2.fillRect(x + w - 18, y + h - 14, 8, 6);
    });
    const cx = ((t * 90) % 340) - 170;
    c2.fillStyle = COLORS.magenta; c2.fillRect(cx - 14, -8, 28, 14);
    c2.fillStyle = '#fff3c0'; c2.fillRect(cx + 11, -6, 4, 4); c2.fillRect(cx + 11, 0, 4, 4);
    c2.restore();
    c2.fillStyle = 'rgba(15,8,32,.72)'; c2.fillRect(8, 8, 128, 24);
    c2.fillStyle = COLORS.cyan; c2.font = '700 13px Rajdhani, sans-serif'; c2.fillText('2D CLASSIC • 18000×18000', 14, 25);
    // 3D превью — закат, солнце, сетка
    const g = c3.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#1a1033'); g.addColorStop(0.45, '#7a2a8a'); g.addColorStop(0.66, '#ff2e88'); g.addColorStop(0.82, '#ff8a3d'); g.addColorStop(1, '#140826');
    c3.fillStyle = g; c3.fillRect(0, 0, W, H);
    c3.fillStyle = '#ffd166'; c3.beginPath(); c3.arc(170, 76, 30, 0, TAU); c3.fill();
    c3.fillStyle = 'rgba(255,46,136,.35)'; c3.beginPath(); c3.arc(170, 76, 42 + Math.sin(t * 2) * 3, 0, TAU); c3.fill();
    c3.fillStyle = '#120822'; c3.fillRect(0, 88, W, H - 88);
    c3.strokeStyle = COLORS.cyan; c3.lineWidth = 1.5;
    for (let i = 0; i < 8; i++) { const y = 90 + ((i * 13 + t * 26) % 60); c3.beginPath(); c3.moveTo(0, y); c3.lineTo(W, y); c3.stroke(); }
    for (let i = -7; i <= 7; i++) { c3.beginPath(); c3.moveTo(170 + i * 16, 90); c3.lineTo(170 + i * 64, H); c3.stroke(); }
    c3.fillStyle = '#1a1038';
    [[-150, 60, 44, 60], [-100, 44, 36, 76], [78, 36, 40, 84], [124, 56, 48, 64]].forEach(([x, y, w, h], i) => {
      c3.fillRect(x + 190, y - 34, w, h);
      c3.fillStyle = [COLORS.magenta, COLORS.cyan, COLORS.amber, COLORS.orange][i]; c3.fillRect(x + 190 + 5, y - 26, 3, 10); c3.fillRect(x + 190 + w - 9, y - 14, 3, 10);
      c3.fillStyle = '#1a1038';
    });
    c3.fillStyle = COLORS.magenta; c3.fillRect(150, 118, 40, 13);
    c3.fillStyle = '#fff3c0'; c3.fillRect(185, 121, 5, 4);
    c3.fillStyle = 'rgba(15,8,32,.72)'; c3.fillRect(8, 8, 140, 24);
    c3.fillStyle = COLORS.magenta; c3.font = '700 13px Rajdhani, sans-serif'; c3.fillText('3D VICE • Three.js r160', 14, 25);
    previewRaf = requestAnimationFrame(tick);
  }
  tick();
}
function warmThree() {
  if (!threeAvailable || renderer3D.ready) return Promise.resolve(renderer3D.ready);
  return renderer3D.ensureLoaded().then(ok => { if (!ok) threeAvailable = false; updateModeButtons(); return ok; }).catch(() => { threeAvailable = false; updateModeButtons(); return false; });
}

/* ============================================================
   МЕХАНИКИ (GOD-ПАНЕЛЬ)
   ============================================================ */
function runMech(a) {
  if (!a) return;
  const tp = (x, y) => {
    if (player.vehicle) { const v = player.vehicle; v.ai = 'parked'; v.speed = 0; v.baseSpeed = 0; player.vehicle = null; }
    player.x = clamp(x, 160, WORLD_W - 160); player.y = clamp(y, 160, WORLD_H - 160); player.z = 0; player.vz = 0; player.flying = false; player.boosting = false;
    camera.x = player.x; camera.y = player.y;
    toast('Телепорт!', COLORS.cyan); playSfx('blip');
  };
  const lf = (l, dy = 88) => tp(l.x, l.y + l.h / 2 + dy);
  const spawn = t => {
    const p = E.findFreeSpotNear(player.x + 70, player.y + 20, 80, 230);
    const v = E.makeVehicle(t, p.x, p.y, { ai: 'parked', angle: player.angle });
    if (t === 'pajero') v.isPajero = true;
    vehicles.push(v); toast('Спавн: ' + ((VEHICLE_TYPES[t] || {}).name || t), COLORS.cyan); return v;
  };
  const raceGo = id => { if (game.phase === 'pause') togglePause(); else closeDialog(); E.startRace(id); };
  const TPM = {
    tpSafe: () => lf(locations.safehouse), tpSleep: () => lf(locations.safehouse), tpClub: () => lf(locations.club, 95),
    tpBeach: () => tp(9000, 14520), tpPort: () => lf(locations.port), tpBank: () => lf(locations.bank), tpArena: () => lf(locations.arena, 110),
    tpHQ: () => lf(locations.hq42), tpGas1: () => lf(locations.gas1), tpGas2: () => lf(locations.gas2), tpHosp: () => lf(locations.hospital),
    tpGarage: () => lf(locations.garage), tpDiner: () => lf(locations.diner), tpAmmu: () => lf(locations.ammu), tpFactory: () => lf(locations.factory),
    tpBase: () => lf(locations.base), tpKremlin: () => lf(locations.kremlin), tpHighway: () => tp(13500, 9900),
    tpRand: () => tp(rnd(300, WORLD_W - 300), rnd(300, WORLD_H - 300)),
    tpMission: () => { const md = session.missionData; if (md && md.targetX) tp(md.targetX, md.targetY); else toast('Нет активной миссии', COLORS.amber); }
  };
  if (TPM[a]) { TPM[a](); return; }
  if (['spawnSport', 'spawnMoto', 'spawnSedan', 'spawnTaxi', 'spawnPickup', 'spawnBtr', 'spawnTank', 'spawnUaz', 'spawnLimo'].includes(a)) { spawn(a.slice(5).toLowerCase()); return; }
  switch (a) {
    case 'spawnPajero': E.spawnPajeroNear(); toast('Паджерик подан!', COLORS.gold); break;
    case 'spawnCop': E.setWanted(Math.max(1, player.wanted || 1)); E.spawnCopCar(player.x + 200, player.y); break;
    case 'spawnHeli': E.setWanted(4); break;
    case 'spawnConvoy': E.startConvoy(true); break;
    case 'armyOn': E.toggleArmy(true); break;
    case 'armyOff': E.toggleArmy(false); break;
    case 'giveGolda': if (!player.ownedWeapons.includes('golda')) player.ownedWeapons.push('golda'); player.mag.golda = (player.mag.golda || 0) + 5; toast('ГОЛДА ×5!', COLORS.gold); break;
    case 'giveAll': E.unlockArsenal(); break;
    case 'heal': player.hp = Math.min(player.maxHp, player.hp + 50); toast('+50 HP', COLORS.green); break;
    case 'armor': player.armor = 100; toast('Броня 100', COLORS.cyan); break;
    case 'cash10k': player.money += 10000; stats.cashEarned += 10000; playSfx('cash'); toast('+$10 000', COLORS.gold); break;
    case 'cash1m': player.money += 1000000; stats.cashEarned += 1000000; playSfx('cash'); toast('+$1 000 000', COLORS.gold); break;
    case 'repair': if (player.vehicle) { const v = player.vehicle; v.hp = v.maxHp; v.burning = 0; v.tireDmg = 0; toast('Авто починено', COLORS.green); } else toast('Нужно быть в машине', COLORS.amber); break;
    case 'fuel': if (player.vehicle) { player.vehicle.fuel = 100; toast('Полный бак', COLORS.cyan); } else toast('Нужно быть в машине', COLORS.amber); break;
    case 'wave': E.radialWave(); break;
    case 'bt': E.toggleBulletTime(); break;
    case 'fly': E.toggleFly(); break;
    case 'laser': E.toggleLaser(); break;
    case 'horn': E.honkHorn(); break;
    case 'emo': E.doEmote(); break;
    case 'boom': E.explode(player.x + Math.cos(player.angle) * 130, player.y + Math.sin(player.angle) * 130, 110, 120); camera.shake = Math.max(camera.shake, 14); break;
    case 'firework': for (let i = 0; i < 3; i++) { E.burst(player.x + rnd(-220, 220), player.y + rnd(-220, 220), 26, pick([COLORS.magenta, COLORS.cyan, COLORS.gold, COLORS.green]), 230, 0.9, 5, { glow: true }); } playSfx('pass'); break;
    case 'confetti': E.burst(player.x, player.y, 46, pick([COLORS.magenta, COLORS.cyan, COLORS.gold, COLORS.green]), 240, 1.2, 5, { glow: true }); break;
    case 'disco': flags.discoCity = !flags.discoCity; toast(flags.discoCity ? 'ДИСКО-ГОРОД: ВКЛ' : 'ДИСКО-ГОРОД: ВЫКЛ', COLORS.magenta); break;
    case 'sonic': playSfx('sonic'); camera.shake = Math.max(camera.shake, 8); E.burst(player.x, player.y, 18, COLORS.cyan, 260, 0.5, 4, { glow: true }); break;
    case 'rain': weather.raining = !weather.raining; weather.timer = 40; toast(weather.raining ? 'Неоновый дождь!' : 'Дождь выключен', COLORS.cyan); break;
    case 'w0': E.setWanted(0); break;
    case 'w1': E.setWanted(1); break;
    case 'w3': E.setWanted(3); break;
    case 'w5': E.setWanted(5); break;
    case 'clearCops': for (let i = footCops.length - 1; i >= 0; i--) if (footCops[i].faction === 'cop') footCops.splice(i, 1); for (let i = vehicles.length - 1; i >= 0; i--) { const v = vehicles[i]; if (v.ai === 'cop' || v.police) { v.removed = true; vehicles.splice(i, 1); } } police.searchT = 0; toast('Копы убраны', COLORS.cyan); break;
    case 'clearSearch': police.searchT = 0; player.escapeTimer = 7.4; toast('Поиск сброшен', COLORS.cyan); break;
    case 'tDawn': game.worldTime = DAY_LEN * 0.05; break;
    case 'tNoon': game.worldTime = DAY_LEN * 0.29; break;
    case 'tDusk': game.worldTime = DAY_LEN * 0.58; break;
    case 'tNight': game.worldTime = DAY_LEN * 0.85; break;
    case 'sNeon': case 'sToon': case 'sRtx': case 'sVhs': case 'sNoir': case 'sCel': case 'sCyber': case 'sPs1': case 'sSunset': {
      settings.style = { sNeon: 'neon', sToon: 'toon', sRtx: 'rtx', sVhs: 'vhs', sNoir: 'noir', sCel: 'cel', sCyber: 'cyber', sPs1: 'ps1', sSunset: 'sunset' }[a];
      applyStyle(); buildStyleGrid(); const st = STYLES.find(x => x[0] === settings.style); toast('Стиль: ' + (st ? st[1] : settings.style), COLORS.cyan); break;
    }
    case 'raceMenu': openRaceMenu(); break;
    case 'raceBay': raceGo('bay'); break;
    case 'racePort': raceGo('port'); break;
    case 'raceRing': raceGo('ring'); break;
    case 'racePolygon': raceGo('polygon'); break;
    case 'raceStop': E.stopRace(); break;
    case 'turfCap': { const t = turfAt(player.x, player.y) || turfs[0]; t.control = 100; t.captured = true; toast('Захвачен: ' + t.name, COLORS.gold); break; }
    case 'turfReset': resetTurfs(); toast('Районы сброшены', COLORS.cyan); break;
    case 'turfCash': E.collectTurfIncome(); break;
    case 'turfWave': { const t = turfAt(player.x, player.y) || turfs[0]; for (let i = 0; i < 5; i++) E.spawnFootCop(t.x + rnd(-200, 200), t.y + rnd(-200, 200), { faction: 'gang', aggro: true, gun: 'pistol' }); toast('Волна банды на районе!', COLORS.red); break; }
    case 'meme': toggleMemeMode(); break;
    case 'randFit': setOutfit(pick(OUTFITS.filter(o => !o.secret)).id); break;
    case 'radio': switchRadio(); break;
    case 'save': saveGame(); toast('Сохранено!', COLORS.green); break;
    case 'shot': capturePhotoPNG(); break;
    case 'pyat': tp(locations.arena.x, locations.arena.y + locations.arena.h / 2 + 110); E.toggleArmy(true); break;
    case 'chant': say('Сорок два!', { pitch: 0.8, priority: true, key: 'chant42', gap: 2000 }); memePop('42!'); for (let i = 0; i < 5; i++) bubble(player.x + rnd(-80, 80), player.y + rnd(-80, 80), '42!', 'army', 1.6); playSfx('chant'); break;
    case 'airstrike': E.airstrike(player.x + Math.cos(player.aimAngle ?? player.angle) * 300, player.y + Math.sin(player.aimAngle ?? player.angle) * 300); break;
    case 'reinforce': E.callReinforcements(); break;
    case 'reset':
      resetFlags(); army.length = 0; player.flying = false; player.boosting = false; player.laserActive = false; setLaserLoop(false);
      if (heli.active) heli.active = false;
      syncGodUI(); buildMechList(); applyStyle(); toast('Тумблеры сброшены', COLORS.cyan); break;
    default: toast('Механика: ' + a, COLORS.amber);
  }
}

function buildMechList() {
  const list = $('mechList'); if (!list) return;
  const catSel = $('mechCat');
  if (catSel && catSel.options.length === 0) catSel.innerHTML = ['Все', ...new Set(MECH.map(m => m.c))].map(c => `<option value="${c}">${c}</option>`).join('');
  const q = (($('mechSearch') || {}).value || '').toLowerCase(), cat = (catSel || {}).value || 'Все';
  list.innerHTML = ''; let shown = 0;
  for (const m of MECH) {
    if (cat && cat !== 'Все' && m.c !== cat) continue;
    if (q && !m.n.toLowerCase().includes(q) && !String(m.a || '').toLowerCase().includes(q)) continue;
    shown++;
    const row = document.createElement('div'); row.className = 'mech-row';
    const left = document.createElement('div'); left.innerHTML = `<span class="mc">${m.c}</span>${m.n}`; row.appendChild(left);
    if (m.t === 't') {
      const t = document.createElement('input'); t.type = 'checkbox'; t.className = 'tgl'; t.checked = !!flags[m.f];
      t.addEventListener('change', () => {
        flags[m.f] = t.checked;
        if (m.f === 'armyActive') E.toggleArmy(t.checked);
        if (m.f === 'godImm' && t.checked) { player.hp = player.maxHp; player.armor = 100; }
        if (m.f === 'noWanted' && t.checked) E.setWanted(0);
        if (m.f === 'memeMode' || m.f === 'discoCity') applyMemeMode();
        if (m.f === 'recBadge' || m.f === 'pixelate') applyStyle();
        if (m.f === 'shadowsHigh' && renderer3D.ready) renderer3D.applyStyle();
        if (m.f === 'fogOff' && renderer3D.ready) renderer3D.resize();
        if (m.f === 'laserOn' && !t.checked) { player.laserActive = false; setLaserLoop(false); }
        if (m.f === 'denseTraffic' && t.checked) for (let k = 0; k < 10; k++) { const rc = ROAD_COORDS[(k * 3) % ROAD_COORDS.length], ry = ROAD_COORDS[(k * 2 + 3) % ROAD_COORDS.length]; const v = E.makeVehicle(pick(['sedan', 'taxi', 'sport']), rc + 35, clamp(ry + rnd(-600, 600), 300, WORLD_H - 300), { ai: 'traffic', traffic: true, horiz: false, dir: 1, angle: -Math.PI / 2 }); v.speed = 150; vehicles.push(v); }
        if (m.f === 'densePeds' && t.checked) for (let k = 0; k < 30 && peds.length < MAX_PEDS; k++) { const rc = ROAD_COORDS[(k * 2 + 1) % ROAD_COORDS.length]; peds.push(E.newPed(clamp(rc + 92, 200, WORLD_W - 200), clamp((player.y + rnd(-500, 500)), 200, WORLD_H - 200), true)); }
        if (m.f === 'beatOn' && !t.checked) beat.combo = 0;
        syncGodUI(); saveGame();
      });
      row.appendChild(t);
    } else {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'btn small cyan'; b.textContent = 'ЗАПУСК';
      b.addEventListener('click', () => { runMech(m.a); buildMechList(); });
      row.appendChild(b);
    }
    list.appendChild(row);
  }
  setText('mechCount', `Показано ${shown} из ${MECH.length} механик`);
}
function buildStyleGrid() {
  const g = $('styleGrid'); if (!g) return; g.innerHTML = '';
  STYLES.forEach(([id, name, desc]) => {
    const c = document.createElement('div'); c.className = 'style-card' + (settings.style === id ? ' active' : '');
    c.innerHTML = `<b>${name}</b><span>${desc}</span>`;
    c.addEventListener('click', () => { settings.style = id; applyStyle(); buildStyleGrid(); saveGame(); toast('Стиль: ' + name, COLORS.cyan); });
    g.appendChild(c);
  });
}
function buildFitGrid() {
  const g = $('fitGrid'); if (!g) return; g.innerHTML = '';
  OUTFITS.forEach(o => {
    const locked = o.secret && eggsFound.length < EGG_IDS.length;
    const c = document.createElement('div');
    c.className = 'fit-card' + (player.outfit === o.id ? ' active' : '') + (locked ? ' locked' : '');
    c.innerHTML = `<div class="fit-swatch" style="background:linear-gradient(135deg,${o.shirt},${o.pants})"></div><b>${o.name}</b><span>${locked ? '🔒 16 пасхалок' : (o.tag || 'Надеть')}</span>`;
    c.addEventListener('click', () => { if (locked) { toast('Собери все 16 пасхалок!', COLORS.amber); return; } setOutfit(o.id); buildFitGrid(); });
    g.appendChild(c);
  });
}
function buildTurfTab() {
  const l = $('turfList'); if (!l) return;
  l.innerHTML = turfs.map(t => `<div class="modal-item"><div><div class="title">${t.captured ? '👑 ' : ''}${t.name}</div><div class="desc">Контроль ${Math.round(t.control)}% • $${t.income}/мин • в банке $${Math.floor(t.bank || 0)}</div></div><div class="prog"><i style="width:${Math.round(clamp(t.control, 0, 100))}%"></i></div></div>`).join('');
  const sum = turfs.reduce((s, t) => s + Math.floor(t.bank || 0), 0);
  setText('turfIncomeTxt', `Накоплено $${sum} • захвачено ${turfs.filter(t => t.captured).length}/${turfs.length}`);
  const rl = $('raceList');
  if (rl) rl.innerHTML = TRACKS.map(t => `<div class="modal-item"><div><div class="title">🏁 ${t.name}</div><div class="desc">${records.race && records.race[t.id] ? 'Рекорд: ' + Number(records.race[t.id]).toFixed(1) + 'с' : 'Рекорда нет'} • ставка $500</div></div><button type="button" class="btn small cyan" onclick="window._raceFromPause('${t.id}')">СТАРТ</button></div>`).join('');
  const rec = $('recList');
  if (rec) rec.innerHTML = `<div class="modal-item"><div><div class="title">Рекорды</div><div class="desc">Побед в гонках: ${stats.racesWon || 0} • Лучший BEAT-комбо: ×${(records.beatCombo || 0)} • Районов взято: ${stats.turfsTaken || 0} • Миссий: ${(player.completedMissions || []).length}/${MISSIONS.length}</div></div></div>`;
}
window._raceFromPause = id => { if (game.phase === 'pause') togglePause(); E.startRace(id); };

function applyMemeMode() {
  if (flags.memeMode && !applyMemeMode._done) {
    applyMemeMode._done = true;
    for (let i = 0; i < 3; i++) {
      const p = E.findFreeSpotNear(player.x + rnd(-250, 250), player.y + rnd(-250, 250), 80, 240);
      const v = E.makeVehicle('pajero', p.x, p.y, { ai: 'parked', angle: rnd(0, TAU), color: pick([COLORS.magenta, COLORS.cyan, COLORS.gold]) });
      v.isPajero = true; vehicles.push(v);
    }
    memePop('МЕМ-РЕЖИМ: АБОБА'); say('Абоба режим активирован', { pitch: 1.3, key: 'meme', gap: 4000 }); toast('Диско + мемные Паджерики!', COLORS.gold);
  }
  if (!flags.memeMode) applyMemeMode._done = false;
}
function toggleMemeMode() { flags.memeMode = !flags.memeMode; applyMemeMode(); syncGodUI(); saveGame(); toast(flags.memeMode ? 'МЕМ-РЕЖИМ: ВКЛ' : 'МЕМ-РЕЖИМ: ВЫКЛ', COLORS.magenta); }

function syncSettingsUI() {
  if ($('qualitySel')) $('qualitySel').value = settings.quality;
  if ($('diffSel')) $('diffSel').value = settings.diff;
  if ($('volSlider')) $('volSlider').value = settings.vol;
  if ($('censorTgl')) $('censorTgl').checked = !!settings.censor;
  if ($('vibeTgl')) $('vibeTgl').checked = !!settings.vibe;
  const mb = $('muteBtn'); if (mb) { mb.textContent = settings.muted ? '🔇' : '🔊'; mb.classList.toggle('muted', !!settings.muted); }
  syncGodUI(); buildStyleGrid(); buildFitGrid();
  setText('eggCountTxt', `Пасхалки: ${eggsFound.length}/${EGG_IDS.length}`);
  updateMasterGain();
}
function syncGodUI() {
  if ($('godImmTgl')) $('godImmTgl').checked = !!flags.godImm;
  if ($('godMoneyTgl')) $('godMoneyTgl').checked = !!flags.godMoney;
  if ($('godFlyTgl')) $('godFlyTgl').checked = !!player.flying;
  if ($('godLaserTgl')) $('godLaserTgl').checked = !!flags.laserOn;
  if ($('godAmmoTgl')) $('godAmmoTgl').checked = !!flags.godAmmo;
  if ($('godNoWantedTgl')) $('godNoWantedTgl').checked = !!flags.noWanted;
  if ($('memeModeTgl')) $('memeModeTgl').checked = !!flags.memeMode;
}
function updateContinueButton() {
  const s = loadSave(), b = $('continueBtn'), m = $('continueMeta'); if (!b) return;
  if (s) {
    b.style.display = 'inline-block'; if (m) m.style.display = 'block';
    const pct = Math.min(100, Math.round(((s.completedMissions || []).length / MISSIONS.length) * 60 + (s.vip ? 8 : 0) + ((s.eggsFound || []).length)));
    const d = districtAt(Number.isFinite(+s.x) ? +s.x : 9000, Number.isFinite(+s.y) ? +s.y : 9690);
    if (m) m.textContent = `${d.name} • $${Number(s.money ?? 500).toLocaleString('ru-RU')} • ${String(s.mode || '2d').toUpperCase()} • ${pct}%`;
  } else { b.style.display = 'none'; if (m) m.style.display = 'none'; }
}

function resetRuntimeState(keepProgress) {
  clearInputs(); cancelSpeech(); resetFlags();
  resetPlayerRuntime(keepProgress);
  player.activeMissionId = null; player.dead = false; player.maxArmor = 100; player.nearInteract = null;
  if (!keepProgress) {
    Object.keys(stats).forEach(k => { stats[k] = 0; });
    records.race = {}; records.beatCombo = 0; records.turfs = 0;
  }
  resetTurfs();
  session.missionData = null; session.race = null; session.taxiRace = null; session.bouncerGig = null; session.forceConvoy = false;
  footCops.length = 0; army.length = 0; bullets.length = 0; projectiles.length = 0; particles.length = 0; fires.length = 0;
  if (typeof airstrikes !== 'undefined' && airstrikes.length) airstrikes.length = 0;
  heli.active = false; police.spawnCd = 0; police.footCd = 0; police.rbCd = 0; police.searchT = 0; police.bustedT = 0;
  beat.combo = 0; beat.phase = 0; beat.flash = 0; drinksCount = 0;
  timers.btTimer = 0; timers.btCd = 0; timers.waveCd = 0; timers.sonicCd = 0; timers.hitStop = 0; timers.slowMo = 0; timers.airstrikeCd = 0; timers.reinforceCd = 0; timers.autosaveT = 0;
  weather.raining = false; weather.timer = 45; weather.wetTimer = 0;
  game.worldTime = DAY_LEN * 0.58;
  camera.x = player.x; camera.y = player.y; camera.shake = 0; camera.zoom = 1;
  applyMemeMode._done = false;
  vehicles.length = 0; peds.length = 0;
  generateWorld(); worldDirty = true;
  E.spawnTraffic(64); E.spawnPeds(150); E.spawnBaseGuards();
  if (renderer3D.ready) { renderer3D.rebuildCity(); worldDirty = false; renderer3D.syncPedCapacity(); }
  rebuildPlayerRig(); setLaserLoop(false);
  if ($('killfeed')) $('killfeed').innerHTML = ''; if ($('toastArea')) $('toastArea').innerHTML = '';
  clearBubbles();
  syncSettingsUI(); applyStyle(); updateHUD();
}

/* ============================================================
   ВЗАИМОДЕЙСТВИЯ, ДИАЛОГИ, МАГАЗИНЫ, КЛУБ
   ============================================================ */
function openDialog(html) {
  const dc = $('dialogContent'), dm = $('dialogModal'); if (!dc || !dm) return;
  exitPointerLock(); clearInputs(); setState('dialog'); dc.innerHTML = html; dm.classList.remove('hidden');
}
function closeDialog() {
  const dm = $('dialogModal'); if (dm) dm.classList.add('hidden');
  if (game.phase === 'dialog') setState('play');
}
function locFrontY(l, extra = 70) { return l.y + l.h / 2 + extra; }
function setOutfit(id) {
  const o = OUTFITS.find(x => x.id === id); if (!o) return;
  if (o.secret && eggsFound.length < EGG_IDS.length) { toast('🔒 Собери все 16 пасхалок!', COLORS.amber); return; }
  player.outfit = id; settings.outfit = id; rebuildPlayerRig(); toast('Образ: ' + o.name, COLORS.gold); playSfx('pickup'); saveGame();
}
function openWardrobe() {
  let h = '<h2>👕 ГАРДЕРОБ VICE</h2><p>Образов: ' + OUTFITS.length + ' • Пасхалки: ' + eggsFound.length + '/' + EGG_IDS.length + '</p><div class="fit-grid">';
  for (const o of OUTFITS) {
    const locked = o.secret && eggsFound.length < EGG_IDS.length;
    h += `<div class="fit-card${player.outfit === o.id ? ' active' : ''}${locked ? ' locked' : ''}" onclick="window._setOutfit('${o.id}')"><div class="fit-swatch" style="background:linear-gradient(135deg,${o.shirt},${o.pants})"></div><b>${o.name}</b><span>${locked ? '🔒 16 пасхалок' : (o.tag || 'Надеть')}</span></div>`;
  }
  h += '</div><div style="margin-top:12px"><button type="button" class="btn small" onclick="window._closeDialog()">ЗАКРЫТЬ</button></div>';
  openDialog(h);
}
window._closeDialog = closeDialog;
window._saveNow = () => { saveGame(); toast('Сохранено!', COLORS.green); };
window._openWardrobe = openWardrobe;
window._setOutfit = id => { setOutfit(id); if (game.phase === 'dialog') openWardrobe(); buildFitGrid(); };

function openMissionBoard() {
  const done = player.completedMissions || [];
  let h = `<h2>🏠 УБЕЖИЩЕ • МИССИИ</h2><p>Пройдено: <b style="color:var(--amber)">${done.length}/${MISSIONS.length}</b> • Пасхалки: ${eggsFound.length}/${EGG_IDS.length} • Гонки: ${stats.racesWon || 0} • Районы: ${turfs.filter(t => t.captured).length}/${turfs.length}</p>`;
  for (const m of MISSIONS) {
    const isDone = done.includes(m.id);
    h += `<div class="modal-item"><div><div class="title">${isDone ? '✅ ' : ''}${m.title}</div><div class="desc">${m.brief || ''} • Награда: $${m.reward}${m.grantsVip ? ' + VIP' : ''}${m.timer ? ' • ' + m.timer + 'с' : ''}</div></div><button type="button" class="btn small ${isDone ? '' : 'cyan'}" onclick="window._startMission('${m.id}')">${isDone ? 'ЗАНОВО' : 'НАЧАТЬ'}</button></div>`;
  }
  h += '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px"><button type="button" class="btn small" onclick="window._openWardrobe()">👕 ГАРДЕРОБ</button><button type="button" class="btn small" onclick="window._saveNow()">💾 СОХРАНИТЬ</button><button type="button" class="btn small magenta" onclick="window._closeDialog()">ЗАКРЫТЬ</button></div>';
  openDialog(h);
}

/* -------- AMMU-VICE -------- */
function openAmmuMenu() {
  let h = `<h2>🔫 AMMU-VICE</h2><p>Наличные: <b style="color:var(--gold)">$${Math.round(player.money).toLocaleString('ru-RU')}</b> • Броня: ${Math.round(player.armor || 0)}/100</p>`;
  for (const [cat, label] of WCATS) {
    const list = WEAPONS.filter(w => w.cat === cat && w.id !== 'fists'); if (!list.length) continue;
    h += `<div class="modal-item"><div><div class="title">${label}</div></div></div>`;
    for (const w of list) {
      const owned = player.ownedWeapons.includes(w.id);
      const cnt = w.kind === 'throw' ? (player.mag[w.id] || 0) : ((player.mag[w.id] || 0) + (player.ammo[w.id] || 0));
      const btn = owned
        ? `<button type="button" class="btn small cyan" onclick="window._buyAmmo('${w.id}')">ПАТРОНЫ $${w.packCost || 50}</button>`
        : `<button type="button" class="btn small" onclick="window._buyWeapon('${w.id}')">КУПИТЬ $${w.cost}</button>`;
      h += `<div class="modal-item"><div><div class="title">${w.name}${owned ? ' <span style="color:var(--green)">✓</span>' : ''}</div><div class="desc">Урон ${w.dmg} • ${owned ? 'в наличии: ' + cnt : 'новое оружие'}</div></div>${btn}</div>`;
    }
  }
  h += `<div class="modal-item"><div><div class="title">🛡 Бронежилет</div><div class="desc">Полный запас брони (100)</div></div><button type="button" class="btn small cyan" onclick="window._buyArmor()">КУПИТЬ $180</button></div>`;
  h += '<div style="margin-top:12px"><button type="button" class="btn small magenta" onclick="window._closeDialog()">ВЫЙТИ</button></div>';
  openDialog(h);
}
function buyWeapon(id) {
  const w = weaponById(id); if (!w) return;
  if (player.ownedWeapons.includes(id)) { toast('Уже есть!', COLORS.amber); openAmmuMenu(); return; }
  const price = w.cost || 200;
  if (!flags.godMoney && player.money < price) { toast('Не хватает денег: нужно $' + price, COLORS.red); return; }
  if (!flags.godMoney) player.money -= price;
  E.giveWeapon(id, false); E.selectWeapon(id);
  toast('Куплено: ' + w.name, COLORS.green); playSfx('cash'); saveGame(); openAmmuMenu();
}
function buyAmmo(id) {
  const w = weaponById(id); if (!w) return;
  const price = w.packCost || 60;
  if (!flags.godMoney && player.money < price) { toast('Не хватает денег: нужно $' + price, COLORS.red); return; }
  if (!flags.godMoney) player.money -= price;
  E.addAmmo(id, w.pack || 24);
  toast('Патроны: ' + w.name + ' (+' + (w.pack || 24) + ')', COLORS.green); playSfx('cash'); saveGame(); openAmmuMenu();
}
function buyArmor() {
  if (!flags.godMoney && player.money < 180) { toast('Не хватает денег: нужно $180', COLORS.red); return; }
  if (!flags.godMoney) player.money -= 180;
  player.armor = 100; toast('Бронежилет надет (100)', COLORS.green); playSfx('cash'); saveGame(); openAmmuMenu();
}
window._buyWeapon = buyWeapon; window._buyAmmo = buyAmmo; window._buyArmor = buyArmor;

/* -------- Клуб -------- */
function enterClub() {
  if (player.vip) { toast('VIP-вход: добро пожаловать в NEON UNICORN!', COLORS.gold); openBarMenu(); return; }
  openDialog(`<h2>🦩 NEON UNICORN • 21+</h2><p>VIP-статус открывает вход бесплатно. Обычный билет — <b>$20</b>.<br>Твой кэш: <b style="color:var(--gold)">$${Math.round(player.money).toLocaleString('ru-RU')}</b></p><div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="btn small magenta" onclick="window._confirmClubEnter()">ВОЙТИ ЗА $20</button><button type="button" class="btn small" onclick="window._closeDialog()">ОТМЕНА</button></div>`);
}
window._confirmClubEnter = () => {
  if (!player.vip && !flags.godMoney) {
    if (player.money < 20) { toast('Нужно $20 на вход', COLORS.red); return; }
    player.money -= 20;
  }
  closeDialog(); playSfx('cash'); toast('Добро пожаловать в NEON UNICORN!', COLORS.magenta); openBarMenu();
};
function clubPerk() { return player.clubRep >= 25 ? 3 : player.clubRep >= 10 ? 2 : 1; }
function drinkDisc() { return clubPerk() >= 2 ? 0.25 : 0; }
function openBarMenu() {
  const disc = drinkDisc();
  let h = `<h2>🍸 NEON UNICORN • БАР</h2><p>Статус: <b>${player.vip ? 'VIP' : 'Гость'}</b> • Репутация: ${Math.round(player.clubRep || 0)} (перк ×${clubPerk()})${disc ? ' • скидка 25%' : ''}${player.freeDrink ? ' • 🎁 бесплатный напиток' : ''}</p>`;
  for (const d of BAR_DRINKS) {
    const price = player.freeDrink ? 0 : Math.round(d.price * (1 - disc));
    h += `<div class="modal-item"><div><div class="title">${d.name}</div><div class="desc">${d.desc} • +${d.heal} HP</div></div><button type="button" class="btn small ${player.freeDrink ? 'magenta' : 'cyan'}" onclick="window._buyDrink('${d.id}')">${player.freeDrink ? '🎁 БЕСПЛАТНО' : '$' + price}</button></div>`;
  }
  h += '<div style="margin-top:10px"><div class="title">💎 СЦЕНА • ЧАЕВЫЕ ТАНЦОРАМ</div><div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:6px"><button type="button" class="btn small" onclick="window._giveTip(10)">$10</button><button type="button" class="btn small" onclick="window._giveTip(50)">$50</button><button type="button" class="btn small" onclick="window._giveTip(100)">$100</button></div><p>Репутация в клубе растёт с чаевыми. Каждые 3 чаевых — бесплатный напиток!</p></div>';
  h += '<div style="margin-top:12px;display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="btn small magenta" onclick="window._closeDialog()">ВЫЙТИ</button></div>';
  openDialog(h);
}
function buyDrink(id) {
  const d = BAR_DRINKS.find(x => x.id === id); if (!d) return;
  const price = Math.round(d.price * (1 - drinkDisc()));
  if (player.freeDrink) player.freeDrink = false;
  else if (!flags.godMoney) {
    if (player.money < price) { toast('Не хватает денег на напиток', COLORS.red); return; }
    player.money -= price;
  }
  player.hp = Math.min(player.maxHp, player.hp + d.heal);
  drinksCount += d.buzz || 1; playSfx('cash');
  if (drinksCount >= 3) { player.drunkTimer = 30; drinksCount = 0; toast('🍹 Ты в стельку! Эффект «пьяный» на 30 секунд', COLORS.magenta); memePop('ОКАК'); }
  else toast('Выпито: ' + d.name + ' (+' + d.heal + ' HP)', COLORS.green);
  saveGame(); openBarMenu();
}
window._buyDrink = buyDrink;
function giveTip(amt) {
  if (!flags.godMoney) {
    if (player.money < amt) { toast('Не хватает денег на чаевые', COLORS.red); return; }
    player.money -= amt;
  }
  stats.clubTips = (stats.clubTips || 0) + amt; player.clubTips = (player.clubTips || 0) + 1; player.clubRep = (player.clubRep || 0) + Math.max(1, Math.floor(amt / 10));
  playSfx('pickup');
  if (player.clubTips % 3 === 0) { player.freeDrink = true; bubble(player.x, player.y, 'Бармен: «Следующий напиток за счёт заведения!»', 'gold', 2.6, 40); }
  else bubble(player.x, player.y, pick(['Танцор: «Чиназес!»', 'Танцор: «42 — это база!»', 'Танцор: «ГОЛДА растёт!»']), 'meme', 2.2, 40);
  toast('Чаевые $' + amt + ' • репутация ' + Math.round(player.clubRep), COLORS.gold);
  saveGame(); openBarMenu();
}
window._giveTip = giveTip;

/* -------- Гараж, закусочная, АЗС, банк, информация -------- */
function useGarage() {
  const v = player.vehicle; if (!v) { toast('Гараж работает только с тачкой: пригони авто', COLORS.amber); return; }
  const price = 250;
  if (!flags.godMoney) { if (player.money < price) { toast('Ремонт стоит $250', COLORS.red); return; } player.money -= price; }
  v.hp = v.maxHp; v.fuel = 100; v.tireDmg = 0; v.burning = 0;
  const cols = (VEHICLE_TYPES[v.type] && VEHICLE_TYPES[v.type].colors) || ['#ff2e88', '#19e6ff', '#ffd83d'];
  v.color = pick(cols); if (v.police) v.police = false;
  E.setWanted(Math.max(0, (player.wanted || 0) - 2));
  E.burst(v.x, v.y, 16, ['#ff2e88', '#19e6ff', '#ffd83d'], 160, 0.6, 5, { glow: true }); playSfx('cash');
  toast('SPRAY GARAGE: ремонт, покраска, −2★', COLORS.green); saveGame();
}
function useDiner() {
  const price = 50;
  if (!flags.godMoney) { if (player.money < price) { toast('Бизнес-ланч стоит $50', COLORS.red); return; } player.money -= price; }
  player.hp = player.maxHp; player.armor = Math.max(player.armor, 0);
  playSfx('pickup'); toast('DINER «У ПАДЖЕРИКА»: +100 HP. Приятного аппетита!', COLORS.green);
  bubble(player.x, player.y, pick(['Шеф: «Добавка бесплатно!»', 'Шеф: «Паджерик — это судьба!»', 'Шеф: «Бизнес-ланч 42!»']), 'meme', 2.8, 40); saveGame();
}
function refuel() {
  const v = player.vehicle; if (!v) return;
  if ((v.fuel ?? 100) >= 99) { toast('Бак полон', COLORS.cyan); return; }
  const cost = Math.ceil((100 - (v.fuel || 0)) * 2);
  if (!flags.godMoney && !flags.godImm) {
    if (player.money < cost) { toast('Заправка стоит $' + cost, COLORS.red); return; }
    player.money -= cost;
  }
  v.fuel = 100; playSfx('cash'); toast('⛽ Бак полный!' + (cost ? ' (−$' + cost + ')' : ''), COLORS.green); saveGame();
}
function openRaceMenu() {
  let h = '<h2>🏁 NEON SPRINT • ГОНКИ</h2><p>Ставка — <b>$500</b>. Первое место: <b style="color:var(--gold)">+$1250</b>, участие: +$300. Соперники агрессивные, трасса через весь город!</p>';
  for (const t of TRACKS) h += `<div class="modal-item"><div><div class="title">🏁 ${t.name}</div><div class="desc">Точек: ${t.pts.length} • Рекорд: ${records.race && records.race[t.id] ? Number(records.race[t.id]).toFixed(1) + 'с' : 'нет'}</div></div><button type="button" class="btn small cyan" onclick="window._raceStart('${t.id}')">СТАРТ $500</button></div>`;
  h += '<div style="margin-top:12px"><button type="button" class="btn small magenta" onclick="window._closeDialog()">ЗАКРЫТЬ</button></div>';
  openDialog(h);
}
window._raceStart = id => { closeDialog(); E.startRace(id); };
function openInfo(title, text) {
  openDialog(`<h2>${title}</h2><p>${text}</p><div style="margin-top:10px"><button type="button" class="btn small magenta" onclick="window._closeDialog()">ЗАКРЫТЬ</button></div>`);
}

/* -------- Пасхалки -------- */
function interactEgg(id) {
  const e = EGGS.find(x => x.id === id); if (!e) return;
  const isNew = !eggsFound.includes(id);
  bubble(e.x, e.y, e.text || 'Пасхалка!', 'meme', 3.2, 48); playSfx('pickup');
  if (id === 'cat') { player.money += 100; toast('Кот-бармен: +$100', COLORS.gold); }
  if (id === 'bratuh') { player.money += 42; stats.cashEarned += 42; memePop('42!'); }
  if (id === 'pyaterka') {
    openDialog(`<h2>🛒 ПЯТЁРОЧКА 42</h2><p>${e.text || ''}</p><p>«Армия 42 уже в пути. Сорок два братухи — это база.»</p><div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="btn small magenta" onclick="window._summonArmy()">🪖 ПРИЗВАТЬ АРМИЮ 42</button><button type="button" class="btn small" onclick="window._closeDialog()">ПОЗЖЕ</button></div>`);
  }
  if (isNew) {
    eggsFound.push(id); toast(`Пасхалка: ${e.name} (${eggsFound.length}/${EGG_IDS.length})`, COLORS.gold); memePop('+ВАЙБ');
    if (id !== 'pyaterka') bubble(player.x, player.y, e.text || e.name, 'meme', 3, 46);
  } else toast('Пасхалка уже собрана: ' + e.name, COLORS.cyan);
  window.__neonEggs = eggsFound;
  if (eggsFound.length >= EGG_IDS.length && player.outfit !== 'sigma') {
    setOutfit('sigma');
    showBanner('АБСОЛЮТ СИНЕМА', 'goldb', 'Все 16 пасхалок! Открыт «СИГМА-ЗОЛОТО».', '16/16 вайба • Золотой костюм надет', 'ЧИНАЗЕС!');
  }
  saveGame(); buildFitGrid(); syncSettingsUI();
  setText('eggCountTxt', `Пасхалки: ${eggsFound.length}/${EGG_IDS.length}`);
}
window._summonArmy = () => { closeDialog(); E.toggleArmy(true); };

function findNearestInteract() {
  if (!player || player.dead) return null;
  const px = player.x, py = player.y, cands = [];
  const add = (type, x, y, r, label, ref) => { const d = Math.hypot(px - x, py - y); if (d <= r) cands.push({ type, ref, label, score: d / r }); };
  // конвои (пешком рядом с остановленным грузовиком)
  for (const v of vehicles) {
    if (v.dead || v.removed || v.looted) continue;
    if (v.convoy && v.disabled) add('convoy', v.x, v.y, 155, 'E — ОГРАБИТЬ ГРУЗОВИК', v);
  }
  const L = locations;
  if (player.vehicle) {
    if ((player.vehicle.fuel ?? 100) < 99) { add('gas', L.gas1.x, locFrontY(L.gas1, 60), 150, 'E — ЗАПРАВИТЬСЯ', L.gas1); add('gas', L.gas2.x, locFrontY(L.gas2, 60), 150, 'E — ЗАПРАВИТЬСЯ', L.gas2); }
    return finishInteract(cands);
  }
  // миссии
  if (player.activeMissionId === 'm2' && session.missionData && session.missionData.step === 0) add('m2cash', L.club.x, locFrontY(L.club, 74), 130, 'E — ЗАБРАТЬ КАССУ КЛУБА', L.club);
  if (player.activeMissionId === 'm4' && session.missionData && session.missionData.step === 0) add('m4base', L.base.x, locFrontY(L.base, 78), 150, 'E — ШТУРМОВАТЬ БАЗУ', L.base);
  // здания
  add('club', L.club.x, locFrontY(L.club, 74), 105, 'E — NEON UNICORN (клуб 21+)', L.club);
  add('ammu', L.ammu.x, locFrontY(L.ammu, 72), 105, 'E — AMMU-VICE (оружие и броня)', L.ammu);
  add('garage', L.garage.x, locFrontY(L.garage, 74), 108, 'E — SPRAY GARAGE (ремонт/покраска $250)', L.garage);
  add('race', L.garage.x + 160, locFrontY(L.garage, 74), 85, 'E — NEON SPRINT: гонки', L.garage);
  add('safehouse', L.safehouse.x, locFrontY(L.safehouse, 74), 108, 'E — УБЕЖИЩЕ: миссии и гардероб', L.safehouse);
  add('diner', L.diner.x, locFrontY(L.diner, 74), 108, 'E — DINER «У ПАДЖЕРИКА» ($50, +100 HP)', L.diner);
  add('arena', L.arena.x, locFrontY(L.arena, 82), 115, 'E — SLAY АРЕНА 42: гонки и бои', L.arena);
  add('hq42', L.hq42.x, locFrontY(L.hq42, 74), 112, flags.armyActive ? 'E — ШТАБ 42: собрать дань районов' : 'E — ШТАБ 42: призвать Армию 42', L.hq42);
  add('gas', L.gas1.x, locFrontY(L.gas1, 64), 90, 'E — АЗС «ЛУКОЙЛ-НЕОН» (нужна машина)', L.gas1);
  add('gas', L.gas2.x, locFrontY(L.gas2, 64), 90, 'E — АЗС «ТАТНЕФТЬ-42» (нужна машина)', L.gas2);
  add('bank', L.bank.x, locFrontY(L.bank, 74), 112, 'E — БАНК «VICE CAPITAL»', L.bank);
  add('hospital', L.hospital.x, locFrontY(L.hospital, 74), 112, 'E — БОЛЬНИЦА №42 (лечение $100)', L.hospital);
  add('factory', L.factory.x, locFrontY(L.factory, 78), 120, 'E — ЗАВОД ИМ. ПАДЖЕРИКА', L.factory);
  add('base', L.base.x, locFrontY(L.base, 78), 135, 'E — ВЧ 42042 (военная база)', L.base);
  add('port', L.port.x, locFrontY(L.port, 74), 125, 'E — ПОРТ «МУРМАНСК-НА-НЕОНЕ»', L.port);
  add('kremlin', L.kremlin.x, locFrontY(L.kremlin, 70), 130, 'E — АДМИНИСТРАЦИЯ «КРЕМЛЬ-СИТИ»', L.kremlin);
  // пасхалки и мемные таблички
  for (const e of EGGS) add('egg', e.x, e.y, 78, `E — ПАСХАЛКА: ${e.name}`, e);
  for (const bd of boards) add('board', bd.x, bd.y, 100, 'E — ПРОЧИТАТЬ ОБЪЯВЛЕНИЕ', bd);
  return finishInteract(cands);
}
function finishInteract(cands) {
  if (!cands.length) return null;
  cands.sort((a, b) => a.score - b.score);
  return cands[0];
}

function tryInteract() {
  if (game.phase !== 'play' || player.dead) return;
  // миссия m2: касса в клубе
  if (player.activeMissionId === 'm2' && session.missionData && session.missionData.step === 0) {
    const c = locations.club, fy = locFrontY(c, 74);
    if (Math.hypot(player.x - c.x, player.y - fy) < 130) {
      session.missionData.step = 1; session.missionData.targetX = locations.safehouse.x; session.missionData.targetY = locFrontY(locations.safehouse, 74); session.missionData.hint = 'Касса у тебя! Дуй в убежище в Спальнике 42 (2★)'; E.setWanted(2); playSfx('cash'); toast('💼 Касса у тебя! Дуй в убежище в Спальнике 42!', COLORS.gold);
      bubble(player.x, player.y, 'Фламинго в мешке!', 'gold', 2, 40); return;
    }
  }
  if (player.activeMissionId === 'm4' && session.missionData && session.missionData.step === 0) {
    const b = locations.base, fy = locFrontY(b, 78);
    if (Math.hypot(player.x - b.x, player.y - fy) < 150) {
      const boss = E.spawnFootCop(b.x, b.y + b.h / 2 + 105, { boss: 'praporshchik', aggro: true });
      session.missionData.boss = boss; session.missionData.step = 1; session.missionData.hint = 'Завали прапорщика на базе';
      E.setWanted(3); playSfx('boom'); camera.shake = Math.max(camera.shake, 10);
      toast('🔥 ШТУРМ! Прапорщик ВЧ 42042 выходит на бой!', COLORS.red); return;
    }
  }
  const it = findNearestInteract(); if (!it) return;
  switch (it.type) {
    case 'convoy':
      if (!E.lootConvoy(it.ref)) toast('Грузовик ещё не остановлен — повреди его до 50%', COLORS.amber);
      break;
    case 'club': enterClub(); break;
    case 'ammu': openAmmuMenu(); break;
    case 'garage': useGarage(); break;
    case 'race': openRaceMenu(); break;
    case 'safehouse': openMissionBoard(); break;
    case 'diner': useDiner(); break;
    case 'gas': refuel(); break;
    case 'arena': openRaceMenu(); break;
    case 'hq42': if (!flags.armyActive) E.toggleArmy(true); else { E.collectTurfIncome(); buildTurfTab(); } break;
    case 'egg': interactEgg(it.ref.id); break;
    case 'board': bubble(it.ref.x, it.ref.y, it.ref.text, 'meme', 3.2, 40); playSfx('blip'); break;
    case 'bank': openInfo('🏦 БАНК «VICE CAPITAL»', `На счету: <b style="color:var(--gold)">$${Math.round(player.money).toLocaleString('ru-RU')}</b>.<br>VIP-вклад даёт +$40 каждую минуту. Кредит на Паджерик одобрен без справок — просто угоняй.`); break;
    case 'hospital': {
      if (player.hp >= player.maxHp) { toast('Ты здоров!', COLORS.green); break; }
      if (!flags.godMoney) { if (player.money < 100) { toast('Лечение стоит $100', COLORS.red); break; } player.money -= 100; }
      player.hp = player.maxHp; playSfx('cash'); toast('БОЛЬНИЦА №42: +100 HP', COLORS.green); saveGame(); break;
    }
    case 'factory': openInfo('🏭 ЗАВОД ИМ. ПАДЖЕРИКА', 'Тут варят кузова для «Митсубиси Паджерик» и печатают неон. Ночью — лучшие гонки в индустриальном районе. Смотри, не переедь смену!'); break;
    case 'base': openInfo('🪖 ВЧ 42042', 'Военная база и полигон «Танковый вальс». Внутри: БТР, танк, УАЗы и прапорщик с характером. Миссия «Полигон ВЧ 42042» — у прапорщика.'); break;
    case 'port': openInfo('⚓ ПОРТ «МУРМАНСК-НА-НЕОНЕ»', 'Корабли, контейнеры и фонк из порта. Тут стартует трасса PORT RUN и пахнет свободой (и мазутом).'); break;
    case 'kremlin': openInfo('🏛 АДМИНИСТРАЦИЯ «КРЕМЛЬ-СИТИ»', 'Мэр ездит на бронированном лимузине с мигалками. Официально — «плановый выезд». Неофициально — смотри миссию «Мэр на мигалках».'); break;
    default: break;
  }
}

/* ============================================================
   МИССИИ
   ============================================================ */
const vibrate = ms => { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) { /* ignore */ } };
function locFront(l, extra = 74) { return l.y + l.h / 2 + extra; }
function completion() {
  const done = (player.completedMissions || []).length;
  return Math.min(100, Math.round(done / MISSIONS.length * 60 + (player.vip ? 8 : 0) + eggsFound.length / EGG_IDS.length * 20 + Math.min(12, (stats.racesWon || 0) * 3)));
}
function startMission(id) {
  const m = MISSIONS.find(x => x.id === id); if (!m) return;
  closeDialog(); if (game.phase === 'pause') togglePause();
  const old = session.missionData;
  if (old && old.vehicle && old.vehicle !== player.vehicle) { old.vehicle.removed = true; const i = vehicles.indexOf(old.vehicle); if (i >= 0) vehicles.splice(i, 1); }
  if (old && old.extra) for (const ex of old.extra) { ex.removed = true; const i = vehicles.indexOf(ex); if (i >= 0) vehicles.splice(i, 1); }
  if (old && old.boss && !old.boss.dead) old.boss.dead = true;
  if (session.race) E.stopRace(true);
  player.activeMission = m; player.activeMissionId = m.id; E.setWanted(0);
  const md = session.missionData = { step: 0, timer: m.timer || 0, elapsed: 0, dmgTaken: 0, targetX: 0, targetY: 0, vehicle: null, extra: null, boss: null, checkpoints: [], idx: 0, looted: 0, hint: '' };
  const L = locations;
  if (m.id === 'm1') {
    const v = E.makeVehicle('sport', 8780, 9900, { angle: 0, color: COLORS.magenta, ai: 'parked' });
    vehicles.push(v); md.vehicle = v; md.targetX = v.x; md.targetY = v.y;
    md.hint = 'Угони розовый спорткар (он на дороге рядом)';
  } else if (m.id === 'm2') {
    md.targetX = L.club.x; md.targetY = locFront(L.club, 74);
    md.hint = 'NEON UNICORN: забери кассу у менеджера (E у входа)';
  } else if (m.id === 'm3') {
    md.checkpoints = [{ x: 9900, y: 9900 }, { x: 11700, y: 11700 }, { x: 9900, y: 13500 }];
    md.targetX = md.checkpoints[0].x; md.targetY = md.checkpoints[0].y;
    md.hint = 'Чекпоинт 1/3 • успей за ' + m.timer + 'с'; E.setWanted(2);
  } else if (m.id === 'm4') {
    md.targetX = L.base.x; md.targetY = locFront(L.base, 78);
    md.hint = 'Езжай к ВЧ 42042 и начни штурм (E у КПП)';
  } else if (m.id === 'm5') {
    E.startConvoy(true);
    md.hint = 'Останови и ограбь 3 грузовика конвоя (E рядом с фурой)';
  } else if (m.id === 'm6') {
    const k = L.kremlin; const lx = k.x, ly = k.y + k.h / 2 + 110;
    const limo = E.makeVehicle('limo', lx, ly, { angle: Math.PI / 2, isBoss: true, bossKind: 'mayor', color: '#141018' });
    const e1 = E.makeVehicle('sedan', lx - 120, ly + 60, { angle: Math.PI / 2, ai: 'cop', color: '#1a1622' });
    const e2 = E.makeVehicle('uaz', lx + 120, ly + 120, { angle: Math.PI / 2, ai: 'cop', color: '#1a1622' });
    vehicles.push(limo, e1, e2); md.vehicle = limo; md.extra = [e1, e2]; md.targetX = limo.x; md.targetY = limo.y;
    md.hint = 'Уничтожь лимузин мэра с мигалками (у Кремль-Сити)';
  } else if (m.id === 'm7') {
    md.targetX = 14400; md.targetY = 12600;
    md.hint = 'Езжай на полигон «Танковый вальс» и завали Терминатора-42';
  }
  playSfx('blip'); toast('МИССИЯ: ' + m.title + ' (+$' + m.reward + ')', COLORS.amber); say('Новое задание: ' + m.title, { pitch: 1.05, key: 'mission', gap: 2500 });
  updateHUD();
}
window._startMission = window.startMission = startMission;

function completeMission() {
  const m = player.activeMission, md = session.missionData; if (!m) return;
  const reward = m.reward || 0, el = Math.round(md ? md.elapsed : 0), dm = Math.round(md ? md.dmgTaken : 0);
  E.addMoney(reward, true); stats.missionsDone = (stats.missionsDone || 0) + 1;
  if (!player.completedMissions.includes(m.id)) player.completedMissions.push(m.id);
  if (m.grantsVip) player.vip = true;
  player.activeMission = null; player.activeMissionId = null; session.missionData = null;
  E.setWanted(0); timers.slowMo = 0.5; playSfx('pass'); saveGame();
  showBanner('MISSION PASSED', 'passed', m.title + (m.grantsVip ? ' • VIP НАВСЕГДА!' : ''), `Время: ${el}с • Урон: ${dm} • +$${reward} • Прогресс: ${completion()}%`, m.isFinal ? 'СВОБОДНАЯ ИГРА' : 'ДАЛЕЕ');
  say(m.grantsVip ? 'Миссия пройдена. Ви ай пи статус активирован' : 'Миссия пройдена', { pitch: 1.05, key: 'pass', gap: 5000 });
}
function failMission(reason) {
  if (!player.activeMission) return;
  player.activeMission = null; player.activeMissionId = null; session.missionData = null; E.setWanted(0);
  toast('ПРОВАЛ: ' + reason, COLORS.red); playSfx('empty'); say('Миссия провалена', { pitch: 0.9, key: 'fail', gap: 4000 });
}
function updateMission(dt) {
  const m = player.activeMission, md = session.missionData; if (!m || !md) return;
  md.elapsed += dt;
  if (md.timer > 0) { md.timer -= dt; if (md.timer <= 0) { failMission('Время вышло'); return; } }
  const L = locations;
  const go = (x, y) => { md.targetX = x; md.targetY = y; };
  const goGarage = () => go(L.garage.x, locFront(L.garage, 74));
  const goSafe = () => go(L.safehouse.x, locFront(L.safehouse, 74));
  const arrive = r => Math.hypot(player.x - md.targetX, player.y - md.targetY) < (r || 115);
  switch (m.id) {
    case 'm1':
      if (!md.vehicle || md.vehicle.dead || md.vehicle.removed) { failMission('Спорткар уничтожен'); return; }
      if (md.step === 0) {
        if (player.vehicle === md.vehicle) { md.step = 1; goGarage(); E.setWanted(1); md.hint = 'Гони розовый спорткар в SPRAY GARAGE (1★)'; playSfx('blip'); toast('Угон! Гони в гараж, пока копы не проснулись', COLORS.amber); }
      } else if (arrive(135)) { completeMission(); return; }
      break;
    case 'm2':
      if (md.step === 1 && arrive(120)) { completeMission(); return; }
      break;
    case 'm3': {
      const cp = md.checkpoints[md.idx]; if (!cp) { completeMission(); return; }
      if (Math.hypot(player.x - cp.x, player.y - cp.y) < 135) {
        md.idx++; playSfx('checkpoint');
        if (md.idx >= md.checkpoints.length) { completeMission(); return; }
        md.targetX = md.checkpoints[md.idx].x; md.targetY = md.checkpoints[md.idx].y; md.hint = `Чекпоинт ${md.idx + 1}/${md.checkpoints.length} • ${Math.ceil(md.timer)}с`;
        toast('Курьер: чекпоинт ' + md.idx + '/' + md.checkpoints.length + '!', COLORS.cyan);
      }
      break;
    }
    case 'm4':
      if (md.step === 0) { if (!md.boss && arrive(160)) { /* E у КПП запускает штурм */ } }
      else if (md.step === 1) {
        if (md.boss && (md.boss.dead || md.boss.removed)) { md.step = 2; goGarage(); E.setWanted(3); md.hint = 'Прапорщик повержен! Гони в гараж (3★)'; playSfx('pass'); toast('Прапорщик ВЧ 42042 повержен!', COLORS.gold); }
      } else if (md.step === 2 && arrive(125)) { completeMission(); return; }
      break;
    case 'm5':
      if (md.step === 0) {
        if ((md.looted || 0) >= 3) {
          md.step = 1; goSafe(); E.setWanted(4); md.hint = 'Куш взят! Уходи в убежище (4★)'; playSfx('cash'); toast('💼 Три конвоя ограблены! Дуй в убежище!', COLORS.gold);
        }
      } else if (arrive(120)) { completeMission(); return; }
      break;
    case 'm6': {
      const limo = md.vehicle;
      if (md.step === 0) {
        if (!limo || limo.dead || limo.removed) {
          md.step = 1; if (md.extra) for (const ex of md.extra) ex.removed = true; goSafe(); E.setWanted(3); md.hint = 'Мэр повержен! Уходи в убежище (3★)'; playSfx('pass'); camera.shake = Math.max(camera.shake, 16); toast('🚨 Лимузин мэра уничтожен!', COLORS.gold);
        }
      } else if (arrive(120)) { completeMission(); return; }
      break;
    }
    case 'm7': {
      const md2 = md;
      if (md2.step === 0) {
        const d = Math.hypot(player.x - 14400, player.y - 12600);
        if (!md2.boss && d < 1700) {
          const boss = E.spawnFootCop(14400, 12560, { boss: 'terminator', bossName: 'ТЕРМИНАТОР-42', aggro: true, missionTag: 'm7' });
          md2.boss = boss; md2.step = 1; md2.hint = 'Завали Терминатора-42 на полигоне!'; E.setWanted(2); playSfx('boom'); camera.shake = Math.max(camera.shake, 12);
          toast('🤖 ТЕРМИНАТОР-42 ВЫШЕЛ НА ПОЛИГОН!', COLORS.red);
        }
      } else if (md2.step === 1) {
        if (md2.boss && (md2.boss.dead || md2.boss.removed)) { completeMission(); return; }
      }
      break;
    }
    default: break;
  }
  if (player.activeMission && player.activeMissionId === m.id) player.activeMissionId = m.id;
}

/* ============================================================
   БАННЕРЫ, WASTED / BUSTED
   ============================================================ */
function showBanner(titleTxt, cls, sub, statsTxt, btnTxt) {
  exitPointerLock(); clearInputs();
  const dm = $('dialogModal'); if (dm) dm.classList.add('hidden');
  const ww = $('weaponWheel'); if (ww) ww.classList.add('hidden');
  const pb = $('photoBar'); if (pb) pb.classList.add('hidden');
  const hud = $('hud'); if (hud && game.phase !== 'photo') hud.classList.remove('hidden');
  setState('banner');
  const bt = $('bannerTitle'); if (bt) { bt.textContent = titleTxt; bt.className = 'banner-title ' + (cls || ''); }
  setText('bannerSub', sub || ''); setText('bannerStats', statsTxt || '');
  const bb = $('bannerBtn'); if (bb) bb.textContent = btnTxt || 'ПРОДОЛЖИТЬ';
  const bs = $('bannerScreen'); if (bs) bs.classList.remove('hidden');
}
function hideBanner() {
  const bs = $('bannerScreen'); if (bs) bs.classList.add('hidden');
  if (game.phase === 'banner') setState('play');
  saveGame(); updateContinueButton();
}
function triggerWasted() {
  if (flags.godImm) { player.hp = player.maxHp; player.dead = false; return; }
  if (game.phase !== 'play') return;
  stats.deaths = (stats.deaths || 0) + 1; player.money = Math.max(0, player.money - 100);
  failMission('Ты потерял сознание'); E.stopRace(true); E.setWanted(0);
  player.vehicle = null; player.hp = player.maxHp; player.dead = false; player.drunkTimer = 0; player.z = 0; player.vz = 0;
  player.airT = 0; player.landT = 0; player.flying = false; player.boosting = false; player.charging = false; player.chargeT = 0;
  player.laserActive = false; player.laserCd = 0; setLaserLoop(false);
  const h = locations.hospital; player.x = h.x; player.y = locFront(h, 78); player.angle = -Math.PI / 2;
  camera.x = player.x; camera.y = player.y; camera.shake = 0;
  playSfx('boom'); vibrate(60); saveGame();
  showBanner('WASTED', 'wasted', 'Больница №42. −$100 и потерянные нервы.', 'Регенерация включена. В следующий раз — Паджерик.', 'ВОССТАНОВИТЬСЯ');
  say('Ты отключился. Больница сорок два', { pitch: 0.9, key: 'wasted', gap: 3000 });
}
function triggerBusted() {
  if (flags.godImm || flags.noWanted) { E.setWanted(0); return; }
  if (game.phase !== 'play') return;
  stats.arrests = (stats.arrests || 0) + 1; player.money = Math.max(0, player.money - 150);
  player.ownedWeapons = ['fists']; player.weaponId = 'fists'; player.ammo = {}; player.mag = {}; player.reloadT = 0; player.reloadId = null;
  failMission('Арест'); E.stopRace(true); E.setWanted(0);
  player.vehicle = null; player.hp = player.maxHp; player.dead = false; player.z = 0; player.vz = 0; player.airT = 0; player.landT = 0;
  player.flying = false; player.boosting = false; player.charging = false; player.chargeT = 0; player.laserActive = false; setLaserLoop(false);
  const h = locations.hospital; player.x = h.x + 130; player.y = locFront(h, 78); player.angle = -Math.PI / 2;
  camera.x = player.x; camera.y = player.y; camera.shake = 0;
  vibrate(60); playSfx('door'); saveGame();
  showBanner('BUSTED', 'busted', 'Оружие конфисковано, −$150.', 'Свободен по звонку адвоката из Пятёрочки.', 'НА СВОБОДУ');
  say('Задержан. Оружие конфисковано', { pitch: 0.95, key: 'busted', gap: 3000 });
}

/* ============================================================
   ФОТО-РЕЖИМ
   ============================================================ */
function applyPhotoFilter(f) {
  photoCam.filter = f || 'none';
  const cls = ['photo-neon', 'photo-noir', 'photo-sunset'];
  [getCanvas2D(), getCanvas3D()].forEach(c => { if (!c) return; c.classList.remove(...cls); if (photoCam.filter !== 'none') c.classList.add('photo-' + photoCam.filter); });
  [['photoFilterNone', 'none'], ['photoFilterNeon', 'neon'], ['photoFilterNoir', 'noir'], ['photoFilterSunset', 'sunset']].forEach(([id, f2]) => { const b = $(id); if (b) b.classList.toggle('active', f2 === photoCam.filter); });
}
function togglePhotoMode() {
  if (game.phase === 'play') {
    exitPointerLock(); clearInputs(); setState('photo');
    photoCam.x = player.x; photoCam.y = player.y; photoCam.z = 14; photoCam.dist = 260;
    photoCam.yaw = input.camYaw || player.angle || -Math.PI / 2; photoCam.pitch = 0.38; photoCam.orbit = photoCam.yaw; photoCam.filter = 'none';
    $('hud').classList.add('hidden'); $('photoBar').classList.remove('hidden'); applyPhotoFilter('none');
    toast('📷 ФОТО-РЕЖИМ: WASD — камера, Q/E — поворот, Space/Shift — наклон, колесо — зум, P — выход', COLORS.cyan);
  } else if (game.phase === 'photo') {
    setState('play'); applyPhotoFilter('none'); $('photoBar').classList.add('hidden'); $('hud').classList.remove('hidden');
    if (settings.muted) $('muteBtn').textContent = '🔇';
    toast('Фото-режим выключен', COLORS.cyan);
  }
}
function updatePhoto(dt) {
  const k = input.keys, sp = 520 * dt;
  if (k.KeyA || k.ArrowLeft) photoCam.x -= sp; if (k.KeyD || k.ArrowRight) photoCam.x += sp;
  if (k.KeyW || k.ArrowUp) photoCam.y -= sp; if (k.KeyS || k.ArrowDown) photoCam.y += sp;
  if (k.KeyQ) photoCam.yaw -= dt * 1.4; if (k.KeyE) photoCam.yaw += dt * 1.4;
  if (k.Space) photoCam.pitch = clamp(photoCam.pitch - dt * 0.9, -0.25, 1.1);
  if (k.ShiftLeft || k.ShiftRight) photoCam.pitch = clamp(photoCam.pitch + dt * 0.9, -0.25, 1.1);
  photoCam.x = clamp(photoCam.x, 100, WORLD_W - 100); photoCam.y = clamp(photoCam.y, 100, WORLD_H - 100);
  photoCam.dist = clamp(photoCam.dist || 260, 90, 900);
  camera.x = photoCam.x; camera.y = photoCam.y;
}
function capturePhotoPNG() {
  try {
    const use3d = game.mode === '3d' && renderer3D.ready;
    const src = use3d ? getCanvas3D() : getCanvas2D();
    if (!src || !src.width || !src.height) { toast('PNG недоступен', COLORS.red); return; }
    const out = document.createElement('canvas'); out.width = src.width; out.height = src.height;
    const c = out.getContext('2d');
    const parts = [PHOTO_FILTERS[photoCam.filter || 'none'], STYLE_FILTERS[settings.style]].filter(x => x && x !== 'none');
    c.filter = parts.length ? parts.join(' ') : 'none';
    c.drawImage(src, 0, 0, out.width, out.height); c.filter = 'none';
    const name = `neon-vice-42-${Date.now()}.png`;
    const download = url => { const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); };
    if (out.toBlob) out.toBlob(blob => { if (!blob) { toast('PNG недоступен', COLORS.red); return; } const url = URL.createObjectURL(blob); download(url); setTimeout(() => URL.revokeObjectURL(url), 2500); toast('📸 Снимок сохранён: ' + name, COLORS.green); playSfx('pickup'); }, 'image/png');
    else { download(out.toDataURL('image/png')); toast('📸 Снимок сохранён: ' + name, COLORS.green); }
  } catch (e) { toast('PNG недоступен', COLORS.red); }
}

/* ============================================================
   ПРИЦЕЛ, КАМЕРА, ПРОЧИЕ ДЕЙСТВИЯ
   ============================================================ */
let prevStyle = 'neon';
function getAimAngle() {
  if (game.mode === '3d') return input.camYaw || 0;
  const w = getActiveWeapon();
  if (coarse || flags.autoAim) {
    if (w && w.cat !== 'melee' && w.kind !== 'throw') {
      let best = null, bd = 420;
      for (const p of peds) { if (p.dead) continue; const d = Math.hypot(p.x - player.x, p.y - player.y); if (d < bd) { bd = d; best = p; } }
      for (const fc of footCops) { if (fc.dead || fc.ally) continue; const d = Math.hypot(fc.x - player.x, fc.y - player.y); if (d < bd) { bd = d; best = fc; } }
      if (best) return Math.atan2(best.y - player.y, best.x - player.x);
    }
    return player.angle;
  }
  const sw = renderer2D.screenToWorld(input.mouseX, input.mouseY);
  return Math.atan2(sw.y - player.y, sw.x - player.x);
}
function cycleCam() {
  player.camPreset = ((player.camPreset || 0) + 1) % 3;
  toast(['📷 КАМЕРА: СТАНДАРТ', '📷 КАМЕРА: БЛИЖЕ', '📷 КАМЕРА: ШИРЕ'][player.camPreset], COLORS.cyan);
}
function toggleToon() {
  if (settings.style === 'toon') { settings.style = prevStyle === 'toon' ? 'neon' : prevStyle; }
  else { prevStyle = settings.style; settings.style = 'toon'; }
  applyStyle(); buildStyleGrid(); saveGame();
  const st = STYLES.find(x => x[0] === settings.style);
  toast('Стиль: ' + (st ? st[1] : settings.style), COLORS.cyan);
}
function togglePause() {
  if (game.phase === 'play') {
    exitPointerLock(); clearInputs(); setState('pause');
    const ps = $('pauseScreen'); if (ps) ps.classList.remove('hidden');
    drawFullMap(); updateModeButtons(); syncSettingsUI(); buildMechList(); buildTurfTab();
  } else if (game.phase === 'pause') {
    const ps = $('pauseScreen'); if (ps) ps.classList.add('hidden');
    setState('play');
  }
}
function drawFullMap() { try { renderer2D.renderFullMap($('fullMapCanvas')); } catch (e) { console.warn('fullmap', e); } }
function toggleMute() {
  settings.muted = !settings.muted; updateMasterGain(); if (settings.muted) cancelSpeech();
  const b = $('muteBtn'); if (b) { b.textContent = settings.muted ? '🔇' : '🔊'; b.classList.toggle('muted', settings.muted); }
  saveGame();
}
function switchRadio() {
  cycleRadio(1); beat.combo = 0;
  setText('radioStation', radio.name); setText('radioTicker', radio.ticker);
  toast('Радио: ' + radio.name, COLORS.magenta);
  if (radio.mode === 'talk') say('В эфире Vice Talk! Курс голды вырос на четыреста процентов', { pitch: 1.1, key: 'talk', gap: 6000 });
}

/* ============================================================
   КОЛЕСО ОРУЖИЯ
   ============================================================ */
function openWeaponWheel() {
  if (game.phase !== 'play') return;
  const grid = $('weaponWheelGrid'), ww = $('weaponWheel'); if (!grid || !ww) return;
  let h = '';
  for (const [cat, label] of WCATS) {
    const list = WEAPONS.filter(w => w.cat === cat); if (!list.length) continue;
    h += `<div class="wheel-cat">${label}</div><div class="wheel-row">`;
    for (const w of list) {
      const owned = w.id === 'fists' || player.ownedWeapons.includes(w.id);
      const act = player.weaponId === w.id;
      const cnt = w.kind === 'melee' ? '∞' : w.kind === 'throw' ? (player.mag[w.id] || 0) : ((player.mag[w.id] || 0) + '/' + (player.ammo[w.id] || 0));
      h += `<button type="button" class="wheel-slot${act ? ' active' : ''}${owned ? '' : ' locked'}${w.gold ? ' goldslot' : ''}" onclick="window._wheelPick('${w.id}')"><b>${w.name}</b><br><span style="font-size:10px;opacity:.75">${owned ? cnt : '🔒'}</span></button>`;
    }
    h += '</div>';
  }
  h += `<div class="wheel-cat">СУПЕРСПОСОБНОСТИ</div><div class="wheel-row"><button type="button" class="wheel-slot laserslot${player.laserActive ? ' active' : ''}" onclick="window._wheelLaser()"><b>ЛАЗЕРЫ (L)</b><br><span style="font-size:10px;opacity:.75">${player.laserActive ? 'ВКЛ' : 'ВЫКЛ'}</span></button><button type="button" class="wheel-slot" onclick="window._wheelBullet()"><b>BULLET TIME (X)</b><br><span style="font-size:10px;opacity:.75">${timers.btTimer > 0 ? 'АКТИВНО' : 'ГОТОВ'}</span></button></div>`;
  grid.innerHTML = h;
  exitPointerLock(); clearInputs(); setState('wheel'); ww.classList.remove('hidden');
}
function closeWeaponWheel() {
  const ww = $('weaponWheel'); if (ww) ww.classList.add('hidden');
  if (game.phase === 'wheel') setState('play');
}
window._wheelPick = id => {
  if (player.ownedWeapons.includes(id)) { E.selectWeapon(id); const w = weaponById(id); toast('Оружие: ' + w.name, w.gold ? COLORS.gold : COLORS.cyan); closeWeaponWheel(); }
  else toast('Не куплено: ' + weaponById(id).name, COLORS.amber);
};
window._wheelLaser = () => { closeWeaponWheel(); E.toggleLaser(); };
window._wheelBullet = () => { closeWeaponWheel(); E.toggleBulletTime(); };

/* ============================================================
   ВВОД
   ============================================================ */
function updatePointerHint() {
  const el = $('pointerHint'); if (!el) return;
  const need = game.mode === '3d' && game.phase === 'play' && !input.pointerLocked && !coarse;
  if (el.classList.contains('hidden') === need) el.classList.toggle('hidden', !need);
}
function bindInput() {
  window.addEventListener('keydown', e => {
    const t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA')) { if (e.code === 'Escape') t.blur(); return; }
    initAudio(); input.keys[e.code] = true;
    keySeq = (keySeq + (e.key || '').toLowerCase()).slice(-8);
    if (keySeq.includes('aboba')) { keySeq = ''; toggleMemeMode(); }
    if (e.repeat) return;
    if (e.code === 'KeyM') { toggleMute(); return; }
    if (e.code === 'KeyP' && (game.phase === 'play' || game.phase === 'photo')) { togglePhotoMode(); return; }
    if (e.code === 'KeyV' && (game.phase === 'play' || game.phase === 'pause')) { setMode(game.mode === '2d' ? '3d' : '2d', true); return; }
    if (game.phase === 'wheel') { if (e.code === 'KeyQ' || e.code === 'Escape') { e.preventDefault(); closeWeaponWheel(); } return; }
    if (game.phase === 'photo') { if (e.code === 'Escape') togglePhotoMode(); return; }
    if (game.phase === 'play') {
      if (e.code === 'Escape') { e.preventDefault(); togglePause(); }
      else if (e.code === 'Tab') { e.preventDefault(); togglePause(); }
      else if (e.code === 'KeyF') E.tryToggleVehicle();
      else if (e.code === 'KeyE') tryInteract();
      else if (e.code === 'KeyG') E.toggleFly();
      else if (e.code === 'KeyL') E.toggleLaser();
      else if (e.code === 'KeyH') E.honkHorn();
      else if (e.code === 'KeyT') E.doEmote();
      else if (e.code === 'KeyU') E.toggleArmy();
      else if (e.code === 'KeyK') E.radialWave();
      else if (e.code === 'KeyX') E.toggleBulletTime();
      else if (e.code === 'KeyC' && !player.flying) cycleCam();
      else if (e.code === 'KeyB') toggleToon();
      else if (e.code === 'KeyR') { if (player.vehicle) switchRadio(); else E.startReload(); }
      else if (e.code === 'KeyQ') { e.preventDefault(); openWeaponWheel(); }
      else if (e.code === 'Space' && !player.vehicle && !player.flying) { e.preventDefault(); player.jumpQueued = true; }
      else if (e.code === 'KeyN') { const a = player.aimAngle ?? player.angle; E.airstrike(player.x + Math.cos(a) * 520, player.y + Math.sin(a) * 520); }
      else if (e.code === 'KeyJ') E.callReinforcements();
      else if (/^Digit[1-9]$/.test(e.code)) {
        const id = QUICK[parseInt(e.code.slice(5), 10) - 1]; if (!id) return;
        if (player.ownedWeapons.includes(id)) { E.selectWeapon(id); toast('Оружие: ' + weaponById(id).name, id === 'golda' ? COLORS.gold : COLORS.cyan); }
        else toast('Не куплено: ' + weaponById(id).name, COLORS.amber);
      }
    }
    else if (game.phase === 'pause' && e.code === 'Escape') { e.preventDefault(); togglePause(); }
    else if (game.phase === 'dialog' && e.code === 'Escape') closeDialog();
    else if (game.phase === 'banner' && (e.code === 'Enter' || e.code === 'Space')) { e.preventDefault(); hideBanner(); }
    else if (game.phase === 'modesel' && e.code === 'Escape') { $('modeSelectScreen').classList.add('hidden'); $('titleScreen').classList.remove('hidden'); setState('title'); }
  });
  window.addEventListener('keyup', e => { input.keys[e.code] = false; });
  window.addEventListener('wheel', e => {
    if (game.phase === 'photo') { photoCam.dist = clamp((photoCam.dist || 260) * (e.deltaY > 0 ? 1.08 : 0.93), 90, 900); return; }
    if (game.phase === 'play' && !player.vehicle) E.cycleWeapon(e.deltaY > 0 ? 1 : -1);
  }, { passive: true });
  window.addEventListener('mousemove', e => {
    input.mouseX = e.clientX; input.mouseY = e.clientY;
    if (game.mode === '3d' && input.pointerLocked && game.phase === 'play') {
      input.camYaw += e.movementX * 0.0028;
      input.camPitch = clamp(input.camPitch + e.movementY * 0.0022, -0.35, 0.72);
    }
  });
  window.addEventListener('contextmenu', e => { if (game.phase === 'play' && (e.target === getCanvas2D() || e.target === getCanvas3D())) e.preventDefault(); });
  window.addEventListener('mousedown', e => {
    if (game.phase !== 'play') return;
    initAudio();
    if (e.target && e.target.closest && e.target.closest('button, .overlay, .modal-card')) return;
    if (e.button === 1) { e.preventDefault(); E.toggleLaser(); return; }
    if (e.button === 2) { input.rightDown = true; return; }
    if (e.button === 0) {
      if (game.mode === '3d' && !input.pointerLocked && e.target === getCanvas3D()) { try { getCanvas3D().requestPointerLock(); } catch (err) { /* ignore */ } }
      input.mouseDown = true;
    }
  });
  window.addEventListener('mouseup', e => { if (e.button === 2) input.rightDown = false; if (e.button === 0) input.mouseDown = false; });
  document.addEventListener('pointerlockchange', () => {
    input.pointerLocked = document.pointerLockElement === getCanvas3D();
    updatePointerHint();
  });
  window.addEventListener('blur', () => { if (game.phase === 'play') togglePause(); clearInputs(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) { if (game.phase === 'play') togglePause(); saveGame(); } });
  window.addEventListener('pagehide', () => saveGame());
  window.addEventListener('resize', () => { renderer2D.resize(); if (renderer3D.ready) renderer3D.resize(); });
  if (coarse) {
    const joy = $('joyZone'), knob = $('joyKnob');
    if (joy && knob) {
      let jAct = false, jx0 = 0, jy0 = 0;
      joy.addEventListener('touchstart', e => { initAudio(); jAct = true; const r = joy.getBoundingClientRect(); jx0 = r.left + r.width / 2; jy0 = r.top + r.height / 2; }, { passive: true });
      joy.addEventListener('touchmove', e => {
        if (!jAct) return; const t = e.touches[0], dx = t.clientX - jx0, dy = t.clientY - jy0, d = Math.min(42, Math.hypot(dx, dy)), a = Math.atan2(dy, dx);
        knob.style.transform = `translate(${Math.cos(a) * d}px,${Math.sin(a) * d}px)`; input.joyX = Math.cos(a) * (d / 42); input.joyY = Math.sin(a) * (d / 42);
      }, { passive: true });
      const jEnd = () => { jAct = false; input.joyX = 0; input.joyY = 0; knob.style.transform = 'translate(0,0)'; };
      joy.addEventListener('touchend', jEnd); joy.addEventListener('touchcancel', jEnd);
    }
    const lz = $('lookZone');
    if (lz) {
      let lx = 0, ly = 0, lAct = false;
      lz.addEventListener('touchstart', e => { lAct = true; lx = e.touches[0].clientX; ly = e.touches[0].clientY; }, { passive: true });
      lz.addEventListener('touchmove', e => {
        if (!lAct || game.mode !== '3d') return; const t = e.touches[0];
        input.camYaw += (t.clientX - lx) * 0.006; input.camPitch = clamp(input.camPitch + (t.clientY - ly) * 0.005, -0.3, 0.7); lx = t.clientX; ly = t.clientY;
      }, { passive: true });
      lz.addEventListener('touchend', () => { lAct = false; }, { passive: true });
    }
    document.querySelectorAll('.tbtn').forEach(btn => {
      const act = btn.dataset.act;
      const down = e => {
        e.preventDefault(); initAudio();
        if (game.phase !== 'play') return;
        if (act === 'car') E.tryToggleVehicle(); else if (act === 'use') tryInteract(); else if (act === 'wheel') openWeaponWheel();
        else if (act === 'horn') E.honkHorn(); else if (act === 'fly') E.toggleFly(); else if (act === 'laser') E.toggleLaser();
        else if (act === 'emo') E.doEmote(); else if (act === 'army') E.toggleArmy(); else if (act === 'wave') E.radialWave();
        else if (act === 'bt') E.toggleBulletTime(); else if (act === 'cam') cycleCam(); else if (act === 'toon') toggleToon();
        else if (act === 'reload') { if (player.vehicle) switchRadio(); else E.startReload(); }
        else if (act === 'fire') input.touchFire = true;
        else if (act === 'sprint') input.touchSprint = true;
        else if (act === 'aim') input.rightDown = true;
        else if (act === 'brake') { if (player.vehicle || player.flying) input.touchBrake = true; else player.jumpQueued = true; }
      };
      const up = e => { if (e) e.preventDefault(); if (act === 'fire') input.touchFire = false; if (act === 'brake') input.touchBrake = false; if (act === 'sprint') input.touchSprint = false; if (act === 'aim') input.rightDown = false; };
      btn.addEventListener('touchstart', down, { passive: false }); btn.addEventListener('touchend', up); btn.addEventListener('touchcancel', up);
      btn.addEventListener('mousedown', down); btn.addEventListener('mouseup', up); btn.addEventListener('mouseleave', up);
    });
  }
}

/* ============================================================
   ШАГ ИГРЫ
   ============================================================ */
function stepGame(dt) {
  if (game.phase === 'photo') { updatePhoto(dt); return; }
  if (game.phase !== 'play') return;
  if (timers.hitStop > 0) { timers.hitStop -= dt; return; }
  RDT = dt;
  const bt0 = timers.btTimer, sl0 = timers.slowMo;
  let ts = 1; if (sl0 > 0) ts *= 0.38; if (bt0 > 0) ts *= 0.38;
  const gdt = dt * ts;
  game.time += dt;
  if (!flags.timeFreeze) game.worldTime = (game.worldTime + gdt * (flags.timeFast ? 4 : flags.timeSlow ? 0.5 : 1)) % DAY_LEN;
  if (flags.nightLock) game.worldTime = DAY_LEN * 0.85; if (flags.dayLock) game.worldTime = DAY_LEN * 0.29;
  setGameTime(game.worldTime);
  // погода
  weather.timer -= dt;
  if (weather.timer <= 0 && !flags.rainForce && !flags.rainNever) {
    if (weather.raining) { weather.raining = false; weather.wetTimer = 60; weather.timer = rnd(90, 160); toast('Дождь закончился', COLORS.cyan); }
    else { weather.raining = true; weather.timer = rnd(32, 60); toast('Неоновый дождь!', COLORS.cyan); }
  }
  if (flags.rainForce) weather.raining = true; if (flags.rainNever) weather.raining = false;
  if (weather.wetTimer > 0) weather.wetTimer = Math.max(0, weather.wetTimer - dt);
  if (weather.raining && Math.random() < dt * 0.06) weather.lightning = 1;
  if (weather.lightning > 0) weather.lightning = Math.max(0, weather.lightning - dt * 3);
  setRain(weather.raining);
  const le = $('lightning'); if (le) le.style.opacity = (weather.lightning > 0 ? (0.25 + weather.lightning * 0.55).toFixed(2) : '0');
  // VIP и GOD
  if (player.vip) { player.vipIncomeTimer += dt; if (player.vipIncomeTimer >= 60) { player.vipIncomeTimer = 0; E.addMoney(40, true); toast('VIP-вклад: +$40', COLORS.amber); } }
  if (flags.godMoney) player.money = 999999999;
  if (timers.streakT > 0) { timers.streakT -= dt; if (timers.streakT <= 0) timers.killStreak = 0; }
  // прицел и огонь
  const w = getActiveWeapon();
  player.aimAngle = getAimAngle();
  if (!player.vehicle && !player.flying && !coarse && game.mode === '2d') player.angle = player.aimAngle;
  const fireHeld = (input.mouseDown || input.touchFire) && !player.vehicle && !player.flying && !player.dead;
  if (player.charging) { if (!fireHeld || w.kind !== 'throw') player.charging = false; }
  else if (fireHeld && !prevFireHeld && w.kind === 'throw') { player.charging = true; player.chargeT = 0; }
  player.wasFirePressed = fireHeld && !prevFireHeld;
  prevFireHeld = fireHeld;
  player.aimHeld = input.rightDown && !player.vehicle && !player.flying;
  // игрок и мир
  if (player.vehicle) E.updatePlayerVehicle(gdt); else E.updatePlayerOnFoot(gdt);
  if (game.phase !== 'play') return;
  E.updateWorld(gdt);
  if (game.phase !== 'play') return;
  timers.btTimer = Math.max(0, bt0 - dt); timers.slowMo = Math.max(0, sl0 - dt);
  player.nearInteract = findNearestInteract();
  updateMission(dt);
  if (game.phase !== 'play') return;
  // арест
  if (player.wanted > 0 && !player.vehicle && !player.flying && !flags.noWanted && !session.race) {
    let close = false;
    for (const fc of footCops) { if (!fc.dead && fc.faction === 'cop' && Math.hypot(fc.x - player.x, fc.y - player.y) < 68) { close = true; break; } }
    if (!close) for (const v of vehicles) { if (v.ai === 'cop' && !v.dead && Math.abs(v.speed) < 90 && Math.hypot(v.x - player.x, v.y - player.y) < 95) { close = true; break; } }
    player.bustedTimer = close ? (player.bustedTimer || 0) + dt : Math.max(0, (player.bustedTimer || 0) - dt * 1.6);
    if (player.bustedTimer >= 2.2) { player.bustedTimer = 0; E.setWanted(0); triggerBusted(); return; }
  } else player.bustedTimer = 0;
  // камера
  const v = player.vehicle;
  let tz = v ? clamp(0.95 - Math.abs(v.speed) / 3200, 0.72, 0.95) : (player.flying ? 0.78 : 1.0);
  if (input.rightDown && w.zoom && !v) tz = 0.62;
  camera.targetZoom = tz; camera.zoom += (tz - camera.zoom) * Math.min(1, dt * 3.5);
  const ck = 1 - Math.exp(-7 * dt);
  camera.x += (player.x - camera.x) * ck; camera.y += (player.y - camera.y) * ck;
  camera.shake *= Math.exp(-6 * dt); if (camera.shake < 0.05) camera.shake = 0;
  if (v) { camera.x += (v.x - player.x) * 0.6; camera.y += (v.y - player.y) * 0.6; }
  // автосохранение
  if (timers.autosaveT >= 30) { timers.autosaveT = 0; saveGame(); updateContinueButton(); }
  // HUD
  hudAcc += dt; if (hudAcc >= 0.08) { hudAcc = 0; updateHUD(); }
  // страховка от NaN
  if (!Number.isFinite(player.x) || !Number.isFinite(player.y)) { player.x = 9000; player.y = 9690; camera.x = 9000; camera.y = 9690; }
  if (!Number.isFinite(player.hp)) player.hp = player.maxHp;
  if (!Number.isFinite(player.money)) player.money = 0;
}

let lastTime = 0, acc = 0;
function loop(ts) {
  if (!lastTime) lastTime = ts;
  const raw = Math.min(0.05, Math.max(0, (ts - lastTime) / 1000 || 0)); lastTime = ts;
  const menu = game.phase === 'title' || game.phase === 'modesel';
  if (!menu && !document.hidden) {
    acc += raw; if (acc > 0.25) acc = 0.25;
    let n = 0; while (acc >= FIXED_DT && n < 5) { stepGame(FIXED_DT); acc -= FIXED_DT; n++; }
  } else acc = 0;
  if (game.phase === 'play') tickMusic(raw);
  if (menu) renderer2D.render();
  else if (game.mode === '3d' && renderer3D.ready) renderer3D.render(raw);
  else if (game.mode === '2d') renderer2D.render();
  updateBubblesDOM(raw); updateFxOverlay(); updatePointerHint();
  requestAnimationFrame(loop);
}

/* ============================================================
   САМОПРОВЕРКА
   ============================================================ */
function runSelfCheck() {
  const issues = [], ok = [];
  const reqIds = ['gameCanvas', 'threeCanvas', 'accentCanvas', 'hud', 'moneyTxt', 'hpBar', 'arBar', 'stBar', 'weaponTxt', 'starsTxt', 'clockTxt', 'districtTxt', 'minimap', 'promptBox', 'toastArea', 'killfeed', 'missionHud', 'radioBar', 'speedo', 'speedoWrap', 'weaponWheel', 'weaponWheelGrid', 'wheelClose', 'photoBar', 'touchControls', 'touchBtns', 'joyZone', 'joyKnob', 'titleScreen', 'startNewBtn', 'continueBtn', 'modeSelectScreen', 'pick2DCard', 'pick3DCard', 'modeBackBtn', 'loading3D', 'load3DFill', 'pauseScreen', 'fullMapCanvas', 'seg2DBtn', 'seg3DBtn', 'qualitySel', 'diffSel', 'volSlider', 'censorTgl', 'vibeTgl', 'exportSaveBtn', 'importSaveBtn', 'importFileInput', 'selfCheckBtn', 'godImmTgl', 'godMoneyTgl', 'godFlyTgl', 'godLaserTgl', 'godAmmoTgl', 'godNoWantedTgl', 'godCashBtn', 'godArsenalBtn', 'spawnSel', 'spawnCarBtn', 'spawnPajeroBtn', 'spawnSportBtn', 'spawnMotoBtn', 'memeModeTgl', 'armyBtn', 'waveBtn', 'styleGrid', 'fitGrid', 'mechSearch', 'mechCat', 'mechList', 'mechCount', 'mechArmyBtn', 'mechWaveBtn', 'mechResetBtn', 'resumeBtn', 'restartMissionBtn', 'toTitleBtn', 'dialogModal', 'dialogContent', 'bannerScreen', 'bannerTitle', 'bannerSub', 'bannerStats', 'bannerBtn', 'fadeLayer', 'modeWipe', 'fxOverlay', 'recBadge', 'crosshair', 'scopeOverlay', 'pointerHint', 'bubbleLayer', 'memePop', 'eggCountTxt', 'muteBtn', 'pauseIconBtn', 'radioStation', 'radioTicker', 'lookZone', 'lightning', 'blind', 'beatHud', 'beatMult', 'turfBar', 'turfList', 'raceList', 'recList', 'turfCollectBtn', 'turfIncomeTxt', 'tab-turf'];
  reqIds.forEach(id => { if (!$(id)) issues.push('Нет DOM #' + id); });
  if (!issues.length) ok.push('DOM: все ' + reqIds.length + ' элементов на месте');
  Object.keys(DEFAULT_FLAGS).forEach(k => { if (typeof flags[k] !== 'boolean') issues.push('Флаг не boolean: ' + k); });
  if (MECH.length < 200) issues.push('MECH.length=' + MECH.length + ' (<200)'); else ok.push('Механик: ' + MECH.length);
  const seen = new Set();
  MECH.forEach(m => { const k = m.t + m.n; if (seen.has(k)) issues.push('Дубль механики: ' + m.n); seen.add(k); if (m.t === 't' && !(m.f in DEFAULT_FLAGS)) issues.push('Механика без флага: ' + m.f); });
  const wids = new Set(); WEAPONS.forEach(w => { if (wids.has(w.id)) issues.push('Дубль оружия: ' + w.id); wids.add(w.id); });
  const f = v => Number.isFinite(v);
  if (!f(player.x) || !f(player.y) || !f(player.hp) || !f(player.money)) issues.push('NaN у игрока');
  if (!f(camera.x) || !f(camera.y)) issues.push('NaN у камеры');
  if (vehicles.some(v => !f(v.x) || !f(v.y) || !f(v.speed))) issues.push('NaN у машины');
  if (peds.some(p => !f(p.x) || !f(p.y))) issues.push('NaN у пешехода');
  if (turfs.some(t => !f(t.control) || !f(t.bank))) issues.push('NaN у района');
  if (session.race && (!f(session.race.startT) || !f(session.race.next))) issues.push('NaN у гонки');
  if (renderer3D.ready) {
    if (renderer3D.pedInst && renderer3D.pedInst.count < Math.min(peds.length, MAX_PEDS)) issues.push('3D: peds ' + renderer3D.pedInst.count + ' < ' + Math.min(peds.length, MAX_PEDS));
    if (renderer3D.armyInst && renderer3D.armyInst.body.count !== ARMY_N) issues.push('3D: армия ' + renderer3D.armyInst.body.count + ' ≠ ' + ARMY_N);
    else if (renderer3D.armyInst) ok.push('3D: армия ' + ARMY_N);
  }
  try {
    const m = renderer2D.ctx.getTransform(); if (!f(m.a) || !f(m.d)) issues.push('2D: NaN в трансформе');
    if (!(renderer2D.canvas.width >= 2 && renderer2D.canvas.height >= 2)) issues.push('2D: канвас не инициализирован');
  } catch (e) { issues.push('2D: ' + e.message); }
  try { console.log('%cNEON VICE v4.1 SELFCHECK', 'color:#19e6ff;font-weight:bold'); console.table(issues.length ? issues.map(x => ({ issue: x })) : ok.map(x => ({ ok: x }))); } catch (e) { /* ignore */ }
  toast(issues.length ? '⚠ SELFCHECK: проблем ' + issues.length : '✅ SELFCHECK OK: ' + ok.length + ' проверок', issues.length ? COLORS.red : COLORS.green);
  return { issues, ok, mech: MECH.length, flags: Object.keys(flags).length, peds: peds.length, vehicles: vehicles.length, turfs: turfs.map(t => Math.round(t.control)), mode: game.mode, phase: game.phase, threeReady: !!renderer3D.ready };
}
window.runSelfCheck = runSelfCheck;

/* ============================================================
   UI-ПРИВЯЗКИ И СТАРТ
   ============================================================ */
function bindTap(id, fn) {
  const el = $(id); if (!el) return;
  const run = e => { if (e) e.stopPropagation(); initAudio(); fn(e); };
  el.addEventListener('click', run);
  el.addEventListener('touchend', e => { e.preventDefault(); run(e); }, { passive: false });
}
function enterGameWithMode(mode, useSave) {
  if (useSave) { const d = loadSave(); if (d) applySaveData(d); }
  $('titleScreen').classList.add('hidden'); $('modeSelectScreen').classList.add('hidden'); $('hud').classList.remove('hidden');
  setState('play'); applyMemeMode(); syncSettingsUI();
  setMode(mode, false).then(ok => {
    if (!ok && mode === '3d') setMode('2d', false);
    camera.x = player.x; camera.y = player.y;
    updateHUD(); saveGame(); updateContinueButton();
    if (!useSave) toast('NEON VICE: город 18000×18000! U — Армия 42, E — пасхалки, H — Падж, V — 3D', COLORS.amber);
  });
}
function bindUI() {
  bindTap('startNewBtn', () => {
    resetRuntimeState(false);
    $('titleScreen').classList.add('hidden'); $('modeSelectScreen').classList.remove('hidden');
    setState('modesel'); startModePreviews(); updateModeButtons();
    if (threeAvailable) warmThree();
  });
  bindTap('modeBackBtn', () => { $('modeSelectScreen').classList.add('hidden'); $('titleScreen').classList.remove('hidden'); setState('title'); });
  bindTap('pick2DCard', () => enterGameWithMode('2d', false));
  bindTap('pick3DCard', () => { if (!threeAvailable) { toast('3D недоступен', COLORS.amber); return; } enterGameWithMode('3d', false); });
  bindTap('continueBtn', () => { const s = loadSave(); resetRuntimeState(true); enterGameWithMode((s && s.mode === '3d' && threeAvailable) ? '3d' : '2d', true); });
  bindTap('muteBtn', toggleMute); bindTap('pauseIconBtn', togglePause);
  bindTap('seg2DBtn', () => setMode('2d', true)); bindTap('seg3DBtn', () => setMode('3d', true));
  bindTap('resumeBtn', togglePause);
  bindTap('restartMissionBtn', () => { if (player.activeMission) { const id = player.activeMission.id; togglePause(); window._startMission(id); } else toast('Нет активной миссии', COLORS.amber); });
  bindTap('toTitleBtn', () => {
    saveGame(); if (game.phase === 'pause') { $('pauseScreen').classList.add('hidden'); }
    exitPointerLock(); clearInputs(); E.stopRace(true); cancelSpeech();
    setState('title'); $('hud').classList.add('hidden'); $('titleScreen').classList.remove('hidden'); $('modeSelectScreen').classList.add('hidden');
    renderer3D.setActive(false); renderer2D.setActive(true); updateContinueButton();
  });
  bindTap('bannerBtn', hideBanner);
  bindTap('wheelClose', closeWeaponWheel);
  const ww = $('weaponWheel'); if (ww) ww.addEventListener('click', e => { if (e.target === ww) closeWeaponWheel(); });
  bindTap('photoFilterNone', () => applyPhotoFilter('none')); bindTap('photoFilterNeon', () => applyPhotoFilter('neon'));
  bindTap('photoFilterNoir', () => applyPhotoFilter('noir')); bindTap('photoFilterSunset', () => applyPhotoFilter('sunset'));
  bindTap('photoSaveBtn', capturePhotoPNG); bindTap('photoExitBtn', togglePhotoMode);
  bindTap('selfCheckBtn', () => { const r = runSelfCheck(); console.log('SELFCHECK RESULT', JSON.stringify(r)); });
  bindTap('turfCollectBtn', () => { E.collectTurfIncome(); buildTurfTab(); });
  bindTap('godCashBtn', () => { player.money += 1000000; stats.cashEarned += 1000000; playSfx('cash'); toast('+$1 000 000!', COLORS.gold); saveGame(); updateHUD(); });
  bindTap('godArsenalBtn', () => { E.unlockArsenal(); flags.godAmmo = true; syncGodUI(); saveGame(); });
  bindTap('spawnPajeroBtn', () => { E.spawnPajeroNear(); toast('Паджерик подан!', COLORS.gold); });
  bindTap('spawnSportBtn', () => { const p = E.findFreeSpotNear(player.x + 70, player.y + 20, 80, 230); vehicles.push(E.makeVehicle('sport', p.x, p.y, { angle: player.angle })); toast('Спорткар подан!', COLORS.magenta); });
  bindTap('spawnMotoBtn', () => { const p = E.findFreeSpotNear(player.x + 60, player.y + 20, 80, 230); vehicles.push(E.makeVehicle('moto', p.x, p.y, { angle: player.angle })); toast('Мото подан!', COLORS.cyan); });
  bindTap('spawnCarBtn', () => {
    const t = ($('spawnSel') || {}).value || 'sedan'; const p = E.findFreeSpotNear(player.x + 70, player.y + 20, 80, 230);
    const v = E.makeVehicle(t, p.x, p.y, { angle: player.angle }); if (t === 'pajero') v.isPajero = true; vehicles.push(v);
    toast('Спавн: ' + ((VEHICLE_TYPES[t] || {}).name || t), COLORS.cyan);
  });
  bindTap('armyBtn', () => { E.toggleArmy(); syncGodUI(); });
  bindTap('waveBtn', () => E.radialWave());
  bindTap('mechArmyBtn', () => { E.toggleArmy(); syncGodUI(); buildMechList(); });
  bindTap('mechWaveBtn', () => E.radialWave());
  bindTap('mechResetBtn', () => { runMech('reset'); });
  document.querySelectorAll('.tabs button').forEach(b => b.addEventListener('click', () => {
    document.querySelectorAll('.tabs button').forEach(x => x.classList.remove('active')); b.classList.add('active');
    document.querySelectorAll('.tabpage').forEach(p => p.classList.remove('active'));
    const pg = $('tab-' + b.dataset.tab); if (pg) pg.classList.add('active');
    const tab = b.dataset.tab;
    if (tab === 'mech') buildMechList(); if (tab === 'style') buildStyleGrid(); if (tab === 'fit') buildFitGrid();
    if (tab === 'turf') buildTurfTab(); if (tab === 'map') drawFullMap();
  }));
  const qs = $('qualitySel'); if (qs) qs.addEventListener('change', e => { settings.quality = e.target.value; renderer2D.resize(); if (renderer3D.ready) { renderer3D.resize(); renderer3D.applyStyle(); } saveGame(); });
  const ds = $('diffSel'); if (ds) ds.addEventListener('change', e => { settings.diff = e.target.value; saveGame(); });
  const vs = $('volSlider'); if (vs) vs.addEventListener('input', e => { settings.vol = parseFloat(e.target.value); updateMasterGain(); saveGame(); });
  const ct = $('censorTgl'); if (ct) ct.addEventListener('change', e => { settings.censor = e.target.checked; saveGame(); });
  const vt = $('vibeTgl'); if (vt) vt.addEventListener('change', e => { settings.vibe = e.target.checked; saveGame(); });
  const gi = $('godImmTgl'); if (gi) gi.addEventListener('change', e => { flags.godImm = e.target.checked; if (e.target.checked) { player.hp = player.maxHp; player.armor = 100; } saveGame(); });
  const gm = $('godMoneyTgl'); if (gm) gm.addEventListener('change', e => { flags.godMoney = e.target.checked; saveGame(); });
  const gf = $('godFlyTgl'); if (gf) gf.addEventListener('change', e => { if (e.target.checked !== player.flying) E.toggleFly(); syncGodUI(); saveGame(); });
  const gl = $('godLaserTgl'); if (gl) gl.addEventListener('change', e => { flags.laserOn = e.target.checked; if (!e.target.checked) { player.laserActive = false; setLaserLoop(false); } else if (!player.laserActive && !player.vehicle) E.toggleLaser(); syncGodUI(); saveGame(); });
  const ga = $('godAmmoTgl'); if (ga) ga.addEventListener('change', e => { flags.godAmmo = e.target.checked; if (e.target.checked) E.unlockArsenal(); saveGame(); });
  const gn = $('godNoWantedTgl'); if (gn) gn.addEventListener('change', e => { flags.noWanted = e.target.checked; if (e.target.checked) E.setWanted(0); saveGame(); });
  const mm = $('memeModeTgl'); if (mm) mm.addEventListener('change', e => { flags.memeMode = e.target.checked; applyMemeMode(); syncGodUI(); saveGame(); });
  const ms = $('mechSearch'); if (ms) ms.addEventListener('input', buildMechList);
  const mc = $('mechCat'); if (mc) mc.addEventListener('change', buildMechList);
  const es = $('exportSaveBtn'); if (es) es.addEventListener('click', () => {
    try {
      const blob = new Blob([JSON.stringify(buildSaveObj(), null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = 'neon-vice-42-save.json'; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000); toast('Сейв экспортирован!', COLORS.green);
    } catch (e) { toast('Не удалось экспортировать', COLORS.red); }
  });
  const isb = $('importSaveBtn'); const ifi = $('importFileInput');
  if (isb && ifi) {
    isb.addEventListener('click', () => ifi.click());
    ifi.addEventListener('change', e => {
      const f = e.target.files && e.target.files[0]; if (!f) return;
      const r = new FileReader();
      r.onload = () => {
        try {
          const d = migrateSave(JSON.parse(r.result)); if (!d) throw new Error('bad save');
          resetRuntimeState(true); applySaveData(d);
          if (renderer3D.ready) { renderer3D.rebuildCity(); worldDirty = false; renderer3D.rebuildPlayerRig(); renderer3D.syncPedCapacity(); }
          saveGame(); syncSettingsUI(); applyStyle(); updateHUD(); updateContinueButton();
          toast('Сейв импортирован!', COLORS.green);
        } catch (err) { toast('Ошибка JSON', COLORS.red); }
      };
      r.readAsText(f); e.target.value = '';
    });
  }
}

/* ============================================================
   СОБЫТИЯ ИГРЫ (шина)
   ============================================================ */
bus.on('wasted', () => { if (game.phase === 'play') triggerWasted(); });
bus.on('convoyLooted', () => {
  const md = session.missionData;
  if (player.activeMissionId === 'm5' && md) { md.looted = (md.looted || 0) + 1; toast(`Конвой ограблен: ${md.looted}/3`, COLORS.gold); }
});
bus.on('raceFinished', data => {
  if (game.phase !== 'play' || !data) return;
  const tr = TRACKS.find(t => t.id === data.track);
  showBanner(data.place === 1 ? 'RACE PASSED' : 'RACE FINISHED', 'passed', tr ? tr.name : 'NEON SPRINT', `${data.place} место • Время: ${data.time.toFixed(1)}с • Приз $${data.prize}`, 'ДАЛЕЕ');
});
bus.on('raceStarted', () => { timers.slowMo = 0.35; });
bus.on('bossKilled', c => { if (c && c.bossName) { toast('💀 ' + c.bossName + ' повержен!', COLORS.gold); camera.shake = Math.max(camera.shake || 0, 14); } });

function boot() {
  try { loadRecords(); } catch (e) { /* ignore */ }
  const ss = $('spawnSel'); if (ss) ss.innerHTML = Object.keys(VEHICLE_TYPES).map(t => `<option value="${t}">${VEHICLE_TYPES[t].name}</option>`).join('');
  const mc = $('mechCat'); if (mc) mc.innerHTML = ['Все', ...new Set(MECH.map(m => m.c))].map(c => `<option value="${c}">${c}</option>`).join('');
  generateWorld(); worldDirty = true;
  E.spawnTraffic(64); E.spawnPeds(150); E.spawnBaseGuards();
  camera.x = player.x; camera.y = player.y; camera.zoom = 1;
  renderer2D.init(); renderer2D.resize(); renderer2D.setActive(true);
  game.worldTime = DAY_LEN * 0.58; setGameTime(game.worldTime);
  setText('radioStation', radio.name); setText('radioTicker', radio.ticker);
  window.__neonEggs = eggsFound;
  window.__nv = { E, player, vehicles, peds, footCops, army, turfs, session, flags, settings, camera, timers, game, weather, renderer2D, renderer3D, photoCam, input, eggsFound, radar: locations };
  applyStyle(); updateContinueButton(); updateModeButtons(); syncSettingsUI(); buildMechList(); buildStyleGrid(); buildFitGrid(); buildTurfTab();
  bindUI(); bindInput();
  setState('title'); $('hud').classList.add('hidden'); $('titleScreen').classList.remove('hidden'); $('modeSelectScreen').classList.add('hidden');
  updateHUD();
  requestAnimationFrame(loop);
  setTimeout(() => { try { const r = runSelfCheck(); console.log('BOOT SELFCHECK', JSON.stringify({ ok: r.issues.length === 0, issues: r.issues, mech: r.mech, flags: r.flags, peds: r.peds, vehicles: r.vehicles })); } catch (e) { console.warn('selfcheck', e); } }, 900);
  window.__gameReady = true;
}
boot();
