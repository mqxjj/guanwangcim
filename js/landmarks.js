import * as THREE from 'three';

/* =========================================================
   地标构件库：幕墙塔楼、宫殿、车站、体育场、会展、寺庙、教堂、
   纪念碑、园林、商业综合体…… 27 组长春地标均由下列构件拼装。
   ========================================================= */

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

function facadeTextures(base, win, cols, rows, litRatio, seed, arch = false) {
  const W = 256, H = 256;
  let s = seed || 1;
  const rnd = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
  const map = canvasTex(W, H, (g) => {
    g.fillStyle = base; g.fillRect(0, 0, W, H);
    const grd = g.createLinearGradient(0, 0, 0, H); grd.addColorStop(0, 'rgba(255,255,255,.10)'); grd.addColorStop(1, 'rgba(0,0,0,.12)');
    g.fillStyle = grd; g.fillRect(0, 0, W, H);
    const cw = W / cols, rh = H / rows;
    for (let r = 0; r < rows; r++) {
      g.fillStyle = 'rgba(0,0,0,.10)'; g.fillRect(0, r * rh, W, 1.4);
      for (let c = 0; c < cols; c++) {
        const x = c * cw + cw * 0.20, y = r * rh + rh * 0.18, ww = cw * 0.60, hh = rh * 0.62;
        g.fillStyle = 'rgba(0,0,0,.22)'; g.fillRect(x - 1.5, y - 1.5, ww + 3, hh + 3);
        const wg = g.createLinearGradient(x, y, x + ww, y + hh);
        wg.addColorStop(0, win); wg.addColorStop(0.55, '#22313f'); wg.addColorStop(1, '#0e1720');
        g.fillStyle = wg;
        if (arch) { g.beginPath(); g.moveTo(x, y + hh); g.lineTo(x, y + ww / 2); g.arc(x + ww / 2, y + ww / 2, ww / 2, Math.PI, 0); g.lineTo(x + ww, y + hh); g.closePath(); g.fill(); }
        else g.fillRect(x, y, ww, hh);
        g.fillStyle = 'rgba(255,255,255,.16)'; g.fillRect(x + ww * 0.12, y + 2, 2, hh - 4);
      }
    }
  });
  s = (seed || 1) + 17;
  const emissive = canvasTex(W, H, (g) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
    const cw = W / cols, rh = H / rows;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      if (rnd() > litRatio) continue;
      const x = c * cw + cw * 0.20, y = r * rh + rh * 0.18, ww = cw * 0.60, hh = rh * 0.62;
      const warm = rnd();
      g.fillStyle = warm > 0.82 ? '#bfe3ff' : (warm > 0.5 ? '#ffd89a' : '#ffbf6e');
      g.fillRect(x, y, ww, hh);
    }
  });
  return { map, emissive };
}

export function createLandmarkKit() {
  const kit = { nightMats: [], roofMats: [] };

  const addNight = (mat, day, night) => { kit.nightMats.push({ mat, day, night }); return mat; };
  const std = (color, rough = 0.75, metal = 0.05, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...extra });

  kit.stone = std(0xcfc5b2, 0.86);
  kit.stoneWarm = std(0xd8c9aa, 0.84);
  kit.stoneGray = std(0xa9a79f, 0.88);
  kit.concrete = std(0xb9b7af, 0.9);
  kit.white = std(0xe6e2d8, 0.82);
  kit.brick = std(0x9c5a45, 0.9);
  kit.brickRed = std(0xa54a38, 0.88);
  kit.dark = std(0x2b3036, 0.6, 0.25);
  kit.metal = std(0x8f979e, 0.35, 0.75);
  kit.gold = std(0xd8a23f, 0.32, 0.8);
  kit.red = std(0xb4372c, 0.7);
  kit.roofGreen = std(0x3c6b5d, 0.55, 0.15); kit.roofMats.push(kit.roofGreen);
  kit.roofGold = std(0xc18c35, 0.5, 0.25); kit.roofMats.push(kit.roofGold);
  kit.roofRed = std(0x93382d, 0.62, 0.1); kit.roofMats.push(kit.roofRed);
  kit.roofGray = std(0x59606a, 0.7, 0.1); kit.roofMats.push(kit.roofGray);
  kit.roofSnow = std(0xd9dde2, 0.8, 0.05);
  kit.grass = std(0x4f6b48, 0.95);
  kit.water = std(0x2f6d86, 0.15, 0.45);
  kit.lamp = addNight(std(0xfff0c8, 0.4, 0.1, { emissive: 0xffd07a, emissiveIntensity: 0.25 }), 0.25, 2.2);
  kit.beacon = addNight(std(0xff5a45, 0.4, 0.2, { emissive: 0xff3b2e, emissiveIntensity: 0.6 }), 0.6, 3.0);
  kit.winLit = addNight(std(0x1b2a38, 0.2, 0.5, { emissive: 0xffc478, emissiveIntensity: 0 }), 0, 1.6);

  // 立面贴图材质
  const mkFacade = (base, win, cols, rows, lit, seed, arch = false, rough = 0.8) => {
    const { map, emissive } = facadeTextures(base, win, cols, rows, lit, seed, arch);
    const mat = new THREE.MeshStandardMaterial({ map, emissiveMap: emissive, emissive: 0xffc37a, emissiveIntensity: 0, roughness: rough, metalness: 0.05 });
    return addNight(mat, 0, 1.25);
  };
  kit.facadePalace = mkFacade('#d6c7a8', '#33495a', 12, 6, 0.5, 11, true, 0.86);
  kit.facadeHistoric = mkFacade('#bdb8aa', '#2d4152', 14, 8, 0.45, 23, true, 0.84);
  kit.facadeCivic = mkFacade('#d8d5cb', '#33556e', 16, 8, 0.5, 37, false, 0.78);
  kit.facadeBrick = mkFacade('#9d5b45', '#2b3d4a', 12, 6, 0.42, 41, true, 0.9);
  kit.facadeStation = mkFacade('#c9c0ad', '#2f4659', 22, 5, 0.55, 53, true, 0.86);
  kit.facadeWhite = mkFacade('#e0dcd2', '#31506a', 14, 8, 0.5, 67, false, 0.8);
  kit.facadeModern = mkFacade('#c8c9c6', '#2f5d7d', 18, 7, 0.55, 71, false, 0.72);
  const { map: gMap, emissive: gEm } = facadeTextures('#4d7ea3', '#8fc5e6', 16, 22, 0.42, 91, false);
  kit.glass = new THREE.MeshStandardMaterial({ map: gMap, emissiveMap: gEm, emissive: 0xffcf8a, emissiveIntensity: 0, roughness: 0.18, metalness: 0.62, envMapIntensity: 1.5 });
  addNight(kit.glass, 0, 1.05);
  const { map: g2Map, emissive: g2Em } = facadeTextures('#5a8aa8', '#a8d8f0', 12, 26, 0.38, 97, false);
  kit.glass2 = new THREE.MeshStandardMaterial({ map: g2Map, emissiveMap: g2Em, emissive: 0xffd190, emissiveIntensity: 0, roughness: 0.14, metalness: 0.72, envMapIntensity: 1.7 });
  addNight(kit.glass2, 0, 1.0);
  kit.glassPlain = new THREE.MeshStandardMaterial({ color: 0x3f6b8a, roughness: 0.12, metalness: 0.7, envMapIntensity: 1.6, transparent: true, opacity: 0.92 });
  addNight(kit.glassPlain, 0, 0.25);
  kit.domeGreen = std(0x3b6a58, 0.45, 0.3);

  // 电子屏（动态 Canvas 贴图）
  const sc = document.createElement('canvas'); sc.width = 512; sc.height = 256;
  const sctx = sc.getContext('2d');
  const screenTex = new THREE.CanvasTexture(sc); screenTex.colorSpace = THREE.SRGBColorSpace;
  kit.screen = new THREE.MeshBasicMaterial({ map: screenTex, toneMapped: false });
  let lastScreen = -1;
  const drawScreen = (t) => {
    const W = 512, H = 256, g = sctx;
    const grd = g.createLinearGradient(0, 0, W, H); grd.addColorStop(0, '#08213b'); grd.addColorStop(0.5, '#0c4a6e'); grd.addColorStop(1, '#3b1d55');
    g.fillStyle = grd; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 18; i++) { const h = 30 + 110 * Math.abs(Math.sin(t * 0.9 + i * 0.7)); g.fillStyle = `rgba(120,220,255,${0.10 + 0.1 * Math.sin(i + t)})`; g.fillRect(20 + i * 27, H - h, 16, h); }
    g.fillStyle = 'rgba(255,255,255,.92)'; g.font = 'bold 52px "Microsoft YaHei", sans-serif'; g.fillText('长春 · 数字孪生', 28, 92);
    g.fillStyle = '#ffd166'; g.font = 'bold 26px "Bahnschrift", "Microsoft YaHei", sans-serif'; g.fillText('CHANGCHUN DIGITAL TWIN', 30, 132);
    g.fillStyle = 'rgba(255,255,255,.75)'; g.font = '22px "Microsoft YaHei", sans-serif';
    const msg = '城市运行体征实时在线  ·  地下管网智能感知  ·  净月潭生态监测  ·  一网统管';
    const off = (t * 70) % (g.measureText(msg).width + 600);
    g.fillText(msg, W - off, 190);
    g.fillStyle = 'rgba(255,255,255,.2)'; g.fillRect(28, 212, W - 56, 2);
    g.fillStyle = '#7ee0ff'; g.fillRect(28, 212, (W - 56) * (0.4 + 0.3 * Math.sin(t * 0.6)), 2);
    screenTex.needsUpdate = true;
  };
  drawScreen(0);

  kit.update = (t, night) => {
    if (t - lastScreen > 0.12) { drawScreen(t); lastScreen = t; }
    for (const m of kit.nightMats) m.mat.emissiveIntensity = m.day + (m.night - m.day) * night;
  };
  kit.setSnow = (on) => {
    for (const m of kit.roofMats) { if (!m.userData.baseColor) m.userData.baseColor = m.color.clone(); m.color.copy(m.userData.baseColor); if (on) m.color.lerp(new THREE.Color(0xdde3ea), 0.72); }
  };
  return kit;
}

/* ---------------- 基础几何辅助 ---------------- */
function mesh(geo, mat, x = 0, y = 0, z = 0, ry = 0) {
  const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.y = ry; m.castShadow = true; m.receiveShadow = true; return m;
}
const box = (p, w, h, d, mat, x, y, z, ry = 0) => { const m = mesh(new THREE.BoxGeometry(w, h, d), mat, x, y, z, ry); p.add(m); return m; };
const cyl = (p, rt, rb, h, mat, x, y, z, seg = 16, open = false) => { const m = mesh(new THREE.CylinderGeometry(rt, rb, h, seg, 1, open), mat, x, y, z); p.add(m); return m; };
const cone = (p, r, h, mat, x, y, z, seg = 12) => { const m = mesh(new THREE.ConeGeometry(r, h, seg), mat, x, y, z); p.add(m); return m; };
const sph = (p, r, mat, x, y, z, ws = 16, hs = 12) => { const m = mesh(new THREE.SphereGeometry(r, ws, hs), mat, x, y, z); p.add(m); return m; };
const plane = (p, w, h, mat, x, y, z, ry = 0) => { const m = mesh(new THREE.PlaneGeometry(w, h), mat, x, y, z, ry); p.add(m); return m; };

/** 中式曲面屋顶：四坡，檐口起翘，正脊 + 吻兽 */
function roofChinese(p, w, d, h, mat, x = 0, y = 0, z = 0, opt = {}) {
  const ridgeRatio = opt.ridge ?? 0.42, over = opt.over ?? 1.2, upturn = opt.upturn ?? 1;
  const rings = [
    [w / 2 + over, d / 2 + over, 0],
    [w / 2 * 0.98 + over * 0.35, d / 2 * 0.88, h * 0.16],
    [w / 2 * 0.80, d / 2 * 0.60, h * 0.42],
    [w / 2 * ridgeRatio + (w / 2 * 0.80 - w / 2 * ridgeRatio) * 0.35, d / 2 * 0.28, h * 0.76],
    [w / 2 * ridgeRatio, 0.35, h],
  ];
  const pos = [];
  const ringPts = rings.map(([hw, hd, yy]) => {
    const c = 1.6 * upturn; // 起翘量
    return [
      new THREE.Vector3(-hw - c, yy + (yy === 0 ? 0.55 * upturn : 0), hd + c), new THREE.Vector3(hw + c, yy + (yy === 0 ? 0.55 * upturn : 0), hd + c),
      new THREE.Vector3(hw + c, yy + (yy === 0 ? 0.55 * upturn : 0), -hd - c), new THREE.Vector3(-hw - c, yy + (yy === 0 ? 0.55 * upturn : 0), -hd - c),
    ];
  });
  const quad = (a, b, c, d) => { pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z, a.x, a.y, a.z, c.x, c.y, c.z, d.x, d.y, d.z); };
  for (let r = 0; r < rings.length - 1; r++) {
    for (let s = 0; s < 4; s++) {
      const s2 = (s + 1) % 4;
      quad(ringPts[r][s], ringPts[r][s2], ringPts[r + 1][s2], ringPts[r + 1][s]);
    }
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.computeVertexNormals();
  const m = mesh(geo, mat, x, y, z); p.add(m);
  // 檐口板
  box(p, w + over * 2 + 3.2 * upturn, 0.45, d + over * 2 + 3.2 * upturn, mat, x, y + 0.15, z);
  // 正脊
  const rw = w * ridgeRatio + 2.4;
  box(p, rw, 0.7, 0.8, mat, x, y + h + 0.3, z);
  // 吻兽
  for (const sx of [-1, 1]) {
    const mq = box(p, 0.7, 1.8, 0.8, mat, x + sx * rw / 2, y + h + 1.1, z); mq.rotation.z = sx * 0.3;
  }
  // 四角起翘
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const q = box(p, 0.35, 1.9, 0.35, mat, x + sx * (w / 2 + over + 0.6), y + 1.2, z + sz * (d / 2 + over + 0.6));
    q.rotation.z = -sx * 0.55; q.rotation.x = sz * 0.55;
  }
  return m;
}

/** 四角攒尖顶 */
function roofPyramid(p, w, d, h, mat, x = 0, y = 0, z = 0, opt = {}) {
  const over = opt.over ?? 0.9, upturn = opt.upturn ?? 1;
  const geo = new THREE.ConeGeometry(Math.max(w, d) / 2 * 1.38, h, 4, 4, false);
  // 让檐口微微起翘：手动修改顶点
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const yy = pos.getY(i);
    if (yy < -h * 0.3) { pos.setX(i, pos.getX(i) * 1.06); pos.setZ(i, pos.getZ(i) * 1.06); pos.setY(i, yy + 0.35 * upturn); }
  }
  geo.computeVertexNormals();
  const m = mesh(geo, mat, x, y + h / 2, z); m.rotation.y = Math.PI / 4; m.scale.set(w / Math.max(w, d), 1, d / Math.max(w, d)); p.add(m);
  box(p, w + over * 2, 0.4, d + over * 2, mat, x, y + 0.12, z);
  cone(p, 0.5, 2.2, opt.finial || mat, x, y + h + 1.0, z, 8);
  return m;
}

/** 双坡屋顶（三角棱柱） */
function roofGable(p, w, d, h, mat, x = 0, y = 0, z = 0) {
  const shape = new THREE.Shape(); shape.moveTo(-w / 2, 0); shape.lineTo(w / 2, 0); shape.lineTo(0, h); shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: d, bevelEnabled: false });
  geo.translate(0, 0, -d / 2);
  const m = mesh(geo, mat, x, y, z); p.add(m); return m;
}

/** 穹顶 */
function dome(p, r, mat, x, y, z, scaleY = 1) {
  const m = mesh(new THREE.SphereGeometry(r, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), mat, x, y, z); m.scale.y = scaleY; p.add(m);
  cyl(p, r * 1.04, r * 1.04, 2.2, mat, x, y - 1.1, z, 24); return m;
}

/** 在立面添加窗带（发光/不发光混合） */
function windowBand(p, w, h, rows, cols, x, y, z, ry, kit, litRatio = 0.55, seed = 1) {
  let s = seed;
  const rnd = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
  const cw = w / cols, rh = h / rows;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const mat = rnd() < litRatio ? kit.winLit : kit.glassPlain;
    const m = plane(p, cw * 0.62, rh * 0.56, mat, x - w / 2 + (c + 0.5) * cw, y - h / 2 + (r + 0.5) * rh, z, ry);
    m.castShadow = false;
  }
}

/** 柱廊：返回每根柱的 x 位置 */
function colonnade(p, n, span, h, r, mat, x, y, z, ry = 0) {
  const grp = new THREE.Group(); grp.position.set(x, y, z); grp.rotation.y = ry; p.add(grp);
  for (let i = 0; i < n; i++) {
    const px = -span / 2 + span * i / (n - 1);
    cyl(grp, r, r * 1.08, h, mat, px, h / 2, 0, 12);
    box(grp, r * 2.8, 0.5, r * 2.8, mat, px, 0.25, 0);
    box(grp, r * 2.9, 0.55, r * 2.9, mat, px, h - 0.2, 0);
  }
  return grp;
}

/** 塔楼：幕墙 + 竖向遮阳翼 + 退台塔冠 + 桅杆 */
function buildTower(p, kit, o) {
  const h = o.h, w = o.w || 44, d = o.d || w, style = o.style || 'ifc';
  const podiumH = Math.min(26, h * 0.11);
  // 裙房
  box(p, w * 2.15, podiumH, d * 2.0, kit.facadeModern, 0, podiumH / 2, 0);
  box(p, w * 2.2, 1.0, d * 2.05, kit.dark, 0, podiumH + 0.5, 0);
  // 入口雨棚
  box(p, w * 0.7, 0.8, 8, kit.metal, 0, 5.2, d * 1.05);
  box(p, w * 0.6, 4.4, 0.6, kit.glassPlain, 0, 2.6, d * 1.02);
  // 主塔分段
  let y = podiumH;
  let cw = w, cd = d;
  const tiers = style === 'crland' ? [[0.62, 1.0], [0.20, 0.86], [0.10, 0.72], [0.08, 0.52]] : style === 'baoxin' ? [[0.70, 1.0], [0.16, 0.84], [0.09, 0.62], [0.05, 0.36]] : [[0.68, 1.0], [0.18, 0.84], [0.09, 0.66], [0.05, 0.42]];
  let topY = y;
  tiers.forEach(([frac, shrink], idx) => {
    const th = h * frac * 0.92;
    cw = w * shrink; cd = d * shrink;
    const mat = idx === 0 ? kit.glass : (idx === 1 ? kit.glass2 : kit.glass);
    box(p, cw, th, cd, mat, 0, y + th / 2, 0);
    // 竖向遮阳翼
    const fins = Math.max(3, Math.round(cw / 7));
    for (let i = 0; i <= fins; i++) {
      const fx = -cw / 2 + cw * i / fins;
      for (const sz of [-1, 1]) box(p, 0.45, th, 0.7, kit.metal, fx, y + th / 2, sz * (cd / 2 + 0.3));
    }
    for (let i = 1; i < fins; i++) {
      const fz = -cd / 2 + cd * i / fins;
      for (const sx of [-1, 1]) box(p, 0.7, th, 0.45, kit.metal, sx * (cw / 2 + 0.3), y + th / 2, fz);
    }
    // 水平腰线
    const bands = Math.max(2, Math.round(th / 34));
    for (let b = 0; b <= bands; b++) {
      const by = y + th * b / bands;
      box(p, cw + 1.2, 0.55, cd + 1.2, kit.dark, 0, by, 0);
    }
    topY = y + th; y += th;
  });
  // 塔冠
  const crownH = h - topY - (style === 'crland' ? 18 : 10);
  if (style === 'crland') {
    // 灯笼式塔冠 + 桅杆
    box(p, w * 0.40, crownH, d * 0.40, kit.glass2, 0, topY + crownH / 2, 0);
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2; const r = w * 0.25;
      box(p, 1.1, crownH + 2, 1.1, kit.gold, Math.cos(a) * r, topY + crownH / 2, Math.sin(a) * r);
    }
    box(p, w * 0.48, 1.6, d * 0.48, kit.gold, 0, topY + crownH + 0.6, 0);
    cyl(p, 0.5, 1.2, 18, kit.metal, 0, topY + crownH + 9.5, 0, 8);
    sph(p, 1.0, kit.beacon, 0, topY + crownH + 19, 0, 8, 6);
    // 副塔
    box(p, 34, 170, 34, kit.glass2, w * 0.95, 85, -d * 0.35);
    box(p, 30, 150, 30, kit.glass, -w * 1.0, 75, d * 0.25);
    box(p, 36, 2.2, 36, kit.dark, w * 0.95, 171, -d * 0.35);
    box(p, 32, 2.2, 32, kit.dark, -w * 1.0, 151, d * 0.25);
    cyl(p, 0.35, 0.6, 10, kit.metal, w * 0.95, 177, -d * 0.35, 6);
  } else {
    // 收分塔冠
    const cap = mesh(new THREE.CylinderGeometry(w * 0.22, w * 0.36, crownH, 4, 1), kit.glass, 0, topY + crownH / 2, 0); cap.rotation.y = Math.PI / 4; cap.scale.z = d / w; p.add(cap);
    box(p, w * 0.5, 0.9, d * 0.5, kit.gold, 0, topY + 0.6, 0);
    const spireH = style === 'baoxin' ? 14 : 16;
    cyl(p, 0.35, 0.9, spireH, kit.metal, 0, topY + crownH + spireH / 2 - 2, 0, 8);
    sph(p, 0.85, kit.beacon, 0, topY + crownH + spireH - 1.5, 0, 8, 6);
  }
  // 顶部擦窗机/设备层
  box(p, w * 0.3, 3.5, d * 0.3, kit.dark, 0, topY - 2.5, 0);
  // 裙房电子屏
  const screen = plane(p, w * 0.9, 12, kit.screen, 0, podiumH * 0.62, d * 1.02, 0);
  screen.castShadow = false;
  return p;
}

function buildPalace(p, kit, o) {
  const h = o.h, w = o.w || 110, d = o.d || 56;
  // 台基
  box(p, w * 1.08, 4, d * 1.15, kit.stoneGray, 0, 2, 0);
  for (let i = 0; i < 6; i++) box(p, 24, 0.66, 2.4, kit.stone, 0, 0.33 + i * 0.66, d * 0.58 + 6 - i * 2.1);
  // 主殿
  const mh = h * 0.56;
  box(p, w * 0.52, mh, d * 0.72, kit.facadePalace, 0, 4 + mh / 2, 0);
  roofChinese(p, w * 0.56, d * 0.78, 8.5, kit.roofGreen, 0, 4 + mh, 0, { ridge: 0.55, over: 2.4, upturn: 1.2 });
  // 两翼
  for (const sx of [-1, 1]) {
    const wh = h * 0.42;
    box(p, w * 0.25, wh, d * 0.64, kit.facadePalace, sx * w * 0.37, 4 + wh / 2, 0);
    roofChinese(p, w * 0.27, d * 0.7, 6.2, kit.roofGreen, sx * w * 0.37, 4 + wh, 0, { ridge: 0.5, over: 1.8, upturn: 1.0 });
    // 连廊
    box(p, w * 0.12, 8, 10, kit.facadePalace, sx * w * 0.25, 8, d * 0.18);
  }
  // 中央塔楼
  const tw = w * 0.16, th = h * 0.2;
  box(p, tw, th, tw * 0.9, kit.facadePalace, 0, 4 + mh + 7 + th / 2, 0);
  roofPyramid(p, tw * 1.2, tw * 1.1, 9.5, kit.roofGreen, 0, 4 + mh + 7 + th, 0, { over: 1.4, finial: kit.gold });
  // 柱廊
  colonnade(p, 8, w * 0.4, 12, 1.15, kit.stoneWarm, 0, 4, d * 0.36 + 2.4);
  box(p, w * 0.46, 1.6, 7, kit.stoneWarm, 0, 16.4, d * 0.36 + 2.4);
  // 窗带
  windowBand(p, w * 0.45, 7, 2, 12, 0, 4 + mh * 0.72, d * 0.362, 0, kit, 0.45, 5);
  // 两侧华表
  for (const sx of [-1, 1]) { cyl(p, 0.6, 0.8, 12, kit.stone, sx * w * 0.3, 6, d * 0.72 + 8, 10); sph(p, 0.8, kit.gold, sx * w * 0.3, 12.6, d * 0.72 + 8, 8, 6); }
  return p;
}

function buildHistoric(p, kit, o) {
  const h = o.h, w = o.w || 84, d = o.d || 46, style = o.style || 'central';
  box(p, w * 1.06, 2.2, d * 1.12, kit.stoneGray, 0, 1.1, 0);
  const tw = style === 'wing' ? w * 0.20 : w * 0.17, th = h;
  // 中央塔楼
  box(p, tw, th, tw * 1.05, kit.facadeHistoric, 0, 2.2 + th / 2, 0);
  box(p, tw * 1.16, 1.6, tw * 1.2, kit.stoneGray, 0, 2.2 + th + 0.8, 0);
  // 阶梯式塔冠
  box(p, tw * 0.62, th * 0.10, tw * 0.66, kit.stone, 0, 2.2 + th + 2.2 + th * 0.05, 0);
  roofPyramid(p, tw * 0.56, tw * 0.6, th * 0.09, kit.roofGray, 0, 2.2 + th + 2.2 + th * 0.10, 0, { over: 0.5, upturn: 0.4 });
  // 塔楼竖窗
  windowBand(p, tw * 0.62, th * 0.78, 6, 3, 0, 2.2 + th * 0.52, tw * 0.53, 0, kit, 0.4, 7);
  // 两翼
  const wh = th * 0.56;
  for (const sx of [-1, 1]) {
    box(p, w * 0.37, wh, d, kit.facadeHistoric, sx * w * 0.33, 2.2 + wh / 2, 0);
    box(p, w * 0.39, 1.2, d * 1.04, kit.stoneGray, sx * w * 0.33, 2.2 + wh + 0.6, 0);
    // 竖向壁柱
    for (let i = 0; i < 5; i++) box(p, 1.1, wh * 0.92, 1.0, kit.stoneWarm, sx * (w * 0.17 + i * w * 0.08), 2.2 + wh * 0.5, d / 2 + 0.3);
    // 入口门廊
    box(p, w * 0.13, 5.2, 4, kit.stoneWarm, sx * w * 0.33, 4.8, d / 2 + 2);
    colonnade(p, 4, w * 0.10, 5.2, 0.6, kit.stone, sx * w * 0.33, 2.2, d / 2 + 4.2);
  }
  // 中央入口
  box(p, tw * 0.7, 6, 5, kit.stoneWarm, 0, 5.2, tw * 0.55 + 2.4);
  for (let i = 0; i < 5; i++) box(p, tw * 0.8, 0.6, 2.2, kit.stone, 0, 0.3 + i * 0.6, tw * 0.55 + 6 - i * 1.4);
  return p;
}

function buildStation(p, kit, o) {
  const h = o.h, w = o.w || 180, d = o.d || 52, modern = o.style === 'modern';
  if (modern) {
    // 长春西站：舒展曲面屋面 + 玻璃幕墙
    box(p, w * 0.86, 12, d * 0.7, kit.glass, 0, 6, 0);
    // 屋面：用压扁的半圆柱
    const roof = mesh(new THREE.CylinderGeometry(d * 0.56, d * 0.56, w * 0.96, 28, 1, false, 0, Math.PI), kit.white, 0, 15, 0);
    roof.rotation.z = Math.PI / 2; roof.rotation.y = Math.PI / 2; roof.scale.set(1, 1, 0.42); p.add(roof);
    box(p, w * 0.9, 1.4, d * 0.96, kit.metal, 0, 14.6, 0);
    colonnade(p, 12, w * 0.8, 13, 0.9, kit.white, 0, 0, d * 0.34 + 2);
    box(p, w * 0.84, 1.2, 9, kit.white, 0, 13.8, d * 0.34 + 2);
    box(p, w * 0.2, 9, 0.8, kit.glassPlain, 0, 6, d * 0.36 + 0.6);
    // 钟楼
    box(p, 12, 30, 12, kit.facadeModern, 0, 15, -d * 0.1);
    box(p, 14, 1.2, 14, kit.dark, 0, 30.4, -d * 0.1);
    cyl(p, 4.2, 4.2, 0.4, kit.lamp, 0, 26, -d * 0.1 + 6.2, 24).rotation.x = Math.PI / 2;
    return p;
  }
  // 长春站：花岗岩柱廊 + 中央穹顶 + 两翼
  const ph = 20;
  box(p, w * 0.62, ph, d * 0.86, kit.facadeStation, 0, ph / 2, 0);
  roofChinese(p, w * 0.64, d * 0.9, 4.2, kit.roofGray, 0, ph, 0, { ridge: 0.82, over: 1.4, upturn: 0.4 });
  // 中央大厅
  const cw = w * 0.30, ch = h;
  box(p, cw, ch, d * 0.8, kit.facadeStation, 0, ch / 2, -d * 0.06);
  // 中央大拱窗
  box(p, cw * 0.62, ch * 0.48, 0.8, kit.glassPlain, 0, ch * 0.52, d * 0.345);
  const arch = mesh(new THREE.CylinderGeometry(cw * 0.31, cw * 0.31, 0.8, 24, 1, false, 0, Math.PI), kit.glassPlain, 0, ch * 0.76, d * 0.345);
  arch.rotation.x = Math.PI / 2; arch.rotation.z = 0; p.add(arch);
  // 巨柱廊
  colonnade(p, 8, cw * 0.86, ch * 0.86, 1.55, kit.stoneWarm, 0, 0, d * 0.38 + 4.5);
  box(p, cw * 0.96, 3.2, 12, kit.stoneWarm, 0, ch * 0.88, d * 0.38 + 4.5);
  // 檐口 + 女儿墙
  box(p, cw * 1.12, 2.2, d * 0.9, kit.stoneWarm, 0, ch + 1.1, -d * 0.06);
  // 中央穹顶
  cyl(p, cw * 0.2, cw * 0.24, 5, kit.stone, 0, ch + 4.2, -d * 0.06, 24);
  dome(p, cw * 0.22, kit.domeGreen, 0, ch + 6.4, -d * 0.06, 0.85);
  cone(p, 0.8, 5, kit.gold, 0, ch + 6.4 + cw * 0.22 * 0.85 + 2.2, -d * 0.06, 8);
  // 两翼
  for (const sx of [-1, 1]) {
    box(p, w * 0.2, ph * 0.86, d * 0.74, kit.facadeStation, sx * w * 0.38, ph * 0.43, 0);
    roofChinese(p, w * 0.21, d * 0.78, 3.2, kit.roofGray, sx * w * 0.38, ph * 0.86, 0, { ridge: 0.8, over: 1.0, upturn: 0.3 });
  }
  // 站名 + 钟
  box(p, 22, 3.4, 0.8, kit.red, 0, ch * 0.8, d * 0.38 + 4.5 + 6.2);
  const clock = mesh(new THREE.CylinderGeometry(3.2, 3.2, 0.5, 24), kit.lamp, 0, ch + 9.5, d * 0.36);
  clock.rotation.x = Math.PI / 2; p.add(clock);
  // 广场灯柱
  for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) { cyl(p, 0.22, 0.3, 7, kit.dark, sx * (w * 0.16 + i * 12), 3.5, d * 0.62 + 8, 8); sph(p, 0.55, kit.lamp, sx * (w * 0.16 + i * 12), 7.4, d * 0.62 + 8, 8, 6); }
  return p;
}

function buildStadium(p, kit, o) {
  const h = o.h || 35, rx = (o.w || 120) / 2, rz = (o.d || 95) / 2;
  // 碗体
  const bowl = mesh(new THREE.CylinderGeometry(rx * 0.92, rx * 0.78, h, 48, 1, true), kit.facadeModern, 0, h / 2, 0);
  bowl.scale.z = rz / rx; p.add(bowl);
  // 屋盖环
  const ring = mesh(new THREE.RingGeometry(rx * 0.52, rx * 1.02, 48, 1), kit.white, 0, h + 1.2, 0);
  ring.rotation.x = -Math.PI / 2; ring.scale.y = rz / rx; p.add(ring);
  // 外环梁
  const rim = mesh(new THREE.TorusGeometry(rx * 1.0, 1.4, 8, 48), kit.metal, 0, h + 1.4, 0); rim.rotation.x = Math.PI / 2; rim.scale.z = rz / rx; p.add(rim);
  // 斜向支撑肋
  for (let i = 0; i < 28; i++) {
    const a = i / 28 * Math.PI * 2;
    const m = box(p, 0.8, 8.5, 0.8, kit.white, Math.cos(a) * rx * 1.02, h - 2.4, Math.sin(a) * rz * 1.02);
    m.rotation.z = Math.cos(a) * 0.5; m.rotation.x = -Math.sin(a) * 0.5;
  }
  // 场地
  const field = mesh(new THREE.CircleGeometry(rx * 0.5, 40), kit.grass, 0, 1.6, 0); field.rotation.x = -Math.PI / 2; field.scale.y = rz / rx; p.add(field);
  // 看台
  const stand = mesh(new THREE.CylinderGeometry(rx * 0.86, rx * 0.52, 9, 40, 1, true), kit.concrete, 0, 6, 0); stand.scale.z = rz / rx; p.add(stand);
  // 入口拱门
  for (const sx of [-1, 1]) {
    box(p, 16, 14, 7, kit.glassPlain, sx * rx * 0.6, 7, rz * 0.72);
    box(p, 18, 1.2, 9, kit.white, sx * rx * 0.6, 14.4, rz * 0.72);
  }
  return p;
}

function buildExpo(p, kit, o) {
  const h = o.h || 28, w = o.w || 170, d = o.d || 70;
  // 3 个连续拱形展馆
  for (let i = -1; i <= 1; i++) {
    const cx = i * w * 0.31;
    box(p, w * 0.28, h * 0.42, d * 0.84, kit.facadeModern, cx, h * 0.21, 0);
    const roof = mesh(new THREE.CylinderGeometry(d * 0.46, d * 0.46, w * 0.28, 24, 1, false, 0, Math.PI), kit.white, cx, h * 0.42, 0);
    roof.rotation.z = Math.PI / 2; roof.rotation.y = Math.PI / 2; roof.scale.set(1, 1, 0.62); p.add(roof);
    // 拱肋
    for (let k = 0; k < 5; k++) {
      const rib = mesh(new THREE.TorusGeometry(d * 0.46, 0.55, 6, 20, Math.PI), kit.metal, cx - w * 0.12 + k * w * 0.06, h * 0.42, 0);
      rib.rotation.y = Math.PI / 2; rib.scale.set(1, 0.62, 1); p.add(rib);
    }
    // 玻璃入口
    box(p, w * 0.2, h * 0.32, 0.8, kit.glassPlain, cx, h * 0.18, d * 0.42 + 0.3);
  }
  // 中央入口塔
  box(p, 18, h + 14, 14, kit.glass, 0, (h + 14) / 2, d * 0.5);
  box(p, 22, 2.2, 18, kit.white, 0, h + 14.8, d * 0.5);
  cone(p, 1.0, 10, kit.metal, 0, h + 20.5, d * 0.5, 8);
  const sc = plane(p, 12, 7, kit.screen, 0, h * 0.72, d * 0.5 + 7.2); sc.castShadow = false;
  // 广场旗杆
  for (let i = 0; i < 5; i++) { cyl(p, 0.12, 0.16, 12, kit.metal, -w * 0.22 + i * 8, 6, d * 0.66, 6); box(p, 2.4, 1.5, 0.1, kit.red, -w * 0.22 + i * 8 + 1.2, 11, d * 0.66); }
  return p;
}

function buildStudio(p, kit, o) {
  // 长影：红砖厂房 + 锯齿屋面 + 音乐厅 + 烟囱 + 胶片雕塑
  const brickH = 12;
  box(p, 62, brickH, 26, kit.facadeBrick, -14, brickH / 2, 0);
  // 锯齿屋顶
  for (let i = 0; i < 4; i++) {
    const g = new THREE.Group(); g.position.set(-14 - 24 + i * 16, brickH, 0); p.add(g);
    const shape = new THREE.Shape(); shape.moveTo(-8, 0); shape.lineTo(8, 0); shape.lineTo(-8, 5.2); shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 26, bevelEnabled: false }); geo.translate(0, 0, -13);
    const m = mesh(geo, kit.roofGray, 0, 0, 0); g.add(m);
    box(g, 0.8, 4.4, 24, kit.glassPlain, -7.6, 2.4, 0);
  }
  // 音乐厅
  box(p, 30, 15, 24, kit.facadeBrick, 26, 7.5, 0);
  const roof = mesh(new THREE.CylinderGeometry(12, 12, 30, 20, 1, false, 0, Math.PI), kit.roofRed, 26, 15, 0);
  roof.rotation.z = Math.PI / 2; roof.rotation.y = Math.PI / 2; roof.scale.set(1, 1, 0.42); p.add(roof);
  // 烟囱
  cyl(p, 1.6, 2.6, 30, kit.brick, -42, 15, -8, 14);
  box(p, 4.2, 1.4, 4.2, kit.stoneGray, -42, 30.4, -8);
  // 胶片雕塑
  for (let i = 0; i < 5; i++) {
    const r = mesh(new THREE.TorusGeometry(4.2, 0.55, 8, 24), kit.metal, -8 + i * 4.2, 4.6 + Math.sin(i) * 0.8, 20); p.add(r);
  }
  box(p, 26, 1.2, 6, kit.dark, 0, 0.6, 20);
  // 红砖门楼 + 五角星
  box(p, 18, 10, 5, kit.brickRed, 0, 5, 24);
  box(p, 10, 3.4, 0.6, kit.stone, 0, 7.6, 26.6);
  const star = mesh(new THREE.CylinderGeometry(1.6, 1.6, 0.5, 5), kit.gold, 0, 11.6, 26.4); star.rotation.x = Math.PI / 2; p.add(star);
  return p;
}

function buildMall(p, kit, o) {
  const h = o.h || 30, w = o.w || 72, d = o.d || 48, style = o.style || 'curved';
  if (style === 'hill') {
    // 这有山：层层退台 + 山体绿化 + 玻璃中庭
    const levels = 5, lh = h / levels;
    for (let i = 0; i < levels; i++) {
      const ww = w * (1 - i * 0.10), dd = d * (1 - i * 0.08);
      box(p, ww, lh, dd, i % 2 ? kit.facadeModern : kit.facadeBrick, 0, lh * i + lh / 2, -i * 2.2);
      // 退台绿化
      if (i < levels - 1) box(p, ww * 0.92, 1.0, 5.5, kit.grass, 0, lh * (i + 1) + 0.5, dd / 2 - 2.4 - i * 2.2);
      // 露台灯带
      box(p, ww * 0.9, 0.35, 0.4, kit.lamp, 0, lh * (i + 1) - 0.4, dd / 2 + 0.2 - i * 2.2);
    }
    // 山顶亭
    roofChinese(p, 15, 11, 5.5, kit.roofGray, 0, h + 1.5, -8, { ridge: 0.5, over: 1.2, upturn: 0.8 });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl(p, 0.35, 0.35, 4, kit.brickRed, sx * 5, h - 0.5, -8 + sz * 3.2, 8);
    // 入口山门 + 电子屏
    box(p, 20, 11, 6, kit.glassPlain, 0, 5.5, d / 2 + 1.5);
    box(p, 24, 1.4, 8, kit.roofGray, 0, 11.8, d / 2 + 1.5);
    const sc = plane(p, 14, 6, kit.screen, 0, 7, d / 2 + 4.6); sc.castShadow = false;
    // 外挂坡道
    for (let i = 0; i < 4; i++) { const ramp = box(p, 3.6, 0.5, 16, kit.metal, w * 0.34 + i * 1.5, 3 + i * 4, 8 - i * 2.2); ramp.rotation.x = -0.28; }
    return p;
  }
  // 活力城：弧形玻璃转角 + 电子屏
  box(p, w * 0.78, h, d, kit.facadeModern, -w * 0.10, h / 2, 0);
  const corner = mesh(new THREE.CylinderGeometry(d * 0.42, d * 0.42, h, 24, 1, false, -Math.PI / 2, Math.PI), kit.glass, w * 0.29, h / 2, 0);
  corner.scale.z = d / (d * 0.84); p.add(corner);
  box(p, w * 0.82, 2.0, d * 1.04, kit.white, -w * 0.10, h + 1, 0);
  // 竖向灯带
  for (let i = 0; i < 7; i++) box(p, 0.5, h * 0.9, 0.5, kit.lamp, -w * 0.44 + i * w * 0.1, h * 0.48, d / 2 + 0.4);
  // 大型电子屏
  const sc = plane(p, 28, 16, kit.screen, w * 0.10, h * 0.62, d / 2 + 1.0); sc.castShadow = false;
  // 入口雨棚
  box(p, 26, 1.0, 9, kit.metal, -w * 0.14, 6, d / 2 + 4);
  for (let i = 0; i < 4; i++) cyl(p, 0.3, 0.3, 6, kit.metal, -w * 0.14 - 10 + i * 6.6, 3, d / 2 + 8, 8);
  // 屋顶招牌
  box(p, 20, 3.2, 0.8, kit.red, -w * 0.2, h + 4, d / 2 - 2);
  return p;
}

function buildStreet(p, kit, o) {
  const style = o.style || 'avenue';
  if (style === 'guilin') {
    // 桂林路：霓虹牌楼 + 商业街立面 + 市集摊位
    const W = 16, H = 10;
    for (const sx of [-1, 1]) { box(p, 1.8, H, 1.8, kit.dark, sx * W / 2, H / 2, 0); box(p, 2.6, 0.8, 2.6, kit.stoneGray, sx * W / 2, 0.4, 0); }
    box(p, W + 2, 1.8, 2.4, kit.dark, 0, H, 0);
    box(p, W - 2, 2.4, 2.6, kit.red, 0, H + 2.0, 0);
    const sc = plane(p, W - 4, 2.0, kit.screen, 0, H + 2.0, 1.35); sc.castShadow = false;
    for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) sph(p, 0.42, kit.lamp, sx * (W / 2 - 1.4 - i * 2.2), H - 2.2, 1.2, 8, 6);
    // 两侧商铺
    for (const sx of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        const bx = sx * (W / 2 + 5 + i * 9), bh = 10 + (i % 2) * 5;
        box(p, 8.2, bh, 14, i % 2 ? kit.facadeBrick : kit.facadeModern, bx, bh / 2, 8 + i * 0.5);
        const s = plane(p, 5.4, 2.2, kit.screen, bx, 4.6, 15.1 + i * 0.5); s.castShadow = false;
        box(p, 6.5, 0.5, 3.2, kit.red, bx, 3.2, 16.4);
        box(p, 6.2, 0.35, 2.8, kit.lamp, bx, 3.6, 16.4);
        // 霓虹竖招
        for (let k = 0; k < 2; k++) box(p, 0.35, 2.4, 0.35, k ? kit.lamp : kit.beacon, bx + sx * 3.4, 6 + k * 3, 15.6);
      }
    }
    return p;
  }
  // 新民大街：历史街区牌楼 + 复古路灯 + 林荫
  const W = 20, H = 11;
  for (const sx of [-1, 1]) { box(p, 2.0, H, 2.0, kit.stoneWarm, sx * W / 2, H / 2, 0); box(p, 2.8, 1.0, 2.8, kit.stoneGray, sx * W / 2, 0.5, 0); }
  box(p, W + 3, 1.6, 2.6, kit.stoneWarm, 0, H, 0);
  roofChinese(p, W + 2, 3.2, 2.4, kit.roofGray, 0, H + 0.8, 0, { ridge: 0.7, over: 0.8, upturn: 0.5 });
  box(p, 10, 2.2, 0.5, kit.red, 0, H - 0.1, 1.5);
  for (let i = 0; i < 4; i++) for (const sx of [-1, 1]) {
    const lx = sx * (W / 2 + 5 + i * 14), lz = 10 + i * 14;
    cyl(p, 0.16, 0.28, 8, kit.dark, lx, 4, lz, 8); sph(p, 0.55, kit.lamp, lx, 8.4, lz, 8, 6);
    // 简化行道树
    cyl(p, 0.35, 0.5, 4.5, kit.dark, lx + sx * 3, 2.2, lz, 6); sph(p, 3.2, kit.grass, lx + sx * 3, 7.2, lz, 8, 6);
  }
  return p;
}

function buildPark(p, kit, o) {
  // 世界雕塑公园：抽象雕塑 + 雕塑馆 + 草坪小径
  const ped = cyl(p, 3.2, 4.0, 2.4, kit.stone, 0, 1.2, 0, 8);
  // 抽象雕塑：扭转环 + 金色球
  const knot = mesh(new THREE.TorusKnotGeometry(5.2, 1.1, 96, 12, 2, 3), kit.gold, 0, 11, 0); p.add(knot);
  sph(p, 2.2, kit.metal, 0, 20, 0, 16, 12);
  box(p, 26, 1.4, 26, kit.stoneGray, 0, 0.7, 0);
  // 雕塑博物馆：弧形屋顶
  box(p, 46, 12, 24, kit.facadeWhite, 38, 6, -22);
  const roof = mesh(new THREE.CylinderGeometry(14, 14, 46, 24, 1, false, 0, Math.PI), kit.roofGray, 38, 12, -22);
  roof.rotation.z = Math.PI / 2; roof.rotation.y = Math.PI / 2; roof.scale.set(1, 1, 0.42); p.add(roof);
  box(p, 20, 9, 0.8, kit.glassPlain, 38, 5, -9.8);
  // 散落雕塑
  for (let i = 0; i < 7; i++) {
    const a = i * 1.3 + 0.4, r = 26 + (i % 3) * 8, x = Math.cos(a) * r, z = Math.sin(a) * r * 0.8 + 6;
    cyl(p, 1.0, 1.3, 2.2, kit.stone, x, 1.1, z, 8);
    if (i % 3 === 0) { const k = mesh(new THREE.TorusGeometry(2.2, 0.45, 8, 20), kit.metal, x, 5.4, z); k.rotation.y = a; p.add(k); }
    else if (i % 3 === 1) { const c = mesh(new THREE.ConeGeometry(1.8, 5.5, 6), kit.red, x, 5.2, z); c.rotation.z = 0.2; p.add(c); }
    else { const b = box(p, 2.4, 4.4, 2.4, kit.white, x, 4.4, z); b.rotation.y = a; b.rotation.z = 0.15; }
  }
  // 入口
  box(p, 16, 5.5, 3, kit.stone, 0, 2.75, 30);
  box(p, 18, 0.8, 4, kit.stoneGray, 0, 5.8, 30);
  return p;
}

function buildLake(p, kit, o) {
  const style = o.style || 'nanhu';
  if (style === 'jingyue') {
    // 净月潭：大坝 + 观景塔 + 码头 + 林海
    const dam = mesh(new THREE.CylinderGeometry(120, 128, 6, 32, 1, false, Math.PI * 0.15, Math.PI * 0.7), kit.concrete, 0, 2, 0);
    dam.scale.z = 0.5; p.add(dam);
    box(p, 130, 1.2, 7, kit.stoneGray, 0, 5.6, 0);
    // 观景塔
    cyl(p, 4.2, 6.2, 26, kit.stone, 22, 13, 16, 16);
    cyl(p, 7.5, 7.5, 2.2, kit.glassPlain, 22, 27, 16, 20);
    roofPyramid(p, 17, 17, 5, kit.roofGreen, 22, 28, 16, { over: 1.2, finial: kit.gold });
    // 码头
    box(p, 34, 0.8, 8, kit.brick, -20, 1.8, 22);
    for (let i = 0; i < 4; i++) { cyl(p, 0.35, 0.4, 4.5, kit.brick, -34 + i * 9, 2.2, 26, 6); }
    // 森林：低模树群
    const rnd = (() => { let s = 7; return () => (s = s * 16807 % 2147483647) / 2147483647; })();
    for (let i = 0; i < 46; i++) {
      const x = -90 + rnd() * 180, z = -55 + rnd() * 55;
      if (Math.hypot(x - 22, z - 16) < 18) continue;
      cyl(p, 0.45, 0.65, 5, kit.dark, x, 2.5, z, 5);
      const c = mesh(new THREE.ConeGeometry(3.4 + rnd() * 1.4, 9 + rnd() * 5, 7), i % 3 ? kit.grass : kit.roofGreen, x, 9.5, z); p.add(c);
      if (i % 4 === 0) { const c2 = mesh(new THREE.ConeGeometry(2.8, 7, 7), kit.grass, x, 14, z); p.add(c2); }
    }
    return p;
  }
  // 南湖：湖心亭 + 曲桥 + 水榭 + 柳岸
  const pav = new THREE.Group(); pav.position.set(0, 0, 0); p.add(pav);
  box(pav, 14, 1.2, 14, kit.stone, 0, 1.2, 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl(pav, 0.5, 0.55, 6.5, kit.brickRed, sx * 4.6, 5.0, sz * 4.6, 10);
  roofPyramid(pav, 15, 15, 6.2, kit.roofGreen, 0, 8.2, 0, { over: 1.6, upturn: 1.2, finial: kit.gold });
  // 曲桥
  for (let i = 0; i < 7; i++) {
    const z = 14 + i * 6.5, x = Math.sin(i * 0.9) * 5;
    box(p, 6.5, 0.6, 5.8, kit.stone, x, 1.6, z);
    for (const sx of [-1, 1]) { cyl(p, 0.22, 0.26, 2.2, kit.stoneGray, x + sx * 3, 2.6, z, 6); box(p, 0.3, 0.3, 5.8, kit.stoneGray, x + sx * 3, 3.7, z); }
  }
  // 水榭
  box(p, 24, 8, 14, kit.facadePalace, -26, 4, 8);
  roofChinese(p, 26, 16, 4.6, kit.roofGreen, -26, 8, 8, { ridge: 0.55, over: 1.8, upturn: 1.0 });
  box(p, 10, 5.5, 0.6, kit.glassPlain, -26, 4.2, 15.2);
  // 柳树
  for (let i = 0; i < 12; i++) {
    const x = -55 + i * 10 + (i % 2) * 3, z = -20 + (i % 3) * 5;
    cyl(p, 0.5, 0.8, 6, kit.dark, x, 3, z, 6);
    sph(p, 4.2, kit.grass, x, 9.5, z, 9, 7);
    for (let k = 0; k < 4; k++) { const strand = box(p, 0.25, 5.5, 0.25, kit.grass, x + Math.cos(k * 1.57) * 3.2, 7.2, z + Math.sin(k * 1.57) * 3.2); strand.rotation.z = Math.cos(k * 1.57) * 0.18; }
  }
  return p;
}

function buildCivic(p, kit, o) {
  const h = o.h || 30, w = o.w || 110, d = o.d || 60, style = o.style || 'library';
  if (style === 'library') {
    // 吉林省图书馆：层叠退台 + 玻璃中庭 + 悬挑屋面
    for (let i = 0; i < 3; i++) {
      const ww = w * (1 - i * 0.12), dd = d * (1 - i * 0.10);
      box(p, ww, h * 0.3, dd, kit.facadeWhite, 0, h * 0.15 + i * h * 0.3, -i * 3);
      box(p, ww + 2, 0.8, dd + 2, kit.white, 0, h * 0.3 * (i + 1) + 0.4, -i * 3);
    }
    box(p, w * 0.32, h * 0.72, d * 0.5, kit.glass, 0, h * 0.36, d * 0.2);
    box(p, w * 0.4, 1.6, d * 0.7, kit.white, 0, h * 0.78 + 1.2, d * 0.12);
    colonnade(p, 8, w * 0.5, 10, 0.8, kit.white, 0, 0, d * 0.48 + 3);
    for (let i = 0; i < 5; i++) box(p, 28, 0.7, 2.4, kit.stoneGray, 0, 0.35 + i * 0.7, d * 0.55 + 5 - i * 1.6);
    return p;
  }
  if (style === 'faw') {
    // 一汽总部：红旗门楼 + 主楼 + 红旗雕塑
    box(p, w * 0.7, h * 0.72, d * 0.72, kit.facadeModern, 0, h * 0.36, -8);
    box(p, w * 0.74, 1.6, d * 0.78, kit.white, 0, h * 0.72 + 0.8, -8);
    box(p, w * 0.2, h * 0.9, d * 0.5, kit.glass, 0, h * 0.45, 4);
    // 入口大门（两柱一梁）
    for (const sx of [-1, 1]) { box(p, 4.5, 15, 4.5, kit.red, sx * 26, 7.5, d * 0.5 + 8); box(p, 6, 1.2, 6, kit.stoneGray, sx * 26, 0.6, d * 0.5 + 8); }
    box(p, 62, 4.2, 5, kit.red, 0, 15, d * 0.5 + 8);
    box(p, 30, 2.2, 0.5, kit.gold, 0, 15, d * 0.5 + 10.6);
    // 红旗雕塑
    const flag = new THREE.Group(); flag.position.set(0, 0, d * 0.5 + 26); p.add(flag);
    box(flag, 1.0, 16, 1.0, kit.metal, 0, 8, 0);
    const fs = box(flag, 11, 7, 0.5, kit.red, 5.2, 13.5, 0); fs.rotation.z = -0.08;
    box(flag, 5, 2.4, 3, kit.stone, 0, 1.2, 0);
    return p;
  }
  // 政务中心：中央主楼 + 两翼 + 柱廊 + 国旗
  const mh = h, mw = w * 0.34;
  box(p, mw, mh, d * 0.9, kit.facadeCivic, 0, mh / 2, 0);
  box(p, mw * 1.1, 2.4, d * 0.96, kit.white, 0, mh + 1.2, 0);
  roofPyramid(p, mw * 0.5, mw * 0.5, 4.2, kit.roofGray, 0, mh + 2.4, 0, { over: 0.5, upturn: 0.3 });
  for (const sx of [-1, 1]) {
    const wh = mh * 0.68;
    box(p, w * 0.30, wh, d * 0.82, kit.facadeCivic, sx * w * 0.31, wh / 2, 0);
    box(p, w * 0.31, 1.8, d * 0.86, kit.white, sx * w * 0.31, wh + 0.9, 0);
    windowBand(p, w * 0.26, wh * 0.7, 3, 8, sx * w * 0.31, wh * 0.52, d * 0.415, 0, kit, 0.45, 13 + sx);
  }
  // 中央柱廊
  colonnade(p, 8, mw * 0.86, mh * 0.46, 1.1, kit.white, 0, 0, d * 0.46 + 3.5);
  box(p, mw * 0.94, 2.0, 9, kit.white, 0, mh * 0.46 + 1, d * 0.46 + 3.5);
  for (let i = 0; i < 6; i++) box(p, 30, 0.7, 2.6, kit.stoneGray, 0, 0.35 + i * 0.7, d * 0.52 + 7 - i * 1.7);
  // 国旗
  for (const sx of [-1, 1]) { cyl(p, 0.18, 0.24, 18, kit.metal, sx * 22, 9, d * 0.62 + 10, 8); box(p, 4.2, 2.6, 0.08, kit.red, sx * 22 + 2.1, 16.4, d * 0.62 + 10); }
  return p;
}

function buildAcademic(p, kit, o) {
  const h = o.h || 58, w = o.w || 130, d = o.d || 56;
  // 台基与台阶
  box(p, w * 1.05, 2.4, d * 1.15, kit.stoneGray, 0, 1.2, 0);
  for (let i = 0; i < 7; i++) box(p, 38, 0.8, 2.6, kit.stone, 0, 0.4 + i * 0.8, d * 0.58 + 8 - i * 1.8);
  // 两翼
  const wh = h * 0.46;
  for (const sx of [-1, 1]) {
    box(p, w * 0.33, wh, d * 0.78, kit.facadeCivic, sx * w * 0.33, 2.4 + wh / 2, 0);
    box(p, w * 0.34, 1.4, d * 0.84, kit.white, sx * w * 0.33, 2.4 + wh + 0.7, 0);
    windowBand(p, w * 0.29, wh * 0.62, 2, 9, sx * w * 0.33, 2.4 + wh * 0.56, d * 0.395, 0, kit, 0.55, 17 + sx);
  }
  // 中央主楼
  const cw = w * 0.26;
  box(p, cw, h * 0.72, d * 0.9, kit.facadeCivic, 0, 2.4 + h * 0.36, 0);
  // 中央塔楼
  box(p, cw * 0.56, h * 0.9, cw * 0.56, kit.facadeWhite, 0, 2.4 + h * 0.45, 0);
  box(p, cw * 0.64, 1.8, cw * 0.64, kit.white, 0, 2.4 + h * 0.9 + 0.9, 0);
  // 塔冠（钟楼式）
  box(p, cw * 0.42, h * 0.12, cw * 0.42, kit.facadeWhite, 0, 2.4 + h * 0.96 + h * 0.06, 0);
  roofPyramid(p, cw * 0.44, cw * 0.44, h * 0.09, kit.roofGray, 0, 2.4 + h * 1.02, 0, { over: 0.6, upturn: 0.3, finial: kit.gold });
  // 钟面
  const clock = mesh(new THREE.CylinderGeometry(3.0, 3.0, 0.4, 24), kit.lamp, 0, 2.4 + h * 0.93, cw * 0.29); clock.rotation.x = Math.PI / 2; p.add(clock);
  // 柱廊
  colonnade(p, 8, cw * 0.9, h * 0.3, 1.0, kit.white, 0, 2.4, d * 0.46 + 3.5);
  box(p, cw * 0.96, 1.8, 8, kit.white, 0, 2.4 + h * 0.3 + 0.9, d * 0.46 + 3.5);
  // 校名
  box(p, cw * 0.62, 2.2, 0.5, kit.red, 0, 2.4 + h * 0.52, d * 0.452);
  return p;
}

function buildTemple(p, kit, o) {
  const style = o.style || 'confucian';
  const W = o.w || 84, D = o.d || 70;
  // 院墙
  for (const sx of [-1, 1]) box(p, 1.2, 4.2, D, kit.brickRed, sx * W / 2, 2.1, 0);
  box(p, W, 4.2, 1.2, kit.brickRed, 0, 2.1, -D / 2);
  // 山门
  box(p, 22, 8.5, 8, kit.facadeBrick, 0, 4.25, D / 2 - 2);
  roofChinese(p, 22, 10, 4.4, kit.roofGray, 0, 8.5, D / 2 - 2, { ridge: 0.5, over: 1.6, upturn: 1.2 });
  for (const sx of [-1, 1]) cyl(p, 0.45, 0.5, 7, kit.brickRed, sx * 7, 3.5, D / 2 + 2.2, 10);
  // 主殿台基
  box(p, 52, 3.2, 30, kit.stoneGray, 0, 1.6, -6);
  for (let i = 0; i < 5; i++) box(p, 20, 0.64, 2.2, kit.stone, 0, 0.32 + i * 0.64, 11 + 3 - i * 1.4);
  // 主殿
  const mh = 11;
  box(p, 44, mh, 20, kit.facadePalace, 0, 3.2 + mh / 2, -6);
  roofChinese(p, 46, 23, 7.5, kit.roofGold, 0, 3.2 + mh, -6, { ridge: 0.52, over: 2.6, upturn: 1.4 });
  // 重檐
  roofChinese(p, 32, 17, 5.0, kit.roofGold, 0, 3.2 + mh + 6.4, -6, { ridge: 0.5, over: 1.8, upturn: 1.1 });
  // 柱廊
  colonnade(p, 8, 36, 10.5, 0.8, kit.brickRed, 0, 3.2, 4.8);
  // 两厢
  for (const sx of [-1, 1]) {
    box(p, 14, 8, 26, kit.facadeBrick, sx * 31, 4, -2);
    roofChinese(p, 15, 28, 4.2, kit.roofGray, sx * 31, 8, -2, { ridge: 0.65, over: 1.3, upturn: 0.8 });
  }
  // 香炉/鼎
  for (const sx of [-1, 1]) { cyl(p, 1.4, 1.1, 3.2, kit.dark, sx * 9, 4.8, 14, 12); for (let k = 0; k < 3; k++) cyl(p, 0.2, 0.25, 2.2, kit.dark, sx * 9 + Math.cos(k * 2.09) * 1.1, 2.2, 14 + Math.sin(k * 2.09) * 1.1, 6); }
  // 般若寺：七层白塔
  if (style === 'buddhist') {
    const px = W / 2 - 8, pz = -D / 2 + 10;
    box(p, 10, 3, 10, kit.stoneGray, px, 1.5, pz);
    let yy = 3;
    for (let i = 0; i < 7; i++) {
      const r = 4.4 - i * 0.42, hh = 4.4 - i * 0.25;
      box(p, r * 2, hh, r * 2, kit.white, px, yy + hh / 2, pz);
      roofChinese(p, r * 2.1, r * 2.1, 1.3, kit.roofGray, px, yy + hh, pz, { ridge: 0.25, over: 0.9, upturn: 0.6 });
      yy += hh + 1.0;
    }
    cone(p, 0.6, 5, kit.gold, px, yy + 2.2, pz, 8);
  }
  return p;
}

function buildChurch(p, kit, o) {
  const h = o.h || 34, w = o.w || 44, d = o.d || 58;
  // 中殿
  box(p, w * 0.56, 18, d * 0.8, kit.facadeHistoric, 0, 9, 0);
  roofGable(p, w * 0.62, d * 0.84, 8, kit.roofGray, 0, 18, 0);
  // 双塔
  const tw = 8.5, th = h;
  for (const sx of [-1, 1]) {
    const tx = sx * w * 0.27;
    box(p, tw, th, tw, kit.facadeHistoric, tx, th / 2, d * 0.38);
    box(p, tw + 1.2, 1.2, tw + 1.2, kit.stoneGray, tx, th + 0.6, d * 0.38);
    // 尖塔
    cone(p, tw * 0.62, 16, kit.roofGray, tx, th + 9, d * 0.38, 8);
    cyl(p, 0.16, 0.16, 4.2, kit.gold, tx, th + 19.2, d * 0.38, 6);
    box(p, 1.6, 0.35, 0.35, kit.gold, tx, th + 19.8, d * 0.38);
    // 钟楼窗
    box(p, 3.2, 5.5, 0.5, kit.glassPlain, tx, th * 0.78, d * 0.38 + tw / 2 + 0.2);
  }
  // 玫瑰窗
  const rose = mesh(new THREE.CylinderGeometry(4.2, 4.2, 0.6, 24), kit.glassPlain, 0, 16, d * 0.405); rose.rotation.x = Math.PI / 2; p.add(rose);
  const ring = mesh(new THREE.TorusGeometry(4.4, 0.45, 8, 24), kit.stoneWarm, 0, 16, d * 0.42); p.add(ring);
  // 入口
  box(p, 9, 8, 4, kit.stoneWarm, 0, 4, d * 0.46);
  box(p, 5.2, 6.2, 0.4, kit.dark, 0, 3.8, d * 0.46 + 2.1);
  for (let i = 0; i < 4; i++) box(p, 14, 0.55, 1.8, kit.stone, 0, 0.28 + i * 0.55, d * 0.5 + 4 - i * 1.2);
  // 侧窗
  windowBand(p, w * 0.5, 9, 1, 6, 0, 11, d * 0.401, 0, kit, 0.6, 21);
  for (const sx of [-1, 1]) windowBand(p, d * 0.62, 9, 1, 6, sx * (w * 0.28 + 0.2), 11, 0, sx * Math.PI / 2, kit, 0.6, 23 + sx);
  return p;
}

function buildMonument(p, kit, o) {
  const h = o.h || 27.75;
  // 三层基座
  box(p, 18, 2.4, 18, kit.stoneGray, 0, 1.2, 0);
  box(p, 13, 2.2, 13, kit.stone, 0, 3.5, 0);
  box(p, 8.5, 2.0, 8.5, kit.stoneWarm, 0, 5.6, 0);
  for (let i = 0; i < 4; i++) for (const sz of [-1, 1]) box(p, 8, 0.5, 1.6, kit.stoneGray, 0, 0.25 + i * 0.5, sz * (10.2 + 2.2 - i * 0.5));
  // 碑座
  box(p, 5.8, 3.2, 5.8, kit.stoneWarm, 0, 8.2, 0);
  // 碑身（收分方柱）
  const shaftH = h - 11;
  const shaft = mesh(new THREE.CylinderGeometry(1.9, 2.5, shaftH, 4, 1), kit.stone, 0, 9.8 + shaftH / 2, 0); shaft.rotation.y = Math.PI / 4; p.add(shaft);
  // 浮雕板
  for (const sz of [-1, 1]) box(p, 2.6, 5.5, 0.25, kit.stoneGray, 0, 11.5, sz * 2.2);
  // 碑顶：红星 + 金穗
  const star = mesh(new THREE.CylinderGeometry(1.7, 1.7, 0.5, 5), kit.gold, 0, h + 1.2, 0); star.rotation.x = Math.PI / 2; p.add(star);
  sph(p, 0.9, kit.beacon, 0, h + 2.8, 0, 10, 8);
  // 四角花环
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const ring = mesh(new THREE.TorusGeometry(1.2, 0.28, 8, 16), kit.gold, sx * 4.2, 4.2, sz * 4.2); ring.rotation.x = Math.PI / 2; p.add(ring); }
  return p;
}

/** 根据模型类型生成地标组（局部坐标，底在 y=0） */
export function buildLandmarkModel(kit, lm) {
  const p = new THREE.Group();
  const m = lm.model || {};
  switch (m.type) {
    case 'tower': buildTower(p, kit, m); break;
    case 'palace': buildPalace(p, kit, m); break;
    case 'historic': buildHistoric(p, kit, m); break;
    case 'station': buildStation(p, kit, m); break;
    case 'stadium': buildStadium(p, kit, m); break;
    case 'expo': buildExpo(p, kit, m); break;
    case 'studio': buildStudio(p, kit, m); break;
    case 'mall': buildMall(p, kit, m); break;
    case 'street': buildStreet(p, kit, m); break;
    case 'park': buildPark(p, kit, m); break;
    case 'lake': buildLake(p, kit, m); break;
    case 'civic': buildCivic(p, kit, m); break;
    case 'academic': buildAcademic(p, kit, m); break;
    case 'temple': buildTemple(p, kit, m); break;
    case 'church': buildChurch(p, kit, m); break;
    case 'monument': buildMonument(p, kit, m); break;
    default: box(p, 20, 20, 20, kit.facadeCivic, 0, 10, 0);
  }
  // 统一缩小碰撞/阴影负担
  p.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return p;
}
