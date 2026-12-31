// Full-screen paintings: the fjord in three acts, and the title view. All share one composition,
// so acts can cross-fade in the app without anything jumping.
const k = require('./kit');
const { P, line, mirror, glow, cluster, fire, embers } = k;
const W = 720, H = 1560;

const ACTS = {
  act_1: { p: { ...k.PAL.RIME, sky: ['#1d2a36', '#4a5d69', '#a08a86', '#f0c9a4'], rim: '#ffe4c4', near: '#0f1a21', light: 250 }, ice: '#6f93a0', deep: '#2b4654', snow: 90, mist: 0.35 },
  act_2: { p: { ...k.PAL.RIME, sky: ['#5b7480', '#8fa9b2', '#bccfd3', '#dfeaea'], rim: '#ffffff', near: '#24383f', light: 250 }, ice: '#8fa9b1', deep: '#4b6670', snow: 260, mist: 1 },
  act_3: { p: { ...k.PAL.RIME, sky: ['#040a12', '#0b2230', '#1b4a50', '#5f8f80'], rim: '#a5ffd8', near: '#03080c', light: 250 }, ice: '#33606a', deep: '#081a22', snow: 60, mist: 0.4, broken: true, aurora: true },
};

const range = (r, y, amp, step, c, o) => P(k.ridge(r, y, amp, step, W, H, 0.35), c, `opacity="${o}"`);
const keepWall = (c, edge) => {
  let d = `M-20 ${H} L-20 1330`;
  for (let x = -20; x < W; x += 74) d += ` L${x} 1296 L${x + 44} 1296 L${x + 44} 1330 L${x + 74} 1330`;
  d += ` L${W + 20} 1330 L${W + 20} ${H}Z`;
  let o = k.relief(P(d, c));
  for (let y = 1366; y < H; y += 44) o += line(`M-10 ${y} L${W + 10} ${y}`, '#00000055', 3);
  return o;
};

function battlefield({ p, ice, deep, snow, mist, broken, aurora }) {
  const r = k.rng('fjord');
  let o = `<rect width="${W}" height="${H}" fill="url(#skyT)"/><rect width="${W}" height="620" filter="url(#clouds)" opacity=".45" mask="url(#veilUp)"/>`;
  o += glow(500, 250, 300, 'halo', 0.9);
  if (aurora) o += [0, 1, 2].map((i) => `<g filter="url(#b14)" opacity="${0.55 - i * 0.12}">${P(`M${-40 + i * 60} ${200 - i * 30} C160 ${60 + i * 40} 320 ${280 - i * 40} 480 ${110 + i * 20} S700 ${90 + i * 30} 780 ${160 - i * 20} L780 ${250 + i * 10} C640 ${190 + i * 30} 540 ${300} 440 ${260} S180 ${240} -40 ${360}Z`, ['#5dffb0', '#54d8ff', '#b58cff'][i], 'opacity=".55"')}</g>`).join('');
  o += range(r, 330, 90, 60, p.far, 0.45) + range(r, 380, 70, 44, p.far, 0.75) + `<rect y="250" width="${W}" height="240" filter="url(#mist)" mask="url(#veil)" opacity="${0.5 * mist + 0.3}"/>`;
  // The Host on the far shore
  o += P(k.ridge(r, 432, 12, 40, W, H), p.near, 'opacity=".9"');
  for (let i = 0; i < 26; i++) { const x = 20 + i * 27 + r() * 12, h = 26 + r() * 34; o += line(`M${x} 440 L${x} ${440 - h}`, p.near, 2.4) + (i % 4 === 1 ? P(`M${x} ${440 - h} l${18 + r() * 8} 5 l-6 7 l4 8 l-16 2Z`, p.near) : ''); if (i % 3 === 0) o += glow(x + 9, 428, 15, 'gl', 0.8); }
  // Frozen fjord
  o += `<g filter="url(#ice)"><rect y="438" width="${W}" height="${H}" fill="url(#iceg)"/></g>`;
  for (let i = 0; i < 9; i++) { let x = 360 + (i - 4) * 26, y = 442, d = `M${x} ${y}`; while (y < 1330) { const t = (y - 430) / 900; y += 30 + 60 * t; x += (i - 4) * 14 * (0.4 + t * 1.6) + (r() - 0.5) * 50 * t; d += ` L${x.toFixed(0)} ${y.toFixed(0)}`; } o += line(d, broken ? '#010507' : p.rim, broken ? 9 : 1.8, `opacity="${broken ? 0.75 : 0.38}"`); if (broken) o += line(d, p.rim, 1.6, 'opacity=".5" transform="translate(-5 -3)"'); }
  if (broken) {
    // Open water down the Causeway
    o += `<g filter="url(#torn)">${P('M330 450 L392 450 L430 620 L410 780 L470 960 L440 1130 L500 1330 L220 1330 L280 1120 L246 950 L318 780 L300 610Z', '#02090d', 'opacity=".86"')}</g>` + line('M330 450 L300 610 L318 780 L246 950 L280 1120 L220 1330 M392 450 L430 620 L410 780 L470 960 L440 1130 L500 1330', p.rim, 4, 'opacity=".5" filter="url(#torn)"');
    for (let i = 0; i < 12; i++) { const y = 560 + i * 64, s = 14 + (y - 430) * 0.05; o += k.relief(P(`M${345 + (r() - 0.5) * 110} ${y} l${s * 1.5} ${-s * 0.4} l${s} ${s * 0.6} l${-s * 0.8} ${s * 0.8} l${-s * 1.5} ${-s * 0.2}Z`, ice)); }
  }
  for (let i = 0; i < 90; i++) { const y = 450 + r() * r() * 880, l = 20 + (y - 430) * 0.16 * r(); o += line(`M${r() * W} ${y} l${l} ${(r() - 0.5) * 4}`, p.rim, 1 + (y - 430) / 500, `opacity="${(0.08 + r() * 0.2).toFixed(2)}"`); }
  // Keep the playing area calm: a soft, dark pool under the board
  o += `<rect y="420" width="${W}" height="940" fill="url(#calm)"/>`;
  o += mirrorW(cluster(r, 6, 470, 5, 130, 70) + cluster(r, -6, 900, 6, 170, 60) + cluster(r, 0, 1290, 5, 150, 70));
  o += `<rect y="380" width="${W}" height="420" filter="url(#mist)" mask="url(#veil)" opacity="${mist * 0.75}"/>`;
  o += keepWall('#3a2f30') + glow(80, 1290, 150, 'fireg', 0.8) + glow(640, 1290, 150, 'fireg', 0.8) + fire(80, 1304, 0.42, r) + fire(640, 1304, 0.42, r);
  if (mist === 1) o += `<rect width="${W}" height="${H}" filter="url(#mist)" opacity=".5"/>`;
  return o + flakes(r, snow) + end();
}
const mirrorW = (x) => mirror(x, W);
const flakes = (r, n) => Array.from({ length: n }, () => { const s = 0.6 + r() * r() * 3; return `<circle cx="${(r() * W).toFixed(0)}" cy="${(r() * H).toFixed(0)}" r="${s.toFixed(1)}" fill="#fff" opacity="${(0.2 + r() * 0.5).toFixed(2)}"/>`; }).join('');
const end = () => `<rect width="${W}" height="${H}" filter="url(#grain)" opacity=".14" style="mix-blend-mode:overlay"/>`;

const extra = ({ p, ice, deep }) => `<defs><linearGradient id="skyT" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p.sky[0]}"/><stop offset=".12" stop-color="${p.sky[1]}"/><stop offset=".22" stop-color="${p.sky[2]}"/><stop offset=".29" stop-color="${p.sky[3]}"/></linearGradient>
<linearGradient id="iceg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p.sky[3]}"/><stop offset=".12" stop-color="${ice}"/><stop offset=".7" stop-color="${deep}"/><stop offset="1" stop-color="${deep}"/></linearGradient>
<linearGradient id="up" x1="0" y1="0" x2="0" y2="1"><stop offset=".5" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient><mask id="veilUp" maskContentUnits="objectBoundingBox"><rect width="1" height="1" fill="url(#up)"/></mask>
<linearGradient id="calm" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${deep}" stop-opacity="0"/><stop offset=".2" stop-color="${deep}" stop-opacity=".45"/><stop offset=".85" stop-color="${deep}" stop-opacity=".5"/><stop offset="1" stop-color="${deep}" stop-opacity=".2"/></linearGradient></defs>`;
const sheet = (body, a, id, q) => ({ w: W, h: H, q, svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${k.defs(a.p, id, W, H)}${extra(a)}${body}</svg>` });

function title() {
  const a = { p: { ...k.PAL.RIME, sky: ['#0b141d', '#1f3443', '#5d6f78', '#c9a58c'], rim: '#ffd9b0', near: '#070d12', light: 300 }, ice: '#3f606d', deep: '#0b1a22' };
  const { p } = a, r = k.rng('title');
  const block = (x, y, w, h, c) => P(`M${x} ${y + h} L${x + w * 0.04} ${y} L${x} ${y - 6} L${x} ${y - 30} ${Array.from({ length: Math.round(w / 26) }, (_, i) => { const n = Math.round(w / 26), q = w / n; return `L${x + i * q + q * 0.55} ${y - 30} L${x + i * q + q * 0.55} ${y - 18} L${x + (i + 1) * q} ${y - 18} L${x + (i + 1) * q} ${y - 30}`; }).join(' ')} L${x + w} ${y - 6} L${x + w * 0.96} ${y} L${x + w} ${y + h}Z`, c);
  const win = (x, y, s = 1) => glow(x, y, 34 * s, 'fireg', 0.8) + P(`M${x - 4 * s} ${y + 10 * s} L${x - 4 * s} ${y - 4 * s} Q${x} ${y - 12 * s} ${x + 4 * s} ${y - 4 * s} L${x + 4 * s} ${y + 10 * s}Z`, '#ffe2a0');
  let o = `<rect width="${W}" height="${H}" fill="url(#skyT2)"/><rect width="${W}" height="1000" filter="url(#clouds)" opacity=".55" mask="url(#veilUp)"/>` + glow(230, 720, 420, 'halo', 0.8);
  o += range(r, 760, 130, 80, p.far, 0.4) + range(r, 850, 90, 56, '#2b4452', 0.9) + `<rect y="640" width="${W}" height="360" filter="url(#mist)" mask="url(#veil)" opacity=".8"/>`;
  o += `<g filter="url(#ice)"><rect y="960" width="${W}" height="700" fill="url(#iceg)"/></g>`;
  // The Host: a river of cold lights crossing the ice
  for (let i = 0; i < 190; i++) { const t = r(), y = 966 + t * t * 330, x = 60 + t * 200 + (r() - 0.5) * (120 + t * 330), s = 0.5 + t * 1.7; o += line(`M${x} ${y} l0 ${-13 * s}`, '#050b10', 3.4 * s) + (r() < 0.45 ? `<circle cx="${x + 3 * s}" cy="${y - 15 * s}" r="${1.5 * s}" fill="#c9f6ff"/>` + glow(x + 3 * s, y - 15 * s, 11 * s, 'gl', 0.6) : ''); }
  // Frostwater Keep on its crag
  o += k.relief(P(`M330 ${H} C340 1300 372 1230 400 1130 L410 1060 L440 1010 L452 950 L${W + 20} 920 L${W + 20} ${H}Z`, '#1b242b') + line('M470 960 L440 1120 L470 1290 M560 950 L540 1130 L590 1320 M650 950 L640 1200', '#0b1116', 7));
  o += k.relief(block(476, 800, 250, 180, '#2c343a') + block(500, 660, 110, 300, '#343d43') + block(620, 730, 120, 230, '#2a3238') + block(526, 520, 58, 200, '#3d474c') + P('M520 494 L555 400 L590 494Z', '#4a2a24') + P('M448 850 L486 830 L490 990 L440 990Z', '#2c343a'));
  o += win(555, 590, 1.5) + win(532, 740) + win(578, 740) + win(662, 800) + win(520, 860) + win(600, 880) + glow(555, 380, 130, 'fireg', 0.75) + fire(555, 404, 0.26, r);
  o += k.relief(line('M410 1066 C470 1100 520 1090 560 1130 C600 1170 560 1230 610 1290', '#66777f', 12)) + mirrorW('');
  o += cluster(r, 60, H + 10, 6, 260, 150) + cluster(r, 690, H + 20, 5, 200, 120) + `<rect y="980" width="${W}" height="420" filter="url(#mist)" mask="url(#veil)" opacity=".5"/>`;
  o += `<rect y="1000" width="${W}" height="560" fill="url(#foot)" opacity=".9"/>` + embers(r, 30, 560, 420, 160, 330) + flakes(r, 150) + end();
  const s = sheet(o, a, 'title', 0.82);
  s.svg = s.svg.replace('</defs>', `<linearGradient id="skyT2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p.sky[0]}"/><stop offset=".3" stop-color="${p.sky[1]}"/><stop offset=".5" stop-color="${p.sky[2]}"/><stop offset=".64" stop-color="${p.sky[3]}"/></linearGradient></defs>`);
  return s;
}

function icon() {
  const p = k.PAL.HEARTH, r = k.rng('icon');
  const body = `<rect width="432" height="432" fill="#0d1a22"/>` + glow(216, 216, 230, 'fireg', 0.7) + mirror(cluster(r, 92, 400, 6, 190, 110), 432) + k.relief(P('M126 262 L306 262 C300 300 268 318 216 320 C164 318 132 300 126 262Z', '#7c5a40') + P('M118 250 L314 250 L314 266 L118 266Z', '#a57a4a') + P('M208 316 L224 316 L230 432 L202 432Z', '#5b4a40')) + fire(216, 254, 0.86, r);
  return { w: 432, h: 432, q: 0.9, svg: `<svg xmlns="http://www.w3.org/2000/svg" width="432" height="432">${k.defs(p, 'icon', 432, 432)}${body}</svg>` };
}

module.exports = {
  ic_hearth: icon,
  ...Object.fromEntries(Object.entries(ACTS).map(([id, a]) => ['scene_' + id, () => sheet(battlefield(a), a, 'fjord', 0.8)])),
  scene_title: title,
};
