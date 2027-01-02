// Renders a BattleState and animates its events. Nothing here feeds back into the simulation.
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'; import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'; import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'; import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import type { BattleState, Element, GameEvent, Pos, TerrainId, Unit } from '../core/types.ts';
import { hashSeed } from '../core/rng.ts'; import { TERRAIN } from '../content/terrain.ts'; import { PROPS, unitGeometry } from './models.ts';
export type Quality = 'low' | 'balanced' | 'high' | 'cinematic';
interface Preset { dpr: number; shadow: number; snow: number; bloom: boolean; particles: number; aa: boolean; lights: number }
export const PRESETS: Record<Quality, Preset> = { low: { dpr: 1, shadow: 0, snow: 250, bloom: false, particles: 120, aa: false, lights: 1 }, balanced: { dpr: 1.25, shadow: 1024, snow: 700, bloom: false, particles: 260, aa: true, lights: 2 }, high: { dpr: 1.5, shadow: 2048, snow: 1400, bloom: true, particles: 420, aa: true, lights: 4 }, cinematic: { dpr: 2, shadow: 4096, snow: 2600, bloom: true, particles: 600, aa: true, lights: 6 } };
export const EL_COLOR: Record<Element, string> = { physical: '#ffe6c2', frost: '#9be8ff', fire: '#ff9a4a', arcane: '#c79bff', storm: '#ffe978', wind: '#dff5ee' };
export const SIDE_COLOR = { player: '#63b3ff', enemy: '#ff6a5c' };
export interface Palette { sky: string; fog: string; sun: string; ground: string; accent: string }
const STEP = 0.42, rnd = (...k: (string | number)[]) => (hashSeed(...k) % 10000) / 10000;
interface Actor { mesh: THREE.Mesh; mat: THREE.MeshStandardMaterial; ring: THREE.Mesh; group: THREE.Group; u: Unit; phase: number; hp: number; dead: boolean }
interface Tween { t: number; d: number; f: (k: number) => void; done: () => void }
type Group = 'matte' | 'wet' | 'ice' | 'water' | 'glow';
const GROUP: Record<TerrainId, Group> = { snow: 'matte', stone: 'wet', bridge: 'wet', forest: 'matte', ruins: 'wet', highland: 'matte', shallow: 'water', deep: 'water', ice: 'ice', fort: 'wet', marsh: 'wet', crystal: 'glow', ash: 'matte', wall: 'matte' };
export class BattleScene {
  renderer: THREE.WebGLRenderer; scene = new THREE.Scene(); camera = new THREE.PerspectiveCamera(34, 1, 0.1, 120); composer: EffectComposer | null = null; canvas: HTMLCanvasElement;
  quality: Quality = 'high'; auto = true; speed = 1; reduced = false; shakeAmt = 0.6; actors = new Map<string, Actor>(); w = 1; h = 1; tiles: BattleState['tiles'] = [];
  private tops = new Map<Group, THREE.InstancedMesh>(); private sides!: THREE.InstancedMesh; private props = new Map<string, THREE.InstancedMesh>(); private board = new THREE.Group(); private env = new THREE.Group();
  private marks!: THREE.InstancedMesh; private tweens: Tween[] = []; private sun = new THREE.DirectionalLight('#fff', 2.35); private hemi = new THREE.HemisphereLight('#cfe4ff', '#39465e', 0.95); private warm = new THREE.PointLight('#ffb063', 2.6, 5, 1.7); private lamps: THREE.PointLight[] = [];
  private snow: THREE.Points | null = null; private parts!: THREE.Points; private pData: { v: THREE.Vector3; life: number; max: number; g: number }[] = []; private pHead = 0; private shots: THREE.Mesh[] = []; private ringFx: THREE.Mesh[] = [];
  private target = new THREE.Vector3(); private goal = new THREE.Vector3(); yaw = Math.PI * 0.14; pitch = 0.88; dist = 14; private distGoal = 14; private yawGoal = Math.PI * 0.14; private shake = 0; private last = performance.now(); private running = false; private ray = new THREE.Raycaster();
  frameMs: number[] = []; private slow = 0; fast = 0; onFrame: (() => void) | null = null; active: string | null = null; drawCalls = 0; private time = 0; private waterMat: THREE.MeshStandardMaterial; private disposed = false;
  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas; this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.16; this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.scene.add(this.board, this.env, this.hemi, this.sun, this.sun.target, this.warm); this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.03;
    this.waterMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.12, metalness: 0.25, transparent: true, opacity: 0.9 });
    this.waterMat.onBeforeCompile = sh => { sh.uniforms.uT = this.uT; sh.vertexShader = 'uniform float uT;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vec4 wp0 = instanceMatrix * vec4(position,1.0); if(position.y>0.0) transformed.y += sin(wp0.x*2.3+uT*1.3)*0.018+cos(wp0.z*2.9+uT)*0.018;'); };
    const G = new THREE.PlaneGeometry(0.94, 0.94).rotateX(-Math.PI / 2); const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d')!; g.strokeStyle = '#fff'; g.lineWidth = 5; g.fillStyle = 'rgba(255,255,255,.38)'; g.beginPath(); g.roundRect(4, 4, 56, 56, 10); g.fill(); g.stroke();
    this.marks = new THREE.InstancedMesh(G, new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, opacity: 0.85, toneMapped: false }), 600); this.marks.count = 0; this.marks.renderOrder = 2; this.marks.frustumCulled = false; this.scene.add(this.marks);
    for (let i = 0; i < 6; i++) { const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.09), new THREE.MeshBasicMaterial({ color: '#fff' })); m.visible = false; this.shots.push(m); this.scene.add(m); const r = new THREE.Mesh(new THREE.RingGeometry(0.8, 1, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide })); r.visible = false; this.ringFx.push(r); this.scene.add(r); }
  }
  private uT = { value: 0 };
  detectQuality(): Quality { const gl = this.renderer.getContext(), e = gl.getExtension('WEBGL_debug_renderer_info'), n = String(e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : ''); return /swiftshader|llvmpipe|software|basic render/i.test(n) ? 'low' : /rtx|gtx|radeon rx|arc|apple m/i.test(n) ? 'high' : 'balanced'; }
  setQuality(q: Quality | 'auto') { this.auto = q === 'auto'; this.quality = q === 'auto' ? this.detectQuality() : q; this.applyQuality(); }
  private applyQuality() {
    const p = PRESETS[this.quality]; this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, p.dpr)); this.renderer.shadowMap.enabled = p.shadow > 0; this.sun.castShadow = p.shadow > 0;
    if (p.shadow) { this.sun.shadow.mapSize.set(p.shadow, p.shadow); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; }
    this.buildParticles(p.particles); this.buildSnow(p.snow); this.scene.traverse(o => { const m = (o as THREE.Mesh).material as THREE.Material | undefined; if (m) m.needsUpdate = true; });
    this.composer?.dispose(); this.composer = null; this.resize();
    if (p.bloom) { const s = this.renderer.getSize(new THREE.Vector2()); const rt = new THREE.WebGLRenderTarget(s.x, s.y, { type: THREE.HalfFloatType, samples: 4 }); this.composer = new EffectComposer(this.renderer, rt); this.composer.addPass(new RenderPass(this.scene, this.camera)); this.composer.addPass(new UnrealBloomPass(s, 0.32, 0.5, 0.88)); this.composer.addPass(new OutputPass()); this.composer.setPixelRatio(this.renderer.getPixelRatio()); this.composer.setSize(s.x, s.y); }
  }
  resize() { const r = this.canvas.parentElement?.getBoundingClientRect(); if (!r || !r.width) return; this.renderer.setSize(r.width, r.height, false); this.composer?.setSize(r.width, r.height); this.camera.aspect = r.width / r.height; this.camera.setViewOffset(r.width, r.height, r.width * this.offset[0], r.height * this.offset[1], r.width, r.height); this.camera.updateProjectionMatrix(); }
  /** Shifts the board inside the frame so panels do not cover it. Fractions of the view. */
  offset: [number, number] = [0, 0.085]; setOffset(x: number, y: number) { this.offset = [x, y]; this.resize(); }
  private buildSnow(n: number) {
    if (this.snow) { this.scene.remove(this.snow); this.snow.geometry.dispose(); (this.snow.material as THREE.Material).dispose(); }
    const a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = Math.random() * 26 - 13; a[i * 3 + 1] = Math.random() * 9; a[i * 3 + 2] = Math.random() * 22 - 11; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(a, 3));
    const m = new THREE.ShaderMaterial({ uniforms: { uT: this.uT, uC: { value: new THREE.Color(this.pal?.accent === '#e0764a' ? '#c9b3a6' : '#ffffff') } }, transparent: true, depthWrite: false, vertexShader: 'uniform float uT; varying float vA; void main(){ vec3 p=position; float s=.35+fract(position.x*7.3)*.5; p.y=mod(p.y-uT*s,9.0); p.x=mod(p.x+13.0+uT*.55+sin(uT*.7+position.z*3.0)*.35,26.0)-13.0; vec4 m=modelViewMatrix*vec4(p,1.0); vA=.75*smoothstep(0.0,.8,p.y); gl_PointSize=(1.4+fract(position.z*5.1)*2.2)*16.0/-m.z; gl_Position=projectionMatrix*m; }', fragmentShader: 'uniform vec3 uC; varying float vA; void main(){ float d=length(gl_PointCoord-.5); if(d>.5) discard; gl_FragColor=vec4(uC,vA*(1.0-d*2.0)); }' });
    this.snow = new THREE.Points(g, m); this.snow.frustumCulled = false; this.scene.add(this.snow);
  }
  private buildParticles(n: number) {
    if (this.parts) { this.scene.remove(this.parts); this.parts.geometry.dispose(); (this.parts.material as THREE.Material).dispose(); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3).fill(-99), 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    this.parts = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.13, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })); this.parts.frustumCulled = false; this.pData = Array.from({ length: n }, () => ({ v: new THREE.Vector3(), life: 0, max: 1, g: 0 })); this.pHead = 0; this.scene.add(this.parts);
  }
  burst(p: THREE.Vector3, color: string, n: number, o: { up?: number; spread?: number; g?: number; life?: number } = {}) {
    if (this.reduced) n = Math.ceil(n / 3); const pos = this.parts.geometry.attributes.position as THREE.BufferAttribute, col = this.parts.geometry.attributes.color as THREE.BufferAttribute, c = new THREE.Color(color);
    for (let i = 0; i < n; i++) { const k = this.pHead++ % this.pData.length, d = this.pData[k], s = o.spread ?? 1.6; pos.setXYZ(k, p.x + (Math.random() - 0.5) * 0.3, p.y + Math.random() * 0.3, p.z + (Math.random() - 0.5) * 0.3); col.setXYZ(k, c.r, c.g, c.b); d.v.set((Math.random() - 0.5) * s, (o.up ?? 1.6) * (0.4 + Math.random()), (Math.random() - 0.5) * s); d.life = d.max = (o.life ?? 0.7) * (0.6 + Math.random() * 0.6); d.g = o.g ?? 3; }
    pos.needsUpdate = col.needsUpdate = true;
  }
  pos3(p: Pos, lift = 0) { const t = this.tiles[p.y * this.w + p.x]; return new THREE.Vector3(p.x - this.w / 2 + 0.5, this.topOf(t) + lift, p.y - this.h / 2 + 0.5); }
  private topOf(t: BattleState['tiles'][0]) { return t.elev * STEP - (t.t === 'shallow' ? 0.13 : t.t === 'deep' ? 0.2 : t.t === 'marsh' ? 0.07 : t.t === 'ice' ? 0.05 : 0); }
  pal: Palette | null = null;
  load(s: BattleState, pal: Palette) {
    this.pal = pal; this.w = s.w; this.h = s.h; this.tiles = s.tiles; this.scene.background = new THREE.Color(pal.sky); this.scene.fog = new THREE.Fog(pal.fog, 15, 40); this.sun.color.set(pal.sun); this.hemi.color.set(pal.sky).lerp(new THREE.Color('#cfe0f5'), pal.accent === '#e0764a' ? 0.6 : 0.2); this.sun.position.set(-8.5, 8.2, 5.5); const c = this.sun.shadow.camera; c.left = c.bottom = -10; c.right = c.top = 10; c.near = 2; c.far = 28; c.updateProjectionMatrix();
    for (const a of this.actors.values()) this.drop(a); this.actors.clear(); this.buildBoard(); this.buildEnv(pal);
    for (const u of s.units) if (u.alive && !u.escaped) this.spawn(u);
    this.target.set(0, 0, 0.3); this.goal.copy(this.target); const a = this.canvas.clientWidth / Math.max(1, this.canvas.clientHeight); this.dist = this.distGoal = Math.max(s.h * 1.85, (s.w * 2.25) / Math.max(1, a)); this.buildSnow(PRESETS[this.quality].snow); this.marks.count = 0; this.active = null;
  }
  private buildBoard() {
    for (const o of this.board.children) { const m = o as THREE.InstancedMesh; m.geometry.dispose(); if (m.material !== this.waterMat) (m.material as THREE.Material).dispose(); m.dispose(); } this.board.clear(); this.tops.clear(); this.props.clear(); const N = this.w * this.h;
    const slab = new THREE.BoxGeometry(0.98, 0.16, 0.98), col = new THREE.BoxGeometry(0.97, 1, 0.97);
    const M: Record<Group, THREE.Material> = { matte: new THREE.MeshStandardMaterial({ roughness: 0.95 }), wet: new THREE.MeshStandardMaterial({ roughness: 0.38, metalness: 0.12 }), ice: new THREE.MeshStandardMaterial({ roughness: 0.08, metalness: 0.2, emissive: '#2b6f8c', emissiveIntensity: 0.18 }), water: this.waterMat, glow: new THREE.MeshStandardMaterial({ roughness: 0.3, metalness: 0.2, emissive: '#5a3fb0', emissiveIntensity: 0.35 }) };
    for (const g of Object.keys(M) as Group[]) { const m = new THREE.InstancedMesh(slab, M[g], N); m.receiveShadow = true; m.castShadow = g !== 'water'; m.frustumCulled = false; m.userData.pick = true; this.tops.set(g, m); this.board.add(m); }
    this.sides = new THREE.InstancedMesh(col, new THREE.MeshStandardMaterial({ roughness: 1 }), N); this.sides.receiveShadow = true; this.sides.castShadow = true; this.sides.frustumCulled = false; this.board.add(this.sides);
    const pm = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.85 }), cm = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.15, emissive: '#7b58e0', emissiveIntensity: 0.5 });
    for (const k of ['tree', 'ruin', 'crystal', 'fort', 'cliff', 'reed', 'plank', 'rail']) { const m = new THREE.InstancedMesh(PROPS[k](), k === 'crystal' ? cm : pm, N * 3); m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; this.props.set(k, m); this.board.add(m); }
    this.refreshTiles();
  }
  refreshTiles() {
    const n: Record<string, number> = {}, O = new THREE.Object3D(), C = new THREE.Color(), white = new THREE.Color('#ffffff');
    const put = (m: THREE.InstancedMesh, key: string, x: number, y: number, z: number, ry = 0, s: number | [number, number, number] = 1, c?: THREE.Color) => { const i = (n[key] = (n[key] ?? -1) + 1); O.position.set(x, y, z); O.rotation.set(0, ry, 0); if (typeof s === 'number') O.scale.setScalar(s); else O.scale.set(...s); O.updateMatrix(); m.setMatrixAt(i, O.matrix); if (c) m.setColorAt(i, c); };
    for (let i = 0; i < this.tiles.length; i++) {
      const t = this.tiles[i], x = i % this.w, z = Math.floor(i / this.w), wx = x - this.w / 2 + 0.5, wz = z - this.h / 2 + 0.5, top = this.topOf(t), j = rnd(x, z, 'c'); const base = t.t === 'forest' ? '#b9cbd0' : t.t === 'wall' ? '#8d97a6' : t.t === 'bridge' ? '#5f4a3a' : t.t === 'snow' ? this.pal!.ground : TERRAIN[t.t].color;
      C.set(base).lerp(white, j * 0.1); if ((x + z) % 2) C.multiplyScalar(0.955); if (t.fire) C.lerp(new THREE.Color('#ff6a2a'), 0.55); if (t.mist) C.lerp(white, 0.5);
      const g = GROUP[t.t]; put(this.tops.get(g)!, g, wx, top - 0.08, wz, 0, 1, C); const hgt = top + 0.9; C.set('#66707f').lerp(new THREE.Color(this.pal!.ground), 0.25).multiplyScalar(0.8 + j * 0.25); put(this.sides, 'sides', wx, top - 0.16 - hgt / 2, wz, 0, [1, hgt, 1], C);
      const P = (k: string, px: number, pz: number, r = 0, s: number | [number, number, number] = 1, dy = 0) => put(this.props.get(k)!, k, wx + px, top + dy, wz + pz, r, s);
      if (t.t === 'forest') { const q = Math.floor(j * 4); for (let a = 0; a < 3; a++) { const an = ((a + q * 0.3) / 3) * 6.28 + 0.6; P('tree', Math.cos(an) * 0.4, Math.sin(an) * 0.4, an, 0.38 + rnd(i, a) * 0.2); } }
      if (t.t === 'ruins') P('ruin', 0, 0, Math.floor(j * 4) * 1.57); if (t.t === 'crystal') P('crystal', 0, 0, Math.floor(j * 4) * 1.57, 0.85 + j * 0.5); if (t.t === 'fort') P('fort', 0, 0); if (t.t === 'marsh') P('reed', 0, 0, j * 6); if (t.t === 'wall') P('cliff', 0, 0, j * 6, [0.92, 0.8 + j * 0.5, 0.92], -0.1);
      if (t.t === 'bridge') { P('plank', 0, 0, 0); for (const [dz, e] of [[-1, -0.46], [1, 0.46]] as const) { const o = z + dz >= 0 && z + dz < this.h ? this.tiles[i + dz * this.w] : null; if (!o || o.t !== 'bridge') P('rail', -0.3, e), P('rail', 0.3, e); } }
    }
    for (const [g, m] of this.tops) { m.count = (n[g] ?? -1) + 1; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; m.computeBoundingSphere(); } this.sides.count = this.tiles.length; this.sides.instanceMatrix.needsUpdate = true; if (this.sides.instanceColor) this.sides.instanceColor.needsUpdate = true;
    for (const [k, m] of this.props) { m.count = (n[k] ?? -1) + 1; m.instanceMatrix.needsUpdate = true; }
    const spots: THREE.Vector3[] = []; this.tiles.forEach((t, i) => { if (t.fire) spots.unshift(this.pos3({ x: i % this.w, y: Math.floor(i / this.w) }, 0.7)); else if (t.t === 'fort' || (t.t === 'ruins' && i % 3 === 0)) spots.push(this.pos3({ x: i % this.w, y: Math.floor(i / this.w) }, 0.8)); });
    const L = PRESETS[this.quality].lights; while (this.lamps.length < L) { const l = new THREE.PointLight('#ff9d4d', 5, 4.5, 1.8); this.lamps.push(l); this.scene.add(l); } this.lamps.forEach((l, i) => { l.visible = i < L && i < spots.length; if (spots[i]) l.position.copy(spots[i]); });
  }
  private buildEnv(pal: Palette) {
    for (const o of this.env.children) { const m = o as THREE.InstancedMesh; m.geometry.dispose(); (m.material as THREE.Material).dispose(); m.dispose?.(); } this.env.clear();
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(110, 110, 44, 44).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: new THREE.Color(pal.ground).multiplyScalar(0.72), roughness: 1, flatShading: true })); const p = ground.geometry.attributes.position as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), d = Math.max(0, Math.max(Math.abs(x) - this.w / 2, Math.abs(z) - this.h / 2) - 0.6); p.setY(i, -0.72 + Math.min(1.6, d * 0.1) * (0.3 + rnd(Math.round(x), Math.round(z)) * 1.1)); } ground.geometry.computeVertexNormals(); ground.receiveShadow = true; this.env.add(ground);
    const pm = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1 }), O = new THREE.Object3D(); const trees = new THREE.InstancedMesh(PROPS.tree(), pm, 90), peaks = new THREE.InstancedMesh(PROPS.peak(), pm, 26); let n = 0;
    for (let i = 0; n < 90 && i < 400; i++) { const a = rnd(i, 'ta') * 6.28, r = 7 + rnd(i, 'tr') * 15, x = Math.cos(a) * r * 1.15, z = Math.sin(a) * r; if (Math.abs(x) < this.w / 2 + 1.3 && Math.abs(z) < this.h / 2 + 1.3) continue; if (z > this.h / 2 + 1 && Math.abs(x) < 9) continue; O.position.set(x, -0.6, z); O.rotation.set(0, a * 3, 0); O.scale.setScalar(0.9 + rnd(i, 's') * 1.1); O.updateMatrix(); trees.setMatrixAt(n++, O.matrix); } trees.count = n;
    for (let i = 0; i < 26; i++) { const a = (i / 26) * 6.28 + rnd(i) * 0.2, r = 27 + rnd(i, 'r') * 9; O.position.set(Math.cos(a) * r, -1.2, Math.sin(a) * r); O.rotation.set(0, rnd(i, 'y') * 6, 0); O.scale.set(4 + rnd(i, 'a') * 4, 3.5 + rnd(i, 'b') * 5, 4 + rnd(i, 'd') * 4); O.updateMatrix(); peaks.setMatrixAt(i, O.matrix); } this.env.add(trees, peaks);
  }
  private spawn(u: Unit) {
    const old = this.actors.get(u.id); if (old) this.drop(old);
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.62, metalness: 0.08, transparent: true }), mesh = new THREE.Mesh(unitGeometry(u.look), mat); mesh.castShadow = true; mesh.receiveShadow = true;
    const ring = new THREE.Mesh(RING, new THREE.MeshBasicMaterial({ color: SIDE_COLOR[u.side], transparent: true, opacity: 0.9, depthWrite: false, toneMapped: false })); ring.position.y = 0.03; ring.renderOrder = 3; const group = new THREE.Group(); group.add(mesh, ring); group.position.copy(this.pos3(u)); mesh.rotation.y = this.faceY(u.face); this.scene.add(group);
    this.actors.set(u.id, { mesh, mat, ring, group, u, phase: rnd(u.id) * 6, hp: u.hp, dead: false });
  }
  private drop(a: Actor) { this.scene.remove(a.group); a.mat.dispose(); (a.ring.material as THREE.Material).dispose(); }
  private faceY(f: number) { return [Math.PI / 2, 0, -Math.PI / 2, Math.PI][f]; }
  /** Snap everything to the authoritative state. Always called after an animation, so visuals can never drift from the rules. */
  sync(s: BattleState) {
    if (s.tiles !== this.tiles) { this.tiles = s.tiles; this.refreshTiles(); }
    for (const u of s.units) { let a = this.actors.get(u.id); const here = u.alive && !u.escaped; if (!here) { if (a) { this.drop(a); this.actors.delete(u.id); } continue; } if (!a) { this.spawn(u); a = this.actors.get(u.id)!; } a.u = u; a.hp = u.hp; a.group.position.copy(this.pos3(u)); a.mesh.position.set(0, 0, 0); a.mesh.rotation.set(0, this.faceY(u.face), 0); a.mesh.scale.setScalar(1); a.mat.opacity = u.statuses.some(x => x.id === 'concealed') || this.tiles[u.y * this.w + u.x].mist ? 0.5 : 1; a.mat.emissive.set(u.statuses.some(x => x.id === 'frozen') ? '#3aa0d0' : '#000'); }
    for (const [id, a] of this.actors) if (!s.units.some(u => u.id === id)) { this.drop(a); this.actors.delete(id); }
  }
  setMarks(list: { p: Pos; c: string; s?: number }[]) { const O = new THREE.Object3D(), C = new THREE.Color(); this.marks.count = Math.min(600, list.length); list.slice(0, 600).forEach((m, i) => { O.position.copy(this.pos3(m.p, 0.025 + i * 0.00004)); O.scale.setScalar(m.s ?? 1); O.updateMatrix(); this.marks.setMatrixAt(i, O.matrix); this.marks.setColorAt(i, C.set(m.c)); }); this.marks.instanceMatrix.needsUpdate = true; if (this.marks.instanceColor) this.marks.instanceColor.needsUpdate = true; }
  pick(cx: number, cy: number): Pos | null {
    const r = this.canvas.getBoundingClientRect(); this.ray.setFromCamera(new THREE.Vector2(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1), this.camera);
    let best: { d: number; p: Pos } | null = null; for (const a of this.actors.values()) { const h = this.ray.ray.intersectBox(new THREE.Box3().setFromCenterAndSize(a.group.position.clone().add(new THREE.Vector3(0, 0.5, 0)), new THREE.Vector3(0.5, 1, 0.5)), new THREE.Vector3()); if (h) { const d = h.distanceTo(this.ray.ray.origin); if (!best || d < best.d) best = { d, p: { x: a.u.x, y: a.u.y } }; } }
    for (const h of this.ray.intersectObjects([...this.tops.values()].filter(m => m.count), false)) { if (best && best.d < h.distance) break; const x = Math.floor(h.point.x + this.w / 2), y = Math.floor(h.point.z + this.h / 2); if (x >= 0 && y >= 0 && x < this.w && y < this.h) return { x, y }; break; } return best?.p ?? null;
  }
  screen(p: THREE.Vector3) { const v = p.clone().project(this.camera); return { x: (v.x * 0.5 + 0.5) * this.canvas.clientWidth, y: (-v.y * 0.5 + 0.5) * this.canvas.clientHeight, ok: v.z < 1 }; }
  headOf(id: string) { const a = this.actors.get(id); if (!a) return null; const g = a.mesh.geometry; if (!g.boundingBox) g.computeBoundingBox(); return this.screen(a.group.position.clone().add(new THREE.Vector3(0, g.boundingBox!.max.y + 0.22, 0))); }
  orbit(dx: number, dy: number) { this.yawGoal -= dx * 0.006; this.pitch = Math.max(0.5, Math.min(1.35, this.pitch + dy * 0.004)); } rotate(d: number) { this.yawGoal += (d * Math.PI) / 4; } zoom(d: number) { this.distGoal = Math.max(7, Math.min(24, this.distGoal * (1 + d * 0.1))); }
  pan(dx: number, dy: number) { const s = this.dist * 0.0016, c = Math.cos(this.yaw), n = Math.sin(this.yaw); this.goal.x -= (dx * c + dy * n) * s; this.goal.z -= (-dx * n + dy * c) * s; this.goal.x = Math.max(-this.w / 2, Math.min(this.w / 2, this.goal.x)); this.goal.z = Math.max(-this.h / 2, Math.min(this.h / 2, this.goal.z)); }
  focus(p: Pos, k = 0.35) { if (this.reduced) return; const v = this.pos3(p); this.goal.set(v.x * k, 0, v.z * k + 0.3); }
  start() { if (this.running) return; this.running = true; this.last = performance.now(); const loop = (t: number) => { if (!this.running) return; requestAnimationFrame(loop); this.frame(t); }; requestAnimationFrame(loop); }
  stop() { this.running = false; }
  private frame(now: number) {
    const raw = now - this.last; this.last = now; const dt = Math.min(0.1, raw / 1000); this.time += dt; this.uT.value = this.time; if (raw < 1000) { this.frameMs.push(raw); if (this.frameMs.length > 600) this.frameMs.shift(); }
    if (this.auto && this.quality !== 'low') { this.slow = raw > 26 ? this.slow + 1 : Math.max(0, this.slow - 0.5); if (this.slow > 90) { this.slow = 0; this.quality = ({ cinematic: 'high', high: 'balanced', balanced: 'low' } as const)[this.quality]; this.applyQuality(); } }
    const sp = this.fast ? 40 : this.speed * 1.0; for (const t of this.tweens.slice()) { t.t += dt * sp; const k = Math.min(1, t.t / t.d); t.f(k); if (k >= 1) { this.tweens.splice(this.tweens.indexOf(t), 1); t.done(); } }
    for (const a of this.actors.values()) { if (a.dead) continue; const on = a.u.id === this.active; if (!a.u.structure && !this.reduced) { a.mesh.scale.y = 1 + Math.sin(this.time * 2.2 + a.phase) * 0.014; } const s = on ? 1.1 + Math.sin(this.time * 4) * 0.07 : 1; a.ring.scale.setScalar(s); }
    const act = this.active ? this.actors.get(this.active) : null; if (act) { this.warm.visible = true; this.warm.position.lerp(act.group.position.clone().add(new THREE.Vector3(0.5, 1.3, 0.7)), 0.15); } else this.warm.visible = false; this.lamps.forEach((l, i) => { if (l.visible) l.intensity = 4.6 + Math.sin(this.time * 9 + i * 2) * 0.6; });
    const pos = this.parts.geometry.attributes.position as THREE.BufferAttribute, col = this.parts.geometry.attributes.color as THREE.BufferAttribute; let any = false; this.pData.forEach((d, i) => { if (d.life <= 0) return; any = true; d.life -= dt; if (d.life <= 0) { pos.setY(i, -99); return; } d.v.y -= d.g * dt; pos.setXYZ(i, pos.getX(i) + d.v.x * dt, pos.getY(i) + d.v.y * dt, pos.getZ(i) + d.v.z * dt); const f = 1 - dt * 1.8; col.setXYZ(i, col.getX(i) * f, col.getY(i) * f, col.getZ(i) * f); }); if (any) pos.needsUpdate = col.needsUpdate = true;
    if (Math.random() < 0.5) this.tiles.forEach((t, i) => { if (t.fire && Math.random() < 0.1) this.burst(this.pos3({ x: i % this.w, y: Math.floor(i / this.w) }, 0.05), '#ff8a3a', 1, { up: 1.3, g: -0.4, spread: 0.3, life: 0.8 }); });
    const e = 1 - Math.pow(0.002, dt); this.yaw += (this.yawGoal - this.yaw) * e; this.dist += (this.distGoal - this.dist) * e; this.target.lerp(this.goal, e * 0.7); const cp = Math.cos(this.pitch), d = this.dist; this.camera.position.set(this.target.x + Math.sin(this.yaw) * cp * d, this.target.y + Math.sin(this.pitch) * d, this.target.z + Math.cos(this.yaw) * cp * d); if (this.shake > 0.001) { const s = this.shake * this.shakeAmt; this.camera.position.x += (Math.random() - 0.5) * s; this.camera.position.y += (Math.random() - 0.5) * s; this.shake *= 0.86; } this.camera.lookAt(this.target);
    if (this.composer) this.composer.render(); else this.renderer.render(this.scene, this.camera); this.drawCalls = this.renderer.info.render.calls; this.onFrame?.();
  }
  tween(d: number, f: (k: number) => void): Promise<void> { return new Promise(done => { if (this.disposed || !this.running) { f(1); done(); return; } this.tweens.push({ t: 0, d: Math.max(0.001, d), f, done }); }); }
  wait(s: number) { return this.tween(s, () => {}); }
  private async ring(p: THREE.Vector3, c: string, r: number) { const m = this.ringFx.find(x => !x.visible); if (!m) return; m.visible = true; m.position.copy(p); m.position.y += 0.06; const mt = m.material as THREE.MeshBasicMaterial; mt.color.set(c); await this.tween(0.4, k => { m.scale.setScalar(0.2 + r * k); mt.opacity = 1 - k; }); m.visible = false; }
  /** Animate one event. */
  async play(ev: GameEvent, after: BattleState): Promise<void> {
    const R = this.reduced;
    switch (ev.e) {
      case 'move': { const a = this.actors.get(ev.id); if (!a) return; const pts = ev.path.map(p => this.pos3(p));
        for (let i = 1; i < pts.length; i++) { const from = pts[i - 1], to = pts[i], big = ev.kind === 'leap' || ev.kind === 'charge', d = ev.kind === 'walk' ? 0.15 : ev.kind === 'push' ? 0.11 : 0.34; if (ev.kind !== 'push') a.mesh.rotation.y = Math.atan2(to.x - from.x, to.z - from.z); await this.tween(d, k => { a.group.position.lerpVectors(from, to, k); a.group.position.y += Math.sin(k * Math.PI) * (ev.kind === 'leap' ? 1.3 : big ? 0.15 : R ? 0 : 0.09); }); const t = this.tiles[ev.path[i].y * this.w + ev.path[i].x]; if (t.t === 'shallow') this.burst(to, '#bfe6ff', 8, { up: 1.4 }); else if (t.t === 'snow' && !R) this.burst(to, '#7d8ea0', 3, { up: 0.5, spread: 0.7, life: 0.4 }); } return; }
      case 'use': { const a = this.actors.get(ev.id); if (!a) return; const from = a.group.position.clone(), to = this.pos3(ev.target), dir = to.clone().sub(from), flat = Math.hypot(dir.x, dir.z), c = EL_COLOR[ev.el ?? 'physical']; if (flat > 0.1) a.mesh.rotation.y = Math.atan2(dir.x, dir.z); if (ev.card) { this.ring(from, '#ffdf9a', 1.2); this.burst(from.clone().setY(from.y + 1), '#ffdf9a', 14, { up: 1 }); await this.wait(0.18); }
        if (!ev.el) { await this.tween(0.24, k => { a.mesh.position.y = Math.sin(k * Math.PI) * 0.16; }); this.ring(to, '#cfe6ff', 0.8 + ev.tiles.length * 0.1); return; }
        if (flat <= 1.5 && !ev.card) { dir.setY(0).normalize(); await this.tween(0.12, k => a.mesh.position.copy(dir).multiplyScalar(-0.12 * k)); await this.tween(0.1, k => a.mesh.position.copy(dir).multiplyScalar(-0.12 + 0.55 * k)); this.tween(0.22, k => a.mesh.position.copy(dir).multiplyScalar(0.43 * (1 - k))); this.burst(to.clone().setY(to.y + 0.6), c, 12); }
        else { const m = this.shots.find(x => !x.visible); if (m) { m.visible = true; (m.material as THREE.MeshBasicMaterial).color.set(c); const s = from.clone().setY(from.y + 0.75), e = to.clone().setY(to.y + 0.55), arc = ev.el === 'physical' ? 0.12 * flat : 0.05 * flat; m.scale.set(0.5, 0.5, ev.el === 'physical' ? 3 : 1.4); await this.tween(0.1 + flat * 0.045, k => { const p = s.clone().lerp(e, k); p.y += Math.sin(k * Math.PI) * arc; m.lookAt(e); m.position.copy(p); if (!R) this.burst(p, c, 1, { up: 0.2, spread: 0.3, g: 0, life: 0.35 }); }); m.visible = false; } }
        if (ev.tiles.length > 1) { for (const p of ev.tiles) this.burst(this.pos3(p, 0.2), c, 9, { up: 2.1 }); this.ring(to, c, 2); this.kick(0.12); await this.wait(0.12); } return; }
      case 'damage': { const a = this.actors.get(ev.id); if (!a) return; a.hp = ev.hp; this.burst(a.group.position.clone().setY(a.group.position.y + 0.6), EL_COLOR[ev.el], 8 + Math.min(18, ev.n * 2)); this.kick(ev.crit ? 0.3 : Math.min(0.16, ev.n * 0.015)); a.mat.emissive.set(ev.absorbed && !ev.n ? '#5fc8ff' : '#ff5a3a'); await this.tween(0.2, k => { a.mat.emissiveIntensity = 1 - k; a.mesh.position.x = R ? 0 : Math.sin(k * 20) * 0.06 * (1 - k); }); a.mat.emissive.set('#000'); a.mat.emissiveIntensity = 1; a.mesh.position.x = 0; return; }
      case 'heal': { const a = this.actors.get(ev.id); if (a) { a.hp = ev.hp; this.burst(a.group.position, '#8dffb0', 16, { up: 1.8, g: 0.2, spread: 0.6 }); await this.wait(0.16); } return; }
      case 'down': { const a = this.actors.get(ev.id); if (!a) return; a.dead = true; await this.tween(0.42, k => { a.mesh.rotation.x = -k * 1.35; a.group.position.y -= k * 0.02; a.mat.opacity = 1 - k; (a.ring.material as THREE.MeshBasicMaterial).opacity = 1 - k; }); this.drop(a); this.actors.delete(ev.id); return; }
      case 'escape': { const a = this.actors.get(ev.id); if (a) { await this.tween(0.5, k => { a.group.position.x += 0.03; a.mat.opacity = 1 - k; }); this.drop(a); this.actors.delete(ev.id); } return; }
      case 'spawn': { const u = after.units.find(x => x.id === ev.id); if (!u) return; this.spawn(u); const a = this.actors.get(u.id)!, y = a.group.position.y; this.ring(a.group.position, SIDE_COLOR[u.side], 1.3); await this.tween(0.35, k => { a.group.position.y = y + (1 - k) * -0.8; a.mat.opacity = k; }); return; }
      case 'terrain': { this.tiles = this.tiles.slice(); for (const p of ev.tiles) { const i = p.y * this.w + p.x; this.tiles[i] = { ...this.tiles[i], t: ev.to, ...(ev.to === 'ice' || ev.to === 'shallow' ? { fire: undefined } : {}) }; this.burst(this.pos3(p, 0.05), ev.to === 'ice' ? '#a8ecff' : ev.to === 'shallow' ? '#5aa8d8' : '#9be08a', 7, { up: 1.5 }); } this.refreshTiles(); await this.wait(0.05); return; }
      case 'tilefx': { this.tiles = this.tiles.slice(); const c = { fire: '#ff8a3a', mist: '#dbe8f2', spark: '#ffe978', elev: '#c0b8a8' }[ev.fx]; for (const p of ev.tiles) { const i = p.y * this.w + p.x; this.tiles[i] = { ...after.tiles[i], t: this.tiles[i].t }; this.burst(this.pos3(p, 0.1), c, 8, { up: 1.8 }); } this.refreshTiles(); for (const a of this.actors.values()) if (ev.tiles.some(p => p.x === a.u.x && p.y === a.u.y)) a.group.position.copy(this.pos3(a.u)); await this.wait(0.14); return; }
      case 'combo': { const p = this.pos3(ev.at, 0.1); this.ring(p, '#ffe39a', 1.9); this.burst(p, '#ffe39a', 20, { up: 2.6 }); await this.wait(0.22); return; }
      default: return;
    }
  }
  kick(n: number) { if (!this.reduced) this.shake = Math.max(this.shake, n); }
  flush() { for (const t of this.tweens.splice(0)) { t.f(1); t.done(); } }
  dispose() { this.disposed = true; this.stop(); this.flush(); this.renderer.dispose(); }
}
const RING = new THREE.RingGeometry(0.3, 0.37, 28).rotateX(-Math.PI / 2);
// ---------- portraits: the same models, lit and framed once, then cached as images ----------
const shots = new Map<string, string>(); let rig: { r: THREE.WebGLRenderer; s: THREE.Scene; c: THREE.PerspectiveCamera; m: THREE.Mesh } | null = null;
export function portrait(look: string): string {
  const hit = shots.get(look); if (hit) return hit;
  if (!rig) { const cv = document.createElement('canvas'), r = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, preserveDrawingBuffer: true }); r.setSize(220, 220, false); r.toneMapping = THREE.ACESFilmicToneMapping; const s = new THREE.Scene(), c = new THREE.PerspectiveCamera(24, 1, 0.1, 20); s.add(new THREE.HemisphereLight('#dcecff', '#3a3550', 1.7)); const k = new THREE.DirectionalLight('#ffd9a8', 3.4); k.position.set(2, 2.4, 3); const b = new THREE.DirectionalLight('#7fc0ff', 2.6); b.position.set(-3, 2, -2); s.add(k, b); const m = new THREE.Mesh(undefined, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.6 })); s.add(m); rig = { r, s, c, m }; }
  const g = unitGeometry(look); g.computeBoundingBox(); const b = g.boundingBox!, top = Math.min(b.max.y, 1.35), tall = ['hound', 'golem', 'granary', 'icewall', 'brazier', 'anchor', 'banner'].includes(look); rig.m.geometry = g; rig.m.rotation.y = 0.45; const cy = tall ? (b.max.y + b.min.y) / 2 : top * 0.78, d = tall ? Math.max(b.max.y, 1) * 2.9 : top * 1.72; rig.c.position.set(0.1, cy + 0.12, d); rig.c.lookAt(0.02, cy, 0); rig.r.render(rig.s, rig.c); const url = rig.r.domElement.toDataURL('image/png'); shots.set(look, url); return url;
}
