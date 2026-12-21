// Lobby dreamcore v2, pensado para verse de cerca en VR.
//
//  · Una isla de azulejos brillantes con barandilla de columnitas, en medio de
//    un mar en calma que refleja el cielo (horizonte infinito, sin costuras).
//  · Cielo con degradado, nubes tenues, estrellas, sol/luna y arcoíris.
//  · Camino de baldosas flotantes hacia un gran arco con un portal de luz y
//    un letrero de neón; escalera que sube a una puerta en el cielo.
//  · Farolas, globos de corazón atados, una tele CRT vieja con estática,
//    nenúfares con margaritas, mariposas, burbujas iridiscentes, nubes
//    esponjosas, figuras flotantes y destellos.
// Todo es procedural (sin modelos descargados) y con instancing para que vaya
// fluido en unos Quest.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/RoundedBoxGeometry.js';
import { THEMES } from './settings.js';

const col = c => new THREE.Color(c);
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
const hex = c => '#' + col(c).getHexString();

// ---------------------------------------------------------- GLSL cielo ---
const SKY_GLSL = /* glsl */`
  uniform vec3 uTop, uMid, uBottom, uSun, uSunDir, uCloudCol;
  uniform float uStars, uTime, uCloudAmt;
  float h21(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
  float n2(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
    return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }
  float fbm(vec2 p){ float a=0.5, s=0.0; for(int i=0;i<4;i++){ s+=a*n2(p); p*=2.03; a*=0.5; } return s; }
  float h31(vec3 p){ p = fract(p*0.3183099+.1); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
  vec3 skyColor(vec3 d, float starMul){
    float h = d.y;
    vec3 c = h > 0.0 ? mix(uMid, uTop, pow(smoothstep(0.0, 0.9, h), 0.75)) : mix(uMid, uBottom, smoothstep(0.0,-0.3,h));
    float s = max(dot(d, uSunDir), 0.0);
    c += uSun * (pow(s, 900.0) * 1.6 + pow(s, 30.0) * 0.28 + pow(s, 5.0) * 0.08);
    if (h > 0.0) {
      vec2 uv = d.xz / (h + 0.12) * 0.9 + vec2(uTime * 0.006, uTime * 0.002);
      float n = fbm(uv * 1.3);
      float cl = smoothstep(0.48, 0.85, n) * smoothstep(0.0, 0.2, h) * uCloudAmt;
      c = mix(c, uCloudCol, cl * 0.85);
      if (uStars > 0.0) {
        vec3 g = floor(d * 260.0);
        float r = h31(g);
        float tw = 0.55 + 0.45 * sin(uTime * 2.0 + r * 60.0);
        c += vec3(step(0.9972, r) * tw * smoothstep(0.03, 0.3, h) * (1.0 - cl)) * uStars * starMul;
      }
    }
    return c;
  }`;

export function createLobby(scene, renderer) {
  const root = new THREE.Group(); root.name = 'lobby';
  scene.add(root);
  const rand = rng(11);
  const uTime = { value: 0 };
  const skyU = {
    uTop: { value: col(0) }, uMid: { value: col(0) }, uBottom: { value: col(0) },
    uSun: { value: col(0) }, uCloudCol: { value: col(0xffffff) },
    uSunDir: { value: new THREE.Vector3(-0.4, 0.28, -1).normalize() },
    uStars: { value: 0 }, uCloudAmt: { value: 1 }, uTime,
  };
  const grabbables = [];      // cosas del lobby que se pueden agarrar
  const animators = [];       // funciones (t, dt) que animan cosas

  // ------------------------------------------------------------ cielo ---
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: skyU,
    vertexShader: `varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: SKY_GLSL + `varying vec3 vDir; void main(){ gl_FragColor = vec4(skyColor(normalize(vDir), 1.0), 1.0); }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(480, 48, 24), skyMat);
  sky.renderOrder = -10; sky.frustumCulled = false;
  root.add(sky);

  // Mapa de entorno a partir del cielo: da brillos y reflejos suaves a todo
  const envScene = new THREE.Scene();
  envScene.add(new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), skyMat));
  const pmrem = new THREE.PMREMGenerator(renderer);
  let envRT = null;

  // ---------------------------------------------------------- mar espejo ---
  const waterU = {
    ...skyU, uTint: { value: col(0xffffff) }, uTiles: { value: 0.3 }, uTileA: { value: col(0xffffff) }, uTileB: { value: col(0xffffff) },
  };
  const seaMat = new THREE.ShaderMaterial({
    uniforms: waterU, fog: false,
    vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
    fragmentShader: SKY_GLSL + `
      uniform vec3 uTint, uTileA, uTileB; uniform float uTiles; varying vec3 vW;
      void main(){
        vec3 V = normalize(vW - cameraPosition);
        float dist = length(vW.xz - cameraPosition.xz);
        float amp = 0.035 * smoothstep(60.0, 2.0, dist);
        vec2 p = vW.xz;
        float dx = sin(p.x*1.7 + uTime*1.1)*0.6 + sin(p.x*3.1 - p.y*2.3 + uTime*1.7)*0.4 + sin((p.x+p.y)*0.6 + uTime*0.5);
        float dz = cos(p.y*1.9 - uTime*1.2)*0.6 + cos(p.y*2.7 + p.x*2.1 + uTime*1.5)*0.4 + cos((p.x-p.y)*0.7 - uTime*0.6);
        vec3 N = normalize(vec3(dx*amp, 1.0, dz*amp));
        vec3 R = reflect(V, N);
        R.y = abs(R.y);
        vec3 refl = skyColor(normalize(R), 0.6);
        float fres = 0.04 + 0.96 * pow(1.0 - max(dot(-V, N), 0.0), 5.0);
        // fondo de azulejos bajo el agua poco profunda
        vec2 t = floor(p + 0.5 * N.xz * 4.0);
        vec3 tile = mix(uTileA, uTileB, mod(t.x + t.y, 2.0));
        vec2 g = abs(fract(p + N.xz*4.0) - 0.5);
        tile *= 0.88 + 0.12 * smoothstep(0.47, 0.44, max(g.x, g.y));
        vec3 under = mix(uTint, tile * uTint, uTiles * smoothstep(45.0, 6.0, dist));
        vec3 c = mix(under, refl, clamp(0.45 + fres, 0.0, 1.0));
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(900, 900, 1, 1), seaMat);
  sea.rotation.x = -Math.PI / 2; sea.position.y = -0.02;
  root.add(sea);

  // ------------------------------------------------- isla de azulejos ---
  const R = 4.6, PH = 0.16;
  const tileC = document.createElement('canvas'); tileC.width = tileC.height = 512;
  const tileTex = new THREE.CanvasTexture(tileC);
  tileTex.colorSpace = THREE.SRGBColorSpace; tileTex.wrapS = tileTex.wrapT = THREE.RepeatWrapping;
  tileTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  tileTex.repeat.set(R * 2, R * 2); // baldosas de 50 cm
  const stoneTex = tileTex.clone(); stoneTex.repeat.set(1, 1);
  function paintTiles(a, b) {
    const g = tileC.getContext('2d');
    g.fillStyle = '#f4eef6'; g.fillRect(0, 0, 512, 512);           // junta
    const r2 = rng(3);
    for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) {
      const base = col((x + y) % 2 ? a : b);
      const grd = g.createLinearGradient(x * 256, y * 256, x * 256 + 256, y * 256 + 256);
      grd.addColorStop(0, hex(base.clone().offsetHSL(0, 0, 0.02)));
      grd.addColorStop(1, hex(base.clone().offsetHSL(0, 0, -0.03)));
      g.fillStyle = grd;
      g.beginPath(); g.roundRect(x * 256 + 5, y * 256 + 5, 246, 246, 10); g.fill();
      // motas sutiles de cerámica
      for (let k = 0; k < 140; k++) {
        g.fillStyle = `rgba(255,255,255,${0.05 + r2() * 0.12})`;
        g.fillRect(x * 256 + 8 + r2() * 240, y * 256 + 8 + r2() * 240, 1.5, 1.5);
      }
      // brillo de esquina
      g.fillStyle = 'rgba(255,255,255,0.18)';
      g.beginPath(); g.roundRect(x * 256 + 14, y * 256 + 14, 60, 8, 4); g.fill();
    }
    tileTex.needsUpdate = true; stoneTex.needsUpdate = true;
  }
  const islandTop = new THREE.Mesh(new THREE.CircleGeometry(R, 96),
    new THREE.MeshStandardMaterial({ map: tileTex, roughness: 0.22, metalness: 0.0 }));
  // UVs en metros para que la baldosa mida siempre lo mismo
  { const uv = islandTop.geometry.attributes.uv, p = islandTop.geometry.attributes.position;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) / (2 * R) + 0.5, p.getY(i) / (2 * R) + 0.5); }
  islandTop.rotation.x = -Math.PI / 2; islandTop.position.y = PH;
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xfffbff, roughness: 0.35 });
  const islandSide = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.05, R + 0.2, PH + 0.3, 96, 1, true), whiteMat);
  islandSide.position.y = PH / 2 - 0.15;
  const lip = new THREE.Mesh(new THREE.TorusGeometry(R + 0.03, 0.05, 10, 128), whiteMat);
  lip.rotation.x = Math.PI / 2; lip.position.y = PH;
  root.add(islandTop, islandSide, lip);

  // ----------------------------------------- barandilla de columnitas ---
  const GAP = Math.PI;            // la abertura mira hacia -x (camino al portal)
  const gapHalf = 0.32;
  const arcStart = GAP + gapHalf, arcLen = Math.PI * 2 - gapHalf * 2;
  const balProfile = [
    [0.0, 0], [0.06, 0], [0.06, 0.03], [0.045, 0.05], [0.03, 0.09], [0.05, 0.2], [0.055, 0.26], [0.035, 0.36],
    [0.025, 0.42], [0.045, 0.46], [0.05, 0.5], [0.0, 0.5],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  const balGeo = new THREE.LatheGeometry(balProfile, 14);
  const NB = 64;
  const balusters = new THREE.InstancedMesh(balGeo, whiteMat, NB);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v3 = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  const RR = R - 0.12;
  for (let i = 0; i < NB; i++) {
    const a = arcStart + arcLen * i / (NB - 1);
    m4.compose(v3.set(Math.cos(a) * RR, PH, Math.sin(a) * RR), q.identity(), one);
    balusters.setMatrixAt(i, m4);
  }
  root.add(balusters);
  const rail = new THREE.Mesh(new THREE.TorusGeometry(RR, 0.045, 10, 160, arcLen), whiteMat);
  rail.rotation.order = 'YXZ'; rail.rotation.set(Math.PI / 2, -arcStart, 0);
  rail.position.y = PH + 0.52;
  root.add(rail);
  // remates (bolitas) a los lados de la abertura
  for (const a of [arcStart, arcStart + arcLen]) {
    const post = new THREE.Mesh(new RoundedBoxGeometry(0.16, 0.62, 0.16, 3, 0.03), whiteMat);
    post.position.set(Math.cos(a) * RR, PH + 0.31, Math.sin(a) * RR); root.add(post);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.09, 20, 14), new THREE.MeshStandardMaterial({ color: 0xffd1ea, roughness: 0.15 }));
    ball.position.set(Math.cos(a) * RR, PH + 0.71, Math.sin(a) * RR); root.add(ball);
    ball.userData.themeAccent = true;
  }

  // ------------------------------------- camino de baldosas flotantes ---
  const stoneGeo = new RoundedBoxGeometry(0.9, 0.1, 0.9, 2, 0.03);
  const stoneMat = new THREE.MeshStandardMaterial({ map: stoneTex, roughness: 0.25 });
  const stones = [];
  for (let i = 0; i < 9; i++) {
    const s = new THREE.Mesh(stoneGeo, stoneMat);
    s.position.set(-R - 0.8 - i * 1.35, 0.06, Math.sin(i * 0.7) * 0.6);
    s.rotation.y = (rand() - 0.5) * 0.3;
    s.userData.ph = rand() * 6;
    stones.push(s); root.add(s);
  }
  animators.push(t => stones.forEach(s => { s.position.y = 0.06 + Math.sin(t * 0.8 + s.userData.ph) * 0.025; }));

  // ------------------------------------------------ arcos con portal ---
  const portalMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false,
    uniforms: { uTime, uColor: { value: col(0xffffff) } },
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);} `,
    fragmentShader: `
      uniform float uTime; uniform vec3 uColor; varying vec2 vUv;
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)))*43758.5453); }
      void main(){
        vec2 p = vUv - vec2(0.5, 0.4);
        float d = length(p * vec2(1.0, 0.7));
        float glow = smoothstep(0.8, 0.0, d);
        float waves = 0.5 + 0.5 * sin(d * 36.0 - uTime * 1.4);
        float swirl = 0.5 + 0.5 * sin(atan(p.y, p.x) * 5.0 + uTime * 0.7 + d * 12.0);
        vec2 sp = floor(vUv * vec2(40.0, 80.0));
        float spark = step(0.985, h(sp + floor(uTime * 3.0)));
        vec3 c = mix(uColor, vec3(1.0), glow * 0.75) + waves * 0.06 + swirl * 0.05 + spark * 0.6;
        gl_FragColor = vec4(c, 0.5 + glow * 0.5);
      }`,
  });
  const columnProfile = [
    [0, 0], [0.26, 0], [0.26, 0.08], [0.22, 0.1], [0.22, 0.16], [0.17, 0.2], [0.16, 0.3], [0.15, 1], [0.15, 1.7],
    [0.16, 1.78], [0.2, 1.82], [0.24, 1.9], [0.24, 1.96], [0, 1.96],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  const columnGeo = new THREE.LatheGeometry(columnProfile, 20);
  function makeArch(w, h, mat = whiteMat) {
    const g = new THREE.Group();
    const sy = h / 1.96;
    for (const sx of [-1, 1]) {
      const c = new THREE.Mesh(columnGeo, mat); c.scale.set(1, sy, 1); c.position.x = sx * w / 2; g.add(c);
    }
    const top = new THREE.Mesh(new THREE.TorusGeometry(w / 2, 0.16, 14, 48, Math.PI), mat);
    top.position.y = h; g.add(top);
    const key = new THREE.Mesh(new RoundedBoxGeometry(0.34, 0.42, 0.4, 2, 0.05), mat);
    key.position.y = h + w / 2; g.add(key);
    const shape = new THREE.Shape();
    shape.moveTo(-w / 2, 0); shape.lineTo(-w / 2, h); shape.absarc(0, h, w / 2, Math.PI, 0, true); shape.lineTo(w / 2, 0);
    const pg = new THREE.ShapeGeometry(shape, 32);
    pg.computeBoundingBox();
    const bb = pg.boundingBox, uv = pg.attributes.uv, pos = pg.attributes.position;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (pos.getX(i) - bb.min.x) / (bb.max.x - bb.min.x), (pos.getY(i) - bb.min.y) / (bb.max.y - bb.min.y));
    g.add(new THREE.Mesh(pg, portalMat));
    return g;
  }
  // Gran portal al final del camino
  const bigArch = makeArch(3.2, 4.2);
  bigArch.position.set(-R - 13.5, 0, 0); bigArch.rotation.y = Math.PI / 2;
  root.add(bigArch);
  const bigBase = new THREE.Mesh(new RoundedBoxGeometry(5, 0.2, 2.2, 2, 0.06), stoneMat);
  bigBase.position.set(-R - 13.5, 0.06, 0); root.add(bigBase);
  // Arcos sueltos en el agua
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.7;
    if (Math.abs(Math.atan2(Math.sin(a - Math.PI), Math.cos(a - Math.PI))) < 0.5) continue;
    const d = 22 + (i % 3) * 9;
    const arch = makeArch(2.4 + (i % 3) * 0.6, 3.2 + (i % 2) * 1.4);
    arch.position.set(Math.cos(a) * d, 0, Math.sin(a) * d); arch.lookAt(0, 0, 0);
    root.add(arch);
  }

  // -------------------------------------------------- letrero de neón ---
  const neon = makeNeon('dulces sueños', 0xff7fc8);
  neon.position.set(-R - 13.5, 4.2 + 1.6 + 0.9, 0); neon.rotation.y = Math.PI / 2;
  root.add(neon);
  animators.push(t => { neon.userData.mat.opacity = 0.85 + Math.sin(t * 7) * 0.03 + (Math.sin(t * 0.37) > 0.97 ? -0.5 : 0); });

  // ------------------------------- escalera infinita a la puerta del cielo ---
  const stairs = new THREE.Group();
  const stepGeo = new RoundedBoxGeometry(2.2, 0.3, 0.9, 2, 0.04);
  for (let i = 0; i < 18; i++) {
    const s = new THREE.Mesh(stepGeo, whiteMat);
    s.position.set(0, 0.3 + i * 0.5, -i * 0.85); stairs.add(s);
  }
  const door = new THREE.Group();
  const frame = new THREE.Mesh(new RoundedBoxGeometry(1.3, 2.3, 0.14, 2, 0.04), new THREE.MeshStandardMaterial({ color: 0xfff6fb, roughness: 0.4 }));
  frame.position.y = 1.15; door.add(frame);
  const doorLight = new THREE.Mesh(new THREE.PlaneGeometry(1.05, 2.1), portalMat);
  doorLight.position.set(0, 1.1, 0.075); door.add(doorLight);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.05, 16, 12), new THREE.MeshStandardMaterial({ color: 0xffe08a, metalness: 0.8, roughness: 0.2 }));
  knob.position.set(0.4, 1.05, 0.12); door.add(knob);
  door.position.set(0, 0.3 + 17 * 0.5 + 0.15, -17 * 0.85);
  stairs.add(door);
  stairs.position.set(9, 0, -16); stairs.rotation.y = -0.6;
  root.add(stairs);

  // ------------------------------------------------------------ farolas ---
  const lampGlowTex = radialTexture();
  const lampGlobeMat = new THREE.MeshBasicMaterial({ color: 0xfff3fa });
  const postMat = new THREE.MeshStandardMaterial({ color: 0xfff8ff, roughness: 0.3, metalness: 0.1 });
  const postProfile = [[0, 0], [0.12, 0], [0.12, 0.05], [0.08, 0.1], [0.05, 0.25], [0.035, 0.5], [0.035, 2.1], [0.06, 2.15], [0.09, 2.2], [0, 2.2]]
    .map(([x, y]) => new THREE.Vector2(x, y));
  const postGeo = new THREE.LatheGeometry(postProfile, 16);
  const lampGlows = [];
  for (const a of [Math.PI * 0.27, Math.PI * 0.73, Math.PI * 1.3, Math.PI * 1.7]) {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(postGeo, postMat));
    const globe = new THREE.Mesh(new THREE.SphereGeometry(0.16, 24, 16), lampGlobeMat); globe.position.y = 2.36; g.add(globe);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.12, 24), postMat); cap.position.y = 2.56; g.add(cap);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: lampGlowTex, color: 0xffd6ef, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.8, fog: false }));
    glow.scale.set(1.3, 1.3, 1); glow.position.y = 2.36; g.add(glow); lampGlows.push(glow);
    g.position.set(Math.cos(a) * (R - 0.45), PH, Math.sin(a) * (R - 0.45));
    root.add(g);
  }
  animators.push(t => lampGlows.forEach((gl, i) => gl.material.opacity = 0.7 + Math.sin(t * 1.3 + i) * 0.08));

  // --------------------------------------------- tele CRT con estática ---
  const crt = makeCRT();
  crt.position.set(2.5, PH, -2.6); crt.rotation.y = -0.6;
  crt.name = 'lobby:crt';
  root.add(crt);
  grabbables.push({ obj: crt, kind: 'prop', id: 'lobby:crt' });
  animators.push(crt.userData.animate);

  // ------------------------------------------------- globos de corazón ---
  const heartShape = new THREE.Shape();
  heartShape.moveTo(0, -0.5);
  heartShape.bezierCurveTo(-0.75, 0.05, -0.5, 0.62, 0, 0.3);
  heartShape.bezierCurveTo(0.5, 0.62, 0.75, 0.05, 0, -0.5);
  const heartGeo = new THREE.ExtrudeGeometry(heartShape, { depth: 0.12, bevelEnabled: true, bevelSize: 0.12, bevelThickness: 0.14, bevelSegments: 8, curveSegments: 24 });
  heartGeo.center(); heartGeo.scale(0.38, 0.38, 0.38);
  const balloons = [];
  const balloonColors = [0xff8fc7, 0xffb3da, 0xc9a8ff, 0xff9fb0, 0xa8d8ff];
  for (let i = 0; i < 5; i++) {
    const a = Math.PI * 1.12 + i * 0.07;
    const anchor = new THREE.Vector3(Math.cos(a) * RR, PH + 0.55, Math.sin(a) * RR);
    const mat = new THREE.MeshStandardMaterial({ color: balloonColors[i], roughness: 0.12, metalness: 0.05, emissive: balloonColors[i], emissiveIntensity: 0.12 });
    const b = new THREE.Mesh(heartGeo, mat);
    const knot = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.05, 10), mat); knot.position.y = -0.21; knot.rotation.x = Math.PI; b.add(knot);
    const lineGeo = new THREE.BufferGeometry().setFromPoints(Array.from({ length: 14 }, () => new THREE.Vector3()));
    const line = new THREE.Line(lineGeo, new THREE.LineBasicMaterial({ color: 0xffffff }));
    root.add(b, line);
    balloons.push({ b, line, anchor, ph: rand() * 6, h: 1.4 + i * 0.22 + rand() * 0.3, off: new THREE.Vector3((rand() - 0.5) * 0.6, 0, (rand() - 0.5) * 0.6) });
  }
  animators.push(t => {
    for (const bl of balloons) {
      const top = bl.anchor.clone().add(bl.off);
      top.y += bl.h + Math.sin(t * 0.9 + bl.ph) * 0.06;
      top.x += Math.sin(t * 0.5 + bl.ph) * 0.06; top.z += Math.cos(t * 0.4 + bl.ph) * 0.06;
      bl.b.position.copy(top);
      bl.b.rotation.set(Math.sin(t * 0.7 + bl.ph) * 0.12, Math.sin(t * 0.3 + bl.ph) * 0.5, Math.sin(t * 0.6 + bl.ph) * 0.1);
      const p = bl.line.geometry.attributes.position;
      const end = top.clone(); end.y -= 0.24;
      for (let i = 0; i < 14; i++) {
        const k = i / 13;
        const x = THREE.MathUtils.lerp(bl.anchor.x, end.x, k) + Math.sin(k * Math.PI) * 0.05 * Math.sin(t + bl.ph + k * 4);
        const y = THREE.MathUtils.lerp(bl.anchor.y, end.y, k);
        const z = THREE.MathUtils.lerp(bl.anchor.z, end.z, k) + Math.sin(k * Math.PI) * 0.04;
        p.setXYZ(i, x, y, z);
      }
      p.needsUpdate = true;
    }
  });

  // ------------------------------------- nenúfares con margaritas ---
  const padShape = new THREE.Shape();
  padShape.moveTo(0, 0); padShape.absarc(0, 0, 0.32, 0.25, Math.PI * 2 - 0.25, false); padShape.lineTo(0, 0);
  const padGeo = new THREE.ShapeGeometry(padShape, 24); padGeo.rotateX(-Math.PI / 2);
  const daisyGeo = (() => {
    const parts = [];
    for (let i = 0; i < 12; i++) {
      const p = new THREE.SphereGeometry(0.05, 10, 6); p.scale(0.45, 0.12, 1.3);
      p.translate(0, 0, 0.065); p.rotateX(-0.25); p.rotateY(i / 12 * Math.PI * 2);
      paint(p, 1, 1, 1); parts.push(p);
    }
    const c = new THREE.SphereGeometry(0.03, 14, 10); c.scale(1, 0.55, 1); c.translate(0, 0.012, 0);
    paint(c, 1.0, 0.82, 0.3); parts.push(c);
    return mergeGeometries(parts);
  })();
  const NP = 46;
  const pads = new THREE.InstancedMesh(padGeo, new THREE.MeshStandardMaterial({ color: 0x9fe3b0, roughness: 0.5, side: THREE.DoubleSide }), NP);
  const daisies = new THREE.InstancedMesh(daisyGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }), NP);
  const flowerTints = [0xffffff, 0xffe0f0, 0xfff3d6, 0xe8e0ff];
  const padData = [];
  for (let i = 0; i < NP; i++) {
    const a = rand() * Math.PI * 2;
    if (Math.abs(Math.atan2(Math.sin(a - Math.PI), Math.cos(a - Math.PI))) < 0.25) continue;
    const d = R + 0.5 + rand() * 3.5;
    const s = 0.7 + rand() * 0.8;
    padData.push({ x: Math.cos(a) * d, z: Math.sin(a) * d, s, r: rand() * 6.28, ph: rand() * 6, flower: rand() < 0.7 });
  }
  pads.count = daisies.count = padData.length;
  padData.forEach((d, i) => daisies.setColorAt(i, col(flowerTints[i % flowerTints.length])));
  root.add(pads, daisies);
  animators.push(t => {
    padData.forEach((d, i) => {
      const y = 0.0 + Math.sin(t * 0.8 + d.ph) * 0.008;
      q.setFromEuler(new THREE.Euler(0, d.r + Math.sin(t * 0.2 + d.ph) * 0.1, 0));
      m4.compose(v3.set(d.x, y, d.z), q, new THREE.Vector3(d.s, 1, d.s)); pads.setMatrixAt(i, m4);
      const fs = d.flower ? d.s * 1.1 : 0.0001;
      m4.compose(v3.set(d.x + 0.05 * d.s, y + 0.01, d.z), q, new THREE.Vector3(fs, fs, fs)); daisies.setMatrixAt(i, m4);
    });
    pads.instanceMatrix.needsUpdate = daisies.instanceMatrix.needsUpdate = true;
  });

  // ----------------------------------------------------------- mariposas ---
  const NBF = 12;
  const wingTex = butterflyTexture();
  const wingGeo = new THREE.PlaneGeometry(0.16, 0.12, 2, 1); wingGeo.rotateX(-Math.PI / 2);
  const bfColor = new Float32Array(NBF * 3), bfPhase = new Float32Array(NBF);
  const bfCols = [0xff9fd2, 0xb8a6ff, 0x9fe0ff, 0xfff1a8, 0xffffff];
  for (let i = 0; i < NBF; i++) { col(bfCols[i % bfCols.length]).toArray(bfColor, i * 3); bfPhase[i] = rand() * 10; }
  wingGeo.setAttribute('aColor', new THREE.InstancedBufferAttribute(bfColor, 3));
  wingGeo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(bfPhase, 1));
  const bfMat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide, transparent: false, uniforms: { uTime, map: { value: wingTex } },
    vertexShader: `
      attribute vec3 aColor; attribute float aPhase; uniform float uTime; varying vec2 vUv; varying vec3 vC;
      void main(){
        vUv = uv; vC = aColor;
        vec3 p = position;
        float a = sin(uTime * 14.0 + aPhase) * 1.1 + 0.2;
        float ax = abs(p.x);
        p.y = ax * sin(a); p.x = sign(p.x) * ax * cos(a);
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: `
      uniform sampler2D map; varying vec2 vUv; varying vec3 vC;
      void main(){ vec4 t = texture2D(map, vUv); if (t.a < 0.5) discard; gl_FragColor = vec4(mix(vC, vec3(1.0), t.r * 0.6) * (0.6 + 0.4 * t.g), 1.0); }`,
  });
  const butterflies = new THREE.InstancedMesh(wingGeo, bfMat, NBF);
  butterflies.frustumCulled = false;
  root.add(butterflies);
  const bfData = Array.from({ length: NBF }, () => ({ r: 1.2 + rand() * 4.5, h: 0.6 + rand() * 1.8, s: 0.15 + rand() * 0.25, ph: rand() * 6.28, w: rand() * 3 }));
  animators.push(t => {
    bfData.forEach((b, i) => {
      const a = t * b.s + b.ph;
      const x = Math.cos(a) * b.r + Math.sin(t * 0.7 + b.w) * 0.6;
      const z = Math.sin(a * 1.3) * b.r * 0.8;
      const y = PH + b.h + Math.sin(t * 2.3 + b.w) * 0.15;
      const nx = -Math.sin(a) * b.r, nz = Math.cos(a * 1.3) * b.r * 1.04;
      q.setFromEuler(new THREE.Euler(0.25, Math.atan2(nx, nz), 0, 'YXZ'));
      m4.compose(v3.set(x, y, z), q, one); butterflies.setMatrixAt(i, m4);
    });
    butterflies.instanceMatrix.needsUpdate = true;
  });

  // ----------------------------------------------- burbujas iridiscentes ---
  const NBU = 26;
  const bubbleMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uTime },
    vertexShader: `
      varying vec3 vN, vV;
      void main(){
        vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
        vN = normalize(mat3(modelMatrix * instanceMatrix) * normal);
        vV = normalize(cameraPosition - w.xyz);
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: `
      uniform float uTime; varying vec3 vN, vV;
      vec3 hue(float h){ return clamp(abs(mod(h*6.0+vec3(0.,4.,2.),6.)-3.)-1.,0.,1.); }
      void main(){
        float f = 1.0 - abs(dot(normalize(vN), normalize(vV)));
        vec3 film = hue(fract(f * 1.6 + vN.y * 0.3 + uTime * 0.03));
        vec3 L = normalize(vec3(-0.4, 0.8, 0.4));
        float spec = pow(max(dot(reflect(-L, normalize(vN)), normalize(vV)), 0.0), 60.0);
        vec3 c = mix(vec3(1.0), film, 0.65) + spec;
        gl_FragColor = vec4(c, pow(f, 2.2) * 0.75 + spec * 0.9 + 0.03);
      }`,
  });
  const bubbles = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 28, 18), bubbleMat, NBU);
  bubbles.frustumCulled = false; bubbles.renderOrder = 5;
  root.add(bubbles);
  const buData = Array.from({ length: NBU }, () => newBubble(true));
  function newBubble(initial) {
    const a = rand() * Math.PI * 2, d = 0.8 + rand() * 6;
    return { x: Math.cos(a) * d, z: Math.sin(a) * d, y: initial ? rand() * 4 : 0.1, s: 0.03 + rand() * 0.09, v: 0.06 + rand() * 0.12, ph: rand() * 6 };
  }
  animators.push((t, dt) => {
    buData.forEach((b, i) => {
      b.y += b.v * dt;
      if (b.y > 5) buData[i] = b = newBubble(false);
      const wob = 1 + Math.sin(t * 3 + b.ph) * 0.04;
      m4.compose(v3.set(b.x + Math.sin(t * 0.6 + b.ph) * 0.2, b.y + PH, b.z + Math.cos(t * 0.5 + b.ph) * 0.2), q.identity(),
        new THREE.Vector3(b.s * wob, b.s / wob, b.s * wob));
      bubbles.setMatrixAt(i, m4);
    });
    bubbles.instanceMatrix.needsUpdate = true;
  });

  // ---------------------------------------------------- nubes esponjosas ---
  const cloudGeo = new THREE.IcosahedronGeometry(1, 3);
  { const p = cloudGeo.attributes.position, n = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      n.fromBufferAttribute(p, i).normalize();
      const k = 1 + 0.06 * Math.sin(n.x * 9 + n.y * 7) * Math.cos(n.z * 8 - n.x * 5) + 0.03 * Math.sin(n.y * 21 + n.z * 17);
      p.setXYZ(i, n.x * k, n.y * k * (n.y < -0.3 ? 0.75 : 1), n.z * k);
    }
    cloudGeo.computeVertexNormals(); }
  const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, emissive: 0xffffff, emissiveIntensity: 0.18 });
  const puffs = [];
  function addCloud(cx, cy, cz, scale, n) {
    for (let i = 0; i < n; i++) {
      const r = scale * (0.45 + rand() * 0.6);
      puffs.push({ p: new THREE.Vector3(cx + (rand() - 0.5) * scale * 3.4, cy + (rand() - 0.15) * scale * 0.7, cz + (rand() - 0.5) * scale * 1.6),
        s: new THREE.Vector3(r * 1.25, r * 0.9, r), shade: rand() });
    }
  }
  for (let i = 0; i < 24; i++) { const a = rand() * Math.PI * 2, d = 60 + rand() * 100; addCloud(Math.cos(a) * d, 18 + rand() * 35, Math.sin(a) * d, 4 + rand() * 6, 7); }
  for (let i = 0; i < 12; i++) { const a = rand() * Math.PI * 2, d = 28 + rand() * 40; addCloud(Math.cos(a) * d, 0.2, Math.sin(a) * d, 2 + rand() * 2.5, 7); }
  const clouds = new THREE.InstancedMesh(cloudGeo, cloudMat, puffs.length);
  puffs.forEach((pf, i) => { m4.compose(pf.p, q.identity(), pf.s); clouds.setMatrixAt(i, m4); clouds.setColorAt(i, col(0xffffff)); });
  const cloudPivot = new THREE.Group(); cloudPivot.add(clouds); root.add(cloudPivot);
  animators.push(t => { cloudPivot.rotation.y = t * 0.003; });
  function paintClouds(a, b) {
    const ca = col(a), cb = col(b), c = new THREE.Color();
    puffs.forEach((pf, i) => { c.copy(ca).lerp(cb, pf.shade * 0.6); clouds.setColorAt(i, c); });
    clouds.instanceColor.needsUpdate = true;
  }

  // ----------------------------------------------------- figuras flotantes ---
  const starShape = new THREE.Shape();
  for (let i = 0; i < 10; i++) { const r = i % 2 ? 0.22 : 0.55, a = i / 10 * Math.PI * 2 + Math.PI / 2; i ? starShape.lineTo(Math.cos(a) * r, Math.sin(a) * r) : starShape.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
  const fGeos = [
    new THREE.SphereGeometry(0.5, 32, 20),
    new THREE.TorusGeometry(0.42, 0.15, 20, 48),
    new THREE.ExtrudeGeometry(starShape, { depth: 0.16, bevelEnabled: true, bevelSize: 0.07, bevelThickness: 0.08, bevelSegments: 6 }),
    heartGeo,
  ];
  fGeos[2].center();
  const pastel = [0xffb3da, 0xb8a6ff, 0x9fe0ff, 0xfff1a8, 0xb5f5d0, 0xffc9a8];
  const floaters = [];
  for (let i = 0; i < 18; i++) {
    const c = pastel[i % pastel.length];
    const m = new THREE.Mesh(fGeos[i % fGeos.length], new THREE.MeshStandardMaterial({ color: c, roughness: 0.18, metalness: 0.05, emissive: c, emissiveIntensity: 0.15 }));
    const a = rand() * Math.PI * 2, d = 7 + rand() * 20;
    m.position.set(Math.cos(a) * d, 2.5 + rand() * 7, Math.sin(a) * d);
    m.scale.setScalar(0.7 + rand() * 1.5);
    m.userData = { y: m.position.y, ph: rand() * 10, sp: 0.2 + rand() * 0.4, rs: (rand() - 0.5) * 0.4 };
    floaters.push(m); root.add(m);
  }
  animators.push((t, dt) => floaters.forEach(f => {
    const u = f.userData; if (u.held) return;
    f.position.y = u.y + Math.sin(t * u.sp + u.ph) * 0.4; f.rotation.y += u.rs * dt; f.rotation.x = Math.sin(t * 0.3 + u.ph) * 0.3;
  }));

  // --------------------------------------------------- arcoíris y luna ---
  const rainbow = new THREE.Mesh(new THREE.RingGeometry(80, 98, 128, 1, 0, Math.PI), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false,
    vertexShader: `varying vec2 vP; void main(){ vP=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);} `,
    fragmentShader: `varying vec2 vP;
      vec3 hsv(float h){ return clamp(abs(mod(h*6.0+vec3(0.,4.,2.),6.)-3.)-1.,0.,1.); }
      void main(){ float t=(length(vP)-80.0)/18.0; vec3 c=mix(hsv(0.83-t*0.83), vec3(1.0), 0.35);
        float a=smoothstep(0.0,0.15,t)*smoothstep(1.0,0.85,t)*0.42*smoothstep(0.0,20.0,vP.y); gl_FragColor=vec4(c,a);} `,
  }));
  rainbow.position.set(40, -6, -200); rainbow.rotation.y = -0.2;
  root.add(rainbow);
  const moon = new THREE.Group();
  const moonDisc = new THREE.Mesh(new THREE.CircleGeometry(10, 64), new THREE.MeshBasicMaterial({ map: moonTexture(), transparent: true, fog: false, depthWrite: false }));
  moon.add(moonDisc);
  moon.position.set(-90, 80, -170); moon.lookAt(0, 0, 0);
  root.add(moon);

  // --------------------------------------------------------- destellos ---
  const N = 420;
  const sp = new Float32Array(N * 3), seed = new Float32Array(N);
  for (let i = 0; i < N; i++) { sp[i * 3] = (rand() - 0.5) * 40; sp[i * 3 + 1] = rand() * 12; sp[i * 3 + 2] = (rand() - 0.5) * 40; seed[i] = rand(); }
  const sg = new THREE.BufferGeometry();
  sg.setAttribute('position', new THREE.BufferAttribute(sp, 3)); sg.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
  const sparkleMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    uniforms: { uTime, uColor: { value: col(0xffffff) }, uScale: { value: 300 } },
    vertexShader: `attribute float seed; uniform float uTime, uScale; varying float vA;
      void main(){ vec3 p=position; p.y=mod(p.y+uTime*(0.1+seed*0.2),12.0); p.x+=sin(uTime*0.3+seed*20.0)*0.6;
        vec4 mv=modelViewMatrix*vec4(p,1.0); vA=(0.5+0.5*sin(uTime*2.5+seed*40.0))*smoothstep(12.0,9.0,p.y)*smoothstep(0.0,1.0,p.y);
        gl_PointSize=uScale*(0.025+seed*0.04)/-mv.z; gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `uniform vec3 uColor; varying float vA;
      void main(){ vec2 d=gl_PointCoord-0.5; float r=length(d);
        float s=max(0.0,1.0-r*2.2)+max(0.0,0.05-abs(d.x))*max(0.0,1.0-abs(d.y)*2.0)*7.0+max(0.0,0.05-abs(d.y))*max(0.0,1.0-abs(d.x)*2.0)*7.0;
        gl_FragColor=vec4(uColor,s*vA); }`,
  });
  const sparkles = new THREE.Points(sg, sparkleMat); sparkles.frustumCulled = false;
  root.add(sparkles);

  // ------------------------------------------------------------- luces ---
  const hemi = new THREE.HemisphereLight(0xffffff, 0xffe0f0, 1.2);
  const sun = new THREE.DirectionalLight(0xffffff, 1.6); sun.position.set(-4, 10, 6);
  root.add(hemi, sun);
  scene.fog = new THREE.Fog(0xffffff, 40, 260);

  // --------------------------------------------------------------- API ---
  function apply(settings) {
    const t = THEMES[settings.theme] || THEMES.rosa;
    const b = settings.brightness;
    skyU.uTop.value.set(t.skyTop).multiplyScalar(b);
    skyU.uMid.value.set(t.skyMid).multiplyScalar(b);
    skyU.uBottom.value.set(t.skyBottom).multiplyScalar(b);
    skyU.uSun.value.set(t.sun);
    skyU.uStars.value = t.stars;
    skyU.uCloudCol.value.set(t.cloud).multiplyScalar(b);
    skyU.uCloudAmt.value = settings.clouds ? (t.skyClouds ?? 0.8) : 0;
    waterU.uTint.value.set(t.water);
    waterU.uTiles.value = settings.pool ? (t.poolTiles ?? 0.35) : 0;
    waterU.uTileA.value.set(t.floorA); waterU.uTileB.value.set(t.floorB);
    scene.fog.color.set(t.skyMid).multiplyScalar(b);
    paintTiles(t.floorA, t.floorB);
    paintClouds(t.cloud, t.cloudShade);
    portalMat.uniforms.uColor.value.set(t.portal);
    sparkleMat.uniforms.uColor.value.set(t.stars > 0.5 ? 0xfff6c8 : 0xffffff);
    const night = t.stars > 0.5;
    hemi.color.set(night ? 0xb6a8ff : 0xffffff); hemi.groundColor.set(t.floorA);
    hemi.intensity = (night ? 0.7 : 0.75) * b;
    sun.intensity = (night ? 0.35 : 1.1) * b;
    scene.environmentIntensity = night ? 0.7 : 0.5;
    sun.color.set(night ? 0xd8ccff : 0xfff4ea);
    lampGlobeMat.color.set(night ? 0xfff0c0 : 0xfff6fb);
    lampGlows.forEach(g => g.material.color.set(night ? 0xffe7a8 : t.accent));
    moon.visible = night || settings.theme === 'atardecer';
    rainbow.visible = !night;
    clouds.visible = settings.clouds;
    sparkles.visible = settings.sparkles;
    root.traverse(o => { if (o.userData.themeAccent) o.material.color.set(t.accent); });
    // entorno para reflejos
    const prev = envRT;
    envRT = pmrem.fromScene(envScene, 0, 0.1, 200);
    scene.environment = envRT.texture;
    if (prev) prev.dispose();
  }

  function update(t, dt) { uTime.value = t; for (const a of animators) a(t, dt); }

  return { root, apply, update, grabbables, floaters };
}

// ======================================================== utilidades ===
function paint(geo, r, g, b) {
  const n = geo.attributes.position.count, c = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { c[i * 3] = r; c[i * 3 + 1] = g; c[i * 3 + 2] = b; }
  geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
  if (geo.index) { /* mergeGeometries necesita todas indexadas o ninguna */ }
}

function radialTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,255,255,0.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

function butterflyTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 192;
  const g = c.getContext('2d');
  // un ala a cada lado del eje central (x = 128). R = vetas blancas, G = luz
  for (const s of [-1, 1]) {
    g.save(); g.translate(128, 96); g.scale(s, 1);
    g.fillStyle = 'rgb(0,255,0)';
    g.beginPath(); g.ellipse(48, -30, 52, 40, -0.4, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(40, 40, 36, 30, 0.5, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgb(255,200,0)';
    g.beginPath(); g.arc(62, -36, 12, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(44, 44, 8, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgb(255,120,0)'; g.lineWidth = 3;
    for (const a of [-0.9, -0.5, -0.1, 0.4, 0.8]) { g.beginPath(); g.moveTo(4, 0); g.lineTo(Math.cos(a) * 90, Math.sin(a) * 70); g.stroke(); }
    g.restore();
  }
  g.fillStyle = 'rgb(0,60,0)'; g.fillRect(124, 40, 8, 112); // cuerpo
  const t = new THREE.CanvasTexture(c);
  // los canales se leen como datos
  return t;
}

function moonTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(128, 128, 60, 128, 128, 128);
  gr.addColorStop(0, 'rgba(255,248,220,0.5)'); gr.addColorStop(1, 'rgba(255,248,220,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
  g.fillStyle = '#fff7dc'; g.beginPath(); g.arc(128, 128, 70, 0, Math.PI * 2); g.fill();
  g.globalCompositeOperation = 'destination-out';
  g.beginPath(); g.arc(158, 108, 64, 0, Math.PI * 2); g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

function makeNeon(text, color) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 256;
  const g = c.getContext('2d');
  const css = '#' + new THREE.Color(color).getHexString();
  g.font = 'italic 600 130px "Brush Script MT", "Segoe Script", cursive';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const [blur, w, a] of [[40, 14, 0.6], [18, 8, 0.8]]) {
    g.shadowColor = css; g.shadowBlur = blur; g.strokeStyle = css; g.globalAlpha = a; g.lineWidth = w; g.strokeText(text, 512, 128);
  }
  g.globalAlpha = 1; g.shadowBlur = 8; g.fillStyle = '#fff6fb'; g.fillText(text, 512, 128);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(4, 1), mat);
  m.userData.mat = mat;
  return m;
}

export function makeCRT() {
  const g = new THREE.Group();
  const body = new THREE.MeshStandardMaterial({ color: 0xf1e9dc, roughness: 0.55 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x3a3442, roughness: 0.4 });
  // mesita
  const stool = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.24, 0.4, 32), new THREE.MeshStandardMaterial({ color: 0xffd1ea, roughness: 0.5 }));
  stool.position.y = 0.2; g.add(stool);
  const tv = new THREE.Group(); tv.position.y = 0.4; g.add(tv);
  const box = new THREE.Mesh(new RoundedBoxGeometry(0.56, 0.44, 0.42, 4, 0.05), body); box.position.set(0, 0.22, -0.04); tv.add(box);
  const backc = new THREE.Mesh(new RoundedBoxGeometry(0.4, 0.3, 0.2, 3, 0.04), body); backc.position.set(0, 0.22, -0.3); tv.add(backc);
  // pantalla con estática y mensajes
  const sc = document.createElement('canvas'); sc.width = 256; sc.height = 192;
  const sg = sc.getContext('2d');
  const stex = new THREE.CanvasTexture(sc); stex.colorSpace = THREE.SRGBColorSpace;
  const sgeo = new THREE.SphereGeometry(0.9, 24, 16, Math.PI / 2 - 0.22, 0.44, Math.PI / 2 - 0.165, 0.33);
  // reajusta UV al rectángulo
  { sgeo.computeBoundingBox(); const bb = sgeo.boundingBox, p = sgeo.attributes.position, uv = sgeo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (p.getX(i) - bb.min.x) / (bb.max.x - bb.min.x), (p.getY(i) - bb.min.y) / (bb.max.y - bb.min.y)); }
  const screen = new THREE.Mesh(sgeo, new THREE.MeshBasicMaterial({ map: stex, toneMapped: false }));
  screen.position.set(-0.04, 0.235, -0.73); tv.add(screen);
  const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.02, 8, 4), dark);
  bezel.rotation.z = Math.PI / 4; bezel.scale.set(1.12, 0.86, 1); bezel.position.set(-0.04, 0.235, 0.175); tv.add(bezel);
  for (let i = 0; i < 2; i++) {
    const k = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.02, 16), dark);
    k.rotation.x = Math.PI / 2; k.position.set(0.235, 0.3 - i * 0.08, 0.18); tv.add(k);
  }
  const grill = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 0.1), dark); grill.position.set(0.235, 0.1, 0.18); tv.add(grill);
  for (const s of [-1, 1]) {
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.006, 0.5, 6), new THREE.MeshStandardMaterial({ color: 0xdddddd, metalness: 0.9, roughness: 0.2 }));
    ant.position.set(s * 0.12, 0.62, -0.1); ant.rotation.z = -s * 0.5; tv.add(ant);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 6), ant.material); tip.position.set(s * 0.24, 0.84, -0.1); tv.add(tip);
  }
  const msgs = ['¿recuerdas este lugar?', 'no despiertes todavía', 'aquí siempre es verano', 'te estábamos esperando', '♡'];
  let lastDraw = -1, msgIdx = 0;
  g.userData.animate = t => {
    if (t - lastDraw < 0.08) return; lastDraw = t;
    const img = sg.createImageData(256, 192), d = img.data;
    const phase = (t % 9) / 9; // 0..1: estática, luego mensaje
    const noise = phase < 0.25 ? 1 : 0.18;
    for (let i = 0; i < d.length; i += 4) {
      const v = Math.random() * 255 * noise + (1 - noise) * 200;
      d[i] = v * 0.95; d[i + 1] = v * 0.85; d[i + 2] = v; d[i + 3] = 255;
    }
    sg.putImageData(img, 0, 0);
    if (phase >= 0.25) {
      if (phase < 0.27) msgIdx = Math.floor(t / 9) % msgs.length;
      const gr = sg.createLinearGradient(0, 0, 0, 192); gr.addColorStop(0, 'rgba(160,200,255,0.75)'); gr.addColorStop(1, 'rgba(255,180,220,0.75)');
      sg.fillStyle = gr; sg.fillRect(0, 0, 256, 192);
      sg.fillStyle = '#ffffff'; sg.font = '600 22px monospace'; sg.textAlign = 'center';
      sg.shadowColor = '#ff7fc8'; sg.shadowBlur = 6;
      sg.fillText(msgs[msgIdx], 128, 100);
      sg.shadowBlur = 0;
    }
    sg.fillStyle = 'rgba(0,0,0,0.12)';
    for (let y = 0; y < 192; y += 3) sg.fillRect(0, y, 256, 1);
    stex.needsUpdate = true;
  };
  return g;
}
