// Ajustes persistentes (se guardan en el navegador de los lentes).
const KEY = 'dreamdesk-settings-v1';

export const DEFAULTS = {
  theme: 'rosa',
  // escritorio
  deskHeight: 0.74,   // m
  deskColor: 'blanco',
  // pantalla (relativa al escritorio / tu silla)
  screenWidth: 1.3,   // m de ancho
  screenX: 0,
  screenY: 1.25,      // altura del centro sobre el suelo
  screenZ: -1.0,      // negativo = delante de ti
  screenYaw: 0,       // grados
  screenPitch: 0,     // grados (positivo = mira hacia abajo, para acostado)
  screenCurve: 0,     // 0..1
  // lobby
  clouds: true,
  sparkles: true,
  pool: true,
  music: true,
  musicVolume: 0.35,
  brightness: 1.0,
  // posiciones de lo que mueves con las manos { id: [x,y,z,qx,qy,qz,qw,escala] }
  poses: {},
  // decoración añadida [{ id, type, pose }]
  decor: [],
};

export const THEMES = {
  rosa: {
    name: 'Rosa soñado',
    skyTop: 0x7fb8ff, skyMid: 0xffc4e4, skyBottom: 0xfff0f8, fog: 0xffd3ea,
    floorA: 0xffcfe6, floorB: 0xfffafd, cloud: 0xffffff, cloudShade: 0xffc6e3,
    sun: 0xfff4c2, stars: 0.0, portal: 0xffffff, water: 0x9fe8ff, accent: 0xff9fd2,
  },
  nubes: {
    name: 'Cielo de nubes',
    skyTop: 0x4aa3ff, skyMid: 0xb7e1ff, skyBottom: 0xffffff, fog: 0xdff1ff,
    floorA: 0xd7ecff, floorB: 0xffffff, cloud: 0xffffff, cloudShade: 0xcfe6ff,
    sun: 0xffffff, stars: 0.0, portal: 0xfffbe8, water: 0x8fd7ff, accent: 0x8cc8ff,
  },
  atardecer: {
    name: 'Atardecer VHS',
    skyTop: 0x5a3fa8, skyMid: 0xff8fb0, skyBottom: 0xffcf8a, fog: 0xffb3a7,
    floorA: 0xffd2b8, floorB: 0xfff1e6, cloud: 0xffe0f0, cloudShade: 0xff9fb8,
    sun: 0xffe08a, stars: 0.25, portal: 0xffe6b0, water: 0xffb0d0, accent: 0xff8fb0,
  },
  noche: {
    name: 'Noche de sueños',
    skyTop: 0x0b0b3a, skyMid: 0x3b2a7a, skyBottom: 0x8a6cc9, fog: 0x2e2366,
    floorA: 0x2b2160, floorB: 0x4b3a8f, cloud: 0x9b8ad8, cloudShade: 0x5a4aa0,
    sun: 0x6f62a8, stars: 1.0, skyClouds: 0.35, portal: 0xb9a6ff, water: 0x6f6cff, accent: 0xb59cff,
  },
  piscina: {
    name: 'Piscina liminal',
    skyTop: 0x8fe3ff, skyMid: 0xd8fbff, skyBottom: 0xffffff, fog: 0xe0fbff,
    floorA: 0xffffff, floorB: 0xc9f1f5, cloud: 0xffffff, cloudShade: 0xc6f0ff,
    sun: 0xffffff, stars: 0.0, poolTiles: 1.0, portal: 0xe6ffff, water: 0x5fd9e8, accent: 0x5fd9e8,
  },
};
export const THEME_ORDER = ['rosa', 'nubes', 'atardecer', 'noche', 'piscina'];

export const DESK_COLORS = {
  blanco: { top: 0xfdfbff, leg: 0xe9e2f5, name: 'Blanco' },
  madera: { top: 0xc99a6b, leg: 0x8a6446, name: 'Madera' },
  rosa:   { top: 0xffc8e3, leg: 0xf3a3cb, name: 'Rosa' },
  lila:   { top: 0xcbbcff, leg: 0x9f8be8, name: 'Lila' },
  negro:  { top: 0x2b2833, leg: 0x1a1820, name: 'Negro' },
};

export function loadSettings() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || '{}');
    return { ...structuredClone(DEFAULTS), ...s };
  } catch { return structuredClone(DEFAULTS); }
}

let timer = null;
export function saveSettings(s) {
  clearTimeout(timer);
  timer = setTimeout(() => {
    try { localStorage.setItem(KEY, JSON.stringify(s)); } catch {}
  }, 300);
}
