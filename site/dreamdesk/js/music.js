// Música ambiente "de sueño" generada en vivo (sin archivos): acordes suaves
// con reverb larga y campanitas al azar. Cambia de acorde cada ~8 s.
export function createMusic() {
  let ctx = null, master = null, verb = null, playing = false, timer = null, volume = 0.35;
  const CHORDS = [
    [57, 60, 64, 67, 71], // Am9-ish
    [53, 57, 60, 64, 67], // Fmaj9
    [48, 55, 59, 62, 64], // Cmaj9
    [55, 59, 62, 66, 69], // G6/9
  ];
  const BELLS = [72, 74, 76, 79, 81, 84, 86, 88];
  const hz = n => 440 * Math.pow(2, (n - 69) / 12);
  let step = 0;

  function init() {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain(); master.gain.value = 0;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2400;
    verb = ctx.createConvolver(); verb.buffer = impulse(5.5);
    const wet = ctx.createGain(); wet.gain.value = 0.85;
    const dry = ctx.createGain(); dry.gain.value = 0.35;
    lp.connect(dry); lp.connect(verb); verb.connect(wet);
    dry.connect(master); wet.connect(master); master.connect(ctx.destination);
    master._in = lp;
  }

  function impulse(sec) {
    const len = ctx.sampleRate * sec, b = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
    }
    return b;
  }

  function pad(freq, t, dur) {
    for (const det of [-6, 6]) {
      const o = ctx.createOscillator(); o.type = 'triangle';
      o.frequency.value = freq; o.detune.value = det;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.045, t + 2.5);
      g.gain.linearRampToValueAtTime(0, t + dur);
      o.connect(g); g.connect(master._in);
      o.start(t); o.stop(t + dur + 0.1);
    }
  }

  function bell(freq, t) {
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.05, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 3);
    o.connect(g); g.connect(master._in); o.start(t); o.stop(t + 3.1);
  }

  function tick() {
    if (!playing) return;
    const t = ctx.currentTime + 0.05;
    const ch = CHORDS[step++ % CHORDS.length];
    ch.forEach(n => pad(hz(n - 12), t, 10));
    for (let i = 0; i < 4; i++) if (Math.random() < 0.6) bell(hz(BELLS[(Math.random() * BELLS.length) | 0]), t + 0.5 + Math.random() * 7);
    timer = setTimeout(tick, 8000);
  }

  return {
    // hay que llamarlo desde un gesto del usuario (clic / entrar a VR)
    start() {
      if (!ctx) init();
      ctx.resume();
      if (playing) return;
      playing = true;
      master.gain.cancelScheduledValues(ctx.currentTime);
      master.gain.linearRampToValueAtTime(volume, ctx.currentTime + 3);
      tick();
    },
    stop() {
      if (!ctx || !playing) return;
      playing = false; clearTimeout(timer);
      master.gain.cancelScheduledValues(ctx.currentTime);
      master.gain.linearRampToValueAtTime(0, ctx.currentTime + 1.5);
    },
    setVolume(v) {
      volume = v;
      if (ctx && playing) master.gain.linearRampToValueAtTime(v, ctx.currentTime + 0.3);
    },
    get started() { return !!ctx; },
  };
}
