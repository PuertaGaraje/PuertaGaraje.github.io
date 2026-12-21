// Conexión con tu PC.
//
// La app VR y el PC se encuentran con un CÓDIGO DE EMPAREJAMIENTO (lo muestra
// la app del PC). Un servidor de señalización público (PeerJS) sólo sirve para
// presentarlos; después el video, el audio y el ratón/teclado viajan directos
// y cifrados entre tu PC y tus lentes (WebRTC).
const PREFIX = 'dreamdesk-v1-';
const CODE_KEY = 'dreamdesk-code';
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function normalizeCode(c) {
  return String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/[IO01]/g, '').slice(0, 8);
}
export function formatCode(c) { c = normalizeCode(c); return c.length > 4 ? c.slice(0, 4) + '-' + c.slice(4) : c; }
export function validCode(c) { c = normalizeCode(c); return c.length === 8 && [...c].every(ch => ALPHABET.includes(ch)); }

function signalOptions() {
  // ?signal=host:puerto permite usar tu propio servidor PeerJS (opcional)
  const s = new URLSearchParams(location.search).get('signal') || localStorage.getItem('dreamdesk-signal');
  if (!s) return {};
  localStorage.setItem('dreamdesk-signal', s);
  const [host, port] = s.split(':');
  return { host, port: +port || 443, secure: (+port || 443) === 443, path: '/' };
}

export function createNet({ video, onStatus, onStream, onAspect, onNeedCode }) {
  let code = normalizeCode(new URLSearchParams(location.search).get('code') || localStorage.getItem(CODE_KEY) || '');
  let peer = null, conn = null, call = null, retryTimer = null, connected = false;
  let lastMove = 0, pendingMove = null, moveTimer = null;
  const status = (t, ok = false) => { connected = ok; onStatus(t, ok); };

  function ensurePeer() {
    if (peer && !peer.destroyed) return peer;
    peer = new window.Peer(undefined, { debug: 1, ...signalOptions() });
    peer.on('open', () => tryConnect());
    peer.on('call', c => {
      if (!conn || c.peer !== conn.peer) { c.close(); return; }
      if (call) call.close();
      call = c;
      c.answer();
      c.on('stream', stream => {
        try { for (const r of c.peerConnection.getReceivers()) { r.jitterBufferTarget = 0; r.playoutDelayHint = 0; } } catch {}
        video.srcObject = stream;
        video.play().catch(() => {});
        onStream(video);
        status('✦ Viendo tu PC', true);
      });
      c.on('close', () => { onStream(null); });
    });
    peer.on('disconnected', () => { setTimeout(() => peer && !peer.destroyed && peer.reconnect(), 1500); });
    peer.on('error', e => {
      if (e.type === 'peer-unavailable') { status(`No encuentro tu PC (${formatCode(code)}). ¿Está abierta la app Dream Desk en el PC?`); schedule(); }
      else if (e.type === 'network' || e.type === 'server-error' || e.type === 'socket-error') { status('Sin internet o el servidor de emparejamiento no responde. Reintentando…'); schedule(6000); }
      else { status('Error de conexión: ' + e.type); schedule(); }
    });
    return peer;
  }

  function schedule(ms = 3000) { clearTimeout(retryTimer); retryTimer = setTimeout(tryConnect, ms); }

  function tryConnect() {
    clearTimeout(retryTimer);
    if (!validCode(code)) { status('Escribe el código que aparece en la app de tu PC.'); onNeedCode(true); return; }
    const p = ensurePeer();
    if (!p.open) return; // se llama otra vez en 'open'
    if (conn && conn.open) return;
    status(`Buscando tu PC (${formatCode(code)})…`);
    conn = p.connect(PREFIX + code, { reliable: true, metadata: { app: 'dreamdesk', v: 1 } });
    conn.on('open', () => {
      localStorage.setItem(CODE_KEY, code);
      onNeedCode(false);
      status('Conectado a tu PC. Esperando la pantalla… (pulsa “Compartir pantalla” en el PC)');
      conn.send({ type: 'hello' });
    });
    conn.on('data', m => {
      if (!m || typeof m !== 'object') return;
      if (m.type === 'info' && m.width && m.height) onAspect(m.width / m.height);
      if (m.type === 'status') status(m.text, false);
      if (m.type === 'bye') { onStream(null); status('Tu PC dejó de compartir. Esperando…'); }
    });
    conn.on('close', () => { conn = null; onStream(null); status('Se perdió la conexión con tu PC. Reintentando…'); schedule(); });
    conn.on('error', () => { schedule(); });
  }

  function send(m) { if (conn && conn.open) conn.send(m); }
  function move(x, y) {
    pendingMove = { type: 'move', x, y };
    const now = performance.now();
    if (now - lastMove > 11) flushMove(); else if (!moveTimer) moveTimer = setTimeout(flushMove, 11);
  }
  function flushMove() { clearTimeout(moveTimer); moveTimer = null; if (pendingMove) { send(pendingMove); pendingMove = null; lastMove = performance.now(); } }
  function input(m) { flushMove(); send(m); }

  function setCode(c) {
    code = normalizeCode(c);
    if (conn) { try { conn.close(); } catch {} conn = null; }
    tryConnect();
  }
  function forget() { localStorage.removeItem(CODE_KEY); setCode(''); }

  // arranca
  setTimeout(() => (validCode(code) ? ensurePeer() : tryConnect()), 0);
  return { move, input, setCode, forget, get code() { return code; }, get connected() { return connected; } };
}
