import { fmtNum, pad2, mulberry32, clamp } from './core.js';
import { MiniCCTV } from './pipeview.js';

const HOT = [['WS-0332 人民大街污水', 86, '86 分'], ['YS 同志街雨水', 79, '79 分'], ['RQ 解放大路燃气', 68, '68 分'], ['JS 自由大路供水', 64, '64 分'], ['WS 红旗街污水', 61, '61 分'], ['YS 人民大街雨水', 58, '58 分']];
const AGE = [['球墨铸铁', 28, '#3fa9ff'], ['PE / 塑料', 31, '#f2c14e'], ['钢筋混凝土', 24, '#2ec4b6'], ['钢管', 12, '#ffae4a'], ['其他管材', 5, '#a99be8']];
const SPOTS = [['第一净水厂', 86, '运行', 'lo'], ['北郊污水处理厂', 82, '运行', 'lo'], ['南郊污水处理厂', 74, '运行', 'mid'], ['万宝门站', 68, '运行', 'lo'], ['人民大街加压站', 91, '高负荷', 'hi'], ['东郊雨水泵站', 58, '运行', 'lo']];
const ENV = [['供水压力', '0.36', 'MPa'], ['污水液位', '62', '%'], ['燃气压力', '0.28', 'MPa'], ['雨水充满度', '34', '%'], ['甲烷浓度', '2', '%LEL'], ['管网在线率', '98.6', '%']];
const TRAFFIC = [['今日供水', '18.6', '万m³'], ['今日污水', '14.2', '万m³'], ['燃气日供', '31.2', '万Nm³'], ['雨水调蓄', '68', '%'], ['泵站运行', '36', '座'], ['在线监测点', '1,286', '个']];
const TWIN_MSGS = [
  '人民大街加压站 出水压力 0.36 MPa，运行平稳',
  '北郊污水处理厂 出水 COD 28 mg/L，达标排放',
  'WS-0332 人民大街污水管 树根侵入 3 级，已生成工单',
  '万宝门站 瞬时流量 1,280 Nm³/h，储量 68%',
  'YS 同志街雨水管 沉积淤积 31%，汛前清疏',
  'RQ 解放大路中压管 防腐层局部破损，巡检中',
  '第一净水厂 负荷率 86%，供水管网压力正常',
  '管网在线监测点 1,286 个，在线率 98.6%',
];

export class Dashboard {
  constructor(cb) {
    this.cb = cb || {};
    this.active = false; this.t = 0; this.anim = 0; this.feedTimer = 0; this.feedIdx = 0;
    this.mini = new MiniCCTV(document.getElementById('miniCctv'));
    this.pipeData = window.PIPE_DATA;
    this.findSeg = (sys, road, st) => this.pipeData.segments.find(s => s.sys === sys && s.road === road && (!st || s.status === st)) || this.pipeData.segments.find(s => s.sys === sys && s.road === road) || this.pipeData.segments[0];
    this.alerts = [
      { st: 'warn', title: '人民大街污水管段树根侵入', sub: 'WS-0332 · DN800 · 风险 86', seg: this.findSeg('WS', '人民大街', 'warning') },
      { st: 'warn', title: '同志街雨水管沉积淤积 31%', sub: 'YS 管段 · 建议汛前清疏', seg: this.findSeg('YS', '同志街', 'warning') },
      { st: 'mid', title: '解放大路燃气管道防腐层破损', sub: 'RQ 管段 · 中压 A · 已派单', seg: this.findSeg('RQ', '解放大路', 'attention') },
      { st: 'mid', title: '自由大路供水管压力波动', sub: 'JS 管段 · 波动 ±0.04 MPa', seg: this.findSeg('JS', '自由大路', 'attention') },
      { st: 'ok', title: '北郊污水处理厂运行正常', sub: '处理负荷 86% · 出水达标', fac: '北郊污水处理厂' },
    ];
    this.buildStatic();
    this.bind();
  }
  buildStatic() {
    document.getElementById('hotList').innerHTML = HOT.map(([n, v, t]) => `<div class="bar-row"><span>${n}</span><i><u style="width:${v}%"></u></i><b>${v}</b></div>`).join('');
    document.getElementById('spotList').innerHTML = SPOTS.map(([n, num, tag, cls]) => `<div class="spot-row" data-spot="${n}"><span class="sr-name">${n}</span><span class="sr-tag ${cls}">${tag}</span><span class="sr-num">${fmtNum(num)}%</span></div>`).join('');
    document.getElementById('envGrid').innerHTML = ENV.map(([k, v, u]) => `<div><span>${k}</span><b>${v}<em>${u}</em></b></div>`).join('');
    document.getElementById('trafficGrid').innerHTML = TRAFFIC.map(([k, v, u]) => `<div><span>${k}</span><b>${v}<em>${u}</em></b></div>`).join('');
    document.getElementById('alertList').innerHTML = this.alerts.map((a, i) => `<div class="alert-row ${a.st}" data-alert="${i}"><i></i><div class="ar-main"><b>${a.title}</b><span>${a.sub}</span></div><em>${['刚刚', '3 分钟前', '12 分钟前', '26 分钟前', '实时'][i]}</em></div>`).join('');
    document.getElementById('alertCount').textContent = this.alerts.length + ' 条';
    const legend = document.getElementById('ageLegend');
    legend.innerHTML = AGE.map(([n, v, c]) => `<div class="dl-row"><i style="background:${c}"></i><span>${n}</span><b>${v}%</b></div>`).join('');
    this.drawDonut();
  }
  bind() {
    document.getElementById('alertList').addEventListener('click', e => {
      const row = e.target.closest('[data-alert]'); if (!row) return; const a = this.alerts[+row.dataset.alert];
      if (a.seg) this.cb.onPipe && this.cb.onPipe(a.seg); else if (a.fac) this.cb.onFacilityName && this.cb.onFacilityName(a.fac);
    });
    document.getElementById('spotList').addEventListener('click', e => {
      const row = e.target.closest('[data-spot]'); if (!row) return; this.cb.onSpot && this.cb.onSpot(row.dataset.spot);
    });
    document.getElementById('openCctv').addEventListener('click', () => { const seg = this.pipeData.segments.find(s => s.id === this.pipeData.demoId) || this.pipeData.segments[0]; this.cb.onCctv && this.cb.onCctv(seg); });
  }
  drawDonut() {
    const c = document.getElementById('ageDonut'), g = c.getContext('2d'), W = c.width, H = c.height, cx = W / 2, cy = H / 2, R = W * 0.42, r = W * 0.29;
    g.clearRect(0, 0, W, H); let a0 = -Math.PI / 2;
    for (const [n, v, col] of AGE) {
      const a1 = a0 + v / 100 * Math.PI * 2; g.beginPath(); g.arc(cx, cy, R, a0 + 0.02, a1 - 0.02); g.arc(cx, cy, r, a1 - 0.02, a0 + 0.02, true); g.closePath(); g.fillStyle = col; g.fill(); a0 = a1;
    }
    g.fillStyle = '#f2f6fa'; g.font = '700 30px "Bahnschrift", sans-serif'; g.textAlign = 'center'; g.fillText('31%', cx, cy + 3);
    g.fillStyle = '#9eabb9'; g.font = '12px "Microsoft YaHei", sans-serif'; g.fillText('PE / 塑料', cx, cy + 22);
    g.textAlign = 'left';
  }
  start() {
    if (this.active) return; this.active = true; this.anim = 0;
    this.mini.active = true; this.t = 0; this.feedTimer = 0;
    document.getElementById('twinFeed').innerHTML = '';
    for (let i = 0; i < 4; i++) this.pushFeed(TWIN_MSGS[i], true);
    this.feedIdx = 4;
    this.animateNumbers();
    this.drawChart();
  }
  stop() { this.active = false; this.mini.active = false; }
  pushFeed(text, silent) {
    const el = document.getElementById('twinFeed'); if (!el) return;
    const now = new Date(); const d = document.createElement('div'); d.className = 'tf-row';
    d.innerHTML = `<time>${pad2(now.getHours())}:${pad2(now.getMinutes())}:${pad2(now.getSeconds())}</time><span>${text}</span>`;
    el.prepend(d); while (el.children.length > 5) el.lastChild.remove();
  }
  animateNumbers() {
    const start = performance.now(), dur = 1500;
    const pop = 15192.6, load = 92.4, water = 186.5, gas = 312.6, sew = 142.8, online = 98.6;
    const step = (ts) => {
      if (!this.active) return; const k = clamp((ts - start) / dur, 0, 1), e = 1 - Math.pow(1 - k, 3);
      document.getElementById('kpiPop').textContent = (pop * e).toLocaleString('zh-CN', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
      document.getElementById('kpiLoad').textContent = Math.round(load * e) + '%';
      document.getElementById('kpiLoadBar').style.width = (load * e) + '%';
      document.getElementById('kpiWater').textContent = (water * e).toFixed(1);
      document.getElementById('kpiGas').textContent = (gas * e).toFixed(1);
      document.getElementById('kpiSewage').textContent = (sew * e).toFixed(1);
      document.getElementById('kpiOnline').textContent = (online * e).toFixed(1);
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  drawChart() {
    const c = document.getElementById('loadChart'); if (!c) return; const g = c.getContext('2d'), W = c.width, H = c.height;
    g.clearRect(0, 0, W, H);
    const padL = 26, padR = 8, padT = 8, padB = 20, w = W - padL - padR, h = H - padT - padB;
    g.strokeStyle = 'rgba(255,255,255,.08)'; g.lineWidth = 1; g.font = '10px "Bahnschrift", sans-serif'; g.fillStyle = 'rgba(158,171,185,.8)';
    for (let i = 0; i <= 4; i++) { const y = padT + h * i / 4; g.beginPath(); g.moveTo(padL, y); g.lineTo(W - padR, y); g.stroke(); g.fillText((100 - i * 25) + '', 2, y + 3); }
    for (const [i, lab] of ['00:00', '06:00', '12:00', '18:00', '24:00'].entries()) { const x = padL + w * i / 4; g.fillText(lab, Math.min(W - 34, Math.max(padL - 8, x - 12)), H - 4); }
    const mk = (fn) => { const pts = []; for (let i = 0; i <= 48; i++) { const x = i / 48; pts.push([padL + w * x, padT + h * (1 - fn(x))]); } return pts; };
    const line = (pts, color, width, dash) => { g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.strokeStyle = color; g.lineWidth = width; g.setLineDash(dash || []); g.stroke(); g.setLineDash([]); };
    const warn = mk(x => 0.82 + 0.02 * Math.sin(x * 20)); line(warn, 'rgba(255,95,95,.75)', 1, [4, 4]);
    const yest = mk(x => 0.34 + 0.26 * Math.sin((x - 0.2) * Math.PI) + 0.10 * Math.sin(x * Math.PI * 2.2)); line(yest, 'rgba(255,255,255,.32)', 1.4, [3, 3]);
    const pred = mk(x => 0.38 + 0.32 * Math.sin((x - 0.18) * Math.PI) + 0.12 * Math.exp(-Math.pow((x - 0.74) / 0.08, 2))); line(pred, 'rgba(95,212,230,.85)', 1.6, [6, 4]);
    const today = mk(x => 0.33 + 0.30 * Math.sin((x - 0.19) * Math.PI) + 0.10 * Math.exp(-Math.pow((x - 0.72) / 0.07, 2)) - 0.03 * Math.cos(x * 28)); line(today, '#f2c14e', 2.2);
    // 当前时点
    const hcur = new Date().getHours() / 24, px = padL + w * hcur; g.strokeStyle = 'rgba(242,193,78,.35)'; g.setLineDash([2, 3]); g.beginPath(); g.moveTo(px, padT); g.lineTo(px, padT + h); g.stroke(); g.setLineDash([]);
    g.fillStyle = '#f2c14e'; g.beginPath(); g.arc(px, padT + h * (1 - (0.33 + 0.30 * Math.sin((hcur - 0.19) * Math.PI) + 0.10 * Math.exp(-Math.pow((hcur - 0.72) / 0.07, 2)))), 3.5, 0, 7); g.fill();
  }
  update(dt) {
    if (!this.active) return; this.t += dt; this.feedTimer += dt;
    this.mini.update(dt);
    if (this.feedTimer > 2.4) { this.feedTimer = 0; this.pushFeed(TWIN_MSGS[this.feedIdx % TWIN_MSGS.length]); this.feedIdx++; }
    // 动态微调
    if (Math.floor(this.t) !== Math.floor(this.t - dt)) {
      const tr = 1286 + Math.round(12 * Math.sin(this.t * 0.7)); const el = document.getElementById('trafficNow'); if (el) el.textContent = fmtNum(tr) + ' 个监测点在线';
    }
  }
}
