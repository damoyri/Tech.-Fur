const fs = require('fs');
const strip = s => s.replace(/\/\/ __MAIN_PART[23]__\s*/g, '');
let [m1, m2, m3] = ['m1.txt', 'm2.txt', 'm3.txt'].map(f => fs.readFileSync(f, 'utf8').replace(/^\uFEFF/, ''));
const out = strip(m1) + '\n' + strip(m2) + '\n' + strip(m3);
fs.writeFileSync('main.js', out, 'utf8'); fs.writeFileSync('main.mjs', out, 'utf8');
console.log('main.js bytes', fs.statSync('main.js').size, 'lines', out.split('\n').length);
