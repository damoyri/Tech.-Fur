/* js/render2d.js — яркий top-down 2D-рендер: районы, дороги, здания, риги, эффекты */
import {
  WORLD_W, WORLD_H, ROAD_COORDS, ROAD_W, COLORS, VEHICLE_TYPES, OUTFITS, WEAPONS, EGGS,
  clamp, lerp, rnd, hash2, dist, settings, flags, game, timers, input, camera, weather, heli, session, turfs, beat,
  getActiveWeapon, weaponById,
  player, vehicles, peds, footCops, army, bullets, projectiles, particles, decals, shells, slashes, fires, shockwaves, skidMarks, tracers, airstrikes
} from './state.js';
import {
  buildings, locations, lamps, trees, boards, checkpoints, extras, WATER,
  districtById, districtForCell, groundColorOf, inWater, getNightFactor, getTimePhase, pickups } from './map.js';
import { isHostileToPlayer } from './entities.js';

const TAU = Math.PI * 2;
const FONT = "Rajdhani, 'Segoe UI', sans-serif";
const FONT_R = "Righteous, Rajdhani, sans-serif";

function rr(c, x, y, w, h, r) {
  r = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
  c.beginPath(); c.moveTo(x + r, y); c.lineTo(x + w - r, y); c.quadraticCurveTo(x + w, y, x + w, y + r);
  c.lineTo(x + w, y + h - r); c.quadraticCurveTo(x + w, y + h, x + w - r, y + h); c.lineTo(x + r, y + h);
  c.quadraticCurveTo(x, y + h, x, y + h - r); c.lineTo(x, y + r); c.quadraticCurveTo(x, y, x + r, y); c.closePath();
}
function shade(hex, f) {
  if (typeof hex !== 'string' || hex[0] !== '#' || hex.length < 7) return hex || '#888';
  const n = parseInt(hex.slice(1, 7), 16);
  const r = clamp(Math.round(((n >> 16) & 255) * f), 0, 255), g = clamp(Math.round(((n >> 8) & 255) * f), 0, 255), b = clamp(Math.round((n & 255) * f), 0, 255);
  return '#' + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1);
}
const outfitCache = new Map();
function outfitOf(id) { let o = outfitCache.get(id); if (!o) { o = OUTFITS.find(x => x.id === id) || OUTFITS[0]; outfitCache.set(id, o); } return o; }
function glowCircle(c, x, y, r, color, a = 1) {
  if (r <= 0) return;
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color); g.addColorStop(0.35, color); g.addColorStop(1, 'rgba(0,0,0,0)');
  c.globalAlpha = a; c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); c.globalAlpha = 1;
}

/* ============================================================
   ЗЕМЛЯ, ДОРОГИ, ВОДА
   ============================================================ */
function drawGround(c, x0, y0, x1, y1, night) {
  for (let gx = 0; gx < 9; gx++) for (let gy = 0; gy < 9; gy++) {
    const cx = 1800 + gx * 1800, cy = 1800 + gy * 1800, lx = cx - 900, ty = cy - 900;
    if (cx + 900 < x0 || cx - 900 > x1 || cy + 900 < y0 || cy - 900 > y1) continue;
    const d = districtById(districtForCell(gx, gy));
    c.fillStyle = groundColorOf(d); c.fillRect(lx, ty, 1800, 1800);
    // лёгкая фактура квартала
    c.fillStyle = 'rgba(255,255,255,0.03)';
    for (let i = 0; i < 4; i++) { const h = hash2(gx * 13 + i, gy * 7 + i, 5); if (h > 0.45) c.fillRect(lx + (i * 450 + 40) % 1800, ty + 220 + ((h * 913) % 1200), 300, 220); }
    if (d.id === 'outskirts') { // лесные пятна
      c.fillStyle = 'rgba(20,70,40,0.22)';
      for (let i = 0; i < 7; i++) { const h = hash2(gx * 31 + i, gy * 17 + i, 9); c.beginPath(); c.ellipse(cx + (h - 0.5) * 1500, cy + ((h * 7) % 1 - 0.5) * 1500, 120 + h * 150, 80 + h * 90, h * 3, 0, TAU); c.fill(); }
    }
    if (d.id === 'center') { // плитка на тротуарах
      c.strokeStyle = 'rgba(255,255,255,0.07)'; c.lineWidth = 2;
      for (let k = -700; k <= 700; k += 140) { c.beginPath(); c.moveTo(cx + k, cy - 820); c.lineTo(cx + k, cy + 820); c.moveTo(cx - 820, cy + k); c.lineTo(cx + 820, cy + k); c.stroke(); }
    }
    if (d.id === 'military') { c.strokeStyle = 'rgba(255,216,61,0.10)'; c.lineWidth = 6; c.setLineDash([40, 34]); c.strokeRect(lx + 60, ty + 60, 1680, 1680); c.setLineDash([]); }
    if (d.id === 'industrial') { c.strokeStyle = 'rgba(0,0,0,0.10)'; c.lineWidth = 3; for (let k = 0; k < 3; k++) { c.beginPath(); c.moveTo(lx + 200 + k * 500, ty); c.lineTo(lx + 200 + k * 500, ty + 1800); c.stroke(); } }
  }
}
function drawRoads(c, x0, y0, x1, y1, night) {
  const asphalt = night > 0.5 ? '#2e2a49' : '#454062';
  const curb = night > 0.5 ? '#514a75' : '#6d6694';
  const rx0 = Math.max(0, x0 - 160), rx1 = Math.min(WORLD_W, x1 + 160), ry0 = Math.max(0, y0 - 160), ry1 = Math.min(WORLD_H, y1 + 160);
  const half = ROAD_W / 2;
  for (const rcy of ROAD_COORDS) {
    if (rcy + half < ry0 || rcy - half > ry1) continue;
    c.fillStyle = curb; c.fillRect(rx0, rcy - half - 16, rx1 - rx0, ROAD_W + 32);
    c.fillStyle = asphalt; c.fillRect(rx0, rcy - half, rx1 - rx0, ROAD_W);
    c.fillStyle = 'rgba(255,255,255,0.05)'; c.fillRect(rx0, rcy - half, rx1 - rx0, 10);
  }
  for (const rcx of ROAD_COORDS) {
    if (rcx + half < rx0 || rcx - half > rx1) continue;
    c.fillStyle = curb; c.fillRect(rcx - half - 16, ry0, ROAD_W + 32, ry1 - ry0);
    c.fillStyle = asphalt; c.fillRect(rcx - half, ry0, ROAD_W, ry1 - ry0);
    c.fillStyle = 'rgba(255,255,255,0.05)'; c.fillRect(rcx - half, ry0, 10, ry1 - ry0);
  }
  // разметка (не залезает на перекрёстки)
  const clear = half + 18;
  c.lineCap = 'butt';
  for (const rcy of ROAD_COORDS) {
    if (rcy + half < ry0 || rcy - half > ry1) continue;
    for (let s = 0; s < ROAD_COORDS.length - 1; s++) {
      const a = ROAD_COORDS[s] + clear, b = ROAD_COORDS[s + 1] - clear;
      if (b < rx0 || a > rx1) continue;
      c.strokeStyle = 'rgba(255,214,102,0.75)'; c.lineWidth = 4; c.setLineDash([34, 30]);
      c.beginPath(); c.moveTo(a, rcy); c.lineTo(b, rcy); c.stroke(); c.setLineDash([]);
      c.strokeStyle = 'rgba(255,255,255,0.22)'; c.lineWidth = 2;
      for (const off of [-half * 0.5, half * 0.5]) { c.setLineDash([18, 26]); c.beginPath(); c.moveTo(a, rcy + off); c.lineTo(b, rcy + off); c.stroke(); }
      c.setLineDash([]);
    }
  }
  for (const rcx of ROAD_COORDS) {
    if (rcx + half < rx0 || rcx - half > rx1) continue;
    for (let s = 0; s < ROAD_COORDS.length - 1; s++) {
      const a = ROAD_COORDS[s] + clear, b = ROAD_COORDS[s + 1] - clear;
      if (b < ry0 || a > ry1) continue;
      c.strokeStyle = 'rgba(255,214,102,0.75)'; c.lineWidth = 4; c.setLineDash([34, 30]);
      c.beginPath(); c.moveTo(rcx, a); c.lineTo(rcx, b); c.stroke(); c.setLineDash([]);
      c.strokeStyle = 'rgba(255,255,255,0.22)'; c.lineWidth = 2;
      for (const off of [-half * 0.5, half * 0.5]) { c.setLineDash([18, 26]); c.beginPath(); c.moveTo(rcx + off, a); c.lineTo(rcx + off, b); c.stroke(); }
      c.setLineDash([]);
    }
  }
  // зебры у перекрёстков
  for (const rcx of ROAD_COORDS) for (const rcy of ROAD_COORDS) {
    if (rcx < x0 - 300 || rcx > x1 + 300 || rcy < y0 - 300 || rcy > y1 + 300) continue;
    c.fillStyle = 'rgba(255,255,255,0.5)';
    for (let k = -half + 20; k < half - 20; k += 30) {
      c.fillRect(rcx + k, rcy - half - 40, 16, 26); c.fillRect(rcx + k, rcy + half + 14, 16, 26);
      c.fillRect(rcx - half - 40, rcy + k, 26, 16); c.fillRect(rcx + half + 14, rcy + k, 26, 16);
    }
  }
}
function drawWater(c, x0, y0, x1, y1, night, t) {
  const w = WATER;
  if (x1 < w.x0 || x0 > w.x1 || y1 < w.y0 || y0 > w.y1) return;
  const g = c.createLinearGradient(0, w.y0, 0, w.y1);
  g.addColorStop(0, '#1d8fb8'); g.addColorStop(0.35, '#1672a0'); g.addColorStop(1, '#0d4a74');
  c.fillStyle = g; c.fillRect(w.x0, w.y0, w.x1 - w.x0, Math.max(0, WORLD_H - w.y0));
  c.fillStyle = '#e8dcc0'; c.fillRect(w.x0 - 26, w.y0 - 22, w.x1 - w.x0 + 52, 34); // набережная
  c.fillStyle = '#b8a98c'; for (let x = w.x0; x < w.x1; x += 90) c.fillRect(x, w.y0 - 18, 8, 26);
  c.strokeStyle = 'rgba(255,255,255,0.28)'; c.lineWidth = 3;
  for (let i = 0; i < 26; i++) {
    const yy = w.y0 + 30 + i * 26, ph = t * 1.4 + i * 0.7, xx = w.x0 + ((i * 197) % Math.max(1, w.x1 - w.x0 - 300));
    if (yy > y1 + 20 || yy < y0 - 20 || xx > x1 + 60 || xx < x0 - 200) continue;
    c.beginPath(); c.moveTo(xx + Math.sin(ph) * 26, yy); c.quadraticCurveTo(xx + 50 + Math.sin(ph) * 26, yy - 8, xx + 100 + Math.sin(ph) * 26, yy); c.stroke();
  }
  if (night > 0.4) { c.fillStyle = 'rgba(255,216,61,' + (night * 0.18) + ')'; c.fillRect(w.x0, w.y0 + 20, w.x1 - w.x0, 40); }
}

/* ============================================================
   ЗДАНИЯ
   ============================================================ */
const LANDMARK_ICON = { club: '🦄', bank: '🏦', arena: '🏟', safehouse: '⌂', garage: '⚙', hq42: '42', hospital: '+', ammu: '✹', factory: '⚒', base: '★', port: '⚓', gas1: '⛽', gas2: '⛽', diner: '🍔', kremlin: '♛' };
function drawBuilding(c, b, night, t) {
  const x = b.x - b.w / 2, y = b.y - b.h / 2, w = b.w, h = b.h;
  if (b.destroyed) {
    c.fillStyle = 'rgba(10,6,20,0.4)'; rr(c, x + 8, y + 10, w, h, 10); c.fill();
    c.fillStyle = '#3a3448'; rr(c, x, y, w, h, 8); c.fill();
    for (let i = 0; i < 14; i++) {
      const hx = hash2(b.seed, i, 1), hy = hash2(b.seed, i, 2), hs = hash2(b.seed, i, 3);
      c.fillStyle = hs > 0.6 ? '#ff8a3d' : hs > 0.3 ? '#6a6478' : '#2a2438';
      c.beginPath(); c.arc(x + 20 + hx * (w - 40), y + 20 + hy * (h - 40), 8 + hs * 20, 0, TAU); c.fill();
    }
    return;
  }
  const hgt = b.height || 40;
  c.fillStyle = 'rgba(8,4,22,0.32)'; rr(c, x + 10 + hgt * 0.07, y + 12 + hgt * 0.07, w, h, 10); c.fill();
  // корпус
  const g = c.createLinearGradient(x, y, x + w, y + h);
  g.addColorStop(0, shade(b.color, 1.08)); g.addColorStop(1, shade(b.color, 0.9));
  c.fillStyle = g; rr(c, x, y, w, h, 10); c.fill();
  c.strokeStyle = shade(b.color, 0.62); c.lineWidth = 3; rr(c, x, y, w, h, 10); c.stroke();
  // крыша
  const ins = Math.min(22, w * 0.12, h * 0.12);
  c.fillStyle = b.roof || shade(b.color, 0.6); rr(c, x + ins, y + ins, w - ins * 2, h - ins * 2, 7); c.fill();
  c.fillStyle = 'rgba(255,255,255,0.10)'; rr(c, x + ins, y + ins, w - ins * 2, Math.min(18, h * 0.15), 6); c.fill();
  const style = b.style || 'box';
  const isLandmark = b.type === 'landmark';
  // вентиляция / кондиционеры
  const units = 2 + Math.floor(hash2(b.seed, 3, 4) * 3);
  for (let i = 0; i < units; i++) {
    const ux = x + ins + 20 + hash2(b.seed, i, 5) * Math.max(10, w - ins * 2 - 56), uy = y + ins + 16 + hash2(b.seed, i, 6) * Math.max(10, h - ins * 2 - 44);
    c.fillStyle = night > 0.4 ? '#2c2742' : '#8f88ad'; rr(c, ux, uy, 28 + (i % 2) * 12, 16, 4); c.fill();
    c.fillStyle = 'rgba(0,0,0,0.25)'; c.fillRect(ux + 4, uy + 5, 16, 2);
  }
  if (style === 'panel' || String(b.type).includes('panel')) {
    c.strokeStyle = 'rgba(0,0,0,0.16)'; c.lineWidth = 2;
    for (let xx = x + ins + 44; xx < x + w - ins; xx += 78) { c.beginPath(); c.moveTo(xx, y + ins + 4); c.lineTo(xx, y + h - ins - 4); c.stroke(); }
    c.fillStyle = 'rgba(255,255,255,0.07)'; for (let yy = y + ins + 30; yy < y + h - ins - 10; yy += 46) c.fillRect(x + ins + 4, yy, w - ins * 2 - 8, 4);
  } else if (style === 'tower' || style === 'glass' || String(b.type).includes('tower')) {
    c.fillStyle = 'rgba(140,220,255,0.22)'; rr(c, x + ins + 10, y + ins + 14, (w - ins * 2) * 0.42, h - ins * 2 - 28, 4); c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.25)'; c.lineWidth = 2; for (let k = 1; k < 4; k++) { c.beginPath(); c.moveTo(x + ins + 10, y + ins + 14 + k * (h - ins * 2 - 28) / 4); c.lineTo(x + ins + 10 + (w - ins * 2) * 0.42, y + ins + 14 + k * (h - ins * 2 - 28) / 4); c.stroke(); }
    if (hash2(b.seed, 9, 9) > 0.45) glowCircle(c, x + w * 0.68, y + h * 0.4, 18, b.accent || '#ff2e88', 0.85);
  } else if (style === 'factory' || style === 'warehouse') {
    c.fillStyle = 'rgba(0,0,0,0.18)'; for (let xx = x + ins + 16; xx < x + w - ins - 10; xx += 30) c.fillRect(xx, y + ins + 8, 6, h - ins * 2 - 16);
  }
  // окна по периметру (светятся ночью)
  const lit = night > 0.35 || b.lit;
  for (let i = 0; i < Math.floor(w / 34); i++) for (const yy of [y - 1, y + h - 5]) {
    const on = hash2(b.seed, i, yy > b.y ? 8 : 7) < 0.34 + night * 0.4;
    if (!on) continue; c.fillStyle = lit ? (hash2(b.seed, i, 3) > 0.5 ? 'rgba(255,216,120,0.9)' : 'rgba(140,230,255,0.85)') : 'rgba(255,255,255,0.28)';
    c.fillRect(x + 16 + i * 34, yy, 14, 5);
  }
  for (let i = 0; i < Math.floor(h / 34); i++) for (const xx of [x - 1, x + w - 5]) {
    const on = hash2(b.seed, i, xx > b.x ? 10 : 11) < 0.32 + night * 0.4;
    if (!on) continue; c.fillStyle = lit ? 'rgba(255,230,160,0.85)' : 'rgba(255,255,255,0.25)'; c.fillRect(xx, y + 16 + i * 34, 5, 14);
  }
  // особые стили
  if (isLandmark) {
    c.save();
    if (style === 'kremlin') {
      c.fillStyle = '#c0392b'; rr(c, x + w * 0.3, y + h * 0.18, w * 0.4, h * 0.2, 6); c.fill();
      for (let i = 0; i < 3; i++) { const dx = x + w * (0.24 + i * 0.26), dy = y + h * 0.42; const gg = c.createRadialGradient(dx - 6, dy - 8, 2, dx, dy, 34); gg.addColorStop(0, '#fff3a0'); gg.addColorStop(0.6, '#ffd83d'); gg.addColorStop(1, '#c98a00'); c.fillStyle = gg; c.beginPath(); c.arc(dx, dy, 30, 0, TAU); c.fill(); c.strokeStyle = '#8a5a00'; c.lineWidth = 3; c.stroke(); c.fillStyle = '#ffd83d'; c.fillRect(dx - 3, dy - 46, 6, 18); }
    } else if (style === 'arena') {
      c.strokeStyle = '#ffd83d'; c.lineWidth = 8; c.beginPath(); c.ellipse(b.x, b.y, w * 0.3, h * 0.26, 0, 0, TAU); c.stroke();
      c.fillStyle = 'rgba(255,46,136,0.35)'; c.beginPath(); c.ellipse(b.x, b.y, w * 0.26, h * 0.22, 0, 0, TAU); c.fill();
      c.fillStyle = '#fff7ff'; c.font = `700 ${Math.round(h * 0.14)}px ${FONT_R}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('SLAY 42', b.x, b.y);
    } else if (style === 'hospital') {
      c.fillStyle = '#ff3b5c'; const s = Math.min(w, h) * 0.11; c.fillRect(b.x - s * 0.35, b.y - s, s * 0.7, s * 2); c.fillRect(b.x - s, b.y - s * 0.35, s * 2, s * 0.7);
    } else if (style === 'club') {
      c.strokeStyle = b.neon; c.lineWidth = 6; c.shadowColor = b.neon; c.shadowBlur = 20; rr(c, x + ins + 8, y + ins + 8, w - ins * 2 - 16, h - ins * 2 - 16, 10); c.stroke(); c.shadowBlur = 0;
      c.fillStyle = b.accent; c.beginPath(); c.arc(b.x, b.y, Math.min(w, h) * 0.14, 0, TAU); c.fill();
    } else if (style === 'base') {
      c.strokeStyle = '#ffd83d'; c.lineWidth = 5; c.setLineDash([26, 14]); c.strokeRect(x + ins + 14, y + ins + 14, w - ins * 2 - 28, h - ins * 2 - 28); c.setLineDash([]);
      star(c, b.x, b.y, Math.min(w, h) * 0.16, Math.min(w, h) * 0.07, '#ffd83d');
    } else if (style === 'factory') {
      for (let i = 0; i < 4; i++) { c.fillStyle = '#5a5a6a'; c.beginPath(); c.arc(x + w * (0.22 + i * 0.2), y + h * 0.3, 20, 0, TAU); c.fill(); c.fillStyle = '#2a2a3a'; c.beginPath(); c.arc(x + w * (0.22 + i * 0.2), y + h * 0.3, 12, 0, TAU); c.fill(); }
    } else if (style === 'port') {
      c.fillStyle = '#19e6ff'; c.font = `700 ${Math.round(h * 0.2)}px ${FONT_R}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('⚓', b.x, b.y);
    } else if (style === 'bank') {
      c.fillStyle = '#ffd83d'; for (let i = 0; i < 4; i++) { c.beginPath(); c.arc(x + w * (0.28 + i * 0.145), y + h * 0.42, 18, 0, TAU); c.fill(); c.fillStyle = '#b8860b'; }
    } else if (style === 'gas' || style === 'diner') {
      c.fillStyle = style === 'gas' ? '#ff2e88' : '#ffd166'; rr(c, x + ins + 10, y + ins + 10, w - ins * 2 - 20, 26, 8); c.fill();
      c.fillStyle = 'rgba(255,255,255,0.85)'; for (let i = 0; i < 5; i++) c.fillRect(x + ins + 20 + i * (w - ins * 2 - 40) / 4 - 6, y + ins + 14, 12, 18);
    } else if (style === 'garage') {
      c.fillStyle = 'rgba(0,0,0,0.35)'; for (let i = 0; i < 3; i++) rr(c, x + w * 0.12 + i * w * 0.27, y + h - ins - 34, w * 0.2, 30, 4), c.fill();
    }
    c.restore();
  }
  // вывеска
  const sign = b.sign || b.name;
  if (sign) {
    const fs = clamp(Math.round(Math.min(w / 9, h / 4.2)), 11, 30);
    c.save(); c.font = `700 ${fs}px ${FONT_R}`; c.textAlign = 'center'; c.textBaseline = 'middle';
    const ty = y + h - Math.max(14, ins * 0.75);
    c.fillStyle = 'rgba(10,5,24,0.72)'; const tw = Math.min(w - 16, c.measureText(sign).width + 22); rr(c, b.x - tw / 2, ty - fs * 0.68, tw, fs * 1.36, 5); c.fill();
    c.shadowColor = b.neon || '#ffd83d'; c.shadowBlur = 10 + night * 14; c.fillStyle = b.neon || '#ffd83d'; c.fillText(sign, b.x, ty + 1, w - 24); c.restore();
  }
  // повреждения
  if (b.hp < b.maxHp) {
    const fr = clamp(b.hp / b.maxHp, 0, 1);
    c.fillStyle = 'rgba(10,5,24,0.8)'; c.fillRect(x + 8, y - 14, w - 16, 7);
    c.fillStyle = fr > 0.5 ? '#43e08a' : fr > 0.25 ? '#ffd166' : '#ff4863'; c.fillRect(x + 8, y - 14, (w - 16) * fr, 7);
    if (fr < 0.6) { c.fillStyle = 'rgba(20,15,30,0.55)'; for (let i = 0; i < 4; i++) { const hx = hash2(b.seed, i, 21) * (w - 40), hy = hash2(b.seed, i, 22) * (h - 30); c.beginPath(); c.arc(x + 20 + hx, y + 15 + hy, 9 + hash2(b.seed, i, 23) * 16, 0, TAU); c.fill(); } }
  }
  if (isLandmark) {
    const loc = locations[b.landmark]; if (loc) {
      c.fillStyle = 'rgba(15,8,32,0.82)'; c.beginPath(); c.arc(x + 22, y + 22, 17, 0, TAU); c.fill();
      c.strokeStyle = b.neon || '#ffd83d'; c.lineWidth = 3; c.stroke();
      c.fillStyle = b.neon || '#ffd83d'; c.font = `700 13px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(LANDMARK_ICON[b.landmark] || '★', x + 22, y + 23);
    }
  }
}
function star(c, cx, cy, R, r, color) {
  c.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rd = i % 2 ? r : R; c.lineTo(cx + Math.cos(a) * rd, cy + Math.sin(a) * rd); } c.closePath(); c.fillStyle = color; c.fill();
}

/* ============================================================
   ДЕКОР: лампы, деревья, билборды, КПП, экстракты, пикапы
   ============================================================ */
function drawProps(c, x0, y0, x1, y1, night, t) {
  // деревья
  for (const tr of trees) {
    if (tr.x < x0 - 60 || tr.x > x1 + 60 || tr.y < y0 - 60 || tr.y > y1 + 60) continue;
    const s = tr.s || 1;
    c.fillStyle = 'rgba(8,4,22,0.28)'; c.beginPath(); c.ellipse(tr.x + 8 * s, tr.y + 10 * s, 22 * s, 15 * s, 0, 0, TAU); c.fill();
    if (tr.type === 'pine') {
      c.fillStyle = '#1d6a48'; for (let k = 0; k < 3; k++) { c.beginPath(); c.arc(tr.x - 6 * s + k * 6 * s, tr.y - 4 * s + (k % 2) * 8 * s, 16 * s, 0, TAU); c.fill(); }
      c.fillStyle = '#2f9a62'; c.beginPath(); c.arc(tr.x - 2 * s, tr.y - 6 * s, 13 * s, 0, TAU); c.fill();
    } else if (tr.type === 'palm') {
      c.strokeStyle = '#8a6a3a'; c.lineWidth = 5 * s; c.beginPath(); c.moveTo(tr.x, tr.y + 8 * s); c.lineTo(tr.x, tr.y); c.stroke();
      c.strokeStyle = '#2fb56a'; c.lineWidth = 6 * s; c.lineCap = 'round';
      for (let k = 0; k < 6; k++) { const a = k / 6 * TAU + 0.3; c.beginPath(); c.moveTo(tr.x, tr.y); c.quadraticCurveTo(tr.x + Math.cos(a) * 16 * s, tr.y + Math.sin(a) * 16 * s - 8 * s, tr.x + Math.cos(a) * 28 * s, tr.y + Math.sin(a) * 28 * s); c.stroke(); }
      c.lineCap = 'butt';
    } else {
      c.fillStyle = '#2f9a62'; c.beginPath(); c.arc(tr.x, tr.y - 3 * s, 21 * s, 0, TAU); c.fill();
      c.fillStyle = '#43c07a'; c.beginPath(); c.arc(tr.x - 6 * s, tr.y - 9 * s, 13 * s, 0, TAU); c.fill();
    }
  }
  // билборды
  for (const bd of boards) {
    if (bd.x < x0 - 160 || bd.x > x1 + 160 || bd.y < y0 - 100 || bd.y > y1 + 100) continue;
    c.save(); c.translate(bd.x, bd.y); c.rotate(bd.rot || 0);
    c.fillStyle = 'rgba(8,4,22,0.35)'; c.fillRect(-bd.w / 2 + 8, -bd.h / 2 + 10, bd.w, bd.h);
    c.fillStyle = '#1a1033'; c.fillRect(-bd.w / 2, -bd.h / 2, bd.w, bd.h);
    c.strokeStyle = bd.color || '#ff2e88'; c.lineWidth = 5; c.shadowColor = bd.color || '#ff2e88'; c.shadowBlur = night > 0.3 ? 16 : 6; c.strokeRect(-bd.w / 2, -bd.h / 2, bd.w, bd.h); c.shadowBlur = 0;
    c.fillStyle = bd.color || '#ffd166'; c.font = `700 15px ${FONT_R}`; c.textAlign = 'center'; c.textBaseline = 'middle';
    wrapText(c, bd.text, 0, 0, bd.w - 22, 17);
    c.restore();
  }
  // КПП и блокпосты
  for (const cp of checkpoints) {
    if (cp.x < x0 - 240 || cp.x > x1 + 240 || cp.y < y0 - 240 || cp.y > y1 + 240) continue;
    c.save(); c.translate(cp.x, cp.y);
    c.fillStyle = '#4c5a3c'; rr(c, -cp.w / 2, -cp.h / 2, cp.w, cp.h, 6); c.fill();
    c.fillStyle = '#ffd83d'; for (let k = -Math.max(cp.w, cp.h) / 2 + 12; k < Math.max(cp.w, cp.h) / 2 - 8; k += 30) { if (cp.w > cp.h) c.fillRect(k, -cp.h / 2 + 3, 16, 7); else c.fillRect(-cp.w / 2 + 3, k, 7, 16); }
    c.fillStyle = '#e8e4f0'; c.fillRect(-6, -cp.h / 2 - 4, 12, 12); c.fillRect(-6, cp.h / 2 - 8, 12, 12);
    c.strokeStyle = '#ff4863'; c.lineWidth = 3; c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -cp.h / 2 - 52); c.stroke();
    c.fillStyle = '#ff4863'; c.fillRect(0, -cp.h / 2 - 52, 34, 20); c.fillStyle = '#fff3c4'; c.font = `700 12px ${FONT_R}`; c.textAlign = 'center'; c.fillText('42', 17, -cp.h / 2 - 37);
    c.restore();
  }
  // экстракты
  for (const ex of extras) {
    if (ex.x < x0 - 220 || ex.x > x1 + 220 || ex.y < y0 - 220 || ex.y > y1 + 220) continue;
    const ty = ex.type;
    if (ty === 'watchtower') {
      c.fillStyle = 'rgba(8,4,22,0.3)'; c.fillRect(ex.x - 20, ex.y - 12, 54, 54);
      c.fillStyle = ex.color || '#7a8764'; rr(c, ex.x - 25, ex.y - 25, 50, 50, 5); c.fill(); c.strokeStyle = '#2d3a24'; c.lineWidth = 3; c.stroke();
      c.fillStyle = '#ffd166'; c.fillRect(ex.x - 14, ex.y - 14, 28, 8);
      glowCircle(c, ex.x, ex.y, 70, 'rgba(255,216,100,0.25)', 0.5 + night * 0.5);
    } else if (ty === 'barrier') {
      c.save(); c.translate(ex.x, ex.y); c.rotate(ex.rot || 0); c.fillStyle = ex.color || '#e0a53a'; rr(c, -34, -8, 68, 16, 5); c.fill(); c.fillStyle = '#1a1033'; for (let k = -24; k < 30; k += 20) c.fillRect(k, -7, 9, 14); c.restore();
    } else if (ty === 'tankStatic' || ty === 'btrStatic') {
      c.save(); c.translate(ex.x, ex.y); c.rotate((ex.rot || 0) + Math.PI / 2);
      c.fillStyle = '#1a1626'; c.fillRect(-30, -46, 12, 92); c.fillRect(18, -46, 12, 92);
      c.fillStyle = ex.color || '#6d8158'; rr(c, -24, -44, 48, 88, 9); c.fill(); c.fillStyle = shade(ex.color || '#6d8158', 0.75); c.beginPath(); c.arc(0, -2, 17, 0, TAU); c.fill();
      c.strokeStyle = '#2d3a24'; c.lineWidth = 6; c.beginPath(); c.moveTo(0, -6); c.lineTo(0, -64); c.stroke(); c.restore();
    } else if (ty === 'chimney') {
      c.fillStyle = 'rgba(8,4,22,0.35)'; c.beginPath(); c.arc(ex.x + 12, ex.y + 12, 28, 0, TAU); c.fill();
      c.fillStyle = ex.color || '#d8d0c8'; c.beginPath(); c.arc(ex.x, ex.y, 26, 0, TAU); c.fill(); c.fillStyle = '#2a2438'; c.beginPath(); c.arc(ex.x, ex.y, 16, 0, TAU); c.fill();
      glowCircle(c, ex.x, ex.y - 40, 46, 'rgba(200,200,220,0.25)', 0.7);
    } else if (ty === 'crane') {
      c.save(); c.translate(ex.x, ex.y); c.rotate((ex.rot || 0) + Math.sin(t * 0.3 + ex.x) * 0.25);
      c.strokeStyle = ex.color || '#ffd166'; c.lineWidth = 9; c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -140); c.stroke();
      c.strokeStyle = shade(ex.color || '#ffd166', 0.7); c.lineWidth = 5; c.beginPath(); c.moveTo(0, -140); c.lineTo(110, -110); c.stroke();
      c.fillStyle = '#19e6ff'; c.fillRect(102, -112, 16, 16);
      c.strokeStyle = '#e8dcc8'; c.lineWidth = 2; c.beginPath(); c.moveTo(110, -108); c.lineTo(110, -40); c.stroke(); c.restore();
      glowCircle(c, ex.x, ex.y - 130, 40, 'rgba(255,80,80,0.5)', 0.5 + 0.5 * Math.sin(t * 3 + ex.x));
    } else if (ty === 'pipe') {
      c.save(); c.translate(ex.x, ex.y); c.rotate(ex.rot || 0); c.fillStyle = 'rgba(8,4,22,0.3)'; c.fillRect(-90, -4, 190, 30);
      c.fillStyle = ex.color || '#a89ab8'; rr(c, -95, -14, 190, 28, 8); c.fill(); c.fillStyle = 'rgba(255,255,255,0.18)'; c.fillRect(-90, -10, 180, 6); c.restore();
    }
  }
  // фонари
  for (const lp of lamps) {
    const dx = lp.x - camera.x, dy = lp.y - camera.y;
    if (Math.abs(dx) > (x1 - x0) / 2 + 120 || Math.abs(dy) > (y1 - y0) / 2 + 120) continue;
    const on = night > 0.28 && !lp.down;
    if (on) { c.save(); c.globalCompositeOperation = 'lighter'; glowCircle(c, lp.x, lp.y, 96, lp.color || '#ffd166', 0.20 * night); glowCircle(c, lp.x, lp.y, 34, '#fff3c4', 0.5 * night); c.restore(); }
    c.fillStyle = lp.down ? '#4a4458' : on ? '#fff3c4' : '#8a84a0'; c.beginPath(); c.arc(lp.x, lp.y, 5, 0, TAU); c.fill();
    c.fillStyle = 'rgba(20,12,40,0.7)'; c.beginPath(); c.arc(lp.x, lp.y, 2.4, 0, TAU); c.fill();
  }
}
function wrapText(c, text, x, y, maxW, lh) {
  const words = String(text).split(' '); let line = '', lines = [];
  for (const w of words) { const test = line ? line + ' ' + w : w; if (c.measureText(test).width > maxW && line) { lines.push(line); line = w; } else line = test; }
  if (line) lines.push(line); if (lines.length > 2) { lines = lines.slice(0, 2); lines[1] += '…'; }
  lines.forEach((l, i) => c.fillText(l, x, y + (i - (lines.length - 1) / 2) * lh, maxW));
}
function drawPickups(c, night, t) {
  for (const p of pickups) {
    if (!p.active) continue;
    const bob = Math.sin(t * 3 + (p.id || 0)) * 4;
    const col = p.kind === 'cash' ? '#43e08a' : p.kind === 'gold' ? '#ffd83d' : p.kind === 'ammo' ? '#ffb14a' : '#ff4863';
    c.save(); c.globalCompositeOperation = 'lighter'; glowCircle(c, p.x, p.y + bob * 0.3, 34, col, 0.45 + 0.2 * Math.sin(t * 4 + p.id)); c.restore();
    c.fillStyle = col; c.beginPath(); c.arc(p.x, p.y + bob * 0.4, 11, 0, TAU); c.fill(); c.strokeStyle = '#fff7ff'; c.lineWidth = 2.5; c.stroke();
    c.fillStyle = '#140b2b'; c.font = `700 13px ${FONT_R}`; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(p.kind === 'cash' ? '$' : p.kind === 'gold' ? '★' : p.kind === 'ammo' ? '▮' : '+', p.x, p.y + bob * 0.4 + 1);
    if (p.temp) { c.strokeStyle = col; c.globalAlpha = clamp(p.life / 6, 0, 0.6); c.lineWidth = 2; c.beginPath(); c.arc(p.x, p.y, 17, 0, TAU); c.stroke(); c.globalAlpha = 1; }
  }
}

// __R2D_PART2__

/* ============================================================
   МАШИНЫ (вид сверху, длина вдоль локальной +Y)
   ============================================================ */
function wheels(c, w, h, inset, ww, wl, axles) {
  c.fillStyle = '#0e0b16';
  for (const ay of axles) for (const s of [-1, 1]) { rr(c, s * (w / 2) - (s > 0 ? 0 : ww) + s * inset * -1 * 0, ay - wl / 2, ww, wl, 3); c.fill(); }
}
function wheelSet(c, w, h, ww, wl, ys, inset = 0) {
  c.fillStyle = '#0e0b16';
  for (const y of ys) for (const s of [-1, 1]) { const x = s * (w / 2 - inset) - (s > 0 ? 0 : ww); rr(c, x, y - wl / 2, ww, wl, 3); c.fill(); }
   c.fillStyle = '#3a3550';
  for (const y of ys) for (const s of [-1, 1]) { const x = s * (w / 2 - inset) - (s > 0 ? 0 : ww) + ww / 2; c.beginPath(); c.arc(x, y, ww * 0.32, 0, TAU); c.fill(); }
}
function lightBar(c, v, night) {
  const ph = Math.floor((v.sirenT || 0) * 6) % 2;
  c.save(); c.globalCompositeOperation = 'lighter';
  glowCircle(c, -6, -2, 34, ph ? '#ff2e5a' : '#2e6bff', 0.65); glowCircle(c, 6, -2, 34, ph ? '#2e6bff' : '#ff2e5a', 0.65); c.restore();
  c.fillStyle = ph ? '#ff4863' : '#3a8dff'; c.fillRect(-10, -5, 9, 7); c.fillStyle = ph ? '#3a8dff' : '#ff4863'; c.fillRect(1, -5, 9, 7);
}
function drawVehicle(c, v, t, night) {
  const w = v.w, h = v.h, ty = v.type;
  c.save(); c.translate(v.x, v.y); c.rotate(v.angle - Math.PI / 2);
  if (v.dead) {
    const age = v.deadT || 0;
    if (age > 13) { c.restore(); return; }
    c.fillStyle = 'rgba(0,0,0,0.35)'; rr(c, -w / 2 + 4, -h / 2 + 6, w, h, 8); c.fill();
    c.fillStyle = '#1c1826'; rr(c, -w / 2, -h / 2, w, h, 8); c.fill();
    c.fillStyle = '#332c40'; rr(c, -w / 2 + 5, -h / 2 + h * 0.2, w - 10, h * 0.55, 5); c.fill();
    c.save(); c.globalCompositeOperation = 'lighter'; const fl = 0.45 + 0.35 * Math.sin(t * 17 + v.seed); glowCircle(c, 0, -h * 0.1, 46 + 6 * Math.sin(t * 13 + v.seed), 'rgba(255,140,50,' + fl + ')', 0.8); c.restore();
    c.restore(); return;
  }
  // тень
  c.fillStyle = 'rgba(6,3,18,0.38)'; rr(c, -w / 2 + 6, -h / 2 + 8, w, h, 9); c.fill();
  const build = VEHICLE_TYPES[ty] || VEHICLE_TYPES.sedan;
  const col = v.police ? '#f2f0ff' : (v.color || '#7f8bd8');
  const dark = shade(col, 0.62), light = shade(col, 1.22);
  // фары (свет ночью)
  if (night > 0.25) {
    c.save(); c.globalCompositeOperation = 'lighter';
    for (const s of [-1, 1]) { const g = c.createLinearGradient(0, h / 2, 0, h / 2 + 170); g.addColorStop(0, 'rgba(255,240,170,' + (0.42 * night) + ')'); g.addColorStop(1, 'rgba(255,240,170,0)'); c.fillStyle = g; c.beginPath(); c.moveTo(s * w * 0.22, h / 2 - 2); c.lineTo(s * w * 0.5, h / 2 - 2); c.lineTo(s * w * 1.15, h / 2 + 170); c.lineTo(s * w * 0.12, h / 2 + 170); c.closePath(); c.fill(); }
    c.restore();
  }
  if (ty === 'tank') {
    c.fillStyle = '#1c1826'; rr(c, -w / 2, -h / 2, w * 0.26, h, 5); c.fill(); rr(c, w / 2 - w * 0.26, -h / 2, w * 0.26, h, 5); c.fill();
    c.fillStyle = '#3a3550'; for (let y = -h / 2 + 8; y < h / 2 - 4; y += 14) { c.fillRect(-w / 2 + 2, y, w * 0.26 - 4, 5); c.fillRect(w / 2 - w * 0.26 + 2, y, w * 0.26 - 4, 5); }
    const g = c.createLinearGradient(-w * 0.3, 0, w * 0.3, 0); g.addColorStop(0, dark); g.addColorStop(0.5, light); g.addColorStop(1, dark);
    c.fillStyle = g; rr(c, -w * 0.3, -h * 0.44, w * 0.6, h * 0.88, 6); c.fill();
    c.fillStyle = dark; c.beginPath(); c.ellipse(0, -h * 0.02, w * 0.25, h * 0.2, 0, 0, TAU); c.fill(); c.strokeStyle = shade(col, 0.4); c.lineWidth = 3; c.stroke();
    c.fillStyle = '#3e4a32'; rr(c, -4, -h * 0.72, 8, h * 0.74, 3); c.fill(); c.fillStyle = '#1a1626'; c.fillRect(-5, -h * 0.72, 10, 7);
    c.fillStyle = '#ffd83d'; star(c, 0, -h * 0.02, 8, 3.5, '#ffd83d');
    c.fillStyle = '#fff3a0'; c.fillRect(-w * 0.26, h * 0.4, 7, 5); c.fillRect(w * 0.26 - 7, h * 0.4, 7, 5); c.fillStyle = '#ff4863'; c.fillRect(-w * 0.24, -h * 0.45, 6, 4); c.fillRect(w * 0.24 - 6, -h * 0.45, 6, 4);
  } else if (ty === 'btr') {
    wheelSet(c, w, h, 9, 20, [-h * 0.36, -h * 0.14, h * 0.14, h * 0.36], 2);
    const g = c.createLinearGradient(-w * 0.3, 0, w * 0.3, 0); g.addColorStop(0, dark); g.addColorStop(0.45, light); g.addColorStop(1, dark);
    c.fillStyle = g; c.beginPath(); c.moveTo(-w * 0.32, -h * 0.42); c.lineTo(w * 0.32, -h * 0.42); c.lineTo(w * 0.4, -h * 0.2); c.lineTo(w * 0.34, h * 0.46); c.lineTo(-w * 0.34, h * 0.46); c.lineTo(-w * 0.4, -h * 0.2); c.closePath(); c.fill();
    c.strokeStyle = shade(col, 0.45); c.lineWidth = 3; c.stroke();
    c.fillStyle = 'rgba(0,0,0,0.2)'; c.fillRect(-w * 0.3, h * 0.16, w * 0.6, 5);
    c.fillStyle = dark; c.beginPath(); c.ellipse(0, -h * 0.06, w * 0.2, h * 0.13, 0, 0, TAU); c.fill(); c.strokeStyle = '#2d3a24'; c.lineWidth = 3; c.stroke();
    c.fillStyle = '#3e4a32'; rr(c, -3.5, -h * 0.58, 7, h * 0.52, 2); c.fill();
    c.fillStyle = '#9fd8ff'; c.fillRect(-w * 0.22, h * 0.34, w * 0.44, 6);
    c.fillStyle = '#ffe9a0'; c.fillRect(-w * 0.3, h * 0.43, 8, 4); c.fillRect(w * 0.3 - 8, h * 0.43, 8, 4);
  } else if (ty === 'truck') {
    wheelSet(c, w, h, 9, 18, [-h * 0.32, -h * 0.14, h * 0.24, h * 0.38], 2);
    // кузов-тент
    c.fillStyle = dark; rr(c, -w / 2, -h / 2, w, h * 0.64, 6); c.fill();
    c.fillStyle = light; rr(c, -w / 2 + 4, -h / 2 + 4, w - 8, h * 0.64 - 8, 4); c.fill();
    c.strokeStyle = 'rgba(0,0,0,0.22)'; c.lineWidth = 2; for (let y = -h / 2 + 22; y < -h / 2 + h * 0.62; y += 24) { c.beginPath(); c.moveTo(-w / 2 + 5, y); c.lineTo(w / 2 - 5, y); c.stroke(); }
    c.fillStyle = v.convoy ? '#ffd83d' : '#ff4863'; rr(c, -w * 0.2, -h * 0.28, w * 0.4, 22, 3); c.fill(); c.fillStyle = '#140b2b'; c.font = `700 14px ${FONT_R}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(v.convoy ? '42' : 'ГРУЗ', 0, -h * 0.28 + 11);
    if (v.convoy) { c.fillStyle = '#3a3a22'; c.fillRect(-w / 2 + 2, h * 0.16, w - 4, h * 0.2); c.fillStyle = '#ffd83d'; c.fillRect(-w / 2 + 6, h * 0.2, w - 12, 4); c.fillRect(-w / 2 + 6, h * 0.27, w - 12, 4); }
    // кабина
    c.fillStyle = dark; rr(c, -w * 0.44, h * 0.16, w * 0.88, h * 0.32, 7); c.fill();
    c.fillStyle = light; rr(c, -w * 0.4, h * 0.2, w * 0.8, h * 0.23, 5); c.fill();
    c.fillStyle = '#16213e'; rr(c, -w * 0.33, h * 0.3, w * 0.66, 10, 3); c.fill();
    c.fillStyle = '#fff3a0'; c.fillRect(-w * 0.38, h * 0.44, 8, 5); c.fillRect(w * 0.38 - 8, h * 0.44, 8, 5);
  } else if (ty === 'limo') {
    wheelSet(c, w, h, 9, 17, [-h * 0.3, h * 0.3], 2);
    const g = c.createLinearGradient(-w / 2, 0, w / 2, 0); g.addColorStop(0, '#0d0a18'); g.addColorStop(0.45, '#3a3058'); g.addColorStop(0.6, '#6a5a90'); g.addColorStop(1, '#120e20');
    c.fillStyle = g; rr(c, -w / 2, -h / 2, w, h, 10); c.fill(); c.strokeStyle = '#ffd83d'; c.lineWidth = 2.5; rr(c, -w / 2 + 3, -h / 2 + 3, w - 6, h - 6, 8); c.stroke();
    c.fillStyle = '#16213e'; rr(c, -w * 0.36, h * 0.16, w * 0.72, 10, 3); c.fill(); rr(c, -w * 0.36, -h * 0.34, w * 0.72, 9, 3); c.fill(); rr(c, -w * 0.3, -h * 0.02, w * 0.6, 8, 3); c.fill();
    c.fillStyle = 'rgba(255,255,255,0.14)'; c.fillRect(-w * 0.3, -h * 0.25, w * 0.6, 10);
    c.fillStyle = '#ff2e88'; c.fillRect(-2, -h * 0.4, 4, 14); c.fillStyle = '#19e6ff'; c.fillRect(-2, -h * 0.4, 4, 14);
    if (v.bossKind === 'mayor' || v.isBoss) { c.fillStyle = '#ffd83d'; c.fillRect(-w * 0.3, -h * 0.46, 10, 7); c.fillRect(w * 0.3 - 10, -h * 0.46, 10, 7); c.fillStyle = '#fff3a0'; c.fillRect(-w * 0.34, h * 0.45, 8, 5); c.fillRect(w * 0.34 - 8, h * 0.45, 8, 5); }
    c.save(); c.globalCompositeOperation = 'lighter'; glowCircle(c, 0, -h * 0.36, 24, Math.floor(t * 5) % 2 ? '#3a8dff' : '#ff2e5a', 0.8); c.restore();
  } else if (ty === 'moto') {
    wheelSet(c, w, h, 6, 16, [-h * 0.34, h * 0.34], 0);
    c.fillStyle = col; rr(c, -w * 0.34, -h * 0.24, w * 0.68, h * 0.46, 6); c.fill(); c.fillStyle = light; rr(c, -w * 0.2, -h * 0.16, w * 0.4, h * 0.22, 4); c.fill();
    c.fillStyle = '#ffd83d'; c.fillRect(-w * 0.3, -h * 0.04, w * 0.6, 3);
    // райдер
    c.fillStyle = '#2a2340'; rr(c, -w * 0.42, -h * 0.08, w * 0.84, 18, 6); c.fill(); c.fillStyle = '#f6cda8'; c.beginPath(); c.arc(0, 0, 7, 0, TAU); c.fill(); c.fillStyle = col; c.beginPath(); c.arc(0, -1, 7.5, Math.PI, TAU); c.fill();
    c.fillStyle = '#fff3a0'; c.beginPath(); c.arc(0, h * 0.42, 3, 0, TAU); c.fill();
  } else if (ty === 'sport' || ty === 'pajero' || ty === 'uaz' || ty === 'pickup' || ty === 'taxi' || ty === 'sedan') {
    const suv = ty === 'pajero' || ty === 'uaz' || ty === 'pickup';
    const ww = ty === 'sport' ? 10 : ty === 'pajero' || ty === 'uaz' ? 11 : 9, wl = ty === 'sport' ? 17 : 16;
    wheelSet(c, w, h, ww, wl, [-h * 0.3, h * 0.3], ty === 'sport' ? 1 : 2);
    // кузов
    const bodyR = ty === 'sport' ? 11 : ty === 'pajero' || ty === 'uaz' ? 6 : 9;
    const g = c.createLinearGradient(-w / 2, 0, w / 2, 0); g.addColorStop(0, dark); g.addColorStop(0.42, col); g.addColorStop(0.6, light); g.addColorStop(1, dark);
    c.fillStyle = g; rr(c, -w / 2, -h / 2, w, h, bodyR); c.fill();
    c.strokeStyle = shade(col, 0.45); c.lineWidth = 2.5; rr(c, -w / 2, -h / 2, w, h, bodyR); c.stroke();
    // стёкла и крыша
    c.fillStyle = '#14203c';
    const cabTop = ty === 'pickup' ? -h * 0.12 : -h * 0.3, cabH = ty === 'pickup' ? h * 0.34 : ty === 'pajero' || ty === 'uaz' ? h * 0.5 : h * 0.44;
    rr(c, -w * 0.36, cabTop, w * 0.72, 9, 3); c.fill(); // лобовое
    if (ty !== 'pickup') { rr(c, -w * 0.34, cabTop + cabH - 8, w * 0.68, 8, 3); c.fill(); }
    c.fillStyle = light; rr(c, -w * 0.36, cabTop + 8, w * 0.72, Math.max(8, cabH - 16), ty === 'suv' ? 4 : 6); c.fill();
    if (ty === 'pickup') {
      c.fillStyle = shade(col, 0.78); rr(c, -w * 0.42, -h * 0.46, w * 0.84, h * 0.34, 5); c.fill(); c.strokeStyle = 'rgba(0,0,0,0.25)'; c.lineWidth = 2; for (let y = -h * 0.42; y < -h * 0.16; y += 10) { c.beginPath(); c.moveTo(-w * 0.4, y); c.lineTo(w * 0.4, y); c.stroke(); }
    }
    if (ty === 'taxi') { c.fillStyle = '#140b2b'; for (let i = 0; i < 6; i++) { c.fillStyle = i % 2 ? '#140b2b' : '#fff7ff'; c.fillRect(-w * 0.22 + i * w * 0.074, -h * 0.08, w * 0.074, 6); } c.fillStyle = '#ffd166'; c.fillRect(-10, -h * 0.12, 20, 7); c.fillStyle = '#140b2b'; c.font = `700 8px ${FONT_R}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('ТАКСИ', 0, -h * 0.12 + 4); }
    if (ty === 'sport') {
      c.fillStyle = '#fff7ff'; c.fillRect(-2.5, -h * 0.48, 5, h * 0.92); c.fillStyle = 'rgba(255,255,255,0.35)'; c.fillRect(-w * 0.45, -h * 0.5, w * 0.9, 6);
      c.fillStyle = '#1a1033'; c.fillRect(-w * 0.52, -h * 0.5, w * 1.04, 8); // антикрыло
    }
    if (ty === 'pajero') {
      c.fillStyle = '#232c3c'; rr(c, -w * 0.34, -h * 0.2, w * 0.68, h * 0.3, 4); c.fill();
      c.strokeStyle = 'rgba(255,255,255,0.35)'; c.lineWidth = 2; c.beginPath(); c.moveTo(-w * 0.3, -h * 0.16); c.lineTo(-w * 0.3, h * 0.06); c.moveTo(w * 0.3, -h * 0.16); c.lineTo(w * 0.3, h * 0.06); c.stroke();
      c.fillStyle = '#ffd83d'; c.fillRect(-w * 0.52, -h * 0.22, w * 1.04, 5); c.fillStyle = '#14101f'; c.beginPath(); c.arc(0, -h * 0.54 + 4, 12, 0, TAU); c.fill(); c.strokeStyle = '#8f98ad'; c.lineWidth = 3; c.stroke(); c.fillStyle = '#3b4f6b'; c.beginPath(); c.arc(0, -h * 0.54 + 4, 5, 0, TAU); c.fill();
      c.fillStyle = '#c8d0dc'; c.fillRect(-w * 0.4, h * 0.46, w * 0.8, 5); // кенгурятник
    }
    if (ty === 'uaz') {
      c.fillStyle = shade(col, 0.72); rr(c, -w * 0.38, -h * 0.44, w * 0.76, h * 0.28, 4); c.fill();
      c.fillStyle = '#1a1626'; c.beginPath(); c.arc(0, -h * 0.5 + 6, 11, 0, TAU); c.fill(); c.strokeStyle = '#7a8a5c'; c.lineWidth = 3; c.stroke();
      c.fillStyle = '#2d3a24'; c.beginPath(); c.arc(0, -h * 0.04, 15, 0, TAU); c.fill(); c.fillStyle = '#4e6b4f'; c.beginPath(); c.arc(0, -h * 0.04, 9, 0, TAU); c.fill(); c.fillStyle = '#1f2a1a'; c.fillRect(-2, -h * 0.04, 4, 22);
      c.fillStyle = '#ffd83d'; c.font = `700 11px ${FONT_R}`; c.textAlign = 'center'; c.fillText('42', 0, h * 0.36);
    }
    if (v.police) {
      c.fillStyle = '#27365c'; c.fillRect(-w * 0.5, -h * 0.08, w, h * 0.16);
      c.fillStyle = '#fff7ff'; c.font = `700 9px ${FONT_R}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('42', 0, 0);
      lightBar(c, v, night);
    }
    // фонари и стопы
    c.fillStyle = '#fff3a0'; rr(c, -w * 0.42, h / 2 - 5, 8, 5, 2); c.fill(); rr(c, w * 0.42 - 8, h / 2 - 5, 8, 5, 2); c.fill();
    c.fillStyle = v.braking || v.speed < -5 ? '#ff3344' : '#b02030'; rr(c, -w * 0.42, -h / 2, 8, 4, 2); c.fill(); rr(c, w * 0.42 - 8, -h / 2, 8, 4, 2); c.fill();
    if ((v.nos > 0 && v === player.vehicle && player.boosting) || flags.nitroFlames && v.wheelSpin > 1) {
      c.save(); c.globalCompositeOperation = 'lighter'; for (const s of [-1, 1]) { glowCircle(c, s * w * 0.24, -h / 2 - 12, 22, s > 0 ? '#19e6ff' : '#ff2e88', 0.9); } c.restore();
    }
    // мигалка копа/конвоя
    if (v.ai === 'cop' && player.wanted > 0) lightBar(c, v, night);
    if (v.ally) { c.strokeStyle = '#ffd83d'; c.lineWidth = 3; rr(c, -w / 2 - 4, -h / 2 - 4, w + 8, h + 8, 10); c.stroke(); }
    if (v.convoy && v.disabled && !v.looted) {
      c.fillStyle = 'rgba(10,5,24,0.75)'; rr(c, -w * 0.5, -h * 0.6, w, 18, 4); c.fill(); c.fillStyle = '#ffd83d'; c.font = `700 12px ${FONT_R}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('E — ОГРАБИТЬ', 0, -h * 0.6 + 9);
    }
  } else {
    // запасной вариант
    wheelSet(c, w, h, 9, 16, [-h * 0.3, h * 0.3], 2);
    const g = c.createLinearGradient(-w / 2, 0, w / 2, 0); g.addColorStop(0, dark); g.addColorStop(0.5, light); g.addColorStop(1, dark);
    c.fillStyle = g; rr(c, -w / 2, -h / 2, w, h, 9); c.fill();
    c.fillStyle = '#16213e'; rr(c, -w * 0.34, -h * 0.28, w * 0.68, h * 0.5, 6); c.fill();
  }
  // игрок за рулём — подсветка
  if (v === player.vehicle) { c.strokeStyle = flags.beatOn && beat.active ? 'rgba(25,230,255,0.7)' : 'rgba(255,216,61,0.55)'; c.lineWidth = 3; rr(c, -w / 2 - 5, -h / 2 - 5, w + 10, h + 10, 12); c.stroke(); }
  if (v.flashT > 0) { c.fillStyle = 'rgba(255,255,255,' + clamp(v.flashT * 5, 0, 0.6) + ')'; rr(c, -w / 2, -h / 2, w, h, 9); c.fill(); }
  c.restore();
}

/* ============================================================
   ЛЮДИ (слоёные 2D-риги)
   ============================================================ */
function drawHuman(c, o) {
  const sc = o.scale || 1;
  const pal = o.pal || o;
  const ph = o.walkPhase || 0;
  c.save(); c.translate(o.x, o.y);
  // тень
  c.fillStyle = 'rgba(6,3,18,0.30)'; c.beginPath(); c.ellipse(3 * sc, 5 * sc, 12 * sc, 8 * sc, 0, 0, TAU); c.fill();
  c.rotate((o.angle || 0) - Math.PI / 2);
  if (o.dead) {
    c.rotate(0.9); c.fillStyle = shade(pal.shirt, 0.7); rr(c, -7 * sc, -13 * sc, 14 * sc, 24 * sc, 5 * sc); c.fill();
    c.fillStyle = pal.skin; c.beginPath(); c.arc(0, 13 * sc, 6 * sc, 0, TAU); c.fill(); c.fillStyle = pal.hair; c.beginPath(); c.arc(0, 15 * sc, 6 * sc, 0, Math.PI); c.fill();
    c.restore(); return;
  }
  const st = Math.sin(ph), st2 = Math.cos(ph);
  const swing = o.moving === false ? st * 1.5 : st * 5.2;
  const dk = (hex, f) => shade(hex || '#555', f);
  // ноги
  c.fillStyle = dk(pal.pants, 0.78); rr(c, -6.5 * sc - 2, -3 * sc - swing, 5.5 * sc, 12 * sc, 2.4 * sc); c.fill();
  c.fillStyle = pal.pants; rr(c, 1 * sc + 2, -3 * sc + swing, 5.5 * sc, 12 * sc, 2.4 * sc); c.fill();
  c.fillStyle = '#15121f'; rr(c, -6.5 * sc - 2, 7 * sc - swing, 5.5 * sc, 4 * sc, 2 * sc); c.fill(); rr(c, 1 * sc + 2, 7 * sc + swing, 5.5 * sc, 4 * sc, 2 * sc); c.fill();
  // плащ / кейп
  if (o.cape || pal.cape) {
    c.fillStyle = o.capeColor || pal.capeColor || '#7a1f2e';
    c.beginPath(); c.moveTo(-10 * sc, 6 * sc); c.quadraticCurveTo(-15 * sc - st * 2, -8 * sc, -9 * sc, -17 * sc); c.lineTo(9 * sc, -17 * sc); c.quadraticCurveTo(15 * sc + st * 2, -8 * sc, 10 * sc, 6 * sc); c.closePath(); c.fill();
    c.fillStyle = 'rgba(255,255,255,0.14)'; c.fillRect(-7 * sc, -15 * sc, 14 * sc, 3 * sc);
  }
  // руки (сзади)
  const armSw = st2 * 3.5;
  c.fillStyle = dk(o.coat || pal.coat ? (pal.coatColor || '#2a1656') : pal.shirt, 0.82);
  rr(c, -11.5 * sc, -3 * sc - armSw, 4.5 * sc, 12 * sc, 2.2 * sc); c.fill();
  if (!o.weapon || o.weapon.kind === 'melee' || o.weapon.kind === 'fists' || o.weapon.kind === 'throw') rr(c, 7 * sc, -3 * sc + armSw, 4.5 * sc, 12 * sc, 2.2 * sc), c.fill();
  // торс
  const puffer = o.puffer || pal.puffer;
  const bodyW = (puffer ? 11.5 : o.armorVest || pal.armorVest ? 9.5 : 8.2) * sc, bodyH = (puffer ? 15 : 14) * sc;
  if (puffer) {
    c.fillStyle = shade(pal.shirt, 0.72); rr(c, -bodyW - 0.5, -8 * sc, bodyW * 2 + 1, bodyH, 6 * sc); c.fill();
    c.strokeStyle = 'rgba(0,0,0,0.25)'; c.lineWidth = 1.6; for (let k = -4; k <= 4; k += 4) { c.beginPath(); c.moveTo(-bodyW + 1, k * sc); c.lineTo(bodyW - 1, k * sc); c.stroke(); }
    c.fillStyle = '#d8cfc0'; rr(c, -bodyW, -10 * sc, bodyW * 2, 4.5 * sc, 3 * sc); c.fill(); // меховой воротник
    c.strokeStyle = '#ffd83d'; c.lineWidth = 2.2; c.beginPath(); c.arc(0, -3 * sc, 5 * sc, 0.2, Math.PI - 0.2); c.stroke(); // цепь
  } else {
    c.fillStyle = pal.shirt; rr(c, -bodyW, -7 * sc, bodyW * 2, bodyH, 4.5 * sc); c.fill();
    c.strokeStyle = dk(pal.shirt, 0.55); c.lineWidth = 1.8; rr(c, -bodyW, -7 * sc, bodyW * 2, bodyH, 4.5 * sc); c.stroke();
  }
  if (pal.whiteShirt) { c.fillStyle = '#f6f2ff'; c.beginPath(); c.moveTo(-3 * sc, -6 * sc); c.lineTo(3 * sc, -6 * sc); c.lineTo(0, 3 * sc); c.closePath(); c.fill(); }
  if (pal.tie || pal.bowtie) { c.fillStyle = pal.bowtie ? '#ff2e88' : '#140b2b'; if (pal.bowtie) { c.beginPath(); c.arc(-3 * sc, -5 * sc, 2.3 * sc, 0, TAU); c.arc(3 * sc, -5 * sc, 2.3 * sc, 0, TAU); c.fill(); } else { c.beginPath(); c.moveTo(0, -5 * sc); c.lineTo(2.5 * sc, -2 * sc); c.lineTo(0, 5 * sc); c.lineTo(-2.5 * sc, -2 * sc); c.closePath(); c.fill(); } }
  if (pal.purpleLapel) { c.strokeStyle = '#8b5cff'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(-5 * sc, -6 * sc); c.lineTo(-1 * sc, 2 * sc); c.moveTo(5 * sc, -6 * sc); c.lineTo(1 * sc, 2 * sc); c.stroke(); }
  if (pal.goldSuit || pal.goldTrim) { c.strokeStyle = '#ffd83d'; c.lineWidth = 2; rr(c, -bodyW + 2, -5.5 * sc, bodyW * 2 - 4, bodyH - 3, 3 * sc); c.stroke(); if (pal.goldSuit) { c.fillStyle = 'rgba(255,236,140,0.35)'; rr(c, -bodyW + 2, -5.5 * sc, bodyW * 2 - 4, bodyH - 3, 3 * sc); c.fill(); } }
  if (pal.neonStripes) { c.strokeStyle = '#19e6ff'; c.lineWidth = 2; c.beginPath(); c.moveTo(-5 * sc, -5 * sc); c.lineTo(-5 * sc, 6 * sc); c.moveTo(5 * sc, -5 * sc); c.lineTo(5 * sc, 6 * sc); c.stroke(); c.strokeStyle = '#ff2e88'; c.beginPath(); c.moveTo(-2 * sc, -5 * sc); c.lineTo(-2 * sc, 6 * sc); c.moveTo(2 * sc, -5 * sc); c.lineTo(2 * sc, 6 * sc); c.stroke(); }
  if (pal.stripes) { c.fillStyle = '#fff7ff'; c.fillRect(-bodyW * 0.6, -3 * sc, bodyW * 1.2, 2.4 * sc); c.fillRect(-bodyW * 0.6, 1 * sc, bodyW * 1.2, 2.4 * sc); }
  if (pal.hawaii) { c.fillStyle = '#ffe066'; for (let i = 0; i < 5; i++) { c.beginPath(); c.arc(-bodyW + 3 + i * 3.2 * sc, (-4 + (i % 2) * 6) * sc, 1.6 * sc, 0, TAU); c.fill(); } }
  if (o.armorVest || pal.armorVest || o.army) {
    c.fillStyle = o.army ? '#55663f' : '#2c3a5c'; rr(c, -bodyW + 1, -5 * sc, bodyW * 2 - 2, bodyH - 4, 3 * sc); c.fill();
    c.fillStyle = 'rgba(0,0,0,0.25)'; for (let k = 0; k < 3; k++) c.fillRect(-bodyW + 4, (-2 + k * 3.6) * sc, bodyW * 2 - 8, 1.5 * sc);
    if (o.army || pal.patch42 || pal.epaulettes) { c.fillStyle = '#ffd83d'; c.fillRect(-bodyW + 2, -6 * sc, 4 * sc, 2.2 * sc); c.fillRect(bodyW - 2 - 4 * sc, -6 * sc, 4 * sc, 2.2 * sc); }
    if (pal.patch42) { c.fillStyle = '#ffd83d'; c.font = `700 ${7 * sc}px ${FONT_R}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('42', bodyW * 0.4, 1 * sc); }
  }
  if (pal.emblem || pal.emblem42) { c.fillStyle = pal.emblem42 ? '#ffd83d' : '#ff2e88'; if (pal.emblem42) { c.font = `700 ${7 * sc}px ${FONT_R}`; c.textAlign = 'center'; c.fillText('42', 0, -2 * sc); } else { star(c, 0, -2 * sc, 4 * sc, 1.8 * sc, '#ffd83d'); } }
  if (o.chains || pal.chains) { c.strokeStyle = '#ffd83d'; c.lineWidth = 2; c.beginPath(); c.arc(0, -4.5 * sc, 5.5 * sc, 0.15, Math.PI - 0.15); c.stroke(); c.fillStyle = '#ffd83d'; c.beginPath(); c.arc(0, 1 * sc, 2.2 * sc, 0, TAU); c.fill(); }
  // оружие в руках
  const wp = o.weapon;
  if (wp && wp.kind === 'gun') {
    const long = wp.cat === 'sniper' ? 30 : wp.cat === 'rifle' || wp.cat === 'heavy' ? 24 : wp.cat === 'smg' ? 19 : wp.cat === 'shotgun' ? 21 : 14;
    c.fillStyle = '#2a2540'; rr(c, 5 * sc, 5 * sc, 5 * sc, long * sc, 2 * sc); c.fill();
    c.fillStyle = '#5a5478'; c.fillRect(5.6 * sc + 1.2 * sc, 5 * sc + long * sc * 0.55, 2.6 * sc, 5 * sc);
    c.fillStyle = wp.gold ? '#ffd83d' : '#3b3654'; rr(c, 4 * sc, 10 * sc, 7 * sc, 6 * sc, 1.5 * sc); c.fill();
  } else if (wp && wp.kind === 'melee') {
    c.strokeStyle = wp.id === 'bat' ? '#b8863b' : wp.gold ? '#ffd83d' : wp.id === 'knife' ? '#dfe8ff' : '#dfe8ff'; c.lineWidth = (wp.id === 'bat' ? 4 : 2.6) * sc; c.lineCap = 'round';
    c.beginPath(); c.moveTo(8 * sc, 6 * sc); c.lineTo((wp.id === 'katana' ? 9 : 11) * sc, (15 + (wp.id === 'bat' ? 2 : 5)) * sc); c.stroke(); c.lineCap = 'butt';
  } else if (wp && wp.kind === 'throw' && o.charging) {
    c.fillStyle = wp.gold ? '#ffd83d' : '#ff8a3d'; c.beginPath(); c.arc(11 * sc, 9 * sc, (4 + (o.chargeT || 0) * 2.5) * sc, 0, TAU); c.fill();
  }
  // передняя рука с оружием
  if (wp && wp.kind === 'gun') { c.fillStyle = pal.shirt; rr(c, 5.5 * sc, 0, 4.6 * sc, 10 * sc, 2.2 * sc); c.fill(); c.fillStyle = pal.skin; c.beginPath(); c.arc(8 * sc, 10 * sc, 2.4 * sc, 0, TAU); c.fill(); }
  // голова
  const hy = 5.5 * sc;
  c.fillStyle = pal.skin || '#f6cda8'; c.beginPath(); c.arc(0, hy, 6.4 * sc, 0, TAU); c.fill();
  c.strokeStyle = 'rgba(0,0,0,0.22)'; c.lineWidth = 1.3; c.stroke();
  // волосы / затылок (вид сверху: волосы сзади)
  c.fillStyle = pal.hair || '#2a1f18'; c.beginPath(); c.arc(0, hy - 0.5 * sc, 6.5 * sc, Math.PI * 0.95, Math.PI * 2.05); c.fill();
  if (pal.beard) { c.fillStyle = pal.hair || '#2a1f18'; c.beginPath(); c.arc(0, hy + 1.5 * sc, 5 * sc, 0.2, Math.PI - 0.2); c.fill(); }
  // очки / визор
  if (o.glasses || pal.glasses || pal.neonGlasses || pal.visor) {
    c.fillStyle = pal.neonGlasses ? '#ff2e88' : pal.visor ? '#19e6ff' : '#141024'; rr(c, -6 * sc, hy - 0.6 * sc, 12 * sc, 3 * sc, 1.4 * sc); c.fill();
    c.fillStyle = 'rgba(255,255,255,0.55)'; c.fillRect(-4 * sc, hy - 0.2 * sc, 2.4 * sc, 1 * sc); c.fillRect(1.6 * sc, hy - 0.2 * sc, 2.4 * sc, 1 * sc);
  }
  // головные уборы
  const hat = o.hat || 'none';
  if (pal.crown) { c.fillStyle = '#ffd83d'; for (let k = -1; k <= 1; k++) { c.beginPath(); c.moveTo(k * 4.5 * sc - 2.5 * sc, hy - 3 * sc); c.lineTo(k * 4.5 * sc, hy - 8.5 * sc); c.lineTo(k * 4.5 * sc + 2.5 * sc, hy - 3 * sc); c.closePath(); c.fill(); } c.fillStyle = '#ff2e88'; c.beginPath(); c.arc(0, hy - 3 * sc, 1.2 * sc, 0, TAU); c.fill(); }
  else if (pal.fedora) { c.fillStyle = '#1a1424'; c.beginPath(); c.ellipse(0, hy - 1.5 * sc, 9 * sc, 6.5 * sc, 0, 0, TAU); c.fill(); c.fillStyle = '#3a2a4a'; c.beginPath(); c.ellipse(0, hy - 2.5 * sc, 5 * sc, 4 * sc, 0, 0, TAU); c.fill(); }
  else if (pal.copCap || pal.cap || pal.beret || pal.army || hat === 'cap' || hat === 'ushanka' || hat === 'beanie' || hat === 'panama' || hat === 'hood') {
    let hc = o.hatColor || pal.hatColor || pal.shirt || '#ffd166';
    if (pal.copCap) hc = '#25407a'; if (pal.beret || pal.army || o.army) hc = o.army ? '#5b6b45' : '#6b7a4f'; if (hat === 'ushanka') hc = '#5a5048'; if (hat === 'beanie') hc = o.hatColor || '#ff2e88'; if (hat === 'hood') hc = pal.shirt;
    c.fillStyle = hc; c.beginPath(); c.arc(0, hy - 1 * sc, 6.8 * sc, Math.PI * 0.9, Math.PI * 2.1); c.fill();
    if (pal.copCap || pal.cap || hat === 'cap') { c.fillStyle = shade(hc, 0.7); rr(c, -5.5 * sc, hy + 2.6 * sc, 11 * sc, 3.2 * sc, 1.4 * sc); c.fill(); }
    if (pal.copCap || pal.beret || pal.army) { c.fillStyle = '#ffd83d'; c.beginPath(); c.arc(0, hy - 1.6 * sc, 1.5 * sc, 0, TAU); c.fill(); }
    if (hat === 'panama') { c.fillStyle = shade(hc, 1.1); c.beginPath(); c.ellipse(0, hy - 1 * sc, 10 * sc, 7 * sc, 0, 0, TAU); c.fill(); }
    if (hat === 'ushanka') { c.fillStyle = '#d8cfc0'; rr(c, -7 * sc, hy - 4 * sc, 14 * sc, 3 * sc, 1.5 * sc); c.fill(); }
  } else if (o.helmet) { c.fillStyle = o.helmet; c.beginPath(); c.arc(0, hy - 0.4 * sc, 7.4 * sc, 0, TAU); c.fill(); c.fillStyle = 'rgba(255,255,255,0.25)'; c.beginPath(); c.arc(-2 * sc, hy - 2.5 * sc, 2.4 * sc, 0, TAU); c.fill(); }
  // эмоции
  if (o.emoteT > 0) { c.fillStyle = '#ffd83d'; c.font = `700 ${13 * sc}px ${FONT_R}`; c.textAlign = 'center'; c.fillText('♪', 13 * sc, -12 * sc + Math.sin(ph * 3) * 3); }
  if (o.hitT > 0) { c.fillStyle = 'rgba(255,255,255,' + clamp(o.hitT * 4, 0, 0.65) + ')'; c.beginPath(); c.arc(0, 0, 13 * sc, 0, TAU); c.fill(); }
  if (o.stunT > 0) { c.fillStyle = '#19e6ff'; c.font = `700 ${11 * sc}px ${FONT_R}`; c.textAlign = 'center'; c.fillText('✦', -10 * sc + Math.sin(ph * 4) * 3, -14 * sc); c.fillText('✦', 10 * sc, -14 * sc + Math.cos(ph * 4) * 3); }
  c.restore();
}
function playerOutfit() {
  const o = outfitOf(player.outfit);
  return Object.assign({}, o, { cape: !!o.cape, crown: !!o.crown, puffer: !!o.puffer, armorVest: !!o.armorVest, glasses: !!o.glasses, chains: !!o.chains });
}
function drawPlayer(c, t) {
  const w = getActiveWeapon();
  const pal = playerOutfit();
  if (player.vehicle) {
    // игрок внутри машины: маленький маркер-иконка над крышей
    return;
  }
  const alt = player.flying ? -player.z * 0.22 : 0;
  if (player.flying) { c.fillStyle = 'rgba(0,0,0,0.28)'; c.beginPath(); c.ellipse(player.x + 14, player.y + 18, 15, 9, 0, 0, TAU); c.fill(); }
  drawHuman(c, {
    x: player.x, y: player.y + alt, angle: player.aimAngle ?? player.angle, walkPhase: player.walkPhase, pal, scale: 1.08 + (player.flying ? player.z / 500 : 0),
    moving: player.moving, weapon: w, charging: player.charging, chargeT: player.chargeT, cape: pal.cape, capeColor: pal.capeColor, glasses: pal.glasses, chains: pal.chains, puffer: pal.puffer, armorVest: pal.armorVest,
    emoteT: player.emoteT, hitT: timers.flashT > 0.08 ? 0.2 : 0, stunT: 0
  });
  // аура талантов
  if (player.spawnProtect > 0) { c.strokeStyle = 'rgba(25,230,255,' + (0.35 + 0.3 * Math.sin(t * 8)) + ')'; c.lineWidth = 2.5; c.beginPath(); c.arc(player.x, player.y, 24, 0, TAU); c.stroke(); }
  if (player.charging) { c.strokeStyle = 'rgba(255,216,61,0.85)'; c.lineWidth = 3; c.beginPath(); c.arc(player.x, player.y, 20 + clamp(player.chargeT, 0, 1.3) * 14, 0, TAU); c.stroke(); }
  if (player.laserActive) drawLaserBeam(c, player, w);
}
function drawLaserBeam(c, pl, w) {
  if (!pl.laserActive || pl.vehicle) return;
  const a = pl.aimAngle ?? pl.angle; const sx = pl.x + Math.cos(a + Math.PI / 2) * 4 - Math.sin(a + Math.PI / 2) * 6, sy = pl.y + Math.sin(a + Math.PI / 2) * 4 + Math.cos(a + Math.PI / 2) * 6;
  let tx, ty, hit = pl.laserHit;
  if (hit && hit.x !== undefined) { tx = hit.x; ty = hit.y; } else if (hit) { tx = hit.x; ty = hit.y; } else { tx = pl.x + Math.cos(a) * 560; ty = pl.y + Math.sin(a) * 560; }
  const col = flags.laserBlue ? ['#3a8dff', '#19e6ff', '#fff7ff'] : ['#ff2e88', '#ff4863', '#ffd83d'];
  c.save(); c.globalCompositeOperation = 'lighter'; c.lineCap = 'round';
  for (let k = 0; k < 3; k++) { c.strokeStyle = col[k]; c.globalAlpha = 0.75 - k * 0.2; c.lineWidth = 13 - k * 4; c.beginPath(); c.moveTo(sx, sy); c.lineTo(tx, ty); c.stroke(); }
  glowCircle(c, tx, ty, 26 + Math.sin(clock() * 30) * 5, col[0], 0.85);
  glowCircle(c, sx, sy, 12, col[2], 0.8);
  c.restore();
}
function clock() { return performance.now() / 1000; }

// __R2D_PART3__

/* ============================================================
   ЭФФЕКТЫ
   ============================================================ */
function drawEffects(c, t, night) {
  // декали и следы
  for (const d of decals) { c.globalAlpha = clamp(d.life / d.maxLife, 0, 1) * 0.85; c.fillStyle = d.color; c.beginPath(); c.arc(d.x, d.y, d.r, 0, TAU); c.fill(); }
  c.globalAlpha = 1;
  for (const s of skidMarks) { c.save(); c.globalAlpha = clamp(s.life / 9, 0, 1) * (s.alpha || 0.35); c.translate(s.x, s.y); c.rotate(s.angle || 0); c.fillStyle = '#0c0818'; c.fillRect(-8, -2, 16, 4); c.restore(); }
  // зоны захвата районов
  if (flags.turfWars && turfs) {
    for (const tr of turfs) {
      if (Math.abs(tr.x - camera.x) > 2600 || Math.abs(tr.y - camera.y) > 2200) continue;
      const cpt = tr.captured, col = cpt ? '#ffd83d' : tr.control > 0 ? '#ff8a3d' : '#ff2e88';
      c.save(); c.globalAlpha = cpt ? 0.06 : 0.07; c.fillStyle = col; c.beginPath(); c.arc(tr.x, tr.y, tr.r, 0, TAU); c.fill();
      c.globalAlpha = 0.5; c.strokeStyle = col; c.lineWidth = 4; c.setLineDash([26, 18]); c.beginPath(); c.arc(tr.x, tr.y, tr.r, 0, TAU); c.stroke(); c.setLineDash([]);
      c.globalAlpha = 0.9; c.fillStyle = '#fff7ff'; c.font = `700 22px ${FONT_R}`; c.textAlign = 'center'; c.fillText((cpt ? '★ ' : '⚑ ') + tr.name + (cpt ? ' — НАШ' : ' ' + Math.round(tr.control) + '%'), tr.x, tr.y - tr.r - 16);
      c.restore();
    }
  }
  // маркеры пасхалок
  const found = window.__neonEggs || [];
  for (const eg of EGGS) {
    if (found.includes(eg.id)) continue;
    if (eg.x < camera.x - 1400 || eg.x > camera.x + 1400 || eg.y < camera.y - 1000 || eg.y > camera.y + 1000) continue;
    const pulse = 0.55 + 0.3 * Math.sin(t * 3 + eg.x);
    c.save(); c.globalCompositeOperation = 'lighter'; glowCircle(c, eg.x, eg.y, 34 + pulse * 10, 'rgba(255,150,220,0.7)', 0.5); c.restore();
    c.fillStyle = '#fff0fa'; c.beginPath(); c.arc(eg.x, eg.y, 10, 0, TAU); c.fill(); c.strokeStyle = '#ff2e88'; c.lineWidth = 3; c.stroke();
    c.fillStyle = '#ff2e88'; c.font = `700 13px ${FONT_R}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('?', eg.x, eg.y + 1);
  }
  // огонь
  for (const f of fires) {
    const fl = 0.75 + 0.25 * Math.sin(t * 19 + f.x);
    c.save(); c.globalCompositeOperation = 'lighter'; glowCircle(c, f.x, f.y, f.r * 1.4 * fl, 'rgba(255,120,40,0.55)', 0.75);
    for (let k = 0; k < 4; k++) { const a = k * 1.7 + t * 3 + f.x, r = f.r * 0.45 * (0.6 + 0.4 * Math.sin(t * 11 + k * 2.1)); glowCircle(c, f.x + Math.cos(a) * f.r * 0.3, f.y + Math.sin(a) * f.r * 0.3, r, k % 2 ? '#ffd166' : '#ff7a3c', 0.8); }
    c.restore();
  }
  // ударные волны
  for (const s of shockwaves) {
    const k = clamp(s.ttl / (s.maxTtl || 0.45), 0, 1);
    c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = k; c.strokeStyle = s.color || '#19e6ff'; c.lineWidth = Math.max(1, (s.width || 6) * k); c.beginPath(); c.arc(s.x, s.y, s.r, 0, TAU); c.stroke(); c.restore();
  }
  // снаряды
  for (const p of projectiles) {
    c.fillStyle = 'rgba(0,0,0,0.25)'; c.beginPath(); c.ellipse(p.x, p.y, 6, 4, 0, 0, TAU); c.fill();
    const px = p.x, py = p.y - p.z * 0.55;
    c.save(); c.globalCompositeOperation = 'lighter';
    if (p.kind === 'rocket' || p.kind === 'shell') {
      const g = c.createLinearGradient(px, py, px - Math.cos(p.angle) * 46, py - Math.sin(p.angle) * 46); g.addColorStop(0, '#fff3c4'); g.addColorStop(0.4, '#ffb14a'); g.addColorStop(1, 'rgba(255,80,40,0)');
      c.strokeStyle = g; c.lineWidth = p.kind === 'shell' ? 9 : 7; c.lineCap = 'round'; c.beginPath(); c.moveTo(px, py); c.lineTo(px - Math.cos(p.angle) * 46, py - Math.sin(p.angle) * 46); c.stroke();
      glowCircle(c, px, py, 16, '#ffd166', 0.9);
    }
  }
  c.restore();
  for (const p of projectiles) {
    const px = p.x, py = p.y - p.z * 0.55;
    if (p.kind === 'rocket' || p.kind === 'shell') { c.save(); c.translate(px, py); c.rotate(p.angle); c.fillStyle = p.kind === 'shell' ? '#ffe9a0' : '#e8e4f0'; rr(c, -9, -3, 18, 6, 3); c.fill(); c.fillStyle = '#ff4863'; c.beginPath(); c.moveTo(9, -3); c.lineTo(15, 0); c.lineTo(9, 3); c.closePath(); c.fill(); c.restore(); }
    else { const col = p.kind === 'golda' ? '#ffd83d' : p.kind === 'molotov' ? '#ff8a3d' : '#43e08a'; c.save(); c.globalCompositeOperation = 'lighter'; glowCircle(c, px, py, 20 + (p.gold ? 10 : 0), col, 0.75); c.restore(); c.fillStyle = col; c.beginPath(); c.arc(px, py, p.kind === 'golda' ? 10 : 7, 0, TAU); c.fill(); c.strokeStyle = '#fff7ff'; c.lineWidth = 2; c.stroke(); if (p.kind === 'golda') { c.fillStyle = '#7a4b00'; c.font = `700 11px ${FONT_R}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('42', px, py + 1); } }
  }
  // пули
  c.save(); c.lineCap = 'round';
  for (const b of bullets) {
    c.strokeStyle = b.color || '#fff3a0'; c.lineWidth = b.size || 2.5; c.shadowColor = b.color || '#fff3a0'; c.shadowBlur = 8;
    c.beginPath(); c.moveTo(b.x - b.vx * 0.022, b.y - b.vy * 0.022); c.lineTo(b.x, b.y); c.stroke();
  }
  c.shadowBlur = 0;
  for (const tr of tracers) { c.globalAlpha = clamp(tr.life / (tr.maxLife || 0.1), 0, 1); c.strokeStyle = tr.color || '#fff3a0'; c.lineWidth = tr.width || 3; c.beginPath(); c.moveTo(tr.x1, tr.y1); c.lineTo(tr.x2 ?? tr.x1, tr.y2 ?? tr.y1); c.stroke(); }
  c.restore();
  // гильзы, взмахи
  for (const s of shells) { c.save(); c.translate(s.x, s.y - (s.z || 0) * 0.5); c.rotate(s.rot || 0); c.fillStyle = s.color || '#ffd166'; c.fillRect(-2.5, -1.5, 5, 3); c.restore(); }
  for (const s of slashes) { const k = 1 - s.t / s.ttl; c.save(); c.globalAlpha = k; c.strokeStyle = s.color || '#fff7ff'; c.lineWidth = 6 * k + 1; c.lineCap = 'round'; c.beginPath(); c.arc(s.x, s.y, s.range * 0.72, s.angle - 0.85, s.angle + 0.85); c.stroke(); c.restore(); }
  // авиаудар: маркеры
  for (const s of airstrikes) {
    if (s.exploded) continue;
    const k = clamp(1 - s.delay / 1.6, 0, 1), rr2 = s.radius * (0.35 + 0.65 * k);
    c.save(); c.globalAlpha = 0.55 + 0.3 * Math.sin(t * 24 + s.seed); c.strokeStyle = '#ff3b3b'; c.lineWidth = 4; c.setLineDash([14, 10]); c.beginPath(); c.arc(s.x, s.y, s.radius, 0, TAU); c.stroke(); c.setLineDash([]);
    c.globalAlpha = 0.25; c.fillStyle = '#ff4863'; c.beginPath(); c.arc(s.x, s.y, s.radius, 0, TAU); c.fill(); c.restore();
  }
  // частицы
  for (const p of particles) {
    const a = clamp(p.life / p.maxLife, 0, 1), sz = Math.max(0.6, (p.size || 4) * (p.glow ? a : 0.6 + 0.4 * a));
    c.globalAlpha = a * (p.glow ? 0.95 : 0.85); c.globalCompositeOperation = p.glow ? 'lighter' : 'source-over';
    c.fillStyle = p.color; c.beginPath(); c.arc(p.x, p.y - (p.z || 0) * 0.5, sz, 0, TAU); c.fill();
  }
  c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
}
function drawHeli(c, t, night) {
  if (!heli.active) return;
  const { x, y, angle } = heli;
  c.save();
  if (night > 0.2) {
    c.save(); c.globalCompositeOperation = 'lighter'; const g = c.createLinearGradient(x, y, player.x, player.y); g.addColorStop(0, 'rgba(200,230,255,' + (0.28 * night) + ')'); g.addColorStop(1, 'rgba(200,230,255,0.04)');
    c.fillStyle = g; c.beginPath(); c.moveTo(x, y); const aa = Math.atan2(player.y - y, player.x - x), spread = 0.2; c.lineTo(player.x + Math.cos(aa + spread) * 170, player.y + Math.sin(aa + spread) * 170); c.lineTo(player.x + Math.cos(aa - spread) * 170, player.y + Math.sin(aa - spread) * 170); c.closePath(); c.fill(); c.restore();
  }
  c.fillStyle = 'rgba(0,0,0,0.22)'; c.beginPath(); c.ellipse(x + 46, y + 70, 38, 16, angle, 0, TAU); c.fill();
  c.translate(x, y); c.rotate(angle);
  c.fillStyle = '#1f2b52'; c.beginPath(); c.ellipse(0, 0, 30, 17, 0, 0, TAU); c.fill();
  c.fillStyle = '#2f3f72'; c.beginPath(); c.ellipse(0, -2, 24, 12, 0, 0, TAU); c.fill();
  c.fillStyle = '#16203c'; rr(c, -44, -4, 52, 8, 3); c.fill(); c.fillStyle = '#2f3f72'; c.beginPath(); c.moveTo(-42, 0); c.lineTo(-58, -8); c.lineTo(-58, 8); c.closePath(); c.fill();
  c.fillStyle = '#9fd8ff'; c.beginPath(); c.ellipse(14, 0, 9, 7, 0, 0, TAU); c.fill();
  // винт
  c.save(); c.rotate(heli.rotor || 0); c.strokeStyle = 'rgba(230,235,255,0.55)'; c.lineWidth = 4; c.lineCap = 'round';
  for (let k = 0; k < 2; k++) { const a = k * Math.PI / 2; c.beginPath(); c.moveTo(Math.cos(a) * 52, Math.sin(a) * 52); c.lineTo(-Math.cos(a) * 52, -Math.sin(a) * 52); c.stroke(); }
  c.restore();
  c.strokeStyle = 'rgba(255,255,255,0.25)'; c.lineWidth = 2; c.beginPath(); c.arc(0, 0, 54, 0, TAU); c.stroke();
  c.restore();
  c.save(); c.globalCompositeOperation = 'lighter';
  glowCircle(c, x + Math.cos(angle - 1) * 10, y + Math.sin(angle - 1) * 10, 30, Math.floor(t * 6) % 2 ? '#ff2e5a' : '#3a8dff', 0.85);
  glowCircle(c, x + Math.cos(angle + 1) * 10, y + Math.sin(angle + 1) * 10, 30, Math.floor(t * 6) % 2 ? '#3a8dff' : '#ff2e5a', 0.85);
  c.restore();
}

/* ============================================================
   РЕНДЕРЕР
   ============================================================ */
export const renderer2D = {
  canvas: null, ctx: null, w: 0, h: 0, active: false, _z: 1,
  init() {
    if (this.canvas) return;
    this.canvas = document.getElementById('gameCanvas'); this.ctx = this.canvas ? this.canvas.getContext('2d', { alpha: false }) : null;
    this.resize();
  },
  resize() {
    this.init(); if (!this.canvas) return;
    const dpr = settings.quality === 'low' ? 0.7 : settings.quality === 'med' ? 1 : Math.min(window.devicePixelRatio || 1, 1.75);
    this.w = Math.max(320, window.innerWidth); this.h = Math.max(240, window.innerHeight);
    this.canvas.width = Math.max(2, Math.round(this.w * dpr)); this.canvas.height = Math.max(2, Math.round(this.h * dpr));
    if (this.ctx) this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  },
  setActive(v) { this.init(); this.active = !!v; if (this.canvas) this.canvas.style.display = v ? 'block' : 'none'; if (v) this.resize(); },
  screenToWorld(sx, sy) { return { x: camera.x + (sx - this.w / 2) / (this._z || 1), y: camera.y + (sy - this.h / 2) / (this._z || 1) }; },
  worldToScreen(wx, wy) { const z = this._z || 1; return { x: (wx - camera.x) * z + this.w / 2, y: (wy - camera.y) * z + this.h / 2, visible: true }; },

  render() {
    if (!this.canvas) this.init(); if (!this.ctx || !this.ctx.getTransform) return;
    const c = this.ctx, vw = this.w, vh = this.h; if (vw < 2 || vh < 2) return;
    const t = performance.now() / 1000, night = getNightFactor(), phase = getTimePhase();
    const z = Math.max(0.35, camera.zoom * clamp(Math.min(vw / 1400, vh / 820), 0.58, 1.22));
    this._z = z;
    const shk = camera.shake || 0, shx = (Math.random() - 0.5) * shk * 2.2, shy = (Math.random() - 0.5) * shk * 2.2;
    c.save();
    c.fillStyle = '#0c0a1e'; c.fillRect(0, 0, vw, vh);
    c.translate(vw / 2 + shx, vh / 2 + shy); c.scale(z, z); c.translate(-camera.x, -camera.y);
    const x0 = camera.x - vw / z / 2 - 60, x1 = camera.x + vw / z / 2 + 60, y0 = camera.y - vh / z / 2 - 60, y1 = camera.y + vh / z / 2 + 60;
    drawGround(c, x0, y0, x1, y1, night);
    drawRoads(c, x0, y0, x1, y1, night);
    drawWater(c, x0, y0, x1, y1, night, t);
    // здания
    for (const b of buildings) {
      if (b.x + b.w / 2 < x0 - 40 || b.x - b.w / 2 > x1 + 40 || b.y + b.h / 2 < y0 - 40 || b.y - b.h / 2 > y1 + 40) continue;
      drawBuilding(c, b, night, t);
    }
    drawProps(c, x0, y0, x1, y1, night, t);
    drawEffectsGround(c, t);
    drawPickups(c, night, t);

    // машины (сначала не-игрок)
    for (const v of vehicles) {
      if (v === player.vehicle || v.removed) continue;
      if (v.x < x0 - 90 || v.x > x1 + 90 || v.y < y0 - 90 || v.y > y1 + 90) continue;
      drawVehicle(c, v, t, night);
    }
    if (player.vehicle && !player.vehicle.removed && !player.vehicle.dead) drawVehicle(c, player.vehicle, t, night);

    // люди, сортировка по Y
    const actors = [];
    for (const p of peds) {
      if (p.x < x0 - 40 || p.x > x1 + 40 || p.y < y0 - 40 || p.y > y1 + 40) continue;
      actors.push({ kind: 'ped', p, y: p.y });
    }
    for (const fc of footCops) {
      if (fc.x < x0 - 60 || fc.x > x1 + 60 || fc.y < y0 - 60 || fc.y > y1 + 60) continue;
      actors.push({ kind: 'fc', p: fc, y: fc.y });
    }
    for (const a of army) { if (a.x < x0 - 50 || a.x > x1 + 50 || a.y < y0 - 50 || a.y > y1 + 50) continue; actors.push({ kind: 'army', p: a, y: a.y }); }
    if (!player.vehicle) actors.push({ kind: 'player', p: player, y: player.y });
    actors.sort((a, b) => a.y - b.y);
    for (const it of actors) {
      if (it.kind === 'ped') {
        const p = it.p;
        drawHuman(c, { x: p.x, y: p.y, angle: p.angle, walkPhase: p.walkPhase, dead: p.dead, pal: p, scale: 1, glasses: p.glasses, hat: p.hat, hatColor: p.hatColor, coat: p.coat, puffer: p.coat, umbrella: p.umbrella });
      } else if (it.kind === 'fc') {
        const p = it.p; const pal = copPal(p); const ww = p.dead ? null : weaponById(p.gun);
        drawHuman(c, { x: p.x, y: p.y, angle: p.angle, walkPhase: p.walkPhase, dead: p.dead, pal, scale: p.scale || 1, weapon: ww, glasses: pal.glasses, cape: pal.cape, capeColor: pal.capeColor, army: pal.army, armorVest: pal.armorVest, hitT: p.hitT, stunT: p.stunT, helmet: p.boss === 'terminator' ? '#3a4058' : null, chains: pal.chains, hat: 'none' });
      } else if (it.kind === 'army') {
        const p = it.p;
        drawHuman(c, { x: p.x, y: p.y, angle: p.angle, walkPhase: p.walkPhase, pal: { shirt: '#6f8055', pants: '#4a583a', skin: '#f0c8a0', hair: '#2a1f18' }, scale: 1, weapon: weaponById(flags.armyGold ? 'ak47' : 'ak47'), army: true, armorVest: true, glasses: false, cape: false, chains: false });
      } else drawPlayer(c, t);
    }

    // вертолёт и эффекты поверх
    drawHeli(c, t, night);
    drawEffects(c, t, night);
    drawWaypoint(c, t);
    // вспышка попадания
    if (player.recoil > 0.6 && !player.vehicle) { c.save(); c.globalCompositeOperation = 'lighter'; glowCircle(c, player.x + Math.cos(player.aimAngle ?? player.angle) * 34, player.y + Math.sin(player.aimAngle ?? player.angle) * 34, 22, '#ffd166', 0.9); c.restore(); }
    c.restore();

    // экранные оверлеи
    this._overlays(c, vw, vh, night, phase, t);
  },

  _overlays(c, vw, vh, night, phase, t) {
    c.save();
    if (night > 0.02) { c.fillStyle = 'rgba(16,10,48,' + (night * 0.24) + ')'; c.fillRect(0, 0, vw, vh); }
    if (phase === 'sunset') { c.fillStyle = 'rgba(255,120,60,0.07)'; c.fillRect(0, 0, vw, vh); }
    if (phase === 'dawn') { c.fillStyle = 'rgba(255,190,150,0.05)'; c.fillRect(0, 0, vw, vh); }
    // дождь
    if (weather.raining || weather.wetTimer > 0) {
      const a = weather.raining ? 0.38 : 0.16; c.strokeStyle = 'rgba(190,225,255,' + a + ')'; c.lineWidth = 1.6;
      c.beginPath(); const n = settings.quality === 'low' ? 70 : 150, tt = t * 900;
      for (let i = 0; i < n; i++) { const rx = ((i * 173.3 + tt * 0.18) % (vw + 160)) - 80, ry = ((i * 97.7 + tt * 0.9) % (vh + 80)) - 40; c.moveTo(rx, ry); c.lineTo(rx - 9, ry + 22); }
      c.stroke();
    }
    if (weather.lightning > 0.02) { c.fillStyle = 'rgba(210,235,255,' + clamp(weather.lightning, 0, 1) * 0.55 + ')'; c.fillRect(0, 0, vw, vh); }
    // вспышка урона
    if (timers.flashT > 0 || player.hp < 28) {
      const a = Math.max(clamp(timers.flashT * 3, 0, 0.5), player.hp < 28 && !player.dead ? 0.25 + 0.15 * Math.sin(t * 5) : 0);
      const g = c.createRadialGradient(vw / 2, vh / 2, Math.min(vw, vh) * 0.3, vw / 2, vh / 2, Math.max(vw, vh) * 0.72);
      g.addColorStop(0, 'rgba(255,40,70,0)'); g.addColorStop(1, 'rgba(255,30,60,' + a + ')'); c.fillStyle = g; c.fillRect(0, 0, vw, vh);
    }
    if (timers.btTimer > 0) { c.fillStyle = 'rgba(40,90,200,0.10)'; c.fillRect(0, 0, vw, vh); c.strokeStyle = 'rgba(120,170,255,0.35)'; c.lineWidth = 10; c.strokeRect(5, 5, vw - 10, vh - 10); }
    // винье́тка (мягкая, не затемняющая центр)
    const vg = c.createRadialGradient(vw / 2, vh / 2, Math.min(vw, vh) * 0.45, vw / 2, vh / 2, Math.max(vw, vh) * 0.75);
    vg.addColorStop(0, 'rgba(8,4,24,0)'); vg.addColorStop(1, 'rgba(8,4,24,0.42)'); c.fillStyle = vg; c.fillRect(0, 0, vw, vh);
    c.restore();
  },

  renderMinimap() {
    const cv = document.getElementById('minimap'); if (!cv) return;
    const c = cv.getContext('2d'), S = cv.width, R = S / 2, range = 2100; // мировой радиус
    const k = R / range;
    c.save(); c.clearRect(0, 0, S, S);
    c.beginPath(); c.arc(R, R, R, 0, TAU); c.clip();
    c.fillStyle = '#1a1038'; c.fillRect(0, 0, S, S);
    // районы
    for (let gx = 0; gx < 9; gx++) for (let gy = 0; gy < 9; gy++) {
      const wx = 1800 + gx * 1800, wy = 1800 + gy * 1800;
      const sx = R + (wx - player.x) * k, sy = R + (wy - player.y) * k;
      if (sx < -60 || sx > S + 60 || sy < -60 || sy > S + 60) continue;
      const d = districtById(districtForCell(gx, gy)); c.fillStyle = d.color || '#333'; c.globalAlpha = 0.55; c.fillRect(sx - 900 * k, sy - 900 * k, 1800 * k + 0.5, 1800 * k + 0.5);
    }
    c.globalAlpha = 1;
    // вода
    const wxs = R + (WATER.x0 - player.x) * k, wys = R + (WATER.y0 - player.y) * k;
    c.fillStyle = '#1b7fa8'; c.fillRect(wxs, wys, (WATER.x1 - WATER.x0) * k, (WORLD_H - WATER.y0) * k + 20);
    // дороги
    c.strokeStyle = 'rgba(190,180,240,0.5)'; c.lineWidth = 2;
    for (const rc of ROAD_COORDS) {
      const sy = R + (rc - player.y) * k, sx = R + (rc - player.x) * k;
      if (sy > -10 && sy < S + 10) { c.beginPath(); c.moveTo(0, sy); c.lineTo(S, sy); c.stroke(); }
      if (sx > -10 && sx < S + 10) { c.beginPath(); c.moveTo(sx, 0); c.lineTo(sx, S); c.stroke(); }
    }
    // ориентиры
    const drawDot = (wx, wy, col, r = 4) => { const sx = R + (wx - player.x) * k, sy = R + (wy - player.y) * k; if (sx < -10 || sx > S + 10 || sy < -10 || sy > S + 10) return; c.fillStyle = col; c.beginPath(); c.arc(sx, sy, r, 0, TAU); c.fill(); };
    const locCol = { club: '#ff2e88', bank: '#ffd83d', arena: '#ffb81f', safehouse: '#43e08a', garage: '#19e6ff', hq42: '#ff4863', hospital: '#f6f2ff', ammu: '#ffb14a', factory: '#ff8a3d', base: '#7a905c', port: '#3b8fad', gas1: '#43e08a', gas2: '#43e08a', diner: '#ff8a3d', kremlin: '#ffd83d' };
    for (const id in locations) { const l = locations[id]; drawDot(l.x, l.y, locCol[id] || '#fff', 4.5); }
    // цели/гонка
    const md = session.missionData; if (md && md.targetX !== undefined) drawDot(md.targetX, md.targetY, '#ffd83d', 5);
    if (session.race) { const wp = session.race.pts[session.race.next]; if (wp) { drawDot(wp.x, wp.y, '#19e6ff', 5); const sx = R + (wp.x - player.x) * k, sy = R + (wp.y - player.y) * k; c.strokeStyle = '#19e6ff'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(R, R); c.lineTo(sx, sy); c.stroke(); } }
    // техника и враги
    for (const v of vehicles) { if (v.removed || v === player.vehicle) continue; if (v.dead) continue; if (v.convoy || v.isBoss || v.police) drawDot(v.x, v.y, v.likely === 'cop' || v.police || v.ai === 'cop' ? '#5a9dff' : v.convoy ? '#ffd83d' : '#ff4863', 2.6); }
    for (const p of footCops) { if (p.dead) continue; if (isHostileToPlayer(p)) drawDot(p.x, p.y, p.faction === 'boss' ? '#ffd83d' : '#ff4863', 2.2); else if (p.ally) drawDot(p.x, p.y, '#ffd83d', 2); }
    for (const p of peds) { if (p.dead) continue; if (Math.abs(p.x - player.x) < 600 && Math.abs(p.y - player.y) < 600) drawDot(p.x, p.y, 'rgba(255,255,255,0.55)', 1.4); }
    // игрок
    const pa = player.aimAngle ?? player.angle;
    c.save(); c.translate(R, R); c.rotate(pa + Math.PI / 2); c.fillStyle = '#fff7ff'; c.strokeStyle = '#ff2e88'; c.lineWidth = 2;
    c.beginPath(); c.moveTo(0, -9); c.lineTo(6, 7); c.lineTo(0, 3); c.lineTo(-6, 7); c.closePath(); c.fill(); c.stroke(); c.restore();
    c.restore();
    // ободок и север
    c.strokeStyle = 'rgba(0,0,0,0.5)'; c.lineWidth = 2; c.beginPath(); c.arc(R, R, R - 1, 0, TAU); c.stroke();
    c.fillStyle = '#ffd166'; c.font = `700 11px ${FONT_R}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('С', R, 11);
  },

  renderFullMap(cv) {
    if (!cv) cv = document.getElementById('fullMapCanvas'); if (!cv) return;
    const c = cv.getContext('2d'), S = cv.width, k = S / WORLD_W, t = performance.now() / 1000;
    c.clearRect(0, 0, S, S); c.fillStyle = '#140b2e'; c.fillRect(0, 0, S, S);
    for (let gx = 0; gx < 9; gx++) for (let gy = 0; gy < 9; gy++) {
      const d = districtById(districtForCell(gx, gy)); c.fillStyle = d.color || '#333'; c.globalAlpha = 0.42;
      c.fillRect((1800 + gx * 1800 - 900) * k, (1800 + gy * 1800 - 900) * k, 1800 * k + 0.5, 1800 * k + 0.5);
    }
    c.globalAlpha = 1;
    c.strokeStyle = 'rgba(255,255,255,0.28)'; c.lineWidth = 1.2;
    for (const rc of ROAD_COORDS) { c.beginPath(); c.moveTo(0, rc * k); c.lineTo(S, rc * k); c.moveTo(rc * k, 0); c.lineTo(rc * k, S); c.stroke(); }
    c.strokeStyle = 'rgba(255,255,255,0.12)'; c.lineWidth = 0.6; for (const rc of ROAD_COORDS) { c.beginPath(); c.moveTo(0, (rc + ROAD_W / 2) * k); c.lineTo(S, (rc + ROAD_W / 2) * k); c.stroke(); }
    c.fillStyle = '#1b7fa8'; c.fillRect(WATER.x0 * k, WATER.y0 * k, (WATER.x1 - WATER.x0) * k, (WORLD_H - WATER.y0) * k);
    for (const b of buildings) { if (b.destroyed) continue; c.fillStyle = b.type === 'landmark' ? (b.neon || '#ffd83d') : 'rgba(200,195,255,0.4)'; const bw = Math.max(1.5, b.w * k), bh = Math.max(1.5, b.h * k); c.fillRect(b.x * k - bw / 2, b.y * k - bh / 2, bw, bh); }
    for (const tr of turfs) {
      const col = tr.captured ? '#ffd83d' : '#ff2e88';
      c.strokeStyle = col; c.lineWidth = 1.6; c.globalAlpha = tr.captured ? 0.95 : 0.55; c.beginPath(); c.arc(tr.x * k, tr.y * k, tr.r * k, 0, TAU); c.stroke(); c.globalAlpha = 1;
    }
    // пасхалки
    const found = window.__neonEggs || [];
    for (const eg of EGGS) { c.fillStyle = found.includes(eg.id) ? 'rgba(255,216,61,0.8)' : 'rgba(255,179,192,0.55)'; c.beginPath(); c.arc(eg.x * k, eg.y * k, 1.8, 0, TAU); c.fill(); }
    // техника
    for (const v of vehicles) { if (v.removed || v.dead) continue; if (v.ai === 'cop') { c.fillStyle = '#6aa8ff'; c.fillRect(v.x * k - 1.5, v.y * k - 1.5, 3, 3); } else if (v.convoy) { c.fillStyle = '#ffd83d'; c.fillRect(v.x * k - 2, v.y * k - 2, 4, 4); } }
    for (const fc of footCops) { if (fc.dead) continue; if (fc.faction === 'boss') { c.fillStyle = '#ffd83d'; c.beginPath(); c.arc(fc.x * k, fc.y * k, 3, 0, TAU); c.fill(); } }
    const md = session.missionData;
    if (md && md.targetX !== undefined) { c.save(); c.translate(md.targetX * k, md.targetY * k); c.rotate(Math.PI / 4); c.fillStyle = '#ffd83d'; c.fillRect(-4, -4, 8, 8); c.restore(); }
    if (session.race) { const wp = session.race.pts[session.race.next]; if (wp) { c.strokeStyle = '#19e6ff'; c.lineWidth = 2; c.beginPath(); c.arc(wp.x * k, wp.y * k, 6 + Math.sin(t * 5) * 1.5, 0, TAU); c.stroke(); } }
    // игрок
    c.save(); c.translate(player.x * k, player.y * k); c.rotate((player.aimAngle ?? player.angle) + Math.PI / 2);
    c.fillStyle = '#fff7ff'; c.strokeStyle = '#ff2e88'; c.lineWidth = 2; c.beginPath(); c.moveTo(0, -8); c.lineTo(5.5, 6); c.lineTo(0, 3); c.lineTo(-5.5, 6); c.closePath(); c.fill(); c.stroke(); c.restore();
    // подписи
    c.font = `700 ${Math.max(8, S * 0.032)}px ${FONT_R}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = 'rgba(255,255,255,0.75)';
    c.fillText('СПАЛЬНИК', 2.1 / 18 * S, 2.6 / 18 * S); c.fillText('ЦЕНТР', 9 / 18 * S, 8.4 / 18 * S); c.fillText('ЗАВОД', 13 / 18 * S, 1.6 / 18 * S); c.fillText('ВЧ 42042', 14 / 18 * S, 8.4 / 18 * S); c.fillText('ПОРТ', 8.6 / 18 * S, 14.6 / 18 * S); c.fillText('ДАЧИ', 1.9 / 18 * S, 11.6 / 18 * S);
  }
};

// вспомогательные обёртки (объявлены после использования — hoisted)
function copPal(fc) {
  const skin = fc.skin || '#f6cda8', hair = fc.hair || '#2a1f18';
  if (fc.boss === 'terminator') return { shirt: '#4a5068', pants: '#2a2e42', skin: '#9aa2bd', hair: '#19e6ff', armorVest: true, neonGlasses: true, chains: false, glasses: false };
  if (fc.boss === 'praporshchik' || fc.faction === 'army' || fc.ally || fc.faction === 'ally') return { shirt: fc.ally || fc.faction === 'ally' ? '#8a9a62' : '#6f8055', pants: '#4a583a', skin, hair, army: true, armorVest: true, beret: true, patch42: true };
  if (fc.faction === 'arena') return { shirt: '#ffb81f', pants: '#3a2a1c', skin, hair, armorVest: true, patch42: true, glasses: true };
  if (fc.faction === 'gang') return { shirt: fc.color || '#3a1c5c', pants: '#1c1f33', skin, hair, glasses: true, chains: true };
  return { shirt: '#2b4a8a', pants: '#1c2440', skin, hair, copCap: true, armorVest: true, glasses: false };
}
function drawEffectsGround(c, t) {
  for (const d of decals) { c.globalAlpha = clamp(d.life / d.maxLife, 0, 1) * 0.8; c.fillStyle = d.color; c.beginPath(); c.arc(d.x, d.y, d.r, 0, TAU); c.fill(); }
  c.globalAlpha = 1;
  for (const s of skidMarks) { c.save(); c.globalAlpha = clamp(s.life / 9, 0, 1) * (s.alpha || 0.35); c.translate(s.x, s.y); c.rotate(s.angle || 0); c.fillStyle = '#0c0818'; c.fillRect(-8, -2, 16, 4); c.restore(); }
}
function drawWaypoint(c, t) {
  const md = session.missionData;
  if (!md || md.targetX === undefined) return;
  const dx = md.targetX - player.x, dy = md.targetY - player.y, d = Math.hypot(dx, dy);
  if (d < 200) return;
  const a = Math.atan2(dy, dx), rr0 = 74 + Math.sin(t * 6) * 5;
  c.save(); c.translate(player.x + Math.cos(a) * rr0, player.y + Math.sin(a) * rr0); c.rotate(a);
  c.fillStyle = 'rgba(255,216,61,0.92)'; c.strokeStyle = '#140b2b'; c.lineWidth = 3; c.beginPath(); c.moveTo(18, 0); c.lineTo(-8, -11); c.lineTo(-3, 0); c.lineTo(-8, 11); c.closePath(); c.fill(); c.stroke(); c.restore();
  if (d < 520) {
    c.fillStyle = 'rgba(15,8,32,0.8)'; rr(c, md.targetX - 62, md.targetY - 110, 124, 24, 6); c.fill(); c.strokeStyle = '#ffd83d'; c.lineWidth = 2; c.stroke();
    c.fillStyle = '#ffd83d'; c.font = `700 13px ${FONT_R}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(Math.round(d) + ' м', md.targetX, md.targetY - 97);
  }
  c.save(); c.globalAlpha = 0.85; c.strokeStyle = '#ffd83d'; c.lineWidth = 4; c.setLineDash([12, 10]); c.beginPath(); c.arc(md.targetX, md.targetY, 58 + Math.sin(t * 4) * 8, 0, TAU); c.stroke(); c.restore();
}
