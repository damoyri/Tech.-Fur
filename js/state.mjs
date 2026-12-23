// NEON VICE: Sunset Heist — ULTIMATE 42 v4.1 «ПАЛИТРА ИМПЕРИИ»
// Единое состояние мира, данные, сохранения, флаги и шина событий.

/* ===== МИР ===== */
export const WORLD_W = 18000, WORLD_H = 18000, ROAD_W = 220, ROAD_STEP = 1800, ROAD_START = 900;
export const BLOCK_STEP = 1800, FIXED_DT = 1 / 60, S3 = 1 / 20, MAX_PEDS = 160, GRID = 600;
export const ROAD_COORDS = Array.from({ length: 10 }, (_, i) => ROAD_START + ROAD_STEP * i); // 900 … 17100
export const CELL_CENTERS = Array.from({ length: 9 }, (_, i) => 1800 + 1800 * i);          // 1800 … 16200
export const SAVE_KEY = 'neon_vice_save_v5', SAVE_VERSION = 5, LEGACY_SAVE_KEY = 'neon_vice_save_v4';
export const REC_KEY = 'neon_vice_records_v5', DAY_LEN = 300;

/* ===== ПАЛИТРА (едина для 2D, 3D, CSS) ===== */
export const COLORS = {
  indigo: '#2a1656', deep: '#160b33', night: '#22124d', magenta: '#ff2e88', pink: '#ff7ab8',
  cyan: '#19e6ff', blue: '#3a8dff', orange: '#ff8a3d', amber: '#ffd166', green: '#43e08a',
  sand: '#ffe0ad', red: '#ff4863', gold: '#ffd83d', tomato: '#ff4b3e', burg: '#b02a45',
  violet: '#9b6bff', white: '#fff7ff', road: '#514a78', roadLine: '#fff3c4',
  grass: '#3fa35c', grassDark: '#2c7d4a', water: '#18b9ec', waterDeep: '#0d7fc4',
  concrete: '#a59bd0', panel: '#7d86bd', steel: '#8c93b8', rust: '#c96a45', olive: '#7a905c',
  khaki: '#b8a36a', glass: '#173c66', ruble: '#59e391'
};

/* ===== ТРАНСПОРТ ===== */
export const VEHICLE_TYPES = {
  sedan: { name: 'Седан', w: 34, h: 60, maxSpd: 440, accel: 360, mass: 1.1, hp: 120, grip: 6.5, height3D: 1.5, colors: ['#3b6fd8', '#f0e9ff', '#e04858', '#2f9fe0', '#a05be0', '#38b87a'] },
  sport: { name: 'Спорткар', w: 34, h: 62, maxSpd: 560, accel: 520, mass: 0.9, hp: 100, grip: 7.5, height3D: 1.2, colors: ['#ff2e88', '#19e6ff', '#ff8a3d', '#ffd83d', '#f6f2ff', '#8b5cff'], spoiler: true },
  taxi: { name: 'Такси', w: 34, h: 60, maxSpd: 460, accel: 390, mass: 1.1, hp: 130, grip: 6.5, height3D: 1.55, colors: ['#ffd166', '#ffd83d'], taxi: true },
  pickup: { name: 'Пикап', w: 38, h: 70, maxSpd: 420, accel: 310, mass: 1.7, hp: 190, grip: 5.5, height3D: 1.85, colors: ['#43e08a', '#6d7fa8', '#d26a2e', '#3b5a7a'], bed: true },
  moto: { name: 'Мотоцикл', w: 16, h: 40, maxSpd: 600, accel: 600, mass: 0.45, hp: 70, grip: 8.2, height3D: 1.1, colors: ['#ff2e88', '#19e6ff', '#ffd83d', '#43e08a'] },
  pajero: { name: 'Митсубиси Паджерик', w: 44, h: 88, maxSpd: 480, accel: 640, mass: 2.1, hp: 340, grip: 5, height3D: 2.35, colors: ['#3b4f6b', '#8d9bb0', '#2a3442', '#d84a5c', '#f6f2ff'], offroad: true, suv: true },
  uaz: { name: 'УАЗ «Тигр»', w: 42, h: 82, maxSpd: 470, accel: 480, mass: 2.3, hp: 420, grip: 5.6, height3D: 2.25, colors: ['#7a905c', '#4e6b4f', '#b8a36a'], military: true, offroad: true },
  btr: { name: 'БТР-42', w: 50, h: 96, maxSpd: 380, accel: 320, mass: 4.2, hp: 780, grip: 5.2, height3D: 2.7, colors: ['#72875a', '#5f7350'], military: true, armored: true },
  tank: { name: 'Танк «Армата-42»', w: 58, h: 108, maxSpd: 300, accel: 260, mass: 7.5, hp: 1300, grip: 6.2, height3D: 3.1, colors: ['#6d8158', '#8a8a5c'], military: true, armored: true },
  truck: { name: 'Конвойный КАМАЗ', w: 48, h: 118, maxSpd: 350, accel: 250, mass: 4.0, hp: 520, grip: 4.6, height3D: 2.9, colors: ['#5d6f56', '#7a6a4e'], military: true, truck: true },
  limo: { name: 'Лимузин «Мэр»', w: 44, h: 108, maxSpd: 500, accel: 420, mass: 2.6, hp: 700, grip: 5.6, height3D: 1.9, colors: ['#241a3d', '#14101f'], armored: true, limo: true }
};

/* ===== ОРУЖИЕ ===== */
const WD = [
  ['fists', 'Кулаки', 'melee', 'melee', 35, 0.3, 56, { mstyle: 'combo', heat: 0.4 }],
  ['bat', 'Бита', 'melee', 'melee', 55, 0.5, 76, { mstyle: 'swing', cost: 120, heat: 0.5 }],
  ['knife', 'Нож', 'melee', 'melee', 45, 0.26, 54, { mstyle: 'stab', cost: 150, heat: 0.4 }],
  ['katana', 'Катана', 'melee', 'melee', 75, 0.44, 94, { mstyle: 'swing', cost: 420, heat: 0.55 }],
  ['crowbar', 'Лом', 'melee', 'melee', 52, 0.42, 72, { mstyle: 'swing', cost: 180, heat: 0.5 }],
  ['pistol', 'Пистолет 9мм', 'pistol', 'gun', 32, 0.24, 540, { spread: 0.02, pellets: 1, cost: 250, pack: 24, packCost: 60, heat: 0.26, mag: 12, rel: 1.1, blen: 0.28 }],
  ['heavy', 'Heavy Pistol', 'pistol', 'gun', 58, 0.42, 560, { spread: 0.02, pellets: 1, cost: 450, pack: 16, packCost: 80, heat: 0.34, mag: 8, rel: 1.2, blen: 0.32 }],
  ['revolver', 'Револьвер', 'pistol', 'gun', 88, 0.75, 620, { spread: 0.012, pellets: 1, cost: 700, pack: 12, packCost: 95, heat: 0.42, mag: 6, rel: 1.6, blen: 0.34 }],
  ['stun', 'Шокер', 'pistol', 'gun', 8, 0.5, 150, { spread: 0.05, pellets: 1, cost: 320, pack: 20, packCost: 40, heat: 0.1, mag: 10, rel: 1, stun: true, blen: 0.2 }],
  ['micro', 'Micro SMG', 'smg', 'gun', 19, 0.09, 440, { spread: 0.08, pellets: 1, cost: 520, pack: 60, packCost: 85, heat: 0.16, mag: 30, rel: 1.2, auto: true, blen: 0.3 }],
  ['pdw', 'Combat PDW', 'smg', 'gun', 23, 0.08, 480, { spread: 0.05, pellets: 1, cost: 850, pack: 60, packCost: 110, heat: 0.18, mag: 30, rel: 1.2, auto: true, blen: 0.34 }],
  ['tommy', 'Tommy Gun', 'smg', 'gun', 27, 0.11, 490, { spread: 0.06, pellets: 1, cost: 980, pack: 50, packCost: 120, heat: 0.2, mag: 50, rel: 1.6, auto: true, blen: 0.4 }],
  ['pump', 'Помповый дробовик', 'shotgun', 'gun', 18, 0.8, 280, { spread: 0.22, pellets: 6, cost: 680, pack: 16, packCost: 95, heat: 0.48, mag: 8, rel: 1.7, blen: 0.55 }],
  ['sawed', 'Обрез', 'shotgun', 'gun', 20, 0.9, 220, { spread: 0.34, pellets: 8, cost: 560, pack: 12, packCost: 85, heat: 0.5, mag: 2, rel: 1.4, blen: 0.32 }],
  ['autosg', 'Авто-дробовик', 'shotgun', 'gun', 14, 0.3, 260, { spread: 0.2, pellets: 5, cost: 1200, pack: 24, packCost: 130, heat: 0.4, mag: 12, rel: 1.6, auto: true, blen: 0.5 }],
  ['ak47', 'AK-47', 'rifle', 'gun', 36, 0.13, 660, { spread: 0.045, pellets: 1, cost: 1500, pack: 60, packCost: 140, heat: 0.24, mag: 30, rel: 1.5, auto: true, wood: true, blen: 0.6 }],
  ['m4', 'Carbine M4', 'rifle', 'gun', 30, 0.1, 680, { spread: 0.03, pellets: 1, cost: 1700, pack: 60, packCost: 150, heat: 0.22, mag: 30, rel: 1.4, auto: true, blen: 0.6 }],
  ['scar', 'Special Carbine', 'rifle', 'gun', 38, 0.12, 700, { spread: 0.028, pellets: 1, cost: 2100, pack: 60, packCost: 170, heat: 0.24, mag: 30, rel: 1.4, auto: true, blen: 0.62 }],
  ['sniper', 'Снайперка', 'sniper', 'gun', 170, 1.4, 1500, { spread: 0.004, pellets: 1, cost: 2600, pack: 10, packCost: 180, heat: 0.6, mag: 5, rel: 2, zoom: true, blen: 0.85 }],
  ['minigun', 'Миниган', 'heavy', 'gun', 16, 0.045, 580, { spread: 0.09, pellets: 1, cost: 4200, pack: 200, packCost: 260, heat: 0.12, mag: 200, rel: 2.6, auto: true, spin: true, blen: 0.7 }],
  ['rpg', 'РПГ', 'heavy', 'gun', 200, 1.6, 950, { spread: 0.01, pellets: 1, cost: 5000, pack: 3, packCost: 400, heat: 0.8, mag: 1, rel: 2.2, proj: 'rocket', blen: 0.8 }],
  ['glaunch', 'Гранатомёт', 'heavy', 'gun', 120, 0.9, 720, { spread: 0.02, pellets: 1, cost: 3600, pack: 6, packCost: 300, heat: 0.6, mag: 6, rel: 2, proj: 'grenade', blen: 0.45 }],
  ['grenade', 'Гранаты', 'throw', 'throw', 150, 0.8, 520, { cost: 300, pack: 3, packCost: 150, heat: 0.5, proj: 'grenade', mag: 3 }],
  ['molotov', 'Молотов', 'throw', 'throw', 60, 0.8, 480, { cost: 260, pack: 3, packCost: 120, heat: 0.5, proj: 'molotov', mag: 3 }],
  ['golda', 'ГОЛДА', 'throw', 'throw', 150, 0.6, 760, { cost: 666, pack: 3, packCost: 222, heat: 0.3, proj: 'golda', gold: true, mag: 3 }]
];
export const WEAPONS = WD.map(([id, name, cat, kind, dmg, cd, range, x]) => Object.assign({ id, name, cat, kind, dmg, cd, range, cost: 0, pack: 0, packCost: 0, heat: 0.3 }, x));
export const WCATS = [['melee', 'БЛИЖНИЙ БОЙ'], ['pistol', 'ПИСТОЛЕТЫ'], ['smg', 'ПП'], ['shotgun', 'ДРОБОВИКИ'], ['rifle', 'АВТОМАТЫ'], ['sniper', 'СНАЙПЕРКИ'], ['heavy', 'ТЯЖЁЛОЕ'], ['throw', 'МЕТАТЕЛЬНОЕ']];
export const QUICK = ['fists', 'pistol', 'micro', 'pump', 'ak47', 'sniper', 'minigun', 'rpg', 'golda'];

/* ===== ОДЕЖДА ===== */
export const OUTFITS = [
  { id: 'vice', name: 'Vice-стиль', shirt: '#19e6ff', pants: '#34496b', skin: '#f6cda8', hair: '#3a2418', fabric: 'cotton', tag: 'Классика 1986' },
  { id: 'hawaii', name: 'Гавайский + очки', shirt: '#ff8a3d', pants: '#ffe0ad', skin: '#f6cda8', hair: '#4a2d1a', hawaii: true, glasses: true, fabric: 'cotton', tag: 'Отпуск в Анапе' },
  { id: 'mafia', name: 'Мафия + федора', shirt: '#1d1b2e', pants: '#161426', skin: '#ecbf94', hair: '#16121a', fedora: true, tie: true, whiteShirt: true, fabric: 'leather', tag: 'Дон Паджерик' },
  { id: 'cyber', name: 'Неон-киберпанк', shirt: '#1f2140', pants: '#16182e', skin: '#f6cda8', hair: '#19e6ff', neonStripes: true, visor: true, fabric: 'leather', tag: 'Кибер-братуха' },
  { id: 'sport', name: 'Спорт «3 полоски»', shirt: '#25436e', pants: '#1c3050', skin: '#ecbf94', hair: '#2a2a2a', stripes: true, cap: true, fabric: 'cotton', tag: 'Адидас-вайб' },
  { id: 'cop', name: 'Форма копа', shirt: '#25407a', pants: '#19294d', skin: '#f6cda8', hair: '#2a2a2a', copCap: true, badge: true, armorVest: true, fabric: 'cotton', tag: 'Служба 02' },
  { id: 'homelander', name: 'Хоумлендер', shirt: '#2450b8', pants: '#1d3a82', skin: '#f6cda8', hair: '#f2dc8a', cape: true, capeColor: '#d9203c', emblem: true, goldShoulders: true, fabric: 'leather', tag: 'Сила V' },
  { id: 'slay23', name: 'SLAY 2023 • Смокинг', shirt: '#1c1434', pants: '#150e28', skin: '#f6cda8', hair: '#222', bowtie: true, neonGlasses: true, whiteShirt: true, purpleLapel: true, fabric: 'leather', tag: 'Первый SLAY' },
  { id: 'slay24', name: 'SLAY 2024 • Кемерово 42', shirt: '#a8283f', pants: '#3a1522', skin: '#f6cda8', hair: '#161616', patch42: true, chains: true, goldTrim: true, fabric: 'leather', tag: 'Уголь и неон' },
  { id: 'slay25', name: 'SLAY 2025 • Белый король', shirt: '#fbf5e6', pants: '#f0e7d2', skin: '#f6cda8', hair: '#3a2418', epaulettes: true, crown: true, cape: true, capeColor: '#ffd83d', goldTrim: true, fabric: 'cotton', tag: 'Белый трон' },
  { id: 'slay26', name: 'SLAY 2026 • Король 42', shirt: '#128a5c', pants: '#0d6045', skin: '#f6cda8', hair: '#161616', crown: true, cape: true, capeColor: '#17b877', emblem42: true, goldTrim: true, tailcoat: true, fabric: 'leather', tag: 'Король 42' },
  { id: 'sigma', name: 'СИГМА-ЗОЛОТО (секрет)', shirt: '#ffd83d', pants: '#a07a10', skin: '#f6cda8', hair: '#161616', glasses: true, goldSuit: true, secret: true, cape: true, capeColor: '#ffb000', fabric: 'leather', tag: 'За 16 пасхалок' },
  { id: 'army', name: 'Форма ВЧ 42042', shirt: '#7a905c', pants: '#5d7048', skin: '#f6cda8', hair: '#2a2118', army: true, armorVest: true, beret: true, patch42: true, fabric: 'canvas', tag: 'Служу 42' },
  { id: 'puffer', name: 'Пуховик «Люкс 42»', shirt: '#3a1c5c', pants: '#241238', skin: '#f6cda8', hair: '#1c1412', puffer: true, furCollar: true, chains: true, glasses: true, fabric: 'nylon', tag: 'Зимняя классика' }
];

export const BAR_DRINKS = [
  { id: 'mojito', name: 'Закатный Мохито', price: 25, heal: 18, buzz: 1, desc: 'Освежает' },
  { id: 'neon', name: 'Неоновый Шот', price: 40, heal: 26, buzz: 1, desc: 'Электрик-циан' },
  { id: 'vice', name: 'Vice Космополитен', price: 60, heal: 38, buzz: 1, desc: 'Фирменный' },
  { id: 'flam', name: 'Фламинго Голд', price: 90, heal: 55, buzz: 2, desc: 'Для легенд' }
];
export const TALK = 'В мегаполисе замечен Паджерик • Армия 42 держит районы • Курс ГОЛДЫ +400% • NEON SPRINT: рекорд трассы пал • Учёные подтвердили: окак • Пятёрка собрал 42 братух на SLAY • Барабулька у порта • Яйцефонк в эфире • Конвой ВЧ 42042 снова не дошёл • ';
export const RADIO = [
  { name: 'FM 101.5 • SYNTHWAVE', mode: 'synth', ticker: 'Закатный бриз над Неон-Сити • Световое шоу в NEON UNICORN • ' },
  { name: 'FM 104.2 • NEON BEAT', mode: 'beat', ticker: 'Ночной бит 120 BPM • BEAT DRIVE: стреляй в долю! • ' },
  { name: 'FM 107.9 • CHILLWAVE', mode: 'chill', ticker: 'Мягкие аккорды • Работа не волк, работа — это ворк • ' },
  { name: 'FM 98.7 • VICE TALK', mode: 'talk', ticker: TALK },
  { name: 'FM 66.6 • PORT PHONK', mode: 'phonk', ticker: 'ФОНК ИЗ ПОРТА • Чиназес • Сюда-а-а! • 42! • ' }
];

/* ===== МИССИИ ===== */
export const MISSIONS = [
  { id: 'm1', title: 'Паджерик на связи', brief: 'Найди и угнани Митсубиси Паджерик (золотой маркер на миникарте), затем пригони его в гараж «SPRAY GARAGE» в Спальнике 42.', reward: 700, timer: 0, icon: '🚙' },
  { id: 'm2', title: 'Розовый фламинго', brief: 'Забери кассу в клубе NEON UNICORN (в центре) и довези её до убежища в Спальнике 42. Награда — VIP-статус.', reward: 1000, timer: 0, grantsVip: true, icon: '🦩' },
  { id: 'm3', title: 'Полночный курьер', brief: 'Проедь три неоновых чекпоинта за 110 секунд. Патрули на взводе (2★).', reward: 1500, timer: 110, icon: '📦' },
  { id: 'm4', title: 'Полигон ВЧ 42042', brief: 'Проберись на военную базу, вскрой оружейный склад и завали прапорщика-босса. Осторожно: охрана вооружена.', reward: 3000, timer: 0, icon: '🎖️' },
  { id: 'm5', title: 'Золотой конвой', brief: 'Атакуй военный конвой на восточной трассе, останови и ограбь три грузовика с ГОЛДОЙ. Осторожно: БТР сопровождения.', reward: 4000, timer: 0, icon: '🚚' },
  { id: 'm6', title: 'Мэр на мигалках', brief: 'Уничтожь бронированный лимузин мэра в Неон-центре. Свита на чёрных внедорожниках прилагается.', reward: 6000, timer: 0, icon: '👑' },
  { id: 'm7', title: 'Терминатор 42', brief: 'ФИНАЛ. Завали киборга «Терминатор-42» на полигоне ВЧ 42042. Он вызывает подкрепление и не знает пощады.', reward: 10000, timer: 0, icon: '🤖', isFinal: true }
];

export const BOARDS = [
  ['ИДУЩИЙ К РЕКЕ:\nя в своём познании\nпреисполнился…', '#ff8a3d'], ['ЧЁ КОГО', '#ff2e88'], ['ПО ФАКТУ • БАЗА', '#19e6ff'], ['КРИНЖ ОБНАРУЖЕН', '#ffd166'],
  ['ОЛЕГ, ГДЕ МАКЕТ?', '#ff4863'], ['КУПИ СЛОНА', '#43e08a'], ['КРЕДИТ 0%\nЗУБ ДАЮ', '#ffd166'], ['РАБОТА — ЭТО ВОРК', '#19e6ff'],
  ['АБОБА / АМОГУС', '#ff4863'], ['42 — ЭТО БАЗА', '#ffd83d'], ['КЕМЕРОВО НА СВЯЗИ', '#ff9cc4'], ['5opka • SLAY KING', '#ffd83d'],
  ['СЮДА-А-А!', '#ff2e88'], ['ЧИНАЗЕС', '#43e08a'], ['ПЛЮС ВАЙБ', '#19e6ff'], ['ОКАК', '#ffd166'], ['БАРАБУЛЬКА DETECTED', '#7fe7ff'],
  ['ЯЙЦЕФОНК 3310', '#ff8a3d'], ['ГРИБДАНИЛ', '#43e08a'], ['СИГМА-МОМЕНТ', '#ffd83d'], ['ЭТО ФИАСКО, БРАТАН', '#ff8a3d'],
  ['НАТАША, МЫ ВСЁ УРОНИЛИ', '#ffd166'], ['ОСУЖДАЮ / ОДОБРЯЮ', '#19e6ff'], ['ЖИЗА • ПОН • РИЛ', '#ff2e88'], ['МИГАЛКА — НЕ РОСКОШЬ,\nА СРЕДСТВО ПЕРЕДВИЖЕНИЯ', '#ffd83d'],
  ['ГОЛДА — ВАЛЮТА БУДУЩЕГО', '#ffd83d'], ['БТР НЕ ПАРКУЕТСЯ\nУ ПОДЪЕЗДА', '#43e08a'], ['ТУТ БЫЛ ПАДЖЕРИК', '#19e6ff']
];
export const PAJERO_LINES = ['Серьёзно, ебать?', 'Куда прёшь, дядя?', 'Паджерик едет, расступись!', 'Нормально так проехали'];
export const PAJERO_LINES_C = ['Серьёзно, блин?', 'Куда прёшь, дядя?', 'Паджерик едет, расступись!', 'Нормально так проехали'];
export const GOLDA_TAUNTS = ['Томатный сок!', 'Сок томатный выпил?', 'Лови голду, бот!'];
export const TIKTOK = ['Пацаны, снимайте, я в ТикТоке!', 'Сигма-момент!', 'Чиназес!', 'Сюда-а-а!', 'Плюс вайб!', 'Это база!', 'Рил ток!', 'Имба!'];
export const SLANG = ['Жиза', 'Пон', 'Кек', 'Рофл', 'Флекс', 'Тюбик…', 'Масик!', 'Альтушка?', 'Скуф detected', 'Душнила!', 'Краш прошёл', 'Вайб чек', 'Не пались', 'Го в доту', 'Соло?', 'Осуждаю'];
export const MEME_PLATES = ['+ВАЙБ', 'ЧИНАЗЕС', 'АБСОЛЮТ СИНЕМА', 'АЙ, ТИГР!', '42!', 'ГОЛДА', 'МЭР 42', 'ВЧ 42042'];

export const STYLES = [
  ['neon', 'NEON VICE', 'Синтвейв + мягкий блум'],
  ['toon', 'МУЛЬТЯШНЫЙ', 'Яркие кванты + контур'],
  ['rtx', 'ФОТОРЕАЛИЗМ', 'ACES, тени, чистый грейд'],
  ['vhs', 'VHS 90-Х', 'Аберрация, скан, ● REC'],
  ['noir', 'НУАР', 'Графит + красный акцент'],
  ['cel', 'СЕЛ-ШЕЙДИНГ', 'Контур + сочные цвета'],
  ['cyber', 'КИБЕРПАНК', 'Кислотный жёлто-циан'],
  ['ps1', 'PS1 / РЕТРО', 'Пиксели и дизеринг'],
  ['sunset', 'ЗАКАТ 42', 'Тёплый розово-золотой грейд']
];
export const STYLE_INDEX = Object.fromEntries(STYLES.map((s, i) => [s[0], i]));

/* ===== РАЙОНЫ, ТРАССЫ, ЯЙЦА ===== */
export const DISTRICTS = [
  { id: 'sleep', name: 'СПАЛЬНИК 42', sub: 'БИРЮЛЁВО-ПАНЕЛЬСК', color: '#43e08a', accent: '#ffd166', desc: 'Панельки, гаражи, бабки у подъезда и вечный ремонт лифта.' },
  { id: 'center', name: 'НЕОН-ЦЕНТР', sub: 'КРЕМЛЬ-СИТИ', color: '#ff2e88', accent: '#19e6ff', desc: 'Башни из стекла и бетона, клуб NEON UNICORN, банк и SLAY Арена.' },
  { id: 'industrial', name: 'ПРОМЗОНА', sub: 'ЗАВОД ИМ. ПАДЖЕРИКА', color: '#ff8a3d', accent: '#ffd166', desc: 'Трубы, склады, амму-ниция и вечный запах солярки.' },
  { id: 'military', name: 'ПОЛИГОН ВЧ 42042', sub: 'ЗАКРЫТАЯ ТЕРРИТОРИЯ', color: '#7a905c', accent: '#ff4863', desc: 'Казармы, ангары, БТРы и прапорщик, который «всё знает».' },
  { id: 'outskirts', name: 'ТРАССА М-42', sub: 'ЗАГОРОД И ДАЧИ', color: '#ffd166', accent: '#43e08a', desc: 'Сосновый лес, дачи, придорожный diner и АЗС.' },
  { id: 'port', name: 'ПОРТ', sub: 'МУРМАНСК-НА-НЕОНЕ', color: '#19e6ff', accent: '#ff8a3d', desc: 'Краны, контейнеры, фонк из динамиков и солёный ветер.' }
];
export const DISTRICT_BY_ID = Object.fromEntries(DISTRICTS.map(d => [d.id, d]));

export const TRACKS = [
  { id: 'bay', name: 'BAY LOOP', desc: 'Кольцо вокруг Неон-центра', len: 1.0, pts: [[8100, 8100], [9900, 8100], [9900, 7200], [10800, 7200], [10800, 9900], [8100, 9900], [8100, 8100]] },
  { id: 'port', name: 'PORT RUN', desc: 'Прямая через порт и склады', len: 1.05, pts: [[8100, 13500], [8100, 15300], [11700, 15300], [11700, 13500], [9900, 13500], [9900, 12600], [8100, 12600], [8100, 13500]] },
  { id: 'ring', name: 'VICE RING', desc: 'Большое кольцо по периметру мегаполиса', len: 1.15, pts: [[900, 900], [900, 17100], [17100, 17100], [17100, 900], [900, 900]] },
  { id: 'polygon', name: 'POLYGON RING', desc: 'Гонка по военной трассе и промзоне', len: 1.1, pts: [[11700, 4500], [11700, 13500], [13500, 13500], [13500, 4500], [11700, 4500]] }
];
export const TURF_DEF = [
  { id: 'hq', name: 'ШТАБ 42', x: 1800, y: 3600, r: 620, income: 80 },
  { id: 'sleep', name: 'СПАЛЬНИК 42', x: 3600, y: 4500, r: 700, income: 90 },
  { id: 'center', name: 'НЕОН-ЦЕНТР', x: 9000, y: 9000, r: 1000, income: 180 },
  { id: 'arena', name: 'SLAY АРЕНА', x: 7200, y: 9000, r: 640, income: 110 },
  { id: 'industrial', name: 'ПРОМЗОНА', x: 14400, y: 3600, r: 820, income: 130 },
  { id: 'port', name: 'ПОРТ', x: 9000, y: 14400, r: 900, income: 150 },
  { id: 'polygon', name: 'ПОЛИГОН', x: 14400, y: 9000, r: 900, income: 140 }
];

/* ===== ПАСХАЛКИ 42 ===== */
export const EGGS = [
  { id: 'gigachad', name: 'ГИГАЧАД', hint: 'У входа в NEON UNICORN', x: 9000, y: 9735, text: 'ГИГАЧАД ОДОБРЯЕТ: 42 — ЭТО БАЗА!' },
  { id: 'cat', name: 'КОТ-БАРМЕН', hint: 'У входа в NEON UNICORN', x: 8790, y: 9715, text: 'Кот-бармен наливает 42 капли вайба.' },
  { id: 'river', name: 'РЕКА', hint: 'Набережная порта', x: 9000, y: 17185, text: 'Идущий к реке... и наконец дошёл.' },
  { id: 'guard', name: 'ПРАПОРЩИК', hint: 'У ворот военной базы', x: 13720, y: 9650, text: 'Прапорщик: «Куда прёшь? Тут ВЧ 42042!»' },
  { id: 'grandpa', name: 'ДЕД С ГАРАЖА', hint: 'Убежище, Спальник', x: 3440, y: 3745, text: 'Дед: «Паджерик — это не машина, это судьба».' },
  { id: 'phonk', name: 'ФОНК-КАССЕТА', hint: 'Восточный порт', x: 10800, y: 16050, text: 'ФОНК 666 ГЦ. Чиназес, сюда-а-а!' },
  { id: 'cook', name: 'ШЕФ-ПОВАР', hint: 'Diner на трассе М-42', x: 9240, y: 2000, text: 'Шеф: «Бизнес-ланч 42 рубля, добавка бесплатно».' },
  { id: 'tiktok', name: 'ТИКТОКЕР', hint: 'У банка в Неон-центре', x: 9010, y: 7420, text: 'Пацаны, снимайте, я в ТикТоке!' },
  { id: 'elephant', name: 'СЛОН', hint: 'У банка в Неон-центре', x: 9720, y: 6980, text: 'Купи слона! Любого цвета, лишь бы 42.' },
  { id: 'oleg', name: 'ОЛЕГ', hint: 'Гараж SPRAY GARAGE', x: 5400, y: 5620, text: 'Олег, где макет? Вот тебе макет.' },
  { id: 'bratuh', name: 'БРАТУХА №42', hint: 'Штаб 42', x: 1800, y: 3820, text: 'Сорок два братухи — это не число, это диагноз.' },
  { id: 'pyaterka', name: 'ПЯТЁРКА', hint: 'SLAY Арена', x: 7000, y: 9280, text: 'Пятёрка собрал 42 братух на SLAY. Легенда.' },
  { id: 'barabulka', name: 'БАРАБУЛЬКА', hint: 'Склады порта', x: 10560, y: 16820, text: 'Барабулька-detected! Сигнал принят.' },
  { id: 'yaycefonk', name: 'ЯЙЦЕФОНК', hint: 'АЗС на трассе М-42', x: 7200, y: 2010, text: 'Яйцефонк 3310: несокрушимый, как Nokia.' },
  { id: 'gribdanil', name: 'ГРИБДАНИЛ', hint: 'Завод им. Паджерика', x: 14400, y: 3920, text: 'Грибданил вышел из чата. Но оставил гриб.' },
  { id: 'slayfan', name: 'SLAY-ФАНАТ', hint: 'SLAY Арена', x: 7380, y: 9320, text: 'SLAY 2026: КОРОЛЬ 42 уже в пути.' }
];
export const EGG_IDS = EGGS.map(e => e.id);

/* ===== МЕХАНИКИ (MECH) ===== */
export const DEFAULT_FLAGS = {};
export const MECH = [];
const MT = (c, s) => s.split(';').forEach(p => { const i = p.indexOf(':'); MECH.push({ t: 't', n: p.slice(0, i), c, f: p.slice(i + 1) }); });
const MA = (c, s) => s.split(';').forEach(p => { const i = p.indexOf(':'); MECH.push({ t: 'a', n: p.slice(0, i), c, a: p.slice(i + 1) }); });
MT('Бой', 'Скорострельность ×2:rapidFire;Без отдачи:noRecoil;Тройной выстрел:tripleShot;Разрывные пули:explosiveRounds;Зажигательные пули:incendiaryRounds;Пробитие сквозь врагов:pierce;Двойной урон:doubleDamage;Убийство с одного удара:oneHitKill;Автоприцел (2D):autoAim;Дальность ×1.6:longRange;Быстрая перезагрузка:fastReload;Бесконечный магазин:infiniteMag;Дальний ближний бой ×2:meleeReach;Всегда крит:alwaysCrit;Вампир +10HP за килл:vampireKills;+$50 за каждый килл:bountyKills;Оружие не даёт розыск:pacifistGuns;Шоковые пули (стан):stunRounds;Слоу-мо на каждом килле:slowmoKills;Огромные пули:bigBullets;Рикошет от стен:ricochet;ГОЛДА самонаводится:goldaHoming;Гранаты +2 отскока:grenadeBounce;РПГ быстрее:rpgFast');
MT('Движение', 'Бесконечная выносливость:infStamina;Супер-скорость ×1.6:superSpeed;Быстрый шаг ×1.25:fastWalk;Лунная гравитация:moonGravity;Тройной прыжок:tripleJump;Без урона от падения:noFallDamage;No-clip сквозь здания:noclip;Призрачные машины:ghostCars;Магнит кошельков:magnetPickups;Бесконечный бензин:infFuel;Автозаправка:autoRefuel;Шипы не страшны:tireProof;Турбо-авто всех:turboCars;Король дрифта:driftKing');
MT('Мир', 'Вечный дождь:rainForce;Без дождя:rainNever;Вечная ночь:nightLock;Вечный день:dayLock;Время ×4:timeFast;Время ×0.5:timeSlow;Заморозить время:timeFreeze;Без трафика:noTraffic;Плотный трафик (+10):denseTraffic;Без пешеходов:noPeds;Толпы пешеходов (+30):densePeds;Все паникуют:panicAll;Зонты у всех:umbrellaAll;Телефоны у всех:phonesAll;Копы не стреляют:friendlyCops;Супер-копы:superCops;Вертолёт с 1★:heliAlways;Без блокпостов:noRoadblocks;Без шипов:spikesOff;Фонтаны из гидрантов:hydrantParty;Фонари днём:lampsDay;Выключить фонари:lampsOff;Частые молнии:lightningOften;Без тумана:fogOff');
MT('Графика', 'Выкл. блум:bloomOff;Выкл. зерно:grainOff;Выкл. сканлайны:scanlinesOff;Выкл. виньетку:vignetteOff;Тени High:shadowsHigh;Пикселизация PS1:pixelate;Большая голова:bigHead;Мини-игрок:tinyPlayer;Гигант-игрок:giantPlayer;Призрачный игрок:ghostPlayer;Плащ всегда:capeAlways;Золотой шлейф:goldTrail;Неон-шлейф:neonTrail;Конфетти за киллы:confettiKills;Авто-фейерверки:fireworksAuto;Диско-город:discoCity');
MT('Камера', 'Без тряски камеры:camShakeOff;Широкий FOV:fovWide;Узкий FOV:fovNarrow;Камера сверху:camTop;Камера далеко:camFarLock;Камера близко:camNearLock;Авто-орбита (фото):autoOrbit;Прицел всегда:crosshairAlways');
MT('Звук', 'Без музыки:musicOff;Без эмбиента:ambientOff;Без сирен:sirenOff;Без шагов:footstepsOff;Без озвучки:speechOff;Без двигателя:engineOff;Авто-радио в авто:radioAuto;Бас-буст двигателя:bassBoost');
MT('Мемы', 'Мем-режим:memeMode;Реакции NPC:npcReactions;Большие пузыри:bubblesBig;Без пузырей:bubblesOff;Радар пасхалок:eggRadar;Все — тиктокеры:tiktokAll;Паджерик сам кричит:autoHorn;● REC всегда:recBadge;Мем-плашки событий:memePlates;Сленг прохожих:slangPeds');
MT('Армия', 'Армия 42 активна:armyActive;Скан 42 (строй):armyChant;Армия атакует врагов:armyAttack;Золотая армия:armyGold;Элитная армия ×2 урон:armyElite;Армия прикрывает от пуль:armyShield;Быстрый марш:armyFast;Плотный строй:armyTight;Авиаудар без КД:airstrikeFast;Подкрепление без КД:reinforceFast;Бесконечный конвой:convoyAlways;Тяжёлая техника в трафике:heavyTraffic');
MT('Игрок', 'Бессмертие GOD:godImm;Бесконечные деньги:godMoney;Броня не тратится:infArmor;Быстрая регенерация:regenFast;Синие лазеры:laserBlue;Широкие лазеры:laserWide;Лазеры всегда при L:laserAlways;Соник-бум прыжка:sonicJump;Волна ×2 урон:wavePower;Волна без КД:waveFast;Bullet Time 10с:btLong;Bullet Time без КД:btFree');
MT('Транспорт', 'Все авто — внедорожники:offroadAll;Лодка-режим (вода):boatMode;Мелодичный гудок:hornMelody;Нитро-пламя:nitroFlames;Авто-ремонт авто:autoRepair;Такси ×2 награда:taxiDouble');
MT('Районы 42', 'Война за районы:turfWars;Дань ×2:turfIncomeX2;Без волн банд:turfNoWaves;Полиция жёстче:policeBrutal;Вертолёт стреляет:heliShoots');
MT('BEAT DRIVE', 'Ритм-бонусы:beatOn;Широкое окно доли:beatAssist;Ритм без сброса:beatKeep');
MA('Спавн', 'Паджерик:spawnPajero;Спорткар:spawnSport;Мото:spawnMoto;Седан:spawnSedan;Такси:spawnTaxi;Пикап:spawnPickup;Коп (1★):spawnCop;Вертолёт (4★):spawnHeli;БТР:spawnBtr;Танк:spawnTank;УАЗ:spawnUaz;Конвой:spawnConvoy;Лимузин:spawnLimo;Призвать Армию 42:armyOn;Распустить армию:armyOff;ГОЛДА ×5:giveGolda;Все оружия:giveAll;Аптечка +50HP:heal;Броня 100:armor;+$10 000:cash10k;+$1 000 000:cash1m;Починить авто:repair;Полный бак:fuel');
MA('ТП', 'Убежище:tpSafe;Спальник:tpSleep;Клуб:tpClub;Порт:tpPort;Банк:tpBank;SLAY Арена:tpArena;Штаб 42:tpHQ;АЗС 1:tpGas1;АЗС 2:tpGas2;Больница:tpHosp;Гараж:tpGarage;Diner:tpDiner;Ammu:tpAmmu;Промзона:tpFactory;Полигон:tpBase;Трасса:tpHighway;Случайно:tpRand;К цели миссии:tpMission');
MA('Эффекты', 'Волна (K):wave;Bullet Time (X):bt;Полёт (G):fly;Лазеры (L):laser;Сигнал (H):horn;Эмоут (T):emo;Взрыв рядом:boom;Фейерверк:firework;Конфетти:confetti;Диско-волна:disco;Соник-кольцо:sonic;Дождь вкл/выкл:rain;Авиаудар (N):airstrike;Подкрепление (J):reinforce');
MA('Розыск', 'Сброс розыска:w0;Розыск 1★:w1;Розыск 3★:w3;Розыск 5★:w5;Убрать всех копов:clearCops;Сброс поиска:clearSearch');
MA('Время', 'Утро:tDawn;Полдень:tNoon;Закат:tDusk;Полночь:tNight');
MA('Стиль', 'NEON:sNeon;МУЛЬТ:sToon;RTX:sRtx;VHS:sVhs;НУАР:sNoir;СЕЛ:sCel;КИБЕР:sCyber;PS1:sPs1;ЗАКАТ 42:sSunset');
MA('Гонки', 'NEON SPRINT меню:raceMenu;Гонка BAY LOOP:raceBay;Гонка PORT RUN:racePort;Гонка VICE RING:raceRing;Гонка POLYGON RING:racePolygon;Стоп гонки:raceStop');
MA('Районы', 'Захватить район:turfCap;Сбросить районы:turfReset;Собрать дань:turfCash;Волна банд:turfWave');
MA('Прочее', 'Мем-режим вкл/выкл:meme;Случайный костюм:randFit;След. радиостанция:radio;Сохранить:save;Скриншот PNG:shot;К Пятёрке + армия:pyat;Скан 42 (залп):chant;Сброс тумблеров:reset');
MECH.filter(m => m.t === 't').forEach(m => { DEFAULT_FLAGS[m.f] = false; });
['godAmmo', 'noWanted', 'laserOn'].forEach(f => { DEFAULT_FLAGS[f] = false; });
Object.assign(DEFAULT_FLAGS, { npcReactions: true, armyChant: true, armyAttack: true, autoHorn: true, memePlates: true, turfWars: true, beatOn: true });

/* ===== УТИЛИТЫ ===== */
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const lerp = (a, b, t) => a + (b - a) * t;
export const fin = (v, d = 0) => Number.isFinite(+v) ? +v : d;
export const rnd = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
export const rint = (a, b) => Math.floor(a + Math.random() * (b - a + 1));
export const pick = arr => arr[Math.floor(Math.random() * arr.length)];
export const angleDiff = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
export const dist = (ax, ay, bx, by) => Math.hypot(bx - ax, by - ay);
export const rectHit = (px, py, r, b) => px + r > b.x && px - r < b.x + b.w && py + r > b.y && py - r < b.y + b.h;
export const fmt = n => '$' + Math.round(n).toLocaleString('ru-RU');
export function hash2(x, y, s = 0) { let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 2147483647)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
export function makeRng(seed) { let a = seed >>> 0; return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/* ===== ШИНА СОБЫТИЙ UI ===== */
const listeners = new Map();
export const bus = {
  on(evt, fn) { if (!listeners.has(evt)) listeners.set(evt, []); listeners.get(evt).push(fn); return () => { const a = listeners.get(evt); const i = a.indexOf(fn); if (i >= 0) a.splice(i, 1); }; },
  emit(evt, data) { const a = listeners.get(evt); if (a) for (const fn of a) { try { fn(data); } catch (e) { console.error('bus', evt, e); } } }
};
export const toast = (text, color = COLORS.cyan) => bus.emit('toast', { text, color });
export const bubble = (x, y, text, cls = '', ttl = 2.2, z = 0) => bus.emit('bubble', { x, y, text, cls, ttl, z });
export const sfx = type => bus.emit('sfx', type);
export const memePop = text => bus.emit('meme', text);
export const killAdd = text => bus.emit('kill', text);

/* ===== НАСТРОЙКИ / ПРОГРЕСС ===== */
const coarseDefault = typeof matchMedia !== 'undefined' && matchMedia('(pointer:coarse)').matches;
export const settings = { quality: coarseDefault ? 'med' : 'high', diff: 'normal', vol: 0.6, muted: false, mode: '2d', style: 'neon', censor: false, vibe: true, outfit: 'vice' };
export const stats = { cashEarned: 0, missionsDone: 0, arrests: 0, deaths: 0, carsStolen: 0, clubTips: 0, taxiStreak: 0, kills: 0, racesWon: 0, turfsTaken: 0, beatPerfect: 0, convoyLooted: 0, eggs: 0, airstrikes: 0, reinforcements: 0 };
export const records = { race: {}, beatCombo: 0, turfs: 0 };
export const flags = Object.assign({}, DEFAULT_FLAGS);
export function resetFlags() { Object.keys(flags).forEach(k => delete flags[k]); Object.assign(flags, DEFAULT_FLAGS); }

export function loadRecords() { try { const d = JSON.parse(localStorage.getItem(REC_KEY) || 'null'); if (d && typeof d === 'object') Object.assign(records, d); } catch (e) { /* ignore */ } }
export function saveRecords() { try { localStorage.setItem(REC_KEY, JSON.stringify({ race: records.race, beatCombo: records.beatCombo, turfs: records.turfs })); } catch (e) { /* ignore */ } }

/* ===== СОСТОЯНИЕ ИГРЫ ===== */
export const game = {
  phase: 'title',          // title | modesel | play | pause | dialog | banner | wheel | photo
  mode: '2d',              // 2d | 3d
  switching: false, transitioning: false, threeAvailable: true, threeReady: false,
  time: 0, worldTime: DAY_LEN * 0.58, lastFrame: 0, fps: 60,
  styleDirty: true, mapDirty: true, activeTab: 'map',
  prevPhase: 'play', photoMode: false, photoFilter: 'none',
  replayMissionId: null, attractT: 0
};
export const weather = { raining: false, timer: 50, wetTimer: 0, lightning: 0, foggy: false };
export const timers = {
  hitStop: 0, slowMo: 0, btTimer: 0, btCd: 0, waveCd: 0, sonicCd: 0, airstrikeCd: 0, reinforceCd: 0,
  killStreak: 0, streakT: 0, explodeChain: 0, explodeChainT: 0, driftTime: 0, hudT: 0, saveT: 0,
  airstrikeWarnT: 0, convoySpawnT: 12, bossWarnT: 0, lastDamageT: 0, autosaveT: 0, lightningT: 0, beatT: 0,
  taxiT: 0, heliBlind: 0, hitMarkerT: 0, flashT: 0, driftScore: 0, missionTime: 0
};
export const police = { spawnCd: 0, footCd: 0, rbCd: 0, searchT: 0, bustedT: 0 };
export const beat = { phase: 0, active: false, combo: 0, mult: 1, flash: 0, lastHit: -9, idx: 0 };
export const heli = { active: false, x: 9000, y: 8800, angle: 0, hp: 260, shootCd: 0, rotor: 0, blindT: 0, targetX: 9000, targetY: 8800 };
export const camera = { x: 9000, y: 9690, shake: 0, zoom: 1, targetZoom: 1 };
export const photoCam = { yaw: 0.6, pitch: 0.35, dist: 14, orbit: false, t: 0 };
export const input = { keys: {}, mouseX: 640, mouseY: 360, mouseDown: false, rightDown: false, joyX: 0, joyY: 0, touchFire: false, touchBrake: false, touchSprint: false, touchAim: false, camYaw: 0, camPitch: 0.36, pointerLocked: false, wheel: 0 };
export const session = { missionData: null, race: null, taxiRace: null, bouncerGig: null, convoyTag: null, lastConvoyT: 0, forceConvoy: false };
export const eggsFound = [];

export const player = {
  x: 9000, y: 9690, z: 0, vz: 0, angle: 0, aimAngle: 0, hp: 100, maxHp: 100, armor: 50, stamina: 100, maxStamina: 100, exhausted: false,
  money: 500, ownedWeapons: ['fists'], weaponId: 'fists', ammo: {}, mag: {}, vip: false, vipIncomeTimer: 0, clubTips: 0, freeDrink: false, clubRep: 0,
  vehicle: null, fireCd: 0, punchAnim: 0, punchT: 0, walkPhase: 0, moving: false, sprinting: false, comboIdx: 0, comboT: 0, chargeT: 0, charging: false,
  recoil: 0, spinVal: 0, emoteT: 0, emoteType: 0, flying: false, boosting: false, wasFlying: false, laserActive: false, laserHit: null,
  jumpsLeft: 2, jumpQueued: false, reloadT: 0, reloadId: null, drunkTimer: 0, regenTimer: 0, wanted: 0, heat: 0, escapeTimer: 0, bustedTimer: 0,
  activeMission: null, stepT: 0, nearInteract: null, reactionCd: 0, outfit: 'vice', lastDamage: 0, kills: 0, crouch: false, spawnProtect: 0,
  laserCd: 0, waveAnim: 0, specialT: 0, baseHeatT: 0, landT: 0, airT: 0, driveAnim: 0, taxiCombo: 0, hitDir: 0, radarT: 0, completedMissions: []
};
export function resetPlayerRuntime(keepProgress) {
  Object.assign(player, {
    x: 9000, y: 9690, z: 0, vz: 0, angle: 0, aimAngle: 0, hp: 100, armor: 50, stamina: 100, exhausted: false, vehicle: null, fireCd: 0, punchAnim: 0, punchT: 0,
    walkPhase: 0, moving: false, sprinting: false, comboIdx: 0, comboT: 0, chargeT: 0, charging: false, recoil: 0, spinVal: 0, emoteT: 0, emoteType: 0,
    flying: false, boosting: false, wasFlying: false, laserActive: false, laserHit: null, jumpsLeft: 2, jumpQueued: false, reloadT: 0, reloadId: null,
    drunkTimer: 0, regenTimer: 0, wanted: 0, heat: 0, escapeTimer: 0, bustedTimer: 0, activeMission: null, nearInteract: null, reactionCd: 0,
    lastDamage: 0, kills: 0, crouch: false, spawnProtect: 0, laserCd: 0, waveAnim: 0, specialT: 0, baseHeatT: 0, landT: 0, airT: 0, driveAnim: 0, taxiCombo: 0
  });
  if (!keepProgress) {
    Object.assign(player, { money: 500, ownedWeapons: ['fists'], weaponId: 'fists', ammo: {}, mag: {}, vip: false, vipIncomeTimer: 0, clubTips: 0, freeDrink: false, clubRep: 0, completedMissions: [], outfit: 'vice' });
    settings.outfit = 'vice';
    eggsFound.length = 0;
    Object.assign(stats, { cashEarned: 0, missionsDone: 0, arrests: 0, deaths: 0, carsStolen: 0, clubTips: 0, taxiStreak: 0, kills: 0, racesWon: 0, turfsTaken: 0, beatPerfect: 0, convoyLooted: 0, eggs: 0, airstrikes: 0, reinforcements: 0 });
    Object.assign(records, { race: {}, beatCombo: 0, turfs: 0 });
  }
}

/* ===== МАССИВЫ СУЩНОСТЕЙ (мутируем только на месте) ===== */
export const vehicles = [], peds = [], cops = [], footCops = [], roadblocks = [], army = [];
export const bullets = [], projectiles = [], particles = [], decals = [], shells = [], slashes = [], fires = [], shockwaves = [], skidMarks = [], tracers = [], airstrikes = [];

export function getActiveWeapon() { return WEAPONS.find(w => w.id === player.weaponId) || WEAPONS[0]; }
export function weaponById(id) { return WEAPONS.find(w => w.id === id) || WEAPONS[0]; }

/* ===== СОХРАНЕНИЕ ===== */
function migrateIds(arr) { return (arr || []).map(id => id === 'smg' ? 'micro' : id === 'shotgun' ? 'pump' : id).filter(id => WEAPONS.some(w => w.id === id)); }
export function migrateSave(d) {
  if (!d || typeof d !== 'object') return null;
  if (!d.version || d.version < 2) {
    const owned = ['fists']; if (d.hasPistol) owned.push('pistol');
    return { version: SAVE_VERSION, money: fin(d.money, 500), ownedWeapons: owned, weaponId: d.hasPistol ? 'pistol' : 'fists', ammo: { pistol: typeof d.ammo === 'number' ? d.ammo : 0 }, mag: {}, vip: !!d.vip, completedMissions: Array.isArray(d.completedMissions) ? d.completedMissions : [], mode: '2d', outfit: 'vice', eggsFound: [], stats: d.stats || {}, settings: d.settings || {}, flags: {}, turfs: d.turfs || [], records: d.records || {} };
  }
  const owned = migrateIds(d.ownedWeapons || ['fists']);
  const wid = migrateIds([d.weaponId || 'fists'])[0] || 'fists';
  const turfsPrev = Array.isArray(d.turfs) ? d.turfs.map(t => t.id === 'down' ? Object.assign({}, t, { id: 'center' }) : t.id === 'beach' ? Object.assign({}, t, { id: 'sleep' }) : t) : [];
  return Object.assign({}, d, { version: SAVE_VERSION, ownedWeapons: owned.length ? owned : ['fists'], weaponId: wid, ammo: d.ammo || {}, mag: d.mag || {}, outfit: d.outfit || 'vice', eggsFound: Array.isArray(d.eggsFound) ? d.eggsFound : [], flags: d.flags || {}, turfs: turfsPrev, stats: d.stats || {}, settings: d.settings || {}, records: d.records || {} });
}
export function buildSaveObj() {
  return {
    version: SAVE_VERSION, money: Math.round(player.money), hp: Math.round(player.hp), armor: Math.round(player.armor), x: Math.round(player.x), y: Math.round(player.y),
    ownedWeapons: player.ownedWeapons, weaponId: player.weaponId, ammo: player.ammo, mag: player.mag, vip: player.vip, clubTips: player.clubTips, freeDrink: player.freeDrink,
    clubRep: player.clubRep, completedMissions: player.completedMissions, mode: game.mode, outfit: player.outfit, eggsFound, stats, settings, flags,
    turfs: turfs.map(t => ({ id: t.id, control: Math.round(t.control), captured: t.captured, bank: Math.round(t.bank) })), records, worldTime: game.worldTime
  };
}
export function saveGame() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(buildSaveObj())); return true; } catch (e) { return false; } }
export function loadSave() {
  try {
    const raw = localStorage.getItem(SAVE_KEY) || localStorage.getItem(LEGACY_SAVE_KEY) || localStorage.getItem('neon_vice_save_v1');
    if (!raw) return null; return migrateSave(JSON.parse(raw));
  } catch (e) { return null; }
}
export function applySaveData(d) {
  if (!d) return false;
  player.money = Math.max(0, fin(d.money, 500)); player.hp = clamp(fin(d.hp, 100), 1, 100); player.armor = clamp(fin(d.armor, 50), 0, 100);
  if (Number.isFinite(d.x) && Number.isFinite(d.y)) { player.x = clamp(d.x, 200, WORLD_W - 200); player.y = clamp(d.y, 200, WORLD_H - 200); camera.x = player.x; camera.y = player.y; }
  player.ownedWeapons = Array.isArray(d.ownedWeapons) && d.ownedWeapons.length ? migrateIds(d.ownedWeapons) : ['fists'];
  if (!player.ownedWeapons.includes('fists')) player.ownedWeapons.unshift('fists');
  player.ammo = {}; player.mag = {};
  for (const id of Object.keys(d.ammo || {})) { const nid = id === 'smg' ? 'micro' : id === 'shotgun' ? 'pump' : id; player.ammo[nid] = fin(d.ammo[id], 0); }
  for (const id of Object.keys(d.mag || {})) { const nid = id === 'smg' ? 'micro' : id === 'shotgun' ? 'pump' : id; player.mag[nid] = fin(d.mag[id], 0); }
  player.weaponId = player.ownedWeapons.includes(d.weaponId) ? d.weaponId : 'fists';
  player.ownedWeapons.forEach(id => { const w = weaponById(id); if (w.mag && player.mag[id] === undefined) player.mag[id] = w.mag; });
  player.vip = !!d.vip; player.clubTips = fin(d.clubTips, 0); player.freeDrink = !!d.freeDrink; player.clubRep = fin(d.clubRep, 0);
  player.completedMissions = Array.isArray(d.completedMissions) ? d.completedMissions.filter(id => MISSIONS.some(m => m.id === id)) : [];
  player.outfit = OUTFITS.some(o => o.id === d.outfit) ? d.outfit : 'vice'; settings.outfit = player.outfit;
  eggsFound.length = 0; if (Array.isArray(d.eggsFound)) d.eggsFound.filter(i => EGG_IDS.includes(i)).forEach(i => eggsFound.push(i));
  if (d.stats) Object.keys(stats).forEach(k => { if (Number.isFinite(+d.stats[k])) stats[k] = +d.stats[k]; });
  if (d.settings) { ['quality', 'diff', 'vol', 'muted', 'mode', 'style', 'censor', 'vibe'].forEach(k => { if (d.settings[k] !== undefined) settings[k] = d.settings[k]; }); }
  if (d.settings && OUTFITS.some(o => o.id === d.settings.outfit)) settings.outfit = d.settings.outfit;
  if (!STYLES.some(s => s[0] === settings.style)) settings.style = 'neon';
  if (d.records) { if (d.records.race) records.race = Object.assign({}, d.records.race); if (Number.isFinite(+d.records.beatCombo)) records.beatCombo = +d.records.beatCombo; if (Number.isFinite(+d.records.turfs)) records.turfs = +d.records.turfs; }
  if (Array.isArray(d.turfs)) d.turfs.forEach(s => { const t = turfs.find(q => q.id === (s.id === 'down' ? 'center' : s.id === 'beach' ? 'sleep' : s.id)); if (t) { t.control = clamp(fin(s.control, 0), 0, 100); t.captured = !!s.captured; t.bank = fin(s.bank, 0); } });
  resetFlags(); if (d.flags) Object.keys(DEFAULT_FLAGS).forEach(k => { if (typeof d.flags[k] === 'boolean') flags[k] = d.flags[k]; });
  flags.armyActive = false; army.length = 0;
  if (Number.isFinite(+d.worldTime)) game.worldTime = +d.worldTime;
  settings.mode = d.mode === '3d' ? '3d' : '2d';
  return true;
}

/* ===== РАЙОНЫ (runtime) ===== */
export const turfs = TURF_DEF.map(t => Object.assign({}, t, { control: 0, captured: false, waveCd: 30, bank: 0, wave: 0 }));
export function resetTurfs() { turfs.forEach((t, i) => { const d = TURF_DEF[i]; Object.assign(t, d, { control: 0, captured: false, waveCd: 30, bank: 0, wave: 0 }); }); }

if (typeof window !== 'undefined') { window.NEON_VICE_STATE = { game, player, settings, flags, WORLD_W, WORLD_H }; }
