import * as THREE from 'three';
import { terrainY, clamp, mulberry32 } from './core.js';

const SYS_HEX = { JS: 0x3fa9ff, WS: 0xd08a55, YS: 0x2ec4b6, RQ: 0xffcc33 };
const SYS_R = { JS: 1.15, WS: 1.7, YS: 1.9, RQ: 1.25 };

/** 地下管网三维叠加层：管线、检查井、场站、流向动画、拾取与高亮 */
export class PipeLayer {
  constructor(world, labelLayer, callbacks) {
    this.world = world; this.labels = labelLayer; this.cb = callbacks || {};
    this.group = new THREE.Group(); this.group.visible = false; world.scene.add(this.group);
    this.visible = false; this.selected = null; this.hovered = null;
    this.bySys = { JS: [], WS: [], YS: [], RQ: [] };
    this.meshes = {}; this.flowMats = {}; this.flowLines = {}; this.segOf = {}; this.segLookup = new Map();
    this.mhMeshes = {}; this.facItems = []; this.instData = {}; this.mhData = {};
    this.lodK = 1; this._lodT = 0;
    this.sysVisible = { JS: true, WS: true, YS: true, RQ: true };
    this.mhVisible = true; this.facVisible = true; this.flowVisible = true;
    this.build();
    this.raycaster = new THREE.Raycaster(); this.pointer = new THREE.Vector2(); this.down = null;
    world.canvas.addEventListener('pointerdown', e => { this.down = { x: e.clientX, y: e.clientY, t: performance.now() }; });
    world.canvas.addEventListener('pointerup', e => { if (!this.visible || !this.down) return; const dx = e.clientX - this.down.x, dy = e.clientY - this.down.y; const dt = performance.now() - this.down.t; this.down = null; if (Math.hypot(dx, dy) < 6 && dt < 420) this.onClick(e); });
    world.canvas.addEventListener('pointermove', e => { if (this.visible) this.onMove(e); });
  }
  build() {
    const data = window.PIPE_DATA; if (!data) return;
    this.data = data;
    const cylG = new THREE.CylinderGeometry(1, 1, 1, 6, 1, false);
    const pipeMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false, transparent: true, opacity: 0.92, depthTest: false });
    const dummy = new THREE.Object3D(), up = new THREE.Vector3(0, 1, 0), col = new THREE.Color();
    for (const sys of ['JS', 'WS', 'YS', 'RQ']) {
      const list = data.segments.filter(s => s.sys === sys); this.bySys[sys] = list;
      // 统计折线子段数量，保证弯折道路上的管线贴合道路
      let instN = 0; for (const s of list) instN += Math.max(1, s.p.length / 2 - 1);
      const im = new THREE.InstancedMesh(cylG, pipeMat, instN);
      const segMap = []; this.segOf[sys] = segMap; const insts = []; this.instData[sys] = insts;
      const flowPts = []; let ii = 0;
      list.forEach((s) => {
        const p = s.p, n = p.length / 2;
        // 按管径 DN 计算视觉半径（同系统内体现粗细差异）
        const pr = clamp(0.55 + s.dn / 380, 0.9, 4.4);
        let c;
        if (s.status === 'warning') c = new THREE.Color(0xff4d4f);
        else if (s.status === 'attention') c = new THREE.Color(0xffa726);
        else { c = new THREE.Color(SYS_HEX[sys]); if (s.material.includes('PE')) c.lerp(new THREE.Color(0xffffff), 0.14); else if (s.material.includes('钢筋混凝土')) c.multiplyScalar(0.86); }
        let totalLen = 0, halfPt = null, accLen = 0;
        const subs = [];
        for (let k = 0; k < n - 1; k++) {
          const ax = p[k * 2], az = p[k * 2 + 1], bx = p[k * 2 + 2], bz = p[k * 2 + 3];
          const ay = terrainY(ax, az) - s.depth, by = terrainY(bx, bz) - s.depth;
          const a = new THREE.Vector3(ax, ay, az), b = new THREE.Vector3(bx, by, bz), mid = a.clone().add(b).multiplyScalar(0.5), dir = b.clone().sub(a);
          const len = dir.length(); if (len < 0.05) continue; dir.normalize();
          subs.push({ a, b, len }); totalLen += len;
          const q = new THREE.Quaternion().setFromUnitVectors(up, dir);
          dummy.position.copy(mid); dummy.quaternion.copy(q); dummy.scale.set(pr, len + 0.6, pr); dummy.updateMatrix();
          im.setMatrixAt(ii, dummy.matrix); im.setColorAt(ii, c); segMap[ii] = s; insts.push({ mid: mid.clone(), quat: q, len: len + 0.6, r: pr }); ii++;
          flowPts.push(ax, ay + pr * 0.6, az, bx, by + pr * 0.6, bz);
        }
        // 取折线中点作为镜头目标
        for (const sub of subs) { if (!halfPt && accLen + sub.len >= totalLen * 0.5) { const u = (totalLen * 0.5 - accLen) / sub.len; halfPt = sub.a.clone().lerp(sub.b, u); break; } accLen += sub.len; }
        if (!halfPt) halfPt = subs.length ? subs[0].a.clone().add(subs[0].b).multiplyScalar(0.5) : new THREE.Vector3(p[0], 0, p[1]);
        s._mid = { x: halfPt.x, y: halfPt.y, z: halfPt.z }; s._len = totalLen || 1;
      });
      im.count = ii;
      im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
      im.frustumCulled = false; im.renderOrder = 3; this.group.add(im); this.meshes[sys] = im;
      const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(flowPts, 3));
      const lm = new THREE.LineDashedMaterial({ color: 0xfff3c4, dashSize: 26, gapSize: 38, transparent: true, opacity: 0.85, depthWrite: false, depthTest: false, toneMapped: false });
      const line = new THREE.LineSegments(lg, lm); line.computeLineDistances(); line.renderOrder = 4; this.group.add(line); this.flowMats[sys] = lm; this.flowLines[sys] = line;
    }
    // 检查井（按管网系统拆分，便于分层开关）
    const mhG = new THREE.CylinderGeometry(4.4, 5.2, 1.0, 10);
    const mhMat = new THREE.MeshBasicMaterial({ color: 0xdfe7ef, toneMapped: false, transparent: true, opacity: 0.72, depthTest: false });
    for (const sys of ['JS', 'WS', 'YS', 'RQ']) {
      const list = data.manholes.filter(m => m.sys === sys);
      const mh = new THREE.InstancedMesh(mhG, mhMat, Math.max(1, list.length));
      this.mhData[sys] = list.map(m => ({ x: m.x, z: m.z, y: terrainY(m.x, m.z) + 1.45 }));
      list.forEach((m, i) => { dummy.position.set(m.x, terrainY(m.x, m.z) + 1.45, m.z); dummy.quaternion.identity(); dummy.scale.set(1, 1, 1); dummy.updateMatrix(); mh.setMatrixAt(i, dummy.matrix); });
      mh.count = list.length; mh.frustumCulled = false; mh.renderOrder = 4; this.mhMeshes[sys] = mh; this.group.add(mh);
    }
    this.mhMesh = this.mhMeshes.JS;
    // 场站标记
    this.facGroup = new THREE.Group(); this.group.add(this.facGroup);
    const fcol = { water: 0x3fa9ff, sewage: 0x2ec4b6, gas: 0xffcc33 };
    for (const f of data.facilities) {
      const y = terrainY(f.x, f.z);
      const fsys = f.type === 'water' ? 'JS' : f.type === 'gas' ? 'RQ' : (f.name.includes('雨水') ? 'YS' : 'WS');
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 90, 6, 1, true), new THREE.MeshBasicMaterial({ color: fcol[f.type], transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, toneMapped: false }));
      beam.position.set(f.x, y + 45, f.z); this.facGroup.add(beam); this.facItems.push({ o: beam, sys: fsys, kind: 'beam' });
      const oct = new THREE.Mesh(new THREE.OctahedronGeometry(11, 0), new THREE.MeshBasicMaterial({ color: fcol[f.type], toneMapped: false, depthTest: false }));
      oct.position.set(f.x, y + 100, f.z); oct.userData.fac = f; this.facGroup.add(oct); this.facItems.push({ o: oct, sys: fsys, kind: 'oct' });
      const ring = new THREE.Mesh(new THREE.RingGeometry(16, 24, 28), new THREE.MeshBasicMaterial({ color: fcol[f.type], side: THREE.DoubleSide, transparent: true, opacity: 0.75, toneMapped: false, depthTest: false }));
      ring.rotation.x = -Math.PI / 2; ring.position.set(f.x, y + 1.4, f.z); this.facGroup.add(ring); this.facItems.push({ o: ring, sys: fsys, kind: 'ring' });
      if (!this.labels) continue;
      const el = document.createElement('button'); el.className = 'fac-lbl'; el.innerHTML = `<i style="background:#${fcol[f.type].toString(16).padStart(6, '0')}"></i><span>${f.name}</span>`;
      el.addEventListener('click', () => this.cb.onFacility && this.cb.onFacility(f));
      this.labels.add({ x: f.x, y: y + 118, z: f.z, el, group: 'fac_' + fsys, maxDist: 9000, scaleByDist: false });
    }
    // 高亮管段（按折线分段拼装）
    this.highlight = new THREE.Group(); this.highlight.visible = false; this.highlight.renderOrder = 8; this.group.add(this.highlight);
    this.hlMat = new THREE.MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0.95, toneMapped: false, depthTest: false });
    this.hlG = new THREE.CylinderGeometry(1, 1, 1, 8);
    this.pulse = new THREE.Mesh(new THREE.TorusGeometry(14, 2.2, 8, 32), new THREE.MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0.9, toneMapped: false, depthTest: false }));
    this.pulse.rotation.x = Math.PI / 2; this.pulse.visible = false; this.pulse.renderOrder = 8; this.group.add(this.pulse);
  }
  setVisible(on) {
    this.visible = on; this.group.visible = on;
    if (this.labels) {
      this.labels.groups.facility = false; this.labels.groups.pipe = on;
      for (const sys of ['JS', 'WS', 'YS', 'RQ']) this.labels.groups['fac_' + sys] = on && this.facVisible && this.sysVisible[sys];
    }
    const w = this.world;
    if (on) {
      w.setPipeLook(true);
      this.applyVisibility();
      this.updateLOD(true);
    } else {
      w.setPipeLook(false);
      this.highlight.visible = false; this.pulse.visible = false;
    }
  }
  applyVisibility() {
    for (const sys of ['JS', 'WS', 'YS', 'RQ']) {
      const v = this.sysVisible[sys];
      if (this.meshes[sys]) this.meshes[sys].visible = v;
      if (this.flowLines[sys]) this.flowLines[sys].visible = v && this.flowVisible;
      if (this.mhMeshes[sys]) this.mhMeshes[sys].visible = v && this.mhVisible;
      if (this.labels) this.labels.groups['fac_' + sys] = this.visible && this.facVisible && v;
    }
    for (const it of this.facItems) it.o.visible = this.facVisible && this.sysVisible[it.sys];
  }
  setSysVisible(sys, on) { this.sysVisible[sys] = on; this.applyVisibility(); }
  setManholesVisible(on) { this.mhVisible = on; this.applyVisibility(); }
  setFacilitiesVisible(on) { this.facVisible = on; this.applyVisibility(); }
  setFlowVisible(on) { this.flowVisible = on; this.applyVisibility(); }
  pick(e) {
    const r = this.world.canvas.getBoundingClientRect();
    this.pointer.x = ((e.clientX - r.left) / r.width) * 2 - 1; this.pointer.y = -((e.clientY - r.top) / r.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.world.camera);
    const meshes = Object.values(this.meshes).filter(m => m.visible);
    const hits = this.raycaster.intersectObjects(meshes, false);
    if (!hits.length) return null;
    const h = hits[0]; const sys = Object.keys(this.meshes).find(k => this.meshes[k] === h.object);
    const seg = this.segOf[sys] && this.segOf[sys][h.instanceId];
    return seg || null;
  }
  onMove(e) {
    const seg = this.pick(e);
    if (seg !== this.hovered) {
      this.hovered = seg;
      this.world.canvas.style.cursor = seg ? 'pointer' : '';
      if (this.cb.onHover) this.cb.onHover(seg, e);
    } else if (seg && this.cb.onHoverMove) this.cb.onHoverMove(seg, e);
  }
  onClick(e) {
    const seg = this.pick(e);
    if (seg && this.cb.onSelect) this.cb.onSelect(seg);
  }
  select(seg) {
    this.selected = seg;
    if (!seg) { this.highlight.visible = false; this.pulse.visible = false; return; }
    while (this.highlight.children.length) this.highlight.remove(this.highlight.children[0]);
    const p = seg.p, n = p.length / 2, pr = clamp(0.55 + seg.dn / 380, 0.9, 4.4) + 1.2, r = pr * this.lodK, up = new THREE.Vector3(0, 1, 0);
    for (let k = 0; k < n - 1; k++) {
      const a = new THREE.Vector3(p[k * 2], terrainY(p[k * 2], p[k * 2 + 1]) - seg.depth, p[k * 2 + 1]);
      const b = new THREE.Vector3(p[k * 2 + 2], terrainY(p[k * 2 + 2], p[k * 2 + 3]) - seg.depth, p[k * 2 + 3]);
      const dir = b.clone().sub(a), len = dir.length(); if (len < 0.05) continue; dir.normalize();
      const m = new THREE.Mesh(this.hlG, this.hlMat); m.position.copy(a).add(b).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(up, dir); m.scale.set(r, len + 1.2, r); m.renderOrder = 8; m.userData.baseR = pr; m.userData.len = len + 1.2; this.highlight.add(m);
    }
    this.highlight.visible = true;
    this.pulse.position.set(seg._mid.x, terrainY(seg._mid.x, seg._mid.z) + 1.5, seg._mid.z); this.pulse.visible = true; this._pulseT = 0;
  }
  updateLOD(force = false) {
    if (!this.visible) return;
    const d = this.world.camera.position.distanceTo(this.world.controls.target);
    const k = clamp(d / 1500, 0.55, 4.2);
    if (!force && Math.abs(k - this.lodK) < 0.025) return;
    this.lodK = k;
    const dummy = this._dummy || (this._dummy = new THREE.Object3D());
    for (const sys of ['JS', 'WS', 'YS', 'RQ']) {
      const insts = this.instData[sys], im = this.meshes[sys];
      if (!insts || !im) continue;
      for (let i = 0; i < insts.length; i++) { const it = insts[i], r = it.r * k; dummy.position.copy(it.mid); dummy.quaternion.copy(it.quat); dummy.scale.set(r, it.len, r); dummy.updateMatrix(); im.setMatrixAt(i, dummy.matrix); }
      im.instanceMatrix.needsUpdate = true;
      const md = this.mhData[sys], mh = this.mhMeshes[sys];
      if (md && mh) {
        const ms = 0.55 + k * 0.34;
        for (let i = 0; i < md.length; i++) { const m = md[i]; dummy.position.set(m.x, m.y, m.z); dummy.quaternion.identity(); dummy.scale.set(ms, ms, ms); dummy.updateMatrix(); mh.setMatrixAt(i, dummy.matrix); }
        mh.instanceMatrix.needsUpdate = true;
      }
    }
    for (const it of this.facItems) {
      const o = it.o;
      if (it.kind === 'beam') o.scale.set(0.75 + k * 0.38, 1, 0.75 + k * 0.38);
      else o.scale.setScalar(0.55 + k * 0.34);
    }
    if (this.highlight.visible) {
      for (const m of this.highlight.children) { const r = m.userData.baseR * k; m.scale.set(r, m.userData.len, r); }
    }
  }
  update(dt, t) {
    if (!this.visible) return;
    this._lodT += dt; if (this._lodT > 0.12) { this._lodT = 0; this.updateLOD(false); }
    for (const k in this.flowMats) this.flowMats[k].dashOffset -= dt * 46;
    if (this.highlight.visible) {
      this.hlMat.opacity = 0.72 + 0.26 * Math.sin(t * 4.2);
      this._pulseT += dt; const ph = this._pulseT % 1.6; const s = (1 + ph * 1.6) * (0.7 + this.lodK * 0.22); this.pulse.scale.setScalar(s); this.pulse.material.opacity = 0.85 * (1 - ph / 1.6);
    }
    this.facGroup.children.forEach(o => { if (o.geometry && o.geometry.type === 'OctahedronGeometry') { o.rotation.y += dt * 0.8; o.position.y += Math.sin(t * 1.6 + o.position.x) * 0.05; } });
  }
}
