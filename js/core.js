import * as THREE from 'three';

export const DEG = Math.PI / 180;
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const pad2 = n => String(n).padStart(2, '0');
export const fmtNum = n => Math.round(n).toLocaleString('zh-CN');
export const fmtHM = h => { h = ((h % 24) + 24) % 24; const hh = Math.floor(h); const mm = Math.floor((h - hh) * 60); return `${pad2(hh)}:${pad2(mm)}`; };

export function hashStr(s) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export const CITY = window.CITY;
export const META = CITY.meta;
export const TERRAIN = CITY.terrain;

/** 双线性采样实测高程（返回世界 Y，0 = 180m 基准面） */
export function terrainY(x, z) {
  const m = META;
  const lon = m.lon0 + x / m.kx;
  const lat = m.lat0 - z / m.ky;
  const lons = TERRAIN.lons, lats = TERRAIN.lats, grid = TERRAIN.grid;
  const fx = clamp((lon - lons[0]) / (lons[lons.length - 1] - lons[0]), 0, 1) * (lons.length - 1);
  const fy = clamp((lat - lats[0]) / (lats[lats.length - 1] - lats[0]), 0, 1) * (lats.length - 1);
  const ix = Math.min(lons.length - 2, Math.floor(fx)), iy = Math.min(lats.length - 2, Math.floor(fy));
  const tx = fx - ix, ty = fy - iy;
  const v = (grid[iy][ix] * (1 - tx) + grid[iy][ix + 1] * tx) * (1 - ty) + (grid[iy + 1][ix] * (1 - tx) + grid[iy + 1][ix + 1] * tx) * ty;
  return v - m.baseElev;
}

export function lonLatToWorld(lon, lat) {
  return { x: (lon - META.lon0) * META.kx, z: -(lat - META.lat0) * META.ky };
}
export function worldToLonLat(x, z) {
  return { lon: META.lon0 + x / META.kx, lat: META.lat0 - z / META.ky };
}

/* ---------------- 太阳位置（NOAA 近似） ---------------- */
export function dayOfYear(date) {
  const start = new Date(date.getFullYear(), 0, 0);
  return Math.floor((date - start) / 86400000);
}
export function solarPosition(date, lat, lon) {
  const doy = dayOfYear(date);
  const hour = date.getHours() + date.getMinutes() / 60 + date.getSeconds() / 3600;
  const g = 2 * Math.PI / 365 * (doy - 1 + (hour - 12) / 24);
  const eqtime = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const decl = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
  const tz = 8;
  const tst = hour * 60 + eqtime + 4 * lon - 60 * tz;
  const ha = (tst / 4 - 180) * DEG;
  const latR = lat * DEG;
  const cosZen = Math.sin(latR) * Math.sin(decl) + Math.cos(latR) * Math.cos(decl) * Math.cos(ha);
  const zen = Math.acos(clamp(cosZen, -1, 1));
  const alt = Math.PI / 2 - zen;
  let az = Math.atan2(Math.sin(ha), Math.cos(ha) * Math.sin(latR) - Math.tan(decl) * Math.cos(latR)) + Math.PI;
  az = ((az % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  return { alt, az, decl };
}
/** 世界坐标下的太阳方向（x 东、y 上、z 南） */
export function sunDirection(alt, az) {
  const ca = Math.cos(alt), sa = Math.sin(alt);
  return new THREE.Vector3(ca * Math.sin(az), sa, -ca * Math.cos(az));
}
/** 计算某日日出、日落、正午太阳高度（北京时间，小时） */
export function sunTimes(date, lat, lon) {
  const y = date.getFullYear(), m = date.getMonth(), d = date.getDate();
  let rise = null, set = null, noonAlt = 0, noonAz = 180, maxAlt = -99;
  let prev = null;
  for (let i = 0; i <= 24 * 60; i += 5) {
    const dt = new Date(y, m, d, 0, i);
    const p = solarPosition(dt, lat, lon);
    const h = i / 60;
    if (p.alt > maxAlt) { maxAlt = p.alt; noonAlt = p.alt; noonAz = p.az / DEG; }
    const up = p.alt > -0.833 * DEG;
    if (prev === false && up && rise === null) rise = h;
    if (prev === true && !up && set === null) set = h;
    prev = up;
  }
  if (rise === null) rise = 0; if (set === null) set = 24;
  return { rise, set, noonAlt: maxAlt / DEG, noonAz, dayLength: set - rise };
}

export class EventBus {
  constructor() { this.m = new Map(); }
  on(k, f) { if (!this.m.has(k)) this.m.set(k, new Set()); this.m.get(k).add(f); return () => this.m.get(k).delete(f); }
  emit(k, ...a) { const s = this.m.get(k); if (s) for (const f of s) { try { f(...a); } catch (e) { console.error(e); } } }
}
export const bus = new EventBus();

export function easeInOut(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
export function nextFrame() { return new Promise(r => requestAnimationFrame(() => setTimeout(r, 0))); }

/** 简易测距：把世界坐标转为米制长度 */
export function polylineLength(pts) {
  let L = 0;
  for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
  return L;
}
