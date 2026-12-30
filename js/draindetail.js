import * as THREE from 'three';
import { terrainY, clamp, mulberry32 } from './core.js';

/**
 * 排水管网高保真管点与附属设施 3D 模型：
 * - 检查井：井盖（标准规格 + 缩放/位移/旋转矩阵）、井脖、井室三段式
 * - 阀门、消防栓、路灯、交接箱：按不同规格分别建模，沿人民大街排水干管布置
 */
export class DrainageDetail {
  constructor(world) {
    this.world = world;
    this.group = new THREE.Group(); this.group.visible = false; world.scene.add(this.group);
    this.kinds = {}; this.parts = { well: true, valve: true, hydrant: true, light: true, box: true };
    this._built = false; this.selected = null; this._lamps = []; this._wheels = [];
    this._rnd = mulberry32(20261229);
  }
  mat(color, o = {}) {
    return new THREE.MeshStandardMaterial({ color, roughness: o.rough ?? 0.72, metalness: o.metal ?? 0.18, transparent: !!o.trans, opacity: o.opacity ?? 1, depthTest: o.depthTest !== false, depthWrite: o.depthWrite !== false, side: o.side || THREE.FrontSide, emissive: o.emissive || 0x000000, emissiveIntensity: o.ei ?? 0 });
  }
  tube(geo, mat, x, y, z, ro, order) {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); if (ro) m.rotation.set(ro[0], ro[1], ro[2]); if (order != null) m.renderOrder = order; return m;
  }
  build() {
    this._built = true;
    const data = window.PIPE_DATA; if (!data) return;
    const demo = data.segments.find(s => s.id === data.demoId) || data.segments.find(s => s.sys === 'WS');
    this.demo = demo;
    const mid = demo._mid || { x: (demo.p[0] + demo.p[demo.p.length - 2]) / 2, z: (demo.p[1] + demo.p[demo.p.length - 1]) / 2 };
    // 沿折线取点（t: 0-1，offset: 法向偏移米）
    const pointAlong = (seg, t, offset = 0) => {
      const p = seg.p, n = p.length / 2; let total = 0; const subs = [];
      for (let i = 0; i < n - 1; i++) { const dx = p[i * 2 + 2] - p[i * 2], dz = p[i * 2 + 3] - p[i * 2 + 1], l = Math.hypot(dx, dz); if (l < 0.01) continue; subs.push({ x: p[i * 2], z: p[i * 2 + 1], dx: dx / l, dz: dz / l, l }); total += l; }
      let acc = t * total, cur = subs[subs.length - 1];
      for (const s of subs) { if (acc <= s.l) { cur = s; break; } acc -= s.l; }
      const x = cur.x + cur.dx * acc, z = cur.z + cur.dz * acc, nx = -cur.dz, nz = cur.dx;
      return { x: x + nx * offset, z: z + nz * offset, rot: Math.atan2(cur.dx, cur.dz), nx, nz };
    };
    const baseY = (x, z) => terrainY(x, z) + 1.2;

    /* ---------- 共享几何 / 材质 ---------- */
    const G = {
      coverTop: new THREE.CylinderGeometry(0.36, 0.36, 0.06, 24), coverRim: new THREE.TorusGeometry(0.37, 0.026, 8, 24),
      coverBar: new THREE.BoxGeometry(0.56, 0.012, 0.045), neck: new THREE.CylinderGeometry(0.33, 0.33, 1.0, 18, 1, true),
      chamber: new THREE.CylinderGeometry(0.78, 0.84, 1.0, 22, 1, true), base: new THREE.CylinderGeometry(0.86, 0.86, 0.12, 22),
      water: new THREE.CylinderGeometry(0.72, 0.72, 0.04, 20),
    };
    const U = (color, o) => this.mat(color, Object.assign({ depthTest: false, depthWrite: false, trans: true, opacity: 1 }, o));
    const M = {
      cover: U(0x3a424b, { metal: 0.55, rough: 0.5, emissive: 0x0c0f12, ei: 0.5 }), rim: U(0x9aa6b2, { metal: 0.6, rough: 0.4, emissive: 0x101418, ei: 0.4 }), neck: U(0xc2cbd3, { rough: 0.9, emissive: 0x14181c, ei: 0.4 }),
      chamber: U(0xb58355, { rough: 0.9, emissive: 0x24160b, ei: 0.5 }), base: U(0x8a7b6d, { rough: 0.95, emissive: 0x15110d, ei: 0.4 }), water: U(0x2f96a6, { opacity: 0.78 }),
    };

    /* ---------- 检查井（井盖 / 井脖 / 井室） ---------- */
    const wellGroup = new THREE.Group(); this.group.add(wellGroup); this.kinds.well = wellGroup;
    const mhs = data.manholes.filter(m => m.sys === 'WS' || m.sys === 'YS');
    const wanted = new Set([demo.up, demo.dnNode]);
    const near = mhs.map(m => ({ m, d: Math.hypot(m.x - mid.x, m.z - mid.z) })).sort((a, b) => a.d - b.d).slice(0, 9).map(o => o.m);
    const wells = [...mhs.filter(m => wanted.has(m.id)), ...near.filter(m => !wanted.has(m.id))].slice(0, 10);
    wells.forEach((m, i) => {
      const g = new THREE.Group(); const isYs = m.sys === 'YS';
      const depth = clamp(m.depth || 4.2, 2.6, 5.6), neckH = 0.95, chamberH = Math.max(1.5, depth + 0.45 - neckH);
      const sc = isYs ? 1.1 : 1.0; // 雨水井室略大
      // 井室（砖砌/混凝土）
      const chamber = this.tube(G.chamber, M.chamber, 0, -neckH - chamberH / 2, 0, null, 6); chamber.scale.set(sc, chamberH, sc); g.add(chamber);
      const bottom = this.tube(G.base, M.base, 0, -neckH - chamberH - 0.06, 0, null, 6); bottom.scale.set(sc, 1, sc); g.add(bottom);
      if (!isYs) { const w = this.tube(G.water, M.water, 0, -neckH - chamberH + 0.35, 0, null, 7); w.scale.set(sc, 1, sc); g.add(w); }
      // 井脖（标准段 + 位移）
      const neck = this.tube(G.neck, M.neck, 0, -neckH / 2, 0, null, 7); neck.scale.set(1, neckH, 1); g.add(neck);
      // 井盖：标准规格模型 + 缩放 / 位移 / 旋转矩阵
      const cover = new THREE.Group();
      cover.add(this.tube(G.coverTop, M.cover, 0, 0.03, 0, null, 8));
      cover.add(this.tube(G.coverRim, M.rim, 0, 0.03, 0, [Math.PI / 2, 0, 0], 8));
      const b1 = this.tube(G.coverBar, M.rim, 0, 0.062, 0, [0, 0.5, 0], 8); const b2 = this.tube(G.coverBar, M.rim, 0, 0.062, 0, [0, -0.5, 0], 8); cover.add(b1, b2);
      cover.position.y = 0.02; cover.scale.setScalar(0.94 + this._rnd() * 0.14); cover.rotation.y = this._rnd() * Math.PI * 2; // 变换矩阵参数
      g.add(cover);
      g.position.set(m.x, baseY(m.x, m.z), m.z); g.scale.setScalar(2.25);
      wellGroup.add(g);
    });

    /* ---------- 阀门（DN200–400 软密封闸阀） ---------- */
    const valveGroup = new THREE.Group(); this.group.add(valveGroup); this.kinds.valve = valveGroup;
    const vBody = this.mat(0x2e6fa8, { metal: 0.45, rough: 0.45 }), vFl = this.mat(0x8f9aa5, { metal: 0.65, rough: 0.35 }), vWheel = this.mat(0xc4473d, { metal: 0.35, rough: 0.5 }), vStem = this.mat(0xb9c2ca, { metal: 0.7, rough: 0.3 });
    const gVBody = new THREE.CylinderGeometry(0.21, 0.21, 0.48, 18), gVFl = new THREE.CylinderGeometry(0.3, 0.3, 0.06, 18), gVStem = new THREE.CylinderGeometry(0.045, 0.045, 0.5, 10), gVWheel = new THREE.TorusGeometry(0.23, 0.04, 8, 22);
    [0.16, 0.38, 0.6, 0.82].forEach((t, i) => {
      const p = pointAlong(demo, t, (i % 2 ? -1 : 1) * 2.7); const g = new THREE.Group();
      g.add(this.tube(gVBody, vBody, 0, 0.24, 0)); g.add(this.tube(gVFl, vFl, 0, 0.02, 0)); g.add(this.tube(gVFl, vFl, 0, 0.47, 0));
      g.add(this.tube(gVStem, vStem, 0, 0.72, 0)); const wh = this.tube(gVWheel, vWheel, 0, 0.97, 0, [Math.PI / 2, 0, 0]); g.add(wh); this._wheels.push(wh);
      const s = 1.25 + this._rnd() * 0.5; g.position.set(p.x, baseY(p.x, p.z), p.z); g.rotation.y = p.rot; g.scale.setScalar(s); valveGroup.add(g);
    });

    /* ---------- 消防栓（SS100/65-1.6 地上式） ---------- */
    const hydGroup = new THREE.Group(); this.group.add(hydGroup); this.kinds.hydrant = hydGroup;
    const hRed = this.mat(0xcf3b31, { metal: 0.3, rough: 0.5 }), hSilver = this.mat(0xaeb7bf, { metal: 0.6, rough: 0.4 });
    const gHBody = new THREE.CylinderGeometry(0.14, 0.16, 0.82, 16), gHDome = new THREE.SphereGeometry(0.15, 16, 10), gHCap = new THREE.CylinderGeometry(0.055, 0.055, 0.09, 10), gHOut = new THREE.CylinderGeometry(0.07, 0.075, 0.26, 12), gHBase = new THREE.CylinderGeometry(0.22, 0.24, 0.09, 16);
    [0.12, 0.36, 0.62, 0.86].forEach((t, i) => {
      const p = pointAlong(demo, t, (i % 2 ? 1 : -1) * 4.1); const g = new THREE.Group();
      g.add(this.tube(gHBase, hSilver, 0, 0.05, 0)); g.add(this.tube(gHBody, hRed, 0, 0.5, 0)); g.add(this.tube(gHDome, hRed, 0, 0.93, 0)); g.add(this.tube(gHCap, hSilver, 0, 1.04, 0));
      g.add(this.tube(gHOut, hSilver, 0.19, 0.68, 0, [0, 0, Math.PI / 2])); g.add(this.tube(gHOut, hSilver, -0.19, 0.68, 0, [0, 0, Math.PI / 2])); g.add(this.tube(gHOut, hRed, 0, 0.68, 0.19, [Math.PI / 2, 0, 0]));
      g.position.set(p.x, baseY(p.x, p.z), p.z); g.rotation.y = p.rot + (i % 2 ? 0.2 : -0.2); g.scale.setScalar(1.25 + this._rnd() * 0.25); hydGroup.add(g);
    });

    /* ---------- 路灯（10–12m 双臂） ---------- */
    const lightGroup = new THREE.Group(); this.group.add(lightGroup); this.kinds.light = lightGroup;
    const lPole = this.mat(0x5b6772, { metal: 0.55, rough: 0.45 }), lHead = this.mat(0x3c454e, { metal: 0.5, rough: 0.5 }), lGlow = this.mat(0xffe2a0, { emissive: 0xffd27a, ei: 1.3, rough: 0.4 });
    this._lampMat = lGlow;
    const gLPole = new THREE.CylinderGeometry(0.06, 0.1, 8.6, 12), gLBase = new THREE.CylinderGeometry(0.17, 0.2, 0.4, 12), gLArm = new THREE.BoxGeometry(1.8, 0.08, 0.1), gLHead = new THREE.BoxGeometry(0.62, 0.12, 0.26), gLGlow = new THREE.BoxGeometry(0.46, 0.03, 0.18);
    for (let i = 0; i < 8; i++) {
      const t = 0.04 + i * 0.125, p = pointAlong(demo, t, (i % 2 ? -1 : 1) * 5.2); const g = new THREE.Group();
      g.add(this.tube(gLBase, lPole, 0, 0.2, 0)); g.add(this.tube(gLPole, lPole, 0, 4.3, 0));
      const dir = i % 2 ? -1 : 1; // 灯臂朝向道路
      g.add(this.tube(gLArm, lPole, dir * 0.85, 8.5, 0)); g.add(this.tube(gLHead, lHead, dir * 1.65, 8.44, 0)); g.add(this.tube(gLGlow, lGlow, dir * 1.65, 8.37, 0));
      g.position.set(p.x, baseY(p.x, p.z), p.z); g.rotation.y = p.rot; g.scale.setScalar(1.05 + this._rnd() * 0.18); lightGroup.add(g); this._lamps.push(g);
    }

    /* ---------- 交接箱（1200×800×1600） ---------- */
    const boxGroup = new THREE.Group(); this.group.add(boxGroup); this.kinds.box = boxGroup;
    const bBase = this.mat(0x8c949b, { rough: 0.9 }), bBody = this.mat(0x6f8a80, { metal: 0.35, rough: 0.55 }), bDoor = this.mat(0x7d9b90, { metal: 0.35, rough: 0.5 }), bDark = this.mat(0x37424a, { metal: 0.4, rough: 0.6 });
    const gBBase = new THREE.BoxGeometry(1.4, 0.18, 1.0), gBBody = new THREE.BoxGeometry(1.2, 1.5, 0.8), gBDoor = new THREE.BoxGeometry(0.92, 1.22, 0.04), gBVent = new THREE.BoxGeometry(0.7, 0.035, 0.02);
    [0.14, 0.44, 0.72, 0.92].forEach((t, i) => {
      const p = pointAlong(demo, t, (i % 2 ? 1 : -1) * 5.7); const g = new THREE.Group();
      g.add(this.tube(gBBase, bBase, 0, 0.09, 0)); g.add(this.tube(gBBody, bBody, 0, 0.93, 0)); g.add(this.tube(gBDoor, bDoor, 0, 0.95, 0.415));
      g.add(this.tube(gBVent, bDark, 0, 1.42, 0.44)); g.add(this.tube(gBVent, bDark, 0, 0.5, 0.44)); g.add(this.tube(new THREE.BoxGeometry(0.05, 0.18, 0.05), bDark, 0.32, 0.95, 0.45));
      g.position.set(p.x, baseY(p.x, p.z), p.z); g.rotation.y = p.rot; g.scale.setScalar(1.2 + this._rnd() * 0.3); boxGroup.add(g);
    });

    /* ---------- 选中管段地面标记 ---------- */
    this.marker = new THREE.Mesh(new THREE.RingGeometry(6, 9, 40), new THREE.MeshBasicMaterial({ color: 0xffd97a, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthTest: false, toneMapped: false }));
    this.marker.rotation.x = -Math.PI / 2; this.marker.renderOrder = 9; this.marker.visible = false; this.group.add(this.marker);
    this.setSelected(demo);
  }
  setVisible(on) { if (on && !this._built) this.build(); this.group.visible = on; }
  setPartVisible(kind, on) { this.parts[kind] = on; const g = this.kinds[kind]; if (g) g.visible = on; }
  setSelected(seg) {
    this.selected = seg; if (!this._built) return;
    const mid = seg._mid || { x: (seg.p[0] + seg.p[seg.p.length - 2]) / 2, z: (seg.p[1] + seg.p[seg.p.length - 1]) / 2 };
    this.marker.position.set(mid.x, terrainY(mid.x, mid.z) + 1.7, mid.z); this.marker.visible = true;
  }
  update(t) {
    if (!this.group.visible) return;
    if (this._lampMat) this._lampMat.emissiveIntensity = 1.15 + 0.35 * Math.sin(t * 2.2);
    if (this.marker && this.marker.visible) { const s = 1 + 0.08 * Math.sin(t * 2.4); this.marker.scale.set(s, s, 1); this.marker.rotation.z = t * 0.2; }
  }
}
