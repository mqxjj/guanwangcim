import * as THREE from 'three';
import { CITY, META, terrainY, solarPosition, sunTimes, clamp, lerp, DEG } from './core.js';

const STOPS = [
  [0, 0x25306b], [1.5, 0x2b4f92], [3, 0x2f86b0], [4.5, 0x49b7ae], [6, 0x8fcf7c], [7.5, 0xe8d65f], [9, 0xf39a43], [10.5, 0xdd5a3f],
];
function rampColor(h) {
  const c = new THREE.Color();
  if (h <= STOPS[0][0]) return c.setHex(STOPS[0][1]);
  for (let i = 0; i < STOPS.length - 1; i++) {
    if (h <= STOPS[i + 1][0]) { const k = (h - STOPS[i][0]) / (STOPS[i + 1][0] - STOPS[i][0]); return c.setHex(STOPS[i][1]).lerp(new THREE.Color(STOPS[i + 1][1]), k); }
  }
  return c.setHex(STOPS[STOPS.length - 1][1]);
}

/** 基于真实太阳轨迹与建筑高度栅格的日照时长分析 */
export class SolarAnalyzer {
  constructor(world) {
    this.world = world;
    this.N = 180; this.HALF = 3400;
    const m = META.center; this.cx = m[0]; this.cz = m[1];
    this.cell = this.HALF * 2 / this.N;
    this.grid = new Float32Array(this.N * this.N);
    this.hours = new Float32Array(this.N * this.N);
    this.active = false; this.date = new Date(); this.maxHours = 12;
    this.buildGrid();
  }
  buildGrid() {
    const { N, HALF, cx, cz, cell } = this;
    for (let iz = 0; iz < N; iz++) for (let ix = 0; ix < N; ix++) {
      const x = cx - HALF + (ix + 0.5) * cell, z = cz - HALF + (iz + 0.5) * cell;
      this.grid[iz * N + ix] = terrainY(x, z);
    }
    for (const b of CITY.buildings) {
      const p = b.p, n = p.length / 2;
      let minx = 1e9, maxx = -1e9, minz = 1e9, maxz = -1e9, ccx = 0, ccz = 0;
      for (let i = 0; i < n; i++) { const x = p[i * 2], z = p[i * 2 + 1]; minx = Math.min(minx, x); maxx = Math.max(maxx, x); minz = Math.min(minz, z); maxz = Math.max(maxz, z); ccx += x; ccz += z; }
      ccx /= n; ccz /= n;
      if (maxx < cx - HALF || minx > cx + HALF || maxz < cz - HALF || minz > cz + HALF) continue;
      const top = terrainY(ccx, ccz) + b.h;
      const ix0 = clamp(Math.floor((minx - (cx - HALF)) / cell), 0, N - 1), ix1 = clamp(Math.floor((maxx - (cx - HALF)) / cell), 0, N - 1);
      const iz0 = clamp(Math.floor((minz - (cz - HALF)) / cell), 0, N - 1), iz1 = clamp(Math.floor((maxz - (cz - HALF)) / cell), 0, N - 1);
      for (let iz = iz0; iz <= iz1; iz++) for (let ix = ix0; ix <= ix1; ix++) {
        const x = cx - HALF + (ix + 0.5) * cell, z = cz - HALF + (iz + 0.5) * cell;
        // 点在多边形内
        let inside = false;
        for (let i = 0, j = n - 1; i < n; j = i++) {
          const xi = p[i * 2], zi = p[i * 2 + 1], xj = p[j * 2], zj = p[j * 2 + 1];
          if (((zi > z) !== (zj > z)) && (x < (xj - xi) * (z - zi) / (zj - zi) + xi)) inside = !inside;
        }
        if (inside) { const k = iz * N + ix; if (top > this.grid[k]) this.grid[k] = top; }
      }
    }
  }
  sample(x, z) {
    const { N, HALF, cx, cz, cell } = this;
    const ix = Math.floor((x - (cx - HALF)) / cell), iz = Math.floor((z - (cz - HALF)) / cell);
    if (ix < 0 || iz < 0 || ix >= N || iz >= N) return null;
    return iz * N + ix;
  }
  analyze(date, lat, lon) {
    this.date = date;
    const { N, HALF, cx, cz, cell, grid } = this;
    const st = sunTimes(date, lat, lon);
    this.times = st;
    const rays = [];
    const stepMin = 20; let total = 0;
    for (let m = Math.ceil(st.rise * 60 / stepMin) * stepMin; m <= st.set * 60; m += stepMin) {
      const dt = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, m);
      const sp = solarPosition(dt, lat, lon);
      if (sp.alt < 1.2 * DEG) continue;
      rays.push({ dx: Math.sin(sp.az), dz: -Math.cos(sp.az), tan: Math.tan(sp.alt), w: stepMin / 60 });
      total += stepMin / 60;
    }
    this.maxHours = total || 1;
    const hours = this.hours; hours.fill(0);
    const maxSteps = 48;
    for (const ray of rays) {
      const sx = ray.dx * cell, sz = ray.dz * cell, risePerStep = ray.tan * cell;
      for (let iz = 0; iz < N; iz++) {
        for (let ix = 0; ix < N; ix++) {
          const k0 = iz * N + ix; let y = grid[k0] + 0.6; let lit = true;
          for (let s = 1; s <= maxSteps; s++) {
            const jx = Math.round(ix + ray.dx * s), jz = Math.round(iz + ray.dz * s);
            if (jx < 0 || jz < 0 || jx >= N || jz >= N) break;
            y += risePerStep;
            if (grid[jz * N + jx] > y + 0.4) { lit = false; break; }
          }
          if (lit) hours[k0] += ray.w;
        }
      }
    }
    // 平滑/归一化并统计
    let sum = 0, cnt = 0, low = 0, mx = 0;
    for (let i = 0; i < hours.length; i++) { const h = hours[i]; sum += h; cnt++; if (h < 2) low++; if (h > mx) mx = h; }
    this.stats = { avg: sum / cnt, max: mx, lowPct: low / cnt * 100, rise: st.rise, set: st.set, dayLength: st.dayLength, noonAlt: st.noonAlt, noonAz: st.noonAz };
    if (this.active) this.applyColors();
    return this.stats;
  }
  applyColors() {
    const w = this.world, N = this.N, { cx, cz, HALF, cell, hours } = this;
    if (!w.buildingRanges) return;
    const wc = w.wallMesh.geometry.attributes.color, gc = w.glassMesh.geometry.attributes.color, rc = w.roofMesh.geometry.attributes.color;
    const col = new THREE.Color();
    for (const b of w.buildingRanges) {
      let h = 0;
      const k = this.sample(b.cx, b.cz);
      if (k !== null) h = hours[k]; else h = 0;
      // 屋顶与立面用同一日照时长色，屋面略亮
      col.copy(rampColor(h));
      for (let i = b.w0; i < b.w1; i++) { wc.setXYZ(i, col.r, col.g, col.b); }
      for (let i = b.g0; i < b.g1; i++) { gc.setXYZ(i, col.r, col.g, col.b); }
      const roofCol = col.clone().multiplyScalar(1.12);
      for (let i = b.r0; i < b.r1; i++) { rc.setXYZ(i, roofCol.r, roofCol.g, roofCol.b); }
    }
    wc.needsUpdate = true; gc.needsUpdate = true; rc.needsUpdate = true;
  }
  restore() {
    const w = this.world; if (!w.origColors) return;
    w.wallMesh.geometry.attributes.color.array.set(w.origColors.wall); w.wallMesh.geometry.attributes.color.needsUpdate = true;
    w.glassMesh.geometry.attributes.color.array.set(w.origColors.glass); w.glassMesh.geometry.attributes.color.needsUpdate = true;
    w.roofMesh.geometry.attributes.color.array.set(w.origColors.roof); w.roofMesh.geometry.attributes.color.needsUpdate = true;
  }
  setActive(on) {
    this.active = on;
    if (on) {
      // 关闭自发光，突出日照色带
      this.world.wallMat.emissiveIntensity = 0; this.world.glassMat.emissiveIntensity = 0;
      this.applyColors();
    } else { this.restore(); }
  }
  static colorFor(h) { return rampColor(h); }
}
