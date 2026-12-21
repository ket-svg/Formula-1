// FOMULAR 1 - Cloudflare Worker API
// Stores all shared data in Cloudflare D1 and checks passwords on the server.
const COLLECTIONS = new Set([
  'users', 'investments', 'deposits', 'withdrawals',
  'income_logs', 'announcements', 'vip_claims',
]);
const PBKDF2_ITERATIONS = 100000;

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });

const toB64 = (bytes) => btoa(String.fromCharCode(...bytes));
const fromB64 = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

async function hashPassword(password, saltB64) {
  const salt = saltB64 ? fromB64(saltB64) : crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations: PBKDF2_ITERATIONS, hash: 'SHA-256' }, key, 256);
  return { salt: toB64(salt), hash: toB64(new Uint8Array(bits)) };
}

// Never send password data to the phone
function publicRow(collection, data) {
  if (collection !== 'users') return data;
  const { password, passwordHash, passwordSalt, ...rest } = data;
  return rest;
}

// Build the row to save; for users, turn a plain password into a salted hash
async function buildRow(collection, incoming, existing) {
  const row = { ...incoming };
  if (collection === 'users') {
    if (typeof incoming.password === 'string' && incoming.password.length > 0) {
      const { salt, hash } = await hashPassword(incoming.password);
      row.passwordSalt = salt;
      row.passwordHash = hash;
    } else if (existing) {
      row.passwordSalt = existing.passwordSalt;
      row.passwordHash = existing.passwordHash;
    }
    delete row.password;
  }
  return row;
}

async function readRow(env, collection, id) {
  const found = await env.DB.prepare('SELECT data FROM docs WHERE coll = ? AND id = ?')
    .bind(collection, id).first();
  return found ? JSON.parse(found.data) : null;
}

async function writeRow(env, collection, id, row) {
  await env.DB.prepare(
    'INSERT INTO docs (coll, id, data) VALUES (?, ?, ?) ON CONFLICT(coll, id) DO UPDATE SET data = excluded.data'
  ).bind(collection, id, JSON.stringify(row)).run();
}

async function readBody(request) {
  try {
    const body = await request.json();
    return body && typeof body === 'object' && !Array.isArray(body) ? body : null;
  } catch (_) {
    return null;
  }
}

async function handleLogin(request, env) {
  const body = await readBody(request);
  if (!body || typeof body.phone !== 'string' || typeof body.password !== 'string') {
    return json({ error: 'bad request' }, 400);
  }
  const phone = body.phone.replace(/\s+/g, '').trim();
  const row = await readRow(env, 'users', phone);
  if (!row) return json({ error: 'not found' }, 404);
  if (!row.passwordHash || !row.passwordSalt) return json({ error: 'wrong password' }, 401);
  const { hash } = await hashPassword(body.password, row.passwordSalt);
  if (hash !== row.passwordHash) return json({ error: 'wrong password' }, 401);
  return json({ id: phone, ...publicRow('users', row) });
}

async function handleCollection(request, env, collection, id) {
  const method = request.method;

  if (!id) {
    if (method === 'GET') {
      const result = await env.DB.prepare('SELECT id, data FROM docs WHERE coll = ?')
        .bind(collection).all();
      const rows = (result.results || []).map((r) => ({
        id: r.id,
        data: publicRow(collection, JSON.parse(r.data)),
      }));
      return json(rows);
    }
    if (method === 'POST') {
      const body = await readBody(request);
      if (!body) return json({ error: 'bad request' }, 400);
      const newId = crypto.randomUUID().replace(/-/g, '');
      await writeRow(env, collection, newId, await buildRow(collection, body, null));
      return json({ id: newId }, 201);
    }
    return json({ error: 'method not allowed' }, 405);
  }

  if (id.length > 128) return json({ error: 'bad id' }, 400);

  if (method === 'GET') {
    const row = await readRow(env, collection, id);
    if (!row) return json({ error: 'not found' }, 404);
    return json({ id, ...publicRow(collection, row) });
  }

  if (method === 'PUT') {
    const body = await readBody(request);
    if (!body) return json({ error: 'bad request' }, 400);
    const existing = await readRow(env, collection, id);
    await writeRow(env, collection, id, await buildRow(collection, body, existing));
    return json({ id }, 200);
  }

  if (method === 'PATCH') {
    const body = await readBody(request);
    if (!body) return json({ error: 'bad request' }, 400);
    const existing = await readRow(env, collection, id);
    if (!existing) return json({ error: 'not found' }, 404);
    const merged = await buildRow(collection, { ...existing, ...body }, existing);
    await writeRow(env, collection, id, merged);
    return json({ id }, 200);
  }

  if (method === 'DELETE') {
    await env.DB.prepare('DELETE FROM docs WHERE coll = ? AND id = ?').bind(collection, id).run();
    return new Response(null, { status: 204 });
  }

  return json({ error: 'method not allowed' }, 405);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith('/api/')) {
      return env.ASSETS.fetch(request);
    }
    try {
      const parts = url.pathname.slice('/api/'.length).split('/').filter(Boolean).map(decodeURIComponent);
      if (parts[0] === 'auth' && parts[1] === 'login' && request.method === 'POST') {
        return await handleLogin(request, env);
      }
      const [collection, id] = parts;
      if (!COLLECTIONS.has(collection)) return json({ error: 'unknown collection' }, 404);
      return await handleCollection(request, env, collection, id);
    } catch (err) {
      console.error('API error', err);
      return json({ error: 'server error' }, 500);
    }
  },
};
