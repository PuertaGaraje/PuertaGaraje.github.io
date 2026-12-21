import * as THREE from 'three';
import { loadSettings, saveSettings, THEMES, DEFAULTS } from './settings.js';
import { createLobby } from './lobby.js';
import { createDesk, FLOOR_Y, pose, setPose } from './desk.js';
import { buildDecor } from './decor.js';
import { Menu, Keyboard, Pairing } from './panels.js';
import { createNet } from './net.js';
import { createMusic } from './music.js';

// ------------------------------------------------------------- base ---
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.95;
renderer.xr.enabled = true;
renderer.xr.setReferenceSpaceType('local-floor');
renderer.xr.setFoveation(0);
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.02, 1200);
const user = new THREE.Group();       // tú: cámara, mandos y manos. Estás de pie sobre la isla.
user.position.y = FLOOR_Y;
user.add(camera);
scene.add(user);
camera.position.set(0, 1.15, 0.05);

const settings = loadSettings();
const lobby = createLobby(scene, renderer);
const desk = createDesk(scene, renderer);
const music = createMusic();
const video = document.getElementById('remote');
const hudNet = document.getElementById('net');

function applyAll() {
  const theme = THEMES[settings.theme] || THEMES.rosa;
  lobby.apply(settings);
  desk.apply(settings, theme);
  music.setVolume(settings.musicVolume);
  if (music.started) settings.music ? music.start() : music.stop();
  saveSettings(settings);
}

// ------------------------------------------------------- agarrables ---
const grabbables = [];
function addGrabbable(entry) { entry.obj.userData.grab = entry; grabbables.push(entry); return entry; }
[...desk.grabbables, ...lobby.grabbables].forEach(addGrabbable);

function restorePoses() {
  for (const e of grabbables) {
    if (e.kind === 'screen' || e.kind === 'panel' || e.decor) continue;
    const p = settings.poses[e.id] || e.obj.userData.defaultPose;
    if (p) setPose(e.obj, p);
  }
}
function spawnDecor(type, poseArr, id) {
  const obj = buildDecor(type, desk.animators);
  id = id || 'decor:' + Date.now().toString(36) + Math.floor(Math.random() * 1e4);
  obj.name = id;
  desk.rig.add(obj);
  if (poseArr) setPose(obj, poseArr);
  addGrabbable({ obj, id, kind: 'free', decor: true });
  return obj;
}
function removeDecor(entry) {
  entry.obj.parent.remove(entry.obj);
  grabbables.splice(grabbables.indexOf(entry), 1);
  settings.decor = settings.decor.filter(d => d.id !== entry.id);
  saveSettings(settings); menu.redraw();
}
function persist(entry) {
  const o = entry.obj;
  if (entry.kind === 'screen') {
    settings.screenX = round(o.position.x); settings.screenY = round(o.position.y); settings.screenZ = round(o.position.z);
    const e = new THREE.Euler().setFromQuaternion(o.quaternion, 'YXZ');
    settings.screenPitch = Math.round(THREE.MathUtils.radToDeg(e.x));
    settings.screenYaw = Math.round(THREE.MathUtils.radToDeg(e.y));
  } else if (entry.decor) {
    const d = settings.decor.find(d => d.id === entry.id);
    if (d) d.pose = pose(o);
  } else if (entry.id && entry.kind !== 'panel') {
    settings.poses[entry.id] = pose(o);
  }
  saveSettings(settings); menu.redraw();
}
const round = v => Math.round(v * 1000) / 1000;

// ------------------------------------------------------------ paneles ---
const menu = new Menu(settings, applyAll, action => {
  if (action === 'close') menu.mesh.visible = false;
  else if (action === 'recenter') recenter();
  else if (action === 'pair') { pairing.code = ''; showPairing(true); menu.mesh.visible = false; }
  else if (action === 'resetPoses') { settings.poses = {}; restorePoses(); saveSettings(settings); }
  else if (action === 'reset') {
    const keep = { theme: settings.theme, decor: settings.decor };
    Object.assign(settings, structuredClone(DEFAULTS), keep);
    restorePoses(); applyAll();
  } else if (action === 'clearDecor') {
    for (const e of grabbables.filter(e => e.decor)) e.obj.parent.remove(e.obj);
    grabbables.splice(0, grabbables.length, ...grabbables.filter(e => !e.decor));
    settings.decor = []; saveSettings(settings);
  } else if (action.startsWith('spawn:')) {
    const type = action.slice(6);
    const { p, yaw, dir } = headPose();
    const world = p.clone().addScaledVector(dir, 0.45); world.y -= 0.35;
    const obj = spawnDecor(type);
    desk.rig.worldToLocal(world);
    obj.position.copy(world);
    obj.rotation.y = yaw - desk.rig.rotation.y;
    settings.decor.push({ id: obj.name, type, pose: pose(obj) });
    saveSettings(settings);
  }
});
const keyboard = new Keyboard(m => net.input(m));
const pairing = new Pairing(code => net.setCode(code));
menu.mesh.visible = false; keyboard.mesh.visible = false; pairing.mesh.visible = false;
scene.add(menu.mesh, keyboard.mesh, pairing.mesh);
addGrabbable({ obj: pairing.mesh, kind: 'panel' });
function showPairing(show) {
  if (show === pairing.mesh.visible) return;
  pairing.mesh.visible = show;
  if (show) { placeInFront(pairing.mesh, 0.62, 0, 0.12, 0.12); pairing.redraw(); }
}
addGrabbable({ obj: menu.mesh, kind: 'panel' });
addGrabbable({ obj: keyboard.mesh, kind: 'panel' });

// ------------------------------------------------------------- red ---
const net = createNet({
  video,
  onStatus(text, ok) {
    hudNet.textContent = text;
    menu.setStatus(text);
    if (pairing.mesh.visible) pairing.setMessage(text);
    if (!ok) desk.setPlaceholderText(wrap(text, 52));
  },
  onStream(v) { desk.setVideo(v); },
  onAspect(a) { desk.setAspect(a); },
  onNeedCode(show) { showPairing(show); },
});
video.addEventListener('resize', () => video.videoWidth && desk.setAspect(video.videoWidth / video.videoHeight));
function wrap(t, n) {
  const out = []; let line = '';
  for (const w of t.split(' ')) { if ((line + ' ' + w).trim().length > n) { out.push(line.trim()); line = w; } else line += ' ' + w; }
  out.push(line.trim()); return out;
}

// ---------------------------------------------------------- utilidades ---
const _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _e = new THREE.Euler();
function headPose() {
  const p = new THREE.Vector3(); camera.getWorldPosition(p);
  camera.getWorldDirection(_v); _v.y = 0;
  if (_v.lengthSq() < 1e-6) _v.set(0, 0, -1);
  _v.normalize();
  return { p, yaw: Math.atan2(-_v.x, -_v.z), dir: _v.clone() };
}
function placeInFront(obj, dist, side, down, tilt) {
  const { p, yaw, dir } = headPose();
  const right = new THREE.Vector3(-dir.z, 0, dir.x);
  obj.position.copy(p).addScaledVector(dir, dist).addScaledVector(right, side);
  obj.position.y -= down;
  obj.rotation.set(-tilt, yaw, 0, 'YXZ');
}
function toggleMenu() {
  menu.mesh.visible = !menu.mesh.visible;
  if (menu.mesh.visible) { placeInFront(menu.mesh, 0.6, -0.25, 0.1, 0.15); menu.redraw(); }
}
function toggleKeyboard() {
  keyboard.mesh.visible = !keyboard.mesh.visible;
  if (keyboard.mesh.visible) placeInFront(keyboard.mesh, 0.42, 0, 0.38, 0.75);
}
function recenter() {
  const { p, yaw } = headPose();
  desk.rig.position.set(p.x, FLOOR_Y, p.z);
  desk.rig.rotation.y = yaw;
}

// -------------------------------------------------------- punteros ---
// Un "puntero" es un mando, una mano o el ratón. Todos funcionan igual:
// apuntan con un rayo, y pueden agarrar cosas de cerca o a distancia.
const raycaster = new THREE.Raycaster();
raycaster.camera = camera;
const tmpM = new THREE.Matrix4();

function uiTargets() {
  const t = [];
  if (menu.mesh.visible) t.push(menu.mesh);
  if (keyboard.mesh.visible) t.push(keyboard.mesh);
  if (pairing.mesh.visible) t.push(pairing.mesh);
  t.push(desk.screenMesh);
  return t;
}
function castRay(origin, dir) {
  raycaster.set(origin, dir); raycaster.far = 40;
  const objs = uiTargets();
  for (const e of grabbables) if (e.obj.visible && e.kind !== 'panel') objs.push(e.obj);
  const hits = raycaster.intersectObjects(objs, true);
  return hits.find(h => h.object.visible && !h.object.isSprite) || null;
}
function grabOf(obj) { while (obj) { if (obj.userData.grab) return obj.userData.grab; obj = obj.parent; } return null; }
const isUI = o => o === desk.screenMesh || o === menu.mesh || o === keyboard.mesh || o === pairing.mesh;

// ¿hay algo al alcance de la mano?
const _box = new THREE.Box3();
function nearGrabbable(point) {
  let best = null, bestVol = Infinity;
  for (const e of grabbables) {
    if (!e.obj.visible) continue;
    _box.setFromObject(e.nearObj || e.obj).expandByScalar(0.035);
    if (!_box.containsPoint(point)) continue;
    const s = _box.getSize(_v), vol = s.x * s.y * s.z;
    if (vol < bestVol) { best = e; bestVol = vol; }
  }
  return best;
}

function makePointer(name) {
  const p = { name, hit: null, uv: null, downScreen: false, lastSent: null, scrollAcc: 0, grab: null, gamepad: null, hand: null,
    near: null, point: new THREE.Vector3() };
  p.highlight = new THREE.Box3Helper(new THREE.Box3(), 0xff7fc8);
  p.highlight.visible = false; p.highlight.material.depthTest = false; p.highlight.material.transparent = true; p.highlight.renderOrder = 20;
  scene.add(p.highlight);
  return p;
}

function pointerHover(p) {
  const hit = p.hit;
  for (const panel of [menu, keyboard, pairing]) {
    if (hit && hit.object === panel.mesh) panel.setHover(panel.hit(hit.uv));
    else if (p.panelHover === panel) panel.setHover(null);
  }
  p.panelHover = hit && hit.object.userData.panel || null;
  p.uv = null;
  if (hit && hit.object === desk.screenMesh) {
    p.uv = { x: hit.uv.x, y: 1 - hit.uv.y };
    const l = p.lastSent;
    if (!l || Math.abs(l.x - p.uv.x) > 0.0004 || Math.abs(l.y - p.uv.y) > 0.0004) { net.move(p.uv.x, p.uv.y); p.lastSent = p.uv; }
  }
}

function updateHighlight(p) {
  let target = p.grab ? p.grab.entry : p.near;
  if (!target && p.hit && !isUI(p.hit.object)) target = grabOf(p.hit.object);
  if (target && target.kind === 'panel') target = null;
  p.highlight.visible = !!target;
  if (target) p.highlight.box.setFromObject(target.obj).expandByScalar(0.01);
  if (target !== p.lastTarget && target && !p.grab) pulse(p, 0.08, 8);
  p.lastTarget = target;
}

// gatillo / pellizco
function pointerDown(p, button = 'left') {
  if (p.near) { startGrab(p, p.near); return; }                 // de cerca: agarrar
  const hit = p.hit;
  if (!hit) return;
  if (hit.object === desk.screenMesh && p.uv) {
    net.input({ type: 'down', x: p.uv.x, y: p.uv.y, button }); p.downScreen = button;
  } else if (hit.object === keyboard.mesh) {
    keyboard.click(keyboard.hit(hit.uv)); pulse(p, 0.25, 15);
  } else if (hit.object === pairing.mesh) {
    pairing.click(pairing.hit(hit.uv)); pulse(p, 0.25, 15);
  } else if (hit.object === menu.mesh) {
    menu.pressed = menu.hit(hit.uv); menu.redraw();
  } else {
    const g = grabOf(hit.object); if (g) startGrab(p, g);        // a distancia: agarrar
  }
  pulse(p, 0.15, 10);
}
function pointerUp(p) {
  if (p.grab) { endGrab(p); return; }
  if (p.downScreen) {
    const uv = p.uv || p.lastSent || { x: 0.5, y: 0.5 };
    net.input({ type: 'up', x: uv.x, y: uv.y, button: p.downScreen }); p.downScreen = false;
  }
  if (menu.pressed) {
    const b = p.hit && p.hit.object === menu.mesh ? menu.hit(p.hit.uv) : null;
    const pressed = menu.pressed; menu.pressed = null;
    if (b && b.id === pressed.id) { menu.click(b); pulse(p, 0.3, 20); } else menu.redraw();
  }
}
// botón lateral: agarrar siempre (de cerca o lo que apuntes, también menú y teclado)
function squeezeDown(p) {
  const e = p.near || (p.hit && grabOf(p.hit.object));
  if (e) startGrab(p, e);
}

function pulse(p, i, ms) {
  const h = p.gamepad && p.gamepad.hapticActuators && p.gamepad.hapticActuators[0];
  if (h && h.pulse) h.pulse(i, ms);
}

// ------------------------------------------------------------ agarrar ---
const allPointers = [];
function startGrab(p, entry) {
  if (p.grab) return;
  const other = allPointers.find(o => o !== p && o.grab && o.grab.entry === entry && !o.grab.secondary);
  if (other) {                       // segunda mano: estirar / encoger
    p.grab = { entry, secondary: true };
    other.grab.two = { p, startDist: Math.max(0.05, p.point.distanceTo(other.point)),
      startW: settings.screenWidth, startScale: entry.obj.scale.x };
    pulse(p, 0.4, 30); return;
  }
  const obj = entry.obj; obj.updateMatrixWorld();
  p.ctrl.updateMatrixWorld();
  p.grab = { entry, offset: new THREE.Matrix4().copy(p.ctrl.matrixWorld).invert().multiply(obj.matrixWorld),
    startY: obj.position.y, startH: settings.deskHeight };
  pulse(p, 0.45, 35);
}
function endGrab(p) {
  const g = p.grab; if (!g) return;
  p.grab = null;
  if (g.secondary) {
    const prim = allPointers.find(o => o.grab && o.grab.entry === g.entry);
    if (prim) delete prim.grab.two;
    persist(g.entry); return;
  }
  // si la otra mano seguía agarrando, que tome el control
  const sec = allPointers.find(o => o.grab && o.grab.entry === g.entry && o.grab.secondary);
  if (sec) { sec.grab = null; startGrab(sec, g.entry); }
  if (g.entry.kind === 'desk') applyAll();
  persist(g.entry);
}

function updateGrab(p, dt) {
  const g = p.grab; if (!g || g.secondary) return;
  const e = g.entry, obj = e.obj;
  // stick mientras agarras: arriba/abajo acerca/aleja, lados gira (o cambia el tamaño de la pantalla)
  if (p.gamepad) {
    const ay = p.gamepad.axes[3] || 0, ax = p.gamepad.axes[2] || 0;
    if (Math.abs(ay) > 0.2) g.offset.premultiply(tmpM.makeTranslation(0, 0, ay * dt * 1.5));
    if (Math.abs(ax) > 0.3) {
      if (e.kind === 'screen') {
        settings.screenWidth = THREE.MathUtils.clamp(settings.screenWidth * (1 + ax * dt * 0.9), 0.4, 6);
        desk.rebuildScreen(settings.screenWidth, settings.screenCurve);
      } else g.offset.multiply(tmpM.makeRotationY(-ax * dt * 2));
    }
  }
  p.ctrl.updateMatrixWorld();
  const world = tmpM.copy(p.ctrl.matrixWorld).multiply(g.offset);
  obj.parent.updateMatrixWorld();
  const local = new THREE.Matrix4().copy(obj.parent.matrixWorld).invert().multiply(world);
  const pos = new THREE.Vector3(); local.decompose(pos, _q, _s);
  _e.setFromQuaternion(_q, 'YXZ');
  if (e.kind === 'screen') _e.z = 0;
  if (e.kind === 'floor' || e.kind === 'desk') { _e.x = 0; _e.z = 0; }
  if (e.kind === 'floor') pos.y = 0;
  if (e.kind === 'desk') {
    settings.deskHeight = THREE.MathUtils.clamp(g.startH + (pos.y - g.startY), 0.5, 1.2);
    desk.setDeskHeight(settings.deskHeight);
    pos.y = 0;
  }
  obj.position.copy(pos); obj.quaternion.setFromEuler(_e);
  if (g.two) {
    const ratio = p.point.distanceTo(g.two.p.point) / g.two.startDist;
    if (e.kind === 'screen') {
      settings.screenWidth = THREE.MathUtils.clamp(g.two.startW * ratio, 0.4, 6);
      desk.rebuildScreen(settings.screenWidth, settings.screenCurve);
    } else if (e.kind === 'free' || e.kind === 'panel') {
      obj.scale.setScalar(THREE.MathUtils.clamp(g.two.startScale * ratio, 0.2, 6));
    }
  }
}

// ------------------------------------------------- mandos y manos VR ---
const HAND_JOINTS = ['wrist', 'thumb-metacarpal', 'thumb-phalanx-proximal', 'thumb-phalanx-distal', 'thumb-tip',
  'index-finger-metacarpal', 'index-finger-phalanx-proximal', 'index-finger-phalanx-intermediate', 'index-finger-phalanx-distal', 'index-finger-tip',
  'middle-finger-metacarpal', 'middle-finger-phalanx-proximal', 'middle-finger-phalanx-intermediate', 'middle-finger-phalanx-distal', 'middle-finger-tip',
  'ring-finger-metacarpal', 'ring-finger-phalanx-proximal', 'ring-finger-phalanx-intermediate', 'ring-finger-phalanx-distal', 'ring-finger-tip',
  'pinky-finger-metacarpal', 'pinky-finger-phalanx-proximal', 'pinky-finger-phalanx-intermediate', 'pinky-finger-phalanx-distal', 'pinky-finger-tip'];
const xrPointers = [];
const jointGeo = new THREE.SphereGeometry(1, 12, 8);
for (let i = 0; i < 2; i++) {
  const ctrl = renderer.xr.getController(i);
  const grip = renderer.xr.getControllerGrip(i);
  const hand = renderer.xr.getHand(i);
  user.add(ctrl, grip, hand);
  const p = makePointer('xr' + i);
  Object.assign(p, { ctrl, grip, handObj: hand, connected: false });

  const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, -1)]),
    new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6 }));
  ctrl.add(line);
  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.006, 12, 8), new THREE.MeshBasicMaterial({ color: 0xff7fc8, depthTest: false }));
  tip.renderOrder = 10; scene.add(tip);
  p.line = line; p.tip = tip;

  // mando: una cápsula pastel con un aro
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.018, 0.08, 4, 12), new THREE.MeshStandardMaterial({ color: 0xffe3f3, roughness: 0.4 }));
  body.rotation.x = Math.PI / 2 + 0.6; grip.add(body);
  const ringc = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.006, 8, 32), new THREE.MeshStandardMaterial({ color: 0xff9fd2, emissive: 0xff9fd2, emissiveIntensity: 0.4 }));
  ringc.position.set(0, 0.02, -0.03); ringc.rotation.x = 0.4; grip.add(ringc);

  // mano: esferitas por articulación
  p.handMesh = new THREE.InstancedMesh(jointGeo, new THREE.MeshStandardMaterial({ color: 0xfff0f8, roughness: 0.5, emissive: 0xffb6dc, emissiveIntensity: 0.15 }), 25);
  p.handMesh.frustumCulled = false; p.handMesh.visible = false;
  scene.add(p.handMesh);

  ctrl.addEventListener('connected', e => {
    p.gamepad = e.data.gamepad || null; p.hand = e.data.handedness; p.isHand = !!e.data.hand; p.connected = true;
    body.visible = ringc.visible = !p.isHand;
  });
  ctrl.addEventListener('disconnected', () => { p.connected = false; p.gamepad = null; p.handMesh.visible = false; p.highlight.visible = false; if (p.grab) endGrab(p); });
  ctrl.addEventListener('selectstart', () => pointerDown(p, 'left'));
  ctrl.addEventListener('selectend', () => pointerUp(p));
  ctrl.addEventListener('squeezestart', () => squeezeDown(p));
  ctrl.addEventListener('squeezeend', () => { if (p.grab) endGrab(p); });
  xrPointers.push(p); allPointers.push(p);
}

const prevButtons = new WeakMap();
function pressedEdge(p, idx) {
  const gp = p.gamepad; if (!gp || !gp.buttons[idx]) return false;
  let prev = prevButtons.get(gp); if (!prev) { prev = []; prevButtons.set(gp, prev); }
  const now = gp.buttons[idx].pressed, was = !!prev[idx];
  prev[idx] = now;
  return now && !was;
}

const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _p2 = new THREE.Vector3();
function updateHand(p) {
  const joints = p.handObj.joints;
  if (!p.isHand || !joints || !joints['wrist'] || !joints['wrist'].visible) { p.handMesh.visible = false; return false; }
  let k = 0;
  for (const name of HAND_JOINTS) {
    const j = joints[name]; if (!j) continue;
    j.updateMatrixWorld();
    const r = (j.jointRadius || 0.008) * (name.endsWith('tip') ? 0.9 : 1.05);
    _m.copy(j.matrixWorld).scale(_s.set(r, r, r));
    p.handMesh.setMatrixAt(k++, _m);
  }
  p.handMesh.count = k; p.handMesh.instanceMatrix.needsUpdate = true; p.handMesh.visible = true;
  // punto de pellizco = entre el pulgar y el índice
  joints['thumb-tip'].getWorldPosition(_p); joints['index-finger-tip'].getWorldPosition(_p2);
  p.point.copy(_p).add(_p2).multiplyScalar(0.5);
  return true;
}

function updateXR(dt) {
  for (const p of xrPointers) {
    if (!p.connected) { p.tip.visible = false; p.highlight.visible = false; continue; }
    if (!updateHand(p)) { p.grip.updateMatrixWorld(); p.point.setFromMatrixPosition(p.grip.matrixWorld); }
    p.ctrl.updateMatrixWorld();
    tmpM.identity().extractRotation(p.ctrl.matrixWorld);
    const origin = new THREE.Vector3().setFromMatrixPosition(p.ctrl.matrixWorld);
    const dir = new THREE.Vector3(0, 0, -1).applyMatrix4(tmpM);
    updateGrab(p, dt);
    p.near = p.grab ? null : nearGrabbable(p.point);
    p.hit = p.grab || p.near ? null : castRay(origin, dir);
    p.line.visible = !p.grab && !p.near;
    p.line.scale.z = p.hit ? p.hit.distance : 2;
    p.tip.visible = !!p.hit;
    if (p.hit) p.tip.position.copy(p.hit.point);
    if (!p.grab) pointerHover(p);
    updateHighlight(p);
    if (!p.gamepad) continue;

    // stick = scroll cuando apuntas a la pantalla
    const ay = p.gamepad.axes[3] || 0, ax = p.gamepad.axes[2] || 0;
    if (!p.grab && p.uv) {
      if (Math.abs(ay) > 0.15) {
        p.scrollAcc += -ay * dt * 14;
        const n = Math.trunc(p.scrollAcc);
        if (n) { net.input({ type: 'scroll', dy: n }); p.scrollAcc -= n; }
      } else p.scrollAcc = 0;
      if (Math.abs(ax) > 0.6 && !p.hscrollLock) { net.input({ type: 'scroll', dx: ax > 0 ? 2 : -2 }); p.hscrollLock = true; }
      if (Math.abs(ax) < 0.3) p.hscrollLock = false;
    }
    // A/X con una pieza de decoración en la mano = quitarla
    const b4 = pressedEdge(p, 4), b5 = pressedEdge(p, 5);
    if (b4 && p.grab && p.grab.entry.decor) { const e = p.grab.entry; p.grab = null; removeDecor(e); pulse(p, 0.6, 60); continue; }
    if (p.hand === 'left') {
      if (b4) toggleMenu();
      if (b5) toggleKeyboard();
    } else {
      if (b4 && p.uv) { net.input({ type: 'down', ...p.uv, button: 'right' }); net.input({ type: 'up', ...p.uv, button: 'right' }); pulse(p, 0.2, 10); }
      if (b5) recenter();
    }
  }
}

// ---------------------------------------- modo navegador (sin lentes) ---
// El ratón también es un "puntero": clic en la pantalla = clic en tu PC,
// arrastrar un objeto = moverlo (Mayús + arrastrar mueve la pantalla),
// clic derecho + arrastrar = mirar alrededor, rueda con algo agarrado = acercar/alejar.
const mp = makePointer('mouse');
mp.ctrl = new THREE.Object3D(); mp.ctrl.matrixAutoUpdate = false;
mp.ctrl.updateMatrixWorld = () => {};
allPointers.push(mp);
const ndc = new THREE.Vector2();
let yaw = 0, pitch = -0.08, looking = null;
function updateMouseRay() {
  raycaster.setFromCamera(ndc, camera);
  const o = raycaster.ray.origin.clone(), d = raycaster.ray.direction.clone();
  mp.ctrl.matrixWorld.lookAt(o, o.clone().add(d), new THREE.Vector3(0, 1, 0)).setPosition(o);
  mp.point.copy(o).addScaledVector(d, 0.5);
  mp.hit = mp.grab ? null : castRay(o, d);
  if (!mp.grab) pointerHover(mp);
  updateHighlight(mp);
  renderer.domElement.style.cursor = mp.grab ? 'grabbing' : mp.hit ? (mp.hit.object === desk.screenMesh ? 'none' : isUI(mp.hit.object) ? 'pointer' : 'grab') : (looking ? 'move' : 'default');
}
renderer.domElement.addEventListener('contextmenu', e => e.preventDefault());
renderer.domElement.addEventListener('pointermove', e => {
  ndc.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  if (looking) {
    const dx = e.clientX - looking.x, dy = e.clientY - looking.y;
    if (Math.abs(dx) + Math.abs(dy) > 3) looking.moved = true;
    yaw -= dx * 0.004; pitch = THREE.MathUtils.clamp(pitch - dy * 0.004, -1.4, 1.4);
    looking.x = e.clientX; looking.y = e.clientY;
  }
});
renderer.domElement.addEventListener('pointerdown', e => {
  if (renderer.xr.isPresenting) return;
  if (settings.music && !music.started) music.start();
  updateMouseRay();
  if (e.button === 2 || !mp.hit) { looking = { x: e.clientX, y: e.clientY, moved: false, button: e.button }; return; }
  if (e.shiftKey) { const g = grabOf(mp.hit.object); if (g) startGrab(mp, g); return; }
  pointerDown(mp, e.button === 1 ? 'middle' : 'left');
});
addEventListener('pointerup', () => {
  if (looking) {
    if (!looking.moved && looking.button === 2 && mp.uv) {
      net.input({ type: 'down', ...mp.uv, button: 'right' }); net.input({ type: 'up', ...mp.uv, button: 'right' });
    }
    looking = null; return;
  }
  pointerUp(mp);
});
renderer.domElement.addEventListener('wheel', e => {
  if (mp.grab) { e.preventDefault(); mp.grab.offset.premultiply(tmpM.makeTranslation(0, 0, e.deltaY * 0.0015)); return; }
  if (mp.uv) { e.preventDefault(); net.input({ type: 'scroll', dy: e.deltaY > 0 ? -2 : 2 }); }
}, { passive: false });

// teclado físico: si apuntas a la pantalla (o estás en VR) se manda al PC
const KEYMAP = { Enter: 'enter', Backspace: 'backspace', Tab: 'tab', Escape: 'esc', ArrowLeft: 'left', ArrowRight: 'right',
  ArrowUp: 'up', ArrowDown: 'down', Delete: 'delete', Home: 'home', End: 'end', PageUp: 'pageup', PageDown: 'pagedown',
  Insert: 'insert', ' ': 'space', CapsLock: 'capslock' };
addEventListener('keydown', e => {
  if (pairing.mesh.visible && !(mp.uv)) {
    if (e.key === 'Backspace') pairing.click({ id: 'del' });
    else if (e.key === 'Enter') pairing.click({ id: 'ok' });
    else if (/^[a-z0-9]$/i.test(e.key) && 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'.includes(e.key.toUpperCase())) pairing.click({ id: 'k:' + e.key.toUpperCase() });
    return;
  }
  const toPC = renderer.xr.isPresenting || !!mp.uv;
  if (!toPC) {
    if (e.key === 'm' || e.key === 'M') toggleMenu();
    if (e.key === 'k' || e.key === 'K') toggleKeyboard();
    if ((e.key === 'Delete' || e.key === 'Backspace') && mp.grab && mp.grab.entry.decor) { const g = mp.grab.entry; mp.grab = null; removeDecor(g); }
    return;
  }
  if (['Shift', 'Control', 'Alt', 'Meta', 'AltGraph'].includes(e.key)) return;
  e.preventDefault();
  const mods = [];
  if (e.ctrlKey && !e.getModifierState('AltGraph')) mods.push('ctrl');
  if (e.altKey && !e.getModifierState('AltGraph')) mods.push('alt');
  if (e.metaKey) mods.push('win');
  if (/^F\d{1,2}$/.test(e.key)) { net.input({ type: 'key', key: e.key.toLowerCase(), mods }); return; }
  if (KEYMAP[e.key] && (mods.length || e.key !== ' ')) {
    if (e.shiftKey) mods.push('shift');
    net.input({ type: 'key', key: KEYMAP[e.key], mods }); return;
  }
  if (e.key.length === 1) {
    if (mods.length) net.input({ type: 'key', key: e.key.toLowerCase(), mods });
    else net.input({ type: 'text', text: e.key });
  }
});

// ----------------------------------------------------------- botón VR ---
const enterBtn = document.getElementById('enter');
let xrSession = null;
async function setupVRButton() {
  const ok = navigator.xr && await navigator.xr.isSessionSupported('immersive-vr').catch(() => false);
  if (!ok) {
    enterBtn.textContent = window.isSecureContext ? 'VR no disponible en este navegador · modo vista previa' : 'Abre la página por https:// para entrar a VR';
    enterBtn.disabled = true;
    setTimeout(() => enterBtn.style.display = 'none', 6000);
    return;
  }
  enterBtn.disabled = false;
  enterBtn.textContent = '✦ Entrar a VR';
  enterBtn.onclick = enterVR;
  // instalada como app en los Quest: entra directo a VR (el toque en el icono cuenta como gesto)
  if (window.getDigitalGoodsService !== undefined) enterVR().catch(() => {});
}
async function enterVR() {
  {
    if (xrSession) { xrSession.end(); return; }
    video.play().catch(() => {});
    if (settings.music) music.start();
    const session = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor', 'bounded-floor', 'hand-tracking'] });
    xrSession = session;
    session.addEventListener('end', () => { xrSession = null; enterBtn.textContent = '✦ Entrar a VR'; camera.position.set(0, 1.15, 0.05); });
    await renderer.xr.setSession(session);
    enterBtn.textContent = 'Salir de VR';
    setTimeout(() => { if (pairing.mesh.visible) placeInFront(pairing.mesh, 0.62, 0, 0.12, 0.12); }, 600);
  };
}
setupVRButton();

// --------------------------------------------------------------- loop ---
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

for (const d of settings.decor) spawnDecor(d.type, d.pose, d.id);
applyAll();
restorePoses();
const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.1);
  const t = clock.elapsedTime;
  lobby.update(t, dt);
  desk.update(t, dt);
  if (renderer.xr.isPresenting) { updateXR(dt); mp.highlight.visible = false; }
  else {
    camera.rotation.set(pitch, yaw, 0, 'YXZ');
    camera.updateMatrixWorld();
    updateMouseRay();
    updateGrab(mp, dt);
    for (const p of xrPointers) { p.tip.visible = false; p.highlight.visible = false; }
  }
  renderer.render(scene, camera);
});

window.dreamdesk = { scene, settings, applyAll, renderer, camera, menu, grabbables, desk, lobby, toggleMenu };
