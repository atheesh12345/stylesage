// Generates the flat-lay garment illustrations used by the public demo (frontend/public/demo/*.svg).
// Original artwork drawn from code, so it can be published with the project.
// Run: node scripts/demo-art.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '../frontend/public/demo');
mkdirSync(OUT, { recursive: true });

// ---------- colour helpers ----------
const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const toHex = (rgb) => '#' + rgb.map((v) => clamp(v).toString(16).padStart(2, '0')).join('');
const shade = (h, f) => toHex(hex(h).map((v) => (f < 0 ? v * (1 + f) : v + (255 - v) * f)));

// ---------- fills (SVG patterns) ----------
function fill(id, spec) {
  const { base, kind, accent = '#ffffff', size = 36 } = spec;
  const defs = [];
  let ref = base;
  const pat = (w, h, body) => {
    defs.push(`<pattern id="${id}" width="${w}" height="${h}" patternUnits="userSpaceOnUse"><rect width="${w}" height="${h}" fill="${base}"/>${body}</pattern>`);
    ref = `url(#${id})`;
  };
  switch (kind) {
    case 'stripes': pat(size, size, `<rect y="${size * 0.62}" width="${size}" height="${size * 0.38}" fill="${accent}"/>`); break;
    case 'pinstripe': pat(size, size, `<rect x="${size / 2}" width="2" height="${size}" fill="${accent}" opacity=".7"/>`); break;
    case 'checks': pat(size, size, `<rect width="${size * 0.4}" height="${size}" fill="${accent}" opacity=".45"/><rect width="${size}" height="${size * 0.4}" fill="${accent}" opacity=".45"/>`); break;
    case 'denim': pat(8, 8, `<path d="M-2 10 L10 -2 M-2 2 L2 -2 M6 10 L10 6" stroke="${shade(base, 0.18)}" stroke-width="2"/>`); break;
    case 'knit': pat(14, 14, `<path d="M3 0 V14 M10 0 V14" stroke="${shade(base, -0.12)}" stroke-width="3"/>`); break;
    case 'twill': pat(10, 10, `<path d="M0 10 L10 0" stroke="${shade(base, -0.08)}" stroke-width="1.5"/>`); break;
    case 'floral': pat(90, 90, [[20, 22], [65, 55], [35, 75], [80, 12]].map(([x, y], i) =>
      `<g transform="translate(${x} ${y}) rotate(${i * 35})">${[0, 72, 144, 216, 288].map((a) => `<ellipse rx="5" ry="9" cy="-8" fill="${accent}" transform="rotate(${a})"/>`).join('')}<circle r="4" fill="${spec.center ?? '#ffd166'}"/></g>`).join('') +
      `<path d="M48 30 q10 -12 20 0" stroke="${spec.leaf ?? shade(base, 0.35)}" stroke-width="3" fill="none"/>`); break;
    case 'motif': pat(48, 48, `<path d="M24 14 l6 10 -6 10 -6 -10z" fill="${accent}" opacity=".85"/><circle cx="0" cy="0" r="3" fill="${accent}"/><circle cx="48" cy="48" r="3" fill="${accent}"/>`); break;
    case 'quilt': pat(60, 40, `<path d="M0 39 H60" stroke="${shade(base, -0.25)}" stroke-width="2"/><path d="M0 4 H60" stroke="${shade(base, 0.12)}" stroke-width="3"/>`); break;
    default: break;
  }
  return { defs: defs.join(''), ref };
}

// ---------- garment shapes (viewBox 600×720) ----------
const SHAPES = {
  tee: 'M190 70 L250 50 Q300 95 350 50 L410 70 L560 175 L505 275 L450 240 L450 680 L150 680 L150 240 L95 275 L40 175 Z',
  longsleeve: 'M190 70 L250 50 Q300 92 350 50 L410 70 Q470 95 500 170 L585 560 L515 580 L450 300 L450 680 L150 680 L150 300 L85 580 L15 560 L100 170 Q130 95 190 70 Z',
  kurta: 'M200 60 L260 45 L300 75 L340 45 L400 60 Q460 85 485 160 L560 520 L495 540 L440 300 L455 700 L145 700 L160 300 L105 540 L40 520 L115 160 Q140 85 200 60 Z',
  pants: 'M150 40 L450 40 L475 690 L330 690 L300 250 L270 690 L125 690 Z',
  joggers: 'M150 40 L450 40 L470 640 Q472 690 420 690 L345 690 Q330 660 330 630 L300 250 L270 630 Q270 660 255 690 L180 690 Q128 690 130 640 Z',
  shorts: 'M150 40 L450 40 L495 440 L330 460 L300 250 L270 460 L105 440 Z',
  dress: 'M220 50 L265 40 Q300 85 335 40 L380 50 L430 130 L395 160 L380 300 Q470 500 540 690 L60 690 Q130 500 220 300 L205 160 L170 130 Z',
  saree: 'M120 60 L380 60 Q470 70 520 140 L560 300 Q520 330 470 300 L470 690 L130 690 Z',
  blazer: 'M195 55 L255 40 L300 250 L345 40 L405 55 Q470 80 495 160 L575 600 L505 615 L450 300 L460 690 L140 690 L150 300 L95 615 L25 600 L105 160 Q130 80 195 55 Z',
  jacket: 'M190 60 L255 45 Q300 70 345 45 L410 60 Q470 85 495 160 L575 560 L505 575 L450 300 L455 620 L145 620 L150 300 L95 575 L25 560 L105 160 Q130 85 190 60 Z',
  coat: 'M195 50 L260 35 L300 200 L340 35 L405 50 Q470 78 495 160 L575 610 L505 625 L455 320 L470 705 L130 705 L145 320 L95 625 L25 610 L105 160 Q130 78 195 50 Z',
};

// ---------- details drawn on top ----------
const line = (d, c, w = 3, extra = '') => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${extra}/>`;
const stitch = (d, c) => line(d, c, 2, 'stroke-dasharray="6 6" opacity=".7"');
const button = (x, y, c, r = 7) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}" stroke="${shade(c, -0.3)}" stroke-width="1.5"/>`;

function garmentSvg(shape, spec, details = () => '') {
  const f = fill('f', spec);
  const edge = shade(spec.base, -0.35);
  const path = SHAPES[shape];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 720" width="600" height="720">
<defs>${f.defs}
<linearGradient id="shade" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".18"/><stop offset=".55" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".18"/></linearGradient>
<filter id="drop" x="-10%" y="-10%" width="120%" height="125%"><feDropShadow dx="0" dy="8" stdDeviation="9" flood-opacity=".22"/></filter>
<clipPath id="clip"><path d="${path}"/></clipPath></defs>
<g filter="url(#drop)"><path d="${path}" fill="${f.ref}"/></g>
<g clip-path="url(#clip)">${details(spec, edge)}<rect width="600" height="720" fill="url(#shade)"/></g>
<path d="${path}" fill="none" stroke="${edge}" stroke-width="3" stroke-linejoin="round"/>
</svg>`;
}

// Garment-specific details.
const D = {
  crew: (s, e) => line('M250 50 Q300 100 350 50', e, 6) + stitch('M150 655 H450 M95 270 L150 240 M505 270 L450 240', e),
  graphic: (s, e) => D.crew(s, e) + `<g transform="translate(300 300)"><circle r="62" fill="${s.accent}"/><path d="M-62 30 L-20 -20 L10 15 L30 -5 L62 30 Z" fill="${shade(s.base, 0.25)}"/><circle cx="25" cy="-28" r="12" fill="#ffd166"/></g>`,
  shirt: (s, e) => line('M250 50 L285 115 L300 95 L315 115 L350 50', e, 4) + `<path d="M250 50 L285 115 L300 95 Z M350 50 L315 115 L300 95 Z" fill="${shade(s.base, 0.08)}" stroke="${e}" stroke-width="3"/>` +
    line('M300 100 V680', e, 3) + [170, 260, 350, 440, 530, 620].map((y) => button(312, y, s.buttons ?? '#f5f5f5')).join('') + stitch('M190 150 h70 v70 h-70z', e) + stitch('M535 520 L505 530 M65 520 L95 530', e),
  polo: (s, e) => `<path d="M245 52 L280 100 L300 85 L320 100 L355 52 Q300 75 245 52 Z" fill="${shade(s.base, -0.08)}" stroke="${e}" stroke-width="3"/>` + line('M300 88 V200', e, 3) + [120, 160].map((y) => button(310, y, '#f0f0f0', 6)).join('') + stitch('M150 655 H450', e),
  kurta: (s, e) => line('M260 45 Q300 70 340 45', e, 5) + `<rect x="288" y="65" width="24" height="230" fill="${s.accent}" opacity=".9"/>` + [110, 160, 210, 260].map((y) => button(300, y, '#e7c66b', 6)).join('') +
    `<path d="M145 640 H455" stroke="${s.accent}" stroke-width="22"/>` + line('M160 560 L170 700 M440 560 L430 700', e, 3),
  sweater: (s, e) => `<path d="M245 52 Q300 105 355 52" fill="none" stroke="${shade(s.base, -0.15)}" stroke-width="16"/>` + `<rect x="150" y="630" width="300" height="50" fill="${shade(s.base, -0.12)}"/>` + `<path d="M515 580 L585 560 L575 520 L505 540 Z M85 580 L15 560 L25 520 L95 540 Z" fill="${shade(s.base, -0.12)}"/>`,
  jeans: (s, e) => `<rect x="150" y="40" width="300" height="48" fill="${shade(s.base, -0.1)}" stroke="${e}" stroke-width="3"/>` + button(300, 64, '#c9a227', 9) +
    stitch('M300 88 V230 M300 230 Q285 250 270 240', s.thread ?? '#d9a441') + stitch('M160 110 Q200 160 245 100 M440 110 Q400 160 355 100', s.thread ?? '#d9a441') +
    [175, 230, 285, 370, 425].map((x) => `<rect x="${x}" y="34" width="10" height="60" rx="3" fill="${shade(s.base, -0.2)}"/>`).join('') + stitch('M130 660 H270 M330 660 H470', s.thread ?? '#d9a441'),
  chinos: (s, e) => `<rect x="150" y="40" width="300" height="44" fill="${shade(s.base, -0.08)}" stroke="${e}" stroke-width="3"/>` + button(300, 62, shade(s.base, -0.4), 8) +
    line('M300 84 V220', e, 2) + line('M165 100 L200 170 M435 100 L400 170', e, 2) + line('M205 90 L200 690 M395 90 L400 690', shade(s.base, -0.12), 2, 'opacity=".8"'),
  joggers: (s, e) => `<rect x="150" y="40" width="300" height="55" fill="${shade(s.base, -0.12)}"/>` + line('M285 95 q-8 40 -18 60 M315 95 q8 40 18 60', '#f2f2f2', 4) +
    `<rect x="130" y="630" width="140" height="58" rx="10" fill="${shade(s.base, -0.12)}"/><rect x="330" y="630" width="140" height="58" rx="10" fill="${shade(s.base, -0.12)}"/>` + line('M152 110 L132 620 M448 110 L468 620', s.accent, 8),
  shorts: (s, e) => D.jeans(s, e).replace(/<path d="M130 660[^>]*>/, '') + stitch('M112 418 L270 436 M330 436 L488 418', s.thread ?? '#d9a441'),
  dress: (s, e) => line('M265 40 Q300 85 335 40', e, 5) + `<path d="M205 290 Q300 315 395 290" stroke="${s.accent2 ?? shade(s.base, -0.25)}" stroke-width="14" fill="none"/>` + line('M200 130 L170 130 M400 130 L430 130', e, 2),
  saree: (s, e) => `<path d="M380 60 Q470 70 520 140 L560 300 Q520 330 470 300 L470 690 L420 690 L420 160 Q400 90 380 60 Z" fill="${shade(s.base, -0.12)}"/>` +
    `<path d="M130 650 H470 V690 H130 Z" fill="${s.accent}"/><path d="M420 160 Q400 90 380 60" stroke="${s.accent}" stroke-width="18" fill="none"/>` +
    `<path d="M470 300 Q520 330 560 300" stroke="${s.accent}" stroke-width="18" fill="none"/>` + [180, 260, 340].map((x) => line(`M${x} 160 Q${x + 10} 420 ${x} 650`, shade(s.base, -0.2), 3, 'opacity=".6"')).join(''),
  blazer: (s, e) => `<path d="M255 40 L300 250 L270 260 L225 120 Z M345 40 L300 250 L330 260 L375 120 Z" fill="${shade(s.base, -0.1)}" stroke="${e}" stroke-width="3"/>` +
    line('M300 250 V690', e, 3) + button(312, 380, shade(s.base, -0.5), 9) + button(312, 470, shade(s.base, -0.5), 9) + line('M175 520 H250 M350 520 H425 M370 230 H420', e, 3),
  denimjacket: (s, e) => `<path d="M255 45 L230 120 L300 110 L370 120 L345 45 Q300 70 255 45 Z" fill="${shade(s.base, -0.1)}" stroke="${e}" stroke-width="3"/>` +
    line('M300 110 V620', e, 3) + [180, 260, 340, 420, 500, 580].map((y) => button(315, y, '#b0893b', 8)).join('') +
    stitch('M180 200 h80 v70 h-80z M340 200 h80 v70 h-80z', '#d9a441') + `<rect x="145" y="570" width="310" height="50" fill="${shade(s.base, -0.08)}"/>` + stitch('M150 340 H450', '#d9a441'),
  coat: (s, e) => `<path d="M260 35 L300 200 L272 212 L232 100 Z M340 35 L300 200 L328 212 L368 100 Z" fill="${shade(s.base, -0.12)}" stroke="${e}" stroke-width="3"/>` +
    line('M300 200 V705', e, 3) + [280, 360, 440, 520].map((y) => button(285, y, shade(s.base, -0.45), 9) + button(330, y, shade(s.base, -0.45), 9)).join('') + line('M165 470 l70 -10 M435 470 l-70 -10', e, 3),
};

// ---------- shoes & accessories (pairs / small items, viewBox 600×420) ----------
function smallSvg(body, base, h = 420) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 ${h}" width="600" height="${h}"><defs>
<filter id="drop" x="-10%" y="-10%" width="120%" height="130%"><feDropShadow dx="0" dy="8" stdDeviation="8" flood-opacity=".22"/></filter>
<linearGradient id="shade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".25"/><stop offset="1" stop-color="#000" stop-opacity=".15"/></linearGradient></defs>
<g filter="url(#drop)">${body}</g></svg>`;
}
const shoe = (x, flip, s) => {
  const t = `translate(${x} 0) ${flip ? 'scale(-1 1)' : ''}`;
  const e = shade(s.base, -0.35);
  const upper = s.kind === 'loafer'
    ? 'M20 300 Q30 220 120 205 L210 200 Q250 170 270 230 L275 300 Z'
    : s.kind === 'sandal' ? 'M20 300 L270 300 L268 290 L22 290 Z'
    : 'M20 300 Q20 200 90 170 L150 160 Q200 120 250 140 Q275 200 275 300 Z';
  const extra = s.kind === 'sandal'
    ? `<path d="M60 290 Q110 200 170 290 M150 290 Q200 215 245 290" fill="none" stroke="${s.base}" stroke-width="22" stroke-linecap="round"/>`
    : s.kind === 'loafer'
      ? `<path d="M120 215 Q200 200 245 205" stroke="${e}" stroke-width="4" fill="none"/><rect x="150" y="225" width="70" height="16" rx="6" fill="${shade(s.base, -0.2)}"/>`
      : `<path d="M150 165 L120 300 M175 160 L150 300" stroke="${s.accent}" stroke-width="10" opacity=".9"/>` + [175, 195, 215].map((y, i) => `<path d="M${165 + i * 8} ${y - 10} l40 -8" stroke="#fafafa" stroke-width="6" stroke-linecap="round"/>`).join('');
  return `<g transform="${t}"><path d="${upper}" fill="${s.base}" stroke="${e}" stroke-width="3"/>${extra}
<path d="M12 300 L283 300 Q285 330 255 335 L30 335 Q8 330 12 300 Z" fill="${s.sole}" stroke="${shade(s.sole, -0.3)}" stroke-width="3"/>
<path d="${upper}" fill="url(#shade)"/></g>`;
};
const shoesSvg = (s) => smallSvg(shoe(15, false, s) + shoe(585, true, s), s.base);

const watchSvg = (s) => smallSvg(`<rect x="255" y="20" width="90" height="380" rx="30" fill="${s.strap}"/>
${[60, 100, 300, 340].map((y) => `<rect x="285" y="${y}" width="30" height="8" rx="4" fill="${shade(s.strap, -0.3)}"/>`).join('')}
<circle cx="300" cy="210" r="95" fill="${s.base}" stroke="${shade(s.base, -0.3)}" stroke-width="8"/><circle cx="300" cy="210" r="78" fill="${s.dial}"/>
${Array.from({ length: 12 }, (_, i) => `<rect x="297" y="140" width="6" height="${i % 3 ? 10 : 18}" fill="${s.base}" transform="rotate(${i * 30} 300 210)"/>`).join('')}
<path d="M300 210 L300 160 M300 210 L338 228" stroke="${s.base}" stroke-width="6" stroke-linecap="round"/>`, s.base);

const beltSvg = (s) => smallSvg(`<path d="M120 210 A180 120 0 1 1 480 210 A180 120 0 1 1 120 210 Z" fill="none" stroke="${s.base}" stroke-width="46"/>
<path d="M120 210 A180 120 0 1 1 480 210" fill="none" stroke="${shade(s.base, 0.2)}" stroke-width="3" stroke-dasharray="8 8"/>
<rect x="85" y="165" width="70" height="90" rx="10" fill="none" stroke="${s.buckle}" stroke-width="12"/><rect x="117" y="170" width="8" height="80" fill="${s.buckle}"/>`, s.base);

// ---------- the demo wardrobe ----------
export const ART = {
  'white-oxford': () => garmentSvg('longsleeve', { base: '#f4f4f1', kind: 'twill', buttons: '#ffffff' }, D.shirt),
  'breton-tee': () => garmentSvg('tee', { base: '#1f2f55', kind: 'stripes', accent: '#f2f0ea', size: 44 }, D.crew),
  'olive-polo': () => garmentSvg('tee', { base: '#5b6b2e', kind: 'twill' }, D.polo),
  'black-graphic-tee': () => garmentSvg('tee', { base: '#1c1c1e', accent: '#e4572e' }, D.graphic),
  'linen-shirt': () => garmentSvg('longsleeve', { base: '#a9c8e8', kind: 'twill', buttons: '#ffffff' }, D.shirt),
  'red-check-shirt': () => garmentSvg('longsleeve', { base: '#a61b29', kind: 'checks', accent: '#1b1b1b', size: 64, buttons: '#efe6d8' }, D.shirt),
  'maroon-kurta': () => garmentSvg('kurta', { base: '#7b1e3a', kind: 'motif', accent: '#d9b44a' }, (s, e) => D.kurta({ ...s, accent: '#c89b3c' }, e)),
  'mustard-sweater': () => garmentSvg('longsleeve', { base: '#d9a21b', kind: 'knit' }, D.sweater),
  'indigo-jeans': () => garmentSvg('pants', { base: '#2d4570', kind: 'denim' }, D.jeans),
  'beige-chinos': () => garmentSvg('pants', { base: '#cdb48a', kind: 'twill' }, D.chinos),
  'charcoal-trousers': () => garmentSvg('pants', { base: '#3e4247', kind: 'pinstripe', accent: '#8a8f96', size: 28 }, D.chinos),
  'black-joggers': () => garmentSvg('joggers', { base: '#232326', accent: '#e9e9e9' }, D.joggers),
  'denim-shorts': () => garmentSvg('shorts', { base: '#6d8fbf', kind: 'denim' }, D.shorts),
  'floral-midi-dress': () => garmentSvg('dress', { base: '#20523a', kind: 'floral', accent: '#f4a6b8', center: '#ffd166', leaf: '#7fb069' }, D.dress),
  'red-silk-saree': () => garmentSvg('saree', { base: '#b3122e', kind: 'motif', accent: '#d9b44a' }, D.saree),
  'camel-blazer': () => garmentSvg('blazer', { base: '#c4a072', kind: 'twill' }, D.blazer),
  'denim-jacket': () => garmentSvg('jacket', { base: '#5a7fb3', kind: 'denim' }, D.denimjacket),
  'navy-wool-coat': () => garmentSvg('coat', { base: '#1d2a44', kind: 'twill' }, D.coat),
  'white-sneakers': () => shoesSvg({ base: '#f5f5f2', sole: '#e2e2de', accent: '#9aa0a6' }),
  'brown-loafers': () => shoesSvg({ base: '#6b3f22', sole: '#2d1d12', kind: 'loafer' }),
  'running-shoes': () => shoesSvg({ base: '#2b2d42', sole: '#f1f1f1', accent: '#ef476f' }),
  'tan-sandals': () => shoesSvg({ base: '#b5835a', sole: '#7a5235', kind: 'sandal' }),
  'steel-watch': () => watchSvg({ base: '#b8bcc2', dial: '#14213d', strap: '#8d6e63' }),
  'leather-belt': () => beltSvg({ base: '#4e342e', buckle: '#c9a227' }),
};

for (const [slug, make] of Object.entries(ART)) writeFileSync(join(OUT, `${slug}.svg`), make().replace(/\n/g, ''));
console.log(`Wrote ${Object.keys(ART).length} illustrations to ${OUT}`);
