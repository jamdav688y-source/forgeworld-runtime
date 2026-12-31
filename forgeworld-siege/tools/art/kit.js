// Painting kit: seeded helpers that return SVG fragments. Everything is drawn from scratch.
const W = 480, H = 640;

function rng(seed) {
  let h = 2166136261;
  for (const c of String(seed)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const PAL = {
  HEARTH: { sky: ['#1a0f14', '#4a1f1c', '#b4552a', '#f3a75a'], far: '#5e2c25', near: '#1d1214', sub: '#3a2a2a', metal: '#7d6a5e', cloth: '#7a2a20', rim: '#ffb765', glow: '#ff9a3c', light: 300 },
  RIME: { sky: ['#0d1b26', '#2b4d5f', '#7fa9b5', '#dcebea'], far: '#5b8291', near: '#12232d', sub: '#294452', metal: '#7d9dab', cloth: '#1c3645', rim: '#dffaff', glow: '#a9f0ff', light: 240 },
  DEEP: { sky: ['#041414', '#0c3535', '#2f7468', '#b7cf9f'], far: '#1c4f4a', near: '#04100f', sub: '#17403d', metal: '#5b8a7a', cloth: '#0f3a33', rim: '#c8f5c0', glow: '#8ff0c0', light: 250 },
  UNSWORN: { sky: ['#1b1720', '#453a48', '#94786c', '#e2c49a'], far: '#5d4f58', near: '#17141a', sub: '#3b343c', metal: '#8d8078', cloth: '#4c3f3a', rim: '#ffe2b0', glow: '#ffd890', light: 300 },
};

function defs(p, seed, w = W, h = H) {
  const s = [...String(seed)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 9973, 7);
  return `<defs>
  <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p.sky[0]}"/><stop offset=".38" stop-color="${p.sky[1]}"/><stop offset=".72" stop-color="${p.sky[2]}"/><stop offset="1" stop-color="${p.sky[3]}"/></linearGradient>
  <radialGradient id="halo"><stop offset="0" stop-color="${p.sky[3]}" stop-opacity=".95"/><stop offset=".35" stop-color="${p.sky[2]}" stop-opacity=".6"/><stop offset="1" stop-color="${p.sky[2]}" stop-opacity="0"/></radialGradient>
  <radialGradient id="gl"><stop offset="0" stop-color="#fff"/><stop offset=".18" stop-color="${p.glow}" stop-opacity=".95"/><stop offset=".5" stop-color="${p.glow}" stop-opacity=".28"/><stop offset="1" stop-color="${p.glow}" stop-opacity="0"/></radialGradient>
  <radialGradient id="fireg"><stop offset="0" stop-color="#fff6d8"/><stop offset=".18" stop-color="#ffc05a" stop-opacity=".95"/><stop offset=".5" stop-color="#ff6a1e" stop-opacity=".35"/><stop offset="1" stop-color="#ff4a10" stop-opacity="0"/></radialGradient>
  <radialGradient id="vig" cx=".5" cy=".42" r=".78"><stop offset=".5" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".72"/></radialGradient>
  <linearGradient id="foot" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p.near}" stop-opacity="0"/><stop offset="1" stop-color="${p.near}"/></linearGradient>
  <linearGradient id="water" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p.sky[2]}"/><stop offset=".25" stop-color="${p.sky[1]}"/><stop offset="1" stop-color="${p.sky[0]}"/></linearGradient>
  <linearGradient id="mg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".45" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity=".2"/></linearGradient>
  <mask id="veil" maskContentUnits="objectBoundingBox"><rect width="1" height="1" fill="url(#mg)"/></mask>
  <filter id="b2" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2"/></filter>
  <filter id="b5" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="5"/></filter>
  <filter id="b14" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="14"/></filter>
  <filter id="clouds" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".004 .013" numOctaves="5" seed="${s}"/><feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  1.9 0 0 0 -.82"/></filter>
  <filter id="mist" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".006 .02" numOctaves="4" seed="${s + 5}"/><feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  2.2 0 0 0 -.85"/></filter>
  <filter id="grain" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".8" numOctaves="2" seed="3"/><feColorMatrix values="0 0 0 0 .5  0 0 0 0 .5  0 0 0 0 .5  .9 0 0 0 -.33"/></filter>
  <filter id="flame" x="-40%" y="-40%" width="180%" height="180%"><feTurbulence type="fractalNoise" baseFrequency=".022 .012" numOctaves="3" seed="${s + 1}" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="34" xChannelSelector="R" yChannelSelector="G"/><feGaussianBlur stdDeviation="1.6"/></filter>
  <filter id="torn" x="-20%" y="-20%" width="140%" height="140%"><feTurbulence type="fractalNoise" baseFrequency=".03" numOctaves="3" seed="${s + 2}" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="26" xChannelSelector="R" yChannelSelector="G"/></filter>
  <!-- Sculpted relief: bevel light, surface texture and a coloured rim light from the sky side. -->
  <filter id="relief" x="-15%" y="-15%" width="130%" height="130%" color-interpolation-filters="sRGB">
    <feTurbulence type="fractalNoise" baseFrequency=".035 .06" numOctaves="4" seed="${s + 3}" result="n"/>
    <feDisplacementMap in="SourceGraphic" in2="n" scale="5" xChannelSelector="R" yChannelSelector="G" result="src"/>
    <feGaussianBlur in="src" stdDeviation="11" result="soft"/>
    <feColorMatrix in="soft" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 1 0" result="bump0"/>
    <feColorMatrix in="n" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 .55 0 0 0 0" result="bn"/>
    <feComposite in="bump0" in2="bn" operator="arithmetic" k1="1.1" k2=".45" result="bump"/>
    <feDiffuseLighting in="bump" surfaceScale="24" diffuseConstant="1.3" lighting-color="#fff" result="lit"><feDistantLight azimuth="${p.light}" elevation="48"/></feDiffuseLighting>
    <feBlend in="lit" in2="src" mode="multiply" result="shade"/>
    <feComposite in="shade" in2="src" operator="in" result="body"/>
    <feOffset in="src" dx="${p.light > 270 ? -5 : 5}" dy="6" result="off"/>
    <feComposite in="src" in2="off" operator="out" result="edge"/>
    <feFlood flood-color="${p.rim}" flood-opacity=".85"/><feComposite in2="edge" operator="in"/><feGaussianBlur stdDeviation="1.3" result="rim"/>
    <feComposite in="rim" in2="src" operator="atop" result="rimIn"/>
    <feMerge><feMergeNode in="body"/><feMergeNode in="rimIn"/></feMerge>
  </filter>
  <filter id="ice" x="-10%" y="-10%" width="120%" height="120%"><feTurbulence type="fractalNoise" baseFrequency=".012 .05" numOctaves="4" seed="${s + 4}"/><feDiffuseLighting surfaceScale="5" diffuseConstant="1.1" lighting-color="#fff"><feDistantLight azimuth="250" elevation="55"/></feDiffuseLighting><feBlend in="SourceGraphic" mode="multiply"/><feComposite in2="SourceGraphic" operator="in"/></filter>
</defs>`;
}

const P = (d, fill, extra = '') => `<path d="${d}" fill="${fill}" ${extra}/>`;
const line = (d, stroke, w, extra = '') => `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${extra}/>`;
const mirror = (inner, w = W) => `${inner}<g transform="translate(${w} 0) scale(-1 1)">${inner}</g>`;
const relief = (inner, extra = '') => `<g filter="url(#relief)" ${extra}>${inner}</g>`;
const glow = (x, y, r, id = 'gl', o = 1) => `<circle cx="${x}" cy="${y}" r="${r}" fill="url(#${id})" opacity="${o}"/>`;
const at = (x, y, s, inner, rot = 0) => `<g transform="translate(${x} ${y}) rotate(${rot}) scale(${s})">${inner}</g>`;

function ridge(r, y, amp, step, w = W, h = H, jag = 0.5) {
  let d = `M0 ${h}`; let v = 0;
  for (let x = -step; x <= w + step; x += step * (0.6 + r() * 0.8)) {
    v = v * jag + (r() - 0.5) * 2 * amp * (1 - jag * 0.5);
    d += ` L${x.toFixed(0)} ${(y + v - (r() < 0.25 ? amp * r() : 0)).toFixed(0)}`;
  }
  return d + ` L${w + step} ${h} Z`;
}

function sky(p, r, { halo = [240, 250, 260], clouds = 0.35, far = true, horizon = 430 } = {}) {
  return `<rect width="${W}" height="${H}" fill="url(#sky)"/>` +
    `<rect width="${W}" height="${H}" filter="url(#clouds)" opacity="${clouds}"/>` +
    (halo ? glow(...halo, 'halo', 0.95) : '') +
    (far ? P(ridge(r, horizon - 40, 70, 46), p.far, 'opacity=".55"') + P(ridge(r, horizon + 20, 46, 34), p.far, 'opacity=".9"') +
      `<rect y="${horizon - 120}" width="${W}" height="260" filter="url(#mist)" mask="url(#veil)" opacity=".6"/>` : '');
}

function snow(r, n, big = 3.2, color = '#fff') {
  let o = '';
  for (let i = 0; i < n; i++) {
    const s = 0.5 + r() * r() * big;
    o += `<ellipse cx="${(r() * W).toFixed(0)}" cy="${(r() * H).toFixed(0)}" rx="${s.toFixed(1)}" ry="${(s * 1.25).toFixed(1)}" fill="${color}" opacity="${(0.25 + r() * 0.65).toFixed(2)}" ${s > 2.6 ? 'filter="url(#b2)"' : ''}/>`;
  }
  return o;
}

function embers(r, n, cx = 240, cy = 420, sx = 420, sy = 520) {
  let o = '';
  for (let i = 0; i < n; i++) {
    const x = cx + (r() - 0.5) * sx, y = cy - r() * sy, s = 0.8 + r() * 2.2;
    o += `<ellipse cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" rx="${s.toFixed(1)}" ry="${(s * (1 + r())).toFixed(1)}" fill="${r() < 0.4 ? '#fff0b8' : '#ff9a3c'}" opacity="${(0.4 + r() * 0.6).toFixed(2)}" transform="rotate(${(r() * 60 - 30).toFixed(0)} ${x.toFixed(0)} ${y.toFixed(0)})"/>`;
  }
  return o;
}

function fire(x, y, s, r) {
  let o = glow(x, y - 60 * s, 190 * s, 'fireg', 0.9);
  const tongue = (dx, w, h, c, op) => P(`M${x + dx - w} ${y} C${x + dx - w * 1.5} ${y - h * 0.45} ${x + dx - w * 0.1} ${y - h * 0.5} ${x + dx + (r() - 0.5) * w * 1.4} ${y - h} C${x + dx + w * 0.4} ${y - h * 0.6} ${x + dx + w * 1.5} ${y - h * 0.4} ${x + dx + w} ${y} Z`, c, `opacity="${op}"`);
  let t = '';
  for (let i = -2; i <= 2; i++) t += tongue(i * 26 * s, 26 * s, (190 - Math.abs(i) * 42 + r() * 30) * s, '#e8431a', 0.85);
  for (let i = -1; i <= 1; i++) t += tongue(i * 24 * s, 22 * s, (150 - Math.abs(i) * 36 + r() * 20) * s, '#ff8a2a', 0.95);
  t += tongue(0, 20 * s, 104 * s, '#ffd468', 1) + tongue(2 * s, 11 * s, 62 * s, '#fffbe2', 1);
  return o + `<g filter="url(#flame)">${t}</g>`;
}

/** A faceted ice spike growing from (x,y) at an angle in degrees, 0 = up. */
function spike(x, y, len, w, ang, c = ['#eafcff', '#9fd0dc', '#4f8597']) {
  return `<g transform="translate(${x} ${y}) rotate(${ang})">` +
    P(`M${-w} 0 L${-w * 0.72} ${-len * 0.7} L0 ${-len} L${-w * 0.1} 0 Z`, c[1]) +
    P(`M${-w * 0.1} 0 L0 ${-len} L${w * 0.66} ${-len * 0.62} L${w} 0 Z`, c[2]) +
    P(`M${-w * 0.72} ${-len * 0.7} L0 ${-len} L${-w * 0.2} ${-len * 0.55} Z`, c[0]) +
    line(`M${-w * 0.1} 0 L${-w * 0.2} ${-len * 0.55} L0 ${-len}`, '#fff', 1.2, 'opacity=".7"') + `</g>`;
}
function cluster(r, x, y, n, len, spread, c) {
  const a = [];
  for (let i = 0; i < n; i++) { const t = (i / (n - 1 || 1) - 0.5) * 2; a.push([t, len * (1 - Math.abs(t) * 0.55) * (0.75 + r() * 0.4)]); }
  a.sort((p, q) => p[1] - q[1]);
  return a.reverse().map(([t, l]) => spike(x + t * spread * 0.55, y, l, l * 0.13 + 5, t * 46 + (r() - 0.5) * 10, c)).join('');
}

const swirl = (x, y, r0, r1, turns, start = 0) => {
  let d = '';
  for (let i = 0; i <= 60; i++) { const t = i / 60, a = start + t * turns * Math.PI * 2, R = r0 + (r1 - r0) * t; d += `${i ? 'L' : 'M'}${(x + Math.cos(a) * R).toFixed(1)} ${(y + Math.sin(a) * R * 0.62).toFixed(1)} `; }
  return d;
};

function ground(p, r, y = 540, color) {
  return `<g filter="url(#ice)">${P(ridge(r, y, 12, 60), color || p.sky[2])}</g><rect y="${y - 40}" width="${W}" height="${H - y + 40}" fill="url(#foot)"/>`;
}
function sea(p, r, y = 430) {
  let o = `<g filter="url(#ice)"><rect y="${y}" width="${W}" height="${H - y}" fill="url(#water)"/></g>`;
  for (let i = 0; i < 46; i++) { const yy = y + 4 + r() * r() * (H - y), l = 14 + (yy - y) * 0.5 * r(); const x = r() * W; o += line(`M${x} ${yy} q${l / 2} ${-3 - r() * 4} ${l} 0`, p.rim, 1 + (yy - y) / 120, `opacity="${(0.12 + r() * 0.4).toFixed(2)}"`); }
  return o;
}

/** Final grade shared by every picture so forty scenes read as one set. */
const finish = () => `<rect width="${W}" height="${H}" fill="url(#vig)"/><rect width="${W}" height="${H}" filter="url(#grain)" opacity=".16" style="mix-blend-mode:overlay"/>`;

module.exports = { W, H, PAL, rng, defs, P, line, mirror, relief, glow, at, ridge, sky, snow, embers, fire, spike, cluster, swirl, ground, sea, finish };
