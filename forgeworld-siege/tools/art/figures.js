// Figure drawing. Portraits are built on a 480x640 sheet with the head around (240, 220).
const { P, line, mirror, relief, glow } = require('./kit');

/** A face in two planes of light. `side` 1 lights the right half. */
function face({ x = 240, y = 225, s = 1, skin = '#c58f6e', shade = '#5a3329', eyes = '#1c1210', brow = '#2a1a16', mask } = {}) {
  return `<g transform="translate(${x} ${y}) scale(${s})">` +
    P('M-44 -46 C-46 0 -40 34 -20 56 Q0 72 20 56 C40 34 46 0 44 -46 Q0 -84 -44 -46Z', skin) +
    P('M-44 -46 C-46 0 -40 34 -20 56 Q-6 68 2 64 L4 44 L-8 34 L-12 24 L2 20 L6 -4 L-4 -12 L-2 -62 Q-28 -62 -44 -46Z', shade) +
    P('M-34 -14 Q-20 -24 -7 -13 Q-20 -7 -34 -14Z', eyes) + P('M12 -13 Q24 -23 35 -13 Q24 -6 12 -13Z', '#efe4d8') + `<circle cx="22" cy="-15" r="4.6" fill="${eyes}"/>` +
    line('M-38 -25 Q-20 -36 -6 -24', brow, 5) + line('M10 -25 Q24 -36 38 -24', brow, 5) +
    line('M-13 43 Q2 38 17 42', '#4a1f1b', 3.4) +
    (mask ? P('M-48 6 Q0 22 48 6 L42 62 Q0 96 -42 62Z', mask) + line('M-46 24 Q0 40 46 24 M-42 44 Q0 60 42 44', '#00000055', 3) : '') + `</g>`;
}

function bust(o) {
  const {
    cloak = '#333', plate, trim = '#b08a50', head = 'hood', hoodColor = cloak, eyes, eyeR = 26, wide = 1, skin, shade, mask, hair, beard, shadow = '#0a0808', faceEyes,
  } = o;
  const X = (v) => 240 - (240 - v) * wide;
  // Mantle and shoulders
  let body = mirror(P(`M240 300 C200 306 ${X(150)} 330 ${X(104)} 372 C${X(60)} 420 ${X(46)} 520 ${X(20)} 660 L240 660Z`, cloak));
  body += line(`M190 350 C180 440 176 540 150 660 M290 350 C300 440 304 540 330 660 M${X(118)} 400 C${X(104)} 480 ${X(92)} 560 ${X(76)} 660 M${480 - X(118)} 400 C${480 - X(104)} 480 ${480 - X(92)} 560 ${480 - X(76)} 660`, '#00000066', 5);
  if (plate) {
    body += P('M240 330 C205 332 180 352 172 380 L180 520 Q240 560 300 520 L308 380 C300 352 275 332 240 330Z', plate);
    body += line('M240 336 L240 536 M182 430 Q240 456 298 430 M184 476 Q240 502 296 476', '#00000077', 4);
    body += mirror(P(`M176 330 C${X(120)} 316 ${X(70)} 350 ${X(66)} 418 C${X(100)} 396 ${X(140)} 396 176 412Z`, plate) + line(`M${X(74)} 392 C${X(110)} 366 150 366 176 378`, trim, 6));
  }
  let out = '';
  const neck = P('M206 268 L274 268 L284 336 Q240 362 196 336Z', shade || shadow);
  let h = '';
  if (head === 'hood') {
    const hood = P('M240 96 C182 104 148 158 146 226 C146 286 164 330 196 362 L284 362 C316 330 334 286 334 226 C332 158 298 104 240 96Z', hoodColor);
    out = relief(body + hood);
    out += P('M240 142 C206 148 188 186 188 226 C188 270 208 312 240 322 C272 312 292 270 292 226 C292 186 274 148 240 142Z', shadow);
    if (skin) out += relief(`<g>${face({ y: 236, s: 0.94, skin, shade, mask, eyes: faceEyes })}</g>`) + P('M240 142 C206 148 188 186 188 226 C200 200 216 188 240 186 C264 188 280 200 292 226 C292 186 274 148 240 142Z', shadow, 'opacity=".75"');
    out += relief(line('M240 134 C200 140 180 184 180 226 C180 276 202 318 240 330 C278 318 300 276 300 226 C300 184 280 140 240 134', hoodColor, 10));
  } else {
    if (hair) out += relief(P('M240 128 C186 128 172 180 176 240 C178 300 160 330 170 380 L214 340 L266 340 L310 380 C320 330 302 300 304 240 C308 180 294 128 240 128Z', hair));
    out += relief(body + neck);
    if (skin) out += relief(face({ skin, shade, mask, eyes: faceEyes }));
    if (beard) out += relief(P('M196 246 C198 316 218 360 240 384 C262 360 282 316 284 246 C270 270 258 264 240 262 C222 264 210 270 196 246Z', beard));
    if (head === 'kettle') h = P('M240 118 C196 118 184 152 184 186 L296 186 C296 152 284 118 240 118Z', plate || '#777') + P('M130 196 Q240 160 350 196 Q240 214 130 196Z', plate || '#777') + line('M240 118 L240 182', '#00000088', 5);
    if (head === 'greathelm') h = P('M240 104 C188 108 172 150 172 200 L176 300 Q240 346 304 300 L308 200 C308 150 292 108 240 104Z', plate) + P('M232 108 L248 108 L252 330 L228 330Z', trim) + P('M176 206 L304 206 L304 224 L176 224Z', trim);
    if (head === 'winged') h = P('M240 112 C194 114 180 154 182 196 L200 190 L240 214 L280 190 L298 196 C300 154 286 114 240 112Z', plate) + mirror(P('M186 186 C150 176 116 132 108 66 C132 96 150 104 164 108 C160 90 160 76 164 58 C178 100 192 130 196 160Z', '#d9c7ae')) + P('M236 112 L244 112 L246 212 L240 222 L234 212Z', trim);
    if (head === 'widehat') h = P('M240 96 C200 98 192 140 188 176 L292 176 C288 140 280 98 240 96Z', hoodColor) + P('M92 196 C150 160 330 160 388 196 C330 190 280 206 240 206 C200 206 150 190 92 196Z', hoodColor);
    if (head === 'horned') h = P('M240 110 C194 112 180 150 180 196 L240 208 L300 196 C300 150 286 112 240 110Z', plate) + mirror(P('M188 156 C140 160 104 130 96 74 C124 112 156 116 194 122Z', '#cbb894'));
    if (h) out += relief(h);
  }
  if (head === 'greathelm') out += P('M186 208 L232 214 L232 222 L186 218Z M294 208 L248 214 L248 222 L294 218Z', '#0a0504') + (eyes ? line('M192 214 L230 218 M288 214 L250 218', eyes, 4, 'filter="url(#b2)"') + line('M196 214 L228 218 M284 214 L252 218', '#fff4d0', 1.6) : '');
  else if (eyes) out += [214, 266].map((x) => glow(x, 226, eyeR) + `<ellipse cx="${x}" cy="226" rx="8" ry="3.6" fill="${eyes}"/>`).join('');
  return out;
}

const spear = (x, tip, rot = 0, metal = '#c8cdd0') => `<g transform="rotate(${rot} ${x} 640)">` + relief(P(`M${x - 5} ${tip + 70} L${x + 5} ${tip + 70} L${x + 6} 660 L${x - 6} 660Z`, '#5b4030') + P(`M${x} ${tip - 10} L${x + 17} ${tip + 48} L${x + 7} ${tip + 84} L${x - 7} ${tip + 84} L${x - 17} ${tip + 48}Z`, metal)) + `</g>`;
const sword = (x, y, len, rot, metal = '#d6d8d8', hilt = '#b08a50') => `<g transform="translate(${x} ${y}) rotate(${rot})">` + relief(P(`M-10 0 L-8 ${-len + 26} L0 ${-len} L8 ${-len + 26} L10 0Z`, metal) + P('M-42 -4 Q0 8 42 -4 L42 8 Q0 20 -42 8Z', hilt) + P('M-6 10 L6 10 L6 58 L-6 58Z', '#4a3026') + `<circle cy="66" r="11" fill="${hilt}"/>`) + line(`M0 -6 L0 ${-len + 34}`, '#00000055', 3) + `</g>`;
const lantern = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})">` + glow(0, 34, 170, 'fireg', 0.9) + relief(line('M0 -50 L0 0 M-20 8 Q0 -26 20 8', '#6b5040', 6) + P('M-26 4 L26 4 L34 16 L-34 16Z M-30 66 L30 66 L34 80 L-34 80Z', '#6b5040')) + P('M-24 18 L24 18 L26 64 L-26 64Z', '#ffd27a') + `<ellipse cy="42" rx="11" ry="18" fill="#fffbe6"/>` + line('M-24 18 L-26 64 M24 18 L26 64 M0 18 L0 28', '#4a3428', 5) + `</g>`;
const bird = (body, wing) => relief(P('M0 0 C-20 -22 -34 -10 -46 -4 L-70 2 L-48 10 C-36 28 -10 34 18 22 L78 34 L36 8Z', body) + P('M-14 -4 C-6 -70 40 -130 130 -156 C112 -132 116 -122 98 -112 C104 -100 92 -92 80 -86 C84 -72 68 -66 58 -58 C60 -40 40 -20 24 4Z', wing) + P('M-22 -2 C-60 -50 -120 -80 -196 -78 C-172 -64 -168 -54 -146 -50 C-146 -38 -128 -34 -112 -32 C-108 -18 -86 -12 -70 -10 C-60 4 -36 8 -14 8Z', wing));

module.exports = { face, bust, spear, sword, lantern, bird };
