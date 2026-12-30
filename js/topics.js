import { terrainY } from './core.js';

/** 三大专题页面配置：地图沿用数字孪生底座，仅切换管网图层与专题组件内容 */
export const TOPIC_CFG = {
  gas: { title: '燃气管网泄漏监测', short: '燃气泄漏监测', sys: ['RQ'], color: '#ffcc33', tag: '城市生命线 · 燃气安全专题', sub: '门站与调压站 · 高压环线 · 甲烷在线监测 · 第三方施工防护 · 应急调度' },
  water: { title: '供水管网漏损控制', short: '供水漏损控制', sys: ['JS'], color: '#3fa9ff', tag: '城市生命线 · 供水漏损专题', sub: 'DMA 分区计量 · 夜间最小流量 · 压力调控 · 卫星探漏 · 漏损闭环' },
  drain: { title: '排水管网效能诊断', short: '排水效能诊断', sys: ['WS', 'YS'], color: '#2ec4b6', tag: '城市生命线 · 排水效能专题', sub: '管点与附属设施 3D 模型 · 管段纵剖面 · 满管与淤积诊断 · 厂网联调' },
};

const segsOf = (sys) => window.PIPE_DATA.segments.filter(s => s.sys === sys);
const byRisk = (list, n = 4) => list.slice().sort((a, b) => ((b.status === 'warning') - (a.status === 'warning')) || (b.risk - a.risk)).slice(0, n);
const bars = (rows) => `<div class="bars">${rows.map(([n, v, t]) => `<div class="bar-row"><span>${n}</span><i><u style="width:${v}%"></u></i><b>${t}</b></div>`).join('')}</div>`;
const env = (rows) => `<div class="env-grid">${rows.map(([k, v, u]) => `<div><span>${k}</span><b>${v}<em>${u || ''}</em></b></div>`).join('')}</div>`;
const segRows = (list) => `<div class="spot-list">${list.map(s => `<div class="spot-row tv-row" data-tseg="${s.id}"><span class="sr-name">${s.id} · ${s.road} · DN${s.dn}</span><span class="sr-num">${s.risk}</span><span class="sr-tag ${s.status === 'warning' ? 'hi' : s.status === 'attention' ? 'mid' : 'lo'}">${s.status === 'warning' ? '预警' : s.status === 'attention' ? '关注' : '正常'}</span></div>`).join('')}</div>`;
const facRows = (list) => `<div class="spot-list">${list.map(f => `<div class="spot-row" data-tfac="${f.id}"><span class="sr-name">${f.name}</span><span class="sr-num">${f.cap}</span><span class="sr-tag lo">${f.status}</span></div>`).join('')}</div>`;
const alerts = (rows) => `<div class="alert-list">${rows.map(([lv, time, title, sub, segId]) => `<div class="alert-row ${lv} tv-alert" ${segId ? `data-tseg="${segId}"` : ''}><i></i><div class="ar-main"><b>${title}</b><span>${sub}</span></div><em>${time}</em></div>`).join('')}</div>`;

function spark(points, color, w = 340, h = 76) {
  const mn = Math.min(...points), mx = Math.max(...points), pad = 4;
  const xy = points.map((v, i) => [pad + i * (w - pad * 2) / (points.length - 1), h - 8 - (v - mn) / (mx - mn || 1) * (h - 22)]);
  const line = xy.map(p => p.map(n => n.toFixed(1)).join(',')).join(' ');
  const area = `${pad},${h - 6} ${line} ${w - pad},${h - 6}`;
  const dots = xy.map(([x, y]) => `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="1.8" fill="${color}"/>`).join('');
  return `<svg class="tv-spark" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none"><defs><linearGradient id="tg-${color.replace('#', '')}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${color}" stop-opacity=".32"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></linearGradient></defs>${[.25, .5, .75].map(f => `<line x1="0" x2="${w}" y1="${h * f}" y2="${h * f}" stroke="rgba(255,255,255,.07)" stroke-width="1"/>`).join('')}<polygon points="${area}" fill="url(#tg-${color.replace('#', '')})"/><polyline points="${line}" fill="none" stroke="${color}" stroke-width="1.8" stroke-linejoin="round"/>${dots}</svg>`;
}

/* ============================ 燃气泄漏监测 ============================ */
function gasHTML() {
  const d = window.PIPE_DATA, rq = segsOf('RQ'), fac = d.facilities.filter(f => f.type === 'gas');
  const risk = byRisk(rq, 4), warn = rq.filter(s => s.status === 'warning')[0] || risk[0];
  const hz = [['管道腐蚀', 1], ['第三方施工破坏', 1], ['阀井积水', 1], ['设备老化', 1], ['法兰渗漏', 1], ['占压管线', 1], ['阴极保护失效', 1], ['安全间距不足', 1], ['警示牌缺失', 2]];
  const maxHz = Math.max(...hz.map(x => x[1]));
  return {
    left: `
      <div class="card glass">
        <div class="card-h"><h3>燃气安全风险评估 · 四色图</h3><em>风险区 10 处</em></div>
        <div class="tv-four"><div class="f-red"><b>3</b><span>红色区</span><i>高风险</i></div><div class="f-org"><b>3</b><span>橙色区</span><i>较高风险</i></div><div class="f-yel"><b>3</b><span>黄色区</span><i>一般风险</i></div><div class="f-blu"><b>1</b><span>蓝色区</span><i>低风险</i></div></div>
        <div class="tv-sub">重点风险管段 · 点击定位</div>
        ${segRows(risk)}
      </div>
      <div class="card glass">
        <div class="card-h"><h3>隐患管理 · 分级统计</h3><em>总数 10 · 整改率 20%</em></div>
        ${bars(hz.map(([n, v]) => [n, Math.round(v / maxHz * 100), v + ' 处']))}
        <div class="tv-stats"><span>已整改 <b>2</b></span><span>整改中 <b>6</b></span><span>待处理 <b>2</b></span><span>整改率 <b>20%</b></span></div>
      </div>
      <div class="card glass">
        <div class="card-h"><h3>管网运行压力与流量</h3><em>实时 · 模拟</em></div>
        ${env([['管网压力', '0.26', 'MPa'], ['门站出站压力', '0.68', 'MPa'], ['瞬态流量', '8,420', 'Nm³/h'], ['甲烷浓度', '0.18', '%LEL'], ['阀井液位', '12', 'cm'], ['设备在线率', '98.6', '%']])}
        <div class="tv-sub">高压环线与中压干管运行负荷</div>
        ${bars([['解放大路中压干管', 68, '0.28 MPa'], ['人民大街中压干管', 62, '0.26 MPa'], ['北环高压环线 DN800', 56, '0.68 MPa'], ['万宝门站出站', 68, '0.68 MPa'], ['东环调压站负荷', 54, '54%']])}
      </div>
      <div class="card glass tv-act-card">
        <div class="tv-actions"><button class="btn-gold" data-tact="inspect">进入管道内部巡检</button><button class="btn-ghost" data-tact="isolate">仅看燃气管网</button><button class="btn-ghost" data-tact="close">← 返回管网总览</button></div>
        <p class="tv-note">燃气管段压力、流量、甲烷浓度与预警为演示数据；门站、调压站名称与数量参考《长春市城市燃气专项规划（2026—2035年）》征求意见稿。</p>
      </div>`,
    right: `
      <div class="card glass">
        <div class="card-h"><h3>实时泄漏预警</h3><em><i class="rec-dot"></i>近 24h · 8 条</em></div>
        ${alerts([
          ['warn', '09:41', '橙 · 燃气浓度超标', '解放大路中段 · 处置中', warn.id],
          ['warn', '09:38', '红 · 压力异常', '万宝门站出站压力波动 · 处置中', (rq.find(s => s.road.includes('万宝')) || risk[0]).id],
          ['mid', '09:30', '黄 · 疑似泄漏', '红旗街小区 3 号楼 · 已派单', (rq.find(s => s.road.includes('红旗')) || risk[1] || warn).id],
          ['ok', '09:12', '蓝 · 设备离线', '一汽城市门站 · 已恢复', (risk[2] || warn).id],
          ['mid', '08:56', '黄 · 流量波动', '洋浦城市门站 · 处置中', (risk[3] || warn).id],
        ])}
      </div>
      <div class="card glass">
        <div class="card-h"><h3>门站与调压站运行</h3><em>点击定位 · ${fac.length} 座</em></div>
        ${facRows(fac)}
      </div>
      <div class="card glass">
        <div class="card-h"><h3>应急资源调度</h3><em>在线 51 / 54</em></div>
        ${env([['抢修车', '26/28', '辆'], ['应急指挥车', '6/6', '辆'], ['消防车', '11/12', '辆'], ['救护车', '8/8', '辆'], ['燃气抢险队', '14', '支'], ['消防 / 医疗 / 公安', '24', '支']])}
        <div class="tv-sub">泄漏监测与防控措施</div>
        <div class="tv-measures"><div class="tv-measure"><i>1</i><span>重点路段部署激光甲烷监测与可燃气体探头，联动阀井、调压站报警。</span></div><div class="tv-measure"><i>2</i><span>高压环线双环供气、互联互通，门站与调压站压力 / 流量在线监测。</span></div><div class="tv-measure"><i>3</i><span>第三方施工区域管线交底、旁站监护与智能井盖位移告警。</span></div></div>
      </div>`,
    kpi: kpiHTML({ label: '高压环线里程', note: '规划', num: d.stats.RQ.planKm, unit: 'km', subLabel: '设备在线率', subNum: '98.6%', subPct: 98.6,
      items: [['门站', '11', '座'], ['高压调压站', '9', '座'], ['管道燃气用户', '428,650', '户'], ['今日供气', '186.4', '万 Nm³']],
      chartTitle: '近 12 月供气量趋势', unit: '万 Nm³', color: '#ffcc33', points: [128, 132, 121, 118, 124, 131, 138, 145, 152, 160, 172, 186], min: 110, max: 190 }),
  };
}

/* ============================ 供水漏损控制 ============================ */
function waterHTML() {
  const d = window.PIPE_DATA, js = segsOf('JS'), fac = d.facilities.filter(f => f.type === 'water');
  const risk = byRisk(js, 4), warn = js.filter(s => s.status === 'warning')[0] || risk[0];
  return {
    left: `
      <div class="card glass">
        <div class="card-h"><h3>DMA 分区漏损率排行</h3><em>分区计量 · 演示</em></div>
        ${bars([['南关 · 人民大街 DMA', 88, '14.2%'], ['朝阳 · 红旗街 DMA', 78, '12.6%'], ['宽城 · 站前 DMA', 73, '11.8%'], ['绿园 · 春城 DMA', 58, '9.4%'], ['二道 · 东盛 DMA', 50, '8.1%'], ['净月 · 大学城 DMA', 42, '6.8%']])}
        <div class="tv-sub">重点漏损 / 爆管风险管段 · 点击定位</div>
        ${segRows(risk)}
      </div>
      <div class="card glass">
        <div class="card-h"><h3>夜间最小流量（NFM）分析</h3><em>DMA 案例</em></div>
        <div class="tv-cases">
          <div class="tv-case"><b>花园新村 DMA</b><span>夜间最小流量 <em>45 → 5 t/h</em> · 定位并修复漏点</span></div>
          <div class="tv-case"><b>风华天城小区</b><span>漏耗率 <em>35% → 5%</em> · 修复 3 处漏点、排除 4 处阀门故障</span></div>
          <div class="tv-case"><b>新城花园 / 联盟新苑</b><span>DMA 实时监测 + 现场听漏，夜间最小流量持续回落</span></div>
        </div>
        ${spark([42, 38, 35, 29, 22, 15, 9, 6, 5, 5], '#3fa9ff', 340, 58)}
        <div class="tv-axis"><span>治理前</span><span>夜间最小流量 7 日趋势</span><span>治理后</span></div>
      </div>
      <div class="card glass">
        <div class="card-h"><h3>漏损检测技术矩阵</h3><em>全面“听诊”</em></div>
        <div class="tv-tech">
          <div><i class="t-blue"></i><b>噪声记录仪</b><span>24h 监听管道流水音，数据回传 APP 分析 · 860 台</span></div>
          <div><i class="t-cyan"></i><b>听漏仪 / 电子测漏仪</b><span>重点路段与老旧管网定期巡检、精准定位 · 120 套</span></div>
          <div><i class="t-gold"></i><b>卫星探漏</b><span>长波段雷达卫星提取土壤含水量差异，疑似点位缩小至半径 150m · 285 km² 扫描</span></div>
          <div><i class="t-green"></i><b>流量计 / 压力传感器</b><span>分区边界与关键节点实时监测，结合智能远传水表 · 42.8 万只</span></div>
        </div>
      </div>
      <div class="card glass tv-act-card">
        <div class="tv-actions"><button class="btn-gold" data-tact="inspect">进入管道内部巡检</button><button class="btn-ghost" data-tact="isolate">仅看供水管网</button><button class="btn-ghost" data-tact="close">← 返回管网总览</button></div>
        <p class="tv-note">漏损控制技术路径参考住建部《漏水“显形” 安全“智控”——供水管网漏损精准化治理观察》（中国建设报 2025-04-17）；指标与告警为演示数据。</p>
      </div>`,
    right: `
      <div class="card glass">
        <div class="card-h"><h3>漏损预警与疑似点位</h3><em><i class="rec-dot"></i>卫星探漏 · DMA 告警</em></div>
        ${alerts([
          ['warn', '02:40', '红 · DMA 夜间流量突增', '南关 · 人民大街 DMA 夜间最小流量 42 t/h', warn.id],
          ['warn', '09:15', '橙 · 卫星探漏疑似点位', '南关区人民大街南段 · 半径 120m · 待现场核查', (risk[1] || warn).id],
          ['mid', '08:50', '黄 · 老旧管网暗漏', '朝阳区红旗街片区 · 噪声记录仪异常', (risk[2] || warn).id],
          ['ok', '08:20', '蓝 · 压力波动', '绿园 · 春城 DMA 压力 0.24 MPa · 已恢复', (risk[3] || warn).id],
          ['mid', '07:55', '黄 · 夜间最小流量偏高', '宽城 · 站前 DMA · 已派发听漏工单', (risk[0] || warn).id],
        ])}
      </div>
      <div class="card glass">
        <div class="card-h"><h3>供水运行监测</h3><em>物联感知 · 模拟</em></div>
        ${env([['管网压力', '0.32', 'MPa'], ['瞬时流量', '18,640', 'm³/h'], ['夜间最小流量', '3,240', 'm³/h'], ['漏损率', '8.6', '%'], ['设备在线率', '98.2', '%'], ['今日供水', '96.8', '万 m³']])}
        <div class="tv-sub">DMA 漏损治理闭环</div>
        <div class="tv-steps"><span>监测发现</span><i>→</i><span>DMA 分析</span><i>→</i><span>卫星 / 听漏定位</span><i>→</i><span>派单修复</span><i>→</i><span>复测闭环</span></div>
      </div>
      <div class="card glass">
        <div class="card-h"><h3>供水场站运行</h3><em>点击定位 · ${fac.length} 处</em></div>
        ${facRows(fac)}
      </div>
      <div class="card glass">
        <div class="card-h"><h3>漏损控制措施</h3><em>分区计量 + 压力管理</em></div>
        <div class="tv-measures"><div class="tv-measure"><i>1</i><span>DMA 分区计量：1,286 个独立计量区，夜间最小流量在线分析，异常分区自动派单。</span></div><div class="tv-measure"><i>2</i><span>压力调控：31 座区域加压站恒压供水，降低管网背景漏损与爆管风险。</span></div><div class="tv-measure"><i>3</i><span>老旧管网改造 + 噪声记录仪 / 卫星探漏，建立“巡检找漏洞”与修复复测闭环。</span></div></div>
      </div>`,
    kpi: kpiHTML({ label: '供水管网漏损率', note: '目标 ≤ 9%', num: '8.6', unit: '%', subLabel: '较上年下降', subNum: '1.4 个百分点', subPct: 78,
      items: [['规划管网里程', d.stats.JS.planKm.toLocaleString(), 'km'], ['DMA 分区', '1,286', '个'], ['在线流量计', '2,460', '台'], ['噪声记录仪', '860', '台']],
      chartTitle: '近 12 月漏损率趋势', unit: '%', color: '#3fa9ff', points: [10.8, 10.5, 10.2, 10.0, 9.8, 9.5, 9.3, 9.1, 8.9, 8.8, 8.7, 8.6], min: 8, max: 11 }),
  };
}

/* ============================ 排水效能诊断 ============================ */
function drainHTML() {
  const d = window.PIPE_DATA, ws = segsOf('WS'), ys = segsOf('YS'), segs = [...ws, ...ys];
  const demo = d.segments.find(s => s.id === d.demoId) || ws[0];
  const risk = [demo, ...segs.filter(s => s.id !== demo.id)].sort((a, b) => ((b.status === 'warning') - (a.status === 'warning')) || (b.risk - a.risk)).slice(0, 5);
  const fac = d.facilities.filter(f => f.type === 'sewage');
  const parts = [
    ['well', '检查井井体', '井盖 Φ700 球墨铸铁 · 井脖 Φ700×1.2m · 井室 Φ1.5m×2.2m'],
    ['valve', '阀门', 'DN200–400 软密封闸阀 · 阀体 / 法兰 / 阀杆 / 手轮'],
    ['hydrant', '消防栓', 'SS100/65-1.6 地上式 · 栓体 / 阀盖 / 双出水口'],
    ['light', '路灯', '10–12m 双臂路灯 · 灯杆 / 悬臂 / 灯头'],
    ['box', '交接箱', '1,200×800×1,600 通信交接箱 · 基础 / 箱体 / 箱门'],
  ];
  return {
    left: `
      <div class="card glass">
        <div class="card-h"><h3>排水系统效能概览</h3><em>污水 + 雨水</em></div>
        ${env([['污水管网', d.stats.WS.planKm.toLocaleString(), 'km'], ['雨水管网', d.stats.YS.planKm.toLocaleString(), 'km'], ['污水厂负荷', '78', '%'], ['泵站液位', '3.2', 'm'], ['雨水管充满度', '62', '%'], ['汛前清疏率', '86', '%']])}
        <div class="tv-sub">重点干管与泵站运行负荷</div>
        ${bars([['人民大街污水干管', 76, '76%'], ['北郊污水处理厂', 82, '82%'], ['站前污水泵站', 68, '68%'], ['人民大街雨水干管', 78, '78%'], ['站前下凹桥泵站', 72, '72%']])}
      </div>
      <div class="card glass">
        <div class="card-h"><h3>管点与附属设施 3D 模型</h3><em>点击开关 · 场景实时显示</em></div>
        <div class="tv-parts">${parts.map(([k, n, s]) => `<div class="tv-part on" data-tpart="${k}"><span class="tvp-sw"></span><div><b>${n}</b><em>${s}</em></div></div>`).join('')}</div>
        <p class="tv-note" style="margin:6px 0 0">井体由井盖、井脖、井室三部分组成：井盖加载标准规格模型后按现场调整缩放、位移与旋转矩阵；阀门、消防栓、路灯、交接箱按不同规格分别建模。地下井体与附属设施按 2.2× 示意放大。</p>
      </div>
      <div class="card glass">
        <div class="card-h"><h3>管段纵剖面图</h3><em id="tvProfileMeta">${demo.id} · DN${demo.dn}</em></div>
        <div id="tvProfile" class="tv-profile">${profileSvg(demo)}</div>
        <p class="tv-note" style="margin:5px 0 0">按真实地面高程（DEM 采样）与管底标高换算绘制；点击右侧预警或重点管段可切换剖面。</p>
      </div>
      <div class="card glass tv-act-card">
        <div class="tv-actions"><button class="btn-gold" data-tact="inspect">进入管道内部巡检 · ${demo.id}</button><button class="btn-ghost" data-tact="isolate">仅看排水管网</button><button class="btn-ghost" data-tact="close">← 返回管网总览</button></div>
      </div>`,
    right: `
      <div class="card glass">
        <div class="card-h"><h3>排水效能诊断预警</h3><em><i class="rec-dot"></i>满管 / 淤积 / 缺陷</em></div>
        ${alerts([
          ['warn', '09:36', '红 · 树根侵入 3 级', `${demo.id} 人民大街 DN${demo.dn} · 结垢 22% · 接口渗漏`, demo.id],
          ['warn', '09:20', '橙 · 雨水干管高充满度', '人民大街雨水干管 · 充满度 78% · 液位接近管顶', (byRisk(ys, 2)[0] || demo).id],
          ['mid', '08:58', '黄 · 管段淤积', '同志街雨水管 · 淤积 34% · 已列入汛前清疏', (byRisk(ys, 3)[1] || demo).id],
          ['ok', '08:32', '蓝 · 泵站液位', '东盛污水泵站液位 61% · 运行正常', (byRisk(ws, 3)[1] || demo).id],
          ['mid', '08:10', '黄 · 下凹桥区积水警戒', '站前下凹桥泵站 · 液位预警线管理', (byRisk(ws, 4)[2] || demo).id],
        ])}
      </div>
      <div class="card glass">
        <div class="card-h"><h3>重点管段 · 点击切换剖面</h3><em>诊断结论 · 风险评分</em></div>
        ${segRows(risk)}
      </div>
      <div class="card glass">
        <div class="card-h"><h3>污水处理厂与泵站</h3><em>点击定位 · ${fac.length} 处</em></div>
        ${facRows(fac)}
      </div>
      <div class="card glass">
        <div class="card-h"><h3>诊断结论与治理建议</h3><em>厂网一体 · 一点一策</em></div>
        <div class="tv-measures"><div class="tv-measure"><i>1</i><span>清疏修复：淤积超过 30% 的管段优先清疏，树根侵入、结垢与接口渗漏分类修复并 CCTV 复检。</span></div><div class="tv-measure"><i>2</i><span>厂网联调：34 座污水处理厂与 37 座污水泵站削峰填谷，雨季前预降液位、严控溢流。</span></div><div class="tv-measure"><i>3</i><span>下凹桥区：25 座下凹桥泵站双电源、液位联控与积水警戒线管理，18 处易涝点“一点一策”。</span></div></div>
      </div>`,
    kpi: kpiHTML({ label: '排水管网总里程', note: '污水 + 雨水', num: (d.stats.WS.planKm + d.stats.YS.planKm).toLocaleString(), unit: 'km', subLabel: '厂网联调率', subNum: '92%', subPct: 92,
      items: [['污水处理厂', '34', '座'], ['污水泵站', '37', '座'], ['雨水泵站', '29', '座'], ['易涝积水点', '18', '处']],
      chartTitle: '近 7 日污水厂负荷 / 泵站液位', unit: '%', color: '#2ec4b6', points: [68, 72, 70, 75, 73, 78, 76, 74], min: 60, max: 85 }),
  };
}

function kpiHTML(o) {
  return `<div class="kpi-main"><div class="kpi-label">${o.label} <em>${o.note}</em></div><div class="kpi-num"><b>${o.num}</b><span>${o.unit}</span></div><div class="kpi-sub"><span>${o.subLabel} <b>${o.subNum}</b></span><i class="mini-bar"><u style="width:${o.subPct}%"></u></i></div></div>
    <div class="kpi-items">${o.items.map(([k, v, u]) => `<div><span>${k}</span><b>${v}</b><em>${u}</em></div>`).join('')}</div>
    <div class="kpi-chart"><div class="kc-head"><span>${o.chartTitle}</span><i style="--c:${o.color}">实时</i><i class="lg-pred">预测</i></div>${spark(o.points, o.color, 660, 150)}</div>`;
}

/** 渲染专题页面到 #topicView */
export function renderTopic(key) {
  const el = document.getElementById('topicView'); if (!el) return;
  const data = key === 'gas' ? gasHTML() : key === 'water' ? waterHTML() : drainHTML();
  el.innerHTML = `<aside class="col col-l">${data.left}</aside><aside class="col col-r">${data.right}</aside><div class="kpi-bar glass">${data.kpi}</div>`;
}

/** 排水专题管段纵剖面 SVG：按真实地面高程与管底标高换算 */
export function profileSvg(seg) {
  if (!seg) return '';
  const mid = seg._mid || { x: (seg.p[0] + seg.p[seg.p.length - 2]) / 2, z: (seg.p[1] + seg.p[seg.p.length - 1]) / 2 };
  const gMid = 180 + terrainY(mid.x, mid.z);
  const invMid = gMid - seg.depth - seg.dn / 2000;
  const drop = (seg.slope || 0.2) / 100 * (seg.len || 50);
  const gUp = gMid + 0.10, gDn = gMid - 0.12, invUp = invMid + drop / 2, invDn = invMid - drop / 2;
  const s = 14, topY = 46;
  const yG = (g) => topY + (gMid - g) * s;
  const yI = (inv) => yG(inv);
  const half = Math.max(4, (seg.dn / 1000) * s);
  const xU = 66, xD = 232;
  const ygU = yG(gUp), ygD = yG(gDn), yiU = yI(invUp), yiD = yI(invDn);
  const bottomU = yiU + 2.1 * s, bottomD = yiD + 2.1 * s;
  const color = seg.sys === 'WS' ? '#d08a55' : '#2ec4b6';
  const groundPts = `0,${ygU - 6} ${xU - 24},${ygU - 2} ${xU - 18},${ygU} ${xD + 18},${ygD} ${xD + 24},${ygD - 2} 300,${ygD - 8} 300,${ygD + 2} ${xD + 18},${ygD + 4} ${xU - 18},${ygU + 4} 0,${ygU + 2}`;
  const pipePts = `${xU},${yiU - half} ${xD},${yiD - half} ${xD},${yiD + half} ${xU},${yiU + half}`;
  const waterTopU = yiU + half * 0.35, waterTopD = yiD + half * 0.35;
  const waterPts = `${xU},${waterTopU} ${xD},${waterTopD} ${xD},${yiD + half} ${xU},${yiU + half}`;
  const well = (x, yg, yi, bottom, name) => `<g><rect x="${x - 16}" y="${yg - 3}" width="32" height="${bottom - yg + 3}" rx="3" fill="rgba(120,132,144,.22)" stroke="rgba(210,222,232,.35)" stroke-width="1"/><rect x="${x - 9}" y="${yg - 3}" width="18" height="${Math.max(8, yi - yg - 6)}" fill="rgba(168,178,188,.45)" stroke="rgba(230,238,244,.5)" stroke-width=".8"/><rect x="${x - 13}" y="${yg - 7}" width="26" height="5" rx="1.5" fill="#2b3036" stroke="#8b97a3" stroke-width=".8"/><rect x="${x - 16}" y="${yi - 10}" width="32" height="${Math.max(10, bottom - yi + 10)}" rx="3" fill="rgba(150,112,78,.38)" stroke="${color}" stroke-opacity=".55" stroke-width=".8"/><text x="${x}" y="14" text-anchor="middle" fill="#dbe4ec" font-size="8.5">${name}</text></g>`;
  const dimX = 32;
  return `<svg viewBox="0 0 300 186" xmlns="http://www.w3.org/2000/svg" font-family="Microsoft YaHei, sans-serif">
    <defs><pattern id="tp-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><line x1="0" y1="0" x2="0" y2="6" stroke="rgba(160,175,190,.35)" stroke-width="1"/></pattern></defs>
    <rect x="0" y="0" width="300" height="186" fill="rgba(7,12,18,.25)"/>
    <polygon points="${groundPts}" fill="url(#tp-hatch)"/>
    <line x1="0" y1="${ygU}" x2="${xU - 18}" y2="${ygU}" stroke="rgba(200,214,228,.75)" stroke-width="1.2"/>
    <line x1="${xD + 18}" y1="${ygD}" x2="300" y2="${ygD - 6}" stroke="rgba(200,214,228,.75)" stroke-width="1.2"/>
    ${well(xU, ygU, yiU, bottomU, '上游检查井')}${well(xD, ygD, yiD, bottomD, '下游检查井')}
    <polygon points="${pipePts}" fill="rgba(20,28,38,.88)" stroke="${color}" stroke-width="1.6"/>
    ${seg.sys === 'WS' || seg.sys === 'YS' ? `<polygon points="${waterPts}" fill="${color}" fill-opacity=".32"/>` : ''}
    <line x1="${xU}" y1="${yiU}" x2="${xD}" y2="${yiD}" stroke="${color}" stroke-opacity=".7" stroke-width=".8" stroke-dasharray="4 3"/>
    <line x1="${dimX}" y1="${ygU}" x2="${dimX}" y2="${yiU}" stroke="rgba(242,193,78,.75)" stroke-width="1"/>
    <line x1="${dimX - 4}" y1="${ygU}" x2="${dimX + 4}" y2="${ygU}" stroke="rgba(242,193,78,.75)" stroke-width="1"/>
    <line x1="${dimX - 4}" y1="${yiU}" x2="${dimX + 4}" y2="${yiU}" stroke="rgba(242,193,78,.75)" stroke-width="1"/>
    <text x="${dimX - 4}" y="${(ygU + yiU) / 2}" fill="#ffd97a" font-size="8.5" text-anchor="middle" transform="rotate(-90 ${dimX - 4} ${(ygU + yiU) / 2})">埋深 ${seg.depth} m</text>
    <text x="${xU + 20}" y="${yiU - half - 8}" fill="#dbe4ec" font-size="9">DN${seg.dn} · ${seg.material}</text>
    <text x="${xD - 6}" y="${yiD + half + 13}" fill="#9eabb9" font-size="8.5" text-anchor="end">i=${seg.slope}% · L=${seg.len}m</text>
    <text x="8" y="176" fill="#c7d2dd" font-size="9">地面 ${gMid.toFixed(2)}m</text>
    <text x="106" y="176" fill="#ffd97a" font-size="9">管底 ${invMid.toFixed(2)}m</text>
    <text x="214" y="176" fill="#c7d2dd" font-size="9">井深 ${(seg.depth + 2.1).toFixed(1)}m</text>
    <g transform="translate(192,34)"><rect x="-2" y="-9" width="7" height="7" fill="#2b3036" stroke="#8b97a3" stroke-width=".7"/><text x="9" y="-2.5" fill="#9eabb9" font-size="8">井盖</text><rect x="30" y="-9" width="7" height="7" fill="rgba(168,178,188,.6)"/><text x="41" y="-2.5" fill="#9eabb9" font-size="8">井脖</text><rect x="62" y="-9" width="7" height="7" fill="rgba(150,112,78,.6)"/><text x="73" y="-2.5" fill="#9eabb9" font-size="8">井室</text></g>
  </svg>`;
}

/** 更新排水专题剖面 */
export function updateProfile(seg) {
  const el = document.getElementById('tvProfile'); if (!el) return;
  el.innerHTML = profileSvg(seg);
  const meta = document.getElementById('tvProfileMeta');
  if (meta) meta.textContent = `${seg.id} · DN${seg.dn}`;
}
