import * as THREE from 'three';
import { CITY, META, terrainY, clamp } from './core.js';

export class LabelLayer {
  constructor(container, world) {
    this.el = container; this.world = world; this.items = [];
    this.groups = { landmark: true, facility: false, pipe: false };
  }
  add(item) {
    const el = item.el || document.createElement('div');
    el.classList.add('lbl'); if (item.cls) el.classList.add(item.cls);
    this.el.appendChild(el);
    const it = { ...item, el }; this.items.push(it); return it;
  }
  removeWhere(fn) { this.items = this.items.filter(it => { if (fn(it)) { it.el.remove(); return false; } return true; }); }
  update() {
    const cam = this.world.camera, w = innerWidth, h = innerHeight;
    const camDist = cam.position.distanceTo(this.world.controls.target);
    for (const it of this.items) {
      const vis = this.groups[it.group] !== false;
      if (!vis) { if (it.el.style.display !== 'none') it.el.style.display = 'none'; continue; }
      if (it.group === 'landmark' && camDist > 5200 && !it.el.classList.contains('on')) { if (it.el.style.display !== 'none') it.el.style.display = 'none'; continue; }
      const p = this.world.project(it.x, it.y, it.z);
      let show = !p.behind && p.on;
      if (it.maxDist && p.dist > it.maxDist) show = false;
      if (it.minDist && p.dist < it.minDist) show = false;
      if (!show) { if (it.el.style.display !== 'none') it.el.style.display = 'none'; continue; }
      it.el.style.display = '';
      let sc = 1; if (it.scaleByDist) sc = clamp(1.35 - p.dist / 2600, 0.62, 1.12);
      it.el.style.transform = `translate3d(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px,0) scale(${sc.toFixed(3)})`;
      it.el.style.zIndex = String(Math.max(1, Math.round(4000 - p.dist / 10)));
      if (it.el.classList.contains('poi')) it.el.classList.toggle('far', p.dist > 1800);
    }
  }
}

export class Minimap {
  constructor(root, world, onPick) {
    this.root = root; this.world = world; this.onPick = onPick;
    this.base = root.querySelector('.mm-base'); this.ov = root.querySelector('.mm-ov');
    this.W = 472; this.H = Math.round(472 * META.halfH / META.halfW);
    this.base.width = this.W; this.base.height = this.H; this.ov.width = this.W; this.ov.height = this.H;
    this.drag = false; this.pipesOn = false; this.landmarks = []; this.active = null; this.markers = [];
    this.drawBase();
    const pick = (e) => {
      const r = this.ov.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width * this.W, py = (e.clientY - r.top) / r.height * this.H;
      const x = (px / this.W - 0.5) * META.halfW * 2, z = (py / this.H - 0.5) * META.halfH * 2;
      this.onPick && this.onPick(x, z);
    };
    this.ov.addEventListener('pointerdown', e => { this.drag = true; this.ov.setPointerCapture(e.pointerId); pick(e); });
    this.ov.addEventListener('pointermove', e => { if (this.drag) pick(e); });
    this.ov.addEventListener('pointerup', () => { this.drag = false; });
  }
  map(x, z) { return [(x / META.halfW * 0.5 + 0.5) * this.W, (z / META.halfH * 0.5 + 0.5) * this.H]; }
  drawBase() {
    const g = this.base.getContext('2d'), W = this.W, H = this.H;
    g.fillStyle = '#12161c'; g.fillRect(0, 0, W, H);
    // 绿地
    for (const gr of CITY.green) {
      if (gr.p.length < 8) continue; g.beginPath();
      for (let i = 0; i < gr.p.length / 2; i++) { const [x, y] = this.map(gr.p[i * 2], gr.p[i * 2 + 1]); i ? g.lineTo(x, y) : g.moveTo(x, y); }
      g.closePath(); g.fillStyle = gr.k === 1 ? '#26382a' : '#2b3d2e'; g.fill();
    }
    // 水系
    for (const w of CITY.water) {
      g.beginPath(); for (let i = 0; i < w.p.length / 2; i++) { const [x, y] = this.map(w.p[i * 2], w.p[i * 2 + 1]); i ? g.lineTo(x, y) : g.moveTo(x, y); } g.closePath(); g.fillStyle = '#234a60'; g.fill();
    }
    g.strokeStyle = '#2c5a73'; g.lineCap = 'round'; g.lineJoin = 'round';
    for (const w of CITY.waterways) { g.lineWidth = Math.max(1, (w.w || 6) / 18); g.beginPath(); for (let i = 0; i < w.p.length / 2; i++) { const [x, y] = this.map(w.p[i * 2], w.p[i * 2 + 1]); i ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); }
    // 道路
    for (const r of CITY.roads) {
      const major = r.c <= 4 || (r.c >= 9 && r.c <= 13);
      g.strokeStyle = major ? 'rgba(190,198,208,.62)' : 'rgba(110,118,128,.36)'; g.lineWidth = major ? Math.max(1.1, r.w / 8) : 0.7;
      g.beginPath(); for (let i = 0; i < r.p.length / 2; i++) { const [x, y] = this.map(r.p[i * 2], r.p[i * 2 + 1]); i ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke();
    }
    // 轨道
    g.strokeStyle = 'rgba(150,150,160,.5)'; g.lineWidth = 1.2; g.setLineDash([4, 3]);
    for (const r of CITY.rail) { g.beginPath(); for (let i = 0; i < r.p.length / 2; i++) { const [x, y] = this.map(r.p[i * 2], r.p[i * 2 + 1]); i ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); }
    g.setLineDash([]);
    // 外框
    const grd = g.createRadialGradient(W / 2, H / 2, W * 0.2, W / 2, H / 2, W * 0.72); grd.addColorStop(0, 'rgba(0,0,0,0)'); grd.addColorStop(1, 'rgba(0,0,0,.35)'); g.fillStyle = grd; g.fillRect(0, 0, W, H);
  }
  setPipes(on) { this.pipesOn = on; }
  draw() {
    const g = this.ov.getContext('2d'), W = this.W, H = this.H; g.clearRect(0, 0, W, H);
    if (this.pipesOn && window.PIPE_DATA) {
      const sysColor = { JS: '#3fa9ff', WS: '#c98a5b', YS: '#2ec4b6', RQ: '#ffcc33' };
      for (const s of window.PIPE_DATA.segments) {
        const p = s.p; const [x1, y1] = this.map(p[0], p[1]); const [x2, y2] = this.map(p[p.length - 2], p[p.length - 1]);
        g.strokeStyle = sysColor[s.sys] + 'aa'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
      }
    }
    // 地标点
    for (const lm of this.landmarks) {
      const [x, y] = this.map(lm.x, lm.z); const act = this.active === lm.id;
      g.beginPath(); g.arc(x, y, act ? 4.2 : 2.3, 0, 7); g.fillStyle = act ? '#f4c542' : 'rgba(255,255,255,.82)'; g.fill();
      if (act) { g.strokeStyle = 'rgba(244,197,66,.65)'; g.lineWidth = 1.5; g.beginPath(); g.arc(x, y, 8, 0, 7); g.stroke(); }
    }
    // 相机目标与视野扇区
    const cam = this.world.camera, tgt = this.world.controls.target;
    const [tx, ty] = this.map(tgt.x, tgt.z), [cx, cy] = this.map(cam.position.x, cam.position.z);
    const ang = Math.atan2(cy - ty, cx - tx);
    const grd = g.createRadialGradient(tx, ty, 2, tx, ty, 46); grd.addColorStop(0, 'rgba(244,197,66,.42)'); grd.addColorStop(1, 'rgba(244,197,66,0)');
    g.fillStyle = grd; g.beginPath(); g.moveTo(tx, ty); g.arc(tx, ty, 46, ang - 0.52, ang + 0.52); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(244,197,66,.9)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(tx, ty); g.lineTo(tx + Math.cos(ang - 0.52) * 46, ty + Math.sin(ang - 0.52) * 46); g.moveTo(tx, ty); g.lineTo(tx + Math.cos(ang + 0.52) * 46, ty + Math.sin(ang + 0.52) * 46); g.stroke();
    g.beginPath(); g.arc(tx, ty, 3.2, 0, 7); g.fillStyle = '#f4c542'; g.fill();
  }
}
