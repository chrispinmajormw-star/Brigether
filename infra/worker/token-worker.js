const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CODE_RE = /^[A-Z0-9]{4,12}$/;
const enc = new TextEncoder();
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

function reply(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: Object.assign({ 'Content-Type': 'application/json' }, CORS),
  });
}
function b64url(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
async function hmac(secret, text) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(text)));
}
async function signJwt(payload, secret) {
  const head = b64url(enc.encode(JSON.stringify({ alg: 'HS256', typ: 'JWT' })));
  const body = b64url(enc.encode(JSON.stringify(payload)));
  const sig = b64url(await hmac(secret, head + '.' + body));
  return head + '.' + body + '.' + sig;
}
function same(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}
function randomCode() {
  const b = new Uint8Array(8);
  crypto.getRandomValues(b);
  let s = '';
  for (let i = 0; i < 8; i++) s += ALPHABET[b[i] % ALPHABET.length];
  return s;
}
function randomId() {
  const b = new Uint8Array(6);
  crypto.getRandomValues(b);
  let s = '';
  for (let i = 0; i < b.length; i++) s += ('0' + b[i].toString(16)).slice(-2);
  return s;
}
async function hostKeyFor(env, code) {
  return b64url(await hmac(env.LIVEKIT_API_SECRET, 'host:' + code));
}
async function roomService(env, method, room, payload) {
  const now = Math.floor(Date.now() / 1000);
  const admin = await signJwt(
    { iss: env.LIVEKIT_API_KEY, nbf: now - 10, exp: now + 300, video: { roomAdmin: true, room } },
    env.LIVEKIT_API_SECRET,
  );
  const base = env.LIVEKIT_URL.replace(/^wss:/, 'https:').replace(/^ws:/, 'http:').replace(/\/+$/, '');
  const res = await fetch(base + '/twirp/livekit.RoomService/' + method, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + admin },
    body: JSON.stringify(payload),
  });
  return res.ok;
}

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    if (request.method !== 'POST') return reply({ ok: true, service: 'brigether-tokens' });
    if (!env.LIVEKIT_URL || !env.LIVEKIT_API_KEY || !env.LIVEKIT_API_SECRET) {
      return reply({ error: 'Worker is not configured' }, 500);
    }

    const path = new URL(request.url).pathname.replace(/\/+$/, '');
    let body = {};
    try { body = await request.json(); } catch (e) {}

    if (path === '/create') {
      const code = randomCode();
      return reply({ code, hostKey: await hostKeyFor(env, code) });
    }

    const code = String(body.code || '').toUpperCase();
    if (!CODE_RE.test(code)) return reply({ error: 'Bad meeting code' }, 400);
    const isHost = typeof body.hostKey === 'string' && same(body.hostKey, await hostKeyFor(env, code));

    if (path === '/token') {
      const identity = (isHost ? 'h-' : 'g-') + randomId();
      const name = String(body.name || 'Guest').trim().slice(0, 60) || 'Guest';
      const now = Math.floor(Date.now() / 1000);
      const token = await signJwt({
        iss: env.LIVEKIT_API_KEY,
        sub: identity,
        jti: identity,
        name,
        nbf: now - 10,
        exp: now + 14400,
        video: { room: code, roomJoin: true, canPublish: isHost, canSubscribe: isHost, canPublishData: isHost },
      }, env.LIVEKIT_API_SECRET);
      return reply({ token, url: env.LIVEKIT_URL, host: isHost, identity });
    }

    if (path === '/admit' || path === '/remove') {
      if (!isHost) return reply({ error: 'Not the host' }, 403);
      const identity = String(body.identity || '');
      if (!/^g-[a-f0-9]{12}$/.test(identity)) return reply({ error: 'Bad identity' }, 400);
      const done = path === '/admit'
        ? await roomService(env, 'UpdateParticipant', code, {
            room: code, identity,
            permission: { can_subscribe: true, can_publish: true, can_publish_data: true },
          })
        : await roomService(env, 'RemoveParticipant', code, { room: code, identity });
      return reply({ ok: done }, done ? 200 : 502);
    }

    return reply({ error: 'Not found' }, 404);
  },
};