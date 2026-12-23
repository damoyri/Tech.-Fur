// js/map.js — Мегаполис 18000×18000: 9×9 кварталов, 6 биомов, 15 локаций, разрушаемость.
import {
  WORLD_W, WORLD_H, ROAD_W, ROAD_COORDS, CELL_CENTERS, S3, COLORS, DISTRICTS, DISTRICT_BY_ID, BOARDS, EGGS,
  clamp, rnd, pick, dist, hash2, makeRng, bus
} from './state.js';

/* ===== ЭКСПОРТИРУЕМЫЕ КОЛЛЕКЦИИ МИРА ===== */
export const buildings = [];
export const locations = {};
export const zones = [];
export const lamps = [], trees = [], boards = [], checkpoints = [], pickups = [], extras = [];
export const WATER = { x0: 6500, x1: 12100, y0: 17220, y1: 18000 };
const cellBuildings = Array.from({ length: 9 }, () => Array.from({ length: 9 }, () => []));
let bid = 1;

/* ===== ОПИСАНИЕ ЛОКАЦИЙ ===== */
const LOC_DEF = [
  { id: 'club', x: 9000, y: 9420, w: 560, h: 380, height: 86, color: '#ff2e88', roof: '#4a1c6a', interact: 265, icon: '🦄', name: 'NEON UNICORN', sub: 'клуб • бар • SLAY', sign: 'NEON UNICORN', neon: '#ff2e88', accent: '#19e6ff', style: 'club' },
  { id: 'bank', x: 9000, y: 7200, w: 480, h: 320, height: 104, color: '#e0b44a', roof: '#6b4a1c', interact: 230, icon: '🏦', name: 'БАНК «ЗОЛОТАЯ ЖИЛА»', sub: 'кредит 0% • зуб даю', sign: 'БАНК 42', neon: '#ffd83d', accent: '#fff3c4', style: 'bank' },
  { id: 'arena', x: 7200, y: 9000, w: 540, h: 420, height: 78, color: '#ffb81f', roof: '#5a2f7a', interact: 270, icon: '🏟️', name: 'SLAY АРЕНА 42', sub: 'SLAY 2026 • КОРОЛЬ 42', sign: 'SLAY 42', neon: '#ffd83d', accent: '#ff2e88', style: 'arena' },
  { id: 'safehouse', x: 3600, y: 3600, w: 340, h: 250, height: 44, color: '#5a7aa8', roof: '#2d3f6b', interact: 175, icon: '🏠', name: 'УБЕЖИЩЕ', sub: 'сон • сохранение • гардероб', sign: 'VICE SAFEHOUSE', neon: '#43e08a', accent: '#19e6ff', style: 'safehouse' },
  { id: 'garage', x: 5400, y: 5400, w: 400, h: 290, height: 46, color: '#4a8fbd', roof: '#1d3e56', interact: 195, icon: '🔧', name: 'SPRAY GARAGE', sub: 'ремонт • гонки • тюнинг', sign: 'SPRAY GARAGE', neon: '#19e6ff', accent: '#ff2e88', style: 'garage' },
  { id: 'hq42', x: 1800, y: 3600, w: 400, h: 300, height: 58, color: '#a8324f', roof: '#4a1626', interact: 185, icon: '🎖️', name: 'ШТАБ 42', sub: 'Армия 42 • доска миссий', sign: 'ШТАБ 42', neon: '#ffd83d', accent: '#ff2e88', style: 'hq' },
  { id: 'hospital', x: 3600, y: 5400, w: 420, h: 310, height: 72, color: '#f2f0ff', roof: '#b03a55', interact: 195, icon: '🏥', name: 'БОЛЬНИЦА №42', sub: 'латаем даже после танка', sign: 'БОЛЬНИЦА 42', neon: '#ff4863', accent: '#19e6ff', style: 'hospital' },
  { id: 'ammu', x: 12600, y: 1800, w: 360, h: 270, height: 40, color: '#6b705a', roof: '#3a3d2f', interact: 185, icon: '🔫', name: 'AMMU-VICE', sub: 'арсенал • патроны • броня', sign: 'ОРУЖИЕ • 42', neon: '#ffd166', accent: '#ff4863', style: 'ammu' },
  { id: 'factory', x: 14400, y: 3600, w: 690, h: 460, height: 74, color: '#a85a45', roof: '#4a2a2a', interact: 270, icon: '🏭', name: 'ЗАВОД ИМ. ПАДЖЕРИКА', sub: 'трубы • вайб • план', sign: 'ЗАВОД 42', neon: '#ff8a3d', accent: '#ffd166', style: 'factory' },
  { id: 'base', x: 14400, y: 9000, w: 720, h: 560, height: 62, color: '#74805e', roof: '#3d4a32', interact: 440, icon: '🪖', name: 'ВЧ 42042', sub: 'режимный объект • не влезай', sign: 'ВЧ 42042', neon: '#ff4863', accent: '#ffd83d', style: 'base' },
  { id: 'port', x: 9000, y: 14400, w: 640, h: 430, height: 52, color: '#3b8fad', roof: '#1c4258', interact: 270, icon: '⚓', name: 'ПОРТ «МУРМАНСК-НА-НЕОНЕ»', sub: 'краны • контейнеры • фонк', sign: 'ПОРТ 42', neon: '#19e6ff', accent: '#ff8a3d', style: 'port' },
  { id: 'gas1', x: 7200, y: 1800, w: 280, h: 200, height: 32, color: '#e0d8f0', roof: '#ff2e88', interact: 175, icon: '⛽', name: 'АЗС «ЛУКОЙЛ-ВАЙБ»', sub: 'бензин • энергетик', sign: 'АЗС 24/7', neon: '#43e08a', accent: '#ffd166', style: 'gas' },
  { id: 'gas2', x: 3600, y: 12600, w: 280, h: 200, height: 32, color: '#e0d8f0', roof: '#ffd83d', interact: 175, icon: '⛽', name: 'АЗС «ТРАССА М-42»', sub: 'последняя заправка', sign: 'АЗС М-42', neon: '#ffd166', accent: '#43e08a', style: 'gas' },
  { id: 'diner', x: 9000, y: 1800, w: 340, h: 250, height: 38, color: '#ff8a3d', roof: '#6b1f3a', interact: 185, icon: '🍔', name: 'DINER «У ПАДЖЕРИКА»', sub: 'бизнес-ланч 42', sign: 'DINER 42', neon: '#ff2e88', accent: '#ffd166', style: 'diner' },
  { id: 'kremlin', x: 10800, y: 7200, w: 620, h: 470, height: 118, color: '#e8dcc8', roof: '#b02a45', interact: 0, icon: '🏛️', name: 'АДМИНИСТРАЦИЯ «КРЕМЛЬ-СИТИ»', sub: 'мэр на мигалках', sign: 'МЭРИЯ 42', neon: '#ffd83d', accent: '#ff4863', style: 'kremlin' }
];
const RESERVED_ZONES = [
  { id: 'polygon', name: 'ПОЛИГОН «ТАНКОВЫЙ ВАЛЬС»', sub: 'учебные стрельбы • ВЧ 42042', x: 14400, y: 12600, w: 700, h: 580, icon: '🎯', color: '#7a905c', district: 'military' }
];

/* ===== РАЙОНЫ ===== */
export function districtForCell(gx, gy) {
  if (gx >= 6 && gy <= 2) return 'industrial';
  if (gx >= 6 && gy >= 3) return 'military';
  if (gx >= 3 && gx <= 5 && gy >= 3 && gy <= 5) return 'center';
  if (gx >= 3 && gx <= 5 && gy >= 6) return 'port';
  if (gx <= 2 && gy <= 5) return 'sleep';
  return 'outskirts';
}
export function cellOf(x, y) { return [clamp(Math.round((x - 1800) / 1800), 0, 8), clamp(Math.round((y - 1800) / 1800), 0, 8)]; }
export function districtAt(x, y) {
  if (y > WATER.y0 && x > WATER.x0 - 900 && x < WATER.x1 + 900) return DISTRICT_BY_ID.port;
  const [gx, gy] = cellOf(x, y);
  return DISTRICT_BY_ID[districtForCell(gx, gy)];
}
export function districtIdAt(x, y) { return districtAt(x, y).id; }
export function districtById(id) { return DISTRICT_BY_ID[id] || DISTRICTS[0]; }

/* ===== ДОРОГИ И ПОВЕРХНОСТЬ ===== */
export function nearestRoadCoord(v) { let best = ROAD_COORDS[0], bd = 1e9; for (const r of ROAD_COORDS) { const d = Math.abs(v - r); if (d < bd) { bd = d; best = r; } } return best; }
export function isRoad(x, y, pad = 0) {
  const half = ROAD_W / 2 + pad;
  for (const r of ROAD_COORDS) { if (Math.abs(x - r) <= half) return true; if (Math.abs(y - r) <= half) return true; }
  return false;
}
export function nearestRoadPoint(x, y) {
  const rx = nearestRoadCoord(x), ry = nearestRoadCoord(y);
  const dx = Math.abs(x - rx), dy = Math.abs(y - ry);
  if (dx <= dy) return { x: rx, y: clamp(y, 180, WORLD_H - 180), axis: 'v' };
  return { x: clamp(x, 180, WORLD_W - 180), y: ry, axis: 'h' };
}
export function inWater(x, y) { return x > WATER.x0 && x < WATER.x1 && y > WATER.y0; }
export function surfaceAt(x, y) {
  if (inWater(x, y)) return 'water';
  if (y > 17070 && x > WATER.x0 - 250 && x < WATER.x1 + 250) return 'quay';
  if (isRoad(x, y, 32)) return 'road';
  const d = districtIdAt(x, y);
  if (d === 'sleep' || d === 'outskirts') return 'grass';
  if (d === 'port' || d === 'industrial') return 'concrete';
  if (d === 'military') return 'ground';
  return 'pavement';
}
export function groundColorOf(d) {
  return { sleep: '#5d6a9c', center: '#5a478f', industrial: '#7a6258', military: '#5c7252', outskirts: '#4f9258', port: '#4a7592' }[d] || '#4f8f58';
}

/* ===== ВРЕМЯ СУТОК ===== */
export function getNightFactor() {
  const t = ((gameTime() % 300) + 300) % 300 / 300;
  if (t < 0.2) return clamp(0.62 * (1 - t / 0.2), 0, 0.62);
  if (t < 0.58) return 0;
  if (t < 0.74) return clamp(0.68 * (t - 0.58) / 0.16, 0, 0.68);
  if (t < 0.9) return 0.68;
  return 0.68 - 0.06 * (t - 0.9) / 0.1;
}
let _gt = 0; export function setGameTime(v) { _gt = v; } export function gameTime() { return _gt; }
export function getTimePhase() { const t = ((gameTime() % 300) + 300) % 300 / 300; if (t < 0.2) return 'dawn'; if (t < 0.58) return 'day'; if (t < 0.78) return 'sunset'; return 'night'; }
export function clockStr() {
  const t = ((gameTime() % 300) + 300) % 300 / 300;
  const total = Math.floor((6 * 60 + t * 24 * 60) % (24 * 60));
  return String(Math.floor(total / 60)).padStart(2, '0') + ':' + String(total % 60).padStart(2, '0');
}

/* ===== ГЕОМЕТРИЯ ЗДАНИЙ ===== */
export function bRect(b) { return { x: b.x - b.w / 2, y: b.y - b.h / 2, w: b.w, h: b.h }; }
export function buildingsNearCell(x, y) {
  const [gx, gy] = cellOf(x, y); const out = [];
  for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
    const cx = gx + dx, cy = gy + dy; if (cx < 0 || cx > 8 || cy < 0 || cy > 8) continue;
    for (const b of cellBuildings[cx][cy]) out.push(b);
  }
  return out;
}
export function buildingCollision(x, y, r, solidOnly = true) {
  for (const b of buildingsNearCell(x, y)) {
    if (b.destroyed) continue;
    const hw = b.w / 2 + r, hh = b.h / 2 + r;
    if (Math.abs(x - b.x) < hw && Math.abs(y - b.y) < hh) return b;
  }
  return null;
}
export function pointInBuilding(x, y) { return buildingCollision(x, y, 0); }
export function pushOutOfBuildings(o, r) {
  for (const b of buildingsNearCell(o.x, o.y)) {
    if (b.destroyed) continue;
    const dx = o.x - b.x, dy = o.y - b.y, ox = b.w / 2 + r - Math.abs(dx), oy = b.h / 2 + r - Math.abs(dy);
    if (ox > 0 && oy > 0) { if (ox < oy) o.x += (dx < 0 ? -1 : 1) * ox; else o.y += (dy < 0 ? -1 : 1) * oy; }
  }
  return o;
}
export function damageBuilding(b, dmg) {
  if (!b || b.destroyed || !b.destructible) return false;
  b.hp -= dmg;
  if (b.hp <= 0) { b.hp = 0; b.destroyed = true; bus.emit('buildingDestroyed', b); return true; }
  return false;
}
export function locationAt(id) { return locations[id]; }
export function getLandmarkList() { return Object.values(locations); }

/* ===== ГЕНЕРАЦИЯ МИРА ===== */
function uid() { return bid++; }
function addBuilding(o) {
  const [gx, gy] = cellOf(o.x, o.y);
  const b = Object.assign({
    id: uid(), x: 0, y: 0, w: 100, h: 100, height: 40, color: '#7d86bd', roof: '#2d2a52', accent: '#ff2e88', type: 'box', district: 'sleep', style: 'box', landmark: null, name: '', sign: '', neon: '#ff2e88',
    seed: Math.floor(Math.random() * 1e6), hp: 500, maxHp: 500, destructible: false, destroyed: false, cell: [gx, gy], lit: true, stack: 1
  }, o);
  b.maxHp = b.hp;
  buildings.push(b); cellBuildings[gx][gy].push(b);
  return b;
}

export function generateWorld() {
  buildings.length = 0; lamps.length = 0; trees.length = 0; boards.length = 0; checkpoints.length = 0; pickups.length = 0; extras.length = 0;
  zones.length = 0; for (const k of Object.keys(locations)) delete locations[k];
  for (let x = 0; x < 9; x++) for (let y = 0; y < 9; y++) cellBuildings[x][y].length = 0;
  bid = 1;
  const rng = makeRng(420042);
  const R = (a, b) => a + rng() * (b - a);
  const RI = (a, b) => Math.floor(R(a, b + 1));
  const reserved = new Map();

  // Локации
  for (const def of LOC_DEF) {
    const loc = Object.assign({}, def, { id: def.id, kind: 'location' });
    const b = addBuilding({
      x: loc.x, y: loc.y, w: loc.w, h: loc.h, height: loc.height, color: loc.color, roof: loc.roof, accent: loc.accent || '#ffd166', neon: loc.neon || loc.accent || '#ff2e88',
      type: 'landmark', style: loc.style, landmark: loc.id, name: loc.name, sign: loc.sign, district: districtForCell(...cellOf(loc.x, loc.y)),
      destructible: true, hp: loc.id === 'kremlin' ? 4200 : loc.id === 'base' || loc.id === 'factory' || loc.id === 'club' || loc.id === 'arena' ? 2800 : 1600
    });
    loc.building = b; locations[loc.id] = loc;
    reserved.set(cellOf(loc.x, loc.y).join(','), { type: 'location', id: loc.id });
  }
  for (const zdef of RESERVED_ZONES) {
    const z = Object.assign({ kind: 'zone' }, zdef);
    zones.push(z); reserved.set(cellOf(z.x, z.y).join(','), { type: 'zone', id: z.id });
  }

  const PANEL_COLORS = ['#7f8fc4', '#9a7fc4', '#6f9fc4', '#c47fa5', '#7d86bd', '#8c7fb8', '#6d84b8'];
  const TOWER_COLORS = ['#5b4b9a', '#3c5fa8', '#8a3b7a', '#2f6f8f', '#6a4bb8', '#9a3f6e', '#4658b0'];
  const IND_COLORS = ['#8a6a5a', '#7a6f78', '#9a6f4a', '#6f7f8a', '#a05a4a', '#8a7660'];
  const MIL_COLORS = ['#6f825c', '#7a8764', '#8a8a6a', '#5f7458', '#7f7a5a'];
  const PORT_COLORS = ['#3b7f9d', '#4a7a9a', '#5a8fa8', '#3f6f8a', '#587a9a'];
  const CONTAINER_COLORS = ['#ff4863', '#ffd166', '#19e6ff', '#43e08a', '#ff8a3d', '#9b6bff', '#f6f2ff'];
  const DACHA_COLORS = ['#d8a06a', '#c98a7a', '#8ab0c8', '#d8c07a', '#b08ac8', '#e0b090'];
  const ACCENTS = ['#ff2e88', '#19e6ff', '#ffd166', '#ff8a3d', '#43e08a', '#9b6bff'];

  // Кварталы
  for (let gy = 0; gy < 9; gy++) for (let gx = 0; gx < 9; gx++) {
    const cx = CELL_CENTERS[gx], cy = CELL_CENTERS[gy];
    const key = gx + ',' + gy;
    const dist_ = districtForCell(gx, gy);
    if (reserved.has(key)) {
      // у локаций немного малых построек по краям двора
      if (dist_ === 'center') {
        addBuilding({ x: cx + 610, y: cy + 560, w: 170, h: 160, height: 26, color: '#8a5ab8', roof: '#33204f', type: 'kiosk', style: 'shop', district: dist_, accent: pick(ACCENTS), neon: pick(ACCENTS), hp: 140, destructible: true, sign: rng() > .5 ? 'ШАУРМА 42' : 'ЦВЕТЫ' });
      } else if (dist_ === 'sleep') {
        addBuilding({ x: cx + R(-520, 520), y: cy + 590, w: 150, h: 120, height: 20, color: '#8a7fb8', roof: '#3a2f5a', type: 'kiosk', style: 'shop', district: dist_, accent: pick(ACCENTS), neon: pick(ACCENTS), hp: 100, destructible: true, sign: 'ПРОДУКТЫ 24' });
      }
      continue;
    }
    const accent = ACCENTS[Math.floor(rng() * ACCENTS.length)];
    const neon = ACCENTS[Math.floor(rng() * ACCENTS.length)];

    if (dist_ === 'sleep') {
      const col1 = PANEL_COLORS[Math.floor(rng() * PANEL_COLORS.length)], col2 = PANEL_COLORS[Math.floor(rng() * PANEL_COLORS.length)];
      addBuilding({ x: cx + R(-40, 40), y: cy - 292, w: R(840, 980), h: R(200, 236), height: R(64, 104), color: col1, roof: '#3b4270', type: 'panel', style: 'panel', district: dist_, accent, neon, hp: 680, destructible: true, sign: pick(['ЖК «ЗАКАТ-42»', 'ПАНЕЛЬ 42', 'ДОМ БЫТА', 'ЖК «ТРИ БРАТУХИ»']) });
      addBuilding({ x: cx + R(-40, 40), y: cy + 318, w: R(820, 960), h: R(190, 224), height: R(58, 96), color: col2, roof: '#3b4270', type: 'panel', style: 'panel', district: dist_, accent: neon, neon: accent, hp: 620, destructible: true, sign: pick(['ЖК «БИРЮЛЁВО-42»', 'ПАНЕЛЬ & ПАДЖЕРИК', 'СДАЮ ГАРАЖ']) });
      // гаражный кооператив
      const rowN = RI(3, 4), rowX = cx + R(-240, 100), gy0 = cy - 20;
      for (let i = 0; i < rowN; i++) addBuilding({ x: rowX + i * 142, y: gy0, w: 124, h: 168, height: 22, color: ['#6b8f7a', '#7a6f9a', '#9a7a5a', '#5f7f8f'][i % 4], roof: '#2f3a47', type: 'garage', style: 'garage', district: dist_, accent: '#ffd166', neon, hp: 130, destructible: true, sign: 'ГСК «42»' });
      addBuilding({ x: cx - 480, y: gy0 + R(-40, 40), w: 150, h: 120, height: 20, color: '#b07a9a', roof: '#4a2a3a', type: 'kiosk', style: 'shop', district: dist_, accent: '#43e08a', neon: '#ff2e88', hp: 90, destructible: true, sign: pick(['ПРОДУКТЫ', 'ШАУРМА', 'ЦВЕТЫ 42', 'РЕМОНТ ОБУВИ']) });
    } else if (dist_ === 'center') {
      const t1 = TOWER_COLORS[Math.floor(rng() * TOWER_COLORS.length)], t2 = TOWER_COLORS[Math.floor(rng() * TOWER_COLORS.length)];
      addBuilding({ x: cx - 320, y: cy - 130, w: R(340, 420), h: R(360, 440), height: R(124, 200), color: t1, roof: '#241a48', type: rng() > .5 ? 'tower' : 'glass', style: rng() > .5 ? 'tower' : 'glass', district: dist_, accent, neon, hp: 1100, destructible: true, sign: pick(['VICE TOWER', 'НЕОН-БАНК', 'SLAY HALL', 'БАШНЯ 42', 'КРЕМЛЬ-СИТИ', 'ФЛАМИНГО']) });
      addBuilding({ x: cx + 330, y: cy + 80, w: R(330, 410), h: R(350, 430), height: R(100, 180), color: t2, roof: '#241a48', type: rng() > .5 ? 'glass' : 'tower', style: rng() > .5 ? 'glass' : 'tower', district: dist_, accent: neon, neon: accent, hp: 1000, destructible: true, sign: pick(['ОФИС 42', 'КРИПТО-БИРЖА', 'ГОЛДА БАНК', 'НЕОН-МЕДИА', 'ТЦ «ЗАКАТ»', 'СИГМА-ПЛАЗА']) });
      addBuilding({ x: cx - 80, y: cy + 470, w: R(520, 640), h: R(150, 190), height: R(26, 34), color: '#7d5fb8', roof: '#2d1f52', type: 'shop', style: 'shop', district: dist_, accent: '#ffd83d', neon, hp: 320, destructible: true, sign: pick(['ТЦ «ЗАКАТ»', 'КИБЕР-МАРКЕТ', 'SLAY STORE', 'ПЯТЁРОЧКА+']) });
    } else if (dist_ === 'industrial') {
      const c1 = IND_COLORS[Math.floor(rng() * IND_COLORS.length)];
      if (rng() > .35) {
        addBuilding({ x: cx + R(-50, 50), y: cy - 320, w: R(720, 860), h: R(330, 390), height: R(46, 72), color: c1, roof: '#3f3238', type: 'factory', style: 'factory', district: dist_, accent: '#ff8a3d', neon, hp: 760, destructible: true, sign: pick(['ЦЕХ №42', 'ЗАВОД «ПРОГРЕСС»', 'ЛИТЕЙНЫЙ 42', 'СКЛАД №4']) });
      } else {
        addBuilding({ x: cx + R(-50, 50), y: cy - 330, w: R(760, 880), h: R(340, 390), height: R(38, 52), color: '#6f7f8a', roof: '#33414f', type: 'warehouse', style: 'warehouse', district: dist_, accent: accent, neon, hp: 520, destructible: true, sign: pick(['ОПТОВАЯ БАЗА', 'СКЛАД-42', 'ЛОГИСТИКА ВАЙБА']) });
      }
      addBuilding({ x: cx - 330, y: cy + 350, w: R(380, 440), h: R(300, 350), height: R(36, 50), color: IND_COLORS[(gy + gx) % IND_COLORS.length], roof: '#33414f', type: 'warehouse', style: 'warehouse', district: dist_, accent: neon, neon: accent, hp: 440, destructible: true, sign: pick(['СКЛАД', 'АВТОСЕРВИС 42', 'ШИНОМОНТАЖ']) });
      addBuilding({ x: cx + 340, y: cy + 345, w: R(170, 190), h: R(70, 82), height: 24, color: CONTAINER_COLORS[RI(0, 6)], roof: '#2a2a3a', type: 'container', style: 'container', district: dist_, accent: '#ffd166', stack: RI(1, 2), hp: 100, destructible: true });
      addBuilding({ x: cx + 340, y: cy + 445, w: 190, h: 80, height: 24, color: CONTAINER_COLORS[RI(0, 6)], roof: '#2a2a3a', type: 'container', style: 'container', district: dist_, accent: '#19e6ff', stack: 1, hp: 100, destructible: true });
      addBuilding({ x: cx + 560, y: cy - 610, w: 126, h: 300, height: 28, color: '#5f7f8f', roof: '#2f3f48', type: 'warehouse', style: 'warehouse', district: dist_, accent, hp: 260, destructible: true, sign: 'ГАРАЖИ' });
    } else if (dist_ === 'military') {
      if ((gx * 3 + gy * 5) % 4 === 0) {
        // учебный полигон/плац
        addBuilding({ x: cx - 520, y: cy - 500, w: 180, h: 170, height: 30, color: '#77805e', roof: '#3d4a32', type: 'bunker', style: 'bunker', district: dist_, accent: '#ff4863', neon: '#ffd83d', hp: 700, destructible: true, sign: 'КПП' });
        addBuilding({ x: cx + 500, y: cy + 430, w: 180, h: 84, height: 24, color: CONTAINER_COLORS[RI(0, 6)], roof: '#2a2a3a', type: 'container', style: 'container', district: dist_, accent: '#ffd83d', hp: 100, destructible: true });
      } else {
        const mc = MIL_COLORS[Math.floor(rng() * MIL_COLORS.length)];
        addBuilding({ x: cx + R(-50, 50), y: cy - 420, w: R(620, 760), h: R(200, 250), height: R(32, 46), color: mc, roof: '#33412d', type: 'barracks', style: 'barracks', district: dist_, accent: '#ff4863', neon: '#ffd83d', hp: 650, destructible: true, sign: pick(['КАЗАРМА №42', 'ШТАБ ПОЛКА', 'САНЧАСТЬ', 'КЛУБ ВЧ 42042']) });
        addBuilding({ x: cx + R(-40, 40), y: cy + 280, w: R(660, 780), h: R(340, 400), height: R(38, 54), color: '#6f8260', roof: '#39472f', type: 'hangar', style: 'hangar', district: dist_, accent: '#ffd83d', neon: '#ff4863', hp: 620, destructible: true, sign: pick(['АНГАР №1', 'БОКС ТЕХНИКИ', 'АРСЕНАЛ']) });
        addBuilding({ x: cx - 560, y: cy + 470, w: 190, h: 82, height: 24, color: CONTAINER_COLORS[RI(0, 6)], roof: '#2a2a3a', type: 'container', style: 'container', district: dist_, hp: 100, destructible: true });
        addBuilding({ x: cx + 560, y: cy - 560, w: 140, h: 140, height: 28, color: '#77805e', roof: '#3d4a32', type: 'bunker', style: 'bunker', district: dist_, accent: '#ff4863', hp: 500, destructible: true });
      }
    } else if (dist_ === 'port') {
      const pc = PORT_COLORS[Math.floor(rng() * PORT_COLORS.length)];
      addBuilding({ x: cx + R(-40, 40), y: cy - 300, w: R(760, 860), h: R(330, 390), height: R(38, 56), color: pc, roof: '#173447', type: 'warehouse', style: 'warehouse', district: dist_, accent: '#19e6ff', neon: '#ff8a3d', hp: 600, destructible: true, sign: pick(['СКЛАД-ПОРТ 42', 'ТЕРМИНАЛ «НЕОН»', 'КОНТЕЙНЕРНЫЙ ХАБ', 'ЛОГИСТИКА ЮГ']) });
      for (let r = 0; r < 2; r++) for (let c = 0; c < 3; c++) {
        const rot = (c + r) % 3 === 0;
        addBuilding({ x: cx - 360 + c * 240 + (r ? 90 : 0), y: cy + 280 + r * 155, w: rot ? 84 : 196, h: rot ? 196 : 84, height: 24, color: CONTAINER_COLORS[RI(0, 6)], roof: '#2a2a3a', type: 'container', style: 'container', district: dist_, stack: rng() > .6 ? 2 : 1, hp: 100, destructible: true });
      }
    } else { // outskirts
      const forest = hash2(gx, gy, 77) < 0.5;
      if (forest) {
        // лесная поляна с редким киоском
        if (hash2(gx, gy, 19) < 0.4) addBuilding({ x: cx + R(-380, 380), y: cy + R(-380, 380), w: 180, h: 140, height: 24, color: '#9a7a5a', roof: '#4a3020', type: 'dacha', style: 'dacha', district: dist_, accent: '#ffd166', neon: '#43e08a', hp: 200, destructible: true, sign: 'ЛЕСНИК 42' });
      } else {
        const n = RI(2, 3);
        const slots = [[-360, -300], [370, 280], [-380, 330], [380, -320]];
        for (let i = 0; i < n; i++) {
          const s = slots[i % slots.length];
          addBuilding({ x: cx + s[0] + R(-50, 50), y: cy + s[1] + R(-50, 50), w: R(240, 300), h: R(190, 240), height: R(26, 40), color: DACHA_COLORS[(gx + gy + i) % DACHA_COLORS.length], roof: pick(['#7a3a3a', '#3a5a7a', '#4a6b3a', '#6b3a6b']), type: 'dacha', style: 'dacha', district: dist_, accent: '#ffd166', neon: '#43e08a', hp: 210, destructible: true, sign: pick(['ДАЧА №42', 'ДОМИК В ЛЕСУ', 'СДАЁТСЯ НА ЛЕТО']), seed: RI(1, 99999) });
        }
      }
    }
  }

  /* ===== ЗАПОЛНЕНИЕ ПУСТЫХ УЧАСТКОВ (infill) ===== */
  const INFILL_SKIP = 0.25;
  for (let gy = 0; gy < 9; gy++) for (let gx = 0; gx < 9; gx++) {
    const cx = CELL_CENTERS[gx], cy = CELL_CENTERS[gy], key = gx + ',' + gy;
    if (reserved.has(key)) continue;
    const dist_ = districtForCell(gx, gy);
    // 3x3 sub-grid per cell
    for (let sx = -1; sx <= 1; sx++) for (let sy = -1; sy <= 1; sy++) {
      if (rng() < INFILL_SKIP) continue;
      const lotX = cx + sx * 420, lotY = cy + sy * 420;
      if (pointInBuilding(lotX, lotY) || isRoad(lotX, lotY, 40) || inWater(lotX, lotY)) continue;
      // size varies by district
      let w, h, height, color, roof, type, style, accent, neon, hp, sign;
      if (dist_ === 'port') { w = 160; h = 120; height = 22; color = PORT_COLORS[Math.floor(rng()*PORT_COLORS.length)]; roof = '#1a3448'; type = 'warehouse'; style = 'warehouse'; accent = '#19e6ff'; neon = '#ff8a3d'; hp = 220; sign = pick(['СКЛАД','КОНТЕЙНЕРЫ']); }
      else if (dist_ === 'center') { w = 140; h = 110; height = 28; color = TOWER_COLORS[Math.floor(rng()*TOWER_COLORS.length)]; roof = '#241a48'; type = rng()>.5?'tower':'glass'; style = rng()>.5?'tower':'glass'; accent = '#ff2e88'; neon = '#19e6ff'; hp = 300; sign = pick(['ОФИС','КАФЕ','БАНКОМАТ']); }
      else if (dist_ === 'industrial') { w = 180; h = 150; height = 24; color = IND_COLORS[Math.floor(rng()*IND_COLORS.length)]; roof = '#3f3238'; type = rng()>.5?'factory':'warehouse'; style = rng()>.5?'factory':'warehouse'; accent = '#ff8a3d'; neon = '#ffd166'; hp = 260; sign = pick(['ЦЕХ','СКЛАД','ГАРАЖ']); }
      else if (dist_ === 'military') { w = 130; h = 100; height = 20; color = MIL_COLORS[Math.floor(rng()*MIL_COLORS.length)]; roof = '#33412d'; type = 'barracks'; style = 'barracks'; accent = '#ff4863'; neon = '#ffd83d'; hp = 200; sign = 'СТРОЕНИЕ'; }
      else if (dist_ === 'sleep') { w = 120; h = 90; height = 18; color = PANEL_COLORS[Math.floor(rng()*PANEL_COLORS.length)]; roof = '#3b4270'; type = 'panel'; style = 'panel'; accent = '#ff2e88'; neon = '#19e6ff'; hp = 160; sign = pick(['ДОМ','ГАРАЖ','МАГАЗИН']); }
      else { w = 130; h = 100; height = 20; color = DACHA_COLORS[Math.floor(rng()*DACHA_COLORS.length)]; roof = pick(['#7a3a3a','#3a5a7a']); type = 'dacha'; style = 'dacha'; accent = '#ffd166'; neon = '#43e08a'; hp = 180; sign = pick(['ДАЧА','ДОМИК']); }
      addBuilding({ x: lotX, y: lotY, w, h, height, color, roof, type, style, district: dist_, accent, neon, hp, destructible: true, sign });
    }
  }

  /* ===== ФОНАРИ ===== */
  const lampColors = { sleep: '#ffd166', center: '#ff2e88', industrial: '#ff8a3d', military: '#ffe0ad', outskirts: '#ffd166', port: '#19e6ff' };
  let li = 0;
  for (const rc of ROAD_COORDS) {
    for (let k = 0; k < 24; k++) {
      const along = 380 + k * 740; if (along > WORLD_W - 160) continue;
      const sideX = (k % 2 === 0 ? 1 : -1) * (ROAD_W / 2 + 24);
      // вертикальная дорога
      let lx = rc + sideX, ly = along;
      if (!inWater(lx, ly)) { const d = districtAt(lx, ly); lamps.push({ x: lx, y: ly, color: lampColors[d.id] || '#ffd166', down: false, spark: 0, seed: li++ }); }
      // горизонтальная дорога
      lx = along; ly = rc + sideX;
      if (!inWater(lx, ly)) { const d = districtAt(lx, ly); lamps.push({ x: lx, y: ly, color: lampColors[d.id] || '#ffd166', down: false, spark: 0, seed: li++ }); }
    }
  }

  /* ===== ДЕРЕВЬЯ / ПАЛЬМЫ / ЛЕС ===== */
  const addTree = (x, y, type, s = 1) => { if (pointInBuilding(x, y) || isRoad(x, y, 26) || inWater(x, y)) return; trees.push({ x, y, type, s, seed: trees.length * 37 + 11 }); };
  for (let gy = 0; gy < 9; gy++) for (let gx = 0; gx < 9; gx++) {
    const cx = CELL_CENTERS[gx], cy = CELL_CENTERS[gy], d = districtForCell(gx, gy), key = gx + ',' + gy;
    const free = 755;
    if (key === '4,4' || key === '3,4') { // площадь у клуба/арены
      for (let i = 0; i < 8; i++) addTree(cx - free + 70 + (i % 4) * 110, cy + free - 70 - Math.floor(i / 4) * 110, 'palm', 1 + (i % 3) * .12);
    }
    if (reserved.has(key)) {
      if (d === 'outskirts' || d === 'center' || d === 'port') for (let i = 0; i < 5; i++) { const a = rng() * Math.PI * 2; addTree(cx + Math.cos(a) * 660, cy + Math.sin(a) * 640, d === 'port' || d === 'center' ? 'palm' : 'pine', R(.85, 1.2)); }
      continue;
    }
    const type = d === 'outskirts' ? 'pine' : d === 'port' || d === 'center' ? 'palm' : d === 'military' ? 'pine' : 'tree';
    const n = d === 'outskirts' ? (hash2(gx, gy, 77) < .5 ? 16 : 7) : d === 'sleep' ? 5 : d === 'port' ? 3 : d === 'center' ? 4 : 3;
    let tries = 0, placed = 0;
    while (placed < n && tries++ < 60) {
      const x = cx + R(-free + 30, free - 30), y = cy + R(-free + 30, free - 30);
      if (pointInBuilding(x, y)) continue;
      // не сажаем вплотную к зданиям
      let bad = false; for (const b of cellBuildings[gx][gy]) if (Math.abs(x - b.x) < b.w / 2 + 46 && Math.abs(y - b.y) < b.h / 2 + 46) { bad = true; break; }
      if (bad) continue;
      trees.push({ x, y, type, s: R(.8, 1.3), seed: trees.length * 37 + 11 }); placed++;
    }
  }
  // лес по внешнему периметру и вдоль трасс
  for (let i = 0; i < 170; i++) {
    let x = R(60, WORLD_W - 60), y = R(60, WORLD_H - 60);
    const outer = x < 820 || x > 17180 || y < 820 || y > 17180;
    if (!outer) continue;
    if (inWater(x, y) || isRoad(x, y, 40)) continue;
    const d = districtAt(x, y);
    trees.push({ x, y, type: d.id === 'outskirts' || x < 820 || y < 820 ? 'pine' : 'palm', s: R(.9, 1.5), seed: i * 53 });
  }

  /* ===== БИЛБОРДЫ ===== */
  let bi = 0;
  for (let gy = 0; gy < 9; gy++) for (let gx = 0; gx < 9; gx++) {
    const cx = CELL_CENTERS[gx], cy = CELL_CENTERS[gy];
    if ((gx * 7 + gy * 3) % 3 !== 0 && !reserved.has(gx + ',' + gy)) continue;
    const bm = BOARDS[bi % BOARDS.length];
    const ox = (gx % 2 === 0 ? 1 : -1) * 640, oy = (gy % 2 === 0 ? -1 : 1) * 650;
    let x = cx + ox, y = cy + oy; if (pointInBuilding(x, y)) { x = cx - ox; y = cy + oy; }
    boards.push({ x, y, text: bm[0], color: bm[1], w: 210, h: 84, idx: bi % BOARDS.length, rot: gy % 2 === 0 ? 0 : Math.PI });
    bi++;
  }

  /* ===== ЧЕКПОИНТЫ И ВОЕННЫЕ ОБЪЕКТЫ ===== */
  checkpoints.push({ x: 13790, y: 9000, w: 30, h: 190, angle: 0, faction: 'army', label: 'КПП «ВЧ 42042»' });
  checkpoints.push({ x: 14400, y: 9760, w: 220, h: 30, angle: 0, faction: 'army', label: 'ПОСТ №2' });
  checkpoints.push({ x: 12880, y: 12600, w: 30, h: 200, angle: 0, faction: 'army', label: 'ПОЛИГОН' });
  checkpoints.push({ x: 13500, y: 5400, w: 200, h: 28, angle: 0, faction: 'army', label: 'ПОСТ ГИБДД 42' });

  // вышки, танки, краны, трубы, баррикады
  for (const [x, y] of [[13850, 8680], [14950, 8680], [13850, 9320], [14950, 9320]]) extras.push({ type: 'watchtower', x, y, h: 46, color: '#7a8764' });
  for (const [x, y, r] of [[14150, 12400, .5], [14650, 12700, -.35], [14800, 12350, 1.2]]) extras.push({ type: 'tankStatic', x, y, rot: r, h: 30, color: '#6d8158' });
  for (const [x, y, r] of [[14100, 8600, .2], [14700, 9450, 2.4], [13200, 15000, 1.2]]) extras.push({ type: 'btrStatic', x, y, rot: r, h: 26, color: '#72875a' });
  for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; extras.push({ type: 'barrier', x: 14400 + Math.cos(a) * 690, y: 12600 + Math.sin(a) * 570, rot: a, h: 18, color: '#e0a53a' }); }
  for (const [x, y, r] of [[14050, 8780, .4], [14750, 9220, 1.9], [13300, 9800, 2.6]]) extras.push({ type: 'barrier', x, y, rot: r, h: 16, color: '#ff4863' });
  for (const [x, y, h, c] of [[14150, 3290, 128, '#d8d0c8'], [14660, 3300, 104, '#ffb3a0'], [12900, 3480, 96, '#d8d0c8'], [15100, 3100, 112, '#ffd0c0']]) extras.push({ type: 'chimney', x, y, h, color: c });
  for (const [x, y, h, c] of [[7280, 17040, 170, '#ffd166'], [10720, 17030, 180, '#19e6ff'], [11320, 15650, 150, '#ff8a3d'], [12320, 15150, 150, '#ffd166']]) extras.push({ type: 'crane', x, y, h, color: c, rot: (x % 3) * .5 });
  for (const [x, y, r] of [[12900, 12350, .3], [13250, 13000, 2.1], [13000, 5000, 1.1], [15500, 5200, 2.3]]) extras.push({ type: 'pipe', x, y, rot: r, h: 22, color: '#a89ab8' });

  /* ===== ПИКАПЫ (140 шт.) ===== */
  let pcount = 0;
  const addPickup = (x, y, kind, value) => { pickups.push({ id: pcount++, x, y, kind, value, active: true, t: rng() * 6 }); };
  for (const loc of Object.values(locations)) {
    const a = rng() * Math.PI * 2, r = Math.max(loc.w, loc.h) / 2 + 95;
    let x = loc.x + Math.cos(a) * r, y = loc.y + Math.sin(a) * r;
    if (isRoad(x, y, 20) || pointInBuilding(x, y)) { x = loc.x; y = loc.y + loc.h / 2 + 110; if (isRoad(x, y, 20) || pointInBuilding(x, y)) { x = loc.x + loc.w / 2 + 110; y = loc.y; } }
    addPickup(x, y, pcount % 5 === 0 ? 'gold' : pcount % 3 === 0 ? 'ammo' : 'cash', pcount % 5 === 0 ? 150 : pcount % 3 === 0 ? 24 : 80 + (pcount % 4) * 25);
  }
  let ptries = 0;
  while (pickups.length < 140 && ptries++ < 3000) {
    const gx = Math.floor(rng() * 9), gy = Math.floor(rng() * 9);
    if (districtForCell(gx, gy) === 'outskirts' && rng() < .5) continue;
    const x = CELL_CENTERS[gx] + R(-620, 620), y = CELL_CENTERS[gy] + R(-620, 620);
    if (pointInBuilding(x, y) || isRoad(x, y, 30) || inWater(x, y)) continue;
    const kind = rng() < .14 ? 'gold' : rng() < .3 ? 'ammo' : 'cash';
    addPickup(x, y, kind, kind === 'gold' ? 200 : kind === 'ammo' ? 30 : Math.round(R(50, 160)));
  }

  /* ===== ПАСХАЛКИ ===== */
  // eggs хранятся в state, координаты — в EGGS; проверяем, чтобы не были внутри зданий
  for (const e of EGGS) { let guard = 0; while (pointInBuilding(e.x, e.y) && guard++ < 12) { e.y += 40; if (inWater(e.x, e.y)) e.y -= 80; } }

  // Обновляем глобальную функцию для карты
  if (typeof window !== 'undefined') window.__districtAt = districtAt;
  return { buildings, locations, zones, lamps, trees, boards, checkpoints, pickups, extras };
}
