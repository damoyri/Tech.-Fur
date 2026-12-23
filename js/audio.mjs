// js/audio.js — процедурный WebAudio: оружие, моторы, сирены, радио 5 станций, эмбиент.
import { RADIO, settings, flags, bus, pick, clamp } from './state.js';

export const radio = { idx: 0, name: RADIO[0].name, ticker: RADIO[0].ticker, mode: RADIO[0].mode };
let ctx = null, master = null, noiseBuf = null, musicGain = null, sfxGain = null;
let engineOsc = null, engineOsc2 = null, engineGain = null, engineFilter = null;
let sirenOsc = null, sirenOsc2 = null, sirenGain = null, sirenOn = false, sirenT = 0, sirenPhase = 0;
let laserOsc = null, laserGain = null;
let nextNoteT = 0, stepIdx = 0, lastTicker = 0, started = false;
const lastPlay = new Map();

function now() { return ctx ? ctx.currentTime : 0; }
function mkGain(v = 0) { const g = ctx.createGain(); g.gain.value = v; return g; }
function mkOsc(type, freq) { const o = ctx.createOscillator(); o.type = type; o.frequency.value = freq; return o; }
function noiseBuffer() {
  const len = Math.floor(ctx.sampleRate * 1.2); const b = ctx.createBuffer(1, len, ctx.sampleRate); const d = b.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1; return b;
}
function env(g, t, a, peak, dur) { g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(Math.max(0.0002, peak), t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(a + 0.02, dur)); }

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume().catch(() => {}); return; }
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
  try {
    ctx = new AC(); master = mkGain(settings.muted ? 0 : settings.vol); sfxGain = mkGain(0.9); musicGain = mkGain(0.22);
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.knee.value = 18; comp.ratio.value = 5; comp.attack.value = 0.004; comp.release.value = 0.18;
    sfxGain.connect(master); musicGain.connect(master); master.connect(comp); comp.connect(ctx.destination);
    noiseBuf = noiseBuffer();
    // мотор
    engineFilter = ctx.createBiquadFilter(); engineFilter.type = 'lowpass'; engineFilter.frequency.value = 420; engineFilter.Q.value = 2;
    engineGain = mkGain(0); engineOsc = mkOsc('sawtooth', 55); engineOsc2 = mkOsc('square', 82);
    const e2g = mkGain(0.35); engineOsc.connect(engineFilter); engineOsc2.connect(e2g); e2g.connect(engineFilter); engineFilter.connect(engineGain); engineGain.connect(sfxGain);
    engineOsc.start(); engineOsc2.start();
    // сирена
    sirenGain = mkGain(0); sirenOsc = mkOsc('sawtooth', 640); sirenOsc2 = mkOsc('square', 960); const s2g = mkGain(0.25);
    const sf = ctx.createBiquadFilter(); sf.type = 'bandpass'; sf.frequency.value = 900; sf.Q.value = 1.5;
    sirenOsc.connect(sf); sirenOsc2.connect(s2g); s2g.connect(sf); sf.connect(sirenGain); sirenGain.connect(sfxGain); sirenOsc.start(); sirenOsc2.start();
    // лазер
    laserGain = mkGain(0); laserOsc = mkOsc('sawtooth', 140); const lf = ctx.createBiquadFilter(); lf.type = 'bandpass'; lf.frequency.value = 1100; lf.Q.value = 5; laserOsc.connect(lf); lf.connect(laserGain); laserGain.connect(sfxGain); laserOsc.start();
    nextNoteT = ctx.currentTime + 0.12; started = true; updateMasterGain();
    try { ctx.resume(); } catch (e) { /* ignore */ }
  } catch (e) { console.warn('audio init failed', e); ctx = null; }
}
export function updateMasterGain() { if (!master || !ctx) return; const v = settings.muted ? 0 : clamp(settings.vol, 0, 1); master.gain.setTargetAtTime(v, ctx.currentTime, 0.04); }
export function setEngine(on, intensity = 0, boost = false, type = 'sedan') {
  if (!engineGain) return;
  const t = now(); const heavy = type === 'tank' ? 0.62 : type === 'btr' || type === 'truck' ? 0.78 : 1;
  const gain = on && !flags.engineOff ? 0.035 + intensity * 0.075 : 0;
  engineGain.gain.setTargetAtTime(gain, t, 0.08);
  const f = (46 + intensity * 95 + (boost ? 42 : 0)) * heavy;
  engineOsc.frequency.setTargetAtTime(f, t, 0.07); engineOsc2.frequency.setTargetAtTime(f * 1.505, t, 0.07); engineFilter.frequency.setTargetAtTime(260 + intensity * 560 + (boost ? 300 : 0), t, 0.1);
}
export function setSiren(on, intensity = 0.6) {
  sirenOn = !!on && !flags.sirenOff; if (!sirenGain) return;
  sirenGain.gain.setTargetAtTime(sirenOn ? 0.018 + 0.022 * intensity : 0, now(), 0.12);
}
export function setLaserLoop(on) { if (!laserGain) return; laserGain.gain.setTargetAtTime(on && !flags.musicOff ? 0.035 : 0, now(), 0.04); }
export function setRain(on, level = 0.4) { /* эмбиент дождя встроен в tickAmbient при желании */ void on; void level; }

function tone(freq, dur, type = 'sine', gain = 0.15, slideTo = null, delay = 0, dest = null) {
  if (!ctx) return; const t = now() + delay; const o = mkOsc(type, freq); const g = mkGain(0.0001);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
  env(g, t, 0.006, gain, dur); o.connect(g); g.connect(dest || sfxGain); o.start(t); o.stop(t + dur + 0.05);
}
function noise(dur, gain = 0.2, filterType = 'lowpass', freq = 800, q = 0.8, slideTo = null, delay = 0, dest = null) {
  if (!ctx || !noiseBuf) return; const t = now() + delay; const src = ctx.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
  const f = ctx.createBiquadFilter(); f.type = filterType; f.frequency.setValueAtTime(freq, t); f.Q.value = q; if (slideTo) f.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t + dur);
  const g = mkGain(0.0001); env(g, t, 0.005, gain, dur); src.connect(f); f.connect(g); g.connect(dest || sfxGain); src.start(t, Math.random()); src.stop(t + dur + 0.05);
}

export function playSfx(type, vol = 1) {
  if (!ctx || !started) return;
  const t = now(); const prev = lastPlay.get(type) || -9; if (t - prev < 0.035 && type !== 'explosion') return; lastPlay.set(type, t);
  const p = vol;
  switch (type) {
    case 'shoot_gun': noise(0.09, 0.2 * p, 'bandpass', 1700, 1.2); tone(220, 0.08, 'square', 0.14 * p, 70); break;
    case 'shoot_shotgun': noise(0.22, 0.32 * p, 'lowpass', 2200, 0.7, 320); tone(130, 0.16, 'sawtooth', 0.18 * p, 42); break;
    case 'shoot_sniper': noise(0.3, 0.34 * p, 'bandpass', 2400, 0.8, 220); tone(160, 0.24, 'square', 0.2 * p, 38); break;
    case 'shoot_heavy': noise(0.16, 0.3 * p, 'lowpass', 1500, 1, 260); tone(110, 0.18, 'sawtooth', 0.22 * p, 40); break;
    case 'shoot_enemy': noise(0.07, 0.12 * p, 'bandpass', 1200, 1.4); tone(190, 0.06, 'square', 0.09 * p, 80); break;
    case 'cannon': noise(0.5, 0.42 * p, 'lowpass', 900, 0.8, 70); tone(90, 0.4, 'sawtooth', 0.32 * p, 28); break;
    case 'explosion': noise(0.75, 0.48 * p, 'lowpass', 1100, 0.7, 55); tone(85, 0.55, 'sine', 0.4 * p, 24); tone(50, 0.7, 'triangle', 0.3 * p, 20, 0.03); break;
    case 'rocket': noise(0.6, 0.25 * p, 'bandpass', 700, 1.5, 2400); tone(180, 0.5, 'sawtooth', 0.12 * p, 420); break;
    case 'glaunch': tone(180, 0.16, 'triangle', 0.22 * p, 60); noise(0.14, 0.16 * p, 'lowpass', 900, 1); break;
    case 'throw': noise(0.12, 0.1 * p, 'highpass', 900, 0.8); tone(300, 0.1, 'sine', 0.07 * p, 520); break;
    case 'bounce': tone(420, 0.08, 'triangle', 0.12 * p, 220); break;
    case 'golda': [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.18, 'triangle', 0.16 * p, null, i * 0.06)); noise(0.25, 0.1 * p, 'highpass', 3000); break;
    case 'reload': tone(300, 0.05, 'square', 0.07 * p, 210); tone(260, 0.05, 'square', 0.07 * p, 190, 0.12); break;
    case 'reloadDone': tone(520, 0.06, 'square', 0.1 * p, 720); tone(880, 0.07, 'square', 0.08 * p, 1100, 0.06); break;
    case 'empty': tone(160, 0.05, 'square', 0.09 * p, 120); break;
    case 'holster': tone(240, 0.07, 'triangle', 0.08 * p, 150); break;
    case 'pickup': [660, 880, 1320].forEach((f, i) => tone(f, 0.12, 'triangle', 0.14 * p, null, i * 0.055)); break;
    case 'blip': tone(880, 0.07, 'square', 0.07 * p, 1100); break;
    case 'checkpoint': [784, 988, 1175].forEach((f, i) => tone(f, 0.14, 'triangle', 0.14 * p, null, i * 0.06)); break;
    case 'door': tone(140, 0.1, 'triangle', 0.16 * p, 80); noise(0.08, 0.1 * p, 'lowpass', 500); break;
    case 'engineStart': noise(0.35, 0.16 * p, 'lowpass', 340, 2, 800); tone(55, 0.35, 'sawtooth', 0.16 * p, 130); break;
    case 'crash': noise(0.25, 0.34 * p, 'lowpass', 1200, 0.8, 160); tone(90, 0.2, 'square', 0.22 * p, 38); break;
    case 'screech': noise(0.16, 0.06 * p, 'bandpass', 2100, 3.5, 1500); break;
    case 'jump': tone(280, 0.14, 'sine', 0.12 * p, 640); break;
    case 'land': noise(0.1, 0.18 * p, 'lowpass', 260, 1); tone(80, 0.1, 'sine', 0.15 * p, 45); break;
    case 'step': noise(0.045, 0.05 * p, 'lowpass', 420, 1); break;
    case 'stepGrass': noise(0.06, 0.055 * p, 'highpass', 1400, 0.8); break;
    case 'swing': noise(0.12, 0.11 * p, 'bandpass', 900, 2, 1900); break;
    case 'punch': noise(0.09, 0.26 * p, 'lowpass', 340, 1); tone(95, 0.09, 'sine', 0.2 * p, 45); break;
    case 'hit': noise(0.06, 0.16 * p, 'bandpass', 1300, 2); break;
    case 'scream': tone(520, 0.22, 'sawtooth', 0.08 * p, 880); break;
    case 'horn': tone(415, 0.32, 'square', 0.1 * p); tone(523, 0.32, 'square', 0.09 * p); setTimeout(() => playSfx('horn2', 0.7 * p), 260); break;
    case 'horn2': tone(415, 0.24, 'square', 0.08 * p); tone(523, 0.24, 'square', 0.07 * p); break;
    case 'chant': [196, 247, 294, 392].forEach((f, i) => tone(f, 0.22, 'sawtooth', 0.07 * p, null, i * 0.11)); noise(0.5, 0.06 * p, 'lowpass', 500); break;
    case 'wave': noise(0.5, 0.34 * p, 'lowpass', 300, 1, 3600); tone(120, 0.5, 'sine', 0.26 * p, 620); break;
    case 'bt': tone(620, 0.5, 'sawtooth', 0.14 * p, 90); tone(310, 0.55, 'triangle', 0.12 * p, 48); break;
    case 'laser': tone(1300, 0.16, 'sawtooth', 0.12 * p, 240); break;
    case 'siren': tone(700, 0.34, 'sawtooth', 0.08 * p, 980); tone(980, 0.34, 'sawtooth', 0.08 * p, 700, 0.34); break;
    case 'heli': noise(0.2, 0.14 * p, 'lowpass', 160, 1.2); tone(58, 0.2, 'square', 0.12 * p, 48); break;
    case 'jet': noise(1.6, 0.26 * p, 'bandpass', 480, 1, 2600); break;
    case 'fly': tone(280, 0.35, 'sine', 0.11 * p, 980); break;
    case 'emote': [440, 554, 659, 880].forEach((f, i) => tone(f, 0.1, 'square', 0.06 * p, null, i * 0.07)); break;
    case 'whoosh': noise(0.2, 0.12 * p, 'bandpass', 700, 1.8, 1800); break;
    default: tone(440, 0.05, 'sine', 0.05 * p); break;
  }
}

/* ===== ПРОЦЕДУРНОЕ РАДИО ===== */
const SCALES = {
  synth: [0, 0, 7, 0, 3, 0, 10, 7, 0, 0, 12, 7, 3, 5, 7, 10],
  beat: [0, 7, 0, 12, 3, 0, 7, 10, 0, 0, 12, 0, 5, 7, 3, 10],
  chill: [0, 3, 7, 10, 12, 10, 7, 3, 0, 5, 7, 12, 10, 7, 5, 3],
  phonk: [0, 0, 3, 0, 5, 0, 7, 3, 0, 0, -2, 0, 3, 0, 5, 7]
};
function mnote(freq, dur, type = 'triangle', gain = 0.12, delay = 0.0, slideTo = null) { tone(freq, dur, type, gain, slideTo, delay, musicGain); }
function mnoise(dur, gain, freq = 180, type = 'lowpass', delay = 0.0) { noise(dur, gain, type, freq, 0.8, null, delay, musicGain); }
function scheduleStep(step, time) {
  // time не используется напрямую: WebAudio-хелперы планируют от now(); окно lookahead маленькое
  const mode = RADIO[radio.idx].mode; const s = step % 16, bar = Math.floor(step / 16) % 4;
  if (mode === 'talk') { if (s === 0) { mnote(520, 0.08, 'square', 0.05); mnote(660, 0.08, 'square', 0.04, 0.1); } return; }
  const sc = SCALES[mode] || SCALES.synth; const base = mode === 'phonk' ? 55 : mode === 'chill' ? 98 : 82.4;
  const rootShift = [1, 1.122, 0.891, 1.26][bar];
  const note = base * rootShift * Math.pow(2, sc[s] / 12);
  if (mode === 'beat') {
    if (s % 4 === 0) { mnote(120, 0.14, 'sine', 0.42, 0, 42); mnoise(0.04, 0.18, 1600, 'highpass'); }
    if (s % 8 === 4) mnoise(0.11, 0.26, 1900, 'bandpass');
    if (s % 2 === 1) mnoise(0.03, 0.08, 7000, 'highpass');
    mnote(note, 0.12, 'sawtooth', 0.11, 0, note * 0.98);
    if (s % 4 === 2) mnote(note * 2, 0.1, 'square', 0.05);
  } else if (mode === 'phonk') {
    if (s % 4 === 0) mnote(110, 0.18, 'sine', 0.46, 0, 40);
    if (s % 8 === 4) mnoise(0.14, 0.22, 1700, 'bandpass');
    if (s === 3 || s === 10 || s === 14) mnote(820, 0.09, 'square', 0.06, 0, 760);
    mnote(note, 0.2, 'sawtooth', 0.12, 0, note * 1.01);
    if (s % 2 === 0) mnoise(0.03, 0.06, 6000, 'highpass');
  } else if (mode === 'chill') {
    if (s % 8 === 0) mnote(note / 2, 2.2, 'sine', 0.16);
    mnote(base * rootShift * Math.pow(2, sc[s] / 12) * 2, 0.6, 'triangle', 0.055);
    if (s % 4 === 0) mnoise(0.05, 0.06, 800, 'lowpass');
  } else {
    if (s % 4 === 0) { mnote(110, 0.2, 'sine', 0.34, 0, 40); mnoise(0.03, 0.1, 4000, 'highpass'); }
    if (s % 8 === 4) mnoise(0.11, 0.18, 1700, 'bandpass');
    if (s % 2 === 1) mnoise(0.025, 0.05, 7000, 'highpass');
    mnote(note, 0.2, 'sawtooth', 0.12, 0, note * 0.99);
    mnote(base * rootShift * Math.pow(2, sc[s] / 12) * 4, 0.12, 'square', 0.045);
    if (s % 16 === 0) { mnote(base * rootShift, 1.6, 'sawtooth', 0.045); mnote(base * rootShift * 1.5, 1.6, 'triangle', 0.035); }
  }
}
export function tickMusic(dt) {
  if (!ctx || !started) return;
  if (!master) return;
  sirenT += dt; sirenPhase += dt * 2.8;
  if (sirenOsc && sirenOn) { const f = 650 + Math.sin(sirenPhase * Math.PI * 2) * 230 + (sirenPhase % 2 > 1 ? 120 : 0); sirenOsc.frequency.setTargetAtTime(f, ctx.currentTime, 0.04); sirenOsc2.frequency.setTargetAtTime(f * 1.5, ctx.currentTime, 0.04); }
  if (laserOsc) laserOsc.frequency.setTargetAtTime(130 + Math.sin(now() * 40) * 70, now(), 0.03);
  if (flags.musicOff || settings.muted) return;
  const stepDur = RADIO[radio.idx].mode === 'chill' ? 0.22 : RADIO[radio.idx].mode === 'talk' ? 0.45 : 0.14;
  if (nextNoteT < ctx.currentTime - 0.4) nextNoteT = ctx.currentTime + 0.05;
  let guard = 0;
  while (nextNoteT < ctx.currentTime + 0.14 && guard++ < 4) { scheduleStep(stepIdx++, nextNoteT); nextNoteT += stepDur; }
  if (ctx.currentTime - lastTicker > 0.25) lastTicker = ctx.currentTime;
}
export function cycleRadio(dir = 1) {
  radio.idx = (radio.idx + dir + RADIO.length) % RADIO.length; radio.name = RADIO[radio.idx].name; radio.ticker = RADIO[radio.idx].ticker; radio.mode = RADIO[radio.idx].mode;
  playSfx('blip'); musicGain && musicGain.gain.setTargetAtTime(0.22, now(), 0.1); return radio;
}
export function setRadio(idx) { radio.idx = ((idx % RADIO.length) + RADIO.length) % RADIO.length; radio.name = RADIO[radio.idx].name; radio.ticker = RADIO[radio.idx].ticker; radio.mode = RADIO[radio.idx].mode; }
export function getAudioState() { return { started, state: ctx ? ctx.state : 'none', radioIdx: radio.idx }; }

bus.on('sfx', type => playSfx(type));
export { ctx as audioCtx };
