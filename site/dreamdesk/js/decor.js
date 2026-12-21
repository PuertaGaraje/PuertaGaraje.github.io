// Piezas de decoración. Todas tienen el origen en la base, para apoyarlas
// en el escritorio o en el suelo. Se usan en el escritorio y en el menú
// "Decorar", desde donde puedes añadir las que quieras y moverlas con las manos.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/RoundedBoxGeometry.js';
import { makeCRT } from './lobby.js';

export const DECOR_TYPES = [
  ['conejo', 'Conejito'], ['osito', 'Osito'], ['flores', 'Tulipanes'], ['nube', 'Lámpara nube'],
  ['estrella', 'Estrella'], ['luna', 'Lámpara luna'], ['corazon', 'Globo ♡'], ['taza', 'Taza'],
  ['foto', 'Foto'], ['tele', 'Tele vieja'], ['seta', 'Seta'], ['vela', 'Vela'],
];

const std = (color, rough = 0.5, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: rough, ...extra });

export function buildDecor(type, animators, opts = {}) {
  const g = new THREE.Group();
  g.userData.decorType = type;
  const add = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); g.add(m); return m; };

  if (type === 'conejo' || type === 'osito') {
    const bunny = type === 'conejo';
    const fur = std(bunny ? 0xfff6fb : 0xf3d2b3, 1);
    const inner = std(0xffc2dd, 1);
    const body = add(new THREE.SphereGeometry(0.07, 24, 18), fur, 0, 0.065, 0); body.scale.set(1, 0.95, 0.85);
    const head = add(new THREE.SphereGeometry(0.058, 24, 18), fur, 0, 0.16, 0.005);
    if (bunny) {
      for (const s of [-1, 1]) {
        const ear = add(new THREE.CapsuleGeometry(0.018, 0.07, 6, 12), fur, s * 0.025, 0.24, -0.005); ear.rotation.z = -s * 0.25;
        const ein = add(new THREE.CapsuleGeometry(0.01, 0.055, 4, 8), inner, s * 0.026, 0.24, 0.008); ein.rotation.z = -s * 0.25;
      }
    } else {
      for (const s of [-1, 1]) { add(new THREE.SphereGeometry(0.022, 14, 10), fur, s * 0.042, 0.205, 0); add(new THREE.SphereGeometry(0.012, 10, 8), inner, s * 0.042, 0.205, 0.012); }
      add(new THREE.SphereGeometry(0.022, 14, 10), std(0xfbe6d3, 1), 0, 0.15, 0.05).scale.set(1.1, 0.8, 0.7);
    }
    const eye = std(0x3a2d48, 0.2);
    for (const s of [-1, 1]) {
      add(new THREE.SphereGeometry(0.007, 10, 8), eye, s * 0.022, 0.168, 0.052);
      add(new THREE.SphereGeometry(0.009, 10, 8), std(0xffb3d1, 1, { transparent: true, opacity: 0.7 }), s * 0.035, 0.152, 0.047).scale.set(1, 0.6, 0.4);
      const arm = add(new THREE.SphereGeometry(0.022, 14, 10), fur, s * 0.06, 0.08, 0.035); arm.scale.set(0.8, 1.2, 0.8);
      add(new THREE.SphereGeometry(0.025, 14, 10), fur, s * 0.035, 0.018, 0.05).scale.set(1, 0.7, 1.3);
    }
    add(new THREE.SphereGeometry(0.006, 10, 8), std(0xff8fbf, 0.4), 0, 0.158, 0.058);
    // lacito
    const bow = std(bunny ? 0xb8a6ff : 0xff9fd2, 0.4);
    for (const s of [-1, 1]) { const b = add(new THREE.ConeGeometry(0.015, 0.03, 12), bow, s * 0.015, 0.112, 0.05); b.rotation.z = s * Math.PI / 2; }
    add(new THREE.SphereGeometry(0.008, 10, 8), bow, 0, 0.112, 0.052);
  }

  else if (type === 'flores') {
    const pot = add(new THREE.CylinderGeometry(0.05, 0.038, 0.1, 24), std(0xffd6c2, 0.4), 0, 0.05, 0);
    add(new THREE.TorusGeometry(0.05, 0.008, 8, 24), pot.material, 0, 0.1, 0).rotation.x = Math.PI / 2;
    add(new THREE.CircleGeometry(0.046, 20), std(0x8a6a58, 1), 0, 0.095, 0).rotation.x = -Math.PI / 2;
    const tulip = [0xff8fc7, 0xffd36e, 0xc9a8ff, 0xff9fa8, 0xffffff];
    for (let i = 0; i < 5; i++) {
      const a = i / 5 * Math.PI * 2, r = i ? 0.022 : 0, h = 0.13 + (i % 3) * 0.025;
      const stem = add(new THREE.CylinderGeometry(0.0025, 0.0025, h, 6), std(0x8fd6a0, 0.6), Math.cos(a) * r, 0.1 + h / 2, Math.sin(a) * r);
      stem.rotation.z = Math.cos(a) * 0.15; stem.rotation.x = -Math.sin(a) * 0.15;
      const head = new THREE.Group();
      head.position.set(Math.cos(a) * r * 1.8, 0.1 + h, Math.sin(a) * r * 1.8);
      for (let k = 0; k < 3; k++) {
        const pet = new THREE.Mesh(new THREE.SphereGeometry(0.016, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.62), std(tulip[i], 0.5, { side: THREE.DoubleSide }));
        pet.scale.set(0.75, 1.7, 0.75); pet.rotation.y = k * 2.1; pet.rotation.x = 0.18; pet.position.y = 0.005; head.add(pet);
      }
      g.add(head);
      const leaf = add(new THREE.SphereGeometry(0.012, 10, 6), std(0x9be3b3, 0.6), Math.cos(a) * 0.03, 0.13, Math.sin(a) * 0.03);
      leaf.scale.set(0.6, 2.6, 0.25); leaf.rotation.set(Math.sin(a) * 0.4, a, Math.cos(a) * 0.4);
    }
  }

  else if (type === 'nube') {
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffe6f4, emissiveIntensity: 0.9, roughness: 1 });
    for (const [x, y, r] of [[-0.055, 0.05, 0.05], [0, 0.07, 0.068], [0.058, 0.05, 0.048], [0.02, 0.04, 0.05], [-0.02, 0.045, 0.05]]) add(new THREE.SphereGeometry(r, 20, 14), mat, x, y, 0);
    // sólo la lámpara del escritorio ilumina de verdad (las luces cuestan rendimiento en los lentes)
    const light = opts.light ? new THREE.PointLight(0xffd6ef, 0.9, 1.6, 1.5) : null;
    if (light) { light.position.y = 0.07; g.add(light); }
    animators && animators.push(t => { if (light) light.intensity = 0.8 + Math.sin(t * 0.8) * 0.15; mat.emissiveIntensity = 0.85 + Math.sin(t * 0.8) * 0.1; });
  }

  else if (type === 'estrella' || type === 'luna') {
    let shape;
    if (type === 'estrella') {
      shape = new THREE.Shape();
      for (let i = 0; i < 10; i++) { const r = i % 2 ? 0.035 : 0.085, a = i / 10 * Math.PI * 2 + Math.PI / 2; i ? shape.lineTo(Math.cos(a) * r, Math.sin(a) * r) : shape.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
    } else {
      shape = new THREE.Shape(); shape.absarc(0, 0, 0.08, 0, Math.PI * 2, false);
      const hole = new THREE.Path(); hole.absarc(0.035, 0.025, 0.07, 0, Math.PI * 2, true); shape.holes.push(hole);
    }
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.025, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 5, curveSegments: 32 });
    geo.center();
    const color = type === 'estrella' ? 0xfff1a8 : 0xfff6dc;
    const mat = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.8, roughness: 0.3 });
    const m = add(geo, mat, 0, 0.13, 0);
    add(new THREE.CylinderGeometry(0.004, 0.004, 0.06, 8), std(0xffffff, 0.2, { metalness: 0.8 }), 0, 0.03, 0);
    add(new THREE.CylinderGeometry(0.04, 0.045, 0.012, 24), std(0xfff6fb, 0.3), 0, 0.006, 0);
    animators && animators.push(t => { m.rotation.y = Math.sin(t * 0.6) * 0.4; });
  }

  else if (type === 'corazon') {
    const s = new THREE.Shape();
    s.moveTo(0, -0.5); s.bezierCurveTo(-0.75, 0.05, -0.5, 0.62, 0, 0.3); s.bezierCurveTo(0.5, 0.62, 0.75, 0.05, 0, -0.5);
    const geo = new THREE.ExtrudeGeometry(s, { depth: 0.12, bevelEnabled: true, bevelSize: 0.12, bevelThickness: 0.14, bevelSegments: 8, curveSegments: 24 });
    geo.center(); geo.scale(0.2, 0.2, 0.2);
    const heart = add(geo, std(0xff8fc7, 0.12, { emissive: 0xff8fc7, emissiveIntensity: 0.12 }), 0, 0.42, 0);
    add(new THREE.CylinderGeometry(0.001, 0.001, 0.32, 4), new THREE.MeshBasicMaterial({ color: 0xffffff }), 0, 0.17, 0);
    add(new RoundedBoxGeometry(0.03, 0.025, 0.03, 2, 0.006), std(0xb8a6ff, 0.3), 0, 0.0125, 0);
    animators && animators.push(t => { heart.rotation.y = Math.sin(t * 0.7) * 0.4; heart.position.y = 0.42 + Math.sin(t * 1.1) * 0.01; });
  }

  else if (type === 'taza') {
    const mat = std(0xb8a6ff, 0.25);
    add(new THREE.CylinderGeometry(0.035, 0.03, 0.09, 24, 1, true), mat, 0, 0.045, 0).material.side = THREE.DoubleSide;
    add(new THREE.CircleGeometry(0.03, 20), mat, 0, 0.001, 0).rotation.x = -Math.PI / 2;
    add(new THREE.CircleGeometry(0.033, 20), std(0x7a4b36, 0.1), 0, 0.075, 0).rotation.x = -Math.PI / 2;
    const h = add(new THREE.TorusGeometry(0.022, 0.007, 10, 20), mat, 0.036, 0.048, 0); h.rotation.y = 0;
    // corazón dibujado
    const heart = add(new THREE.CircleGeometry(0.008, 12), std(0xffffff, 0.5), 0, 0.05, 0.0352); heart.scale.set(1, 0.9, 1);
    // vapor
    const steamTex = puffTexture();
    const puffs = [];
    for (let i = 0; i < 5; i++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: steamTex, transparent: true, depthWrite: false, opacity: 0.3 }));
      sp.scale.setScalar(0.04); g.add(sp); puffs.push({ sp, ph: i / 5 });
    }
    animators && animators.push(t => puffs.forEach(p => {
      const k = (t * 0.25 + p.ph) % 1;
      p.sp.position.set(Math.sin(k * 6 + p.ph * 10) * 0.012, 0.09 + k * 0.14, 0);
      p.sp.material.opacity = Math.sin(k * Math.PI) * 0.35; p.sp.scale.setScalar(0.03 + k * 0.05);
    }));
  }

  else if (type === 'foto') {
    const frame = add(new RoundedBoxGeometry(0.13, 0.17, 0.012, 2, 0.004), std(0xffffff, 0.3), 0, 0.09, 0);
    frame.rotation.x = -0.15;
    const c = document.createElement('canvas'); c.width = 200; c.height = 260;
    const x = c.getContext('2d');
    const gr = x.createLinearGradient(0, 0, 0, 260); gr.addColorStop(0, '#8ec5ff'); gr.addColorStop(0.6, '#ffc4e4'); gr.addColorStop(1, '#fff0f8');
    x.fillStyle = gr; x.fillRect(0, 0, 200, 260);
    x.fillStyle = 'rgba(255,255,255,0.9)';
    for (const [cx, cy] of [[60, 80], [140, 130]]) for (const [dx, dy, r] of [[0, 0, 22], [22, -8, 26], [44, 0, 20]]) { x.beginPath(); x.arc(cx + dx - 22, cy + dy, r, 0, 7); x.fill(); }
    x.fillStyle = '#ffffff'; x.fillRect(0, 210, 200, 50);
    x.fillStyle = '#b07ad6'; x.font = 'italic 22px cursive'; x.textAlign = 'center'; x.fillText('verano ♡', 100, 242);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const pic = new THREE.Mesh(new THREE.PlaneGeometry(0.11, 0.143), new THREE.MeshBasicMaterial({ map: tex }));
    pic.position.z = 0.0065; frame.add(pic);
    const leg = add(new THREE.BoxGeometry(0.02, 0.12, 0.004), std(0xffffff, 0.3), 0, 0.06, -0.04); leg.rotation.x = 0.4;
  }

  else if (type === 'tele') {
    const crt = makeCRT();
    crt.scale.setScalar(0.5);
    g.add(crt);
    animators && animators.push(crt.userData.animate);
  }

  else if (type === 'seta') {
    const capGeo = new THREE.SphereGeometry(0.07, 28, 16, 0, Math.PI * 2, 0, Math.PI / 2);
    const cap = add(capGeo, std(0xff8fa8, 0.35), 0, 0.1, 0); cap.scale.set(1, 0.75, 1);
    add(new THREE.CircleGeometry(0.07, 28), std(0xfff3e6, 0.8), 0, 0.1, 0).rotation.x = Math.PI / 2;
    add(new THREE.CylinderGeometry(0.022, 0.03, 0.1, 18), std(0xfff8f0, 0.7), 0, 0.05, 0);
    for (let i = 0; i < 7; i++) {
      const a = i * 2.4, r = i ? 0.04 : 0;
      const phi = Math.asin(Math.min(r / 0.07, 0.98));
      const dot = add(new THREE.SphereGeometry(0.009, 10, 8), std(0xffffff, 0.6), Math.cos(a) * r, 0.1 + Math.cos(phi) * 0.07 * 0.75, Math.sin(a) * r);
      dot.scale.set(1, 0.4, 1);
    }
  }

  else if (type === 'vela') {
    add(new THREE.CylinderGeometry(0.03, 0.03, 0.08, 24), std(0xfff0f6, 0.6), 0, 0.04, 0);
    add(new THREE.CylinderGeometry(0.045, 0.045, 0.008, 24), std(0xe8dcff, 0.3, { metalness: 0.4 }), 0, 0.004, 0);
    const flame = add(new THREE.SphereGeometry(0.008, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffd98a }), 0, 0.095, 0);
    flame.scale.set(1, 2, 1);
    animators && animators.push(t => { const f = 1 + Math.sin(t * 17) * 0.08 + Math.sin(t * 23) * 0.05; flame.scale.set(1, 2 * f, 1); });
  }

  return g;
}

function puffTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
