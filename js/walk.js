import * as THREE from 'three';
import { CITY, terrainY, clamp, lerp } from './core.js';

/** 人民大街（长春站 → 人民广场）第一视角街道漫步 */
export class WalkController {
  constructor(world, canvas, onHud) {
    this.world = world; this.canvas = canvas; this.onHud = onHud;
    this.active = false; this.s = 0; this.dir = 1; this.lateral = 0; this.speed = 2.4;
    this.lookYaw = 0; this.pitch = 0; this.keys = {}; this.dragging = false; this.lastX = 0; this.lastY = 0;
    this.path = CITY.walkPath.map(p => ({ x: p.x, z: p.z }));
    this.cum = [0];
    for (let i = 1; i < this.path.length; i++) this.cum.push(this.cum[i - 1] + Math.hypot(this.path[i].x - this.path[i - 1].x, this.path[i].z - this.path[i - 1].z));
    this.total = this.cum[this.cum.length - 1] || 1;
    this.s = this.total * 0.06;
    this._down = e => { if (!this.active) return; this.dragging = true; this.lastX = e.clientX; this.lastY = e.clientY; };
    this._move = e => { if (!this.active || !this.dragging) return; const dx = e.clientX - this.lastX, dy = e.clientY - this.lastY; this.lastX = e.clientX; this.lastY = e.clientY; this.lookYaw -= dx * 0.0032; this.pitch = clamp(this.pitch - dy * 0.0026, -0.65, 0.6); };
    this._up = () => { this.dragging = false; };
    this._kd = e => { if (!this.active) return; this.keys[e.code] = true; if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault(); };
    this._ku = e => { this.keys[e.code] = false; };
    canvas.addEventListener('pointerdown', this._down); window.addEventListener('pointermove', this._move); window.addEventListener('pointerup', this._up);
    window.addEventListener('keydown', this._kd); window.addEventListener('keyup', this._ku);
  }
  enter(startS) {
    const w = this.world; this.active = true;
    this.saved = { pos: w.camera.position.clone(), tgt: w.controls.target.clone(), near: w.camera.near, far: w.camera.far, fov: w.camera.fov, target: w.controls.target.clone() };
    w.cancelFly(); w.controls.enabled = false;
    w.camera.near = 0.25; w.camera.far = 70000; w.camera.fov = 64; w.camera.updateProjectionMatrix();
    w.camera.rotation.order = 'YXZ';
    this.lookYaw = 0; this.pitch = 0.02; this.lateral = 0; this.dir = 1;
    if (startS !== undefined) this.s = clamp(startS, 0, this.total);
    this.updateCamera(0);
  }
  exit() {
    if (!this.active) return; this.active = false;
    const w = this.world; w.camera.position.copy(this.saved.pos); w.controls.target.copy(this.saved.tgt);
    w.camera.near = this.saved.near; w.camera.far = this.saved.far; w.camera.fov = this.saved.fov; w.camera.updateProjectionMatrix();
    w.camera.rotation.order = 'XYZ'; w.camera.rotation.set(0, 0, 0); w.controls.enabled = true; w.controls.update();
  }
  sample(s) {
    s = clamp(s, 0, this.total); let i = 1; while (i < this.cum.length - 1 && this.cum[i] < s) i++;
    const a = this.path[i - 1], b = this.path[i], seg = this.cum[i] - this.cum[i - 1] || 1, t = (s - this.cum[i - 1]) / seg;
    const dx = (b.x - a.x) / seg, dz = (b.z - a.z) / seg;
    return { x: lerp(a.x, b.x, t), z: lerp(a.z, b.z, t), dx, dz };
  }
  updateCamera(dt) {
    const w = this.world, p = this.sample(this.s);
    const dx = p.dx * this.dir, dz = p.dz * this.dir;
    const baseYaw = Math.atan2(-dx, -dz);
    const yaw = baseYaw + this.lookYaw;
    const rx = Math.cos(yaw), rz = -Math.sin(yaw);
    const x = p.x + rx * this.lateral, z = p.z + rz * this.lateral;
    const y = terrainY(x, z) + 1.72 + 1.05;
    w.camera.position.set(x, y, z);
    w.camera.rotation.set(this.pitch, yaw, 0);
  }
  update(dt) {
    if (!this.active) return;
    const k = this.keys;
    let target = 2.4;
    if (k.KeyW || k.ArrowUp) target = 7.2;
    if (k.KeyS || k.ArrowDown) target = -2.2;
    if (k.ShiftLeft || k.ShiftRight) target = 12.5;
    if (k.Space) target = 0;
    if (k.KeyA || k.ArrowLeft) this.lateral = clamp(this.lateral - 5.5 * dt, -7.5, 7.5);
    if (k.KeyD || k.ArrowRight) this.lateral = clamp(this.lateral + 5.5 * dt, -7.5, 7.5);
    this.lateral *= (1 - Math.min(1, dt * 0.8));
    this.speed = lerp(this.speed, target, Math.min(1, dt * 4));
    this.s += this.speed * this.dir * dt;
    if (this.s >= this.total - 2) { this.s = this.total - 2; this.dir = -1; this.lookYaw = Math.PI + this.lookYaw * 0; }
    if (this.s <= 2) { this.s = 2; this.dir = 1; this.lookYaw = 0; }
    // 平滑消除回头时的朝向跳变
    if (this.dir === -1) { /* baseYaw 已包含方向 */ }
    this.updateCamera(dt);
    // HUD
    const p = this.sample(this.s);
    const prog = this.dir > 0 ? this.s / this.total : 1 - this.s / this.total;
    let hint = '';
    if (window.LANDMARKS) {
      let bd = 1e9, bn = '';
      for (const lm of window.LANDMARKS) { const d = Math.hypot(lm.x - p.x, lm.z - p.z); if (d < bd) { bd = d; bn = lm.short; } }
      if (bd < 520) hint = `前方 ${Math.round(bd)} m · ${bn}`;
    }
    this.onHud && this.onHud({ speed: Math.abs(this.speed) * 3.6, progress: prog, hint, dir: this.dir });
  }
}
