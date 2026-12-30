import * as THREE from 'three';
import { CITY, META, terrainY, fmtHM, fmtNum, pad2, clamp, solarPosition, sunTimes, nextFrame, worldToLonLat, lonLatToWorld, DEG } from './core.js';
import { CityWorld } from './city3d.js';
import { createLandmarkKit, buildLandmarkModel } from './landmarks.js';
import { LabelLayer, Minimap } from './labels.js';
import { SolarAnalyzer } from './solar.js';
import { WalkController } from './walk.js';
import { PipeLayer } from './pipes.js';
import { PipeView } from './pipeview.js';
import { Dashboard } from './dashboard.js';
import { TOPIC_CFG, renderTopic, updateProfile } from './topics.js';
import { DrainageDetail } from './draindetail.js';

const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const LANDMARKS = window.LANDMARKS, PIPE_DATA = window.PIPE_DATA;
const SYS_NAME = { JS: '供水', WS: '污水', YS: '雨水', RQ: '燃气' };
const SYS_COLOR = { JS: '#3fa9ff', WS: '#d08a55', YS: '#2ec4b6', RQ: '#ffcc33' };
const SYS_ICON = { JS: '供水管网', WS: '排水·污水', YS: '排水·雨水', RQ: '燃气管网' };
const STATUS_TXT = { normal: '运行正常', attention: '关注', warning: '预警' };
const WEATHER_TXT = { clear: '晴', rain: '小雨', fog: '雾', snow: '中雪' };
const BIZ_CFG = {
  JS: {
    title: '供水管网漏损精准化治理', tag: '供水业务 · 二级页面', color: SYS_COLOR.JS, sub: 'DMA 分区计量 · 夜间最小流量分析 · 压力调控 · 漏损闭环',
    kpis: [['规划里程', PIPE_DATA.stats.JS.planKm, 'km'], ['漏损率', '8.6', '%'], ['DMA 分区', '1,286', '个'], ['夜间最小流量', '3,240', 'm³/h']],
    barsTitle: 'DMA 分区漏损率排行', bars: [['南关 · 人民大街 DMA', 88, '14.2%'], ['朝阳 · 红旗街 DMA', 78, '12.6%'], ['宽城 · 站前 DMA', 73, '11.8%'], ['绿园 · 春城 DMA', 58, '9.4%'], ['二道 · 东盛 DMA', 50, '8.1%']],
    checkTitle: '重点漏损 / 爆管风险管段', facTitle: '重点供水场站',
    focus: ['DMA 分区计量：1,286 个独立计量区，夜间最小流量在线分析，异常分区自动派单。', '压力调控：31 座区域加压站恒压供水，降低管网背景漏损与爆管风险。', '听漏与修复：重点路段声学听漏 + 夜间巡检，修复工单闭环归档。'],
  },
  RQ: {
    title: '燃气安全监测智慧化', tag: '燃气业务 · 二级页面', color: SYS_COLOR.RQ, sub: '高压环线 · 门站与调压站 · 甲烷在线监测 · 第三方施工防护',
    kpis: [['高压环线', '98.6', 'km'], ['门站', '11', '座'], ['高压调压站', '9', '座'], ['在线监测点', '420', '个']],
    barsTitle: '重点燃气管道运行负荷', bars: [['解放大路中压干管', 68, '68%'], ['人民大街中压干管', 62, '62%'], ['北环高压环线 DN800', 56, '56%'], ['万宝门站出站压力', 68, '0.68 MPa'], ['东环调压站负荷', 54, '54%']],
    checkTitle: '重点燃气风险管段', facTitle: '门站与调压站',
    focus: ['高压环线：DN800 绕城高压环线约 98.6 km，双环供气、互联互通。', '泄漏监测：重点路段部署甲烷激光 / 可燃气体监测，联动阀井与调压站。', '施工防护：第三方施工区域管线交底、旁站监护与智能井盖位移告警。'],
  },
  WS: {
    title: '污水治理提质增效', tag: '污水业务 · 二级页面', color: SYS_COLOR.WS, sub: '厂网一体 · 泵站联调 · 溢流管控 · 管网清疏修复',
    kpis: [['污水管网', PIPE_DATA.stats.WS.planKm, 'km'], ['污水处理厂', '34', '座'], ['污水泵站', '37', '座'], ['溢流风险点', '12', '处']],
    barsTitle: '污水厂与干管运行负荷', bars: [['北郊污水处理厂', 82, '82%'], ['南郊污水处理厂', 74, '74%'], ['人民大街污水干管', 76, '76%'], ['站前污水泵站液位', 68, '68%'], ['东盛污水泵站液位', 61, '61%']],
    checkTitle: '重点污水管段（含可巡检段）', facTitle: '污水处理厂与泵站',
    focus: ['厂网一体：34 座污水处理厂与 37 座污水泵站联调联控，削峰填谷。', '溢流管控：重点排口液位、流量在线监测，雨季前预降液位。', '清疏修复：CCTV / QV 体检建档，树根侵入、结垢与接口渗漏分类修复。'],
  },
  YS: {
    title: '排水防涝治理', tag: '排水业务 · 二级页面', color: SYS_COLOR.YS, sub: '雨水管网 · 下凹桥泵站 · 积水点治理 · 汛前清疏',
    kpis: [['雨水管网', PIPE_DATA.stats.YS.planKm, 'km'], ['雨水泵站', '29', '座'], ['下凹桥泵站', '25', '座'], ['易涝积水点', '18', '处']],
    barsTitle: '重点雨水管段与泵站负荷', bars: [['人民大街雨水干管', 78, '78%'], ['同志街雨水管', 64, '64%'], ['解放大路雨水管', 58, '58%'], ['站前下凹桥泵站', 72, '72%'], ['东郊雨水泵站', 58, '58%']],
    checkTitle: '重点雨水管段', facTitle: '雨水泵站与调蓄设施',
    focus: ['汛前清疏：淤积超过 30% 的管段优先清疏，沉积与树根侵入纳入工单。', '下凹桥区：25 座下凹桥泵站双电源、液位联控与积水警戒线管理。', '积水点治理：18 处易涝积水点“一点一策”，联动气象与实时液位。'],
  },
};

const state = { view: 'atlas', topic: null, hour: 13.5, weather: 'clear', clay: false, pipes: false, solar: false, walk: false, demo: false, selectedLm: null, selectedSeg: null, measure: false, panel: null };
const baseDate = new Date();
const dateAt = (h) => new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate(), Math.floor(h), Math.round((h - Math.floor(h)) * 60));
const layers = { buildings: true, roads: true, water: true, green: true, rail: true, trees: true, labels: true, JS: true, WS: true, YS: true, RQ: true, manholes: true, facilities: true, flow: true };

const canvas = $('#scene');
const world = new CityWorld(canvas);
let kit, labelLayer, minimap, pipeLayer, pipeView, solar, walk, dashboard, drainDetail;
let selRing, selBeam, selGroup, measureGroup, measureLine, measureMarkers = [], measurePts = [];
let demoTimer = 0, demoToken = 0, toastTimer = 0, mmClock = 0;
const lmGroups = new Map();
const dom = {};

function toast(msg, ms = 2400) { const el = $('#toast'); el.textContent = msg; el.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('on'), ms); }
function currentAz() { return Math.atan2(world.camera.position.x - world.controls.target.x, world.camera.position.z - world.controls.target.z); }

/* =========================================================
   启动
   ========================================================= */
async function boot() {
  const setLd = (txt, p) => { $('#ldText').textContent = txt; $('#ldBar').style.width = p + '%'; };
  try {
    setLd('加载 OSM 建筑、路网与实测高程…', 8); await nextFrame();
    world.buildTerrain();
    setLd(`生成 ${fmtNum(CITY.stats.buildings)} 栋建筑体块与幕墙材质…`, 22); await nextFrame();
    world.buildBuildings();
    setLd('铺设真实路网、水系与绿地…', 40); await nextFrame();
    world.buildRoads(); world.buildWater(); world.buildGreen(); world.buildRail();
    setLd('种植行道树、生成城市车流…', 52); await nextFrame();
    world.buildTrees(); world.buildCars();
    setLd('拼装 27 组长春地标精模…', 64); await nextFrame();
    kit = createLandmarkKit();
    labelLayer = new LabelLayer($('#labels'), world);
    LANDMARKS.forEach(lm => {
      const g = buildLandmarkModel(kit, lm); g.position.set(lm.x, terrainY(lm.x, lm.z), lm.z); world.scene.add(g); lmGroups.set(lm.id, g);
      const el = document.createElement('button'); el.className = 'poi'; el.innerHTML = `<span class="no">${pad2(lm.no)}</span><span class="nm">${lm.short}</span>`;
      el.addEventListener('click', e => { e.stopPropagation(); selectLandmark(lm, true); });
      lm._label = labelLayer.add({ x: lm.x, y: terrainY(lm.x, lm.z) + lm.height * 0.86 + 22, z: lm.z, el, group: 'landmark', maxDist: 15000, scaleByDist: true });
      if (lm.radius > 0) { lm._beamY = terrainY(lm.x, lm.z) + lm.height * 0.5 + 10; }
    });
    setLd('生成地下管网、检查井与场站…', 78); await nextFrame();
    minimap = new Minimap($('#minimap'), world, (x, z) => { if (state.walk || state.demo) return; world.flyTo({ x, y: terrainY(x, z) + 10, z, dist: clamp(world.camera.position.distanceTo(world.controls.target) * 0.72, 600, 9000), pitch: 0.6, az: currentAz(), duration: 0.9 }); });
    minimap.landmarks = LANDMARKS;
    pipeLayer = new PipeLayer(world, labelLayer, { onSelect: seg => selectPipe(seg, true), onHover: showHover, onHoverMove: moveHover, onFacility: showFacility });
    pipeView = new PipeView($('#pipeView'), () => {});
    drainDetail = new DrainageDetail(world);
    solar = new SolarAnalyzer(world);
    walk = new WalkController(world, canvas, updateWalkHud);
    dashboard = new Dashboard({
      onPipe: seg => { setView('atlas'); setPipes(true, false, false); selectPipe(seg, true); },
      onSpot: name => { const f = PIPE_DATA.facilities.find(x => x.name.includes(name) || name.includes(x.name.slice(0, 4))); if (f) focusFacility(f); else { const lm = LANDMARKS.find(l => l.name.includes(name) || l.short.includes(name) || l.zone.includes(name)); if (lm) selectLandmark(lm, true); } },
      onCctv: seg => { setView('atlas'); setPipes(true, false, false); selectPipe(seg, false); openPipeView(seg, 'cctv'); },
      onFacilityName: name => { const f = PIPE_DATA.facilities.find(x => x.name === name); if (f) focusFacility(f); },
    });
    initSelection(); initMeasure(); initUI(); initChat();
    setLd('渲染首帧并校准镜头…', 94); await nextFrame();
    setTimeHour(13.5); setWeather('clear', true); selectLandmark(LANDMARKS[0], false); setView('pipes', true);
    animate();
    window.__TWIN__ = { world, state, selectLandmark, selectPipe, setPipes, setView, togglePipeLayer, renderPipeOverview, pipeHome, pipeView, solar, pipeLayer, drainDetail, openTopic, closeTopic, LANDMARKS, PIPE_DATA };
    await nextFrame();
    setLd('长春地下管网数字孪生已就绪', 100);
    setTimeout(() => { $('#loader').classList.add('done'); document.body.classList.remove('loading'); }, 380);
  } catch (err) {
    console.error(err);
    $('#ldText').textContent = '加载出错：' + (err && err.message ? err.message : err);
    $('#ldText').style.color = '#ff9a9a';
  }
}

function initSelection() {
  selGroup = new THREE.Group(); selGroup.visible = false; world.scene.add(selGroup);
  selRing = new THREE.Mesh(new THREE.RingGeometry(16, 23, 56), new THREE.MeshBasicMaterial({ color: 0xf2c14e, transparent: true, opacity: 0.78, side: THREE.DoubleSide, depthTest: false, toneMapped: false }));
  selRing.rotation.x = -Math.PI / 2; selRing.renderOrder = 9; selGroup.add(selRing);
  selBeam = new THREE.Mesh(new THREE.CylinderGeometry(4, 11, 150, 20, 1, true), new THREE.MeshBasicMaterial({ color: 0xf2c14e, transparent: true, opacity: 0.085, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
  selBeam.position.y = 75; selBeam.renderOrder = 8; selGroup.add(selBeam);
}

/* =========================================================
   时间 / 天气 / 视图
   ========================================================= */
function setTimeHour(h, silent) {
  state.hour = h;
  const info = world.setTime(dateAt(h));
  $('#clock').textContent = fmtHM(h); $('#sunAlt').textContent = `☀ ${info.altDeg.toFixed(0)}°`; $('#timeSlider').value = String(h);
  $$('#dayNight button').forEach(b => b.classList.toggle('on', Math.abs(+b.dataset.t - h) < 0.25));
  if (state.solar) { world.wallMat.emissiveIntensity = 0; world.glassMat.emissiveIntensity = 0; solar.applyColors(); }
}
function setWeather(w, silent) {
  state.weather = w; world.setWeather(w); kit.setSnow(w === 'snow'); setTimeHour(state.hour, true);
  $$('#weatherSeg button').forEach(b => b.classList.toggle('on', b.dataset.w === w));
  if (!silent) toast(`天气已切换为：${WEATHER_TXT[w]}`);
}
function setView(v, noFly = false) {
  if (state.topic) hideTopicUI(true);
  state.view = v; document.body.classList.toggle('ops-view', v === 'ops'); document.body.classList.toggle('atlas-view', v === 'atlas');
  $$('#modeNav button').forEach(b => b.classList.toggle('on', b.dataset.view === v));
  if (v === 'ops') { exitWalk(); closePop(); closePanels(); closeChat(); if (state.pipes) setPipes(false); if (state.solar) exitSolar(); if (state.clay) toggleClay(false); dashboard.start(); home(true); return; }
  dashboard.stop();
  if (v === 'pipes') {
    if (state.walk) exitWalk(); if (state.solar) exitSolar(); if (state.clay) toggleClay(false); closePop(); closeChat();
    setPipes(true, false, false); renderPipeOverview(); openPanel('pipe');
    if (noFly) pipeHome(false); else pipeHome(true);
  } else if (v === 'atlas') {
    if (state.pipes) setPipes(false);
  }
}
function pipeHome(fly = true) {
  const o = { x: -1900, y: 8, z: -2800, dist: 3600, pitch: 0.84, az: 0.55, duration: 1.5 };
  if (!fly) { world.cancelFly(); const h = o.dist * Math.cos(o.pitch); world.controls.target.set(o.x, o.y, o.z); world.camera.position.set(o.x + Math.sin(o.az) * h, o.y + Math.sin(o.pitch) * o.dist, o.z + Math.cos(o.az) * h); world.controls.update(); }
  else world.flyTo(o);
}
function home(fly = true) {
  const o = { x: -1900, y: 8, z: -2700, dist: 5000, pitch: 0.43, az: 0.58, duration: 1.8 };
  if (!fly) { world.cancelFly(); const h = o.dist * Math.cos(o.pitch); world.controls.target.set(o.x, o.y, o.z); world.camera.position.set(o.x + Math.sin(o.az) * h, o.y + Math.sin(o.pitch) * o.dist, o.z + Math.cos(o.az) * h); world.controls.update(); }
  else world.flyTo(o);
}

/* =========================================================
   地标导览
   ========================================================= */
function selectLandmark(lm, fly = true) {
  if (state.view !== 'atlas') setView('atlas');
  if (state.walk) exitWalk(); if (state.pipes) setPipes(false); if (state.solar) exitSolar();
  state.selectedLm = lm;
  const gy = terrainY(lm.x, lm.z);
  selGroup.position.set(lm.x, gy + 1.2, lm.z); selGroup.visible = true;
  selBeam.scale.set(lm.radius > 0 ? 1.2 : 0.7, 1, lm.radius > 0 ? 1.2 : 0.7);
  LANDMARKS.forEach(l => l._label && l._label.el.classList.toggle('on', l === lm));
  minimap.active = lm.id;
  $('#asZone').textContent = lm.zone; $('#asCount').textContent = `${pad2(lm.no)} / 27`; $('#asName').textContent = lm.name; $('#asDesc').textContent = lm.desc;
  $('#asTags').innerHTML = lm.tags.map(t => `<span>${t}</span>`).join('');
  $$('.stop').forEach(el => el.classList.toggle('on', el.dataset.id === lm.id));
  const cur = document.querySelector(`.stop[data-id="${lm.id}"]`); if (cur) cur.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
  if (state.panel === 'detail') renderDetail(lm);
  if (fly) {
    const dist = Math.max(250, lm.height * 3.25 + 165);
    world.flyTo({ x: lm.x, y: gy + lm.height * 0.44, z: lm.z, dist, pitch: lm.height > 100 ? 0.2 : 0.3, az: 0.5 + (lm.no % 4) * 0.14, duration: 1.5 });
  }
}
function renderStops() {
  $('#stopsScroll').innerHTML = LANDMARKS.map(lm => `<button class="stop" data-id="${lm.id}"><img src="${lm.thumb}" alt="${lm.short}" loading="lazy"><span class="sn">${pad2(lm.no)}</span><span class="st">${lm.short}</span></button>`).join('');
  $('#stopsScroll').addEventListener('click', e => { const b = e.target.closest('.stop'); if (!b) return; const lm = LANDMARKS.find(l => l.id === b.dataset.id); if (lm) selectLandmark(lm, true); });
  $('#stopPrev').addEventListener('click', () => { const i = LANDMARKS.indexOf(state.selectedLm); selectLandmark(LANDMARKS[(i + 26) % 27], true); });
  $('#stopNext').addEventListener('click', () => { const i = LANDMARKS.indexOf(state.selectedLm); selectLandmark(LANDMARKS[(i + 1) % 27], true); });
}
function openPanel(which) {
  closePop(); closeChat();
  state.panel = which; $('#detailPanel').classList.toggle('on', which === 'detail'); $('#pipePanel').classList.toggle('on', which === 'pipe');
  document.body.classList.toggle('panel-open', !!which);
}
function closePanels() { state.panel = null; state.biz = null; $('#detailPanel').classList.remove('on'); $('#pipePanel').classList.remove('on'); $('#bizPanel').classList.remove('on'); document.body.classList.remove('panel-open', 'biz-open'); }
function renderDetail(lm) {
  const p = $('#detailPanel');
  p.innerHTML = `
    <div class="p-hero"><img src="${lm.thumb}" alt="${lm.name}"><span class="p-no">${pad2(lm.no)} / 27 · ${lm.zone}</span><button class="p-close" title="关闭"><svg class="ico"><use href="#i-close"/></svg></button>
      <div class="p-head"><div class="pk">${lm.tags.slice(0, 2).join(' · ')}</div><h2>${lm.name}</h2></div></div>
    <div class="p-body">
      <div class="p-tags">${lm.tags.map(t => `<span>${t}</span>`).join('')}</div>
      <p class="p-desc">${lm.desc}</p>
      <div class="fact-grid">${lm.facts.map(([k, v]) => `<div class="fact"><label>${k}</label><b>${v}</b></div>`).join('')}</div>
      <div class="p-actions">
        <button class="btn-gold" data-act="focus">飞到最近视角</button>
        <button class="btn-ghost" data-act="pipes">查看周边管网</button>
        <button class="btn-ghost" data-act="orbit">环绕观察</button>
      </div>
      <div class="p-sec"><h4>资料与数据来源</h4><div class="src">${lm.sources.map(([t, u]) => `<a href="${u}" target="_blank" rel="noopener">${t} ↗</a>`).join('')}</div></div>
      <p class="p-note">地标按公开地图足迹、登记高度与照片资料进行程序化重建；外观细节与部分高度为估算，用于演示展示，不作为测绘依据。</p>
    </div>`;
  p.querySelector('.p-close').addEventListener('click', closePanels);
  p.querySelectorAll('[data-act]').forEach(b => b.addEventListener('click', () => {
    const a = b.dataset.act;
    if (a === 'focus') selectLandmark(lm, true);
    if (a === 'orbit') orbitLandmark(lm);
    if (a === 'pipes') pipesNearLandmark(lm);
  }));
}
function orbitLandmark(lm) {
  const gy = terrainY(lm.x, lm.z); const dist = Math.max(260, lm.height * 3.2 + 180);
  world.flyTo({ x: lm.x, y: gy + lm.height * 0.44, z: lm.z, dist, pitch: lm.height > 100 ? 0.18 : 0.26, az: currentAz() + 0.9, duration: 2.2 });
  toast('环绕观察：拖动鼠标可自由旋转视角');
}
function pipesNearLandmark(lm) {
  let best = null, bd = 1e18;
  for (const s of PIPE_DATA.segments) { const mx = (s.p[0] + s.p[s.p.length - 2]) / 2, mz = (s.p[1] + s.p[s.p.length - 1]) / 2; const d = Math.hypot(mx - lm.x, mz - lm.z); if (d < bd) { bd = d; best = s; } }
  closePanels(); setPipes(true, false, false); selectPipe(best, true);
  if (bd > 1500) toast(`${lm.short} 位于管网覆盖范围外，已定位至最近主干管段 ${best.id}（${best.road}）`, 3200);
}

/* =========================================================
   图例
   ========================================================= */
function showLegend(html) { const el = $('#legend'); el.innerHTML = html; el.classList.add('on'); }
function hideLegend() { $('#legend').classList.remove('on'); }
function pipeLegend() { hideLegend(); }
function renderPipeLayers() {
  const el = $('#pipeLayers'); if (!el) return;
  const rows = ['JS', 'WS', 'YS', 'RQ'].map(k => {
    const st = PIPE_DATA.stats[k], list = PIPE_DATA.segments.filter(s => s.sys === k), warn = list.filter(s => s.status === 'warning').length;
    const dns = list.map(s => s.dn), dps = list.map(s => s.depth), mats = [...new Set(list.map(s => s.material))];
    return `<div class="pl-row ${layers[k] ? 'on' : ''}" data-pl="${k}" title="${mats.join(' / ')}"><i class="pl-dot" style="background:${SYS_COLOR[k]}"></i><div class="pl-main"><b>${SYS_ICON[k]}</b><span>DN${Math.min(...dns)}–${Math.max(...dns)} · 埋深${Math.min(...dps).toFixed(1)}–${Math.max(...dps).toFixed(1)}m · ${list.length}段 · ${mats.length}种管材</span></div><span class="sw"></span></div>`;
  }).join('');
  const aux = [['manholes', '检查井 / 阀门井', `${fmtNum(PIPE_DATA.manholes.length)} 座`, '#cfd8e3'], ['facilities', '场站设施', `${PIPE_DATA.facilities.length} 处`, '#f2c14e'], ['flow', '流向动画', '沿管线流动', '#fff3c4']].map(([k, n, s, c]) => `<div class="pl-row pl-aux ${layers[k] ? 'on' : ''}" data-pl="${k}"><i class="pl-dot" style="background:${c}"></i><div class="pl-main"><b>${n}</b><span>${s}</span></div><span class="sw"></span></div>`).join('');
  const w = PIPE_DATA.segments.filter(s => s.status === 'warning').length, a = PIPE_DATA.segments.filter(s => s.status === 'attention').length;
  el.innerHTML = `<div class="pl-head"><b>管网图层</b><em>点击开关</em></div>${rows}<div class="pl-sub">辅助图层</div>${aux}<div class="pl-foot"><span><i style="background:#ff4d4f"></i>预警 ${w}</span><span><i style="background:#ffa726"></i>关注 ${a}</span><span>共 ${fmtNum(PIPE_DATA.segments.length)} 段</span></div>`;
  el.querySelectorAll('[data-pl]').forEach(r => r.addEventListener('click', () => togglePipeLayer(r.dataset.pl)));
}
function syncPipeLayers() { $$('#pipeLayers [data-pl]').forEach(r => r.classList.toggle('on', !!layers[r.dataset.pl])); }
function togglePipeLayer(kind) {
  if (['JS', 'WS', 'YS', 'RQ'].includes(kind)) { layers[kind] = !layers[kind]; pipeLayer.setSysVisible(kind, layers[kind]); }
  else if (kind === 'manholes') { layers.manholes = !layers.manholes; pipeLayer.setManholesVisible(layers.manholes); }
  else if (kind === 'facilities') { layers.facilities = !layers.facilities; pipeLayer.setFacilitiesVisible(layers.facilities); }
  else if (kind === 'flow') { layers.flow = !layers.flow; pipeLayer.setFlowVisible(layers.flow); }
  syncPipeLayers();
}
function renderPipeOverview() {
  const p = $('#pipePanel'); if (!p) return;
  const cards = ['JS', 'WS', 'YS', 'RQ'].map(k => {
    const st = PIPE_DATA.stats[k], list = PIPE_DATA.segments.filter(s => s.sys === k), warn = list.filter(s => s.status === 'warning').length;
    return `<div class="ov-card" data-biz="${k}" style="--c:${SYS_COLOR[k]}"><div class="ovc-h"><i style="background:${SYS_COLOR[k]}"></i><b>${SYS_ICON[k]}</b><em>${st.planKm} km</em></div><div class="ovc-sub">${st.note}</div><div class="ovc-meta"><span>示意 ${list.length} 段</span><span>预警 ${warn}</span><button class="ovc-btn">进入业务页 →</button></div></div>`;
  }).join('');
  const demo = PIPE_DATA.segments.find(s => s.id === PIPE_DATA.demoId) || PIPE_DATA.segments[0];
  const risks = [demo, ...PIPE_DATA.segments.filter(s => s.status === 'warning' && s.id !== demo.id).sort((a, b) => b.risk - a.risk)].slice(0, 7);
  const riskHtml = risks.map(s => `<div class="ov-risk" data-seg="${s.id}"><i style="background:${SYS_COLOR[s.sys]}"></i><div class="or-main"><b>${s.id} · ${s.road}</b><span>${SYS_ICON[s.sys]} · DN${s.dn} · ${(s.defects || [])[0] || '待检'}</span></div><em>${s.risk}</em></div>`).join('');
  p.innerHTML = `<div class="pp-top pp-overview"><div class="pp-kicker"><i style="background:#f2c14e"></i>城市地下管网专题 · 总览</div><button class="pp-close"><svg class="ico"><use href="#i-close"/></svg></button><h2>长春市地下管网数字孪生</h2><div class="pp-sub">供水 · 污水 · 雨水 · 燃气 ｜ 示意管段 ${fmtNum(PIPE_DATA.segments.length)} 段 · 检查井 ${fmtNum(PIPE_DATA.manholes.length)} 座 · 场站 ${PIPE_DATA.facilities.length} 处</div></div>
    <div class="p-body">
      <div class="p-sec" style="margin-top:0;padding-top:0;border-top:0"><h4>四大管网 · 规划规模（2026—2035）</h4><div class="ov-grid">${cards}</div></div>
      <div class="p-sec"><h4>重点风险管段 · 点击下钻</h4><div class="ov-risks">${riskHtml}</div></div>
      <div class="p-sec"><h4>体检与下钻</h4><p class="pp-note" style="margin:0 0 7px">推荐进入内部巡检段：<b style="color:#f2c14e">${demo.id} · ${demo.road} ${SYS_ICON[demo.sys]} DN${demo.dn}</b>（${demo.material}，埋深 ${demo.depth} m）</p><div class="ov-actions"><button class="btn-gold" data-act="cctv">进入管道内部巡检 · ${demo.id}</button><button class="btn-ghost" data-act="qv">QV 潜望镜</button><button class="btn-ghost" data-act="demo">管网一键演示</button></div></div>
      <p class="pp-note">管网沿真实 OSM 道路走向生成，规模指标与设施名称参考长春市给水、排水、燃气专项规划（2026—2035 年征求意见稿）。左侧“管网图层”可单独开关供水、污水、雨水、燃气、检查井、场站与流向；管段属性与 CCTV/QV 画面为演示数据。</p>
    </div>`;
  p.querySelector('.pp-close').addEventListener('click', closePanels);
  p.querySelectorAll('.ov-risk').forEach(r => r.addEventListener('click', () => { const seg = PIPE_DATA.segments.find(s => s.id === r.dataset.seg); if (seg) selectPipe(seg, true); }));
  p.querySelectorAll('.ov-card').forEach(c => c.addEventListener('click', () => openBiz(c.dataset.biz)));
  p.querySelectorAll('[data-act]').forEach(b => b.addEventListener('click', () => {
    const a = b.dataset.act;
    if (a === 'cctv') { selectPipe(demo, true); openPipeView(demo, 'cctv'); }
    if (a === 'qv') { selectPipe(demo, true); openPipeView(demo, 'qv'); }
    if (a === 'demo') startDemo();
  }));
}
function sunLegend() {
  showLegend(`<div class="lg-title">建筑日照时长（小时）</div><i class="sun-ramp" style="display:block;height:8px;border-radius:4px;margin:4px 0 6px"></i>
    <div class="lg-row" style="justify-content:space-between"><span>0h</span><span>2h</span><span>4h</span><span>6h</span><span>8h</span><span>10h+</span></div>
    <div class="lg-row"><span>按真实太阳轨迹与建筑遮挡计算</span></div>`);
}
function clayLegend() { showLegend(`<div class="lg-title">纯白膜视图</div><div class="lg-row"><i style="background:#f1f2f3"></i><span>建筑与地标统一白模</span></div><div class="lg-row"><span>用于体量、天际线与空间关系推敲</span></div>`); }

/* =========================================================
   管网模式与管段面板
   ========================================================= */
function setPipes(on, fly = true, autoSelect = true) {
  if (on === state.pipes && on) return;
  if (on) {
    if (state.clay) toggleClay(false); if (state.solar) exitSolar(); if (state.walk) exitWalk(); if (state.view === 'ops') { dashboard.stop(); document.body.classList.remove('ops-view'); }
    state.view = 'pipes'; state.pipes = true; document.body.classList.remove('atlas-view', 'ops-view'); document.body.classList.add('pipes-view'); $$('#modeNav button').forEach(b => b.classList.toggle('on', b.dataset.view === 'pipes'));
    pipeLayer.setVisible(true); dockOn('pipes', true); pipeLegend(); renderPipeLayers(); applyLayers();
    if (autoSelect) { const seg = PIPE_DATA.segments.find(s => s.id === PIPE_DATA.demoId) || PIPE_DATA.segments[0]; selectPipe(seg, fly); }
    else if (fly) pipeHome(true);
  } else {
    state.pipes = false; document.body.classList.remove('pipes-view'); pipeLayer.setVisible(false); pipeLayer.select(null); closePanels(); state.selectedSeg = null; dockOn('pipes', false); hideLegend(); labelLayer.groups.facility = false; labelLayer.groups.pipe = false; minimap.setPipes(false);
    if (state.view === 'pipes') { state.view = 'atlas'; document.body.classList.add('atlas-view'); $$('#modeNav button').forEach(b => b.classList.toggle('on', b.dataset.view === 'atlas')); }
    closeHover(); applyLayers(); setTimeHour(state.hour, true); if (state.solar) { sunLegend(); solar.setActive(true); }
  }
}
function bizFacilities(sys) {
  const all = PIPE_DATA.facilities;
  if (sys === 'JS') return all.filter(f => f.type === 'water');
  if (sys === 'RQ') return all.filter(f => f.type === 'gas');
  if (sys === 'YS') return all.filter(f => f.type === 'sewage' && f.name.includes('雨水'));
  const ws = all.filter(f => f.type === 'sewage' && !f.name.includes('雨水'));
  return ws.length ? ws : all.filter(f => f.type === 'sewage');
}
function openBiz(sys) {
  const cfg = BIZ_CFG[sys]; if (!cfg) return;
  if (state.topic) hideTopicUI(true);
  closePanels(); closePop(); closeChat();
  if (!state.pipes) setPipes(true, false, false);
  state.biz = sys;
  for (const s of ['JS', 'WS', 'YS', 'RQ']) { layers[s] = s === sys; pipeLayer.setSysVisible(s, layers[s]); }
  syncPipeLayers();
  renderBiz(sys);
  $('#bizPanel').classList.add('on'); document.body.classList.add('biz-open');
  world.flyTo({ x: -1900, y: 8, z: -2800, dist: sys === 'RQ' ? 4300 : 3300, pitch: 0.8, az: 0.55, duration: 1.3 });
}
function closeBiz(restore = true) {
  $('#bizPanel').classList.remove('on'); document.body.classList.remove('biz-open'); state.biz = null;
  if (restore) {
    for (const s of ['JS', 'WS', 'YS', 'RQ']) { layers[s] = true; pipeLayer.setSysVisible(s, true); }
    syncPipeLayers(); renderPipeOverview(); openPanel('pipe'); pipeHome(true);
  }
}
function renderBiz(sys) {
  const cfg = BIZ_CFG[sys], el = $('#bizPanel');
  const allSegs = PIPE_DATA.segments.filter(s => s.sys === sys);
  const segs = allSegs.slice().sort((a, b) => ((b.status === 'warning') - (a.status === 'warning')) || (b.risk - a.risk)).slice(0, 4);
  const facs = bizFacilities(sys).slice(0, 4);
  const demo = PIPE_DATA.segments.find(s => s.id === PIPE_DATA.demoId);
  const inspectSeg = sys === 'WS' && demo ? demo : (allSegs.find(s => s.status === 'warning') || allSegs.find(s => s.status === 'attention') || allSegs[0]);
  const facsHtml = facs.length ? facs.map(f => `<div class="bz-row" data-fac="${f.id}"><i style="background:${cfg.color}"></i><div class="br-main"><b>${f.name}</b><span>${f.cap} · ${f.note}</span></div><em>${f.status}</em></div>`).join('') : `<div class="bz-measure"><span>本业务场站数据见城市风貌图层中的设施标记。</span></div>`;
  el.style.setProperty('--bc', cfg.color);
  el.innerHTML = `<div class="bz-top"><div class="bz-kicker"><i style="background:${cfg.color}"></i>${cfg.tag}</div><button class="bz-close"><svg class="ico"><use href="#i-close"/></svg></button><h2>${cfg.title}</h2><div class="bz-sub">${cfg.sub}</div></div>
    <div class="bz-body">
      <div class="bz-kpis">${cfg.kpis.map(([k, v, u]) => `<div class="bz-kpi"><span>${k}</span><b>${v}</b><em>${u}</em></div>`).join('')}</div>
      <div class="bz-sec"><h4>${cfg.barsTitle}</h4><div class="bz-bars">${cfg.bars.map(([n, v, t]) => `<div class="bar-row"><span>${n}</span><i><u style="width:${v}%"></u></i><b>${t}</b></div>`).join('')}</div></div>
      <div class="bz-sec"><h4>${cfg.checkTitle} · 点击下钻</h4><div class="bz-list">${segs.map(s => `<div class="bz-row" data-seg="${s.id}"><i style="background:${SYS_COLOR[sys]}"></i><div class="br-main"><b>${s.id} · ${s.road} · DN${s.dn}</b><span>${s.material} · 埋深 ${s.depth} m · ${STATUS_TXT[s.status]} · ${(s.defects || [])[0] || '常规巡检'}</span></div><em>风险 ${s.risk}</em></div>`).join('')}</div></div>
      <div class="bz-sec"><h4>${cfg.facTitle}</h4><div class="bz-list">${facsHtml}</div></div>
      <div class="bz-sec"><h4>业务治理举措</h4><div class="bz-measures">${cfg.focus.map((t, i) => `<div class="bz-measure"><i>${i + 1}</i><span>${t}</span></div>`).join('')}</div></div>
      <p class="bz-note">本页为${SYS_NAME[sys]}管网业务二级页面，指标与业务场景为演示数据；管段、场站与管网空间位置沿真实道路与公开规划资料生成。</p>
    </div>
    <div class="bz-actions"><button class="btn-gold" data-bz="inspect">进入管道内部巡检</button><button class="btn-ghost" data-bz="isolate">仅看${SYS_NAME[sys]}管网</button><button class="btn-ghost" data-bz="back">← 返回管网总览</button></div>`;
  el.querySelector('.bz-close').addEventListener('click', () => closeBiz(true));
  el.querySelectorAll('[data-seg]').forEach(r => r.addEventListener('click', () => { const seg = PIPE_DATA.segments.find(s => s.id === r.dataset.seg); if (seg) selectPipe(seg, true); }));
  el.querySelectorAll('[data-fac]').forEach(r => r.addEventListener('click', () => { const f = PIPE_DATA.facilities.find(x => x.id === r.dataset.fac); if (f) { closeBiz(false); showFacility(f); } }));
  el.querySelectorAll('[data-bz]').forEach(b => b.addEventListener('click', () => {
    const a = b.dataset.bz;
    if (a === 'inspect') { closeBiz(false); selectPipe(inspectSeg, true); openPipeView(inspectSeg, 'cctv'); }
    if (a === 'isolate') { isolatePipe(sys, true); toast(`已单独显示${SYS_NAME[sys]}管网`); }
    if (a === 'back') closeBiz(true);
  }));
}
/* =========================================================
   三大专题：燃气管网泄漏监测 / 供水管网漏损控制 / 排水管网效能诊断
   ========================================================= */
function hideTopicUI(restore = true) {
  document.body.classList.remove('topic-on');
  const tv = $('#topicView'); if (tv) tv.classList.remove('on');
  if (drainDetail) drainDetail.setVisible(false);
  state.topic = null;
  $$('#topicNav button').forEach(b => b.classList.remove('on'));
  if (restore && pipeLayer) {
    for (const s of ['JS', 'WS', 'YS', 'RQ']) { layers[s] = true; pipeLayer.setSysVisible(s, true); }
    layers.manholes = true; layers.facilities = true; layers.flow = true;
    pipeLayer.setManholesVisible(true); pipeLayer.setFacilitiesVisible(true); pipeLayer.setFlowVisible(true);
    syncPipeLayers();
  }
}
function openTopic(key) {
  const cfg = TOPIC_CFG[key]; if (!cfg) return;
  if (state.demo) stopDemo();
  if (state.walk) exitWalk(); if (state.solar) exitSolar(); if (state.clay) toggleClay(false);
  closePop(); closeChat(); closePanels();
  if (!state.pipes) setPipes(true, false, false);
  dashboard.stop();
  document.body.classList.remove('atlas-view', 'ops-view', 'biz-open', 'panel-open');
  document.body.classList.add('pipes-view', 'topic-on');
  state.topic = key; state.view = 'topic'; state.panel = null; state.biz = null;
  $$('#modeNav button').forEach(b => b.classList.remove('on'));
  $$('#topicNav button').forEach(b => b.classList.toggle('on', b.dataset.topic === key));
  for (const s of ['JS', 'WS', 'YS', 'RQ']) { layers[s] = cfg.sys.includes(s); pipeLayer.setSysVisible(s, layers[s]); }
  layers.manholes = key !== 'drain'; layers.facilities = key !== 'drain'; layers.flow = true;
  pipeLayer.setManholesVisible(layers.manholes); pipeLayer.setFacilitiesVisible(layers.facilities); pipeLayer.setFlowVisible(true);
  syncPipeLayers();
  pipeLayer.setVisible(true); pipeLayer.select(null); state.selectedSeg = null;
  renderTopic(key);
  const tv = $('#topicView'); if (tv) tv.classList.add('on');
  if (key === 'drain') {
    const demo = PIPE_DATA.segments.find(s => s.id === PIPE_DATA.demoId) || PIPE_DATA.segments.find(s => s.sys === 'WS');
    for (const k of ['well', 'valve', 'hydrant', 'light', 'box']) drainDetail.setPartVisible(k, true);
    drainDetail.setVisible(true); drainDetail.setSelected(demo); updateProfile(demo);
    const mid = demo._mid || { x: demo.p[0], z: demo.p[1] };
    world.flyTo({ x: mid.x, y: terrainY(mid.x, mid.z) + 5, z: mid.z, dist: 128, pitch: 0.58, az: 0.62, duration: 1.6 });
  } else {
    drainDetail.setVisible(false);
    world.flyTo({ x: -1900, y: 8, z: -2800, dist: key === 'gas' ? 3900 : 3500, pitch: 0.82, az: 0.55, duration: 1.4 });
  }
  toast(`已进入${cfg.title}专题 · 地图切换为${cfg.sys.map(s => SYS_NAME[s]).join(' / ')}管网视图`, 2800);
}
function closeTopic(restore = true) {
  hideTopicUI(restore);
  if (restore) {
    if (pipeLayer) pipeLayer.select(null);
    state.selectedSeg = null;
    setView('pipes');
  }
}
function focusTopicSeg(seg) {
  if (!seg) return;
  if (layers[seg.sys] === false) { layers[seg.sys] = true; pipeLayer.setSysVisible(seg.sys, true); syncPipeLayers(); }
  state.selectedSeg = seg; pipeLayer.select(seg);
  if (state.topic === 'drain') { drainDetail.setSelected(seg); updateProfile(seg); }
  const mid = seg._mid || { x: seg.p[0], z: seg.p[1] };
  const isDrain = state.topic === 'drain';
  world.flyTo({ x: mid.x, y: terrainY(mid.x, mid.z) + (isDrain ? 4 : 2), z: mid.z, dist: isDrain ? 190 : 880, pitch: isDrain ? 0.64 : 0.74, az: currentAz(), duration: 1.15 });
  toast(`${seg.id} · ${seg.road} · DN${seg.dn} · ${seg.material} · 埋深 ${seg.depth} m`, 3000);
}
function inspectTopic() {
  const key = state.topic; if (!key) return;
  const cfg = TOPIC_CFG[key];
  const demo = PIPE_DATA.segments.find(s => s.id === PIPE_DATA.demoId);
  let seg = key === 'drain' ? demo : (state.selectedSeg && cfg.sys.includes(state.selectedSeg.sys) ? state.selectedSeg : null);
  if (!seg) { const list = PIPE_DATA.segments.filter(s => cfg.sys.includes(s.sys)); seg = list.find(s => s.status === 'warning') || list.find(s => s.status === 'attention') || list[0]; }
  if (!seg) return;
  openPipeView(seg, 'cctv');
}
function selectPipe(seg, fly = true, silent = false) {
  if (!seg) return;
  if (!state.pipes) setPipes(true, false, false);
  if (layers[seg.sys] === false) { layers[seg.sys] = true; pipeLayer.setSysVisible(seg.sys, true); syncPipeLayers(); }
  state.selectedSeg = seg; pipeLayer.select(seg); minimap.setPipes(true); closePop(); closeChat(); renderPipePanel(seg); openPanel('pipe');
  if (pipeView.visible) pipeView.setSeg(seg);
  if (fly) world.flyTo({ x: seg._mid.x, y: terrainY(seg._mid.x, seg._mid.z) + 2, z: seg._mid.z, dist: clamp(seg._len * 1.6 + 320, 560, 920), pitch: 0.8, az: currentAz(), duration: 1.1 });
}
function renderPipePanel(seg) {
  const p = $('#pipePanel'); const color = SYS_COLOR[seg.sys];
  const ground = 180 + terrainY(seg._mid.x, seg._mid.z);
  const invert = ground - seg.depth - seg.dn / 2000;
  const joint = seg.sys === 'JS' ? (seg.material.includes('PE') ? '热熔对接' : 'T 型橡胶圈承插') : seg.sys === 'WS' ? '承插式橡胶圈接口' : seg.sys === 'YS' ? '企口式水泥砂浆抹带' : (seg.material.includes('PE') ? '电熔 / 热熔连接' : '3PE 防腐 + 焊接');
  const kv = [['管段编号', seg.id], ['所在道路', seg.road], ['管径', 'DN' + seg.dn + ' mm'], ['管材', seg.material], ['埋深', seg.depth + ' m'], ['管底标高', invert.toFixed(2) + ' m'], ['地面标高', ground.toFixed(2) + ' m'], ['管段长度', seg.len + ' m'], ['接口 / 防腐', joint], ['建设年代', seg.year + ' 年'], ['权属单位', seg.owner]];
  if (seg.sys === 'RQ' || seg.sys === 'JS') kv.push(['运行压力', seg.pressure + ' MPa'], ['瞬时流量', seg.flow + (seg.sys === 'RQ' ? ' Nm³/h' : ' m³/h')], ['介质 / 工况', seg.medium || (seg.sys === 'RQ' ? '天然气（中压）' : '自来水')]);
  else kv.push(['充满度', seg.fill + ' %'], ['瞬时流量', seg.flow + ' m³/h'], ['流速 / 坡度', `${seg.velocity} m/s · ${seg.slope}%`], ['介质 / 流态', seg.medium || '重力流']);
  const isDemo = seg.id === PIPE_DATA.demoId;
  p.innerHTML = `<div class="pp-top"><div class="pp-kicker"><i style="background:${color}"></i>${SYS_ICON[seg.sys]} · ${STATUS_TXT[seg.status]}${isDemo ? ' · 推荐内部巡检段' : ''}</div><button class="pp-close"><svg class="ico"><use href="#i-close"/></svg></button><h2>${seg.road} · DN${seg.dn}</h2><div class="pp-sub">${seg.id} · ${seg.material} · 埋深 ${seg.depth} m · 管底标高 ${invert.toFixed(2)} m · 风险评分 ${seg.risk}/100</div></div>
    <div class="p-body">
      <div class="p-sec" style="margin-top:0;padding-top:0;border-top:0"><h4>管段基础属性</h4><div class="pp-kv">${kv.map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join('')}</div></div>
      <div class="p-sec"><h4>检测结论（${seg.method || 'CCTV'} · ${seg.lastCheck}）</h4><div class="pp-defects">${(seg.defects || []).map(d => `<div class="pp-def ${seg.status === 'warning' ? 'warn' : seg.status === 'attention' ? 'mid' : ''}"><i></i><span>${d}</span></div>`).join('')}</div></div>
      <div class="p-sec"><h4>上下游拓扑</h4><div class="pp-chain"><div class="node"><span>上游检查井</span><b>${seg.up}</b></div><span class="arr">→ 流向 →</span><div class="node"><span>下游检查井</span><b>${seg.dnNode}</b></div></div></div>
      <div class="pp-actions"><button class="btn-gold" data-act="cctv">进入管道内部巡检 · CCTV</button><button class="btn-ghost" data-act="qv">QV 潜望镜</button><button class="btn-ghost" data-act="focus">定位管段</button><button class="btn-ghost" data-act="overview">← 管网总览</button><button class="btn-ghost" data-act="close">关闭</button></div>
      <p class="pp-note">管段沿真实 OSM 道路生成，规模指标与设施名称参考长春市 2026—2035 年给水、排水、燃气专项规划（征求意见稿）。管径视觉放大显示；本页为演示数据，非竣工测绘成果。</p>
    </div>`;
  p.querySelector('.pp-close').addEventListener('click', closePanels);
  p.querySelectorAll('[data-act]').forEach(b => b.addEventListener('click', () => {
    const a = b.dataset.act;
    if (a === 'cctv') openPipeView(seg, 'cctv');
    if (a === 'qv') openPipeView(seg, 'qv');
    if (a === 'focus') selectPipe(seg, true, true);
    if (a === 'overview') { pipeLayer.select(null); state.selectedSeg = null; renderPipeOverview(); pipeHome(true); }
    if (a === 'close') closePanels();
  }));
}
function openPipeView(seg, mode) {
  if (!state.pipes) { setPipes(true, false, false); pipeLayer.select(seg); state.selectedSeg = seg; renderPipePanel(seg); openPanel('pipe'); }
  closePop(); closeChat(); pipeView.open(seg, mode);
}
function showHover(seg, e) { const el = $('#hoverTip'); if (!seg) { el.classList.remove('on'); return; } el.innerHTML = `<b style="color:${SYS_COLOR[seg.sys]}">${seg.id}</b> · ${seg.road} · DN${seg.dn} · ${seg.material} · ${STATUS_TXT[seg.status]}`; el.classList.add('on'); moveHover(seg, e); }
function moveHover(seg, e) { const el = $('#hoverTip'); if (!seg || !e) return; el.style.left = Math.min(innerWidth - 280, e.clientX + 14) + 'px'; el.style.top = Math.max(70, e.clientY - 30) + 'px'; }
function closeHover() { $('#hoverTip').classList.remove('on'); }
function showFacility(f) {
  if (!state.pipes) return;
  const col = { water: '#3fa9ff', sewage: '#2ec4b6', gas: '#ffcc33' }[f.type]; const tname = { water: '供水', sewage: '排水', gas: '燃气' }[f.type];
  world.flyTo({ x: f.x, y: terrainY(f.x, f.z) + 12, z: f.z, dist: 620, pitch: 0.6, az: currentAz(), duration: 1.2 });
  toast(`${f.name}（${tname}·${f.status}）｜${f.cap}｜${f.note}`, 4200);
}
function focusFacility(f) { setView('atlas'); if (!state.pipes) setPipes(true, false, false); showFacility(f); }

/* =========================================================
   日照分析
   ========================================================= */
function toggleSolar(on) {
  if (on === state.solar) return;
  if (on) { if (state.clay) toggleClay(false); if (state.pipes) setPipes(false); if (state.walk) exitWalk(); closePanels(); closePop(); closeChat(); state.solar = true; document.body.classList.add('solar-view'); dockOn('solar', true); $('#sunPanel').classList.add('on'); if (!$('#sunDate').value) $('#sunDate').value = `${baseDate.getFullYear()}-${pad2(baseDate.getMonth() + 1)}-${pad2(baseDate.getDate())}`; analyzeSun(); solar.setActive(true); sunLegend(); world.flyTo({ x: -1500, y: 6, z: -2500, dist: 5600, pitch: 0.62, az: 0.58, duration: 1.5 }); }
  else exitSolar();
}
function exitSolar() {
  if (!state.solar) return; state.solar = false; document.body.classList.remove('solar-view'); dockOn('solar', false); $('#sunPanel').classList.remove('on'); solar.setActive(false); hideLegend(); setTimeHour(state.hour, true);
}
function analyzeSun() {
  const val = $('#sunDate').value || '2026-12-29'; const [y, m, d] = val.split('-').map(Number); const dt = new Date(y, (m || 1) - 1, d || 1, 12, 0);
  const st = solar.analyze(dt, META.lat0, META.lon0);
  $('#sunStats').innerHTML = [['日出', fmtHM(st.rise)], ['日落', fmtHM(st.set)], ['昼长', st.dayLength.toFixed(1) + ' h'], ['正午太阳高度', st.noonAlt.toFixed(1) + '°'], ['平均日照', solar.stats.avg.toFixed(1) + ' h'], ['最大日照', solar.stats.max.toFixed(1) + ' h'], ['低于 2h 占比', solar.stats.lowPct.toFixed(1) + '%'], ['太阳方位', st.noonAz.toFixed(0) + '°']].map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join('');
  if (state.solar) { world.wallMat.emissiveIntensity = 0; world.glassMat.emissiveIntensity = 0; solar.applyColors(); }
}

/* =========================================================
   白膜 / 孪生视图
   ========================================================= */
function toggleClay(on) {
  if (on === state.clay) return;
  if (on) { if (state.pipes) setPipes(false); if (state.solar) exitSolar(); if (state.walk) exitWalk(); closePanels(); closePop(); closeChat(); world.setClay(true); lmGroups.forEach(g => g.traverse(o => { if (o.isMesh) { if (!o.userData._mat) o.userData._mat = o.material; o.material = world.clayMat; } })); state.clay = true; dockOn('clay', true); dockOn('twin', false); clayLegend(); toast('纯白膜视图：体量、天际线与空间关系更清晰'); }
  else { world.setClay(false); lmGroups.forEach(g => g.traverse(o => { if (o.isMesh && o.userData._mat) o.material = o.userData._mat; })); state.clay = false; dockOn('clay', false); hideLegend(); setTimeHour(state.hour, true); applyLayers(); }
}
function toggleTwin() {
  if (state.clay) toggleClay(false); if (state.pipes) setPipes(false); if (state.solar) exitSolar();
  dockPulse('twin'); home(true); toast('数字孪生视图：真实卫星底图 · 程序化材质 · 动态城市数据');
}

/* =========================================================
   街道漫步
   ========================================================= */
function enterWalk() {
  if (state.walk) return;
  if (state.clay) toggleClay(false); if (state.pipes) setPipes(false); if (state.solar) exitSolar(); if (state.demo) stopDemo(); closePanels(); closePop(); closeChat(); setView('atlas');
  state.walk = true; document.body.classList.add('walk-on'); $('#walkHud').classList.add('on'); dockOn('walk', true); walk.enter(); toast('已进入人民大街街道漫步 · 自动前行，W 加速 / 鼠标拖动视角 / Esc 或点击“返回总览”退出', 3600);
}
function exitWalk() {
  if (!state.walk) return; state.walk = false; document.body.classList.remove('walk-on'); $('#walkHud').classList.remove('on'); dockOn('walk', false); walk.exit();
}
function updateWalkHud(h) {
  $('#walkSpeed').textContent = Math.round(h.speed) + ' km/h'; $('#walkBar').style.width = (h.progress * 100).toFixed(1) + '%';
  $('#walkHint').innerHTML = `<span>W 加速 · S 减速 · A/D 横移 · 鼠标拖动视角 · Esc 退出</span><b>${h.hint || (h.dir > 0 ? '向人民广场方向前行' : '返回长春站方向')}</b>`;
}

/* =========================================================
   图层 / 弹出面板
   ========================================================= */
function applyLayers() {
  const on = layers; const normal = !state.pipes && !state.clay;
  if (normal) {
    world.wallMesh.visible = on.buildings; world.glassMesh.visible = on.buildings; world.roofMesh.visible = on.buildings;
    world.roadMajor.visible = on.roads; world.roadMinor.visible = on.roads; world.waterGroup.visible = on.water; world.greenMesh.visible = on.green; world.railMesh.visible = on.rail;
    world.trunkMesh.visible = on.trees; world.canopyMesh.visible = on.trees; world.carBody.visible = on.trees; world.carCab.visible = on.trees;
  }
  if (state.pipes) { for (const k of ['JS', 'WS', 'YS', 'RQ']) pipeLayer.setSysVisible(k, on[k]); pipeLayer.setManholesVisible(on.manholes); pipeLayer.setFacilitiesVisible(on.facilities); pipeLayer.setFlowVisible(on.flow !== false); }
  labelLayer.groups.landmark = on.labels && !state.pipes;
}
function closePop() { $('#popPanel').classList.remove('on'); }
function openPop(kind) {
  const pop = $('#popPanel'); if (pop.classList.contains('on') && pop.dataset.kind === kind) { closePop(); return; }
  pop.dataset.kind = kind; closeChat(); closePanels();
  if (kind === 'pois') {
    pop.innerHTML = `<div class="pop-h"><div><b>27 组长春地标</b><span>点击定位并查看资料</span></div><button data-close><svg class="ico"><use href="#i-close"/></svg></button></div><div class="poi-grid">${LANDMARKS.map(lm => `<button class="poi-card ${state.selectedLm === lm ? 'on' : ''}" data-id="${lm.id}"><img src="${lm.thumb}" alt="" loading="lazy"><div class="pc-main"><b>${pad2(lm.no)} · ${lm.short}</b><span>${lm.zone} · ${lm.tags[0]}</span></div></button>`).join('')}</div>`;
    pop.querySelectorAll('.poi-card').forEach(b => b.addEventListener('click', () => { const lm = LANDMARKS.find(l => l.id === b.dataset.id); closePop(); selectLandmark(lm, true); }));
  } else if (kind === 'layers') {
    const rows = [['buildings', '建筑体块', 'OSM 足迹 · 估算/校准楼高', '#e6e2d8'], ['roads', '道路路网', `${fmtNum(CITY.stats.roads)} 条 · 真实几何`, '#9aa3ad'], ['water', '水系水面', '南湖 · 伊通河 · 净月潭', '#3fa9ff'], ['green', '公园绿地', `${fmtNum(CITY.stats.green)} 处 · 林地与公园`, '#55d68c'], ['rail', '铁路轨道', '真实线路走向', '#b0b6bf'], ['trees', '行道树与车流', '动态街景细节', '#9bd07a'], ['labels', '地标标注', '27 组地标', '#f2c14e'], ['JS', '供水管线', '蓝色 · 压力流', '#3fa9ff'], ['WS', '排水·污水管线', '棕色 · 重力流', '#d08a55'], ['YS', '排水·雨水管线', '青色 · 重力流', '#2ec4b6'], ['RQ', '燃气管线', '黄色 · 中压', '#ffcc33'], ['manholes', '检查井 / 阀门井', `${fmtNum(PIPE_DATA.manholes.length)} 座`, '#cfd8e3'], ['facilities', '场站设施', `${PIPE_DATA.facilities.length} 处`, '#f2c14e']];
    rows.push(['flow', '管网流向', '沿管线流动的虚线动画', '#fff3c4']);
    pop.innerHTML = `<div class="pop-h"><div><b>空间图层</b><span>管网图层也可在左侧“管网图层”面板快捷开关</span></div><button data-close><svg class="ico"><use href="#i-close"/></svg></button></div>${rows.map(([k, n, s, c]) => `<div class="layer-row ${layers[k] ? 'on' : ''}" data-layer="${k}"><i class="lr-dot" style="background:${c}"></i><div class="lr-main"><b>${n}</b><span>${s}</span></div><span class="sw"></span></div>`).join('')}`;
    pop.querySelectorAll('.layer-row').forEach(r => r.addEventListener('click', () => { const k = r.dataset.layer; layers[k] = !layers[k]; r.classList.toggle('on', layers[k]); applyLayers(); }));
  } else if (kind === 'route') {
    const demo = PIPE_DATA.segments.find(s => s.id === PIPE_DATA.demoId) || PIPE_DATA.segments[0];
    const segs = [demo, PIPE_DATA.segments.find(s => s.sys === 'YS' && s.status === 'warning') || PIPE_DATA.segments.find(s => s.sys === 'YS'), PIPE_DATA.segments.find(s => s.sys === 'RQ' && s.status === 'attention') || PIPE_DATA.segments.find(s => s.sys === 'RQ'), PIPE_DATA.segments.find(s => s.sys === 'JS' && s.status === 'attention') || PIPE_DATA.segments.find(s => s.sys === 'JS')];
    const facs = [PIPE_DATA.facilities.find(f => f.type === 'water') || PIPE_DATA.facilities[0], PIPE_DATA.facilities.find(f => f.type === 'sewage') || PIPE_DATA.facilities[1]];
    const items = [...segs.map(s => ({ kind: 'seg', seg: s })), ...facs.map(f => ({ kind: 'fac', fac: f }))];
    pop.innerHTML = `<div class="pop-h"><div><b>管网巡线路线</b><span>6 站 · 风险管段 + 重点场站 · 约 30 秒</span></div><button data-close><svg class="ico"><use href="#i-close"/></svg></button></div><div>${items.map((it, i) => it.kind === 'seg' ? `<div class="route-step" data-i="${i}"><span class="rs-no">${pad2(i + 1)}</span><div class="rs-main"><b>${it.seg.id} · ${it.seg.road}</b><span>${SYS_ICON[it.seg.sys]} · DN${it.seg.dn} · ${STATUS_TXT[it.seg.status]} · 风险 ${it.seg.risk}</span></div><em>${(it.seg.defects || [])[0] || '常规巡检'}</em></div>` : `<div class="route-step" data-i="${i}"><span class="rs-no">${pad2(i + 1)}</span><div class="rs-main"><b>${it.fac.name}</b><span>${it.fac.note}</span></div><em>${it.fac.cap}</em></div>`).join('')}</div><div class="pp-actions" style="margin-top:10px"><button class="btn-gold full" id="startRoute">开始管网巡线</button></div>`;
    pop.querySelectorAll('.route-step').forEach(r => r.addEventListener('click', () => { const it = items[+r.dataset.i]; closePop(); if (it.kind === 'seg') selectPipe(it.seg, true); else focusFacility(it.fac); }));
    pop.querySelector('#startRoute').addEventListener('click', () => { closePop(); startPipeRoute(items); });
  } else if (kind === 'facilities') {
    const cols = { water: '#3fa9ff', sewage: '#2ec4b6', gas: '#ffcc33' };
    pop.innerHTML = `<div class="pop-h"><div><b>场站设施</b><span>${PIPE_DATA.facilities.length} 处 · 名称与规模参考专项规划</span></div><button data-close><svg class="ico"><use href="#i-close"/></svg></button></div>${PIPE_DATA.facilities.map(f => `<div class="fac-row" data-id="${f.id}"><i style="background:${cols[f.type]}"></i><div class="fr-main"><b>${f.name}</b><span>${f.note}</span></div><em><b>${f.cap}</b><br>${f.status}</em></div>`).join('')}`;
    pop.querySelectorAll('.fac-row').forEach(r => r.addEventListener('click', () => { const f = PIPE_DATA.facilities.find(x => x.id === r.dataset.id); closePop(); focusFacility(f); }));
  }
  pop.classList.add('on');
  pop.querySelector('[data-close]')?.addEventListener('click', closePop);
}

/* =========================================================
   搜索
   ========================================================= */
let searchIndex = [];
function buildSearchIndex() {
  LANDMARKS.forEach(lm => searchIndex.push({ type: '地标', ico: lm.icon, title: lm.name, sub: `${lm.zone} · ${lm.tags.join(' · ')}`, key: `${lm.name} ${lm.short} ${lm.zone} ${lm.tags.join(' ')}`.toLowerCase(), go: () => selectLandmark(lm, true) }));
  PIPE_DATA.facilities.forEach(f => searchIndex.push({ type: { water: '供水场站', sewage: '排水场站', gas: '燃气场站' }[f.type], ico: 'i-pipe', title: f.name, sub: `${f.cap} · ${f.status} · ${f.note}`, key: `${f.name} ${f.note}`.toLowerCase(), go: () => focusFacility(f) }));
  PIPE_DATA.segments.forEach(s => searchIndex.push({ type: '管段', ico: 'i-pipe', title: `${s.id} · ${s.road} ${SYS_NAME[s.sys]} DN${s.dn}`, sub: `${s.material} · 埋深 ${s.depth}m · ${STATUS_TXT[s.status]}`, key: `${s.id} ${s.road} ${SYS_NAME[s.sys]} ${s.owner} ${s.status === 'warning' ? '预警' : ''}`.toLowerCase(), go: () => { setView('pipes', true); selectPipe(s, true); } }));
  const seen = new Set();
  for (const r of CITY.roads) { if (!r.n || seen.has(r.n) || r.c > 4) continue; seen.add(r.n); const n = r.p.length / 2; const mx = r.p[Math.floor(n / 2) * 2], mz = r.p[Math.floor(n / 2) * 2 + 1]; searchIndex.push({ type: '道路', ico: 'i-route', title: r.n, sub: `城市道路 · ${r.w} m 宽`, key: r.n.toLowerCase(), go: () => { if (state.walk) exitWalk(); if (state.pipes) setPipes(false); world.flyTo({ x: mx, z: mz, y: terrainY(mx, mz) + 8, dist: 1100, pitch: 0.62, az: currentAz(), duration: 1.3 }); } }); }
}
function openSearch(on) { const b = $('#searchBox'); const show = on === undefined ? !b.classList.contains('on') : on; b.classList.toggle('on', show); if (show) { closePop(); closeChat(); $('#searchInput').value = ''; renderSearch(''); setTimeout(() => $('#searchInput').focus(), 60); } }
function renderSearch(q) {
  const box = $('#searchResults'); q = q.trim().toLowerCase();
  let list = q ? searchIndex.filter(i => i.key.includes(q)) : searchIndex.filter(i => (i.type === '管段' && (i.key.includes('预警') || i.key.includes('ws-0332'))) || (i.type !== '管段' && i.type !== '地标' && i.type !== '道路')).slice(0, 9);
  list = list.slice(0, 18);
  if (!list.length) { box.innerHTML = `<div class="sb-empty">没有找到“${q}”相关内容，试试地标名、管段编号（如 WS-0332）或道路名。</div>`; return; }
  box.innerHTML = list.map((it, i) => `<div class="sb-item ${i === 0 ? 'hl' : ''}" data-i="${i}"><span class="si-ico"><svg class="ico"><use href="#${it.ico || 'i-pin'}"/></svg></span><div class="si-main"><b>${it.title}</b><span>${it.sub}</span></div><em>${it.type}</em></div>`).join('');
  box._list = list;
  box.querySelectorAll('.sb-item').forEach(el => el.addEventListener('click', () => { const it = list[+el.dataset.i]; openSearch(false); it.go(); }));
}

/* =========================================================
   测距
   ========================================================= */
function initMeasure() {
  measureGroup = new THREE.Group(); world.scene.add(measureGroup);
  measureLine = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xf2c14e, depthTest: false, toneMapped: false })); measureLine.renderOrder = 10; measureGroup.add(measureLine);
  const pt = (x, y, z) => { const m = new THREE.Mesh(new THREE.SphereGeometry(4.2, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffd97a, depthTest: false, toneMapped: false })); m.position.set(x, y, z); m.renderOrder = 11; measureGroup.add(m); measureMarkers.push(m); };
  window._measureAdd = (x, z) => { const y = terrainY(x, z) + 2; measurePts.push(new THREE.Vector3(x, y, z)); pt(x, y, z); measureLine.geometry.dispose(); measureLine.geometry = new THREE.BufferGeometry().setFromPoints(measurePts); let L = 0; for (let i = 1; i < measurePts.length; i++) L += measurePts[i].distanceTo(measurePts[i - 1]); $('#measureTip').innerHTML = measurePts.length === 1 ? '测距：已选起点，继续点击地面选点（右键清空 · Esc 退出）' : `测距：<b>${fmtNum(L)} m</b> · ${measurePts.length} 个节点 · 继续点击可延长（右键清空 · Esc 退出）`; };
  window._measureClear = () => { measurePts = []; measureMarkers.forEach(m => { measureGroup.remove(m); m.geometry.dispose(); m.material.dispose(); }); measureMarkers = []; measureLine.geometry.dispose(); measureLine.geometry = new THREE.BufferGeometry(); $('#measureTip').innerHTML = '测距：点击地面选择起点（右键清空 · Esc 退出）'; };
  window._measureExit = () => { state.measure = false; $('#btnMeasure').classList.remove('on'); $('#measureTip').classList.remove('on'); window._measureClear(); };
}
function toggleMeasure() {
  state.measure = !state.measure; $('#btnMeasure').classList.toggle('on', state.measure); $('#measureTip').classList.toggle('on', state.measure);
  if (state.measure) { if (state.walk) exitWalk(); window._measureClear(); toast('测距模式：在场景地面依次点击选点，右键清空，Esc 退出'); }
}

/* =========================================================
   一键演示 / 路线巡游
   ========================================================= */
function setCaption(step, total, text) { $('#dcStep').textContent = `${pad2(step)} / ${pad2(total)}`; $('#dcText').textContent = text; $('#dcBar').style.width = '0%'; }
function waitProgress(ms, token) { return new Promise(res => { const t0 = performance.now(); const tick = () => { if (token !== demoToken) return res(false); const k = Math.min(1, (performance.now() - t0) / ms); $('#dcBar').style.width = (k * 100).toFixed(1) + '%'; if (k < 1) requestAnimationFrame(tick); else res(true); }; tick(); }); }
async function runSteps(steps, token) {
  for (let i = 0; i < steps.length; i++) {
    if (token !== demoToken) return false;
    const s = steps[i]; setCaption(i + 1, steps.length, s.text); if (s.act) { try { await s.act(); } catch (e) { console.error(e); } }
    const ok = await waitProgress(s.dur || 6000, token); if (!ok) return false;
  }
  return true;
}
function isolatePipe(k, fly = true) {
  for (const s of ['JS', 'WS', 'YS', 'RQ']) { layers[s] = s === k; pipeLayer.setSysVisible(s, layers[s]); }
  syncPipeLayers(); if (fly) pipeHome(true);
}
async function startDemo() {
  if (state.demo) { stopDemo(); return; }
  if (state.walk) exitWalk(); closePop(); closeChat(); if (state.solar) exitSolar(); if (state.clay) toggleClay(false);
  state.demo = true; document.body.classList.add('demo-on'); const token = ++demoToken;
  const demo = PIPE_DATA.segments.find(s => s.id === PIPE_DATA.demoId) || PIPE_DATA.segments[0];
  const steps = [
    { text: '长春市地下管网数字孪生：供水、污水、雨水、燃气四类管线叠加在真实城市底座上，规划总里程约 15,192.6 km。', dur: 6500, act: () => { setView('pipes', true); } },
    { text: '供水管网：规划约 4,088 km，净水厂 13 座、区域加压泵站 31 座；蓝色管线沿城市道路展开。', dur: 6200, act: () => { setView('pipes', true); isolatePipe('JS'); } },
    { text: '排水系统：污水约 5,140 km、雨水约 5,866 km，污水处理厂 34 座、污水泵站 37 座、雨水泵站 29 座、下凹桥区泵站 25 座。', dur: 6600, act: () => { setView('pipes', true); for (const s of ['JS', 'WS', 'YS', 'RQ']) { layers[s] = s === 'WS' || s === 'YS'; pipeLayer.setSysVisible(s, layers[s]); } syncPipeLayers(); pipeHome(true); } },
    { text: '燃气管网：绕城高速高压环线 DN800 约 98.6 km，规划门站 11 座、高压调压站 9 座；黄色管线为城市能源动脉。', dur: 6200, act: () => { setView('pipes', true); isolatePipe('RQ'); } },
    { text: '四类管网与 4,130 座检查井/阀门井、22 处场站设施叠加显示；左侧“管网图层”面板可逐项开关。', dur: 6200, act: () => { setView('pipes', true); for (const s of ['JS', 'WS', 'YS', 'RQ']) { layers[s] = true; pipeLayer.setSysVisible(s, true); } syncPipeLayers(); } },
    { text: '风险管段下钻：WS-0332 人民大街 DN500 污水管（钢筋混凝土，埋深 4.6 m），树根侵入 3 级、管壁结垢 22%、接口渗漏，风险评分 86。', dur: 7200, act: () => { setView('pipes', true); selectPipe(demo, true); } },
    { text: '管道鹰眼检查：第一视角进入污水管内部，CCTV 视频检测实时识别树根、结垢与渗漏缺陷。', dur: 8800, act: () => openPipeView(demo, 'cctv') },
    { text: 'QV 管道潜望镜：井口下放、井筒下降与管口特写，用于快速筛查与汛前体检。', dur: 8000, act: () => openPipeView(demo, 'qv') },
    { text: '管网运营看板：规划里程、风险管段、场站负荷、运行监测与告警工单，一屏统览。', dur: 8200, act: () => { pipeView.close(); setView('ops'); } },
  ];
  const ok = await runSteps(steps, token);
  if (ok && token === demoToken) { state.demo = false; document.body.classList.remove('demo-on'); toast('管网一键演示已结束 · 可继续自由探索，或按 T 重新播放', 3200); }
}
function stopDemo() {
  if (!state.demo) return; demoToken++; state.demo = false; document.body.classList.remove('demo-on'); pipeView.close();
  if (state.solar) exitSolar(); if (state.clay) toggleClay(false);
  for (const s of ['JS', 'WS', 'YS', 'RQ']) { layers[s] = true; if (pipeLayer) pipeLayer.setSysVisible(s, true); }
  setView('pipes'); syncPipeLayers();
}
async function startPipeRoute(items) {
  if (state.demo) stopDemo(); if (state.walk) exitWalk(); if (state.solar) exitSolar(); if (state.clay) toggleClay(false);
  state.demo = true; document.body.classList.add('demo-on'); const token = ++demoToken;
  const steps = items.map((it, i) => it.kind === 'seg'
    ? { text: `管网巡线 ${pad2(i + 1)} / ${pad2(items.length)} · ${it.seg.id} ${it.seg.road} ${SYS_NAME[it.seg.sys]}管段`, dur: 4800, act: () => { setView('pipes', true); selectPipe(it.seg, true); } }
    : { text: `管网巡线 ${pad2(i + 1)} / ${pad2(items.length)} · ${it.fac.name}（${it.fac.cap}）`, dur: 4800, act: () => { setView('pipes', true); showFacility(it.fac); } });
  const ok = await runSteps(steps, token);
  if (ok && token === demoToken) { state.demo = false; document.body.classList.remove('demo-on'); toast('管网巡线结束 · 欢迎继续自由探索', 2600); }
}

/* =========================================================
   智能体
   ========================================================= */
function addChat(text, who = 'bot') { const b = $('#chatBody'); const d = document.createElement('div'); d.className = 'msg ' + who; d.textContent = text; b.appendChild(d); b.scrollTop = b.scrollHeight; }
function initChat() {
  addChat('你好，我是管网智能体“小春”。我可以带你查管段、看预警、读检测结论、算管网规模——管线沿真实道路生成，指标与检测画面为演示数据。');
  const chips = ['现在哪条管线有预警？', '地下管网规模有多大？', 'WS-0332 的检测结论？', '长春最高的地标是哪座？', '今天的日照怎么样？'];
  $('#chatChips').innerHTML = chips.map(c => `<button>${c}</button>`).join('');
  $('#chatChips').addEventListener('click', e => { const b = e.target.closest('button'); if (b) sendChat(b.textContent); });
  $('#chatForm').addEventListener('submit', e => { e.preventDefault(); const v = $('#chatInput').value.trim(); if (v) { $('#chatInput').value = ''; sendChat(v); } });
  $('#chatClose').addEventListener('click', closeChat);
}
function openChat() { const c = $('#chatPanel'); const on = !c.classList.contains('on'); closePop(); closePanels(); c.classList.toggle('on', on); if (on) setTimeout(() => $('#chatInput').focus(), 80); }
function closeChat() { $('#chatPanel').classList.remove('on'); }
function sendChat(text) { addChat(text, 'user'); setTimeout(() => addChat(answerChat(text), 'bot'), 380); }
function answerChat(q) {
  const s = q.toLowerCase(); const lmFind = (kw) => LANDMARKS.find(l => l.name.includes(kw) || l.short.includes(kw) || l.zone.includes(kw));
  const segMatch = q.toUpperCase().match(/(JS|WS|YS|RQ)-\d{3,4}/);
  if (segMatch) { const seg = PIPE_DATA.segments.find(x => x.id === segMatch[0]); if (seg) return `管段 ${seg.id}（${seg.road} · ${SYS_NAME[seg.sys]} DN${seg.dn}）\n材质 ${seg.material}，埋深 ${seg.depth} m，长度 ${seg.len} m，权属 ${seg.owner}。\n当前状态：${STATUS_TXT[seg.status]}，风险评分 ${seg.risk}/100；检测结论：${(seg.defects || []).join('、')}。\n你可以在管网模式中选中它，进入 CCTV 鹰眼检查。`; }
  if (s.includes('预警') || s.includes('报警') || (s.includes('管线') && !s.includes('规模'))) {
    const w = PIPE_DATA.segments.filter(x => x.status === 'warning'); const a = PIPE_DATA.segments.filter(x => x.status === 'attention');
    const demo = PIPE_DATA.segments.find(x => x.id === PIPE_DATA.demoId);
    return `当前演示管网共有 ${w.length} 段预警、${a.length} 段关注（共 ${PIPE_DATA.segments.length} 段）。\n重点预警：\n· ${demo.id} 人民大街污水管：树根侵入（3 级）+ 接口渗漏\n· ${(PIPE_DATA.segments.find(x => x.sys === 'YS' && x.road === '同志街' && x.status === 'warning') || {}).id || 'YS 管段'} 同志街雨水管：沉积淤积 31%\n· 解放大路燃气管：防腐层局部破损（关注）\n在底部工具栏打开“管网”（U），点击红色管段即可下钻并进入 CCTV 鹰眼。`;
  }
  if (s.includes('规模') || s.includes('多长') || s.includes('管网') || s.includes('管廊')) {
    return `依据长春市 2026—2035 年专项规划（征求意见稿）：\n· 供水：管网约 4,088 km，净水厂 13 座，区域加压泵站 31 座\n· 污水：管网约 5,140 km，污水处理厂 34 座，污水泵站 37 座\n· 雨水：管网约 5,866 km，雨水泵站及排涝站 29 座，下凹桥区泵站 25 座\n· 燃气：绕城高压环线 DN800 约 98.6 km，规划门站 11 座、高压调压站 9 座\n本沙盘在中心城区沿真实道路生成了 ${PIPE_DATA.segments.length} 段示意管段与 ${fmtNum(PIPE_DATA.manholes.length)} 座检查井。`;
  }
  if (s.includes('最高') || s.includes('高楼') || s.includes('天际线')) return '长春华润中心主塔含塔冠高 290 米、地上 63 层，2026 年竣工后成为吉林省第一高楼；紧随其后的是长春国际金融中心 IFC（226 米）与宝新财富中心（200 米）。按 G 切回数字孪生视图，再按 P 打开点位列表即可飞到现场。';
  if (s.includes('日照') || s.includes('太阳') || s.includes('日出') || s.includes('日落')) { const st = sunTimes(dateAt(12), META.lat0, META.lon0); return `今天（${baseDate.getMonth() + 1} 月 ${baseDate.getDate()} 日）长春日出约 ${fmtHM(st.rise)}、日落约 ${fmtHM(st.set)}，昼长 ${st.dayLength.toFixed(1)} 小时，正午太阳高度约 ${st.noonAlt.toFixed(1)}°。按 S 打开日照分析，可按日期计算每栋建筑的日照时长并着色。`; }
  if (s.includes('天气') || s.includes('气温') || s.includes('下雪')) return `当前演示天气为「${WEATHER_TXT[state.weather]}」。实时模拟：气温 -11.6℃，湿度 58%，AQI 52（良），风速 2.4 m/s。顶部天气按钮可切换晴 / 雨 / 雾 / 雪，雪天会叠加积雪与飘雪效果。`;
  if (s.includes('净月')) { const lm = lmFind('净月'); return `${lm.name}：${lm.desc}\n${lm.facts.map(([k, v]) => `${k}：${v}`).join('；')}。`; }
  if (s.includes('人多') || s.includes('客流') || s.includes('热度') || s.includes('哪里') || s.includes('风险')) return '当前演示管网中风险最高的管段：WS-0332 人民大街污水管（风险 86，树根侵入 3 级）、YS 同志街雨水管（沉积淤积 31%）、RQ 解放大路燃气管（防腐层局部破损，关注）。在管网总览右侧“重点风险管段”或底部“巡线”可一键定位。';
  if (s.includes('南湖') || s.includes('人民广场') || s.includes('地质宫') || s.includes('长春站') || s.includes('文庙') || s.includes('这有山') || s.includes('雕塑') || s.includes('图书馆')) { const lm = lmFind(s.includes('南湖') ? '南湖' : s.includes('人民广场') ? '人民广场' : s.includes('地质宫') ? '地质宫' : s.includes('长春站') ? '长春站' : s.includes('文庙') ? '文庙' : s.includes('这有山') ? '这有山' : s.includes('雕塑') ? '雕塑' : '图书馆'); if (lm) return `${lm.name}（${lm.zone}）\n${lm.desc}\n${lm.facts.map(([k, v]) => `${k}：${v}`).join('；')}。`; }
  if (s.includes('数据') || s.includes('来源') || s.includes('真实')) return '城市底座：建筑、道路、水系与绿地来自 OpenStreetMap；地形高程来自 SRTM 30m 实测采样；地表影像为卫星影像底图；楼高优先采用 OSM 登记高度/层数，缺失部分按类型先验 + 邻近样本 KNN 校准估算。地下管网为沿真实道路生成的示意数据，规模指标与设施名称参考长春市给水、排水、燃气专项规划（2026—2035 年征求意见稿）。运营看板数据为演示模拟。';
  return '我可以帮你查这些内容：\n· 管网预警（“现在哪条管线有预警？”）\n· 地标资料（“长春最高的地标是哪座？”）\n· 日照与天气（“今天的日照怎么样？”）\n· 管网规模（“地下管网规模有多大？”）\n· 任意管段（输入编号，如 WS-0332）\n也可以直接告诉我你想去的地标名称。';
}

/* =========================================================
   UI 绑定
   ========================================================= */
function dockOn(act, on) { const b = document.querySelector(`#dock button[data-act="${act}"]`); if (b) b.classList.toggle('on', on); }
function dockPulse(act) { const b = document.querySelector(`#dock button[data-act="${act}"]`); if (!b) return; b.classList.add('on'); setTimeout(() => b.classList.remove('on'), 1800); }
function initUI() {
  renderStops(); buildSearchIndex();
  // 模式
  $$('#modeNav button').forEach(b => b.addEventListener('click', () => setView(b.dataset.view)));
  // 三大专题导航与专题组件交互
  $$('#topicNav button').forEach(b => b.addEventListener('click', () => {
    if (state.topic === b.dataset.topic) closeTopic(true); else openTopic(b.dataset.topic);
  }));
  $('#topicView').addEventListener('click', e => {
    const t = e.target.closest('[data-tseg],[data-tfac],[data-tpart],[data-tact]'); if (!t) return;
    if (t.dataset.tseg) { const seg = PIPE_DATA.segments.find(s => s.id === t.dataset.tseg); if (seg) focusTopicSeg(seg); }
    else if (t.dataset.tfac) { const f = PIPE_DATA.facilities.find(x => x.id === t.dataset.tfac); if (f) showFacility(f); }
    else if (t.dataset.tpart) {
      const k = t.dataset.tpart, on = !t.classList.contains('on'); t.classList.toggle('on', on);
      drainDetail.setPartVisible(k, on);
      const nm = t.querySelector('b') ? t.querySelector('b').textContent : '设施';
      toast(`${nm} 3D 模型已${on ? '显示' : '隐藏'}`, 1800);
    } else if (t.dataset.tact) {
      const a = t.dataset.tact;
      if (a === 'close') closeTopic(true);
      else if (a === 'inspect') inspectTopic();
      else if (a === 'isolate') {
        if (state.topic === 'drain') { for (const k of ['well', 'valve', 'hydrant', 'light', 'box']) drainDetail.setPartVisible(k, true); $$('#topicView [data-tpart]').forEach(x => x.classList.add('on')); }
        toast(state.topic === 'drain' ? '当前仅显示排水管网（污水 + 雨水）与管点、附属设施 3D 模型' : `当前仅显示${TOPIC_CFG[state.topic].sys.map(s => SYS_NAME[s]).join(' / ')}管网`, 2400);
      }
    }
  });
  // 天气
  $$('#weatherSeg button').forEach(b => b.addEventListener('click', () => setWeather(b.dataset.w)));
  // 时间
  $('#timeSlider').addEventListener('input', e => setTimeHour(+e.target.value));
  $$('#dayNight button').forEach(b => b.addEventListener('click', () => setTimeHour(+b.dataset.t)));
  // 搜索
  $('#btnSearch').addEventListener('click', () => openSearch());
  $('#searchClose').addEventListener('click', () => openSearch(false));
  $('#searchInput').addEventListener('input', e => renderSearch(e.target.value));
  $('#searchInput').addEventListener('keydown', e => { if (e.key === 'Enter') { const first = $('#searchResults .sb-item'); if (first) first.click(); } });
  // 工具
  $('#btnMeasure').addEventListener('click', toggleMeasure);
  $('#btnZoomIn').addEventListener('click', () => zoom(0.78)); $('#btnZoomOut').addEventListener('click', () => zoom(1.28));
  $('#btnFull').addEventListener('click', toggleFull);
  $('#btnHelp').addEventListener('click', () => openHelp());
  $('#walkExit').addEventListener('click', () => exitWalk());
  $('#walkHome').addEventListener('click', () => { exitWalk(); setView('pipes'); });
  // 地标故事按钮
  $('#asDetail').addEventListener('click', () => { if (state.selectedLm) { closePop(); closeChat(); renderDetail(state.selectedLm); openPanel('detail'); } });
  $('#asOrbit').addEventListener('click', () => { if (state.selectedLm) orbitLandmark(state.selectedLm); });
  $('#asPipe').addEventListener('click', () => { if (state.selectedLm) pipesNearLandmark(state.selectedLm); });
  // dock
  $('#dock').addEventListener('click', e => {
    const b = e.target.closest('button[data-act]'); if (!b) return; const a = b.dataset.act;
    if (a === 'home') { if (state.walk) exitWalk(); if (state.demo) stopDemo(); if (state.solar) exitSolar(); if (state.clay) toggleClay(false); closePop(); closeChat(); setView('pipes'); }
    else if (a === 'pois') openPop('pois'); else if (a === 'route') openPop('route'); else if (a === 'layers') openPop('layers');
    else if (a === 'walk') state.walk ? exitWalk() : enterWalk();
    else if (a === 'solar') toggleSolar(!state.solar);
    else if (a === 'clay') toggleClay(!state.clay);
    else if (a === 'twin') toggleTwin();
    else if (a === 'pipes') { if (state.demo) stopDemo(); else if (state.view === 'pipes') setView('atlas'); else setView('pipes'); }
    else if (a === 'demo') startDemo();
    else if (a === 'agent') openChat();
  });
  // 日照面板
  $('#sunClose').addEventListener('click', () => toggleSolar(false));
  $('#sunDate').addEventListener('change', analyzeSun);
  // 小地图
  const origPick = minimap.onPick; // already constructed below
  // 演示跳过
  const skip = document.createElement('button'); skip.className = 'demo-skip'; skip.id = 'demoSkip'; skip.textContent = '跳过演示 ✕'; document.body.appendChild(skip); skip.addEventListener('click', () => { if (state.demo) stopDemo(); });
  // 画布点击：测距 / 管道 hover 清除
  let down = null;
  canvas.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY, t: performance.now(), btn: e.button }; });
  canvas.addEventListener('pointerup', e => {
    if (!down) return; const dx = e.clientX - down.x, dy = e.clientY - down.y, dt = performance.now() - down.t, btn = down.btn; down = null;
    if (Math.hypot(dx, dy) > 6 || dt > 420) return;
    if (state.measure && btn === 0) {
      const r = canvas.getBoundingClientRect(); const ndc = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      const hit = world.raycast(ndc); if (hit) window._measureAdd(hit.point.x, hit.point.z);
    }
  });
  canvas.addEventListener('contextmenu', e => { if (state.measure) { e.preventDefault(); window._measureClear(); } });
  // 键盘
  window.addEventListener('keydown', e => {
    const tag = (e.target && e.target.tagName || '').toLowerCase(); if (tag === 'input' || tag === 'textarea') { if (e.key === 'Escape') e.target.blur(); return; }
    if (e.key === '/') { e.preventDefault(); openSearch(true); return; }
    if (e.key === 'Escape') { if (pipeView.visible) pipeView.close(); else if (state.measure) window._measureExit(); else if (state.demo) stopDemo(); else if (state.walk) exitWalk(); else if ($('#searchBox').classList.contains('on')) openSearch(false); else if ($('#sunPanel').classList.contains('on')) toggleSolar(false); else if (state.topic) closeTopic(true); else { closePop(); closePanels(); closeChat(); } return; }
    if (state.walk && ['KeyW', 'KeyS', 'KeyA', 'KeyD', 'Space'].includes(e.code)) return;
    switch (e.code) {
      case 'KeyV': setView(state.view === 'pipes' ? 'ops' : state.view === 'ops' ? 'atlas' : 'pipes'); break;
      case 'KeyH': if (state.demo) stopDemo(); else { if (state.solar) exitSolar(); if (state.clay) toggleClay(false); closePop(); closeChat(); setView('pipes'); } break;
      case 'KeyP': openPop('pois'); break;
      case 'KeyR': openPop('route'); break;
      case 'KeyL': openPop('layers'); break;
      case 'KeyW': if (state.view === 'atlas') enterWalk(); else { setView('atlas'); enterWalk(); } break;
      case 'KeyS': toggleSolar(!state.solar); break;
      case 'KeyB': toggleClay(!state.clay); break;
      case 'KeyG': toggleTwin(); break;
      case 'KeyT': startDemo(); break;
      case 'KeyA': openChat(); break;
      case 'KeyM': toggleMeasure(); break;
      case 'KeyU': if (state.demo) stopDemo(); else if (state.view === 'pipes') setView('atlas'); else setView('pipes'); break;
      case 'KeyN': setTimeHour(state.hour > 18 ? 15.5 : 20); break;
      case 'KeyF': toggleFull(); break;
      case 'ArrowLeft': if (state.view === 'atlas' && !state.demo) { const i = LANDMARKS.indexOf(state.selectedLm); selectLandmark(LANDMARKS[(i + 26) % 27], true); } break;
      case 'ArrowRight': if (state.view === 'atlas' && !state.demo) { const i = LANDMARKS.indexOf(state.selectedLm); selectLandmark(LANDMARKS[(i + 1) % 27], true); } break;
    }
  });
  window.addEventListener('resize', () => { world.camera.aspect = innerWidth / innerHeight; world.camera.updateProjectionMatrix(); world.renderer.setSize(innerWidth, innerHeight, false); });
}
function openHelp() {
  const pop = $('#popPanel'); pop.dataset.kind = 'help'; closeChat(); closePanels();
  pop.innerHTML = `<div class="pop-h"><div><b>快捷键与数据说明</b><span>操作指南 · 数据来源 · 演示声明</span></div><button data-close><svg class="ico"><use href="#i-close"/></svg></button></div>
    <div class="help-grid">${[['V', '管网 / 看板 / 风貌切换'], ['H', '回到管网总览'], ['P', '27 组地标列表'], ['R', '管网巡线路线'], ['L', '空间图层'], ['W', '街道漫步'], ['S', '日照分析'], ['B', '纯白膜视图'], ['G', '数字孪生视图'], ['U', '管网专题开关'], ['T', '管网一键演示'], ['A', '管网智能体'], ['M', '测距'], ['N', '昼 / 夜切换'], ['F', '全屏'], ['/', '搜索管段 / 场站 / 地标'], ['← →', '城市风貌下切换地标'], ['Esc', '关闭弹层 / 退出模式']].map(([k, v]) => `<div class="hk"><kbd>${k}</kbd><span>${v}</span></div>`).join('')}</div>
    <div class="p-sec"><h4>地下管网（专题主体）</h4><p class="p-note" style="font-size:11px">管段沿真实 OSM 道路生成（${PIPE_DATA.segments.length} 段、${fmtNum(PIPE_DATA.manholes.length)} 座检查井、${PIPE_DATA.facilities.length} 处场站），管径与埋深做了视觉放大。规模指标与设施名称参考《长春市城市给水工程专项规划（2026—2035年）》《长春市城市排水工程专项规划（2024—2035年）》《长春市城市燃气专项规划（2026—2035年）》征求意见稿。管网位置、属性、CCTV/QV 画面与缺陷均为演示数据，不代表竣工测绘成果。供水、污水、雨水、燃气、检查井、场站与流向均可在左侧“管网图层”面板单独开关。管网粗细随视角远近自动调整，并按管径 DN 体现粗细差异、按管材区分色调；顶部“专题”导航可进入燃气管网泄漏监测、供水管网漏损控制、排水管网效能诊断三大专题，地图沿用数字孪生底座，仅切换对应管网图层与专题组件内容；点击总览中四张管网卡片可进入“供水漏损精准化治理、燃气安全监测智慧化、污水治理提质增效、排水防涝治理”四个业务二级页面。</p></div>
    <div class="p-sec"><h4>城市底座与地标</h4><p class="p-note" style="font-size:11px">建筑、道路、水系、绿地与轨道几何来自 © OpenStreetMap contributors（ODbL 1.0）；地形采用 SRTM 30m 实测高程（Copernicus / NASA SRTM，经 OpenTopoData 采样）；地表影像为 Esri World Imagery 卫星底图。楼高优先采用 OSM 登记的 height / building:levels（校准样本 ${fmtNum(CITY.stats.calibrated)} 栋），缺失部分按建筑类型先验与邻近样本 KNN 估算，共 ${fmtNum(CITY.stats.buildings)} 栋建筑体块。27 组地标按公开地图足迹、登记高度与照片资料程序化重建，外观细节与部分高度为估算。</p></div>
    <div class="p-sec"><h4>关于 1:500 / 1:1000 测绘资料</h4><p class="p-note" style="font-size:11px">DLG、DOM、1:500/1:1000 地形图及管线竣工图属于非公开测绘成果，无法直接获取。本演示以 OpenStreetMap 几何、SRTM 实测高程、卫星影像和长春市给水/排水/燃气专项规划（征求意见稿）公开指标替代，并按真实道路走向生成示意管网；二环外缺失建筑体块采用类型先验与邻近样本估算补齐。</p></div>
    <div class="p-sec"><h4>声明</h4><p class="p-note" style="font-size:11px">本页面为长春市城市地下管网数字孪生演示沙盘；管网属性、检测结论、运营看板中的压力/流量/液位/负荷/告警等指标均为模拟数据；日照分析基于真实太阳轨迹与建筑高度栅格计算，结果仅用于演示。</p></div>`;
  pop.classList.add('on'); pop.querySelector('[data-close]').addEventListener('click', closePop);
}
function zoom(f) { const dir = world.camera.position.clone().sub(world.controls.target); const d = clamp(dir.length() * f, world.controls.minDistance, world.controls.maxDistance); dir.setLength(d); world.camera.position.copy(world.controls.target).add(dir); world.controls.update(); }
function toggleFull() { if (!document.fullscreenElement) document.documentElement.requestFullscreen?.(); else document.exitFullscreen?.(); }

/* =========================================================
   渲染循环
   ========================================================= */
const clock = new THREE.Clock();
function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, clock.getDelta()); const t = clock.elapsedTime;
  world.update(dt); if (state.walk) walk.update(dt);
  pipeLayer.update(dt, t);
  kit.update(t, state.solar ? 0 : world.night);
  if (state.solar) { world.wallMat.emissiveIntensity = 0; world.glassMat.emissiveIntensity = 0; }
  labelLayer.update();
  if (selGroup.visible) { const s = 1 + 0.06 * Math.sin(t * 2.4); selRing.scale.set(s, s, 1); selRing.rotation.z = t * 0.25; selBeam.material.opacity = 0.032 + 0.018 * Math.sin(t * 1.8); }
  if (state.view === 'ops') dashboard.update(dt);
  if (drainDetail && drainDetail.group.visible) drainDetail.update(t);
  if (t - mmClock > 0.09) { mmClock = t; if (state.view !== 'ops' && state.view !== 'topic') minimap.draw(); }
  world.renderer.render(world.scene, world.camera);
}

/* minimap 在 boot 内创建，这里延迟构造包装 */
const _origBoot = boot;
boot().catch(err => { console.error(err); $('#ldText').textContent = '启动失败：' + err.message; });
