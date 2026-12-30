import * as THREE from 'three';
import { OrbitControls } from './vendor/OrbitControls.js';
import { CITY, META, terrainY, clamp, lerp, smoothstep, solarPosition, sunDirection, mulberry32, hashStr } from './core.js';

const V3 = THREE.Vector3;

function makeCanvas(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return c; }
function texFromCanvas(c, repeat) { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; } t.anisotropy = 4; return t; }

function makeFacadeAtlas(glass = false) {
  const S = 128, cols = 8, rows = 8;
  const map = makeCanvas(S, S, (g) => {
    g.fillStyle = glass ? '#7d99ad' : '#e3ded3'; g.fillRect(0, 0, S, S);
    if (glass) { const gr = g.createLinearGradient(0, 0, S, S); gr.addColorStop(0, '#a8c4d6'); gr.addColorStop(0.5, '#5f8099'); gr.addColorStop(1, '#93b2c6'); g.fillStyle = gr; g.fillRect(0, 0, S, S); }
    const cw = S / cols, rh = S / rows;
    for (let r = 0; r < rows; r++) {
      g.fillStyle = glass ? 'rgba(20,35,50,.55)' : 'rgba(80,72,60,.25)'; g.fillRect(0, r * rh, S, glass ? 2 : 3);
      for (let c = 0; c < cols; c++) {
        const x = c * cw + cw * (glass ? 0.04 : 0.22), y = r * rh + rh * (glass ? 0.08 : 0.2), ww = cw * (glass ? 0.92 : 0.56), hh = rh * (glass ? 0.86 : 0.62);
        const wg = g.createLinearGradient(x, y, x + ww, y + hh);
        if (glass) { wg.addColorStop(0, 'rgba(180,220,245,.55)'); wg.addColorStop(0.5, 'rgba(45,75,100,.75)'); wg.addColorStop(1, 'rgba(150,195,225,.4)'); }
        else { wg.addColorStop(0, '#5c7488'); wg.addColorStop(0.55, '#2f4354'); wg.addColorStop(1, '#1b2834'); }
        g.fillStyle = wg; g.fillRect(x, y, ww, hh);
        g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(x + 1, y + 1, Math.max(1, ww * 0.16), hh - 2);
      }
    }
  });
  let s = glass ? 31 : 7;
  const rnd = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
  const emissive = makeCanvas(S, S, (g) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, S, S);
    const cw = S / cols, rh = S / rows;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      if (rnd() > (glass ? 0.34 : 0.42)) continue;
      const x = c * cw + cw * (glass ? 0.08 : 0.24), y = r * rh + rh * (glass ? 0.12 : 0.24), ww = cw * (glass ? 0.84 : 0.52), hh = rh * (glass ? 0.76 : 0.54);
      const k = rnd(); g.fillStyle = k > 0.85 ? '#bfe4ff' : (k > 0.45 ? '#ffd79a' : '#ffbe6e'); g.fillRect(x, y, ww, hh);
    }
  });
  return { map: texFromCanvas(map, true), emissiveMap: texFromCanvas(emissive, true) };
}

function makeRoadTexture(major) {
  return texFromCanvas(makeCanvas(128, 512, (g, W, H) => {
    g.fillStyle = major ? '#3d4045' : '#46494e'; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 2600; i++) { const a = Math.random() * 0.07; g.fillStyle = `rgba(${Math.random() > 0.5 ? 255 : 0},${Math.random() > 0.5 ? 255 : 0},${Math.random() > 0.5 ? 255 : 0},${a})`; g.fillRect(Math.random() * W, Math.random() * H, 3, 3); }
    // 两侧轮胎压痕
    g.fillStyle = 'rgba(0,0,0,.10)'; g.fillRect(W * 0.2, 0, W * 0.1, H); g.fillRect(W * 0.7, 0, W * 0.1, H);
    if (major) {
      g.fillStyle = 'rgba(240,240,230,.85)'; g.fillRect(4, 0, 4, H); g.fillRect(W - 8, 0, 4, H);
      g.fillStyle = 'rgba(255,208,96,.95)'; g.fillRect(W / 2 - 6, 0, 4, H); g.fillRect(W / 2 + 2, 0, 4, H);
      g.fillStyle = 'rgba(238,240,242,.75)';
      for (let y = 0; y < H; y += 128) { g.fillRect(W * 0.25, y, 3, 72); g.fillRect(W * 0.75, y, 3, 72); }
    } else {
      g.fillStyle = 'rgba(230,230,225,.35)'; g.fillRect(4, 0, 3, H); g.fillRect(W - 7, 0, 3, H);
    }
  }), true);
}

function makeRoofTexture() {
  return texFromCanvas(makeCanvas(64, 64, (g, W, H) => {
    g.fillStyle = '#c9c9c9'; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 600; i++) { g.fillStyle = `rgba(${Math.random() > 0.5 ? 255 : 40},${Math.random() > 0.5 ? 255 : 40},${Math.random() > 0.5 ? 255 : 40},.06)`; g.fillRect(Math.random() * W, Math.random() * H, 2, 2); }
  }), true);
}

function makeWaterNormal() {
  const t = texFromCanvas(makeCanvas(128, 128, (g, W, H) => {
    const img = g.createImageData(W, H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      const nx = Math.sin(x * 0.35 + Math.sin(y * 0.2) * 1.4) * 0.5 + 0.5;
      const ny = Math.sin(y * 0.4 + Math.cos(x * 0.22) * 1.2) * 0.5 + 0.5;
      img.data[i] = nx * 255; img.data[i + 1] = ny * 255; img.data[i + 2] = 255; img.data[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
  }), true);
  t.colorSpace = THREE.NoColorSpace; return t;
}

export class CityWorld {
  constructor(canvas) {
    this.canvas = canvas;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, 2, 90000);
    this.camera.position.set(2200, 3000, 4600);
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', logarithmicDepthBuffer: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.75));
    this.renderer.setSize(innerWidth, innerHeight, false);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.14;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true; this.controls.dampingFactor = 0.07;
    this.controls.minDistance = 35; this.controls.maxDistance = 17000;
    this.controls.maxPolarAngle = 1.49; this.controls.minPolarAngle = 0.08;
    this.controls.screenSpacePanning = false;
    this.controls.target.set(-1500, 10, -2100);
    this.controls.zoomSpeed = 1.0; this.controls.rotateSpeed = 0.65; this.controls.panSpeed = 0.9;
    this.clock = new THREE.Clock();
    this.time = 0; this.night = 0; this.weather = 'clear'; this.clay = false;
    this.fly = null; this.sunDir = new V3(0.4, 0.7, 0.5); this.sunAlt = 0.6;
    this.cars = []; this.routes = [];
    this.labels = []; // 由 app 注入的标注 {x,y,z,el,minDist,maxDist,group}
    this.initSky(); this.initLights(); this.initEnvironment(); this.initWeather();
  }

  /* ---------------- 天空、环境、光照 ---------------- */
  initEnvironment() {
    const mkEnv = (top, mid, bot) => {
      const c = makeCanvas(512, 256, (g, W, H) => {
        const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, top); gr.addColorStop(0.5, mid); gr.addColorStop(0.52, bot); gr.addColorStop(1, '#2a2c30');
        g.fillStyle = gr; g.fillRect(0, 0, W, H);
        g.fillStyle = 'rgba(255,255,255,.85)'; g.beginPath(); g.arc(W * 0.7, H * 0.24, 10, 0, 7); g.fill();
      });
      const t = new THREE.CanvasTexture(c); t.mapping = THREE.EquirectangularReflectionMapping; t.colorSpace = THREE.SRGBColorSpace; return t;
    };
    this.envDay = mkEnv('#3a7bc4', '#dce9f5', '#8c949a');
    this.envNight = mkEnv('#050912', '#13213a', '#2a2f3a');
    this.scene.environment = this.envDay;
  }
  initSky() {
    this.skyUniforms = { top: { value: new THREE.Color(0x2d6db5) }, horizon: { value: new THREE.Color(0xd7e6f2) }, bottom: { value: new THREE.Color(0x9aa5ad) }, offset: { value: 120 }, exponent: { value: 0.72 } };
    const geo = new THREE.SphereGeometry(52000, 32, 20);
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false, uniforms: this.skyUniforms,
      vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 top; uniform vec3 horizon; uniform vec3 bottom; uniform float offset; uniform float exponent; varying vec3 vP; void main(){ float h = normalize(vP + vec3(0.0, offset, 0.0)).y; vec3 col = mix(horizon, top, pow(max(h,0.0), exponent)); col = mix(col, bottom, smoothstep(0.0,-0.18,h)); gl_FragColor = vec4(col,1.0); }'
    });
    this.sky = new THREE.Mesh(geo, mat); this.sky.renderOrder = -10; this.scene.add(this.sky);
    // 星空
    const N = 1400, pos = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      const a = Math.random() * Math.PI * 2, y = Math.random() * 0.92 + 0.04, r = Math.sqrt(1 - y * y), R = 42000;
      pos[i * 3] = Math.cos(a) * r * R; pos[i * 3 + 1] = y * R; pos[i * 3 + 2] = Math.sin(a) * r * R;
    }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xdde8ff, size: 70, sizeAttenuation: true, transparent: true, opacity: 0, depthWrite: false, fog: false }));
    this.stars.renderOrder = -9; this.scene.add(this.stars);
    // 太阳/月亮光晕
    const glowTex = texFromCanvas(makeCanvas(128, 128, (g, W) => {
      const gr = g.createRadialGradient(W / 2, W / 2, 2, W / 2, W / 2, W / 2); gr.addColorStop(0, 'rgba(255,250,230,1)'); gr.addColorStop(0.18, 'rgba(255,238,190,.95)'); gr.addColorStop(0.45, 'rgba(255,190,110,.35)'); gr.addColorStop(1, 'rgba(255,160,80,0)'); g.fillStyle = gr; g.fillRect(0, 0, W, W);
    }));
    this.sunSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffffff, transparent: true, opacity: 1, depthWrite: false, depthTest: true, fog: false, blending: THREE.AdditiveBlending }));
    this.sunSprite.scale.set(5200, 5200, 1); this.scene.add(this.sunSprite);
  }
  initLights() {
    this.hemi = new THREE.HemisphereLight(0xdcecff, 0x3a3c40, 0.8); this.scene.add(this.hemi);
    this.sunLight = new THREE.DirectionalLight(0xfff2dc, 2.4);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    const sc = this.sunLight.shadow.camera; sc.left = -5200; sc.right = 5200; sc.top = 5200; sc.bottom = -5200; sc.near = 100; sc.far = 22000;
    this.sunLight.shadow.bias = -0.0008; this.sunLight.shadow.normalBias = 2.2;
    this.scene.add(this.sunLight); this.scene.add(this.sunLight.target);
    this.sunLight.target.position.set(-1200, 0, -1800);
    this.fill = new THREE.DirectionalLight(0x9fc4ff, 0.35); this.fill.position.set(-3000, 2000, -2500); this.scene.add(this.fill);
    this.scene.fog = new THREE.FogExp2(0xcbd9e6, 0.000045);
  }
  initWeather() {
    const N = 1600, pos = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) { pos[i * 3] = (Math.random() - 0.5) * 520; pos[i * 3 + 1] = Math.random() * 260; pos[i * 3 + 2] = (Math.random() - 0.5) * 520; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const flake = texFromCanvas(makeCanvas(32, 32, (c, W) => { const gr = c.createRadialGradient(W / 2, W / 2, 1, W / 2, W / 2, W / 2); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.5, 'rgba(255,255,255,.7)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = gr; c.fillRect(0, 0, W, W); }));
    this.precip = new THREE.Points(g, new THREE.PointsMaterial({ map: flake, color: 0xffffff, size: 5, sizeAttenuation: true, transparent: true, opacity: 0, depthWrite: false, fog: false }));
    this.precip.frustumCulled = false; this.scene.add(this.precip);
  }

  /* ---------------- 城市底座 ---------------- */
  buildCity() {
    const st = CITY.stats;
    this.buildTerrain();
    this.buildBuildings();
    this.buildRoads();
    this.buildWater();
    this.buildGreen();
    this.buildRail();
    this.buildTrees();
    this.buildCars();
  }

  buildTerrain() {
    const W = META.halfW * 2, H = META.halfH * 2;
    const geo = new THREE.PlaneGeometry(W, H, 220, 220); geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), z = pos.getZ(i); pos.setY(i, terrainY(x, z)); }
    geo.computeVertexNormals();
    const groundTex = new THREE.TextureLoader().load('assets/ground.jpg'); groundTex.colorSpace = THREE.SRGBColorSpace; groundTex.anisotropy = 8; this._groundMap = groundTex;
    this.groundMat = new THREE.MeshStandardMaterial({ map: groundTex, roughness: 0.96, metalness: 0.0, color: 0xd0d7de });
    this.ground = new THREE.Mesh(geo, this.groundMat); this.ground.receiveShadow = true; this.scene.add(this.ground);
    this.terrainGeo = geo;
    // 雪盖
    const sg = geo.clone(); const sp = sg.attributes.position;
    for (let i = 0; i < sp.count; i++) sp.setY(i, sp.getY(i) + 0.35);
    this.snowMat = new THREE.MeshStandardMaterial({ color: 0xe6ebf1, roughness: 0.92, metalness: 0, transparent: true, opacity: 0, depthWrite: false });
    this.snowCover = new THREE.Mesh(sg, this.snowMat); this.snowCover.visible = false; this.snowCover.renderOrder = 1; this.scene.add(this.snowCover);
  }

  buildBuildings() {
    const atlas = makeFacadeAtlas(false), gAtlas = makeFacadeAtlas(true);
    const wallPos = [], wallUv = [], wallCol = [], wallNor = [];
    const glassPos = [], glassUv = [], glassNor = [], glassCol = [];
    this.buildingRanges = [];
    const roofPos = [], roofUv = [], roofCol = [], roofNor = [];
    const tmpCol = new THREE.Color();
    const typeWall = [0xf3ede3, 0xe4edf5, 0xf6f2e9, 0xd6d4ce, 0xefdcc4, 0xe2e6eb];
    const roofTone = [0xa8afb7, 0xb97764, 0x8298ad, 0x66727e, 0xd9d4c9, 0x969ca2, 0x8a6856, 0xc6cbd2];
    const rnd = mulberry32(20261229);
    for (const b of CITY.buildings) {
      const p = b.p, n = p.length / 2, h = b.h, g = b.g;
      if (n < 3 || !isFinite(h) || h <= 0) continue;
      // 过滤超长边/超大 footprint 的异常多边形（如厂区轮廓被误作建筑），避免出现巨大三角片
      let minx = 1e9, maxx = -1e9, minz = 1e9, maxz = -1e9, maxEdge = 0;
      for (let i = 0; i < n; i++) { const x = p[i * 2], z = p[i * 2 + 1]; if (x < minx) minx = x; if (x > maxx) maxx = x; if (z < minz) minz = z; if (z > maxz) maxz = z; const j = (i + 1) % n; const el = Math.hypot(p[j * 2] - x, p[j * 2 + 1] - z); if (el > maxEdge) maxEdge = el; }
      if (maxEdge > 130 || Math.hypot(maxx - minx, maxz - minz) > 260) continue;
      let cx = 0, cz = 0; for (let i = 0; i < n; i++) { cx += p[i * 2]; cz += p[i * 2 + 1]; } cx /= n; cz /= n;
      const base = terrainY(cx, cz) - 0.3;
      // 确保逆时针（从上往下看）
      let area2 = 0; for (let i = 0; i < n; i++) { const j = (i + 1) % n; area2 += p[i * 2] * p[j * 2 + 1] - p[j * 2] * p[i * 2 + 1]; }
      const bboxArea = (maxx - minx) * (maxz - minz);
      if (Math.abs(area2) < 2 || (bboxArea > 0 && (Math.abs(area2) / 2) / bboxArea < 0.06)) continue;
      const rev = area2 < 0;
      const P = [], POS = g ? glassPos : wallPos, NOR = g ? glassNor : wallNor, UV = g ? glassUv : wallUv;
      for (let i = 0; i < n; i++) { const k = rev ? n - 1 - i : i; P.push([p[k * 2], p[k * 2 + 1]]); }
      const wStart = wallCol.length / 3, gStart = glassCol.length / 3, rStart = roofCol.length / 3;
      let dist = 0;
      for (let i = 0; i < n; i++) {
        const a = P[i], c = P[(i + 1) % n]; const dx = c[0] - a[0], dz = c[1] - a[1]; const len = Math.hypot(dx, dz); if (len < 0.05) continue;
        // 外法线（右侧）
        let nx = dz / len, nz = -dx / len; if ((a[0] + c[0]) / 2 - cx) { /* noop */ }
        const mx = (a[0] + c[0]) / 2 - cx, mz = (a[1] + c[1]) / 2 - cz; if (nx * mx + nz * mz < 0) { nx = -nx; nz = -nz; }
        const u0 = dist / 34, u1 = (dist + len) / 34, v0 = 0, v1 = Math.max(0.12, h / 30);
        const ax = a[0], az = a[1], bx = c[0], bz = c[1];
        // 两个三角形，外法线朝外
        const v = [ax, base, az, bx, base + h, bz, bx, base, bz, ax, base, az, ax, base + h, az, bx, base + h, bz];
        const uv = [u0, v0, u1, v1, u1, v0, u0, v0, u0, v1, u1, v1];
        for (let k = 0; k < 6; k++) { POS.push(v[k * 3], v[k * 3 + 1], v[k * 3 + 2]); NOR.push(nx, 0, nz); UV.push(uv[k * 2], uv[k * 2 + 1]); }
        if (!g) {
          const baseC = typeWall[b.t] || 0xdddddd; tmpCol.setHex(baseC); const vv = 0.88 + rnd() * 0.22; tmpCol.multiplyScalar(vv);
          for (let k = 0; k < 6; k++) wallCol.push(tmpCol.r, tmpCol.g, tmpCol.b);
        } else {
          for (let k = 0; k < 6; k++) glassCol.push(1, 1, 1);
        }
        dist += len;
      }
      // 屋面三角化
      let tris = null;
      try { tris = THREE.ShapeUtils.triangulateShape(P.map(q => new THREE.Vector2(q[0], q[1])), []); } catch (e) { tris = null; }
      const rc = new THREE.Color(roofTone[b.r] || 0x808080); rc.multiplyScalar(0.88 + rnd() * 0.22);
      if (tris && tris.length) {
        for (const tri of tris) {
          for (const idx of [tri[2], tri[1], tri[0]]) { const q = P[idx]; roofPos.push(q[0], base + h, q[1]); roofNor.push(0, 1, 0); roofUv.push(q[0] / 16, q[1] / 16); roofCol.push(rc.r, rc.g, rc.b); }
        }
      } else {
        for (let i = 1; i < n - 1; i++) for (const q of [P[0], P[i + 1], P[i]]) { roofPos.push(q[0], base + h, q[1]); roofNor.push(0, 1, 0); roofUv.push(q[0] / 16, q[1] / 16); roofCol.push(rc.r, rc.g, rc.b); }
      }
      this.buildingRanges.push({ w0: wStart, w1: wallCol.length / 3, g0: gStart, g1: glassCol.length / 3, r0: rStart, r1: roofCol.length / 3, cx, cz, h, base, top: base + h });
    }
    const mk = (pos, nor, uv, col) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
      if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      if (col) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      return g;
    };
    this.origColors = { wall: new Float32Array(wallCol), glass: new Float32Array(glassCol), roof: new Float32Array(roofCol) };
    this.wallMat = new THREE.MeshStandardMaterial({ map: atlas.map, emissiveMap: atlas.emissiveMap, emissive: 0xffc47a, emissiveIntensity: 0, roughness: 0.86, metalness: 0.04, vertexColors: true });
    this.glassMat = new THREE.MeshStandardMaterial({ map: gAtlas.map, emissiveMap: gAtlas.emissiveMap, emissive: 0xffcc86, emissiveIntensity: 0, roughness: 0.22, metalness: 0.55, envMapIntensity: 1.4, vertexColors: true });
    this.roofMat = new THREE.MeshStandardMaterial({ map: makeRoofTexture(), roughness: 0.88, metalness: 0.05, vertexColors: true });
    this.wallMesh = new THREE.Mesh(mk(wallPos, wallNor, wallUv, wallCol), this.wallMat);
    this.glassMesh = new THREE.Mesh(mk(glassPos, glassNor, glassUv, glassCol), this.glassMat);
    this.roofMesh = new THREE.Mesh(mk(roofPos, roofNor, roofUv, roofCol), this.roofMat);
    for (const m of [this.wallMesh, this.glassMesh, this.roofMesh]) { m.castShadow = true; m.receiveShadow = true; this.scene.add(m); }
    this.clayMat = new THREE.MeshStandardMaterial({ color: 0xf1f2f3, roughness: 0.82, metalness: 0.02 });
    this.buildingGroup = new THREE.Group(); // 占位
  }

  buildRoads() {
    const majorPos = [], majorUv = [], majorNor = [], minorPos = [], minorUv = [], minorNor = [], glowPos = [], glowUv = [];
    const addRibbon = (pts, w, yOff, POS, UV, NOR, isGlow) => {
      let dist = 0;
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], b = pts[i + 1]; const dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz); if (len < 0.1) continue;
        const nx = dz / len, nz = -dx / len; const hw = w / 2;
        const ay = terrainY(a[0], a[1]) + yOff, by = terrainY(b[0], b[1]) + yOff;
        const aL = [a[0] + nx * hw, ay, a[1] + nz * hw], aR = [a[0] - nx * hw, ay, a[1] - nz * hw];
        const bL = [b[0] + nx * hw, by, b[1] + nz * hw], bR = [b[0] - nx * hw, by, b[1] - nz * hw];
        const v0 = dist / 14, v1 = (dist + len) / 14;
        const verts = [aL, bR, bL, aL, aR, bR]; const uvs = [0, v0, 1, v1, 0, v1, 0, v0, 1, v0, 1, v1];
        for (let k = 0; k < 6; k++) { POS.push(verts[k][0], verts[k][1], verts[k][2]); if (NOR) NOR.push(0, 1, 0); UV.push(uvs[k * 2], uvs[k * 2 + 1]); }
        dist += len;
      }
    };
    for (const r of CITY.roads) {
      const n = r.p.length / 2; const pts = []; for (let i = 0; i < n; i++) pts.push([r.p[i * 2], r.p[i * 2 + 1]]);
      const major = r.c <= 4 || (r.c >= 9 && r.c <= 13);
      if (major) {
        addRibbon(pts, r.w, 1.10, majorPos, majorUv, majorNor, false);
        addRibbon(pts, Math.min(1.6, r.w * 0.12), 1.25, glowPos, glowUv, null, true);
      } else addRibbon(pts, r.w, 0.95, minorPos, minorUv, minorNor, false);
    }
    const mk = (pos, uv, nor) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); if (nor) g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); return g; };
    this.roadMajorMat = new THREE.MeshStandardMaterial({ map: makeRoadTexture(true), roughness: 0.92, metalness: 0.02, color: 0xffffff, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
    this.roadMinorMat = new THREE.MeshStandardMaterial({ map: makeRoadTexture(false), roughness: 0.94, metalness: 0.02, color: 0xffffff, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
    this._roadMap = this.roadMajorMat.map; this._roadMap2 = this.roadMinorMat.map;
    this.roadMajor = new THREE.Mesh(mk(majorPos, majorUv, majorNor), this.roadMajorMat); this.roadMinor = new THREE.Mesh(mk(minorPos, minorUv, minorNor), this.roadMinorMat);
    this.roadMajor.receiveShadow = this.roadMinor.receiveShadow = true; this.scene.add(this.roadMajor, this.roadMinor);
    const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(glowPos, 3));
    this.roadGlowMat = new THREE.MeshBasicMaterial({ color: 0xffc56e, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide });
    this.roadGlow = new THREE.Mesh(gg, this.roadGlowMat); this.roadGlow.renderOrder = 2; this.scene.add(this.roadGlow);
  }

  buildWater() {
    const wMat = new THREE.MeshStandardMaterial({ color: 0x2c6a88, roughness: 0.12, metalness: 0.4, envMapIntensity: 1.6, transparent: true, opacity: 0.94, normalMap: makeWaterNormal(), normalScale: new THREE.Vector2(0.28, 0.28) });
    wMat.normalMap.repeat.set(8, 8);
    this.waterMat = wMat;
    const grp = new THREE.Group();
    const addPoly = (pts, yFn) => {
      const shape = new THREE.Shape(pts.map(p => new THREE.Vector2(p[0], p[1])));
      let geo; try { geo = new THREE.ShapeGeometry(shape); } catch (e) { return; }
      geo.rotateX(Math.PI / 2); // shape y -> -z? 修正为 x,z
      // ShapeGeometry 在 XY 平面，rotateX(+90°) 后 y=0，z=原 y；但符号反转，重设顶点更稳妥
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) { const x = pos.getX(i); const zz = pos.getZ(i); pos.setY(i, yFn(x, zz)); pos.setZ(i, zz); }
      geo.computeVertexNormals();
      const m = new THREE.Mesh(geo, wMat); m.receiveShadow = true; grp.add(m);
    };
    for (const w of CITY.water) {
      const pts = []; for (let i = 0; i < w.p.length / 2; i++) pts.push([w.p[i * 2], w.p[i * 2 + 1]]);
      let cx = 0, cz = 0; for (const p of pts) { cx += p[0]; cz += p[1]; } cx /= pts.length; cz /= pts.length;
      const wy = terrainY(cx, cz) + 1.15;
      // 使用平面 y，避免湖面随地形起伏
      const shape = new THREE.Shape(pts.map(p => new THREE.Vector2(p[0], -p[1])));
      let geo; try { geo = new THREE.ShapeGeometry(shape); } catch (e) { continue; }
      geo.rotateX(-Math.PI / 2);
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), z = pos.getZ(i); pos.setY(i, terrainY(x, z) * 0.15 + wy * 0.85); }
      geo.computeVertexNormals();
      const m = new THREE.Mesh(geo, wMat); m.receiveShadow = true; grp.add(m);
    }
    // 河道线
    for (const w of CITY.waterways) {
      const n = w.p.length / 2, pts = []; for (let i = 0; i < n; i++) pts.push([w.p[i * 2], w.p[i * 2 + 1]]);
      const pos = [], nor = [];
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], b = pts[i + 1]; const dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz); if (len < 0.2) continue;
        const nx = dz / len, nz = -dx / len, hw = (w.w || 8) / 2;
        const ay = terrainY(a[0], a[1]) + 1.2, by = terrainY(b[0], b[1]) + 1.2;
        const q = [[a[0] + nx * hw, ay, a[1] + nz * hw], [b[0] + nx * hw, by, b[1] + nz * hw], [b[0] - nx * hw, by, b[1] - nz * hw], [a[0] + nx * hw, ay, a[1] + nz * hw], [b[0] - nx * hw, by, b[1] - nz * hw], [a[0] - nx * hw, ay, a[1] - nz * hw]];
        for (const v of q) { pos.push(v[0], v[1], v[2]); nor.push(0, 1, 0); }
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
      const m = new THREE.Mesh(g, wMat); grp.add(m);
    }
    this.waterGroup = grp; this.scene.add(grp);
  }

  buildGreen() {
    const colors = [new THREE.Color(0x506d49), new THREE.Color(0x3f5b3b), new THREE.Color(0x5f7852)];
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.98, metalness: 0, vertexColors: true });
    this.greenMat = mat; const pos = [], col = [], nor = [];
    const rnd = mulberry32(4242);
    for (const gr of CITY.green) {
      const pts = []; for (let i = 0; i < gr.p.length / 2; i++) pts.push([gr.p[i * 2], gr.p[i * 2 + 1]]);
      const shape = new THREE.Shape(pts.map(p => new THREE.Vector2(p[0], -p[1])));
      let geo; try { geo = new THREE.ShapeGeometry(shape); } catch (e) { continue; }
      geo.rotateX(-Math.PI / 2);
      const gp = geo.attributes.position, idx = geo.index;
      const c = colors[gr.k || 0].clone().multiplyScalar(0.86 + rnd() * 0.25);
      const add = (i) => { const x = gp.getX(i), z = gp.getZ(i); pos.push(x, terrainY(x, z) + 0.95, z); nor.push(0, 1, 0); col.push(c.r, c.g, c.b); };
      if (idx) for (let i = 0; i < idx.count; i++) add(idx.getX(i)); else for (let i = 0; i < gp.count; i++) add(i);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    this.greenMesh = new THREE.Mesh(g, mat); this.greenMesh.receiveShadow = true; this.scene.add(this.greenMesh);
  }

  buildRail() {
    const pos = [], nor = [];
    for (const r of CITY.rail) {
      const n = r.p.length / 2, pts = []; for (let i = 0; i < n; i++) pts.push([r.p[i * 2], r.p[i * 2 + 1]]);
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], b = pts[i + 1]; const dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz); if (len < 0.5) continue;
        const nx = dz / len, nz = -dx / len, hw = 2.2;
        const ay = terrainY(a[0], a[1]) + 1.06, by = terrainY(b[0], b[1]) + 1.06;
        const q = [[a[0] + nx * hw, ay, a[1] + nz * hw], [b[0] + nx * hw, by, b[1] + nz * hw], [b[0] - nx * hw, by, b[1] - nz * hw], [a[0] + nx * hw, ay, a[1] + nz * hw], [b[0] - nx * hw, by, b[1] - nz * hw], [a[0] - nx * hw, ay, a[1] - nz * hw]];
        for (const v of q) { pos.push(v[0], v[1], v[2]); nor.push(0, 1, 0); }
      }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    this.railMat = new THREE.MeshStandardMaterial({ color: 0x3a3d42, roughness: 0.8, metalness: 0.3 });
    this.railMesh = new THREE.Mesh(g, this.railMat); this.railMesh.receiveShadow = true; this.scene.add(this.railMesh);
  }

  buildTrees() {
    const rnd = mulberry32(777);
    const spots = [];
    // 道路/建筑空间索引：避免树木与道路、建筑穿插
    const CELL = 170, gkey = (cx, cz) => cx + ',' + cz;
    const roadGrid = new Map(), bldGrid = new Map();
    const addCell = (grid, cx, cz, item) => { const k = gkey(cx, cz); let a = grid.get(k); if (!a) { a = []; grid.set(k, a); } a.push(item); };
    for (const r of CITY.roads) {
      const hw = r.w / 2, n = r.p.length / 2;
      for (let i = 0; i < n - 1; i++) {
        const ax = r.p[i * 2], az = r.p[i * 2 + 1], bx = r.p[i * 2 + 2], bz = r.p[i * 2 + 3];
        if (Math.hypot(bx - ax, bz - az) < 0.5) continue;
        const seg = { ax, az, bx, bz, hw };
        const x0 = Math.floor((Math.min(ax, bx) - hw - 4) / CELL), x1 = Math.floor((Math.max(ax, bx) + hw + 4) / CELL), z0 = Math.floor((Math.min(az, bz) - hw - 4) / CELL), z1 = Math.floor((Math.max(az, bz) + hw + 4) / CELL);
        for (let cx = x0; cx <= x1; cx++) for (let cz = z0; cz <= z1; cz++) addCell(roadGrid, cx, cz, seg);
      }
    }
    for (const b of CITY.buildings) {
      const p = b.p, n = p.length / 2; let minx = 1e9, maxx = -1e9, minz = 1e9, maxz = -1e9;
      for (let i = 0; i < n; i++) { const x = p[i * 2], z = p[i * 2 + 1]; if (x < minx) minx = x; if (x > maxx) maxx = x; if (z < minz) minz = z; if (z > maxz) maxz = z; }
      const box = { minx, maxx, minz, maxz };
      const x0 = Math.floor(minx / CELL), x1 = Math.floor(maxx / CELL), z0 = Math.floor(minz / CELL), z1 = Math.floor(maxz / CELL);
      for (let cx = x0; cx <= x1; cx++) for (let cz = z0; cz <= z1; cz++) addCell(bldGrid, cx, cz, box);
    }
    const segDist = (x, z, s) => { const dx = s.bx - s.ax, dz = s.bz - s.az, l2 = dx * dx + dz * dz; let t = l2 > 0 ? ((x - s.ax) * dx + (z - s.az) * dz) / l2 : 0; t = clamp(t, 0, 1); return Math.hypot(x - (s.ax + dx * t), z - (s.az + dz * t)); };
    const nearRoad = (x, z, clear) => { const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL); for (let i = cx - 1; i <= cx + 1; i++) for (let j = cz - 1; j <= cz + 1; j++) { const a = roadGrid.get(gkey(i, j)); if (!a) continue; for (const s of a) if (segDist(x, z, s) < s.hw + clear) return true; } return false; };
    const inBuilding = (x, z, pad) => { const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL); for (let i = cx - 1; i <= cx + 1; i++) for (let j = cz - 1; j <= cz + 1; j++) { const a = bldGrid.get(gkey(i, j)); if (!a) continue; for (const b of a) if (x > b.minx - pad && x < b.maxx + pad && z > b.minz - pad && z < b.maxz + pad) return true; } return false; };
    const spotOK = (x, z) => Math.abs(x) < 10500 && Math.abs(z) < 10500 && !nearRoad(x, z, 3.0) && !inBuilding(x, z, 1.4);
    // 主干道两侧行道树（按道路等级优先，确保人民大街等景观大道有树）
    const prio = r => (r.n && r.n.includes('人民大街')) ? 0 : (r.n && r.n.includes('解放大路')) ? 1 : (r.n && r.n.includes('新民大街')) ? 2 : (r.c <= 2 ? 3 : r.c);
    const treeRoads = CITY.roads.filter(r => r.c <= 4).sort((a, b) => prio(a) - prio(b));
    for (const r of treeRoads) {
      const pts = []; for (let i = 0; i < r.p.length / 2; i++) pts.push([r.p[i * 2], r.p[i * 2 + 1]]);
      let acc = rnd() * 24;
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], b = pts[i + 1]; const dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz);
        if (len < 1) continue;
        const nx = dz / len, nz = -dx / len;
        while (acc < len && spots.length < 2450) {
          const t = acc / len; const off = r.w / 2 + 3.4 + rnd() * 1.4;
          for (const s of [-1, 1]) {
            if (rnd() < 0.16) continue;
            const x = a[0] + dx * t + nx * off * s, z = a[1] + dz * t + nz * off * s;
            if (spotOK(x, z)) spots.push([x, z, 0.72 + rnd() * 0.55]);
          }
          acc += 22 + rnd() * 16;
        }
        acc -= len;
      }
    }
    // 公园内部
    for (const gr of CITY.green) {
      if (gr.k === 2) continue;
      const pts = []; for (let i = 0; i < gr.p.length / 2; i++) pts.push([gr.p[i * 2], gr.p[i * 2 + 1]]);
      let minx = 1e9, maxx = -1e9, minz = 1e9, maxz = -1e9, area = 0;
      for (let i = 0; i < pts.length; i++) { const p = pts[i]; minx = Math.min(minx, p[0]); maxx = Math.max(maxx, p[0]); minz = Math.min(minz, p[1]); maxz = Math.max(maxz, p[1]); const q = pts[(i + 1) % pts.length]; area += p[0] * q[1] - q[0] * p[1]; }
      area = Math.abs(area) / 2; if (area < 9000) continue;
      const inside = (x, z) => { let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const xi = pts[i][0], zi = pts[i][1], xj = pts[j][0], zj = pts[j][1]; if (((zi > z) !== (zj > z)) && (x < (xj - xi) * (z - zi) / (zj - zi) + xi)) c = !c; } return c; };
      const want = Math.min(55, Math.floor(area / 26000));
      let got = 0;
      for (let k = 0; k < want * 3 && got < want && spots.length < 2650; k++) {
        const x = minx + rnd() * (maxx - minx), z = minz + rnd() * (maxz - minz);
        if (inside(x, z) && spotOK(x, z)) { spots.push([x, z, 0.7 + rnd() * 0.9]); got++; }
      }
    }
    const N = spots.length;
    const trunkG = new THREE.CylinderGeometry(0.26, 0.44, 3.9, 5); trunkG.translate(0, 1.95, 0);
    const canopyG = new THREE.ConeGeometry(2.45, 7.2, 7); canopyG.translate(0, 7.2, 0);
    this.trunkMesh = new THREE.InstancedMesh(trunkG, new THREE.MeshStandardMaterial({ color: 0x4a3b2e, roughness: 0.95 }), N);
    this.canopyMesh = new THREE.InstancedMesh(canopyG, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, vertexColors: false }), N);
    const dummy = new THREE.Object3D(); const col = new THREE.Color();
    for (let i = 0; i < N; i++) {
      const [x, z, s] = spots[i]; const y = terrainY(x, z) + 0.9;
      dummy.position.set(x, y, z); dummy.rotation.y = rnd() * 6.28; dummy.scale.set(s, s * (0.9 + rnd() * 0.3), s); dummy.updateMatrix();
      this.trunkMesh.setMatrixAt(i, dummy.matrix); this.canopyMesh.setMatrixAt(i, dummy.matrix);
      col.setHSL(0.28 + rnd() * 0.06, 0.32 + rnd() * 0.14, 0.24 + rnd() * 0.10); this.canopyMesh.setColorAt(i, col);
    }
    this.trunkMesh.castShadow = this.canopyMesh.castShadow = true; this.canopyMesh.receiveShadow = true;
    this.scene.add(this.trunkMesh, this.canopyMesh);
    this.treeCount = N;
  }

  buildCars() {
    const rnd = mulberry32(2026);
    const routes = [];
    for (const r of CITY.roads) {
      if (!(r.c <= 3 || (r.c >= 9 && r.c <= 12))) continue;
      const n = r.p.length / 2; if (n < 4) continue;
      const pts = []; let L = 0; for (let i = 0; i < n; i++) pts.push([r.p[i * 2], r.p[i * 2 + 1]]);
      for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      if (L < 350) continue;
      routes.push({ pts, L, w: r.w, name: r.n || '' });
    }
    if (!routes.length) return;
    const renmin = routes.filter(r => r.name.includes('人民大街'));
    const N = 520;
    const bodyG = new THREE.BoxGeometry(4.4, 1.25, 1.95); bodyG.translate(0, 0.8, 0);
    const cabG = new THREE.BoxGeometry(2.4, 0.75, 1.7); cabG.translate(-0.15, 1.72, 0);
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35, metalness: 0.55, envMapIntensity: 1.1 });
    this.carBody = new THREE.InstancedMesh(bodyG, mat, N); this.carCab = new THREE.InstancedMesh(cabG, new THREE.MeshStandardMaterial({ color: 0x1e2a33, roughness: 0.2, metalness: 0.7 }), N);
    const palette = [0xf2f2f2, 0xd8dadd, 0x2b2f36, 0x8b1e1e, 0x1f3d6b, 0xc7c9cc, 0x4d5a66, 0xe8e8e6, 0x1b1d20];
    const col = new THREE.Color();
    for (let i = 0; i < N; i++) {
      const rt = (renmin.length && i % 9 === 0) ? renmin[Math.floor(rnd() * renmin.length)] : routes[Math.floor(rnd() * routes.length)];
      const dir = rnd() < 0.5 ? 1 : -1;
      const car = { rt, s: rnd() * rt.L, speed: 7 + rnd() * 8, dir, lane: (rnd() < 0.5 ? 1 : -1) * (rt.w * 0.22) };
      this.cars.push(car);
      col.setHex(palette[Math.floor(rnd() * palette.length)]); this.carBody.setColorAt(i, col);
    }
    this.carBody.castShadow = this.carCab.castShadow = true;
    this.carBody.frustumCulled = this.carCab.frustumCulled = false;
    this.scene.add(this.carBody, this.carCab);
    this._carDummy = new THREE.Object3D();
  }

  /* ---------------- 时间、天气、视图 ---------------- */
  setTime(date) {
    const lat = META.lat0, lon = META.lon0;
    const p = solarPosition(date, lat, lon);
    this.sunAlt = p.alt; this.sunAz = p.az;
    const dir = sunDirection(p.alt, p.az); this.sunDir.copy(dir);
    const altDeg = p.alt * 57.29578;
    const night = 1 - smoothstep(-6, 4, altDeg);
    this.night = night;
    // 太阳位置
    const tgt = new V3(-1200, 0, -1800);
    this.sunLight.position.copy(tgt).addScaledVector(dir, 9000);
    this.sunSprite.position.copy(this.camera.position).addScaledVector(dir, 36000);
    const dayK = smoothstep(-4, 10, altDeg);
    const overcast = this.weather === 'rain' ? 0.55 : this.weather === 'fog' ? 0.65 : this.weather === 'snow' ? 0.62 : 1;
    this.sunLight.intensity = 3.0 * dayK * overcast;
    this.sunLight.color.setHSL(0.09 + 0.04 * clamp(altDeg / 40, 0, 1), 0.55 - 0.3 * clamp(altDeg / 40, 0, 1), 0.62 + 0.2 * clamp(altDeg / 40, 0, 1));
    this.hemi.intensity = 0.2 + 0.86 * dayK * (this.weather === 'clear' ? 1 : 0.84);
    this.fill.intensity = 0.14 + 0.25 * dayK;
    this.hemi.color.set(night > 0.5 ? 0x334a72 : 0xdcecff);
    this.hemi.groundColor.set(night > 0.5 ? 0x14161c : 0x3a3c40);
    this.scene.environment = night > 0.55 ? this.envNight : this.envDay;
    this.stars.material.opacity = night * 0.9;
    this.sunSprite.material.opacity = (1 - night) * (this.weather === 'clear' ? 1 : 0.25);
    // 天空与雾
    const topDay = new THREE.Color(0x2f6fb8), horDay = new THREE.Color(0xd9e7f3);
    const topDusk = new THREE.Color(0x2b3f6b), horDusk = new THREE.Color(0xf0a36b);
    const topNight = new THREE.Color(0x050912), horNight = new THREE.Color(0x16233a);
    const top = new THREE.Color(), hor = new THREE.Color();
    const dusk = clamp(1 - Math.abs(altDeg - 4) / 12, 0, 1) * dayK;
    top.copy(topNight).lerp(topDay, dayK).lerp(topDusk, dusk * 0.4);
    hor.copy(horNight).lerp(horDay, dayK).lerp(horDusk, dusk * 0.45);
    if (this.weather === 'rain') { top.lerp(new THREE.Color(0x38424d), 0.65 * dayK); hor.lerp(new THREE.Color(0x8c98a3), 0.65 * dayK); }
    if (this.weather === 'fog') { top.lerp(new THREE.Color(0x9aa6b1), 0.72 * dayK); hor.lerp(new THREE.Color(0xc6cfd6), 0.8 * dayK); }
    if (this.weather === 'snow') { top.lerp(new THREE.Color(0x8794a3), 0.65 * dayK); hor.lerp(new THREE.Color(0xd8dfe6), 0.75 * dayK); }
    this.skyUniforms.top.value.copy(top); this.skyUniforms.horizon.value.copy(hor);
    const bot = new THREE.Color(0x0a1019).lerp(new THREE.Color(0x7d8ea0), dayK); this.skyUniforms.bottom.value.copy(bot);
    const fogC = hor.clone().lerp(top, 0.25);
    this.scene.fog.color.copy(fogC);
    this.scene.fog.density = this.weather === 'fog' ? 0.00016 : this.weather === 'rain' ? 0.000075 : this.weather === 'snow' ? 0.000085 : 0.000042;
    // 夜景自发光
    this.wallMat.emissiveIntensity = night * 1.15;
    this.glassMat.emissiveIntensity = night * 1.2;
    this.roadGlowMat.opacity = night * 0.32;
    this.groundMat.color.setRGB(0.84 - night * 0.24, 0.88 - night * 0.24, 0.92 - night * 0.22);
    this.roadMajorMat.color.setScalar(1 - night * 0.28); this.roadMinorMat.color.setScalar(1 - night * 0.28);
    this.renderer.toneMappingExposure = lerp(1.16, 1.0, night);
    return { altDeg, azDeg: p.az * 57.29578, night };
  }

  setWeather(w) {
    this.weather = w;
    const snow = w === 'snow';
    this.snowCover.visible = snow;
    this.roofMat.color.setHex(snow ? 0xd8dee6 : 0xffffff);
    this.waterMat.roughness = (w === 'rain' || w === 'snow') ? 0.08 : 0.12;
    this.groundMat.roughness = (w === 'rain') ? 0.62 : 0.96;
    if (snow) this.snowMat.opacity = 0.58;
  }

  setClay(on) {
    this.clay = on;
    this.wallMesh.material = on ? this.clayMat : this.wallMat;
    this.glassMesh.material = on ? this.clayMat : this.glassMat;
    this.roofMesh.material = on ? this.clayMat : this.roofMat;
    this.groundMat.map = on ? null : this._groundMap;
    this.groundMat.color.setHex(on ? 0x3c4148 : 0xd0d7de); this.groundMat.needsUpdate = true;
    this.treeGroup && (this.treeGroup.visible = !on);
    this.trunkMesh.visible = !on; this.canopyMesh.visible = !on;
    this.carBody.visible = !on; this.carCab.visible = !on;
    this.roadGlow.visible = !on;
    this.roadMajorMat.map = on ? null : this._roadMap;
    this.roadMinorMat.map = on ? null : this._roadMap2;
    this.roadMajorMat.color.setHex(on ? 0x565b62 : 0xffffff); this.roadMinorMat.color.setHex(on ? 0x4c5158 : 0xffffff);
    this.roadMajorMat.needsUpdate = true; this.roadMinorMat.needsUpdate = true;
    this.waterGroup.visible = !on; this.greenMesh.visible = !on; this.railMesh.visible = !on;
    this.snowCover.visible = !on && this.weather === 'snow';
  }

  /** 管网透视模式：地面半透明、隐藏建筑体块，露出地下管线 */
  setPipeLook(on) {
    this.pipeLook = on;
    const gm = this.groundMat;
    gm.transparent = false; gm.opacity = 1; gm.depthWrite = true;
    gm.color.setHex(0xd0d7de); gm.needsUpdate = true;
    this.roadMajorMat.color.setHex(0xffffff); this.roadMinorMat.color.setHex(0xffffff);
    // 管网模式下保留城市风貌数字孪生底座（建筑、道路、水系、绿化、行道树、车流），管线以 X 光方式叠加其上
    this.wallMesh.visible = true; this.glassMesh.visible = true; this.roofMesh.visible = true;
    this.trunkMesh.visible = !this.clay; this.canopyMesh.visible = !this.clay;
    this.carBody.visible = !this.clay; this.carCab.visible = !this.clay;
    this.roadMajorMat.transparent = false; this.roadMajorMat.opacity = 1; this.roadMajorMat.needsUpdate = true;
    this.roadMinorMat.transparent = false; this.roadMinorMat.opacity = 1; this.roadMinorMat.needsUpdate = true;
    this.greenMesh.visible = !this.clay; this.railMesh.visible = !this.clay; this.waterGroup.visible = !this.clay;
    this.snowCover.visible = !this.clay && this.weather === 'snow';
    this.roadGlow.visible = !this.clay;
  }

  /* ---------------- 镜头与交互 ---------------- */
  flyTo(o) {
    const tx = o.x, ty = o.y ?? terrainY(o.x, o.z) + (o.height || 0) * 0.35, tz = o.z;
    const dist = o.dist ?? 600;
    let az = o.az, pitch = o.pitch;
    if (az === undefined || pitch === undefined) {
      const cur = new V3().subVectors(this.camera.position, new V3(tx, ty, tz));
      const d = cur.length() || dist;
      if (az === undefined) az = Math.atan2(cur.x, cur.z);
      if (pitch === undefined) pitch = Math.asin(clamp(cur.y / d, 0.08, 0.98));
    }
    const h = dist * Math.cos(pitch);
    const endPos = new V3(tx + Math.sin(az) * h, ty + Math.sin(pitch) * dist, tz + Math.cos(az) * h);
    this.fly = { t: 0, dur: o.duration ?? 1.5, p0: this.camera.position.clone(), p1: endPos, t0: this.controls.target.clone(), t1: new V3(tx, ty, tz), done: o.done };
    this.controls.enabled = false;
  }
  cancelFly() { if (this.fly) { this.controls.enabled = true; this.fly = null; } }
  project(x, y, z) {
    const v = new V3(x, y, z).project(this.camera);
    const dist = this.camera.position.distanceTo(new V3(x, y, z));
    return { x: (v.x * 0.5 + 0.5) * innerWidth, y: (-v.y * 0.5 + 0.5) * innerHeight, behind: v.z > 1, dist, on: v.x > -1.08 && v.x < 1.08 && v.y > -1.08 && v.y < 1.08 };
  }
  raycast(ndc) {
    const rc = new THREE.Raycaster(); rc.setFromCamera(ndc, this.camera);
    return rc.intersectObject(this.ground, false)[0] || null;
  }

  update(dt) {
    this.time += dt; const t = this.time;
    // 镜头飞行
    if (this.fly) {
      const f = this.fly; f.t += dt; const k = clamp(f.t / f.dur, 0, 1), e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
      this.camera.position.lerpVectors(f.p0, f.p1, e); this.controls.target.lerpVectors(f.t0, f.t1, e);
      if (k >= 1) { this.controls.enabled = true; const d = f.done; this.fly = null; if (d) d(); }
    }
    if (this.controls.enabled) this.controls.update();
    // 水波
    if (this.waterMat.normalMap) { this.waterMat.normalMap.offset.x = t * 0.012; this.waterMat.normalMap.offset.y = t * 0.018; }
    // 车流
    if (this.carBody && this.carBody.visible) {
      const dummy = this._carDummy; let idx = 0;
      for (const c of this.cars) {
        c.s += c.speed * c.dir * dt; if (c.s > c.rt.L) c.s -= c.rt.L; if (c.s < 0) c.s += c.rt.L;
        const { pts } = c.rt; let acc = 0, px = pts[0][0], pz = pts[0][1], qx = px, qz = pz;
        for (let i = 0; i < pts.length - 1; i++) {
          const a = pts[i], b = pts[i + 1]; const seg = Math.hypot(b[0] - a[0], b[1] - a[1]); if (seg < 0.01) continue;
          if (acc + seg >= c.s) { const u = (c.s - acc) / seg; px = a[0] + (b[0] - a[0]) * u; pz = a[1] + (b[1] - a[1]) * u; qx = b[0]; qz = b[1]; break; }
          acc += seg; px = b[0]; pz = b[1]; qx = px; qz = pz;
        }
        let dx = (qx - px) * c.dir, dz = (qz - pz) * c.dir; if (Math.abs(dx) + Math.abs(dz) < 0.01) { dx = 1; dz = 0; }
        const ang = Math.atan2(dx, dz); const nx = dz, nz = -dx; // 右侧
        dummy.position.set(px + nx * c.lane, terrainY(px, pz) + 1.46, pz + nz * c.lane);
        dummy.rotation.set(0, ang - Math.PI / 2, 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix();
        this.carBody.setMatrixAt(idx, dummy.matrix); this.carCab.setMatrixAt(idx, dummy.matrix); idx++;
      }
      this.carBody.count = idx; this.carCab.count = idx; this.carBody.instanceMatrix.needsUpdate = true; this.carCab.instanceMatrix.needsUpdate = true;
    }
    // 降水粒子
    if (this.weather === 'rain' || this.weather === 'snow') {
      const pos = this.precip.geometry.attributes.position; const snow = this.weather === 'snow';
      this.precip.material.opacity = snow ? 0.9 : 0.55; this.precip.material.size = snow ? 4.6 : 2.2; this.precip.material.color.setHex(snow ? 0xffffff : 0xa9c4dd);
      const fall = snow ? 14 : 120, drift = snow ? 6 : 10;
      for (let i = 0; i < pos.count; i++) {
        let y = pos.getY(i) - fall * dt; if (y < 0) y += 260;
        let x = pos.getX(i) + (snow ? Math.sin(t * 0.6 + i) * drift * dt : 0);
        pos.setY(i, y); pos.setX(i, x);
      }
      pos.needsUpdate = true;
      this.precip.position.set(this.camera.position.x, Math.max(0, this.camera.position.y - 60), this.camera.position.z);
      this.precip.visible = true;
    } else this.precip.visible = false;
    // 星空跟随镜头
    this.stars.position.copy(this.camera.position);
  }
}
