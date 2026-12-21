// Tu puesto: escritorio, silla, PC con ventana de cristal, teclado con teclas
// de verdad, lámpara-nube, plantita, taza humeante, peluche, foto... y la
// pantalla virtual donde se ve tu PC. Casi todo se puede agarrar y mover.
// Todo cuelga de "rig": "Recentrar" mueve el puesto entero a donde estés.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/RoundedBoxGeometry.js';
import { DESK_COLORS } from './settings.js';
import { buildDecor } from './decor.js';

export const FLOOR_Y = 0.16; // altura de la isla de azulejos

export function createDesk(scene, renderer) {
  const rig = new THREE.Group(); rig.name = 'rig'; rig.position.y = FLOOR_Y;
  scene.add(rig);
  const grabbables = [];
  const animators = [];
  const reg = (obj, id, kind = 'free') => { obj.name = id; obj.userData.defaultPose = pose(obj); grabbables.push({ obj, id, kind }); return obj; };

  // ---------------------------------------------------------- alfombra ---
  const rugC = document.createElement('canvas'); rugC.width = rugC.height = 512;
  const rugTex = new THREE.CanvasTexture(rugC); rugTex.colorSpace = THREE.SRGBColorSpace; rugTex.anisotropy = 8;
  const rug = new THREE.Mesh(new THREE.CircleGeometry(1.5, 96), new THREE.MeshStandardMaterial({ map: rugTex, roughness: 1 }));
  rug.rotation.x = -Math.PI / 2; rug.position.set(0, 0.004, -0.35);
  const rugEdge = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.025, 8, 128), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 }));
  rugEdge.rotation.x = Math.PI / 2; rugEdge.position.set(0, 0.01, -0.35);
  rig.add(rug, rugEdge);
  function paintRug(accent) {
    const g = rugC.getContext('2d');
    const c = '#' + new THREE.Color(accent).getHexString();
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, 512, 512);
    for (let r = 256; r > 0; r -= 28) { g.beginPath(); g.arc(256, 256, r, 0, Math.PI * 2); g.fillStyle = (r / 28 | 0) % 2 ? c : '#fff8fc'; g.fill(); }
    // textura de pelo
    for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(255,255,255,${Math.random() * 0.18})`; g.fillRect(Math.random() * 512, Math.random() * 512, 1, 2); }
    rugTex.needsUpdate = true;
  }

  // ---------------------------------------------------------- escritorio ---
  const desk = new THREE.Group();
  desk.position.set(0, 0, -0.62);
  rig.add(desk);
  const topMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 });
  const legMat = new THREE.MeshStandardMaterial({ color: 0xeeeeee, roughness: 0.35, metalness: 0.1 });
  const DW = 1.5, DD = 0.72;
  const top = new THREE.Mesh(new RoundedBoxGeometry(DW, 0.04, DD, 4, 0.015), topMat);
  desk.add(top);
  const legs = [];
  for (const [x, z] of [[-DW / 2 + 0.07, -DD / 2 + 0.07], [DW / 2 - 0.07, -DD / 2 + 0.07], [-DW / 2 + 0.07, DD / 2 - 0.07], [DW / 2 - 0.07, DD / 2 - 0.07]]) {
    const l = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.03, 1, 16), legMat);
    l.position.set(x, 0, z); desk.add(l); legs.push(l);
  }
  // cajonera bajo el lado izquierdo
  const drawers = new THREE.Group();
  const drawerBox = new THREE.Mesh(new RoundedBoxGeometry(0.4, 0.5, 0.55, 3, 0.02), topMat);
  drawerBox.position.y = 0.25; drawers.add(drawerBox);
  for (let i = 0; i < 3; i++) {
    const front = new THREE.Mesh(new RoundedBoxGeometry(0.36, 0.14, 0.02, 2, 0.008), legMat);
    front.position.set(0, 0.09 + i * 0.155, 0.28); drawers.add(front);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.018, 14, 10), new THREE.MeshStandardMaterial({ color: 0xffd1ea, roughness: 0.2 }));
    knob.position.set(0, 0.09 + i * 0.155, 0.3); knob.userData.accent = true; drawers.add(knob);
  }
  drawers.position.set(-0.5, 0, -0.05);
  desk.add(drawers);
  reg(desk, 'desk', 'desk');
  grabbables[grabbables.length - 1].nearObj = top; // de cerca sólo se agarra por el tablero

  const props = new THREE.Group(); // lo que va encima del escritorio
  desk.add(props);

  // PC con ventana de cristal e interior detallado
  const pc = makePC(animators);
  pc.position.set(0.56, 0.235, -0.12);
  props.add(reg(pc, 'pc'));

  // teclado con teclas individuales
  const kb = makeKeyboardProp();
  kb.position.set(-0.04, 0.012, 0.16);
  props.add(reg(kb, 'teclado'));
  const mouse = new THREE.Group();
  const mouseBody = new THREE.Mesh(new THREE.SphereGeometry(0.035, 24, 16), new THREE.MeshStandardMaterial({ color: 0xfaf6ff, roughness: 0.25 }));
  mouseBody.scale.set(0.9, 0.45, 1.4); mouseBody.position.y = 0.012; mouse.add(mouseBody);
  const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.006, 12), new THREE.MeshStandardMaterial({ color: 0xff9fd2 }));
  wheel.rotation.z = Math.PI / 2; wheel.position.set(0, 0.028, -0.02); mouse.add(wheel);
  mouse.position.set(0.3, 0.008, 0.17);
  props.add(reg(mouse, 'raton'));
  const pad = new THREE.Mesh(new RoundedBoxGeometry(0.26, 0.004, 0.22, 2, 0.002), new THREE.MeshStandardMaterial({ color: 0xffd1ea, roughness: 1 }));
  pad.userData.accent = true;
  pad.position.set(0.3, 0.004, 0.17); props.add(pad);

  // decoración del escritorio (mismas piezas que el menú "Decorar")
  const deskDecor = [
    ['planta', 'flores', [-0.64, 0.0, -0.2], 0],
    ['lampara', 'nube', [-0.42, 0.0, -0.24], 0.3],
    ['taza', 'taza', [0.36, 0.0, 0.0], -0.4],
    ['peluche', 'conejo', [-0.62, 0.0, 0.12], 0.5],
    ['foto', 'foto', [0.18, 0.0, -0.27], -0.2],
  ];
  for (const [id, type, p, ry] of deskDecor) {
    const d = buildDecor(type, animators, { light: type === 'nube' });
    d.position.set(...p); d.rotation.y = ry;
    props.add(reg(d, id));
  }

  // ------------------------------------------------------------ silla ---
  const chair = new THREE.Group();
  const chairMat = new THREE.MeshStandardMaterial({ color: 0xffb6dc, roughness: 0.8 });
  const chairDark = new THREE.MeshStandardMaterial({ color: 0xf6f0ff, roughness: 0.3, metalness: 0.2 });
  const seat = new THREE.Mesh(new RoundedBoxGeometry(0.52, 0.1, 0.5, 4, 0.045), chairMat);
  seat.position.y = 0.48; chair.add(seat);
  const back = new THREE.Mesh(new RoundedBoxGeometry(0.5, 0.62, 0.09, 4, 0.04), chairMat);
  back.position.set(0, 0.86, 0.25); back.rotation.x = -0.12; chair.add(back);
  // botones de capitoné
  for (const [x, y] of [[-0.12, 0.75], [0.12, 0.75], [0, 0.88], [-0.12, 1.0], [0.12, 1.0]]) {
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.012, 10, 8), chairDark);
    b.position.set(x, y, 0.2 + (y - 0.86) * 0.12); chair.add(b);
  }
  for (const x of [-0.18, 0.18]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.085, 20, 14), chairMat);
    ear.position.set(x, 1.18, 0.29); ear.scale.set(1, 0.85, 0.5); chair.add(ear);
  }
  for (const s of [-1, 1]) {
    const arm = new THREE.Mesh(new RoundedBoxGeometry(0.06, 0.04, 0.36, 2, 0.015), chairMat);
    arm.position.set(s * 0.29, 0.68, 0.02); chair.add(arm);
    const armPost = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.18, 10), chairDark);
    armPost.position.set(s * 0.29, 0.58, 0.08); chair.add(armPost);
  }
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.36, 16), chairDark);
  post.position.y = 0.26; chair.add(post);
  for (let i = 0; i < 5; i++) {
    const a = i / 5 * Math.PI * 2;
    const arm = new THREE.Mesh(new RoundedBoxGeometry(0.3, 0.03, 0.045, 2, 0.012), chairDark);
    arm.position.set(Math.cos(a) * 0.15, 0.08, Math.sin(a) * 0.15); arm.rotation.y = -a; chair.add(arm);
    const w = new THREE.Mesh(new THREE.SphereGeometry(0.03, 14, 10), chairMat);
    w.position.set(Math.cos(a) * 0.29, 0.03, Math.sin(a) * 0.29); chair.add(w);
  }
  chair.position.set(0, 0, 0.05);
  rig.add(reg(chair, 'silla', 'floor'));

  // ----------------------------------------------------------- pantalla ---
  const screen = new THREE.Group();
  rig.add(screen);
  const placeholder = makePlaceholder();
  const screenMat = new THREE.MeshBasicMaterial({ map: placeholder.tex, toneMapped: false });
  const screenMesh = new THREE.Mesh(new THREE.BufferGeometry(), screenMat);
  screenMesh.name = 'screen';
  const bezel = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ color: 0xfff6fb, roughness: 0.25, side: THREE.DoubleSide }));
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({ map: radialTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xff9fd2, opacity: 0.45 }));
  screen.add(glow, bezel, screenMesh);
  grabbables.push({ obj: screen, id: 'screen', kind: 'screen' });

  let aspect = 16 / 9, cur = { w: 0, a: 0, c: -1 };
  function curvedPlane(w, h, curve, inflate = 0) {
    const g = new THREE.PlaneGeometry(w + inflate, h + inflate, 48, 1);
    if (curve > 0.001) {
      const theta = curve * 1.4, R = w / theta, p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const a = p.getX(i) / R; p.setX(i, R * Math.sin(a)); p.setZ(i, R * (1 - Math.cos(a))); }
      g.computeVertexNormals();
    }
    g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }
  function rebuildScreen(w, curve) {
    if (cur.w === w && cur.a === aspect && cur.c === curve) return;
    cur = { w, a: aspect, c: curve };
    const h = w / aspect;
    screenMesh.geometry.dispose(); bezel.geometry.dispose();
    screenMesh.geometry = curvedPlane(w, h, curve);
    bezel.geometry = curvedPlane(w, h, curve, Math.max(0.02, w * 0.018));
    bezel.position.z = -0.006;
    glow.scale.set(w * 1.5, h * 1.6, 1); glow.position.z = -0.03;
  }

  // ------------------------------------------------------------- API ---
  let settingsRef = null;
  function setDeskHeight(H) {
    top.position.y = H - 0.02;
    for (const l of legs) { l.scale.y = H - 0.04; l.position.y = (H - 0.04) / 2; }
    drawers.scale.y = THREE.MathUtils.clamp((H - 0.1) / 0.64, 0.6, 1.6);
    props.position.y = H;
  }
  function apply(settings, theme) {
    settingsRef = settings;
    const dc = DESK_COLORS[settings.deskColor] || DESK_COLORS.blanco;
    topMat.color.set(dc.top); legMat.color.set(dc.leg);
    setDeskHeight(settings.deskHeight);
    chairMat.color.set(theme.accent);
    glow.material.color.set(theme.accent);
    rig.traverse(o => { if (o.userData.accent && o.material) o.material.color.set(theme.accent); });
    paintRug(theme.accent);
    applyScreen(settings);
  }
  function applyScreen(settings) {
    rebuildScreen(settings.screenWidth, settings.screenCurve);
    screen.position.set(settings.screenX, settings.screenY, settings.screenZ);
    screen.rotation.set(THREE.MathUtils.degToRad(settings.screenPitch), THREE.MathUtils.degToRad(settings.screenYaw), 0, 'YXZ');
  }
  function setVideo(videoEl) {
    if (!videoEl) { screenMat.map = placeholder.tex; screenMat.needsUpdate = true; return; }
    const tex = new THREE.VideoTexture(videoEl);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter;
    tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    screenMat.map = tex; screenMat.needsUpdate = true;
  }
  function setAspect(a) {
    if (!a || !isFinite(a) || Math.abs(a - aspect) < 0.001) return;
    aspect = a; if (settingsRef) rebuildScreen(settingsRef.screenWidth, settingsRef.screenCurve);
  }
  function update(t, dt) { for (const a of animators) a(t, dt); }

  return { rig, desk, props, screen, screenMesh, chair, grabbables, animators, apply, applyScreen, setDeskHeight, rebuildScreen,
    setVideo, setAspect, setPlaceholderText: l => placeholder.draw(l), update };
}

export function pose(o) {
  return [o.position.x, o.position.y, o.position.z, o.quaternion.x, o.quaternion.y, o.quaternion.z, o.quaternion.w, o.scale.x];
}
export function setPose(o, p) {
  if (!p) return;
  o.position.set(p[0], p[1], p[2]); o.quaternion.set(p[3], p[4], p[5], p[6]); o.scale.setScalar(p[7] || 1);
}

// ================================================================ piezas ===
function makePC(animators) {
  const pc = new THREE.Group();
  const caseMat = new THREE.MeshStandardMaterial({ color: 0xf8f4ff, roughness: 0.3 });
  const W = 0.21, H = 0.45, D = 0.43;
  // carcasa abierta por el lado izquierdo (hacia ti), con cristal
  const parts = [
    [W, 0.015, D, 0, H / 2 - 0.0075, 0], [W, 0.015, D, 0, -H / 2 + 0.0075, 0],
    [0.01, H, D, W / 2 - 0.005, 0, 0], [W, H, 0.012, 0, 0, -D / 2 + 0.006],
  ];
  for (const [w, h, d, x, y, z] of parts) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), caseMat); m.position.set(x, y, z); pc.add(m); }
  const front = new THREE.Mesh(new RoundedBoxGeometry(W + 0.01, H + 0.01, 0.02, 3, 0.008), caseMat); front.position.z = D / 2; pc.add(front);
  // placa base
  const mbC = document.createElement('canvas'); mbC.width = 256; mbC.height = 256;
  const g = mbC.getContext('2d');
  g.fillStyle = '#f2eefa'; g.fillRect(0, 0, 256, 256);
  g.strokeStyle = '#d9cfee'; g.lineWidth = 2;
  for (let i = 0; i < 40; i++) { g.beginPath(); const x = Math.random() * 256, y = Math.random() * 256; g.moveTo(x, y); g.lineTo(x + (Math.random() - 0.5) * 120, y); g.lineTo(x + (Math.random() - 0.5) * 120, y + (Math.random() - 0.5) * 80); g.stroke(); }
  g.fillStyle = '#e0d6f2'; g.fillRect(150, 30, 70, 70); g.fillStyle = '#cfc4e6'; g.fillRect(30, 180, 190, 20);
  const mbTex = new THREE.CanvasTexture(mbC); mbTex.colorSpace = THREE.SRGBColorSpace;
  const mb = new THREE.Mesh(new THREE.PlaneGeometry(D - 0.04, H - 0.04), new THREE.MeshStandardMaterial({ map: mbTex, roughness: 0.6 }));
  mb.rotation.y = -Math.PI / 2; mb.position.x = W / 2 - 0.012; pc.add(mb);
  // disipador de CPU con ventilador
  const cooler = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.05, 24), new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.6, roughness: 0.25 }));
  cooler.rotation.z = Math.PI / 2; cooler.position.set(W / 2 - 0.04, 0.09, 0.02); pc.add(cooler);
  // RAM con luces
  const ram = [];
  for (let i = 0; i < 4; i++) {
    const r = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.11, 0.008), new THREE.MeshBasicMaterial({ color: 0xff9fd2 }));
    r.position.set(W / 2 - 0.03, 0.08, -0.06 - i * 0.014); pc.add(r); ram.push(r);
  }
  // gráfica
  const gpu = new THREE.Mesh(new RoundedBoxGeometry(0.06, 0.05, 0.3, 2, 0.01), new THREE.MeshStandardMaterial({ color: 0xece6f8, roughness: 0.3 }));
  gpu.position.set(W / 2 - 0.05, -0.04, 0.02); pc.add(gpu);
  const ring = (r, x, y, z, rotY) => {
    const f = new THREE.Mesh(new THREE.TorusGeometry(r, 0.006, 8, 32), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    f.position.set(x, y, z); f.rotation.y = rotY; pc.add(f); return f;
  };
  const glowRings = [ring(0.025, W / 2 - 0.081, -0.04, -0.06, Math.PI / 2), ring(0.025, W / 2 - 0.081, -0.04, 0.09, Math.PI / 2)];
  for (const y of [0.12, -0.02, -0.15]) glowRings.push(ring(0.05, 0, y, D / 2 - 0.012, 0));
  const blades = new THREE.Mesh(new THREE.CircleGeometry(0.045, 5), new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.4 }));
  blades.position.set(0, 0.12, D / 2 - 0.015); pc.add(blades);
  // cristal
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(D - 0.01, H - 0.01), new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.12, roughness: 0.05, metalness: 0.1 }));
  glass.rotation.y = -Math.PI / 2; glass.position.x = -W / 2; pc.add(glass);
  // luz de encendido
  const led = new THREE.Mesh(new THREE.CircleGeometry(0.006, 16), new THREE.MeshBasicMaterial({ color: 0x9dffc8 }));
  led.position.set(0.07, H / 2 - 0.03, D / 2 + 0.011); pc.add(led);
  animators.push(t => {
    const hue = (t * 0.06) % 1;
    glowRings.forEach((r, i) => r.material.color.setHSL((hue + i * 0.12) % 1, 0.75, 0.75));
    ram.forEach((r, i) => r.material.color.setHSL((hue + 0.5 + Math.sin(t * 2 + i) * 0.08) % 1, 0.8, 0.75));
    blades.rotation.z = t * 12;
  });
  return pc;
}

function makeKeyboardProp() {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new RoundedBoxGeometry(0.44, 0.02, 0.15, 3, 0.008), new THREE.MeshStandardMaterial({ color: 0xfaf6ff, roughness: 0.35 }));
  base.position.y = 0.01; g.add(base);
  const capGeo = new RoundedBoxGeometry(0.024, 0.012, 0.024, 2, 0.004);
  const rows = [14, 14, 13, 12, 8];
  const n = rows.reduce((a, b) => a + b, 0);
  const caps = new THREE.InstancedMesh(capGeo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 }), n);
  const cols = [0xffd1ea, 0xe3dbff, 0xd4f0ff, 0xffffff, 0xfff1c9].map(c => new THREE.Color(c));
  const m = new THREE.Matrix4(); let k = 0;
  rows.forEach((cnt, r) => {
    const w = r === 4 ? [1, 1, 1, 5.5, 1, 1, 1, 1] : null;
    let x = -0.205;
    for (let i = 0; i < cnt; i++) {
      const sx = w ? w[i] : (r === 3 && (i === 0 || i === cnt - 1) ? 1.6 : r === 2 && i === cnt - 1 ? 1.5 : 1);
      const width = 0.0285 * sx;
      m.makeScale(sx * 0.95 + (sx > 1 ? 0.15 : 0), 1, 1).setPosition(x + width / 2, 0.026, -0.058 + r * 0.029);
      caps.setMatrixAt(k, m); caps.setColorAt(k, cols[(r * 3 + i) % 4 === 0 ? 0 : (i % 7 === 0 ? 1 : 3)]);
      x += width; k++;
    }
  });
  g.add(caps);
  return g;
}

function radialTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

function makePlaceholder() {
  const c = document.createElement('canvas'); c.width = 1280; c.height = 720;
  const g = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  function draw(lines) {
    const gr = g.createLinearGradient(0, 0, 0, 720);
    gr.addColorStop(0, '#a9d8ff'); gr.addColorStop(0.6, '#ffd1ec'); gr.addColorStop(1, '#fff4fb');
    g.fillStyle = gr; g.fillRect(0, 0, 1280, 720);
    g.fillStyle = 'rgba(255,255,255,0.85)';
    for (const [x, y, s] of [[200, 160, 1], [1050, 120, 0.8], [900, 560, 1.2], [260, 590, 0.7]])
      for (const [dx, dy, r] of [[0, 0, 50], [50, -20, 60], [105, 0, 48], [50, 15, 50]]) { g.beginPath(); g.arc(x + dx * s, y + dy * s, r * s, 0, Math.PI * 2); g.fill(); }
    g.fillStyle = '#4a3b66'; g.textAlign = 'center';
    g.font = '600 64px system-ui, sans-serif'; g.fillText('✦ Dream Desk ✦', 640, 300);
    g.font = '36px system-ui, sans-serif';
    (lines || []).forEach((l, i) => g.fillText(l, 640, 380 + i * 52));
    tex.needsUpdate = true;
  }
  draw(['Esperando a tu PC…']);
  return { tex, draw };
}
