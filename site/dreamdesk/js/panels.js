// Paneles 2D dibujados en un canvas y mostrados en 3D: el menú de
// personalización y el teclado virtual. Se usan apuntando con el mando.
import * as THREE from 'three';
import { THEMES, THEME_ORDER, DESK_COLORS } from './settings.js';
import { DECOR_TYPES } from './decor.js';

const INK = '#4a3b66';

class CanvasPanel {
  constructor(wPx, hPx, worldW) {
    this.w = wPx; this.h = hPx;
    this.canvas = document.createElement('canvas');
    this.canvas.width = wPx; this.canvas.height = hPx;
    this.g = this.canvas.getContext('2d');
    this.tex = new THREE.CanvasTexture(this.canvas);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.tex.anisotropy = 8;
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(worldW, worldW * hPx / wPx),
      new THREE.MeshBasicMaterial({ map: this.tex, alphaTest: 0.5, toneMapped: false }));
    this.mesh.userData.panel = this;
    this.buttons = [];
    this.hover = null;
    this.pressed = null;
  }
  hit(uv) {
    const x = uv.x * this.w, y = (1 - uv.y) * this.h;
    return this.buttons.find(b => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) || null;
  }
  setHover(b) { if (b !== this.hover) { this.hover = b; this.redraw(); } }
  roundRect(x, y, w, h, r, fill, stroke) {
    const g = this.g; g.beginPath(); g.roundRect(x, y, w, h, r);
    if (fill) { g.fillStyle = fill; g.fill(); }
    if (stroke) { g.strokeStyle = stroke; g.lineWidth = 3; g.stroke(); }
  }
  button(id, x, y, w, h, label, opts = {}) {
    const b = { id, x, y, w, h, ...opts };
    this.buttons.push(b);
    const hov = this.hover && this.hover.id === id;
    const prs = this.pressed && this.pressed.id === id;
    const fill = opts.active ? (opts.activeFill || '#ff9fd2') : (prs ? '#e9dcff' : hov ? '#fff0f8' : (opts.fill || '#ffffff'));
    this.roundRect(x, y, w, h, Math.min(22, h / 2.4), fill, hov ? '#ff9fd2' : '#eadcf8');
    if (opts.swatch) this.roundRect(x + 10, y + 10, h - 20, h - 20, 10, opts.swatch, '#0001');
    const g = this.g;
    g.fillStyle = opts.active ? '#ffffff' : INK;
    g.font = `${opts.bold ? 600 : 500} ${opts.font || 30}px system-ui, sans-serif`;
    g.textBaseline = 'middle';
    if (opts.swatch) { g.textAlign = 'left'; g.fillText(label, x + h + 2, y + h / 2 + 1, w - h - 12); }
    else { g.textAlign = 'center'; g.fillText(label, x + w / 2, y + h / 2 + 1, w - 12); }
    return b;
  }
  redraw() {}
}

// --------------------------------------------------------------- menú ---
const TABS = [['mundo', 'Mundo'], ['puesto', 'Puesto'], ['pantalla', 'Pantalla'], ['decorar', 'Decorar']];

export class Menu extends CanvasPanel {
  constructor(settings, onChange, onAction) {
    super(1024, 1120, 0.6);
    this.s = settings; this.onChange = onChange; this.onAction = onAction;
    this.status = 'Conectando…';
    this.tab = 'mundo';
    this.redraw();
  }
  setStatus(t) { if (t !== this.status) { this.status = t; this.redraw(); } }

  stepper(y, label, key, step, min, max, fmt) {
    const g = this.g, s = this.s;
    g.fillStyle = INK; g.font = '500 32px system-ui'; g.textAlign = 'left'; g.textBaseline = 'middle';
    g.fillText(label, 60, y + 34);
    this.button(`-${key}`, 560, y, 96, 68, '–', { font: 44, step: { key, d: -step, min, max } });
    g.fillStyle = INK; g.textAlign = 'center'; g.font = '600 32px system-ui';
    g.fillText(fmt(s[key]), 766, y + 34);
    this.button(`+${key}`, 872, y, 96, 68, '+', { font: 44, step: { key, d: step, min, max } });
  }
  hint(y, text) {
    const g = this.g;
    g.fillStyle = '#7a6a96'; g.font = '26px system-ui'; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    const words = text.split(' '); let line = '', yy = y;
    for (const w of words) {
      if (g.measureText(line + w).width > 900) { g.fillText(line, 60, yy); line = ''; yy += 36; }
      line += w + ' ';
    }
    g.fillText(line, 60, yy);
    return yy + 36;
  }

  redraw() {
    const g = this.g, s = this.s;
    this.buttons = [];
    g.clearRect(0, 0, this.w, this.h);
    const gr = g.createLinearGradient(0, 0, 0, this.h);
    gr.addColorStop(0, '#ffffff'); gr.addColorStop(1, '#ffeef8');
    this.roundRect(6, 6, this.w - 12, this.h - 12, 48, gr, '#ffd1ea');
    g.fillStyle = INK; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    g.font = '700 50px system-ui'; g.fillText('✦ Dream Desk', 60, 88);
    g.font = '26px system-ui'; g.globalAlpha = 0.75; g.fillText(this.status.slice(0, 60), 60, 130); g.globalAlpha = 1;
    this.button('close', 880, 36, 90, 70, '✕', { font: 36 });
    TABS.forEach(([id, l], i) => this.button(`tab:${id}`, 60 + i * 228, 160, 214, 70, l, { font: 31, bold: true, active: this.tab === id, activeFill: '#a99bff' }));

    let y = 270;
    if (this.tab === 'mundo') {
      THEME_ORDER.forEach((k, i) => {
        const c = i % 2, r = Math.floor(i / 2);
        this.button(`theme:${k}`, 60 + c * 460, y + r * 84, 444, 70, THEMES[k].name,
          { font: 30, active: s.theme === k, swatch: '#' + new THREE.Color(THEMES[k].skyMid).getHexString() });
      });
      y += 270;
      [['clouds', 'Nubes'], ['sparkles', 'Destellos'], ['pool', 'Azulejos'], ['music', 'Música']].forEach(([k, l], i) => {
        this.button(`toggle:${k}`, 60 + i * 228, y, 214, 66, (s[k] ? '● ' : '○ ') + l, { active: s[k], font: 28 });
      });
      y += 100;
      this.stepper(y, 'Brillo', 'brightness', 0.1, 0.4, 1.4, v => Math.round(v * 100) + '%'); y += 86;
      this.stepper(y, 'Volumen música', 'musicVolume', 0.1, 0, 1, v => Math.round(v * 100) + '%'); y += 110;
      this.hint(y, 'Consejo: acércate a las cosas. Las burbujas, mariposas, flores y la tele vieja están hechas para verlas de cerca.');
    } else if (this.tab === 'puesto') {
      y = this.hint(y + 10, 'Mantén pulsado el botón lateral del mando (o pellizca con la mano) sobre cualquier cosa para moverla: la silla, el escritorio, el PC, la taza… Si levantas el escritorio, cambia su altura.');
      y += 10;
      this.stepper(y, 'Altura del escritorio', 'deskHeight', 0.02, 0.5, 1.2, v => Math.round(v * 100) + ' cm'); y += 100;
      Object.entries(DESK_COLORS).forEach(([k, d], i) => {
        this.button(`desk:${k}`, 60 + i * 182, y, 170, 66, d.name, { font: 26, active: s.deskColor === k, swatch: '#' + new THREE.Color(d.top).getHexString() });
      });
      y += 120;
      this.button('recenter', 60, y, 440, 80, 'Recentrar aquí', { font: 32, bold: true, active: true, activeFill: '#a99bff' });
      this.button('resetPoses', 524, y, 440, 80, 'Ordenar todo', { font: 32 });
      y += 130;
      this.button('reset', 60, y, 904, 72, 'Restablecer todos los ajustes', { font: 30 });
      y += 92;
      this.button('pair', 60, y, 904, 72, 'Conectar con otro PC (cambiar código)', { font: 30 });
    } else if (this.tab === 'pantalla') {
      this.stepper(y, 'Tamaño', 'screenWidth', 0.1, 0.4, 6, v => `${Math.round(v * 100)} cm`); y += 84;
      this.stepper(y, 'Distancia', 'screenZ', -0.05, -6, -0.3, v => `${Math.round(-v * 100)} cm`); y += 84;
      this.stepper(y, 'Altura', 'screenY', 0.05, 0.2, 4, v => `${Math.round(v * 100)} cm`); y += 84;
      this.stepper(y, 'Inclinación', 'screenPitch', 5, -45, 90, v => `${Math.round(v)}°`); y += 84;
      this.stepper(y, 'Curvatura', 'screenCurve', 0.1, 0, 1, v => Math.round(v * 100) + '%'); y += 104;
      [['preset:sentado', 'Sentado'], ['preset:acostado', 'Acostado'], ['preset:cine', 'Cine gigante']].forEach(([id, l], i) => {
        this.button(id, 60 + i * 305, y, 290, 70, l, { font: 30, bold: true, fill: '#f3ecff' });
      });
      y += 120;
      this.hint(y, 'También puedes agarrar la pantalla con el botón lateral y moverla con la mano. Mientras la sujetas, el stick la acerca o la aleja (arriba/abajo) y cambia su tamaño (a los lados). Con las dos manos la estiras.');
    } else if (this.tab === 'decorar') {
      y = this.hint(y + 10, 'Toca una pieza para que aparezca delante de ti. Luego llévala donde quieras. Para quitar una, sujétala y pulsa A o X.');
      y += 6;
      DECOR_TYPES.forEach(([k, l], i) => {
        const c = i % 3, r = Math.floor(i / 3);
        this.button(`spawn:${k}`, 60 + c * 305, y + r * 86, 290, 72, l, { font: 30, fill: '#fff7fc' });
      });
      y += 4 * 86 + 30;
      this.button('clearDecor', 60, y, 904, 72, `Quitar toda la decoración añadida (${s.decor.length})`, { font: 29 });
    }
    this.tex.needsUpdate = true;
  }

  click(b) {
    const s = this.s;
    if (!b) return;
    if (b.id.startsWith('tab:')) { this.tab = b.id.slice(4); this.redraw(); return; }
    if (b.step) {
      const { key, d, min, max } = b.step;
      s[key] = Math.round(Math.min(max, Math.max(min, s[key] + d)) * 1000) / 1000;
    } else if (b.id.startsWith('theme:')) s.theme = b.id.slice(6);
    else if (b.id.startsWith('toggle:')) { const k = b.id.slice(7); s[k] = !s[k]; }
    else if (b.id.startsWith('desk:')) s.deskColor = b.id.slice(5);
    else if (b.id === 'preset:sentado') Object.assign(s, { screenX: 0, screenY: s.deskHeight + 0.5, screenZ: -1.0, screenYaw: 0, screenPitch: 0, screenWidth: 1.3, screenCurve: 0 });
    else if (b.id === 'preset:acostado') Object.assign(s, { screenX: 0, screenY: 1.9, screenZ: -0.25, screenYaw: 0, screenPitch: 80, screenWidth: 1.6, screenCurve: 0.2 });
    else if (b.id === 'preset:cine') Object.assign(s, { screenX: 0, screenY: 2.4, screenZ: -4.5, screenYaw: 0, screenPitch: 0, screenWidth: 6, screenCurve: 0.5 });
    else { this.onAction(b.id); this.redraw(); return; }
    this.onChange();
    this.redraw();
  }
}

// ------------------------------------------------------ teclado virtual ---
const SHIFT = { '1': '!', '2': '"', '3': '#', '4': '$', '5': '%', '6': '&', '7': '/', '8': '(', '9': ')', '0': '=', "'": '?', '¿': '¡', ',': ';', '.': ':', '-': '_', '+': '*', '<': '>' };
const ACCENT = { a: 'á', e: 'é', i: 'í', o: 'ó', u: 'ú', A: 'Á', E: 'É', I: 'Í', O: 'Ó', U: 'Ú' };

const T = t => ({ label: t, text: t });
const K = (label, key, w = 1) => ({ label, key, w });
const LAYOUT = [
  [K('Esc', 'esc'), ...'1234567890'.split('').map(T), T("'"), T('¿'), K('⌫', 'backspace', 1.6)],
  [K('Tab', 'tab', 1.4), ...'qwertyuiop'.split('').map(T), T('´'), T('+'), K('Supr', 'delete', 1.2)],
  [{ label: 'Bloq', mod: 'caps', w: 1.7 }, ...'asdfghjklñ'.split('').map(T), K('Enter ⏎', 'enter', 2.3)],
  [{ label: 'Mayús', mod: 'shift', w: 2.1 }, T('<'), ...'zxcvbnm'.split('').map(T), T(','), T('.'), T('-'), K('↑', 'up'), K('Inicio', 'home', 1.3)],
  [{ label: 'Ctrl', mod: 'ctrl', w: 1.4 }, { label: 'Win', mod: 'win', w: 1.3 }, { label: 'Alt', mod: 'alt', w: 1.3 }, T('@'),
    { label: 'Espacio', text: ' ', w: 5.2 }, K('←', 'left'), K('↓', 'down'), K('→', 'right'), K('Fin', 'end', 1.3)],
];

export class Keyboard extends CanvasPanel {
  constructor(send) {
    super(1600, 560, 0.75);
    this.send = send;
    this.mods = new Set();
    this.caps = false;
    this.accent = false;
    this.redraw();
  }
  label(k) {
    if (!k.text || k.text.length !== 1 || k.text === ' ') return k.label;
    let t = k.text;
    if (this.mods.has('shift') || this.caps) t = SHIFT[t] || t.toUpperCase();
    return t;
  }
  redraw() {
    const g = this.g;
    this.buttons = [];
    g.clearRect(0, 0, this.w, this.h);
    this.roundRect(4, 4, this.w - 8, this.h - 8, 40, 'rgba(255,245,252,0.93)', '#ffd1ea');
    const U = 100, gap = 8, rowH = 96, x0 = 24, y0 = 24;
    LAYOUT.forEach((row, r) => {
      let x = x0;
      for (const k of row) {
        const w = (k.w || 1) * U;
        const active = (k.mod && (k.mod === 'caps' ? this.caps : this.mods.has(k.mod))) || (k.text === '´' && this.accent);
        this.button(`k${r}:${x}`, x, y0 + r * (rowH + 8), w - gap, rowH, this.label(k),
          { k, font: k.label.length > 2 ? 28 : 38, active, fill: k.key || k.mod ? '#f3ecff' : '#ffffff' });
        x += w;
      }
    });
    this.tex.needsUpdate = true;
  }
  click(b) {
    if (!b) return;
    const k = b.k;
    if (k.mod === 'caps') { this.caps = !this.caps; }
    else if (k.mod) { this.mods.has(k.mod) ? this.mods.delete(k.mod) : this.mods.add(k.mod); }
    else if (k.text === '´') { this.accent = !this.accent; }
    else {
      const combo = ['ctrl', 'alt', 'win'].filter(m => this.mods.has(m));
      if (k.key) {
        const mods = [...combo]; if (this.mods.has('shift')) mods.push('shift');
        this.send({ type: 'key', key: k.key, mods });
      } else if (combo.length) {
        // atajos: Ctrl+C, Win+D, Alt+Tab…
        this.send({ type: 'key', key: k.text === ' ' ? 'space' : k.text.toLowerCase(), mods: combo });
      } else {
        let t = this.label(k);
        if (k.text === ' ') t = ' ';
        if (this.accent && ACCENT[t]) t = ACCENT[t];
        this.send({ type: 'text', text: t });
      }
      this.accent = false;
      this.mods.clear();
    }
    this.redraw();
  }
}

// ------------------------------------------------ emparejar con el PC ---
const PAIR_KEYS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export class Pairing extends CanvasPanel {
  constructor(onSubmit) {
    super(1024, 860, 0.62);
    this.onSubmit = onSubmit;
    this.code = '';
    this.msg = 'Abre Dream Desk en tu PC y escribe aquí el código que aparece.';
    this.redraw();
  }
  setMessage(m) { if (m !== this.msg) { this.msg = m; this.redraw(); } }
  redraw() {
    const g = this.g;
    this.buttons = [];
    g.clearRect(0, 0, this.w, this.h);
    const gr = g.createLinearGradient(0, 0, 0, this.h);
    gr.addColorStop(0, '#ffffff'); gr.addColorStop(1, '#ffeef8');
    this.roundRect(6, 6, this.w - 12, this.h - 12, 48, gr, '#ffd1ea');
    g.fillStyle = INK; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    g.font = '700 50px system-ui'; g.fillText('✦ Conecta con tu PC', 512, 90);
    g.font = '27px system-ui'; g.fillStyle = '#7a6a96';
    const words = this.msg.split(' '); let line = '', y = 138;
    for (const w of words) { if (g.measureText(line + w).width > 880) { g.fillText(line, 512, y); line = ''; y += 36; } line += w + ' '; }
    g.fillText(line, 512, y);
    // casillas del código
    for (let i = 0; i < 8; i++) {
      const x = 152 + i * 92 + (i >= 4 ? 30 : 0);
      this.roundRect(x, 210, 78, 96, 18, '#ffffff', i === this.code.length ? '#ff9fd2' : '#eadcf8');
      if (this.code[i]) { g.fillStyle = INK; g.font = '700 54px ui-monospace, monospace'; g.textAlign = 'center'; g.fillText(this.code[i], x + 39, 278); }
    }
    g.fillStyle = '#c9b6e6'; g.font = '700 50px system-ui'; g.fillText('–', 152 + 4 * 92 + 2, 272);
    [...PAIR_KEYS].forEach((ch, i) => {
      const c = i % 8, r = Math.floor(i / 8);
      this.button('k:' + ch, 60 + c * 114, 340 + r * 98, 104, 86, ch, { font: 40, bold: true });
    });
    this.button('del', 60, 740, 300, 84, '⌫ Borrar', { font: 32 });
    this.button('ok', 380, 740, 584, 84, 'Conectar', { font: 34, bold: true, active: this.code.length === 8, activeFill: '#a99bff' });
    this.tex.needsUpdate = true;
  }
  click(b) {
    if (!b) return;
    if (b.id.startsWith('k:') && this.code.length < 8) this.code += b.id.slice(2);
    else if (b.id === 'del') this.code = this.code.slice(0, -1);
    else if (b.id === 'ok' && this.code.length === 8) { this.onSubmit(this.code); this.msg = 'Conectando…'; }
    this.redraw();
  }
}
