// Procedural low-poly figures and props. Every silhouette is built from primitives and merged into one vertex-coloured geometry.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
type V = [number, number, number];
class Kit {
  parts: THREE.BufferGeometry[] = [];
  add(g: THREE.BufferGeometry, color: string, p: V = [0, 0, 0], r: V = [0, 0, 0], s: V | number = 1) {
    const q = g.index ? g.toNonIndexed() : g; const m = new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), typeof s === 'number' ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s));
    q.applyMatrix4(m); q.deleteAttribute('uv'); const c = new THREE.Color(color), n = q.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } q.setAttribute('color', new THREE.BufferAttribute(a, 3)); q.computeVertexNormals(); this.parts.push(q); return this;
  }
  box(c: string, s: V, p: V, r?: V) { return this.add(new THREE.BoxGeometry(...s), c, p, r); }
  cyl(c: string, r1: number, r2: number, h: number, p: V, r?: V, seg = 7) { return this.add(new THREE.CylinderGeometry(r1, r2, h, seg), c, p, r); }
  cone(c: string, r: number, h: number, p: V, rot?: V, seg = 7) { return this.add(new THREE.ConeGeometry(r, h, seg), c, p, rot); }
  ball(c: string, r: number, p: V, s: V | number = 1) { return this.add(new THREE.IcosahedronGeometry(r, 1), c, p, [0, 0, 0], s); }
  gem(c: string, r: number, p: V, s: V | number = 1, rot?: V) { return this.add(new THREE.OctahedronGeometry(r, 0), c, p, rot, s); }
  done() { const g = mergeGeometries(this.parts)!; this.parts.forEach(p => p.dispose()); return g; }
}
interface Fig { main: string; trim: string; skin?: string; robe?: boolean; cloak?: string; head?: 'hair' | 'hood' | 'helm' | 'crown' | 'horns' | 'bald' | 'hat'; hair?: string; weapon?: 'sword' | 'bow' | 'staff' | 'crossbow' | 'axe' | 'spear' | 'maul' | 'rapier'; glow?: string; shield?: string; scale?: number; wide?: number }
function figure(o: Fig) {
  const k = new Kit(), S = o.scale ?? 1, w = o.wide ?? 1, skin = o.skin ?? '#d9a98a', metal = '#aebccb', wood = '#6b4f3a';
  if (o.robe) { k.cyl(o.main, 0.13 * w, 0.25 * w, 0.52, [0, 0.27, 0]); k.cyl(o.trim, 0.255 * w, 0.265 * w, 0.05, [0, 0.03, 0]); }
  else { k.box('#3a3f4a', [0.1, 0.34, 0.12], [-0.08 * w, 0.17, 0]); k.box('#3a3f4a', [0.1, 0.34, 0.12], [0.08 * w, 0.17, 0]); k.box('#2a2622', [0.12, 0.08, 0.18], [-0.08 * w, 0.04, 0.02]); k.box('#2a2622', [0.12, 0.08, 0.18], [0.08 * w, 0.04, 0.02]); k.cyl(o.main, 0.17 * w, 0.2 * w, 0.16, [0, 0.36, 0]); }
  k.cyl(o.main, 0.19 * w, 0.14 * w, 0.32, [0, 0.58, 0], undefined, 6); k.cyl(o.trim, 0.155 * w, 0.155 * w, 0.05, [0, 0.44, 0]);
  k.ball(o.trim, 0.095, [-0.2 * w, 0.7, 0], [1, 0.8, 1]); k.ball(o.trim, 0.095, [0.2 * w, 0.7, 0], [1, 0.8, 1]);
  k.cyl(o.main, 0.05, 0.045, 0.28, [-0.24 * w, 0.56, 0.05], [-0.4, 0, -0.15]); k.cyl(o.main, 0.05, 0.045, 0.28, [0.24 * w, 0.56, 0.05], [-0.4, 0, 0.15]); k.ball(skin, 0.045, [-0.26 * w, 0.43, 0.12]); k.ball(skin, 0.045, [0.26 * w, 0.43, 0.12]);
  k.ball(skin, 0.12, [0, 0.87, 0.01], [0.95, 1.08, 1]);
  if (o.cloak) k.add(new THREE.CylinderGeometry(0.16 * w, 0.3 * w, 0.66, 8, 1, false, Math.PI * 0.62, Math.PI * 0.76), o.cloak, [0, 0.42, 0.0]);
  const H = o.hair ?? '#5a3a28';
  if (o.head === 'hair') { k.ball(H, 0.13, [0, 0.92, -0.03], [1, 0.9, 1]); k.box(H, [0.14, 0.2, 0.06], [0, 0.8, -0.1]); }
  if (o.head === 'hood') { k.cone(o.cloak ?? o.main, 0.17, 0.3, [0, 0.97, -0.03], [-0.25, 0, 0]); k.ball(o.cloak ?? o.main, 0.145, [0, 0.88, -0.035]); }
  if (o.head === 'helm') { k.ball(metal, 0.14, [0, 0.91, 0], [1, 1, 1.05]); k.box('#2b313b', [0.16, 0.03, 0.06], [0, 0.88, 0.11]); k.box(o.trim, [0.03, 0.1, 0.24], [0, 1.03, -0.02]); }
  if (o.head === 'hat') { k.cyl(H, 0.1, 0.2, 0.04, [0, 0.96, 0]); k.cone(H, 0.12, 0.3, [0, 1.1, -0.03], [-0.3, 0, 0]); }
  if (o.head === 'crown') { k.ball(H, 0.135, [0, 0.9, -0.03]); k.box(H, [0.2, 0.36, 0.06], [0, 0.72, -0.12]); for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2; k.cone(o.glow ?? '#dff3ff', 0.028, 0.2 + (i % 2) * 0.1, [Math.sin(a) * 0.12, 1.06, Math.cos(a) * 0.12], [Math.cos(a) * 0.3, 0, -Math.sin(a) * 0.3], 4); } }
  if (o.head === 'horns') { k.ball(metal, 0.135, [0, 0.92, 0]); k.cone('#d8cbb0', 0.04, 0.26, [-0.16, 1.03, 0], [0, 0, 0.7], 5); k.cone('#d8cbb0', 0.04, 0.26, [0.16, 1.03, 0], [0, 0, -0.7], 5); }
  const hx = 0.27 * w;
  switch (o.weapon) {
    case 'sword': k.box(metal, [0.045, 0.52, 0.018], [hx, 0.72, 0.2], [0.35, 0, 0]); k.box(o.trim, [0.16, 0.03, 0.04], [hx, 0.47, 0.12], [0.35, 0, 0]); break;
    case 'rapier': k.box('#e6eef6', [0.022, 0.66, 0.012], [hx, 0.74, 0.26], [0.55, 0, 0]); k.ball(o.trim, 0.05, [hx, 0.46, 0.12], [1, 0.6, 1]); break;
    case 'axe': k.cyl(wood, 0.02, 0.02, 0.75, [hx, 0.62, 0.14], [0.2, 0, 0]); k.box(metal, [0.03, 0.2, 0.22], [hx, 0.92, 0.27], [0.2, 0, 0]); break;
    case 'maul': k.cyl(wood, 0.025, 0.025, 0.85, [hx, 0.64, 0.14], [0.2, 0, 0]); k.box('#5b5f69', [0.2, 0.18, 0.3], [hx, 1.05, 0.22], [0.2, 0, 0]); break;
    case 'spear': k.cyl(wood, 0.018, 0.018, 1.25, [hx, 0.7, 0.12]); k.cone(metal, 0.045, 0.2, [hx, 1.42, 0.12], undefined, 4); break;
    case 'staff': k.cyl(wood, 0.022, 0.026, 1.15, [hx, 0.62, 0.12]); k.gem(o.glow ?? '#bfe8ff', 0.085, [hx, 1.28, 0.12], [1, 1.5, 1]); break;
    case 'bow': k.add(new THREE.TorusGeometry(0.34, 0.018, 4, 10, Math.PI), wood, [hx, 0.62, 0.2], [0, -Math.PI / 2, -Math.PI / 2]); k.box('#e9e2d0', [0.006, 0.68, 0.006], [hx, 0.62, 0.2]); k.cyl('#4a3626', 0.05, 0.04, 0.3, [-0.1, 0.66, -0.17], [0, 0, 0.3]); break;
    case 'crossbow': k.box(wood, [0.05, 0.05, 0.4], [hx, 0.5, 0.26]); k.box(metal, [0.38, 0.025, 0.03], [hx, 0.52, 0.42]); break;
  }
  if (o.shield) { k.add(new THREE.CylinderGeometry(0.22, 0.16, 0.05, 6), o.shield, [-0.3 * w, 0.52, 0.16], [Math.PI / 2, 0, 0], [1, 1, 1.25]); k.ball(o.trim, 0.05, [-0.3 * w, 0.52, 0.2]); }
  const g = k.done(); if (S !== 1) g.scale(S, S, S); return g;
}
const LOOKS: Record<string, () => THREE.BufferGeometry> = {
  vanguard: () => figure({ main: '#4a6f9f', trim: '#c9d4de', head: 'helm', weapon: 'sword', shield: '#3f6ea8', cloak: '#27466e', wide: 1.12 }),
  frostwarden: () => figure({ main: '#d5e8f0', trim: '#5fb4d0', robe: true, head: 'hood', cloak: '#6fa9c4', weapon: 'staff', glow: '#a8f0ff' }),
  ranger: () => figure({ main: '#5d7a4f', trim: '#8a6a45', head: 'hood', cloak: '#3f5c3d', weapon: 'bow' }),
  arcanist: () => figure({ main: '#5a4590', trim: '#d4b25e', robe: true, head: 'hair', hair: '#26202e', skin: '#a8765a', weapon: 'staff', glow: '#d3a6ff' }),
  duelist: () => figure({ main: '#a3433f', trim: '#e3b25a', head: 'hair', hair: '#20181a', skin: '#8f5f45', cloak: '#5e2326', weapon: 'rapier', wide: 0.92 }),
  tactician: () => figure({ main: '#8c7440', trim: '#e8d9a6', head: 'hair', hair: '#a6a4a0', cloak: '#4f4630', weapon: 'crossbow' }),
  reaver: () => figure({ main: '#6a4a44', trim: '#8d7a66', head: 'hair', hair: '#7d3f2c', weapon: 'axe' }),
  shield: () => figure({ main: '#514c58', trim: '#96525a', head: 'helm', weapon: 'spear', shield: '#7c3a42', wide: 1.15 }),
  bow: () => figure({ main: '#57504a', trim: '#7d4f4a', head: 'hood', cloak: '#403c3a', weapon: 'bow' }),
  caster: () => figure({ main: '#493a58', trim: '#a8525e', robe: true, head: 'hood', cloak: '#36283f', weapon: 'staff', glow: '#ff9a8a' }),
  brute: () => figure({ main: '#7a4634', trim: '#3e2c28', head: 'horns', weapon: 'axe', wide: 1.3, scale: 1.1 }),
  rogue: () => figure({ main: '#33423c', trim: '#6c8a68', head: 'hood', cloak: '#22302b', weapon: 'rapier', wide: 0.9 }),
  knight: () => figure({ main: '#7f90ad', trim: '#dcecff', head: 'helm', weapon: 'sword', shield: '#54698f', cloak: '#36486e', wide: 1.15, scale: 1.08 }),
  militia: () => figure({ main: '#7c8a6b', trim: '#b39a6a', head: 'hat', hair: '#6f5a3c', weapon: 'spear' }),
  villager: () => figure({ main: '#8d7b66', trim: '#b8a68c', robe: true, head: 'hair', hair: '#70543c', scale: 0.88 }),
  boss_shield: () => figure({ main: '#3d4658', trim: '#c99a4a', head: 'helm', weapon: 'maul', shield: '#8a6a34', cloak: '#6e2f34', wide: 1.3, scale: 1.25 }),
  boss_rider: () => figure({ main: '#cfd9e2', trim: '#4f8ea8', head: 'horns', weapon: 'crossbow', cloak: '#e9f1f6', scale: 1.15 }),
  boss_brute: () => figure({ main: '#8c3a22', trim: '#f09a3e', head: 'horns', weapon: 'maul', cloak: '#3b2420', wide: 1.45, scale: 1.3 }),
  boss_root: () => { const k = new Kit(), b = '#5c4a36', l = '#5f8a4e'; k.cyl(b, 0.17, 0.28, 0.7, [0, 0.35, 0], undefined, 6); k.cyl(b, 0.24, 0.17, 0.4, [0, 0.85, 0], undefined, 6); k.ball('#8a6f4f', 0.16, [0, 1.14, 0.04]); for (const sx of [-1, 1]) { k.cyl(b, 0.05, 0.08, 0.6, [0.32 * sx, 0.78, 0.08], [-0.3, 0, 0.5 * sx]); k.cyl(b, 0.02, 0.05, 0.5, [0.16 * sx, 1.42, 0], [0, 0, -0.5 * sx]); k.cyl(b, 0.01, 0.03, 0.3, [0.34 * sx, 1.55, 0], [0, 0, -1.1 * sx]); k.ball(l, 0.14, [0.36 * sx, 1.62, 0]); k.box(b, [0.14, 0.08, 0.34], [0.18 * sx, 0.04, 0.1], [0, 0.4 * sx, 0]); } k.ball(l, 0.2, [0, 1.38, -0.1], [1.2, 0.6, 1]); k.gem('#e8f59a', 0.035, [-0.06, 1.16, 0.19]); k.gem('#e8f59a', 0.035, [0.06, 1.16, 0.19]); return k.done(); },
  boss_glass: () => figure({ main: '#8d78c9', trim: '#f0dcff', robe: true, head: 'crown', hair: '#e8e4f2', glow: '#e6c4ff', weapon: 'staff', scale: 1.2 }),
  boss_regent: () => figure({ main: '#dfeaf5', trim: '#7ea6cf', robe: true, head: 'crown', hair: '#f3f6fa', skin: '#dfe3ee', glow: '#c9ecff', weapon: 'staff', cloak: '#9dbbdc', scale: 1.28 }),
  hound: () => { const k = new Kit(), c = '#8ea0b2', d = '#5f7184'; k.cyl(c, 0.14, 0.17, 0.5, [0, 0.42, 0], [Math.PI / 2, 0, 0]); k.ball('#dbe7f0', 0.17, [0, 0.46, 0.2], [1, 1, 0.9]); k.ball(c, 0.12, [0, 0.58, 0.38]); k.cone(d, 0.065, 0.2, [0, 0.55, 0.52], [Math.PI / 2, 0, 0], 5); for (const x of [-1, 1]) { k.cone(d, 0.04, 0.13, [0.07 * x, 0.71, 0.35], undefined, 4); for (const z of [-0.18, 0.2]) k.cyl(d, 0.035, 0.03, 0.34, [0.09 * x, 0.17, z]); } k.cone(d, 0.06, 0.34, [0, 0.52, -0.38], [-2.0, 0, 0], 5); k.gem('#a8f0ff', 0.022, [-0.05, 0.61, 0.48]); k.gem('#a8f0ff', 0.022, [0.05, 0.61, 0.48]); return k.done(); },
  golem: () => { const k = new Kit(), c = '#6f63a8', g = '#c9b4ff'; k.gem(c, 0.34, [0, 0.66, 0], [1, 1, 0.8]); k.gem(g, 0.14, [0, 0.7, 0.2]); k.gem(c, 0.17, [0, 1.06, 0.04]); for (const x of [-1, 1]) { k.gem(c, 0.17, [0.4 * x, 0.72, 0], [0.8, 1, 0.8]); k.gem(g, 0.13, [0.46 * x, 0.42, 0.08], [0.8, 1.5, 0.8]); k.gem(c, 0.14, [0.17 * x, 0.18, 0], [0.8, 1.4, 0.9]); } return k.done(); },
  granary: () => { const k = new Kit(); k.cyl('#8a6a48', 0.36, 0.4, 0.6, [0, 0.36, 0], undefined, 8); k.cone('#d8e2ec', 0.5, 0.42, [0, 0.86, 0], undefined, 8); k.box('#4a3626', [0.18, 0.3, 0.04], [0, 0.22, 0.38]); k.cyl('#5a4430', 0.42, 0.42, 0.05, [0, 0.62, 0], undefined, 8); return k.done(); },
  banner: () => { const k = new Kit(); k.cyl('#6b4f3a', 0.025, 0.03, 1.5, [0, 0.75, 0]); k.box('#c9a24a', [0.5, 0.03, 0.03], [0, 1.45, 0]); k.box('#3f6ea8', [0.42, 0.62, 0.02], [0, 1.12, 0.02]); k.gem('#e8d9a6', 0.1, [0, 1.15, 0.04], [1, 1.4, 0.3]); k.ball('#8893a0', 0.14, [0, 0.05, 0], [1, 0.5, 1]); return k.done(); },
  icewall: () => { const k = new Kit(); k.gem('#bfe9f8', 0.34, [0, 0.55, 0], [0.9, 2, 0.9]); k.gem('#9ed7ee', 0.22, [0.2, 0.36, 0.12], [0.8, 1.9, 0.8], [0, 0.4, -0.2]); k.gem('#d8f4ff', 0.2, [-0.2, 0.34, -0.08], [0.8, 1.8, 0.8], [0, 0.8, 0.25]); return k.done(); },
  brazier: () => { const k = new Kit(); k.cyl('#3d3633', 0.3, 0.16, 0.24, [0, 0.62, 0], undefined, 8); for (let i = 0; i < 3; i++) { const a = i * 2.1; k.cyl('#3d3633', 0.025, 0.03, 0.65, [Math.sin(a) * 0.16, 0.3, Math.cos(a) * 0.16], [Math.cos(a) * 0.25, 0, -Math.sin(a) * 0.25]); } k.cone('#ff8a3a', 0.2, 0.5, [0, 0.95, 0]); k.cone('#ffd27a', 0.1, 0.34, [0.04, 0.92, 0.06]); return k.done(); },
  anchor: () => { const k = new Kit(); k.gem('#7fb0e0', 0.3, [0, 0.8, 0], [0.8, 2.2, 0.8]); for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 2; k.box('#3b4a66', [0.1, 0.3, 0.1], [Math.sin(a) * 0.3, 0.15, Math.cos(a) * 0.3]); } k.add(new THREE.TorusGeometry(0.34, 0.03, 4, 12), '#c9a24a', [0, 0.5, 0], [Math.PI / 2, 0, 0]); return k.done(); },
};
const cache = new Map<string, THREE.BufferGeometry>();
export function unitGeometry(look: string) { let g = cache.get(look); if (!g) cache.set(look, (g = (LOOKS[look] ?? LOOKS.reaver)())); return g; }
export const PROPS: Record<string, () => THREE.BufferGeometry> = {
  tree: () => { const k = new Kit(); k.cyl('#4d3a2c', 0.045, 0.07, 0.35, [0, 0.17, 0], undefined, 5); k.cone('#2f5148', 0.34, 0.5, [0, 0.5, 0], undefined, 7); k.cone('#38604f', 0.26, 0.42, [0, 0.78, 0], [0, 0.5, 0], 7); k.cone('#dfeaf2', 0.17, 0.32, [0, 1.03, 0], [0, 0.9, 0], 7); return k.done(); },
  ruin: () => { const k = new Kit(); k.box('#77737c', [0.2, 0.62, 0.2], [-0.28, 0.31, -0.24], [0, 0.1, 0.05]); k.box('#68646e', [0.2, 0.34, 0.2], [0.28, 0.17, -0.28], [0, 0.3, 0]); k.box('#77737c', [0.56, 0.16, 0.16], [0.05, 0.08, 0.34], [0, 0.25, 0]); k.box('#dbe5ee', [0.22, 0.04, 0.22], [-0.3, 0.64, -0.24], [0, 0.1, 0.05]); return k.done(); },
  crystal: () => { const k = new Kit(); k.gem('#a98cf0', 0.13, [-0.3, 0.2, -0.28], [1, 2.4, 1], [0.1, 0, 0.2]); k.gem('#c9b0ff', 0.09, [0.32, 0.13, -0.3], [1, 2, 1], [0, 0, -0.3]); k.gem('#8f74dc', 0.08, [0.34, 0.1, 0.32], [1, 1.8, 1], [0.2, 0, -0.2]); return k.done(); },
  fort: () => { const k = new Kit(); for (const [x, z] of [[-0.38, 0], [0.38, 0], [0, -0.38], [0, 0.38]] as const) k.box('#8d8371', x ? [0.12, 0.26, 0.5] : [0.5, 0.26, 0.12], [x, 0.13, z]); for (const [x, z] of [[-0.38, -0.38], [0.38, -0.38], [-0.38, 0.38], [0.38, 0.38]] as const) { k.box('#9c917d', [0.2, 0.42, 0.2], [x, 0.21, z]); k.box('#e2ebf3', [0.2, 0.03, 0.2], [x, 0.435, z]); } return k.done(); },
  cliff: () => { const k = new Kit(); k.add(new THREE.DodecahedronGeometry(0.58, 0), '#565c69', [0, 0.5, 0], [0.4, 0.3, 0.1], [0.95, 1.5, 0.95]); k.add(new THREE.DodecahedronGeometry(0.3, 0), '#dfe9f2', [0.02, 1.2, 0], [0.2, 0.6, 0], [1.1, 0.5, 1.1]); return k.done(); },
  reed: () => { const k = new Kit(); for (let i = 0; i < 7; i++) { const a = i * 2.4, r = 0.18 + (i % 3) * 0.1; k.cone('#7d8350', 0.02, 0.34 + (i % 3) * 0.08, [Math.sin(a) * r, 0.16, Math.cos(a) * r], [0.15, 0, 0.1], 4); } return k.done(); },
  plank: () => { const k = new Kit(); for (let i = 0; i < 4; i++) k.box(i % 2 ? '#8b6c50' : '#7a5d44', [0.22, 0.06, 1.0], [-0.375 + i * 0.25, 0.03, 0]); return k.done(); },
  rail: () => { const k = new Kit(); k.box('#5f4835', [0.08, 0.34, 0.08], [0, 0.17, 0]); k.box('#dfe9f2', [0.1, 0.03, 0.1], [0, 0.35, 0]); return k.done(); },
  peak: () => { const k = new Kit(); k.cone('#6f8198', 1, 1.5, [0, 0.75, 0], undefined, 5); k.cone('#eef4fa', 0.52, 0.78, [0, 1.12, 0], undefined, 5); return k.done(); },
};
