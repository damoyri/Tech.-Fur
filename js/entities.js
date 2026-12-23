// js/entities.js — ИИ, физика, Паджерик, военная техника, Армия 42, боссы, бой, гонки и районы.
import {
  WORLD_W, WORLD_H, ROAD_W, ROAD_COORDS, CELL_CENTERS, S3, COLORS, VEHICLE_TYPES, WEAPONS, QUICK, OUTFITS, BAR_DRINKS, MISSIONS,
  PAJERO_LINES, PAJERO_LINES_C, GOLDA_TAUNTS, TIKTOK, SLANG, MEME_PLATES, TRACKS, TURF_DEF, EGGS,
  clamp, lerp, fin, rnd, rint, pick, angleDiff, dist, fmt, bus, toast, bubble, sfx, memePop, killAdd,
  settings, stats, records, flags, game, weather, timers, police, beat, heli, camera, input, session, eggsFound, player,
  vehicles, peds, cops, footCops, roadblocks, army, bullets, projectiles, particles, decals, shells, slashes, fires, shockwaves, skidMarks, tracers, airstrikes, turfs,
  getActiveWeapon, weaponById
} from './state.js';
import {
  locations, zones, buildings, lamps, trees, pickups, extras, districtAt, districtIdAt, nearestRoadPoint, nearestRoadCoord, isRoad, surfaceAt, inWater,
  buildingCollision, pointInBuilding, pushOutOfBuildings, damageBuilding, buildingsNearCell
} from './map.js';
import { playSfx, setEngine, setSiren, setLaserLoop } from './audio.js';

let vidSeq = 1, pidSeq = 1, fidSeq = 1, raceSeq = 1;
const TAU = Math.PI * 2;
const isDown = code => !!input.keys[code];

/* ============================================================
   ДЕНЬГИ, ЭФФЕКТЫ, МЕЛОЧИ
   ============================================================ */
export function addMoney(n, earn = true) {
  player.money = Math.max(0, player.money + n);
  if (earn && n > 0) stats.cashEarned += n;
  return player.money;
}
export function spawnParticle(x, y, vx, vy, life, color, size = 4, opts = {}) {
  if (particles.length > 900) particles.shift();
  particles.push(Object.assign({ x, y, vx, vy, life, maxLife: life, color, size, drag: 2.2, grav: 0, z: 0, vz: 0, glow: false, type: 'dot' }, opts));
}
export function burst(x, y, n, color, speed = 160, life = 0.6, size = 4, opts = {}) {
  for (let i = 0; i < n; i++) {
    const a = rnd(0, TAU), s = rnd(speed * 0.25, speed);
    spawnParticle(x, y, Math.cos(a) * s, Math.sin(a) * s, rnd(life * 0.5, life), Array.isArray(color) ? pick(color) : color, rnd(size * 0.6, size * 1.3), opts);
  }
}
function addShock(x, y, maxR, color = COLORS.cyan, ttl = 0.45, width = 6) { shockwaves.push({ x, y, r: 12, maxR, ttl, maxTtl: ttl, color, width }); }
function addDecal(x, y, r, color) { if (decals.length > 220) decals.shift(); decals.push({ x, y, r, color, life: 24, maxLife: 24, a: 0.55 }); }
function addSkid(x, y, angle, alpha = 0.35) { if (skidMarks.length > 260) skidMarks.shift(); skidMarks.push({ x, y, angle, life: 9, maxLife: 9, alpha }); }
function addShell(x, y, angle, color = '#ffd166') { if (shells.length > 120) shells.shift(); const a = angle + rnd(1.2, 2.0) * (Math.random() < 0.5 ? 1 : -1); shells.push({ x, y, vx: Math.cos(a) * rnd(60, 120), vy: Math.sin(a) * rnd(60, 120), z: rnd(8, 18), vz: rnd(70, 130), rot: rnd(0, TAU), vr: rnd(-9, 9), life: 0.9, color }); }
function addSlash(x, y, angle, range, color = '#fff7ff') { slashes.push({ x, y, angle, range, color, t: 0, ttl: 0.2 }); }

/* ============================================================
   ТРАНСПОРТ — СОЗДАНИЕ
   ============================================================ */
export function makeVehicle(type, x, y, o = {}) {
  const t = VEHICLE_TYPES[type] || VEHICLE_TYPES.sedan;
  const maxHp = o.hp ?? t.hp;
  const v = {
    id: vidSeq++, type, x, y, angle: o.angle ?? 0, speed: 0, baseSpeed: o.baseSpeed ?? t.maxSpd * 0.28, maxSpd: o.maxSpd ?? t.maxSpd, accel: o.accel ?? t.accel,
    w: t.w, h: t.h, mass: t.mass, grip: t.grip, height3D: t.height3D, hp: maxHp, maxHp, color: o.color ?? pick(t.colors),
    fuel: o.fuel ?? 100, maxFuel: 100, nos: 100, driver: true, ai: o.ai || 'traffic', police: !!o.police, panic: false, honkT: rnd(0, 1.5),
    laneOffset: 46, hitCd: 0, shotCd: rnd(0.3, 1.1), smokeT: 0, burning: false, burnT: 0, dead: false, deadT: 0, removed: false,
    convoy: !!o.convoy, convoyTag: o.convoyTag || null, convoyRole: o.convoyRole || null, hostile: !!o.hostile, disabled: false, looted: false, squadSpawned: false,
    cargo: o.cargo || null, isBoss: !!o.isBoss, bossKind: o.bossKind || null, missionTag: o.missionTag || null, missionPajero: !!o.missionPajero,
    ally: !!o.ally, life: o.life || 0, rival: !!o.rival, raceId: o.raceId || null, raceIdx: 1, finished: false, finishTime: 0,
    waypoints: o.waypoints || null, wpIdx: o.wpIdx || 0, lastTurn: -1, stuckT: 0, emptyWarned: false, isStatic: !!o.static, honkTarget: null,
    plate: o.plate || pick(MEME_PLATES), seed: Math.floor(Math.random() * 1e6), armorT: 0, flashT: 0, sirenT: rnd(0, 5), lastHitByPlayer: 0
  };
  if (v.type === 'sport' && !o.color) v.color = pick(['#ff2e88', '#19e6ff', '#ffd83d', '#ff8a3d']);
  if (v.type === 'pajero' && !o.color) v.color = '#3b4f6b';
  if (v.type === 'btr' || v.type === 'tank') v.maxSpd = o.maxSpd ?? t.maxSpd;
  if (v.ai === 'traffic') v.speed = v.baseSpeed;
  vehicles.push(v);
  return v;
}

export function randomRoadSpot(minD = 500, maxD = 1400, cx = player.x, cy = player.y) {
  for (let tries = 0; tries < 30; tries++) {
    const horiz = Math.random() < 0.5;
    const rc = pick(ROAD_COORDS);
    const dir = Math.random() < 0.5 ? 1 : -1;
    const along = clamp((horiz ? cx : cy) + rnd(-maxD, maxD), 250, WORLD_W - 250);
    // горизонтальная: угол 0 (на восток) или π; вертикальная: π/2 (на юг) или -π/2
    const angle = horiz ? (dir > 0 ? 0 : Math.PI) : (dir > 0 ? Math.PI / 2 : -Math.PI / 2);
    let x, y;
    if (horiz) { x = clamp(along, 200, WORLD_W - 200); y = rc + (dir > 0 ? 46 : -46); }
    else { y = clamp(along, 200, WORLD_H - 200); x = rc + (dir > 0 ? -46 : 46); }
    if (inWater(x, y)) continue;
    if (dist(x, y, cx, cy) < minD) continue;
    return { x, y, angle, axis: horiz ? 'h' : 'v' };
  }
  const rc = pick(ROAD_COORDS);
  return { x: rc + 46, y: clamp(cy + 700, 300, WORLD_H - 300), angle: -Math.PI / 2, axis: 'v' };
}

export function findFreeSpotNear(x, y, rMin = 70, rMax = 170) {
  for (let i = 0; i < 26; i++) {
    const a = rnd(0, TAU), r = rnd(rMin, rMax);
    const nx = clamp(x + Math.cos(a) * r, 120, WORLD_W - 120), ny = clamp(y + Math.sin(a) * r, 120, WORLD_H - 120);
    if (pointInBuilding(nx, ny) || inWater(nx, ny)) continue;
    return { x: nx, y: ny };
  }
  return { x: clamp(x + 120, 120, WORLD_W - 120), y: clamp(y + 120, 120, WORLD_H - 120) };
}

export function spawnTraffic(n = 64) {
  const types = ['sedan', 'sedan', 'sedan', 'taxi', 'taxi', 'sport', 'pickup', 'pickup', 'moto', 'pajero', 'uaz'];
  if (flags.heavyTraffic) types.push('btr', 'uaz', 'truck');
  const count = flags.noTraffic ? 4 : n + (flags.denseTraffic ? 14 : 0);
  for (let i = 0; i < count; i++) {
    const type = pick(types);
    const spot = randomRoadSpot(0, 300, rnd(1000, WORLD_W - 1000), rnd(1000, WORLD_H - 1000));
    if (i < 16) { // немного трафика рядом с игроком
      const near = randomRoadSpot(500, 1500, player.x, player.y);
      Object.assign(spot, near);
    }
    const v = makeVehicle(type, spot.x, spot.y, { angle: spot.angle });
    v.baseSpeed = v.maxSpd * rnd(0.24, 0.42);
    v.speed = v.baseSpeed;
  }
}
export function spawnPajeroNear(x = player.x, y = player.y, o = {}) {
  const p = findFreeSpotNear(x, y, 110, 200);
  const v = makeVehicle('pajero', p.x, p.y, Object.assign({ ai: 'parked', baseSpeed: 0, angle: rnd(0, TAU), color: '#3b4f6b' }, o));
  return v;
}
export function spawnVehicleNear(type, x = player.x, y = player.y) {
  const p = findFreeSpotNear(x, y, 120, 220);
  const v = makeVehicle(type, p.x, p.y, { ai: 'parked', baseSpeed: 0, angle: rnd(0, TAU) });
  return v;
}
export function spawnCopCar(x, y, o = {}) {
  const v = makeVehicle('sedan', x, y, Object.assign({ color: '#f4f2ff', police: true, ai: 'cop', baseSpeed: 0, hp: 170 }, o));
  v.color = o.color || '#f2f0ff'; v.police = true; v.ai = 'cop'; v.speed = 220;
  if (Math.random() < 0.35) { v.type = 'pickup'; v.w = 38; v.h = 70; v.hp = v.maxHp = 200; v.color = '#e8e6ff'; }
  return v;
}
export function spawnFootCop(x, y, o = {}) {
  const c = {
    id: fidSeq++, x, y, angle: o.angle ?? rnd(0, TAU), hp: o.hp ?? 100, maxHp: o.hp ?? 100, type: o.type || 'cop', faction: o.faction || 'cop', gun: o.gun || 'pistol',
    shootCd: rnd(0.4, 1.2), burst: 0, burstCd: 0, aggro: !!o.aggro, guard: !!o.guard, postX: o.postX ?? x, postY: o.postY ?? y, ally: !!o.ally, boss: o.boss || null,
    bossName: o.bossName || '', speed: o.speed ?? 118, scale: o.scale ?? 1, color: o.color || null, skin: o.skin || pick(['#f6cda8', '#ecbf94', '#d9a67c', '#b9825c']), hair: o.hair || '#2a1f18',
    missionTag: o.missionTag || null, life: o.life || 0, walkPhase: 0, hitT: 0, stunT: 0, dead: false, deadT: 0, shootT: 0, summonCd: rnd(4, 7), grenadeCd: rnd(2, 4),
    chatT: rnd(1, 6), maxSpeed: o.maxSpeed ?? 0, noDrop: !!o.noDrop, isReinf: !!o.isReinf, callSign: o.callSign || ''
  };
  if (c.boss === 'praporshchik') Object.assign(c, { hp: 1100, maxHp: 1100, gun: 'ak47', speed: 96, scale: 1.35, type: 'boss', faction: 'army', bossName: 'ПРАПОРЩИК ЗАПАСА', color: '#7a905c' });
  if (c.boss === 'terminator') Object.assign(c, { hp: 2800, maxHp: 2800, gun: 'minigun', speed: 82, scale: 1.72, type: 'boss', faction: 'boss', bossName: 'ТЕРМИНАТОР-42', color: '#4a5068', skin: '#9aa2bd', hair: '#19e6ff' });
  if (c.type === 'soldier') Object.assign(c, { faction: o.faction || 'army', gun: c.gun === 'pistol' ? pick(['ak47', 'ak47', 'pump']) : c.gun, hp: c.hp === 100 ? 110 : c.hp, color: '#7a905c' });
  if (c.type === 'gang') Object.assign(c, { faction: 'gang', gun: pick(['pistol', 'micro', 'pump', 'bat']), color: pick(['#3a1c5c', '#7a1f2e', '#2a3a5c', '#1d1b2e']), speed: 135 });
  if (c.type === 'gladiator') Object.assign(c, { faction: 'arena', gun: pick(['katana', 'bat', 'pump']), hp: 150, maxHp: 150, color: '#ffb81f', speed: 150, scale: 1.15 });
  if (c.type === 'cop') Object.assign(c, { faction: 'cop', color: '#25407a', gun: c.gun === 'pistol' && Math.random() < 0.35 ? 'pump' : c.gun });
  if (c.ally) { c.faction = 'ally'; c.type = 'soldier'; c.color = '#7a905c'; c.gun = pick(['ak47', 'm4']); c.hp = c.maxHp = 130; }
  footCops.push(c);
  return c;
}

/* ============================================================
   ПЕШЕХОДЫ
   ============================================================ */
export function spawnPeds(n = 150) {
  const spots = Object.values(locations).filter(l => l.id !== 'kremlin');
  const count = flags.noPeds ? 0 : n + (flags.densePeds ? 34 : 0);
  for (let i = 0; i < count; i++) {
    let x, y, ok = false;
    for (let k = 0; k < 20 && !ok; k++) {
      let base;
      if (i < 48 && spots.length) { const loc = spots[i % spots.length]; base = { x: loc.x + rnd(-1, 1) * (loc.w / 2 + 130), y: loc.y + rnd(-1, 1) * (loc.h / 2 + 130) }; }
      else { const gx = rint(0, 8), gy = rint(0, 8); base = { x: CELL_CENTERS[gx] + rnd(-650, 650), y: CELL_CENTERS[gy] + rnd(-650, 650) }; }
      if (inWater(base.x, base.y) || pointInBuilding(base.x, base.y) || isRoad(base.x, base.y, 6)) continue;
      x = clamp(base.x, 100, WORLD_W - 100); y = clamp(base.y, 100, WORLD_H - 100); ok = true;
    }
    if (!ok) continue;
    newPed(x, y, i);
  }
}
export function newPed(x, y, seed = 0) {
  const p = {
    id: pidSeq++, x, y, homeX: x, homeY: y, tx: x, ty: y, angle: rnd(0, TAU), speed: rnd(36, 56), walkPhase: rnd(0, 6), moving: true,
    shirt: pick(['#19e6ff', '#ff2e88', '#ffd166', '#43e08a', '#ff8a3d', '#9b6bff', '#f6f2ff', '#ff7ab8', '#3a8fd8', '#b02a45', '#34496b', '#e0b090']),
    pants: pick(['#2a2f4a', '#1c1f33', '#3a3358', '#4a3a2a', '#22283a', '#514a78']), skin: pick(['#f6cda8', '#ecbf94', '#d9a67c', '#b9825c', '#8a5e42']),
    hair: pick(['#1a1412', '#3a2418', '#5a3a22', '#c8b070', '#888', '#ff2e88', '#19e6ff']), hat: pick(['none', 'none', 'none', 'cap', 'beanie', 'ushanka', 'hood', 'panama']),
    hatColor: pick(['#ff2e88', '#19e6ff', '#ffd166', '#43e08a', '#2a2a3a', '#7a1f2e']), glasses: Math.random() < 0.22, beard: Math.random() < 0.25, coat: Math.random() < 0.35,
    coatColor: pick(['#2a1656', '#1c1434', '#3a1c5c', '#25407a', '#4a2a1c']), skirt: Math.random() < 0.28, backpack: Math.random() < 0.25, phone: flags.phonesAll || Math.random() < 0.35,
    umbrella: flags.umbrellaAll || Math.random() < 0.18, umbrellaColor: pick(['#ff2e88', '#19e6ff', '#ffd166', '#f6f2ff', '#43e08a']), dead: false, deadT: 0, respawnT: 0,
    panic: 0, panicX: 0, panicY: 0, headYaw: 0, talkT: rnd(2, 10), hitT: 0, seed: seed + pidSeq * 3
  };
  pdx(p); peds.push(p); return p;
}
function pdx(p) { const dx = p.tx - p.x, dy = p.ty - p.y; if (Math.hypot(dx, dy) < 24) { p.tx = clamp(p.homeX + rnd(-240, 240), 60, WORLD_W - 60); p.ty = clamp(p.homeY + rnd(-240, 240), 60, WORLD_H - 60); } else { p.angle = Math.atan2(dy, dx); } return p; }

/* ============================================================
   ИНВЕНТАРЬ И ОРУЖИЕ
   ============================================================ */
export function giveWeapon(id, announce = true) {
  const w = weaponById(id); if (!w) return false;
  const isNew = !player.ownedWeapons.includes(id);
  if (isNew) player.ownedWeapons.push(id);
  if (w.kind === 'throw') { player.mag[id] = (player.mag[id] || 0) + (w.pack || w.mag || 3); player.ammo[id] = player.ammo[id] || 0; }
  else if (w.mag) {
    player.ammo[id] = (player.ammo[id] || 0) + (w.pack || 24);
    if (player.mag[id] === undefined) player.mag[id] = w.mag;
  }
  if (announce && isNew) { toast(`🔫 Получено оружие: ${w.name}`, COLORS.amber); playSfx('pickup'); }
  return isNew;
}
export function addAmmo(id, count) {
  const w = weaponById(id); if (!w) return;
  if (w.kind === 'throw') player.mag[id] = (player.mag[id] || 0) + count; else player.ammo[id] = (player.ammo[id] || 0) + count;
}
export function unlockArsenal() {
  for (const w of WEAPONS) { if (!player.ownedWeapons.includes(w.id)) player.ownedWeapons.push(w.id); if (w.mag) { player.mag[w.id] = w.mag; player.ammo[w.id] = 9999; } else player.ammo[w.id] = 0; }
  if (flags.godAmmo) { for (const w of WEAPONS) if (w.mag) { player.mag[w.id] = w.mag; player.ammo[w.id] = 9999; } }
  toast('🔥 Арсенал VICE открыт: всё оружие твоё!', COLORS.gold); playSfx('pickup');
}
export function selectWeapon(id, silent = false) {
  if (!player.ownedWeapons.includes(id)) return false;
  if (player.weaponId === id) return true;
  player.weaponId = id; player.reloadT = 0; player.reloadId = null; player.charging = false; player.chargeT = 0; player.fireCd = Math.min(player.fireCd, 0.12); player.punchAnim = 0;
  if (!silent) { sfx('holster'); sfx('blip'); bus.emit('weaponChanged', id); }
  return true;
}
export function cycleWeapon(dir = 1) {
  const list = player.ownedWeapons; if (!list.length) return;
  let i = list.indexOf(player.weaponId); if (i < 0) i = 0;
  i = (i + dir + list.length) % list.length; selectWeapon(list[i]);
}
export function startReload() {
  const w = getActiveWeapon(); if (!w || w.kind !== 'gun' || !w.mag || player.reloadT > 0) return;
  const cur = player.mag[w.id] ?? 0, reserve = flags.godAmmo || flags.infiniteMag ? 9999 : (player.ammo[w.id] ?? 0);
  if (cur >= w.mag) { return; }
  if (reserve <= 0) { toast('Нет патронов для перезарядки!', COLORS.red); playSfx('empty'); return; }
  player.reloadT = w.rel * (flags.fastReload ? 0.55 : 1); player.reloadId = w.id;
  playSfx('reload');
}
export function finishReload() {
  const w = weaponById(player.reloadId || player.weaponId); player.reloadT = 0; player.reloadId = null;
  if (!w || w.kind !== 'gun' || !w.mag) return;
  const cur = player.mag[w.id] ?? 0, need = Math.max(0, w.mag - cur);
  if (!need) return;
  if (flags.godAmmo || flags.infiniteMag) player.mag[w.id] = w.mag;
  else { const take = Math.min(need, player.ammo[w.id] ?? 0); player.mag[w.id] = cur + take; player.ammo[w.id] = Math.max(0, (player.ammo[w.id] ?? 0) - take); }
  playSfx('reloadDone'); bus.emit('weaponChanged', w.id);
}

/* ============================================================
   ИГРОК — ПЕШИЙ РЕЖИМ
   ============================================================ */
export function getMoveAxes() {
  let mx = 0, my = 0;
  if (isDown('KeyD') || isDown('ArrowRight')) mx += 1; if (isDown('KeyA') || isDown('ArrowLeft')) mx -= 1;
  if (isDown('KeyS') || isDown('ArrowDown')) my += 1; if (isDown('KeyW') || isDown('ArrowUp')) my -= 1;
  mx += input.joyX; my += input.joyY;
  const len = Math.hypot(mx, my); if (len > 1) { mx /= len; my /= len; }
  return { mx, my };
}
function rotateByCam(mx, my) {
  if (game.mode !== '3d') return { wx: mx, wy: my };
  const c = Math.cos(input.camYaw), s = Math.sin(input.camYaw);
  return { wx: c * (-my) + (-s) * mx, wy: s * (-my) + c * mx };
}
export function isFlyingNow() { return !!player.flying; }

export function updatePlayerOnFoot(dt) {
  if (player.dead) return;
  const { mx, my } = getMoveAxes();
  player.walkPhase += dt * (player.moving ? (player.sprinting ? 13 : 8.5) : 2);
  player.punchAnim = Math.max(0, player.punchAnim - dt * 5.5); player.punchT = Math.max(0, player.punchT - dt);
  player.recoil = Math.max(0, player.recoil - dt * 6); player.emoteT = Math.max(0, player.emoteT - dt); player.waveAnim = Math.max(0, player.waveAnim - dt * 2.2);
  player.spawnProtect = Math.max(0, player.spawnProtect - dt);

  if (player.flying) {
    const speed = 360 * (flags.superSpeed ? 1.6 : 1) * (player.boosting ? 1.9 : 1);
    const dir = rotateByCam(mx, my);
    player.x = clamp(player.x + dir.wx * speed * dt, 100, WORLD_W - 100); player.y = clamp(player.y + dir.wy * speed * dt, 100, WORLD_H - 100);
    let vz = 0; if (isDown('Space')) vz += 190; if (isDown('KeyC') || isDown('ControlLeft')) vz -= 190;
    player.vz = vz || 0; player.z = clamp(player.z + player.vz * dt, 0, 320);
    if (Math.abs(mx) + Math.abs(my) > 0.1) player.angle = Math.atan2(dir.wy, dir.wx);
    player.moving = Math.abs(mx) + Math.abs(my) > 0.1; player.sprinting = !!player.boosting; player.jumpsLeft = 2;
    if (flags.neonTrail || flags.goldTrail) { const c = flags.goldTrail ? '#ffd83d' : '#19e6ff'; spawnParticle(player.x + rnd(-8, 8), player.y + rnd(-8, 8), rnd(-20, 20), rnd(-20, 20), 0.5, c, rnd(4, 9), { glow: true, z: player.z * 3 + 10 }); }
    setEngine(false, 0, false); return;
  }

  const sprintHeld = (isDown('ShiftLeft') || isDown('ShiftRight') || input.touchSprint) && !player.exhausted;
  const canSprint = sprintHeld && (player.stamina > 1 || flags.infStamina) && (Math.abs(mx) + Math.abs(my) > 0.1);
  let speed = 178 * (flags.fastWalk ? 1.25 : 1) * (flags.superSpeed ? 1.6 : 1);
  if (player.drunkTimer > 0) speed *= 0.88;
  if (canSprint) speed *= 1.55;
  if (player.aimHeld && !player.charging) speed *= 0.72;
  const dir = rotateByCam(mx, my);
  const wx = dir.wx, wy = dir.wy;
  if (Math.abs(wx) + Math.abs(wy) > 0.05) {
    player.x += wx * speed * dt; player.y += wy * speed * dt; player.angle = Math.atan2(wy, wx); player.moving = true; player.sprinting = canSprint;
    if (canSprint && !flags.infStamina) { player.stamina = Math.max(0, player.stamina - dt * 15); if (player.stamina <= 0) { player.exhausted = true; toast('Выдохся! Переведи дух.', COLORS.amber); } }
  } else { player.moving = false; player.sprinting = false; }
  if (flags.infStamina) player.stamina = player.maxStamina; else if (!canSprint) { player.stamina = Math.min(player.maxStamina, player.stamina + dt * (player.exhausted ? 16 : 24)); if (player.stamina > 30) player.exhausted = false; }
  if (!flags.noclip) pushOutOfBuildings(player, 17);
  player.x = clamp(player.x, 90, WORLD_W - 90); player.y = clamp(player.y, 90, WORLD_H - 90);

  // Прыжок / гравитация
  if (player.jumpQueued) {
    player.jumpQueued = false; const maxJ = flags.tripleJump ? 3 : 2;
    if (player.jumpsLeft > 0 || player.z <= 0.01) { if (player.z <= 0.01) player.jumpsLeft = maxJ; if (player.jumpsLeft > 0) { player.vz = flags.moonGravity ? 250 : 345; player.jumpsLeft--; player.airT = 0; player.landT = 0; sfx('jump'); if (flags.sonicJump && player.jumpsLeft === maxJ - 1) { addShock(player.x, player.y, 160, COLORS.cyan, 0.35, 4); timers.sonicCd = 1; } } }
  }
  if (player.z > 0 || player.vz > 0) {
    player.airT += dt; player.vz -= (flags.moonGravity ? 520 : 1120) * dt; player.z += player.vz * dt;
    if (player.z <= 0) {
      const fall = player.vz; player.z = 0; player.vz = 0; player.jumpsLeft = flags.tripleJump ? 3 : 2; player.landT = 0.25;
      sfx('land'); if (Math.abs(fall) > 420 && !flags.noFallDamage) damagePlayer(8, 0, 'fall');
    }
  }
  player.landT = Math.max(0, player.landT - dt);

  // Шаги
  if (player.moving && player.z <= 0.01) {
    player.stepT -= dt * (player.sprinting ? 1.45 : 1);
    if (player.stepT <= 0) { player.stepT = 0.34; if (!flags.footstepsOff) playSfx(surfaceAt(player.x, player.y) === 'grass' ? 'stepGrass' : 'step'); if (player.sprinting && surfaceAt(player.x, player.y) === 'grass') spawnParticle(player.x + rnd(-8, 8), player.y + 10, rnd(-15, 15), rnd(-10, 10), 0.35, '#b8d8a0', rnd(3, 6)); }
  }
  // Таймеры оружия
  player.fireCd = Math.max(0, player.fireCd - dt);
  if (player.reloadT > 0) { player.reloadT -= dt; if (player.reloadT <= 0) finishReload(); }
  if (player.drunkTimer > 0) player.drunkTimer -= dt;
  if (player.drunkTimer <= 0 && player.regenTimer <= 0 && (player.hp < player.maxHp || player.armor < 50) && !player.dead) { player.regenTimer = 0; }
  // Авто-регенерация в стиле старых GTA
  if (game.time - player.lastDamage > 6 && player.hp < 100 && !player.dead) player.hp = Math.min(100, player.hp + dt * (flags.regenFast ? 9 : 2.2));
  // Заряд броска
  const w = getActiveWeapon();
  if (w.kind === 'throw' && player.charging) { player.chargeT = Math.min(1.35, player.chargeT + dt); if (player.chargeT > 0.5) spawnParticle(player.x + rnd(-10, 10), player.y + rnd(-10, 10), rnd(-20, 20), rnd(-40, -10), 0.3, w.id === 'golda' ? '#ffd83d' : '#ff8a3d', 3, { glow: true }); }
  if (w.kind === 'throw' && !player.charging && player.chargeT > 0) releaseThrow();
  if (player.fireCd <= 0 && (input.mouseDown || input.touchFire) && w.kind === 'gun' && w.auto) fireGun();
  if (player.fireCd <= 0 && (input.mouseDown || input.touchFire) && w.kind === 'melee') meleeAttack();
  // Особые таймеры
  timers.btTimer = Math.max(0, timers.btTimer - dt); timers.btCd = Math.max(0, timers.btCd - dt);
  timers.waveCd = Math.max(0, timers.waveCd - dt); timers.slowMo = Math.max(0, timers.slowMo - dt);
  timers.airstrikeCd = Math.max(0, timers.airstrikeCd - dt); timers.reinforceCd = Math.max(0, timers.reinforceCd - dt);
  player.spinVal += dt * (w.spin ? 16 + clamp(player.fireCd * 0, 0, 0) : 0);
  if (timerLaserActive()) updateLaserBeamLogic(dt);
  setEngine(false, 0, false);
}
function timerLaserActive() { return player.laserActive && !player.vehicle; }

/* ============================================================
   ПОСАДКА / ВЫСАДКА / ВОЖДЕНИЕ
   ============================================================ */
export function tryToggleVehicle() {
  if (player.dead) return false;
  if (player.vehicle) {
    const v = player.vehicle; v.ai = 'parked'; v.baseSpeed = 0; v.speed = 0; v.driver = true; v.ally = false; v.life = 0;
    // выходим слева от машины
    const side = v.angle + Math.PI / 2; let nx = v.x + Math.cos(side) * (v.w * 0.5 + 44), ny = v.y + Math.sin(side) * (v.w * 0.5 + 44);
    if (pointInBuilding(nx, ny) || inWater(nx, ny)) { const p = findFreeSpotNear(v.x, v.y, 55, 100); nx = p.x; ny = p.y; }
    player.x = nx; player.y = ny; player.z = 0; player.vz = 0; player.vehicle = null; player.boosting = false; player.angle = v.angle;
    bus.emit('vehicleChanged', null); setEngine(false, 0, false); playSfx('door'); return true;
  }
  let best = null, bd = 110;
  for (const v of vehicles) {
    if (v === player.vehicle) continue; if (v.removed || v.dead) continue;
    if (v.convoy && !v.disabled && !v.looted && v.ai === 'convoy') { const d0 = dist(player.x, player.y, v.x, v.y); if (d0 < 100) { toast('🚚 Сначала останови грузовик (повреди до 50%), потом угоняй или грабь!', COLORS.amber); } }
    const d = dist(player.x, player.y, v.x, v.y) - Math.max(v.w, v.h) * 0.35;
    if (d < bd) { bd = d; best = v; }
  }
  if (!best) return false;
  if (best.convoy && !best.disabled && !best.looted && best.ai === 'convoy') return false;
  const wasTraffic = best.ai === 'traffic' || best.police || best.convoy;
  best.ai = 'player'; best.driver = true; best.speed = 0; best.baseSpeed = 0; best.panic = false; player.vehicle = best; player.flying = false; player.charging = false; player.charging = false;
  if (best.police || best.convoy || best.type === 'btr' || best.type === 'tank') addHeat(1.2); else if (wasTraffic) addHeat(0.25);
  stats.carsStolen++;
  if (best.type === 'pajero') { toast('🚙 ПАДЖЕРИК ЗАВЕДЁН. Серьёзно, ебать!', COLORS.gold); if (!flags.censor) bubble(player.x, player.y, pick(PAJERO_LINES), 'gold', 2.4, 40); else bubble(player.x, player.y, pick(PAJERO_LINES_C), 'gold', 2.4, 40); }
  bus.emit('vehicleChanged', best.id); playSfx('engineStart'); return true;
}

export function updatePlayerVehicle(dt) {
  const v = player.vehicle; if (!v || v.dead || v.removed) { if (v && (v.dead || v.removed)) { player.vehicle = null; } setEngine(false, 0, false); return; }
  const { mx, my } = getMoveAxes();
  const throttle = clamp(-my, -1, 1), steer = clamp(mx, -1, 1);
  const hand = isDown('Space') || input.touchBrake;
  const surf = surfaceAt(v.x, v.y);
  const offroad = (v.type === 'pajero' || v.type === 'uaz' || v.type === 'btr' || v.type === 'tank' || flags.offroadAll);
  let surfaceF = 1;
  if (surf === 'grass') surfaceF = offroad ? 0.94 : 0.8; else if (surf === 'quay') surfaceF = offroad ? 0.95 : 0.84; else if (surf === 'water') surfaceF = flags.boatMode ? 0.98 : 0.42;
  let maxSpd = v.maxSpd * (flags.turboCars ? 1.1 : 1) * surfaceF * (v.grip < 5 ? 0.97 : 1);
  let accel = v.accel * surfaceF;
  const wantBoost = (isDown('ShiftLeft') || isDown('ShiftRight') || input.touchSprint) && throttle > 0.1 && v.nos > 1;
  if (wantBoost) { v.nos = Math.max(0, v.nos - dt * 20); maxSpd *= 1.32; accel *= 1.65; player.boosting = true; } else { v.nos = Math.min(100, v.nos + dt * 3.5); player.boosting = false; }
  if (v.type === 'pajero' && throttle > 0.1) accel *= 1.12;
  if (v.fuel <= 0) { accel = 0; maxSpd = 0; if (!v.emptyWarned) { v.emptyWarned = true; toast('⛽ Бензин кончился! Нужна АЗС или канистра.', COLORS.red); } }
  else if (!flags.infFuel) v.fuel = Math.max(0, v.fuel - dt * (0.09 + 0.42 * Math.abs(throttle) * Math.min(1, Math.abs(v.speed) / v.maxSpd)));
  if (flags.autoRefuel) v.fuel = Math.min(100, v.fuel + dt * 4);
  if (flags.autoRepair) v.hp = Math.min(v.maxHp, v.hp + dt * 7);

  const nitroFlame = wantBoost && flags.nitroFlames;
  if (throttle > 0) v.speed += accel * throttle * dt;
  else if (throttle < 0) { if (v.speed > 20) v.speed -= accel * 1.5 * dt; else v.speed -= accel * 0.55 * dt; }
  else v.speed *= Math.max(0, 1 - dt * 1.1);
  if (hand) v.speed *= Math.max(0, 1 - dt * 2.8);
  v.speed = clamp(v.speed, -maxSpd * 0.32, maxSpd);
  const spdRatio = Math.abs(v.speed) / Math.max(1, v.maxSpd);
  const turn = (v.type === 'btr' || v.type === 'tank' ? 1.5 : v.type === 'truck' || v.type === 'limo' ? 1.75 : 2.55) * (hand ? 1.45 : 1) * (0.35 + 0.65 * clamp(spdRatio * 1.8, 0, 1));
  const dirSign = v.speed >= 0 ? 1 : -1;
  if (Math.abs(v.speed) > 6) v.angle += steer * turn * dt * dirSign * (Math.abs(v.speed) < 60 ? 0.55 : 1);
  if (Math.abs(v.speed) < 6 && Math.abs(steer) > 0.1) v.angle += steer * 1.2 * dt;
  // Дрифт/следы
  const drifting = (hand || (Math.abs(steer) > 0.5 && spdRatio > 0.7)) && Math.abs(v.speed) > 230;
  if (drifting) {
    timers.driftTime += dt;
    const back = v.h * 0.32, side = v.w * 0.36, sa = Math.sin(v.angle), ca = Math.cos(v.angle);
    for (const s of [-1, 1]) addSkid(v.x - ca * back - sa * s * side, v.y - sa * back + ca * s * side, v.angle + Math.PI / 2, 0.32);
    if (Math.random() < dt * 14) spawnParticle(v.x - ca * back + rnd(-10, 10), v.y - sa * back + rnd(-10, 10), rnd(-30, 30), rnd(-30, 30), 0.6, '#d8d0f0', rnd(6, 12), { drag: 1.2 });
    if (flags.beatOn && throttle > 0) judgeBeat(true);
    timers.driftScore += dt * Math.abs(v.speed) * 0.02;
  }
  if (drifting) sfx('screech'); // WebAudio-функция сама ограничит частоту
  const nx = v.x + Math.cos(v.angle) * v.speed * dt, ny = v.y + Math.sin(v.angle) * v.speed * dt;
  if (!flags.ghostCars && !flags.noclip) {
    if (buildingCollision(nx, v.y, 18)) { v.speed *= -0.22; crashFx(v, v.x + Math.cos(v.angle) * v.h * 0.45, v.y + Math.sin(v.angle) * v.h * 0.45); }
    else v.x = nx;
    if (buildingCollision(v.x, ny, 18)) { v.speed *= -0.22; crashFx(v, v.x, v.y); }
    else v.y = ny;
  } else { v.x = nx; v.y = ny; }
  // Вода: не даём утонуть далеко
  if (inWater(v.x, v.y) && !flags.boatMode) { v.speed *= Math.max(0, 1 - dt * 2.2); if (Math.random() < dt * 20) spawnParticle(v.x + rnd(-20, 20), v.y + rnd(-20, 20), rnd(-30, 30), rnd(-30, -5), 0.5, '#bff4ff', rnd(4, 8)); if (v.x > 7000 && v.y > 17750) { v.y = 17750; v.speed *= 0.5; } }
  // Границы
  if (v.x < 80 || v.x > WORLD_W - 80) { v.x = clamp(v.x, 80, WORLD_W - 80); v.speed *= -0.2; }
  if (v.y < 80 || v.y > WORLD_H - 80) { v.y = clamp(v.y, 80, WORLD_H - 80); v.speed *= -0.2; }
  // Столкновения с пешеходами и техникой
  const speedAbs = Math.abs(v.speed);
  if (speedAbs > 50) {
    for (const p of peds) { if (!p.dead && Math.abs(p.x - v.x) < v.w * 0.6 + 12 && Math.abs(p.y - v.y) < v.h * 0.6 + 12) { killPed(p, 'car', v); v.speed *= 0.93; camera.shake = Math.max(camera.shake, 5); } }
    for (const c of footCops) { if (!c.dead && !c.ally && c.faction !== 'ally' && Math.abs(c.x - v.x) < v.w * 0.6 + 10 && Math.abs(c.y - v.y) < v.h * 0.6 + 10) { if (speedAbs > 120) { damageFootCop(c, speedAbs * 0.28, 'car'); v.speed *= 0.9; } } }
    for (const o of vehicles) {
      if (o === v || o.removed || o.dead) continue;
      const dx = o.x - v.x, dy = o.y - v.y; const md = (v.w + o.w) * 0.42 + 22;
      if (Math.abs(dx) < md && Math.abs(dy) < (v.h + o.h) * 0.42 + 22) {
        const d = Math.hypot(dx, dy) || 1; const push = (md - Math.abs(dx)) * 0.5 + 2;
        o.x += dx / d * push; o.y += dy / d * push; v.x -= dx / d * push * 0.4; v.y -= dy / d * push * 0.4;
        if (Math.abs(o.speed) < Math.abs(v.speed) * 1.2) { o.speed = v.speed * 0.45; o.angle = v.angle + rnd(-0.1, 0.1); }
        const dmg = Math.min(40, Math.max(0, speedAbs - Math.abs(o.speed)) * 0.03 + 3);
        if (v.hitCd <= 0 && dmg > 2) { damageVehicle(o, dmg, 'player'); damageVehicle(v, dmg * 0.45, 'crash'); v.hitCd = 0.35; crashFx(v, v.x + dx / d * 20, v.y + dy / d * 20); }
        v.speed *= 0.75;
      }
    }
  }
  v.hitCd = Math.max(0, (v.hitCd || 0) - dt);
  // Нитро-пламя, дым при повреждении
  if (wantBoost) for (let i = 0; i < 2; i++) spawnParticle(v.x - Math.cos(v.angle) * (v.h * 0.52) + rnd(-5, 5), v.y - Math.sin(v.angle) * (v.h * 0.52) + rnd(-5, 5), -Math.cos(v.angle) * rnd(60, 160) + rnd(-30, 30), -Math.sin(v.angle) * rnd(60, 160) + rnd(-30, 30), rnd(0.18, 0.4), Math.random() < 0.5 ? '#19e6ff' : '#ff2e88', rnd(5, 10), { glow: true, drag: 3 });
  if (v.hp < v.maxHp * 0.35 && Math.random() < dt * 8) { spawnParticle(v.x + Math.cos(v.angle) * v.h * 0.4 + rnd(-6, 6), v.y + Math.sin(v.angle) * v.h * 0.4 + rnd(-6, 6), rnd(-15, 15), rnd(-40, -15), 0.8, '#8a84a0', rnd(7, 14), { drag: 1.5 }); }
  player.x = v.x; player.y = v.y; player.z = 0; player.angle = v.angle; player.walkPhase += dt * spdRatio * 10; player.moving = speedAbs > 10; player.sprinting = wantBoost; player.driveAnim += dt * (2 + spdRatio * 9);
  player.fireCd = Math.max(0, player.fireCd - dt);
  // Стрельба из машины
  const w = getActiveWeapon();
  if (player.fireCd <= 0 && (input.mouseDown || input.touchFire) && w.kind === 'gun' && (w.auto || player.wasFirePressed)) fireGun();
  player.wasFirePressed = false;
  if (player.reloadT > 0) { player.reloadT -= dt; if (player.reloadT <= 0) finishReload(); }
  timers.btTimer = Math.max(0, timers.btTimer - dt); timers.btCd = Math.max(0, timers.btCd - dt); timers.waveCd = Math.max(0, timers.waveCd - dt); timers.slowMo = Math.max(0, timers.slowMo - dt);
  timers.airstrikeCd = Math.max(0, timers.airstrikeCd - dt); timers.reinforceCd = Math.max(0, timers.reinforceCd - dt);
  // Ремонт и предупреждения
  if (v.hp < v.maxHp * 0.25 && !v.lowWarned) { v.lowWarned = true; toast('🔧 Машина дымится! В гараж или на ремонт.', COLORS.amber); }
  if (v.hp > v.maxHp * 0.35) v.lowWarned = false;
  // Паджерик: авто-крик
  if (v.type === 'pajero' && flags.autoHorn) { v.honkT -= dt; if (v.honkT <= 0 && spdRatio > 0.25) { v.honkT = rnd(7, 14); if (!flags.censor) bubble(v.x, v.y, pick(PAJERO_LINES), 'gold', 2, 40); else bubble(v.x, v.y, pick(PAJERO_LINES_C), 'gold', 2, 40); } }
  setEngine(true, Math.min(1, spdRatio + (throttle > 0 ? 0.15 : 0)), wantBoost, v.type);
}
function crashFx(v, x, y) {
  camera.shake = Math.max(camera.shake, 9); sfx('crash');
  burst(x, y, 8, ['#ffd166', '#fff7ff', '#ff8a3d'], 220, 0.4, 4, { glow: true });
  if (v && v.hp > 0) { v.hp = Math.max(1, v.hp - 6); }
}



/* ============================================================
   БОЙ, УРОН, ВЗРЫВЫ
   ============================================================ */
function addTempPickup(x, y, kind, value) { pickups.push({ id: 1000 + pickups.length, x, y, kind, value, active: true, t: 0, temp: true, life: 45 }); }
export function healPlayer(n) { player.hp = clamp(player.hp + n, 0, player.maxHp); spawnParticle(player.x, player.y, 0, -40, 0.6, '#43e08a', 8, { glow: true }); }
export function damagePlayer(dmg, kind = 0, source = '') {
  if (player.dead || flags.godImm || player.spawnProtect > 0) return;
  if (kind === 'fall' && flags.noFallDamage) return;
  let d = Math.max(0, dmg * (settings.diff === 'easy' ? 0.62 : settings.diff === 'hard' ? 1.35 : 1));
  if (d <= 0) return;
  if (player.armor > 0) { const abs = Math.min(player.armor, d * 0.62); if (!flags.infArmor) player.armor -= abs; d -= abs; }
  player.hp -= d; player.lastDamage = game.time; timers.flashT = 0.22; timers.lastDamageT = game.time; timers.hitStop = 0.06;
  camera.shake = Math.max(camera.shake, Math.min(16, 4 + dmg * 0.12));
  burst(player.x, player.y, 4, '#ff4863', 130, 0.35, 4);
  if (Math.random() < 0.35) bubble(player.x, player.y, pick(['Ай, больно!', 'Ты чё, дядя?', 'Окак…', 'Маслину поймал!']), 'red', 1.4, 40);
  if (player.hp <= 0) { player.hp = 0; player.dead = true; player.laserActive = false; setLaserLoop(false); camera.shake = 22; bus.emit('wasted', { reason: source || 'wasted' }); }
}
export function killPed(p, cause = 'hit', src) {
  if (!p || p.dead) return;
  p.dead = true; p.deadT = 0; p.respawnT = rnd(14, 28); p.panic = 0;
  addDecal(p.x, p.y, rnd(10, 18), 'rgba(180,30,60,0.5)');
  burst(p.x, p.y, 10, ['#ff4863', '#ffd166', '#fff7ff'], 180, 0.5, 4);
  if (cause === 'player' || cause === 'car') {
    if (cause === 'car' && src === player.vehicle) stats.kills++;
    else if (cause === 'player') stats.kills++;
    if (cause === 'player') {
      if (flags.vampireKills) healPlayer(10);
      if (flags.bountyKills) addMoney(50, true);
      if (flags.slowmoKills) timers.slowMo = Math.max(timers.slowMo, 0.35);
      if (flags.confettiKills) burst(p.x, p.y, 14, ['#ff2e88', '#19e6ff', '#ffd83d', '#43e08a'], 240, 0.9, 5, { glow: true });
      addHeat(0.45);
    }
  }
  if (Math.random() < 0.7) addTempPickup(p.x + rnd(-8, 8), p.y + rnd(-8, 8), 'cash', rint(10, 45));
  panicNearby(p.x, p.y, 300);
  if (Math.random() < 0.5) bubble(p.x, p.y, pick(['А-А-А!', 'Мама!', 'Окак…', 'Это фиаско, братан']), 'red', 1.5, 30);
}
export function damageFootCop(c, dmg, cause = 'player') {
  if (!c || c.dead) return;
  if (cause === 'player' && (c.ally || c.faction === 'ally')) return;
  c.hp -= dmg; c.hitT = 0.16; if (cause === 'player' || cause === 'ally' || cause === 'army42') c.aggro = true;
  if (cause === 'player') addHeat(c.faction === 'cop' ? 0.3 : 0.12);
  burst(c.x, c.y, 3, c.faction === 'boss' ? '#19e6ff' : '#ff4863', 110, 0.28, 3);
  if (c.hp <= 0) killFootCop(c, cause);
}
export function killFootCop(c, cause = 'player') {
  if (!c || c.dead) return;
  c.dead = true; c.deadT = 0; c.hp = 0;
  addDecal(c.x, c.y, c.scale * rnd(12, 20), 'rgba(160,25,55,0.45)');
  burst(c.x, c.y, 12, ['#ff4863', '#ffd166', '#fff7ff'], 200, 0.5, 4);
  const byPlayer = cause === 'player' || cause === 'car' || cause === 'army42';
  if (c.faction === 'boss') {
    addMoney(c.boss === 'terminator' ? 10000 : 3000, true); stats.kills++;
    burst(c.x, c.y, 40, ['#19e6ff', '#ffd83d', '#ff2e88'], 360, 1.2, 7, { glow: true });
    addShock(c.x, c.y, 320, '#19e6ff', 0.8, 8); camera.shake = 20;
    bubble(c.x, c.y, c.boss === 'terminator' ? 'Я ЕЩЁ ВЕРНУСЬ… 42' : 'Макет… где макет…', 'gold', 3, 60);
    bus.emit('bossKilled', c);
  } else if (byPlayer && !c.ally) {
    stats.kills++;
    if (flags.vampireKills) healPlayer(10);
    if (flags.bountyKills) addMoney(50, true);
    addMoney(c.faction === 'cop' ? 35 : 45, true);
    addHeat(c.faction === 'cop' ? 0.9 : 0.35);
    if (Math.random() < 0.5) addTempPickup(c.x, c.y, c.faction === 'cop' ? 'ammo' : 'cash', c.faction === 'cop' ? 18 : rint(25, 70));
    if (flags.slowmoKills) timers.slowMo = Math.max(timers.slowMo, 0.3);
    if (flags.confettiKills) burst(c.x, c.y, 12, ['#ff2e88', '#19e6ff', '#ffd83d'], 240, 0.8, 5, { glow: true });
  }
  if (c.ally) addTempPickup(c.x, c.y, 'ammo', 24);
  killAdd((byPlayer ? '☠ ' : '') + (c.bossName || { cop: 'КОП', soldier: 'СОЛДАТ ВЧ', gang: 'БАНДИТ', gladiator: 'ГЛАДИАТОР', ally: 'БРАТУХА' }[c.type] || 'NPC'));
  panicNearby(c.x, c.y, 260);
}
export function panicNearby(x, y, r) {
  if (!flags.npcReactions) return;
  for (const p of peds) { if (p.dead) continue; const d = dist(x, y, p.x, p.y); if (d < r) { p.panic = rnd(3.5, 7); const a = Math.atan2(p.y - y, p.x - x) + rnd(-0.6, 0.6); p.panicX = clamp(p.x + Math.cos(a) * 420, 70, WORLD_W - 70); p.panicY = clamp(p.y + Math.sin(a) * 420, 70, WORLD_H - 70); } }
}
export function addHeat(amount) {
  if (flags.noWanted || flags.pacifistGuns || player.noWanted) return;
  player.heat = clamp(player.heat + amount, 0, 5.4); player.escapeTimer = 0;
  const w = player.heat >= 4.7 ? 5 : player.heat >= 3.5 ? 4 : player.heat >= 2.4 ? 3 : player.heat >= 1.4 ? 2 : player.heat >= 0.55 ? 1 : 0;
  if (w !== player.wanted) setWanted(w);
}
export function setWanted(n) {
  if (flags.noWanted || player.noWanted) n = 0;
  n = clamp(Math.round(n), 0, 5);
  const prev = player.wanted; player.wanted = n;
  if (n > 0) { player.heat = Math.max(player.heat, n === 1 ? 0.7 : n === 2 ? 1.7 : n === 3 ? 2.7 : n === 4 ? 3.8 : 4.9); player.escapeTimer = 0; }
  else { player.heat = 0; player.escapeTimer = 0; if (prev > 0) { toast('Розыск снят. Гуляй, братуха!', COLORS.green); } for (const c of footCops) if (c.faction === 'cop' && !c.boss) c.aggro = false; }
  if (n > prev) { playSfx('siren'); toast('★'.repeat(n) + ' РОЗЫСК!', COLORS.red); }
  if (n >= 4 && !heli.active) { activateHeli(); }
  if (n < 4 && !flags.heliAlways) heli.active = false;
  bus.emit('wantedChanged', n); return n;
}
export function damageVehicle(v, dmg, source = 'player') {
  if (!v || v.dead || v.removed) return;
  const mul = (v.type === 'tank' || v.type === 'btr') && source === 'bullet' ? 0.45 : 1;
  v.hp -= dmg * mul; v.flashT = 0.14; if (source === 'player') v.lastHitByPlayer = game.time;
  if (v === player.vehicle) { camera.shake = Math.max(camera.shake, 3); burst(v.x + rnd(-12, 12), v.y + rnd(-12, 12), 3, ['#ffd166', '#fff7ff'], 140, 0.25, 3, { glow: true }); }
  if (v.convoy && v.type === 'truck' && !v.disabled && v.hp <= v.maxHp * 0.55 && !v.looted) {
    v.disabled = true; v.speed *= 0.2; v.ai = 'convoyStopped';
    toast('🚚 Грузовик конвоя остановлен! Подойди и нажми E, чтобы ограбить.', COLORS.gold);
    bubble(v.x, v.y, 'Караул! УВОЛЬНЯЮТ!', 'gold', 2.4, 36); addHeat(1.1);
  }
  if (v.hp <= 0) {
    if (v.isBoss || v.type === 'limo') bus.emit('bossVehicleKilled', v);
    launchVehicle(v);
  }
}
export function launchVehicle(v) {
  if (v.dead) return; v.dead = true; v.hp = 0; v.launched = true; v.deadT = 0; v.burning = false;
  if (player.vehicle === v) { player.vehicle = null; player.boosting = false; setEngine(false, 0, false); }
  if (v.bossKind === 'mayor' || v.isBoss) bubble(v.x, v.y, 'Мигалка — не роскошь…', 'gold', 2.5, 50);
  explode(v.x, v.y, 165, 130, v === player.vehicle ? 'enemy' : 'player', { vehicle: v });
  if (v.rival && session.race) { v.finished = true; v.finishTime = game.time - session.race.startT + 20; }
}
export function explode(x, y, radius = 140, dmg = 120, owner = 'player', opts = {}) {
  addShock(x, y, radius, opts.color || '#ffd166', 0.5, 7);
  burst(x, y, 26, ['#ffd166', '#ff8a3d', '#ff4863', '#fff7ff'], radius * 2.1, 0.7, 7, { glow: true });
  burst(x, y, 12, ['#5c4a6a', '#8a7f96', '#33254a'], radius * 1.1, 1.2, 16, { drag: 1.2 });
  addDecal(x, y, radius * 0.32, 'rgba(25,15,35,0.5)');
  camera.shake = Math.max(camera.shake, clamp(radius * 0.075, 4, 26) * (flags.camShakeOff ? 0 : 1));
  playSfx('explosion'); timers.flashT = Math.max(timers.flashT, 0.2);
  if (!opts.silentBuildings) { for (const b of buildingsNearCell(x, y)) { if (b.destroyed || !b.destructible) continue; if (Math.hypot(b.x - x, b.y - y) < radius + Math.max(b.w, b.h) * 0.35) damageBuilding(b, dmg * 0.8); } }
  for (const c of footCops) { if (c.dead) continue; const d = dist(x, y, c.x, c.y); if (d < radius) { const friendly = c.ally || c.faction === 'ally'; if ((owner === 'player' || owner === 'ally' || owner === 'army42') && friendly) continue; if (owner === 'enemy' && !friendly && c.faction !== 'boss') continue; if (owner === 'player' && c.faction === 'cop' && friendly) continue; damageFootCop(c, dmg * (1 - d / radius * 0.55), owner === 'player' ? 'player' : owner); } }
  for (const p of peds) { if (p.dead) continue; const d = dist(x, y, p.x, p.y); if (d < radius) killPed(p, owner === 'enemy' ? 'enemy' : 'player'); }
  for (const v of vehicles) { if (v === opts.vehicle || v.dead || v.removed) continue; const d = dist(x, y, v.x, v.y); if (d < radius + Math.max(v.w, v.h) * 0.35) { if (owner === 'enemy' && v === player.vehicle) continue; damageVehicle(v, dmg * (0.55 + 0.45 * (1 - d / (radius + 40))), owner === 'player' ? 'player' : owner); } }
  if (owner === 'enemy' && !opts.vehicle) { const d = dist(x, y, player.x, player.y); if (d < radius + 14) damagePlayer(dmg * (1 - d / (radius + 20)) * 0.9, 0, 'explosion'); }
  if (flags.vampireKills && owner === 'player') healPlayer(4);
}
export function goldaImpact(x, y) {
  addShock(x, y, 190, '#ffd83d', 0.6, 8); addShock(x, y, 130, '#ff2e88', 0.4, 4);
  burst(x, y, 40, ['#ffd83d', '#ffec8a', '#ff8a3d', '#fff7ff'], 420, 0.9, 8, { glow: true });
  camera.shake = Math.max(camera.shake, 14); timers.flashT = 0.16;
  playSfx('golda'); playSfx('explosion');
  let hits = 0;
  for (const c of footCops) { if (c.dead || c.ally || c.faction === 'ally') continue; const d = dist(x, y, c.x, c.y); if (d < 170) { if (isHostileToPlayer(c)) { damageFootCop(c, 190 * (1 - d / 240), 'player'); hits++; } } }
  for (const p of peds) { if (!p.dead && dist(x, y, p.x, p.y) < 110) killPed(p, 'player'); }
  for (const v of vehicles) { if (v.dead || v.removed) continue; const d = dist(x, y, v.x, v.y); if (d < 180) { damageVehicle(v, 170 * (1 - d / 250), 'player'); hits++; } }
  for (const b of buildingsNearCell(x, y)) { if (b.destructible && !b.destroyed && Math.hypot(b.x - x, b.y - y) < 200) damageBuilding(b, 150); }
  if (hits > 0) { addMoney(42 * Math.min(hits, 4), true); bubble(x, y, pick(GOLDA_TAUNTS), 'gold', 2, 42); }
}

/* ============================================================
   ОРУЖИЕ: ВЫСТРЕЛ, БРОСОК, СНАРЯДЫ
   ============================================================ */
export function spawnBullet(x, y, angle, dmg, opts = {}) {
  const spd = opts.speed || 1500, life = opts.life || 0.8;
  bullets.push({ x, y, px: x, py: y, vx: Math.cos(angle) * spd, vy: Math.sin(angle) * spd, angle, life, maxLife: life, dmg, owner: opts.owner || 'player', color: opts.color || (opts.owner === 'enemy' ? '#ff4863' : '#fff3a0'), size: opts.size || (flags.bigBullets ? 5 : 2.4), pierce: !!opts.pierce, explosive: !!opts.explosive, incendiary: !!opts.incendiary, stun: !!opts.stun, bounces: 0, hitSet: null, traced: false });
}
export function fireGun() {
  if (player.dead || player.vehicle && false) return;
  const w = getActiveWeapon(); if (!w || w.cat === 'melee' || w.cat === 'throw') return;
  if (player.fireCd > 0 || player.reloadT > 0) return;
  const infMag = flags.infiniteMag || flags.godAmmo;
  let cur = player.mag[w.id] ?? w.mag;
  if (cur <= 0) { if ((player.ammo[w.id] ?? 0) > 0 || infMag) { startReload(); } else { playSfx('empty'); player.fireCd = 0.25; } return; }
  if (!infMag) player.mag[w.id] = cur - 1;
  player.fireCd = w.cd * (flags.rapidFire ? 0.5 : 1) * (w.id === 'rpg' && flags.rpgFast ? 0.65 : 1);
  player.recoil = 1; player.punchAnim = 1; timers.muzzleFlashTimer = 0.06; player.recoilKick = (player.recoilKick || 0) + (w.cat === 'shotgun' ? 5 : 2);
  if (player.vehicle && flags.beatOn) judgeBeat();
  const baseAng = player.aimAngle ?? player.angle;
  const ox = player.x + Math.cos(baseAng) * 24, oy = player.y + Math.sin(baseAng) * 24;
  if (w.proj) {
    spawnProjectile(w.proj, ox, oy, baseAng, 1, { owner: 'player', dmg: w.dmg });
    playSfx(w.proj === 'rocket' ? 'rocket' : 'glaunch'); burst(ox, oy, 8, ['#ffd166', '#ff8a3d', '#fff7ff'], 180, 0.3, 5, { glow: true });
    if (!infMag && (player.mag[w.id] ?? 0) <= 0) setTimeout(() => {}, 0);
    return;
  }
  const shots = flags.tripleShot ? 3 : 1, pellets = w.pellets || 1;
  const dmgBase = w.dmg * (flags.doubleDamage ? 2 : 1) * (flags.oneHitKill ? 30 : 1) * (flags.alwaysCrit ? 1.5 : 1);
  for (let s = 0; s < shots; s++) {
    const offset = shots === 3 ? (s - 1) * 0.12 : 0;
    for (let p = 0; p < pellets; p++) {
      const ang = baseAng + offset + rnd(-1, 1) * (w.spread || 0.02) * (flags.noRecoil ? 0.5 : 1);
      spawnBullet(ox, oy, ang, dmgBase, { owner: 'player', pierce: flags.pierce, explosive: flags.explosiveRounds || w.id === 'sniper', incendiary: flags.incendiaryRounds || w.id === 'molotov', stun: flags.stunRounds || w.stun, speed: w.cat === 'sniper' ? 2200 : w.cat === 'shotgun' ? 1200 : 1600, life: (w.range / 1600) + 0.1, color: w.gold ? '#ffd83d' : '#fff3a0' });
    }
  }
  burst(ox, oy, pellets > 1 ? 10 : 5, ['#ffd166', '#fff7ff', '#ff8a3d'], pellets > 1 ? 230 : 160, 0.16, 5, { glow: true });
  addShell(ox + rnd(-3, 3), oy + rnd(-3, 3), baseAng, '#ffd166');
  playSfx('shoot_' + (w.cat === 'shotgun' ? 'shotgun' : w.cat === 'sniper' ? 'sniper' : w.cat === 'heavy' ? 'heavy' : 'gun'));
  if (!flags.pacifistGuns) addHeat((w.heat || 0.2) * 0.055);
  player.aimAngle = baseAng;
}
export function meleeAttack() {
  const w = getActiveWeapon(); if (!w || w.kind !== 'melee' || player.fireCd > 0 || player.dead) return;
  player.fireCd = (w.cd || 0.35) * (flags.rapidFire ? 0.7 : 1); player.punchAnim = 1; player.recoil = 1;
  const a = player.aimAngle ?? player.angle, reach = (w.range || 80) + 18;
  addSlash(player.x + Math.cos(a) * 20, player.y + Math.sin(a) * 20, a, reach, w.gold ? '#ffd83d' : '#fff7ff');
  playSfx('swing'); let hitAny = false;
  for (const c of footCops) {
    if (c.dead || !isHostileToPlayer(c)) continue;
    if (dist(player.x, player.y, c.x, c.y) < reach + 14 * c.scale && Math.abs(angleDiff(a, Math.atan2(c.y - player.y, c.x - player.x))) < 0.95) {
      damageFootCop(c, w.dmg * (flags.doubleDamage ? 2 : 1), 'player'); c.x += Math.cos(a) * 22; c.y += Math.sin(a) * 22; hitAny = true;
    }
  }
  for (const p of peds) { if (!p.dead && dist(player.x, player.y, p.x, p.y) < reach && Math.abs(angleDiff(a, Math.atan2(p.y - player.y, p.x - player.x))) < 0.95) { killPed(p, 'player'); hitAny = true; } }
  for (const v of vehicles) {
    if (v.dead || v.removed || v === player.vehicle) continue;
    if (dist(player.x, player.y, v.x, v.y) < reach + 24 && Math.abs(angleDiff(a, Math.atan2(v.y - player.y, v.x - player.x))) < 1.0) { damageVehicle(v, w.dmg * 0.6, 'player'); hitAny = true; }
  }
  for (const b of buildingsNearCell(player.x, player.y)) { if (b.destructible && !b.destroyed && Math.hypot(b.x - player.x, b.y - player.y) < reach + 30) { damageBuilding(b, w.dmg * 0.5); hitAny = true; } }
  if (hitAny) { playSfx('hit'); camera.shake = Math.max(camera.shake, 3); timers.hitMarkerT = 0.18; }
}
export function releaseThrow() {
  if (!player.charging) return;
  player.charging = false;
  const w = getActiveWeapon(); if (!w || w.kind !== 'throw') { player.chargeT = 0; return; }
  const power = clamp(player.chargeT / 1.1, 0.35, 1.4); player.chargeT = 0;
  if (player.fireCd > 0) return;
  const infMag = flags.infiniteMag || flags.godAmmo;
  const cur = player.mag[w.id] ?? 0;
  if (cur <= 0 && !infMag) { playSfx('empty'); return; }
  if (!infMag) player.mag[w.id] = cur - 1;
  player.fireCd = w.cd; const ang = player.aimAngle ?? player.angle;
  spawnProjectile(w.proj || 'grenade', player.x + Math.cos(ang) * 22, player.y + Math.sin(ang) * 22, ang, power, { owner: 'player', dmg: w.dmg, gold: w.id === 'golda' });
  player.punchAnim = 1; player.recoil = 1; playSfx('throw');
}
export function spawnProjectile(kind, x, y, angle, power = 1, opts = {}) {
  const owner = opts.owner || 'player';
  const spd = kind === 'rocket' ? 920 : kind === 'shell' ? 780 : kind === 'golda' ? 560 + power * 190 : 360 + power * 260;
  const p = { kind, x, y, z: kind === 'grenade' || kind === 'molotov' ? 2 : 2.6, ox: x, oy: y, angle, vx: Math.cos(angle) * spd, vy: Math.sin(angle) * spd, vz: kind === 'rocket' || kind === 'shell' ? 0 : 190 + power * 100, life: kind === 'rocket' ? 2.4 : kind === 'shell' ? 2.2 : kind === 'golda' ? 3.2 : 2.2, fuse: kind === 'golda' ? 2.6 : 1.6, owner, dmg: opts.dmg ?? (kind === 'rocket' ? 230 : kind === 'shell' ? 210 : kind === 'golda' ? 170 : kind === 'molotov' ? 90 : 150), radius: kind === 'rocket' || kind === 'shell' ? 160 : kind === 'golda' ? 180 : 130, power, bounces: flags.grenadeBounce ? 2 : 0, homing: (kind === 'golda' && (flags.goldaHoming || owner === 'player')) || opts.homing || false, gold: kind === 'golda', seed: Math.random() * 10 };
  projectiles.push(p); return p;
}
export function updateBullets(dt) {
  for (let i = bullets.length - 1; i >= 0; i--) {
    const b = bullets[i]; b.px = b.x; b.py = b.y;
    const steps = 3; let dead = false;
    for (let s = 0; s < steps && !dead; s++) {
      b.x += b.vx * dt / steps; b.y += b.vy * dt / steps;
      if (Math.abs(b.x - camera.x) > 1700 || Math.abs(b.y - camera.y) > 1700) { dead = true; break; }
      // стены
      const hitB = buildingCollision(b.x, b.y, 0);
      if (hitB && !hitB.destroyed) {
        if (hitB.destructible) damageBuilding(hitB, b.explosive ? b.dmg : b.dmg * 0.2);
        burst(b.x, b.y, 3, ['#ffd166', '#fff7ff'], 120, 0.2, 3, { glow: true });
        if (b.explosive) { explode(b.x, b.y, 110, b.dmg * 0.7, b.owner === 'player' ? 'player' : 'enemy'); dead = true; break; }
        if (flags.ricochet && b.owner === 'player' && b.bounces < 1 && !hitB.destructible) { /* отскок */ }
        if (b.bounces < 1 && (b.ricochet && b.owner === 'player')) { b.bounces++; const nx = b.x - b.vx * dt, ny = b.y - b.vy * dt; const bl = buildingCollision(nx, b.y, 0), bt = buildingCollision(b.x, ny, 0); if (bl) b.vx *= -1; else if (bt) b.vy *= -1; else { b.vx *= -1; b.vy *= -1; } b.angle = Math.atan2(b.vy, b.vx); hitB.destroyed ? 0 : 0; }
        else dead = true;
        continue;
      }
      const fromPlayerSide = b.owner === 'player' || b.owner === 'ally' || b.owner === 'army42';
      if (fromPlayerSide) {
        for (const c of footCops) {
          if (c.dead || !isHostileToPlayer(c)) continue;
          if (b.owner === 'player' && (c.ally || c.faction === 'ally')) continue;
          if (Math.hypot(c.x - b.x, c.y - b.y) < 16 * c.scale + 9) {
            if (b.hitSet && b.hitSet.has(c.id)) continue;
            damageFootCop(c, b.dmg, b.owner === 'player' ? 'player' : b.owner);
            if (b.stun) c.stunT = 1.6;
            if (b.incendiary && Math.random() < 0.5) addFire(c.x, c.y, 42, 3);
            if (b.explosive) explode(b.x, b.y, 105, b.dmg * 0.7, b.owner === 'player' ? 'player' : 'ally');
            if (b.pierce && b.owner === 'player') { if (!b.hitSet) b.hitSet = new Set(); b.hitSet.add(c.id); } else dead = true;
            break;
          }
        }
        if (dead) continue;
        if (b.owner === 'player') {
          for (const p of peds) { if (p.dead) continue; if (Math.hypot(p.x - b.x, p.y - b.y) < 15) { killPed(p, 'player'); if (b.pierce) { if (!b.hitSet) b.hitSet = new Set(); b.hitSet.add('p' + p.id); } else dead = true; break; } }
          if (dead) continue;
        }
        for (const v of vehicles) {
          if (v.dead || v.removed) continue; if (v === player.vehicle) continue;
          if (v.ally || v.type === 'taxi' && false) { /* allied vehicle not damaged */ }
          if (v.ally && b.owner === 'player') continue;
          if (Math.abs(b.x - v.x) < v.w * 0.55 + 4 && Math.abs(b.y - v.y) < v.h * 0.55 + 4) {
            damageVehicle(v, b.dmg * (b.owner === 'army42' ? 0.8 : 1), b.owner === 'player' ? 'player' : b.owner);
            if (b.incendiary) v.burning = true;
            if (b.explosive) explode(b.x, b.y, 110, b.dmg * 0.7, b.owner === 'player' ? 'player' : 'ally');
            if (!b.pierce) dead = true; break;
          }
        }
        if (dead) continue;
        if (flags.armyShield && army.length && b.owner === 'player' && false) { /* no-op */ }
      } else {
        // вражеские пули
        if (flags.armyShield && army.length) {
          let blocked = false;
          for (const a of army) { if (Math.hypot(a.x - b.x, a.y - b.y) < 44) { blocked = true; break; } }
          if (blocked) { burst(b.x, b.y, 3, ['#ffd83d', '#43e08a'], 100, 0.2, 3, { glow: true }); dead = true; continue; }
        }
        for (const a of footCops) {
          if (a.dead || a.faction !== 'ally') continue;
          if (Math.hypot(a.x - b.x, a.y - b.y) < 18 + 8) { damageFootCop(a, b.dmg, 'enemy'); dead = true; break; }
        }
        if (dead) continue;
        if (Math.hypot(player.x - b.x, player.y - b.y) < 18 && (player.z || 0) < 26) {
          if (player.vehicle && Math.random() < 0.7) { damageVehicle(player.vehicle, b.dmg * 0.55, 'enemy'); dead = true; }
          else { damagePlayer(b.dmg, 0, 'bullet'); dead = true; }
          burst(b.x, b.y, 4, '#ff4863', 140, 0.25, 4);
        }
      }
    }
    b.life -= dt;
    if (dead || b.life <= 0) { bullets.splice(i, 1); }
  }
}
export function addFire(x, y, r = 60, life = 6) { fires.push({ x, y, r, life, maxLife: life, t: 0 }); }
export function updateProjectiles(dt) {
  for (let i = projectiles.length - 1; i >= 0; i--) {
    const p = projectiles[i]; p.life -= dt; p.fuse -= dt;
    if (p.kind === 'golda' && p.homing) {
      let best = null, bd = 560;
      for (const c of footCops) { if (c.dead || !isHostileToPlayer(c)) continue; const d = Math.hypot(c.x - p.x, c.y - p.y); if (d < bd) { bd = d; best = c; } }
      for (const v of vehicles) { if (v.dead || v.removed || v === player.vehicle) continue; if (!v.police && v.ai !== 'cop' && !v.convoy && !v.isBoss && v.ai !== 'traffic') continue; const d = Math.hypot(v.x - p.x, v.y - p.y); if (d < bd) { bd = d; best = v; } }
      if (best) { const a = Math.atan2(best.y - p.y, best.x - p.x), sp = Math.max(520, Math.hypot(p.vx, p.vy)); const ca = Math.atan2(p.vy, p.vx); let da = a - ca; if (!Number.isFinite(da)) da = 0; while (da > Math.PI) da -= TAU; while (da < -Math.PI) da += TAU; const na = ca + clamp(da, -4 * dt, 4 * dt); p.vx = Math.cos(na) * sp; p.vy = Math.sin(na) * sp; }
    }
    p.x += p.vx * dt; p.y += p.vy * dt; p.vz -= 520 * dt; p.z += p.vz * dt; p.angle = Math.atan2(p.vy, p.vx);
    if (p.kind === 'grenade' || p.kind === 'molotov' || p.kind === 'golda') {
      if (p.z <= 0) { p.z = 0; p.vz = Math.abs(p.vz) * 0.42; p.vx *= 0.7; p.vy *= 0.7; if (p.bounces-- > 0 && Math.abs(p.vz) > 40) { playSfx('bounce'); } }
    }
    let boom = false, reason = '';
    if (p.kind === 'rocket' || p.kind === 'shell') { if (buildingCollision(p.x, p.y, 0)) boom = true; for (const c of footCops) { if (!c.dead && c.faction === 'army' && p.owner === 'player' && isHostileToPlayer(c) && Math.hypot(c.x - p.x, c.y - p.y) < 34) { boom = true; break; } } if (p.owner === 'player') for (const v of vehicles) { if (v.dead || v.removed || v === player.vehicle) continue; if (v.ai === 'traffic' && Math.hypot(v.x - p.x, v.y - p.y) > 30) continue; if (Math.abs(v.x - p.x) < v.w * 0.55 && Math.abs(v.y - p.y) < v.h * 0.55) { boom = true; break; } } }
    if (p.kind === 'rocket' && p.life < 2.16) boom = true;
    if (p.kind === 'shell' && p.life < 1.96) boom = true;
    if (p.kind === 'grenade' && p.fuse <= 0) { boom = true; reason = 'grenade'; }
    if (p.kind === 'molotov' && (p.fuse <= 0 || buildingCollision(p.x, p.y, 0) || p.z <= 0 && Math.abs(p.vz) < 60 && p.life < 1.9)) { boom = true; reason = 'molotov'; }
    if (p.kind === 'golda' && (p.fuse <= 0 || buildingCollision(p.x, p.y, 0))) { boom = true; }
    if (boom) {
      if (p.kind === 'molotov') { for (let k = 0; k < 4; k++) addFire(p.x + rnd(-45, 45), p.y + rnd(-45, 45), rnd(42, 68), rnd(4, 7)); burst(p.x, p.y, 20, ['#ff8a3d', '#ffd166', '#ff4863'], 280, 0.7, 7, { glow: true }); playSfx('explosion'); }
      else if (p.kind === 'golda') { goldaImpact(p.x, p.y); }
      else { explode(p.x, p.y, p.radius, p.dmg, p.owner === 'player' ? 'player' : 'enemy', { color: p.kind === 'shell' ? '#ff7a3c' : '#ffd166' }); if (p.kind === 'grenade' && p.owner === 'player') playSfx('explosion'); }
      projectiles.splice(i, 1); continue;
    }
    if (p.life <= 0 || Math.abs(p.x - WORLD_W / 2) > WORLD_W / 2 + 200 || Math.abs(p.y - WORLD_H / 2) > WORLD_H / 2 + 200) projectiles.splice(i, 1);
  }
}
export function updateFires(dt) {
  for (let i = fires.length - 1; i >= 0; i--) {
    const f = fires[i]; f.life -= dt; f.t += dt;
    if (Math.random() < dt * 16) spawnParticle(f.x + rnd(-f.r * .6, f.r * .6), f.y + rnd(-f.r * .6, f.r * .6), rnd(-18, 18), rnd(-55, -18), rnd(0.35, 0.7), pick(['#ff8a3d', '#ffd166', '#ff4863']), rnd(5, 10), { glow: true, z: rnd(0, 10), vz: 35 });
    if (Math.random() < dt * 8) for (const c of footCops) { if (!c.dead && Math.hypot(c.x - f.x, c.y - f.y) < f.r) damageFootCop(c, 16 * dt, 'fire'); }
    for (const p of peds) { if (!p.dead && Math.hypot(p.x - f.x, p.y - f.y) < f.r * .8) killPed(p, 'fire'); }
    for (const v of vehicles) { if (v.dead || v.removed) continue; if (Math.hypot(v.x - f.x, v.y - f.y) < f.r + 18) { if (v !== player.vehicle) { damageVehicle(v, 22 * dt, 'fire'); v.burning = true; } else damageVehicle(v, 7 * dt, 'fire'); } }
    if (Math.hypot(player.x - f.x, player.y - f.y) < f.r * .85 && !player.vehicle) damagePlayer(14 * dt, 'fire');
    if (f.life <= 0) fires.splice(i, 1);
  }
}
export function updateParticles(dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i]; p.life -= dt;
    if (p.life <= 0) { particles.splice(i, 1); continue; }
    const dr = Math.max(0, 1 - (p.drag ?? 2.2) * dt); p.vx *= dr; p.vy *= dr; p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.vz || p.z) { p.vz -= (p.grav || 260) * dt; p.z = Math.max(0, (p.z || 0) + p.vz * dt); }
  }
  for (let i = decals.length - 1; i >= 0; i--) { const d = decals[i]; d.life -= dt; if (d.life <= 0) decals.splice(i, 1); }
  for (let i = shells.length - 1; i >= 0; i--) { const s = shells[i]; s.life -= dt; s.x += s.vx * dt; s.y += s.vy * dt; s.vz -= 520 * dt; s.z = Math.max(0, s.z + s.vz * dt); if (s.z <= 0) { s.vz = -s.vz * 0.35; s.vx *= 0.6; s.vy *= 0.6; } s.rot += s.vr * dt; if (s.life <= 0) shells.splice(i, 1); }
  for (let i = slashes.length - 1; i >= 0; i--) { const s = slashes[i]; s.t += dt; if (s.t >= s.ttl) slashes.splice(i, 1); }
  for (let i = shockwaves.length - 1; i >= 0; i--) { const s = shockwaves[i]; s.ttl -= dt; s.r += (s.maxR - s.r) * Math.min(1, dt * 9); if (s.ttl <= 0) shockwaves.splice(i, 1); }
  for (let i = skidMarks.length - 1; i >= 0; i--) { const s = skidMarks[i]; s.life -= dt; if (s.life <= 0) skidMarks.splice(i, 1); }
  for (let i = tracers.length - 1; i >= 0; i--) { const t = tracers[i]; t.life -= dt; if (t.life <= 0) tracers.splice(i, 1); }
  if (timers.muzzleFlashTimer > 0) timers.muzzleFlashTimer -= dt;
  if (timers.flashT > 0) timers.flashT -= dt;
  if (timers.hitMarkerT > 0) timers.hitMarkerT -= dt;
}

/* ============================================================
   ИИ ТРАНСПОРТА, КОНВОИ, ПЕШЕХОДЫ, ПОДБОРЫ, РАЙОНЫ
   ============================================================ */
function vehicleBlockedAhead(v, distAhead = 110) {
  const hx = Math.cos(v.angle), hy = Math.sin(v.angle);
  for (const o of vehicles) {
    if (o === v || o.removed) continue;
    const dx = o.x - v.x, dy = o.y - v.y, d = Math.hypot(dx, dy);
    if (d > 8 && d < distAhead + Math.max(o.w, o.h) * 0.35 && (dx * hx + dy * hy) / d > 0.72) return true;
  }
  if (Math.abs(player.x - v.x) < 60 && Math.abs(player.y - v.y) < 60) return true;
  return false;
}
function moveVehicleRaw(v, dt) {
  const nx = v.x + Math.cos(v.angle) * v.speed * dt, ny = v.y + Math.sin(v.angle) * v.speed * dt;
  if (buildingCollision(nx, v.y, 14)) { v.speed *= -0.25; } else v.x = nx;
  if (buildingCollision(v.x, ny, 14)) { v.speed *= -0.25; } else v.y = ny;
}
function steerVehicleTo(v, tx, ty, dt, rate = 2.8) {
  const want = Math.atan2(ty - v.y, tx - v.x); const da = angleDiff(v.angle, want);
  v.angle += clamp(da, -rate * dt, rate * dt);
  return da;
}
function updateConvoyVehicle(v, dt) {
  const tag = v.convoy && v.ai !== 'convoyStopped' && !v.disabled;
  if (v.ai === 'convoyStopped' || v.disabled) { v.speed = lerp(v.speed, 0, dt * 3); return; }
  const wps = v.waypoints; if (!wps || !wps.length) { v.speed = lerp(v.speed, 0, dt * 2); return; }
  const wp = wps[v.wpIdx % wps.length]; const d = dist(v.x, v.y, wp.x ?? wp[0], wp.y ?? wp[1]);
  if (d < 150) { v.wpIdx = (v.wpIdx + 1) % wps.length; }
  const da = steerVehicleTo(v, wp.x ?? wp[0], wp.y ?? wp[1], dt, 1.9);
  const target = v.baseSpeed || 112;
  v.speed = lerp(v.speed, Math.abs(da) > 0.9 ? target * 0.35 : target, dt * 1.4);
  moveVehicleRaw(v, dt);
  // сопровождение стреляет
  if (v.type === 'btr' || v.type === 'uaz' || v.type === 'tank') {
    v.shotCd -= dt;
    const d2 = dist(v.x, v.y, player.x, player.y);
    if (d2 < 680 && v.shotCd <= 0) {
      v.shotCd = v.type === 'tank' ? 2.6 : rnd(1.1, 1.8);
      const a = Math.atan2(player.y - v.y, player.x - v.x) + rnd(-0.07, 0.07);
      if (v.type === 'tank') { spawnProjectile('shell', v.x + Math.cos(a) * 40, v.y + Math.sin(a) * 40, a, 1, { owner: 'enemy', dmg: 190 }); playSfx('cannon'); }
      else { spawnBullet(v.x + Math.cos(a) * 34, v.y + Math.sin(a) * 34, a, v.type === 'btr' ? 16 : 10, { owner: 'enemy', speed: 950, life: 0.8 }); playSfx('shoot_enemy'); }
    }
  }
  if (v.convoyRole === 'escort' && !v.warned) { v.warned = true; }
}
function updateCopCar(v, dt) {
  if (player.wanted <= 0) { v.speed = lerp(v.speed, 0, dt * 2); v.sirenT = 0; return; }
  const d = dist(v.x, v.y, player.x, player.y);
  const da = steerVehicleTo(v, player.x, player.y, dt, 2.7);
  const target = d < 190 ? 0 : Math.min(v.maxSpd * 0.72, v.baseSpeed || 320);
  if (d > 260 && vehicleBlockedAhead(v, 95)) v.speed = lerp(v.speed, 0, dt * 4);
  else v.speed = lerp(v.speed, target, dt * (target > v.speed ? 2.2 : 3));
  if (d < 190) { v.speed = lerp(v.speed, d < 120 ? -30 : 35, dt * 3); }
  moveVehicleRaw(v, dt);
  v.shotCd -= dt;
  if (d < 360 && v.shotCd <= 0 && !flags.friendlyCops && v.speed < 180) {
    v.shotCd = rnd(0.9, 1.7) / (flags.policeBrutal ? 1.5 : 1);
    const a = Math.atan2(player.y - v.y, player.x - v.x) + rnd(-0.1, 0.1);
    spawnBullet(v.x + Math.cos(a) * 30, v.y + Math.sin(a) * 30, a, 8 + player.wanted * 1.3, { owner: 'enemy', speed: 980, life: 0.7 });
    playSfx('shoot_enemy');
  }
  // таран игрока
  if (d < 58 && Math.abs(v.speed) > 70) { if (!player.vehicle) damagePlayer(14, 0, 'car'); else camera.shake = Math.max(camera.shake, 5); v.speed *= 0.4; }
}
function updateAllyVehicle(v, dt) {
  v.life -= dt; if (v.life <= 0) { v.dead = true; v.deadT = 9; return; }
  const d = dist(v.x, v.y, player.x, player.y);
  if (d > 240) { steerVehicleTo(v, player.x, player.y, dt, 2.4); v.speed = lerp(v.speed, Math.min(v.maxSpd * 0.6, d * 2.2), dt * 2); moveVehicleRaw(v, dt); }
  else { v.speed = lerp(v.speed, 0, dt * 3); }
  v.shotCd -= dt;
  if (v.shotCd <= 0) {
    let best = null, bd = 560;
    for (const c of footCops) { if (c.dead || !isHostileToPlayer(c)) continue; const dd = dist(v.x, v.y, c.x, c.y); if (dd < bd) { bd = dd; best = c; } }
    if (best) { v.shotCd = 0.55; const a = Math.atan2(best.y - v.y, best.x - v.x) + rnd(-0.08, 0.08); spawnBullet(v.x + Math.cos(a) * 34, v.y + Math.sin(a) * 34, a, 26, { owner: 'ally', speed: 1350, life: 0.55 }); playSfx('shoot_gun'); }
    else v.shotCd = 0.3;
  }
}
export function updateTraffic(dt) {
  for (let i = vehicles.length - 1; i >= 0; i--) {
    const v = vehicles[i];
    if (v.removed) { vehicles.splice(i, 1); continue; }
    if (v === player.vehicle) { if (v.dead) { player.vehicle = null; } else { v.sirenT = (v.sirenT || 0) + dt; } continue; }
    if (v.dead) { v.deadT = (v.deadT || 0) + dt; if (v.deadT > (v.launched ? 2.6 : 16)) { v.removed = true; } continue; }
    if (v.burning && v.hp > 0) { v.burnT = (v.burnT || 0) + dt; v.hp -= 14 * dt; if (Math.random() < dt * 14) spawnParticle(v.x + rnd(-12, 12), v.y + rnd(-12, 12), rnd(-15, 15), rnd(-50, -20), 0.5, pick(['#ff8a3d', '#ffd166', '#ff4863']), rnd(5, 9), { glow: true, vz: 30 }); if (v.hp <= 0) launchVehicle(v); continue; }
    if (v.ai === 'parked' || v.ai === 'convoyStopped' || v.isStatic) { v.speed = lerp(v.speed, 0, dt * 3); if (v.convoy && v.disabled && v.ai === 'convoy') v.ai = 'convoyStopped'; continue; }
    if (v.ai === 'rival') { updateRival(v, dt); continue; }
    if (v.convoy) { updateConvoyVehicle(v, dt); continue; }
    if (v.ally) { updateAllyVehicle(v, dt); continue; }
    if (v.ai === 'cop') { updateCopCar(v, dt); continue; }
    if (v.ai !== 'traffic') continue;
    if (flags.noTraffic) { v.speed = lerp(v.speed, 0, dt * 3); continue; }
    const far = Math.abs(v.x - player.x) > 2800 || Math.abs(v.y - player.y) > 2800;
    if (far) { // держим трафик вокруг игрока
      if (Math.random() < dt * 0.25) { const sp = randomRoadSpot(600, 1500); v.x = sp.x; v.y = sp.y; v.angle = sp.angle; v.speed = v.baseSpeed; }
      continue;
    }
    const horiz = Math.abs(Math.cos(v.angle)) > Math.abs(Math.sin(v.angle));
    const hx = Math.cos(v.angle), hy = Math.sin(v.angle);
    const blocked = vehicleBlockedAhead(v, 95);
    let target = v.baseSpeed * (flags.turboCars ? 1.15 : 1);
    // светофоры: немного стоим у перекрёстков
    if (blocked) target = 0;
    v.speed = lerp(v.speed, target, dt * (target > v.speed ? 1.6 : 4.2));
    if (horiz) {
      const rc = nearestRoadCoord(v.y); const wantY = rc + (hx > 0 ? 44 : -44);
      const dy = wantY - v.y; v.y += clamp(dy, -70 * dt, 70 * dt); v.angle = hx > 0 ? 0 : Math.PI;
      v.x += v.speed * dt * (hx > 0 ? 1 : -1);
      if (v.x > WORLD_W + 90) v.x = -70; if (v.x < -90) v.x = WORLD_W + 70;
    } else {
      const rc = nearestRoadCoord(v.x); const wantX = rc + (hy > 0 ? -44 : 44);
      const dx = wantX - v.x; v.x += clamp(dx, -70 * dt, 70 * dt); v.angle = hy > 0 ? Math.PI / 2 : -Math.PI / 2;
      v.y += v.speed * dt * (hy > 0 ? 1 : -1);
      if (v.y > WORLD_H + 90) v.y = -70; if (v.y < -90) v.y = WORLD_H + 70;
    }
    v.wheelSpin = (v.wheelSpin || 0) + v.speed * dt / 14;
    const nearD = dist(v.x, v.y, player.x, player.y);
    if (nearD < 120 && Math.abs(v.speed) > 140 && !v.panic) {
      v.panic = true; v.panicT = 3.2;
      if (Math.abs(v.speed) > 260 && nearD < 48) { if (!player.vehicle) { damagePlayer(22, 0, 'car'); player.hitDir = Math.atan2(player.y - v.y, player.x - v.x); burst(player.x, player.y, 8, '#ff4863', 210, 0.5, 5); } }
      if (v.type !== 'moto') bubble(v.x, v.y, pick(['Куда прёшь?!', 'Серьёзно, ебать?', 'Э, аккуратнее!', 'Купи слона!']), '', 1.8, 34);
      playSfx('horn');
    }
    if (v.panicT > 0) { v.panicT -= dt; if (v.panicT <= 0) v.panic = false; }
    for (const p of peds) { if (!p.dead && Math.abs(p.x - v.x) < v.w * 0.55 + 8 && Math.abs(p.y - v.y) < v.h * 0.55 + 8 && Math.abs(v.speed) > 55) { killPed(p, 'car', v); v.speed *= 0.9; camera.shake = Math.max(camera.shake, 5); } }
  }
}
export function startConvoy(force = false) {
  session.convoyTag = 'convoy_' + Math.floor(game.time * 10);
  const tag = session.convoyTag;
  const route = [[13500, 4500], [13500, 9000], [13500, 13500], [13500, 16200], [11700, 16200], [11700, 13500], [11700, 5400], [13500, 4500]];
  const wps = route.map(p => ({ x: p[0], y: p[1] }));
  const startX = 13500, startY = 4950;
  const order = ['btr', 'truck', 'uaz', 'truck', 'truck'];
  order.forEach((type, i) => {
    const v = makeVehicle(type, startX, startY - i * 190, { ai: 'convoy', angle: -Math.PI / 2, hostile: true, convoy: true, convoyTag: tag, convoyRole: type === 'truck' ? 'cargo' : 'escort', cargo: type === 'truck' ? 'golda' : null, hp: type === 'truck' ? 430 : undefined });
    v.baseSpeed = type === 'truck' ? 108 : 118; v.speed = v.baseSpeed; v.maxSpd = v.baseSpeed * 1.4; v.waypoints = wps; v.wpIdx = 0; v.laneOffset = 0; v.angle = -Math.PI / 2;
    // грузовики едут по центру своей полосы
    v.x = 13500 + (type === 'truck' ? 46 : -46);
  });
  timers.convoySpawnT = 95;
  if (force) toast('🚚 Военный конвой ВЧ 42042 выехал на восточную трассу! Ищи на карте.', COLORS.gold);
  bus.emit('convoySpawned', tag);
}
export function updateConvoys(dt) {
  const active = vehicles.some(v => v.convoy && !v.dead && !v.removed);
  if (!active) { timers.convoySpawnT -= dt; if (timers.convoySpawnT <= 0) { timers.convoySpawnT = flags.convoyAlways ? 22 : 95; if (flags.convoyAlways) startConvoy(true); else if (Math.random() < 0.6 || session.forceConvoy) { session.forceConvoy = false; startConvoy(true); } } }
}
export function updatePeds(dt) {
  for (const p of peds) {
    if (p.dead) { p.deadT += dt; p.respawnT -= dt; if (p.respawnT <= 0 && dist(p.homeX, p.homeY, player.x, player.y) > 700) { p.dead = false; p.hp = 100; p.x = p.homeX; p.y = p.homeY; p.tx = p.x; p.ty = p.y; p.deadT = 0; } continue; }
    p.talkT -= dt; p.hitT = Math.max(0, p.hitT - dt);
    if (p.talkT <= 0) { p.talkT = rnd(5, 14); if (flags.npcReactions && !flags.bubblesOff) { const d = dist(p.x, p.y, player.x, player.y); if (d < 420) { const line = flags.tiktokAll ? pick(TIKTOK) : flags.slangPeds ? pick(SLANG) : flags.memeMode ? pick(['42 — ЭТО БАЗА', 'ОКАК', 'ПЛЮС ВАЙБ', 'СЮДА-А-А!', 'ЧИНАЗЕС', 'Я В СВОЁМ ПОЗНАНИИ…']) : pick([...SLANG, ...TIKTOK]); bubble(p.x, p.y, line, p.phone ? 'cyan' : '', 2.2, 30); } } }
    if (p.panic > 0) {
      p.panic -= dt; const dx = p.panicX - p.x, dy = p.panicY - p.y, d = Math.hypot(dx, dy);
      if (d > 20) { p.angle = Math.atan2(dy, dx); p.x += Math.cos(p.angle) * p.speed * 2.35 * dt; p.y += Math.sin(p.angle) * p.speed * 2.35 * dt; p.walkPhase += dt * 15; } else p.panic = 0;
    } else {
      const dx = p.tx - p.x, dy = p.ty - p.y, d = Math.hypot(dx, dy);
      if (d < 24) { p.tx = clamp(p.homeX + rnd(-260, 260), 70, WORLD_W - 70); p.ty = clamp(p.homeY + rnd(-260, 260), 70, WORLD_H - 70); }
      p.angle = Math.atan2(dy, dx); p.x += Math.cos(p.angle) * p.speed * dt; p.y += Math.sin(p.angle) * p.speed * dt; p.walkPhase += dt * 7;
    }
    if (flags.panicAll && p.panic <= 0 && dist(p.x, p.y, player.x, player.y) < 600) { p.panic = 4; p.panicX = p.x + rnd(-300, 300); p.panicY = p.y + rnd(-300, 300); }
    pushOutOfBuildings(p, 10); p.x = clamp(p.x, 40, WORLD_W - 40); p.y = clamp(p.y, 40, WORLD_H - 40);
    if (inWater(p.x, p.y)) { p.x = p.homeX; p.y = p.homeY; }
  }
}
export function updatePickups(dt) {
  const reach = flags.magnetPickups ? 200 : 46;
  for (let i = pickups.length - 1; i >= 0; i--) {
    const p = pickups[i]; p.t = (p.t || 0) + dt;
    if (!p.active) { p.timer = (p.timer ?? 20) - dt; if (p.timer <= 0) { p.active = true; if (p.temp) { pickups.splice(i, 1); continue; } } continue; }
    if (p.temp) { p.life -= dt; if (p.life <= 0) { pickups.splice(i, 1); continue; } }
    const d = dist(p.x, p.y, player.x, player.y);
    if (d < reach) {
      if (flags.magnetPickups && d > 34) { p.x += (player.x - p.x) * dt * 6; p.y += (player.y - p.y) * dt * 6; }
      else {
        p.active = false; p.t = 0; if (!p.temp) p.timer = 24;
        if (p.kind === 'cash') { addMoney(p.value, true); toast(`💵 +$${p.value}`, COLORS.green); }
        else if (p.kind === 'gold') { addMoney(p.value, true); if (!player.ownedWeapons.includes('golda')) player.ownedWeapons.push('golda'); player.mag.golda = (player.mag.golda || 0) + 1; toast(`🏆 ЗОЛОТО +$${p.value} и ГОЛДА!`, COLORS.gold); }
        else if (p.kind === 'ammo') { const guns = WEAPONS.filter(w => w.kind === 'gun' && player.ownedWeapons.includes(w.id)); const w = guns.length ? pick(guns) : weaponById('pistol'); addAmmo(w.id, p.value); toast(`📦 Патроны: ${w.name} +${p.value}`, COLORS.amber); }
        else if (p.kind === 'health') { healPlayer(p.value); toast('❤️ +HP', COLORS.green); }
        playSfx('pickup');
      }
    }
  }
}
export function isHostileToPlayer(c) {
  if (!c || c.dead) return false;
  if (c.ally || c.faction === 'ally') return false;
  if (c.faction === 'boss') return true;
  if (c.faction === 'arena') return c.aggro || (player.activeMissionId || (player.activeMission && player.activeMission.id)) === 'm3' || dist(player.x, player.y, 7200, 9000) < 620;
  if (c.faction === 'army') return c.aggro || (player.activeMissionId || (player.activeMission && player.activeMission.id)) === 'm4' || (player.activeMissionId || (player.activeMission && player.activeMission.id)) === 'm7' || dist(player.x, player.y, 14400, 9000) < 540;
  if (c.faction === 'gang') return c.aggro || dist(c.x, c.y, player.x, player.y) < 560;
  if (c.faction === 'cop') return player.wanted > 0 || c.aggro;
  return false;
}
export function spawnGangWave(t, count = 4) {
  for (let i = 0; i < count; i++) {
    const a = rnd(0, TAU), r = rnd(260, 520); let x = clamp(t.x + Math.cos(a) * r, 100, WORLD_W - 100), y = clamp(t.y + Math.sin(a) * r, 100, WORLD_H - 100);
    if (pointInBuilding(x, y)) { x = t.x + 80; y = t.y + 80; }
    const c = spawnFootCop(x, y, { type: 'gang', aggro: true, hp: 95 + (t.wave || 0) * 8 });
    c.aggro = true;
  }
  bubble(t.x, t.y, 'Сюда-а-а! Это наша тема!', 'red', 2.4, 50);
}
export function updateTurfs(dt) {
  for (const t of turfs) {
    t.waveCd = Math.max(0, (t.waveCd ?? 30) - dt);
    t.incomeAcc = (t.incomeAcc || 0) + dt;
    if (flags.turfWars) {
      const inside = dist(player.x, player.y, t.x, t.y) < t.r;
      if (inside && !t.captured) {
        const enemies = footCops.some(c => !c.dead && isHostileToPlayer(c) && dist(c.x, c.y, t.x, t.y) < t.r);
        if (!enemies) {
          const rate = flags.armyActive ? 11 : 6; t.control = clamp(t.control + rate * dt, 0, 100);
          if (t.control >= 100) { t.captured = true; t.control = 100; stats.turfsTaken++; records.turfs = Math.max(records.turfs || 0, turfs.filter(x => x.captured).length); saveRecords(); addMoney(300, true); toast(`🏴 РАЙОН ЗАХВАЧЕН: ${t.name}! +$300`, COLORS.green); bubble(t.x, t.y, '42! РАЙОН НАШ!', 'gold', 2.6, 60); playSfx('chant'); }
        } else t.control = clamp(t.control - 2 * dt, 0, 100);
      }
      if (t.incomeAcc >= 60) { t.incomeAcc -= 60; if (t.captured) { t.bank += Math.round(t.income * (flags.turfIncomeX2 ? 2 : 1)); toast(`💰 ${t.name}: дань +$${Math.round(t.income * (flags.turfIncomeX2 ? 2 : 1))} в казну района`, COLORS.gold); } }
      if (t.captured && !flags.turfNoWaves && t.waveCd <= 0) { t.waveCd = rnd(70, 110); t.wave = (t.wave || 0) + 1; if (dist(player.x, player.y, t.x, t.y) < 1600) { spawnGangWave(t, 3 + Math.min(3, t.wave)); toast(`⚔ Банды идут отбивать ${t.name}!`, COLORS.amber); } }
    }
  }
}
export function collectTurfIncome() {
  let total = 0; for (const t of turfs) { total += Math.floor(t.bank || 0); t.bank = 0; }
  if (total > 0) { addMoney(total, true); toast(`💰 Собрана дань с районов: +$${total}`, COLORS.gold); playSfx('pickup'); }
  else toast('Казна районов пуста. Захвати точки и подожди.', COLORS.amber);
  return total;
}

/* ============================================================
   КОПЫ, ПЕШИЕ NPC, ВЕРТОЛЁТ, АРМИЯ 42, АВИАУДАР
   ============================================================ */
const COP_GUNS = { pistol: [7, 0.75, 430], heavy: [11, 0.9, 460], pump: [14, 1.15, 300], micro: [5, 0.13, 400], ak47: [9, 0.2, 520], m4: [8, 0.17, 520], minigun: [6, 0.08, 560], bat: [16, 0.8, 46], katana: [22, 0.7, 58], knife: [12, 0.55, 42] };
export function activateHeli() {
  if (heli.active) return;
  heli.active = true; heli.hp = 260; heli.angle = rnd(0, TAU); heli.x = clamp(player.x + rnd(-420, 420), 300, WORLD_W - 300); heli.y = clamp(player.y - 380, 300, WORLD_H - 300); heli.shootCd = 1.2;
  toast('🚁 ПОЛИЦЕЙСКИЙ ВЕРТОЛЁТ В НЕБЕ!', COLORS.red); playSfx('heli');
}
export function updateCops(dt) {
  if (player.wanted > 0 && !flags.noWanted) {
    police.spawnCd -= dt; police.footCd -= dt;
    const copCars = vehicles.filter(v => v.ai === 'cop' && !v.dead).length;
    const maxCars = 1 + player.wanted * 2;
    if (police.spawnCd <= 0 && copCars < maxCars) {
      police.spawnCd = rnd(2.3, 4.2) / (flags.policeBrutal ? 1.5 : 1) / (player.wanted >= 4 ? 1.5 : 1);
      const sp = randomRoadSpot(650, 1150); const car = spawnCopCar(sp.x, sp.y, { angle: sp.angle }); car.baseSpeed = 250 + player.wanted * 32; car.speed = 120; car.ai = 'cop';
    }
    const footN = footCops.filter(c => c.faction === 'cop' && !c.dead).length;
    if (player.wanted >= 2 && police.footCd <= 0 && footN < player.wanted + 1) {
      police.footCd = rnd(3.5, 6) / (flags.policeBrutal ? 1.5 : 1);
      const sp = randomRoadSpot(320, 720); const c = spawnFootCop(sp.x, sp.y, { faction: 'cop', type: 'cop', gun: player.wanted >= 3 && Math.random() < 0.45 ? 'pump' : 'pistol' }); c.aggro = true;
    }
    if ((player.wanted >= 4 || flags.heliAlways) && !heli.active) activateHeli();
    // побег от копов
    let seen = false;
    for (const c of footCops) { if (!c.dead && c.faction === 'cop' && dist(c.x, c.y, player.x, player.y) < 620) { seen = true; break; } }
    if (!seen) for (const v of vehicles) { if (!v.dead && v.ai === 'cop' && dist(v.x, v.y, player.x, player.y) < 640) { seen = true; break; } }
    if (seen) { player.escapeTimer = 0; police.searchT = 0; }
    else {
      player.escapeTimer += dt; police.searchT += dt;
      if (player.escapeTimer > 5.5) {
        player.heat = Math.max(0, player.heat - dt * 0.17);
        const w = player.heat >= 4.7 ? 5 : player.heat >= 3.5 ? 4 : player.heat >= 2.4 ? 3 : player.heat >= 1.4 ? 2 : player.heat >= 0.55 ? 1 : 0;
        if (w < player.wanted) { player.wanted = w; bus.emit('wantedChanged', w); if (w === 0) { toast('Розыск снят. Красавчик!', COLORS.green); player.escapeTimer = 0; } }
      }
    }
    if (flags.sirenOff) setSiren(false, 0); else setSiren(true, clamp(player.wanted / 5, 0.3, 1));
  } else {
    setSiren(false, 0); police.spawnCd = 0.8; police.footCd = 2.5;
    if (!flags.heliAlways) heli.active = false;
    else if (!heli.active) activateHeli();
  }
}
export function updateHeli(dt) {
  if (!heli.active) return;
  heli.rotor += dt * 26; heli.angle = Math.atan2(player.y - heli.y, player.x - heli.x);
  const tx = player.x - Math.cos(heli.angle) * 130, ty = player.y - Math.sin(heli.angle) * 130;
  heli.x += (tx - heli.x) * Math.min(1, dt * 1.1) + Math.cos(heli.angle + Math.PI / 2) * dt * 60;
  heli.y += (ty - heli.y) * Math.min(1, dt * 1.1) + Math.sin(heli.angle + Math.PI / 2) * dt * 60;
  const d = dist(heli.x, heli.y, player.x, player.y);
  if (flags.heliShoots || player.wanted >= 5 || flags.heliAlways) {
    heli.shootCd -= dt;
    if (heli.shootCd <= 0 && d < 640) {
      heli.shootCd = 0.2;
      const a = Math.atan2(player.y + rnd(-70, 70) - heli.y, player.x + rnd(-70, 70) - heli.x);
      spawnBullet(heli.x + Math.cos(a) * 26, heli.y + Math.sin(a) * 26, a, 8, { owner: 'enemy', speed: 1150, life: 0.72, color: '#ff4863' });
    }
  }
  if (d < 320) { timers.heliBlind = Math.max(timers.heliBlind || 0, 0.12); if (heli.blindT <= 0) { heli.blindT = 1.2; playSfx('heli'); } }
  heli.blindT = Math.max(0, heli.blindT - dt);
}
export function updateFootCops(dt) {
  const px = player.x, py = player.y;
  for (let i = footCops.length - 1; i >= 0; i--) {
    const c = footCops[i];
    if (c.dead) { c.deadT += dt; if (c.deadT > 28 && c.faction !== 'boss') footCops.splice(i, 1); continue; }
    c.hitT = Math.max(0, c.hitT - dt); c.stunT = Math.max(0, c.stunT - dt);
    if (c.life) { c.life -= dt; if (c.life <= 0) { footCops.splice(i, 1); continue; } }
    c.chatT -= dt; if (c.chatT <= 0) { c.chatT = rnd(6, 15); if (dist(c.x, c.y, px, py) < 460 && flags.npcReactions) { const lines = c.ally ? ['За 42!', 'Прикрой, братуха!', 'Сюда-а-а!'] : c.faction === 'army' ? ['Куда прёрёшь? Тут ВЧ 42042!', 'Стой! Стрелять буду!', 'Смирно!'] : c.faction === 'cop' ? ['Стоять! Полиция!', 'Руки за голову!', 'НАРЯД 42!'] : c.faction === 'gang' ? ['Сюда-а-а!', 'Это наша тема!', 'Чиназес!'] : c.faction === 'arena' ? ['На арене! На арене!', 'SLAY 42!'] : ['42 — ЭТО БАЗА', 'Ты чё, ботик?', 'Окак…']; bubble(c.x, c.y, pick(lines), c.ally ? 'gold' : 'red', 2, 36); } }
    if (c.stunT > 0) { c.walkPhase += dt * 2; if (Math.random() < dt * 6) spawnParticle(c.x + rnd(-10, 10), c.y + rnd(-10, 10), rnd(-30, 30), rnd(-40, -10), 0.25, '#19e6ff', 3, { glow: true }); continue; }
    // определение вражды
    if (c.faction === 'army' && !c.aggro) { if ((player.activeMissionId || (player.activeMission && player.activeMission.id)) === 'm4' || (player.activeMissionId || (player.activeMission && player.activeMission.id)) === 'm7' || dist(px, py, 14400, 9000) < 540 || player.wanted >= 4) c.aggro = true; }
    if (c.faction === 'arena' && !c.aggro) { if ((player.activeMissionId || (player.activeMission && player.activeMission.id)) === 'm3' || dist(px, py, 7200, 9000) < 580) c.aggro = true; }
    if (c.faction === 'cop' && player.wanted <= 0 && !c.boss) c.aggro = false;

    let tx = px, ty = py, hostileToTarget = isHostileToPlayer(c);
    if (c.ally) {
      // союзник идёт за игроком и стреляет по врагам
      let best = null, bd = 520;
      for (const o of footCops) { if (o === c || o.dead || !isHostileToPlayer(o)) continue; const d = dist(c.x, c.y, o.x, o.y); if (d < bd) { bd = d; best = o; } }
      if (best) { tx = best.x; ty = best.y; c.shootT = 0.2; }
      else { const d = dist(c.x, c.y, px, py); if (d > 160) { const a = Math.atan2(py - c.y, px - c.x) + (i % 2 ? 0.4 : -0.4); tx = px + Math.cos(a) * 150; ty = py + Math.sin(a) * 150; } else { tx = c.x; ty = c.y; } }
    } else if (!hostileToTarget) {
      // нейтральный: патрулирует около поста
      const d = dist(c.x, c.y, c.postX, c.postY);
      if (d > 40) { tx = c.postX; ty = c.postY; } else if (Math.random() < dt * 0.4) { c.postX = clamp(c.x + rnd(-90, 90), 100, WORLD_W - 100); c.postY = clamp(c.y + rnd(-90, 90), 100, WORLD_H - 100); }
      else { tx = c.x; ty = c.y; }
      c.walkPhase += dt * 3;
    }
    if (tx !== c.x || ty !== c.y) {
      const dx = tx - c.x, dy = ty - c.y, d = Math.hypot(dx, dy);
      const isFriendly = c.ally;
      const pref = c.faction === 'cop' ? 150 : c.faction === 'boss' ? (c.boss === 'terminator' ? 220 : 170) : c.ally ? 0 : ['bat', 'katana', 'knife'].includes(c.gun) ? 30 : 120;
      const wantsMove = isFriendly ? d > 26 : (hostileToTarget ? d > pref : d > 30);
      if (wantsMove) {
        const sp = (c.speed || 118) * (c.ally ? 1.1 : 1) * (flags.panicAll && c.faction === 'cop' ? 1 : 1);
        const a = Math.atan2(dy, dx); c.angle = a; c.x += Math.cos(a) * sp * dt; c.y += Math.sin(a) * sp * dt; c.walkPhase += dt * (sp / 9);
      } else if (hostileToTarget) { c.angle = Math.atan2(py - c.y, px - c.x); c.walkPhase += dt * 2; }
    }
    pushOutOfBuildings(c, 10 * c.scale); c.x = clamp(c.x, 60, WORLD_W - 60); c.y = clamp(c.y, 60, WORLD_H - 60);
    // стрельба / ближний бой
    const distP = dist(c.x, c.y, px, py);
    const gun = COP_GUNS[c.gun] || COP_GUNS.pistol;
    const canFight = c.ally || hostileToTarget;
    if (canFight) {
      c.shootCd -= dt;
      if (c.ally && !footCops.some(o => !o.dead && isHostileToPlayer(o) && dist(c.x, c.y, o.x, o.y) < 540)) c.shootCd = Math.max(c.shootCd, 0.15);
      else if (c.shootCd <= 0 && distP < gun[2] * (c.faction === 'cop' ? 1 : 1)) {
        const burst = c.gun === 'micro' || c.gun === 'ak47' || c.gun === 'm4' || c.gun === 'minigun' || c.gun === 'pump';
        c.burst = (c.burst || 0) + 1;
        c.shootCd = gun[1] * (burst && c.burst % (c.gun === 'pump' ? 1 : 4) !== 0 ? 1 : (c.gun === 'micro' ? 1.5 : 1.1)) * (c.boss ? 0.75 : 1);
        if (gun[2] < 70) {
          if (distP < 42 * c.scale + 12) { if (c.ally) { let b = null, bd = 60; for (const o of footCops) if (isHostileToPlayer(o) && dist(c.x, c.y, o.x, o.y) < bd) { bd = dist(c.x, c.y, o.x, o.y); b = o; } if (b) damageFootCop(b, gun[0] * (flags.armyElite ? 2 : 1), 'ally'); } else { damagePlayer(gun[0], 0, 'melee'); playSfx('punch'); } }
        } else {
          const jitter = c.ally ? 0.05 : (c.boss ? 0.06 : rnd(0.08, 0.17));
          let a = c.ally ? Math.atan2(ty - c.y, tx - c.x) : Math.atan2(py - c.y, px - c.x);
          a += rnd(-jitter, jitter);
          if (c.ally) { const tgt = footCops.find(o => !o.dead && isHostileToPlayer(o) && dist(c.x, c.y, o.x, o.y) < 540); if (tgt) a = Math.atan2(tgt.y - c.y, tgt.x - c.x) + rnd(-0.08, 0.08); else continue; }
          const dmg = gun[0] * (c.boss === 'terminator' ? 1.2 : 1) * (c.ally ? (flags.armyElite ? 1.6 : 1) : 1);
          spawnBullet(c.x + Math.cos(a) * 24, c.y + Math.sin(a) * 24, a, dmg, { owner: c.ally ? 'ally' : 'enemy', speed: c.ally ? 1400 : 1050, life: 0.72, color: c.ally ? '#ffd83d' : '#ff4863' });
          if (Math.random() < 0.4) playSfx(c.ally ? 'shoot_gun' : 'shoot_enemy');
          for (let k = 0; k < 2; k++) spawnParticle(c.x + Math.cos(a) * 28, c.y + Math.sin(a) * 28, Math.cos(a) * rnd(40, 120) + rnd(-30, 30), Math.sin(a) * rnd(40, 120) + rnd(-30, 30), 0.12, '#ffd166', 4, { glow: true });
        }
      }
      if (c.boss === 'terminator') {
        c.summonCd -= dt;
        if (c.summonCd <= 0) { c.summonCd = 7.5; bubble(c.x, c.y, 'Ко мне, братухи! 42!', 'red', 2, 60); for (let k = 0; k < 2; k++) { const nc = spawnFootCop(clamp(c.x + rnd(-90, 90), 100, WORLD_W - 100), clamp(c.y + rnd(-90, 90), 100, WORLD_H - 100), { type: 'soldier', faction: 'army', gun: 'ak47', aggro: true }); nc.hp = nc.maxHp = 130; } }
        if (c.grenadeCd > 0) { c.grenadeCd -= dt; if (c.grenadeCd <= 0 && distP < 480) { c.grenadeCd = rnd(3.5, 5.5); spawnProjectile('grenade', c.x, c.y, Math.atan2(py - c.y, px - c.x) + rnd(-0.1, 0.1), 0.9, { owner: 'enemy', dmg: 80 }); bubble(c.x, c.y, 'Граната с сюрпризом!', 'red', 1.6, 50); } }
      }
    }
  }
}
export function pruneVehicles() {
  const px = player.x, py = player.y;
  for (let i = vehicles.length - 1; i >= 0; i--) {
    const v = vehicles[i];
    if (v.dead || v.removed) continue;
    if (v === player.vehicle) continue;
    if (v.ai === 'parked' && v.baseSpeed === 0) continue; // player-parked vehicles
    const d = Math.hypot(v.x - px, v.y - py);
    if (d > 4200) { vehicles.splice(i, 1); }
  }
}
export function spawnBaseGuards() {
  const spots = [[13820, 8720], [14960, 8720], [13820, 9300], [14980, 9320], [14400, 9790], [13400, 8450], [13400, 9550], [14400, 8250]];
  spots.forEach((s, i) => { const c = spawnFootCop(s[0], s[1], { type: 'soldier', faction: 'army', gun: i % 3 === 0 ? 'pump' : i % 4 === 0 ? 'm4' : 'ak47', aggro: false }); c.postX = s[0]; c.postY = s[1]; });
  const arena = [[7060, 9260], [7350, 9320], [7440, 9040]];
  arena.forEach((s, i) => { const c = spawnFootCop(s[0], s[1], { type: 'gladiator', aggro: false, gun: i === 0 ? 'katana' : i === 1 ? 'pump' : 'bat' }); c.postX = s[0]; c.postY = s[1]; });
  // военная техника на базе и полигоне (можно угнать!)
  [['btr', 13950, 9180, 0.4], ['uaz', 14650, 8680, -0.5], ['tank', 14150, 12450, 0.5], ['uaz', 14700, 12780, -0.35], ['uaz', 6950, 8800, 0.2]].forEach(([type, x, y, a]) => { const v = makeVehicle(type, x, y, { ai: 'parked', baseSpeed: 0, angle: a }); v.painted = true; });
}
export function updateArmy(dt) {
  if (!flags.armyActive) { if (army.length) army.length = 0; return; }
  if (army.length !== 42) {
    army.length = 0;
    for (let i = 0; i < 42; i++) {
      const ring = Math.floor(i / 7), slot = i % 7, ang = slot / 7 * TAU + ring * 0.42;
      const r = flags.armyTight ? 70 + ring * 34 : 86 + ring * 46;
      army.push({ id: i, x: player.x + Math.cos(ang) * r, y: player.y + Math.sin(ang) * r, angle: ang + Math.PI, phase: rnd(0, 6), walkPhase: rnd(0, 6), shootCd: rnd(0.2, 1.3), slot, ring, chatT: rnd(3, 14) });
    }
  }
  const speed = flags.armyFast ? 250 : 155;
  let enemiesAlive = 0;
  for (const a of army) {
    const ring = a.ring, slot = a.slot; const baseAng = player.angle + Math.PI + (slot - 3) * 0.17 + (ring % 2 ? 0.08 : -0.08);
    const gap = flags.armyTight ? 34 : 46; const tx = player.x + Math.cos(baseAng) * (62 + ring * gap), ty = player.y + Math.sin(baseAng) * (62 + ring * gap);
    const dx = tx - a.x, dy = ty - a.y, d = Math.hypot(dx, dy);
    if (d > 16) { const aN = Math.atan2(dy, dx); a.angle = aN; const sp = Math.min(speed, d * 4.5); a.x += Math.cos(aN) * sp * dt; a.y += Math.sin(aN) * sp * dt; a.walkPhase += dt * (sp / 8); }
    else { a.angle = player.angle; a.walkPhase += dt * 2.2; }
    pushOutOfBuildings(a, 8); a.x = clamp(a.x, 60, WORLD_W - 60); a.y = clamp(a.y, 60, WORLD_H - 60);
    a.chatT -= dt; if (a.chatT <= 0) { a.chatT = rnd(4, 11); if (flags.armyChant && dist(a.x, a.y, player.x, player.y) < 760 && Math.random() < 0.55) bubble(a.x, a.y, pick(['42!', 'РАЗ-ДВА!', 'СЛУЖУ 42!', 'БРАТУХИ, ВПЕРЁД!', 'ЗА ПАДЖЕРИК!', 'ОКАК!']), 'gold', 1.8, 34); }
    if (flags.armyAttack) {
      a.shootCd -= dt; if (a.shootCd > 0) continue;
      let best = null, bd = 480;
      for (const c of footCops) { if (c.dead || !isHostileToPlayer(c)) continue; const dd = dist(a.x, a.y, c.x, c.y); if (dd < bd) { bd = dd; best = c; } }
      let bestV = null, bvd = 420;
      for (const v of vehicles) { if (v.dead || v.removed || v.ally) continue; if (v.ai !== 'cop' && !v.convoy && !v.isBoss) continue; if (v.ai === 'convoy' && v.disabled) continue; const dd = dist(a.x, a.y, v.x, v.y); if (dd < bvd) { bvd = dd; bestV = v; } }
      if (best || bestV) {
        a.shootCd = rnd(0.18, 0.34) / (flags.armyElite ? 1.8 : 1);
        const tgt = best && (!bestV || bd < bvd) ? best : bestV; const ang = Math.atan2(tgt.y - a.y, tgt.x - a.x) + rnd(-0.1, 0.1);
        spawnBullet(a.x + Math.cos(ang) * 22, a.y + Math.sin(ang) * 22, ang, (best ? 22 : 26) * (flags.armyElite ? 2 : 1), { owner: 'army42', speed: 1350, life: 0.5, color: flags.armyGold ? '#ffd83d' : '#43e08a' });
        if (Math.random() < 0.5) playSfx('shoot_gun');
        burst(a.x + Math.cos(ang) * 24, a.y + Math.sin(ang) * 24, 2, flags.armyGold ? '#ffd83d' : '#43e08a', 120, 0.12, 4, { glow: true });
      } else a.shootCd = 0.2;
    }
  }
}
export function toggleArmy(force) {
  const on = force === undefined ? !flags.armyActive : !!force;
  if (on === flags.armyActive) { if (on && army.length === 0) updateArmy(0); return on; }
  flags.armyActive = on;
  if (on) {
    army.length = 0; updateArmy(0);
    toast('🪖 АРМИЯ 42 ПРИЗВАНА! 42 БРАТУХИ В СТРОЮ!', COLORS.gold);
    bubble(player.x, player.y, 'СКАН 42! РАЗ-ДВА, ЛЕВОЙ!', 'gold', 2.8, 60); playSfx('chant');
    for (let i = 0; i < 10; i++) burst(player.x + rnd(-150, 150), player.y + rnd(-150, 150), 5, ['#ffd83d', '#43e08a', '#ff2e88'], 200, 0.8, 5, { glow: true });
  } else { army.length = 0; toast('Армия 42 распущена. Отдыхайте, братухи.', COLORS.amber); }
  return on;
}
export function airstrike(x = player.x, y = player.y) {
  if (timers.airstrikeCd > 0 && !flags.airstrikeFast) { toast(`✈️ Авиаудар перезаряжается: ${timers.airstrikeCd.toFixed(1)} с`, COLORS.amber); return false; }
  timers.airstrikeCd = flags.airstrikeFast ? 2 : 24; stats.airstrikes++;
  const ang = player.aimAngle ?? player.angle;
  for (let i = 0; i < 6; i++) {
    const a = ang + rnd(-0.55, 0.55), r = rnd(40, 320);
    airstrikes.push({ x: clamp(x + Math.cos(a) * r, 80, WORLD_W - 80), y: clamp(y + Math.sin(a) * r, 80, WORLD_H - 80), delay: 0.55 + i * 0.18, radius: rnd(115, 165), dmg: 230, t: 0, exploded: false, seed: Math.random() * 100 });
  }
  toast('✈️ АВИАУДАР! СЮДА-А-А! (N)', COLORS.orange); bubble(player.x, player.y, 'Сюда-а-а!', 'red', 1.8, 52); playSfx('jet'); return true;
}
export function updateAirstrikes(dt) {
  for (let i = airstrikes.length - 1; i >= 0; i--) {
    const s = airstrikes[i]; s.t += dt;
    if (!s.exploded) {
      s.delay -= dt;
      if (s.delay <= 0) {
        s.exploded = true; explode(s.x, s.y, s.radius, s.dmg, 'ally', { color: '#ff8a3d', silentBuildings: false });
        addFire(s.x + rnd(-30, 30), s.y + rnd(-30, 30), 46, 3.5);
        if (Math.abs(s.x - player.x) < s.radius * 0.8 && Math.abs(s.y - player.y) < s.radius * 0.8) damagePlayer(15, 0, 'airstrike');
      }
    } else if (s.t > s.delay + 1.8) airstrikes.splice(i, 1);
    else if (s.t > s.delay + 0.6) airstrikes.splice(i, 1);
  }
}
export function callReinforcements() {
  if (timers.reinforceCd > 0 && !flags.reinforceFast) { toast(`🪖 Подкрепление перезаряжается: ${timers.reinforceCd.toFixed(1)} с`, COLORS.amber); return false; }
  timers.reinforceCd = flags.reinforceFast ? 3 : 28; stats.reinforcements++;
  for (let i = 0; i < 4; i++) { const a = rnd(0, TAU), r = rnd(70, 150); const c = spawnFootCop(clamp(player.x + Math.cos(a) * r, 80, WORLD_W - 80), clamp(player.y + Math.sin(a) * r, 80, WORLD_H - 80), { ally: true, life: 110 }); c.ally = true; c.faction = 'ally'; c.type = 'soldier'; c.gun = pick(['ak47', 'm4']); c.hp = c.maxHp = 140; bubble(c.x, c.y, pick(['Братуха на связи!', 'За 42!', 'Прикрой, родной!']), 'gold', 2, 40); }
  const p = findFreeSpotNear(player.x, player.y, 130, 200); const v = makeVehicle('uaz', p.x, p.y, { ai: 'parked', angle: player.angle, hp: 460 }); v.ally = true; v.life = 110; v.color = '#5f8f5f'; v.shotCd = 1;
  toast('🪖 ПОДКРЕПЛЕНИЕ 42 ПРИБЫЛО! УАЗ С ПУЛЕМЁТОМ ЖДЁТ.', COLORS.gold); bubble(player.x, player.y, 'Свои на связи!', 'gold', 2.2, 50); playSfx('chant');
  return true;
}

/* ============================================================
   ЛАЗЕРЫ, СПОСОБНОСТИ, ГОНКИ, BEAT DRIVE, ОБНОВЛЕНИЕ МИРА
   ============================================================ */
export function updateLaserBeamLogic(dt) {
  if (!player.laserActive || player.vehicle) { player.laserHit = null; setLaserLoop(false); return; }
  setLaserLoop(true);
  player.laserCd = Math.max(0, (player.laserCd || 0) - dt);
  const a = player.aimAngle ?? player.angle; const px = player.x, py = player.y;
  let best = null, bd = 560, kind = '';
  for (const c of footCops) { if (c.dead || !isHostileToPlayer(c)) continue; const d = dist(px, py, c.x, c.y); if (d > bd) continue; const da = Math.abs(angleDiff(a, Math.atan2(c.y - py, c.x - px))); if (da < 0.26) { bd = d; best = c; kind = 'foot'; } }
  for (const v of vehicles) { if (v.dead || v.removed || v === player.vehicle) continue; if (!(v.ai === 'cop' || v.convoy || v.isBoss || v.type === 'limo')) continue; const d = dist(px, py, v.x, v.y); if (d > bd) continue; const da = Math.abs(angleDiff(a, Math.atan2(v.y - py, v.x - px))); if (da < 0.3) { bd = d; best = v; kind = 'veh'; } }
  player.laserHit = best; if (!best) { if (Math.random() < dt * 3) player.laserHit = { x: px + Math.cos(a) * 520, y: py + Math.sin(a) * 520, laserWall: true }; return; }
  if (player.laserCd <= 0) {
    player.laserCd = 0.055;
    const dmg = 26 * (flags.wavePower ? 1.6 : 1) * (flags.laserWide ? 1.3 : 1);
    if (kind === 'foot') damageFootCop(best, dmg, 'player'); else { damageVehicle(best, dmg * 1.25, 'player'); if (best.ai === 'cop' || best.convoy) { /* ok */ } }
    if (best.burning === undefined && kind === 'foot') { /* noop */ }
    burst(best.x + rnd(-8, 8), best.y + rnd(-8, 8), 3, flags.laserBlue ? ['#3a8dff', '#19e6ff', '#fff7ff'] : ['#ff2e88', '#ff4863', '#ffd83d'], 150, 0.22, 5, { glow: true });
    if (best.hp <= 0 && kind === 'veh') { explode(best.x, best.y, 90, 60, 'player'); }
  }
}
export function updateLasers(dt) { updateLaserBeamLogic(dt); }
export function toggleLaser() {
  player.laserActive = !player.laserActive; player.laserCd = 0;
  setLaserLoop(player.laserActive && !player.vehicle);
  toast(player.laserActive ? (flags.laserBlue ? '🔵 СИНИЕ ЛАЗЕРЫ: ВКЛ' : '🔴 ЛАЗЕРЫ ИЗ ГЛАЗ: ВКЛ') : 'Лазеры выключены', player.laserActive ? COLORS.magenta : COLORS.amber);
  if (player.laserActive) { bubble(player.x, player.y, 'ЛАЗЕРЫ! ОКАК!', 'red', 1.8, 42); playSfx('laser'); }
  return player.laserActive;
}
export function toggleFly() {
  if (player.dead) return false;
  if (!player.flying) {
    if (player.vehicle) { const v = player.vehicle; v.ai = 'parked'; v.baseSpeed = 0; v.speed = 0; player.vehicle = null; setEngine(false, 0, false); }
    player.flying = true; player.z = Math.max(player.z, 36); player.vz = 0; player.jumpsLeft = 2;
    toast('🕊 ПОЛЁТ: WASD — движение, Space — вверх, C — вниз, Shift — сверхзвук', COLORS.cyan); bubble(player.x, player.y, 'Я ЛЕЧУ-У-У!', 'cyan', 2, 60); playSfx('fly');
  } else {
    player.flying = false; player.boosting = false; player.z = 0; player.vz = 0;
    toast('Полёт выключен', COLORS.amber); playSfx('land');
  }
  return player.flying;
}
export function toggleBulletTime() {
  if (timers.btTimer > 0 && !flags.btFree) { timers.btTimer = 0; bus.emit('bt', false); toast('Bullet Time выключен', COLORS.amber); return false; }
  if (timers.btCd > 0 && !flags.btFree) { toast(`⏱ Bullet Time перезаряжается: ${timers.btCd.toFixed(1)} с`, COLORS.amber); return false; }
  timers.btTimer = flags.btLong ? 10 : 6; timers.btCd = flags.btFree ? 0 : 3; bus.emit('bt', true);
  toast('⏱ BULLET TIME!', COLORS.magenta); bubble(player.x, player.y, 'ВРЕМЯ — ЭТО ВОРК…', 'magenta', 2, 52); playSfx('bt'); return true;
}
export function radialWave() {
  if (timers.waveCd > 0 && !flags.waveFast) { toast(`🌊 Волна перезаряжается: ${timers.waveCd.toFixed(1)} с`, COLORS.amber); return false; }
  timers.waveCd = flags.waveFast ? 0.35 : 4; player.waveAnim = 1;
  const R = 320, dmg = (flags.wavePower ? 220 : 110);
  addShock(player.x, player.y, R, COLORS.cyan, 0.55, 9); addShock(player.x, player.y, R * 0.66, COLORS.magenta, 0.4, 4);
  camera.shake = Math.max(camera.shake, 12); playSfx('wave');
  for (const c of footCops) { if (c.dead || !isHostileToPlayer(c)) continue; const d = dist(player.x, player.y, c.x, c.y); if (d < R) { const a = Math.atan2(c.y - player.y, c.x - player.x); c.x = clamp(c.x + Math.cos(a) * 70, 80, WORLD_W - 80); c.y = clamp(c.y + Math.sin(a) * 70, 80, WORLD_H - 80); c.stunT = Math.max(c.stunT, 1.1); damageFootCop(c, dmg * (1 - d / R * 0.5), 'player'); } }
  for (const v of vehicles) { if (v.dead || v.removed || v === player.vehicle) continue; const d = dist(player.x, player.y, v.x, v.y); if (d < R + 30) { const a = Math.atan2(v.y - player.y, v.x - player.x); v.speed += 80; v.angle += Math.sin(a - v.angle) * 0.4; damageVehicle(v, dmg * 0.55 * (1 - d / (R + 30) * 0.5), 'player'); } }
  for (const p of peds) { if (p.dead) continue; const d = dist(player.x, player.y, p.x, p.y); if (d < R * 0.7) { p.panic = 5; p.panicX = p.x + (p.x - player.x) * 1.5; p.panicY = p.y + (p.y - player.y) * 1.5; } }
  for (const b of buildingsNearCell(player.x, player.y)) { if (b.destructible && !b.destroyed && Math.hypot(b.x - player.x, b.y - player.y) < R * 0.6) damageBuilding(b, 45); }
  bus.emit('wave'); return true;
}
export function pajeroShout() {
  bubble(player.x, player.y, flags.censor ? pick(PAJERO_LINES_C) : pick(PAJERO_LINES), 'gold', 2.4, 46); playSfx('horn');
}
export function honkHorn() {
  if (player.vehicle) {
    const v = player.vehicle; if (v.type === 'pajero' || v.convoy || v.type === 'uaz' || v.type === 'btr') pajeroShout();
    else { playSfx('horn'); bubble(v.x, v.y, pick(['Бип-бип!', 'Дорогу — я спешу!', 'Сигналь, братуха!']), '', 1.6, 34); }
    panicNearby(v.x, v.y, 180);
  } else { playSfx('horn'); bubble(player.x, player.y, pick(['Эй, слышь!', 'Сюда-а-а!', '42!', 'Сигнал — это база!']), 'cyan', 1.6, 40); panicNearby(player.x, player.y, 140); }
}
export function doEmote() { player.emoteT = 2.3; player.emoteType = rint(0, 5); playSfx('emote'); bubble(player.x, player.y, pick(TIKTOK), 'cyan', 2.2, 46); }
export function lootConvoy(v) {
  if (!v || !v.convoy || v.looted || !v.disabled) return false;
  v.looted = true; stats.convoyLooted++; addMoney(1500, true); giveWeapon('golda', false); player.mag.golda = (player.mag.golda || 0) + 5; addHeat(0.9);
  burst(v.x, v.y, 36, ['#ffd83d', '#ffec8a', '#59e391'], 340, 1, 7, { glow: true }); playSfx('golda'); playSfx('pickup');
  toast('🏆 КОНВОЙ ОГРАБЛЕН: +$1500 и ГОЛДА ×5!', COLORS.gold); bubble(v.x, v.y, pick(GOLDA_TAUNTS), 'gold', 2.4, 46);
  bus.emit('convoyLooted', v); return true;
}

/* ============================================================
   ГОНКИ NEON SPRINT
   ============================================================ */
export function startRace(trackId = 'bay') {
  if (session.race) stopRace(true);
  const tr = TRACKS.find(t => t.id === trackId) || TRACKS[0];
  if (player.money < 500) { toast('Нужно $500 на ставку заезда!', COLORS.red); return false; }
  player.money -= 500;
  if (!player.vehicle) {
    const p = { x: tr.pts[0][0] + 46, y: tr.pts[0][1] + 110 }; const v = makeVehicle('sport', p.x, p.y, { ai: 'parked', angle: Math.atan2(tr.pts[1][1] - tr.pts[0][1], tr.pts[1][0] - tr.pts[0][0]) }); v.ai = 'player'; player.vehicle = v; player.flying = false;
  } else { const v = player.vehicle; v.x = tr.pts[0][0] + 40; v.y = tr.pts[0][1] + 70; v.speed = 0; v.angle = Math.atan2(tr.pts[1][1] - tr.pts[0][1], tr.pts[1][0] - tr.pts[0][0]); player.x = v.x; player.y = v.y; }
  const pts = tr.pts.map(p => ({ x: p[0], y: p[1] })); const startAngle = Math.atan2(pts[1].y - pts[0].y, pts[1].x - pts[0].x);
  const rivals = [];
  const names = ['Пятёрка', 'Олег', 'Терминатор-42'];
  for (let i = 0; i < 3; i++) {
    const perp = startAngle + Math.PI / 2; const off = (i - 1) * 62; const back = 70 + (i === 1 ? 0 : 26);
    const v = makeVehicle(i === 1 ? 'pajero' : 'sport', pts[0].x + Math.cos(perp) * off - Math.cos(startAngle) * back, pts[0].y + Math.sin(perp) * off - Math.sin(startAngle) * back, { ai: 'rival', angle: startAngle, color: i === 0 ? '#19e6ff' : i === 1 ? '#ffd83d' : '#ff2e88' });
    v.rival = true; v.raceId = raceSeq++; v.waypoints = pts; v.wpIdx = 1; v.baseSpeed = 360 + i * 18; v.maxSpd = 520 + i * 15; v.driverName = names[i]; v.finished = false; v.speed = 0; rivals.push(v);
  }
  session.race = { track: tr, pts, next: 1, startT: game.time, rivals, rivalsFinished: 0, finished: false, best: records.race[tr.id] };
  toast(`🏁 ${tr.name}: старт! Ставка $500. Чекпоинт 1/${pts.length - 1}`, COLORS.cyan); playSfx('blip'); bus.emit('raceStarted', tr.id); return true;
}
export function stopRace(quiet = false) {
  if (!session.race) return;
  for (const v of session.race.rivals) { v.removed = true; }
  session.race = null; for (let i = vehicles.length - 1; i >= 0; i--) if (vehicles[i].removed) vehicles.splice(i, 1);
  if (!quiet) { toast('Гонка остановлена', COLORS.amber); bus.emit('raceStopped'); }
}
export function updateRival(v, dt) {
  const race = session.race;
  if (!race || v.finished) { v.speed = lerp(v.speed, 0, dt * 3); if (v.speed > 1) moveVehicleRaw(v, dt); return; }
  const pts = v.waypoints; if (!pts || !pts.length) return;
  const last = pts.length - 1; if (v.wpIdx > last) v.wpIdx = last;
  const wp = pts[v.wpIdx]; const d = dist(v.x, v.y, wp.x, wp.y);
  if (d < 140) { if (v.wpIdx >= last) { v.finished = true; v.finishTime = game.time - race.startT; race.rivalsFinished = (race.rivalsFinished || 0) + 1; v.speed = 0; bubble(v.x, v.y, pick(['Я первый!', 'Паджерик всех сделал!', '42 — СКОРОСТЬ!']), 'gold', 2.2, 40); playSfx('blip'); return; } v.wpIdx++; }
  const da = steerVehicleTo(v, wp.x, wp.y, dt, 2.9);
  const target = v.baseSpeed * (Math.abs(da) > 0.8 ? 0.45 : 1);
  v.speed = lerp(v.speed, target, dt * 1.8);
  if (vehicleBlockedAhead(v, 82)) v.speed *= 1 - dt * 3;
  v.x += Math.cos(v.angle) * v.speed * dt; v.y += Math.sin(v.angle) * v.speed * dt;
  if (buildingCollision(v.x, v.y, 14)) { v.x = pts[Math.max(0, v.wpIdx - 1)].x + rnd(-40, 40); v.y = pts[Math.max(0, v.wpIdx - 1)].y + rnd(-40, 40); v.angle = Math.atan2(wp.y - v.y, wp.x - v.x); }
  v.wheelSpin = (v.wheelSpin || 0) + v.speed * dt / 14;
}
export function updateRace(dt) {
  const r = session.race; if (!r) return;
  r.next = r.next || 1;
  if (!player.vehicle) { r.offT = (r.offT || 0) + dt; if (r.offT > 5) { toast('Ты бросил тачку! Гонка отменена.', COLORS.red); stopRace(true); } return; }
  r.offT = 0;
  const wp = r.pts[r.next]; if (!wp) return;
  if (dist(player.x, player.y, wp.x, wp.y) < 165) {
    r.next++; playSfx('checkpoint'); addMoney(40, true);
    if (r.next >= r.pts.length) finishRace(true);
    else { toast(`🏁 Чекпоинт ${r.next - 1}/${r.pts.length - 1}! +$40`, COLORS.cyan); }
  }
}
export function finishRace(reachedEnd = true) {
  const r = session.race; if (!r) return;
  const time = game.time - r.startT; const tr = r.track; const place = 1 + (r.rivalsFinished || 0); const prize = place === 1 ? 1250 : 300;
  if (reachedEnd) {
    addMoney(prize, true); stats.racesWon += place === 1 ? 1 : 0;
    const prev = records.race[tr.id]; if (place === 1 && (prev === undefined || time < prev)) records.race[tr.id] = Math.round(time * 100) / 100;
    saveRecords();
    toast(place === 1 ? `🏆 ПОБЕДА В ${tr.name}! +$${prize}, время ${time.toFixed(1)} с` : `🏁 Финиш: ${place}-е место. +$${prize}`, place === 1 ? COLORS.gold : COLORS.cyan);
    bubble(player.x, player.y, place === 1 ? 'ПЯТЁРКА ОДОБРЯЕТ! SLAY 42!' : 'В следующий раз порвём!', 'gold', 2.8, 52);
  }
  bus.emit('raceFinished', { track: tr.id, place, time, prize });
  stopRace(true);
}

/* ============================================================
   BEAT DRIVE
   ============================================================ */
export function judgeBeat() {
  if (!flags.beatOn) return false;
  const ph = beat.phase || 0; const near = Math.min(ph, 1 - ph);
  const win = flags.beatAssist ? 0.3 : 0.17;
  if (near <= win) {
    beat.combo++; beat.lastHit = game.time; beat.flash = 1; stats.beatPerfect++;
    beat.mult = Math.round((1 + Math.min(20, beat.combo) * 0.1) * 10) / 10;
    if (beat.combo === 4 || beat.combo === 8 || beat.combo === 12 || beat.combo === 16) { bubble(player.x, player.y, `В ТАКТ! ×${beat.mult}`, 'magenta', 1.5, 46); }
    if (beat.combo > 0 && beat.combo % 5 === 0) addMoney(25, true);
    bus.emit('beatHit', beat); return true;
  }
  if (!flags.beatKeep) { beat.combo = 0; beat.mult = 1; }
  return false;
}
export function updateBeat(dt) {
  beat.active = !!flags.beatOn && !!player.vehicle;
  beat.flash = Math.max(0, beat.flash - dt * 4);
  if (beat.active) {
    beat.phase = ((beat.phase || 0) + dt * 2) % 1;
    if (!flags.beatKeep && game.time - (beat.lastHit || -9) > 3.2 && beat.combo > 0) { beat.combo = 0; beat.mult = 1; }
  } else { beat.combo = 0; beat.mult = 1; beat.phase = 0; }
  const el = document.getElementById('beatHud'); if (el) { el.classList.toggle('show', beat.active); el.querySelectorAll('i').forEach((n, i) => { n.classList.toggle('on', beat.active && i <= Math.min(3, Math.floor((beat.combo || 0) / 2))); }); const b = document.getElementById('beatMult'); if (b) b.textContent = '×' + (beat.mult || 1); }
}

/* ============================================================
   ГЛАВНЫЙ АПДЕЙТ МИРА
   ============================================================ */
export function updateWorld(dt) {
  updateTraffic(dt);
  updatePeds(dt);
  updateCops(dt);
  updateHeli(dt);
  updateFootCops(dt);
  updatePickups(dt);
  updateConvoys(dt);
  updateArmy(dt);
  updateAirstrikes(dt);
  updateRace(dt);
  updateTurfs(dt);
  updateBeat(dt);
  updateBullets(dt);
  updateProjectiles(dt);
  updateFires(dt);
  updateParticles(dt);
  pruneVehicles();
}
function skyLanterns(dt) { /* sky lanterns removed */ }
export function expandRoute(pts) { return pts; }
