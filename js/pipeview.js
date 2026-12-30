import { hashStr, clamp, pad2, lerp } from './core.js';

const SYS_NAME = { JS: '供水', WS: '污水', YS: '雨水', RQ: '燃气' };
const SYS_COLOR = { JS: '#3fa9ff', WS: '#d08a55', YS: '#2ec4b6', RQ: '#ffcc33' };

function matColor(seg) {
  const m = seg.material || '';
  if (m.includes('HDPE')) return [62, 68, 72];
  if (m.includes('钢管')) return [92, 96, 98];
  if (m.includes('球墨')) return [96, 100, 104];
  return [134, 131, 120]; // 钢筋混凝土
}
function cvsNoise(g, W, H, n = 140) { for (let i = 0; i < n; i++) { g.fillStyle = `rgba(255,255,255,${Math.random() * 0.05})`; g.fillRect(Math.random() * W, Math.random() * H, 1, 1); } }

/** 第一视角 CCTV 管道内窥检测画面（Canvas 2D 程序化渲染） */
export function drawCCTV(g, W, H, t, seg, dist, opt = {}) {
  const compact = !!opt.compact;
  const seed = (hashStr(seg.id || 'x') % 1000) / 1000 * 6.28;
  const base = matColor(seg);
  const R = 0.5; // 管道视觉半径（米）
  const f = H * 0.66;
  const cx = W * 0.5 + Math.sin(t * 0.85) * W * 0.010 + Math.sin(t * 2.1 + 1) * W * 0.003;
  const cy = H * 0.51 + Math.sin(t * 1.25) * H * 0.008;
  const bendK = seg.sys === 'WS' ? 0.0042 : 0.0032;
  const cw = (d) => f * (d * d * bendK * Math.sin(seed + d * 0.16)) / d;
  const ch = (d) => f * (d * d * bendK * 0.65 * Math.cos(seed * 1.7 + d * 0.13)) / d;
  const ringAt = (d) => { const r = f * R / d; return { d, r, x: cx + cw(d), y: cy + ch(d) }; };
  // 距离环
  const dists = [];
  const nRings = compact ? 26 : 40, dMin = 0.58, dMax = 42;
  for (let i = 0; i < nRings; i++) dists.push(dMin * Math.pow(dMax / dMin, i / (nRings - 1)));
  // 管节接缝
  const jointGap = 2.9, jointOff = (seg._len || 100) % jointGap;
  const joints = [];
  for (let k = 1; k < 16; k++) { const d = k * jointGap - (dist % jointGap); if (d > 0.62 && d < 38) joints.push(d); }
  for (const d of joints) dists.push(d);
  dists.sort((a, b) => b - a); // 远 -> 近
  const rings = dists.map(ringAt);
  // 背景
  g.fillStyle = '#050707'; g.fillRect(0, 0, W, H);
  const angN = compact ? 14 : 22;
  const drawWall = (theta, light) => {
    const cr = clamp(base[0] * light, 0, 255), cg = clamp(base[1] * light, 0, 255), cb = clamp(base[2] * light * 0.96, 0, 255);
    return `rgb(${cr | 0},${cg | 0},${cb | 0})`;
  };
  // 墙面：相邻环之间填充四边形
  for (let i = 0; i < rings.length - 1; i++) {
    const a = rings[i], b = rings[i + 1]; // a 远, b 近
    if (a.r < 0.5) continue;
    const fog = clamp(1.12 - a.d / 44, 0.06, 1);
    for (let k = 0; k < angN; k++) {
      const t0 = -Math.PI + (k / angN) * Math.PI * 2, t1 = -Math.PI + ((k + 1) / angN) * Math.PI * 2;
      const lightAt = (th) => {
        const up = Math.cos(th) * 0.5 + 0.5; // 顶部亮
        const wet = Math.max(0, Math.cos(th - 0.35)) * 0.0;
        return (0.30 + 0.72 * Math.pow(up, 1.4) + 0.06 * Math.sin(th * 3 + seed)) * fog;
      };
      const la = lightAt((t0 + t1) / 2);
      const p1 = [a.x + a.r * Math.sin(t0), a.y + a.r * Math.cos(t0)], p2 = [a.x + a.r * Math.sin(t1), a.y + a.r * Math.cos(t1)];
      const p3 = [b.x + b.r * Math.sin(t1), b.y + b.r * Math.cos(t1)], p4 = [b.x + b.r * Math.sin(t0), b.y + b.r * Math.cos(t0)];
      g.fillStyle = drawWall(0, la); g.beginPath(); g.moveTo(p1[0], p1[1]); g.lineTo(p2[0], p2[1]); g.lineTo(p3[0], p3[1]); g.lineTo(p4[0], p4[1]); g.closePath(); g.fill();
    }
    // 管节接缝带
    if (a.d - b.d < 0.55 && a.d < 20) {
      g.strokeStyle = `rgba(16,16,14,${clamp(0.75 - a.d / 28, 0.15, 0.75)})`; g.lineWidth = Math.max(1, b.r * 0.035);
      g.beginPath(); g.arc(b.x, b.y, b.r, 0, Math.PI * 2); g.stroke();
      g.strokeStyle = `rgba(210,205,190,${clamp(0.22 - a.d / 70, 0.03, 0.22)})`; g.lineWidth = Math.max(1, b.r * 0.012);
      g.beginPath(); g.arc(b.x, b.y, b.r * 0.985, Math.PI * 1.05, Math.PI * 1.85); g.stroke();
    }
  }
  // 远端暗部
  const far = rings[0]; const fg = g.createRadialGradient(far.x, far.y, 0, far.x, far.y, Math.max(4, far.r * 1.2)); fg.addColorStop(0, '#050606'); fg.addColorStop(1, 'rgba(5,6,6,0)'); g.fillStyle = fg; g.beginPath(); g.arc(far.x, far.y, Math.max(4, far.r * 1.2), 0, 7); g.fill();
  // 纵向接缝
  g.lineCap = 'round';
  for (const th of [-2.35, -0.85, 0.85, 2.35]) {
    g.beginPath(); let started = false;
    for (let i = rings.length - 1; i >= 0; i--) { const r = rings[i]; if (r.d > 26) continue; const x = r.x + r.r * Math.sin(th), y = r.y + r.r * Math.cos(th); if (!started) { g.moveTo(x, y); started = true; } else g.lineTo(x, y); }
    g.strokeStyle = 'rgba(24,24,20,.55)'; g.lineWidth = compact ? 1 : 1.6; g.stroke();
  }
  // 水面
  const waterLevel = 0.40; // 管道充满度
  const wRings = rings.filter(r => r.d > 0.6 && r.d < 32);
  if (wRings.length > 2) {
    g.beginPath();
    for (let i = wRings.length - 1; i >= 0; i--) { const r = wRings[i]; const half = r.r * Math.sqrt(Math.max(0.01, 1 - waterLevel * waterLevel)); const y = r.y + r.r * waterLevel; i === wRings.length - 1 ? g.moveTo(r.x - half, y) : g.lineTo(r.x - half, y); }
    for (let i = 0; i < wRings.length; i++) { const r = wRings[i]; const half = r.r * Math.sqrt(Math.max(0.01, 1 - waterLevel * waterLevel)); g.lineTo(r.x + half, r.y + r.r * waterLevel); }
    g.closePath();
    const wg = g.createLinearGradient(0, cy, 0, H); wg.addColorStop(0, 'rgba(34,62,66,.88)'); wg.addColorStop(0.45, 'rgba(18,40,46,.95)'); wg.addColorStop(1, 'rgba(8,20,24,.98)');
    g.fillStyle = wg; g.fill();
    g.save(); g.clip();
    for (let k = 0; k < 7; k++) {
      const yy = cy + H * (0.10 + k * 0.035) + Math.sin(t * 2.2 + k) * 2;
      const grad = g.createLinearGradient(0, 0, W, 0); grad.addColorStop(0, 'rgba(255,255,255,0)'); grad.addColorStop(0.5, `rgba(190,235,240,${0.10 + 0.10 * Math.sin(t * 1.8 + k)})`); grad.addColorStop(1, 'rgba(255,255,255,0)');
      g.strokeStyle = grad; g.lineWidth = 1.2 + (k % 2); g.beginPath();
      for (let x = 0; x <= W; x += 24) { const y = yy + Math.sin(x * 0.02 + t * 2.6 + k * 1.3) * (2 + k * 0.6); x === 0 ? g.moveTo(x, y) : g.lineTo(x, y); }
      g.stroke();
    }
    g.restore();
    // 水面高光线
    g.strokeStyle = 'rgba(160,215,220,.25)'; g.lineWidth = compact ? 1 : 2; g.beginPath(); let st = false;
    for (let i = rings.length - 1; i >= 0; i--) { const r = rings[i]; if (r.d > 24 || r.d < 0.6) continue; const half = r.r * Math.sqrt(Math.max(0.01, 1 - waterLevel * waterLevel)); const x = r.x - half, y = r.y + r.r * waterLevel; if (!st) { g.moveTo(x, y); st = true; } else g.lineTo(x, y); }
    g.stroke();
  }
  // 缺陷（树根 / 裂缝 / 结垢）
  const defects = seg.defects || [];
  const hasRoot = defects.some(d => d.includes('树根'));
  const hasCrack = defects.some(d => d.includes('渗漏') || d.includes('破损') || d.includes('裂缝'));
  const hasScale = defects.some(d => d.includes('结垢') || d.includes('沉积'));
  const L = Math.max(30, seg.cctvLen || seg.len || 60);
  const defs = [];
  if (hasRoot) defs.push({ at: L * 0.42, kind: 'root', label: '树根侵入（3 级）', conf: 0.93 });
  if (hasCrack) defs.push({ at: L * 0.66, kind: 'crack', label: '接口渗漏（轻度）', conf: 0.88 });
  if (hasScale && !hasRoot) defs.push({ at: L * 0.5, kind: 'scale', label: '管壁结垢 22%', conf: 0.91 });
  if (!defs.length) defs.push({ at: L * 0.55, kind: 'ok', label: '未见结构性缺陷', conf: 0.97 });
  let activeDef = null;
  for (const df of defs) {
    const rel = df.at - dist; if (rel < 0.7 || rel > 22) continue;
    const r = ringAt(rel); const th = -0.55, x = r.x + r.r * Math.sin(th), y = r.y + r.r * Math.cos(th);
    if (df.kind === 'root') {
      g.strokeStyle = 'rgba(62,42,24,.95)'; g.lineCap = 'round';
      for (let k = 0; k < 9; k++) {
        const a0 = -0.55 + (k - 4) * 0.08; let px = r.x + r.r * Math.sin(a0), py = r.y + r.r * Math.cos(a0);
        g.lineWidth = Math.max(1, r.r * 0.035 * (1 - k * 0.05)); g.beginPath(); g.moveTo(px, py);
        for (let s = 1; s <= 5; s++) { const aa = a0 + Math.sin(k * 2 + s) * 0.06; const rr = r.r * (1 - s * 0.09 * (0.6 + (k % 3) * 0.3)); px = r.x + rr * Math.sin(aa); py = r.y + rr * Math.cos(aa); g.lineTo(px, py); }
        g.stroke();
      }
    } else if (df.kind === 'crack') {
      g.strokeStyle = 'rgba(20,18,16,.9)'; g.lineWidth = Math.max(1, r.r * 0.018); g.beginPath();
      let px = r.x + r.r * Math.sin(0.1), py = r.y + r.r * Math.cos(0.1); g.moveTo(px, py);
      for (let s = 1; s <= 8; s++) { const aa = 0.1 + s * 0.055 + Math.sin(s * 2.2) * 0.04; const rr = r.r * (1 - s * 0.012); px = r.x + rr * Math.sin(aa); py = r.y + rr * Math.cos(aa); g.lineTo(px, py); }
      g.stroke();
      g.strokeStyle = 'rgba(150,210,220,.35)'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(x, y + 4); g.lineTo(x + 2, y + r.r * 0.4); g.stroke();
    } else if (df.kind === 'scale') {
      const sg = g.createRadialGradient(x, y + r.r * 0.2, 2, x, y + r.r * 0.2, r.r * 0.55); sg.addColorStop(0, 'rgba(196,188,160,.72)'); sg.addColorStop(1, 'rgba(196,188,160,0)');
      g.fillStyle = sg; g.beginPath(); g.ellipse(x, y + r.r * 0.2, r.r * 0.5, r.r * 0.32, 0.4, 0, 7); g.fill();
    }
    if (rel < 13 && rel > 1.1 && df.kind !== 'ok') {
      activeDef = df;
      const bw = r.r * 0.72, bh = r.r * 0.62;
      g.strokeStyle = 'rgba(255,214,90,.95)'; g.lineWidth = 1.6; g.setLineDash([6, 4]); g.strokeRect(r.x - bw, r.y - r.r * 0.85, bw * 2, bh * 1.5); g.setLineDash([]);
      g.fillStyle = 'rgba(10,14,18,.78)'; g.fillRect(r.x - bw, r.y - r.r * 0.85 - 24, Math.min(W * 0.42, 172), 22);
      g.fillStyle = '#ffd65a'; g.font = '600 12px "Microsoft YaHei", sans-serif'; g.fillText(`AI ${df.label}  ${(df.conf * 100).toFixed(0)}%`, r.x - bw + 6, r.y - r.r * 0.85 - 9);
    }
  }
  // 镜头光斑与暗角
  const vg = g.createRadialGradient(W * 0.5, H * 0.48, Math.min(W, H) * 0.18, W * 0.5, H * 0.5, Math.max(W, H) * 0.62);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(0.72, 'rgba(0,0,0,.28)'); vg.addColorStop(1, 'rgba(0,0,0,.78)');
  g.fillStyle = vg; g.fillRect(0, 0, W, H);
  const lg = g.createRadialGradient(W * 0.5, H * 0.42, 0, W * 0.5, H * 0.42, Math.min(W, H) * 0.5); lg.addColorStop(0, 'rgba(255,246,220,.10)'); lg.addColorStop(1, 'rgba(255,246,220,0)'); g.fillStyle = lg; g.fillRect(0, 0, W, H);
  if (!compact) {
    // 扫描线 + 噪点
    g.fillStyle = 'rgba(0,0,0,.10)'; for (let y = 0; y < H; y += 3) g.fillRect(0, y, W, 1);
    cvsNoise(g, W, H, 120);
    // 取景框
    g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 2; const m = 26, L2 = 26;
    for (const [x, y, dx, dy] of [[m, m, 1, 1], [W - m, m, -1, 1], [m, H - m, 1, -1], [W - m, H - m, -1, -1]]) { g.beginPath(); g.moveTo(x + dx * L2, y); g.lineTo(x, y); g.lineTo(x, y + dy * L2); g.stroke(); }
    // 十字准星
    g.strokeStyle = 'rgba(255,255,255,.28)'; g.lineWidth = 1; g.beginPath(); g.moveTo(W / 2 - 14, H / 2); g.lineTo(W / 2 + 14, H / 2); g.moveTo(W / 2, H / 2 - 14); g.lineTo(W / 2, H / 2 + 14); g.stroke();
    // OSD
    g.font = '600 14px Consolas, "Microsoft YaHei", monospace'; g.fillStyle = 'rgba(255,255,255,.88)';
    g.fillText(`CAM-${seg.id}  ${seg.road}`, 40, 48);
    const now = new Date(); g.fillText(`2026-12-29 ${pad2(now.getHours())}:${pad2(now.getMinutes())}:${pad2(now.getSeconds())}`, W - 210, 48);
    g.font = '600 13px Consolas, "Microsoft YaHei", monospace'; g.fillStyle = 'rgba(255,255,255,.82)';
    g.fillText(`DIST ${dist.toFixed(1).padStart(5, '0')} m   DN${seg.dn || 800}   ${seg.material || ''}`, 40, H - 34);
    g.textAlign = 'right'; g.fillText(`${activeDef ? 'AI 识别：' + activeDef.label : 'AI 巡检中'}`, W - 40, H - 34); g.textAlign = 'left';
  }
}

/** QV 管道潜望镜演示动画 */
export function drawQV(g, W, H, t, seg, opt = {}) {
  const compact = !!opt.compact;
  const cycle = 15, ph = (t % cycle) / cycle;
  const cx = W / 2, cy = H / 2, minS = Math.min(W, H);
  g.fillStyle = '#07090a'; g.fillRect(0, 0, W, H);
  if (ph < 0.38) {
    // 地面 → 井口下放
    const k = ph / 0.38;
    const grd = g.createRadialGradient(cx, cy, 10, cx, cy, minS * 0.75); grd.addColorStop(0, '#33373b'); grd.addColorStop(1, '#121518'); g.fillStyle = grd; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 70; i++) { g.fillStyle = `rgba(255,255,255,${0.02 + (i % 5) * 0.008})`; g.fillRect((i * 97) % W, (i * 53) % H, 3, 2); }
    const R = minS * (0.17 + k * 0.20);
    // 井盖与井圈
    g.fillStyle = '#202428'; g.beginPath(); g.arc(cx, cy, R * 1.18, 0, 7); g.fill();
    g.strokeStyle = '#7b838b'; g.lineWidth = R * 0.07; g.beginPath(); g.arc(cx, cy, R * 1.12, 0, 7); g.stroke();
    // 井内
    const ig = g.createRadialGradient(cx, cy, R * 0.05, cx, cy, R); ig.addColorStop(0, k > 0.6 ? '#0b1318' : '#182026'); ig.addColorStop(0.55, '#262b2e'); ig.addColorStop(0.88, '#3e3a35'); ig.addColorStop(1, '#15171a'); g.fillStyle = ig; g.beginPath(); g.arc(cx, cy, R, 0, 7); g.fill();
    // 砖缝
    g.save(); g.beginPath(); g.arc(cx, cy, R, 0, 7); g.clip(); g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = Math.max(1, R * 0.015);
    for (let rr = R * 0.25; rr < R; rr += R * 0.16) { g.beginPath(); g.arc(cx, cy, rr, 0, 7); g.stroke(); }
    for (let a = 0; a < 16; a++) { g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a * 0.39) * R, cy + Math.sin(a * 0.39) * R); g.stroke(); }
    g.restore();
    // 爬梯
    for (const sx of [-1, 1]) { g.strokeStyle = '#8a9198'; g.lineWidth = Math.max(2, R * 0.035); g.beginPath(); g.moveTo(cx + sx * R * 0.42, cy - R * 0.55); g.lineTo(cx + sx * R * 0.42, cy + R * 0.55); g.stroke(); }
    for (let i = 0; i < 4; i++) { const y = cy - R * 0.35 + i * R * 0.24; g.beginPath(); g.moveTo(cx - R * 0.42, y); g.lineTo(cx + R * 0.42, y); g.stroke(); }
    // 水面反光
    const wy = cy + R * 0.36; const wg = g.createRadialGradient(cx, wy, 1, cx, wy, R * 0.55); wg.addColorStop(0, 'rgba(150,220,230,.55)'); wg.addColorStop(1, 'rgba(30,70,80,0)'); g.fillStyle = wg; g.beginPath(); g.ellipse(cx, wy, R * 0.55, R * 0.16, 0, 0, 7); g.fill();
    // 镜头下放标线
    g.strokeStyle = 'rgba(255,214,90,.8)'; g.lineWidth = 1.5; g.setLineDash([5, 5]); g.beginPath(); g.arc(cx, cy, R * 1.28, -1.2, -1.2 + k * 2.4); g.stroke(); g.setLineDash([]);
    if (!compact) { g.fillStyle = 'rgba(255,255,255,.85)'; g.font = '600 14px "Microsoft YaHei", sans-serif'; g.fillText('镜头下放中 · 井口对中', cx - R * 1.28, cy - R * 1.42); }
  } else if (ph < 0.72) {
    // 井筒内下降
    const k = (ph - 0.38) / 0.34;
    const grd = g.createRadialGradient(cx, cy, minS * 0.04, cx, cy, minS * 0.7); grd.addColorStop(0, '#0c151a'); grd.addColorStop(0.45, '#2b3032'); grd.addColorStop(0.8, '#4a423a'); grd.addColorStop(1, '#121416'); g.fillStyle = grd; g.fillRect(0, 0, W, H);
    // 井壁环
    for (let i = 0; i < 9; i++) { const rr = minS * (0.06 + i * 0.055) * (1 + k * 0.25); g.strokeStyle = `rgba(${90 + i * 8},${82 + i * 6},${70 + i * 5},${0.55 - i * 0.04})`; g.lineWidth = 3 + i; g.beginPath(); g.arc(cx, cy - i * 2, rr, 0, 7); g.stroke(); }
    // 爬梯
    g.strokeStyle = '#9aa1a8'; g.lineWidth = Math.max(3, minS * 0.008);
    for (const sx of [-1, 1]) { g.beginPath(); g.moveTo(cx + sx * minS * 0.12, cy - minS * 0.25); g.lineTo(cx + sx * minS * 0.07, cy + minS * 0.32); g.stroke(); }
    for (let i = 0; i < 5; i++) { const yy = cy - minS * 0.2 + i * minS * 0.1; const ww = minS * (0.12 - i * 0.012); g.beginPath(); g.moveTo(cx - ww, yy); g.lineTo(cx + ww, yy); g.stroke(); }
    // 水面
    const wy = cy + minS * 0.28; const wg = g.createRadialGradient(cx, wy, 4, cx, wy, minS * 0.25); wg.addColorStop(0, 'rgba(170,230,235,.75)'); wg.addColorStop(0.5, 'rgba(40,95,105,.5)'); wg.addColorStop(1, 'rgba(8,20,24,0)'); g.fillStyle = wg; g.beginPath(); g.ellipse(cx, wy, minS * 0.22, minS * 0.07, 0, 0, 7); g.fill();
    for (let i = 0; i < 4; i++) { g.strokeStyle = `rgba(200,240,245,${0.25 + 0.2 * Math.sin(t * 2 + i)})`; g.lineWidth = 1.4; g.beginPath(); g.ellipse(cx, wy, minS * (0.08 + i * 0.035), minS * (0.022 + i * 0.01), 0, 0, 7); g.stroke(); }
    // 管口（逐渐出现）
    const pr = minS * 0.11 * (0.6 + k * 0.6); const px = cx + minS * 0.02, py = cy + minS * 0.1;
    g.fillStyle = '#040607'; g.beginPath(); g.arc(px, py, pr, 0, 7); g.fill(); g.strokeStyle = 'rgba(180,170,150,.55)'; g.lineWidth = 4; g.beginPath(); g.arc(px, py, pr, 0, 7); g.stroke();
    if (!compact) { g.fillStyle = 'rgba(255,255,255,.85)'; g.font = '600 14px "Microsoft YaHei", sans-serif'; g.fillText('井筒下降 · 寻找管口', 40, 52); }
  } else {
    // 管口潜望镜特写
    const k = (ph - 0.72) / 0.28;
    const pan = Math.sin(k * Math.PI * 2) * minS * 0.035;
    const R = minS * 0.34;
    g.fillStyle = '#141618'; g.fillRect(0, 0, W, H);
    const og = g.createRadialGradient(cx, cy, R * 0.9, cx, cy, R * 1.6); og.addColorStop(0, '#2c2b28'); og.addColorStop(1, '#0c0d0f'); g.fillStyle = og; g.fillRect(0, 0, W, H);
    g.save(); g.beginPath(); g.arc(cx + pan, cy, R, 0, 7); g.clip();
    const pg = g.createRadialGradient(cx + pan, cy + R * 0.15, R * 0.05, cx + pan, cy, R); pg.addColorStop(0, '#16282c'); pg.addColorStop(0.55, '#33383a'); pg.addColorStop(0.92, '#5c574d'); pg.addColorStop(1, '#232527'); g.fillStyle = pg; g.fillRect(cx + pan - R, cy - R, R * 2, R * 2);
    // 管内同心环
    for (let i = 1; i <= 10; i++) { const rr = R * (1 - i * 0.085); g.strokeStyle = `rgba(${110 - i * 6},${108 - i * 6},${98 - i * 5},${0.55 - i * 0.035})`; g.lineWidth = 2 + i * 0.4; g.beginPath(); g.arc(cx + pan + i * 4, cy + i * 1.2, rr, 0, 7); g.stroke(); }
    // 水面
    const wg = g.createLinearGradient(0, cy + R * 0.2, 0, cy + R); wg.addColorStop(0, 'rgba(60,110,116,.75)'); wg.addColorStop(1, 'rgba(8,22,26,.95)'); g.fillStyle = wg; g.beginPath(); g.ellipse(cx + pan, cy + R * 0.52, R * 0.95, R * 0.42, 0, 0, 7); g.fill();
    for (let i = 0; i < 4; i++) { g.strokeStyle = `rgba(190,235,240,${0.22 + 0.15 * Math.sin(t * 2.4 + i)})`; g.lineWidth = 1.5; g.beginPath(); g.ellipse(cx + pan + Math.sin(t + i) * 6, cy + R * 0.45, R * (0.25 + i * 0.14), R * (0.06 + i * 0.035), 0, 0, 7); g.stroke(); }
    g.restore();
    g.strokeStyle = 'rgba(215,205,180,.85)'; g.lineWidth = Math.max(4, R * 0.035); g.beginPath(); g.arc(cx + pan, cy, R, 0, 7); g.stroke();
    if (!compact) {
      g.fillStyle = 'rgba(255,214,90,.95)'; g.font = '600 14px "Microsoft YaHei", sans-serif'; g.fillText(`管口 DN${seg.dn || 800} · 水位 ${seg.fill || 42}%`, 40, 52);
      g.strokeStyle = 'rgba(255,214,90,.7)'; g.lineWidth = 1.4; g.setLineDash([4, 4]); g.beginPath(); g.moveTo(cx + pan + R * 0.7, cy - R * 0.55); g.lineTo(cx + pan + R * 1.25, cy - R * 0.85); g.stroke(); g.setLineDash([]);
      g.fillStyle = 'rgba(10,14,18,.75)'; g.fillRect(cx + pan + R * 1.22, cy - R * 0.95, 128, 24); g.fillStyle = '#ffd65a'; g.fillText('潜望镜变焦 3.2×', cx + pan + R * 1.26, cy - R * 0.95 + 17);
    }
  }
  // 暗角与 OSD
  const vg = g.createRadialGradient(W / 2, H / 2, minS * 0.25, W / 2, H / 2, Math.max(W, H) * 0.62); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.72)'); g.fillStyle = vg; g.fillRect(0, 0, W, H);
  if (!compact) {
    g.fillStyle = 'rgba(0,0,0,.10)'; for (let y = 0; y < H; y += 3) g.fillRect(0, y, W, 1);
    cvsNoise(g, W, H, 100);
    g.font = '600 14px Consolas, "Microsoft YaHei", monospace'; g.fillStyle = 'rgba(255,255,255,.86)';
    g.fillText(`QV-${seg.id}  ${seg.road}  ·  管道潜望镜快速检视`, 40, 48);
    g.font = '600 13px Consolas, "Microsoft YaHei", monospace'; g.fillStyle = 'rgba(255,255,255,.8)';
    g.fillText(`DEPTH ${seg.depth.toFixed(1)} m   PAN ${(Math.sin(t * 0.8) * 24).toFixed(0)}°   ${seg.material || ''}`, 40, H - 34);
    g.textAlign = 'right'; g.fillText('QV 快速检视 · 单井覆盖 ≤ 30 m', W - 40, H - 34); g.textAlign = 'left';
  }
}

/** 全屏管道鹰眼 / CCTV / QV 视图控制器 */
export class PipeView {
  constructor(root, onClose) {
    this.root = root; this.onClose = onClose;
    this.canvas = root.querySelector('.pv-canvas'); this.ctx = this.canvas.getContext('2d');
    this.visible = false; this.seg = null; this.mode = 'cctv'; this.playing = true; this.speed = 1; this.t = 0; this.dist = 0; this.lastTs = 0;
    this.scrub = root.querySelector('.pv-scrub'); this.scrubLabel = root.querySelector('.pv-dist');
    root.querySelector('.pv-close').addEventListener('click', () => this.close());
    root.querySelectorAll('.pv-mode').forEach(b => b.addEventListener('click', () => this.setMode(b.dataset.mode)));
    root.querySelector('.pv-play').addEventListener('click', () => { this.playing = !this.playing; this.syncPlay(); });
    root.querySelectorAll('.pv-speed').forEach(b => b.addEventListener('click', () => { this.speed = +b.dataset.speed; root.querySelectorAll('.pv-speed').forEach(x => x.classList.toggle('on', x === b)); }));
    root.querySelector('.pv-snap').addEventListener('click', () => { const a = document.createElement('a'); a.download = `${this.seg.id}-${this.mode}.png`; a.href = this.canvas.toDataURL('image/png'); a.click(); });
    this.scrub.addEventListener('input', () => { if (!this.seg) return; const L = Math.max(20, this.seg.cctvLen || this.seg.len || 60); this.dist = (+this.scrub.value / 1000) * L; });
    window.addEventListener('resize', () => { if (this.visible) this.resize(); });
    this.loop = this.loop.bind(this);
  }
  resize() {
    const r = this.canvas.parentElement.getBoundingClientRect(); const dpr = Math.min(devicePixelRatio || 1, 1.6);
    this.canvas.width = Math.max(640, Math.round(r.width * dpr)); this.canvas.height = Math.max(360, Math.round(r.height * dpr));
    this.W = this.canvas.width; this.H = this.canvas.height;
  }
  open(seg, mode = 'cctv') {
    this.seg = seg; this.mode = mode; this.visible = true; this.t = 0; this.dist = 0; this.playing = true; this.speed = 1;
    this.root.classList.add('on'); document.body.classList.add('pv-open');
    this.root.querySelectorAll('.pv-speed').forEach(x => x.classList.toggle('on', x.dataset.speed === '1'));
    this.resize(); this.fillInfo(); this.syncPlay(); this.syncMode();
    if (!this._raf) { this.lastTs = performance.now(); this._raf = requestAnimationFrame(this.loop); }
  }
  close() {
    if (!this.visible) return; this.visible = false; this.root.classList.remove('on'); document.body.classList.remove('pv-open');
    this.onClose && this.onClose();
  }
  setSeg(seg) { this.seg = seg; this.dist = 0; this.fillInfo(); }
  setMode(mode) { this.mode = mode; this.syncMode(); }
  syncMode() { this.root.querySelectorAll('.pv-mode').forEach(b => b.classList.toggle('on', b.dataset.mode === this.mode)); this.root.dataset.mode = this.mode; }
  syncPlay() { const b = this.root.querySelector('.pv-play'); b.textContent = this.playing ? '暂停' : '继续'; b.classList.toggle('paused', !this.playing); }
  fillInfo() {
    const s = this.seg; if (!s) return; const sys = SYS_NAME[s.sys]; const col = SYS_COLOR[s.sys];
    this.root.style.setProperty('--sys', col);
    this.root.querySelector('.pv-title').textContent = `${s.id} · ${s.road} ${sys}管段`;
    this.root.querySelector('.pv-sub').textContent = `DN${s.dn} · ${s.material} · 埋深 ${s.depth} m · 管段长 ${s.len} m`;
    this.root.querySelector('.pv-cam').textContent = `CAM-${s.sys}${String((hashStr(s.id) % 90) + 10)}`;
    const st = s.status === 'warning' ? '预警' : s.status === 'attention' ? '关注' : '正常';
    const badge = this.root.querySelector('.pv-badge'); badge.textContent = st; badge.className = 'pv-badge ' + s.status;
    // 缺陷列表
    const list = this.root.querySelector('.pv-defects'); list.innerHTML = '';
    const defects = s.defects || [];
    const levels = s.status === 'warning' ? [['高', 3], ['中', 2], ['低', 1]] : s.status === 'attention' ? [['中', 2], ['低', 1]] : [['—', 0]];
    defects.forEach((d, i) => {
      const lv = levels[Math.min(i, levels.length - 1)];
      const div = document.createElement('div'); div.className = 'pv-defect ' + (lv[1] >= 2 ? 'warn' : lv[1] === 1 ? 'mid' : 'ok');
      div.innerHTML = `<div class="pd-head"><span class="pd-tag">${lv[1] === 0 ? '正常' : lv[0] + '风险'}</span><b>${d}</b><em>${(0.99 - i * 0.07 - (hashStr(d) % 6) / 100).toFixed(2)}</em></div><div class="pd-bar"><i style="width:${lv[1] === 0 ? 12 : 86 - i * 9}%"></i></div>`;
      list.appendChild(div);
    });
    // 运行参数
    const kv = [];
    if (s.sys === 'RQ') kv.push(['运行压力', s.pressure + ' MPa'], ['瞬时流量', s.flow + ' Nm³/h'], ['介质流速', s.velocity + ' m/s'], ['风险评分', s.risk + ' / 100']);
    else if (s.sys === 'JS') kv.push(['运行压力', s.pressure + ' MPa'], ['瞬时流量', s.flow + ' m³/h'], ['介质流速', s.velocity + ' m/s'], ['风险评分', s.risk + ' / 100']);
    else kv.push(['充满度', s.fill + ' %'], ['瞬时流量', s.flow + ' m³/h'], ['介质流速', s.velocity + ' m/s'], ['管道坡度', s.slope + ' %'], ['风险评分', s.risk + ' / 100']);
    this.root.querySelector('.pv-kv').innerHTML = kv.map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join('');
    this.root.querySelector('.pv-chain').innerHTML = `<div><i>上游</i><b>${s.up}</b><span>检查井</span></div><div class="arrow">→ 水流方向 →</div><div><i>下游</i><b>${s.dnNode}</b><span>检查井</span></div>`;
    this.root.querySelector('.pv-meta').innerHTML = `检测方式 <b>${s.method || 'CCTV + QV'}</b> · 检测日期 <b>${s.lastCheck}</b> · 权属 <b>${s.owner}</b> · 建设年代 <b>${s.year}</b>`;
  }
  loop(ts) {
    const dt = Math.min(0.05, (ts - this.lastTs) / 1000 || 0.016); this.lastTs = ts;
    if (this.visible && this.seg) {
      this.t += dt;
      const L = Math.max(20, this.seg.cctvLen || this.seg.len || 60);
      if (this.playing && this.mode === 'cctv') {
        this.dist += dt * 1.15 * this.speed; if (this.dist > L) this.dist = 0;
        this.scrub.value = String(Math.round(this.dist / L * 1000)); this.scrubLabel.textContent = `${this.dist.toFixed(1)} / ${L.toFixed(1)} m`;
      } else if (this.mode === 'qv') { this.scrubLabel.textContent = `QV 快速检视 · 循环演示`; }
      if (this.mode === 'cctv') drawCCTV(this.ctx, this.W, this.H, this.t, this.seg, this.dist);
      else drawQV(this.ctx, this.W, this.H, this.t, this.seg);
    }
    this._raf = requestAnimationFrame(this.loop);
  }
}

/** 看板中的小尺寸实时监控画面 */
export class MiniCCTV {
  constructor(canvas) { this.canvas = canvas; this.ctx = canvas.getContext('2d'); this.t = 0; this.dist = 0; this.seg = (window.PIPE_DATA.segments.find(s => s.id === window.PIPE_DATA.demoId) || window.PIPE_DATA.segments[0]); this.active = false; }
  resize() { const r = this.canvas.getBoundingClientRect(); const dpr = Math.min(devicePixelRatio || 1, 1.5); this.canvas.width = Math.max(320, Math.round(r.width * dpr)); this.canvas.height = Math.max(180, Math.round(r.height * dpr)); this.W = this.canvas.width; this.H = this.canvas.height; }
  update(dt) {
    if (!this.active) return; this.resize(); this.t += dt; const L = Math.max(20, this.seg.cctvLen || 60); this.dist += dt * 1.15; if (this.dist > L) this.dist = 0;
    drawCCTV(this.ctx, this.W, this.H, this.t, this.seg, this.dist, { compact: true });
  }
}
