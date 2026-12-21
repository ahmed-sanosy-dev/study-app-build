// بديل محلي مصغّر لـSupabase Auth (GoTrue): بيعمل نفس المسارات اللي supabase-js بينادي عليها،
// عشان نختبر مسار الدخول الحقيقي من غير مشروع Supabase. مش جزء من التطبيق.
import http from 'node:http';
import crypto from 'node:crypto';

const SECRET = process.env.GOTRUE_JWT_SECRET || 'mock-gotrue-secret';

function b64url(value) {
  return Buffer.from(typeof value === 'string' ? value : JSON.stringify(value)).toString('base64url');
}

function sign(payload) {
  const header = b64url({ alg: 'HS256', typ: 'JWT' });
  const body = b64url(payload);
  const sig = crypto.createHmac('sha256', SECRET).update(header + '.' + body).digest('base64url');
  return header + '.' + body + '.' + sig;
}

function decode(token) {
  const parts = String(token || '').split('.');
  if (parts.length !== 3) return null;
  try {
    return JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
  } catch {
    return null;
  }
}

export function startMockGotrue(port = 54321) {
  const users = new Map();

  const publicUser = (u) => ({
    id: u.id,
    aud: 'authenticated',
    role: 'authenticated',
    email: u.email,
    email_confirmed_at: new Date().toISOString(),
    phone: '',
    confirmed_at: new Date().toISOString(),
    app_metadata: { provider: 'email', providers: ['email'] },
    user_metadata: u.metadata || {},
    identities: [],
    created_at: u.createdAt,
    updated_at: new Date().toISOString(),
  });

  const session = (u) => {
    const now = Math.floor(Date.now() / 1000);
    return {
      access_token: sign({ sub: u.id, email: u.email, role: 'authenticated', aud: 'authenticated', iat: now, exp: now + 3600, session_id: crypto.randomUUID() }),
      token_type: 'bearer',
      expires_in: 3600,
      expires_at: now + 3600,
      refresh_token: crypto.randomBytes(20).toString('hex'),
      user: publicUser(u),
    };
  };

  const send = (res, code, body) => {
    const text = JSON.stringify(body);
    res.writeHead(code, { 'content-type': 'application/json', 'content-length': Buffer.byteLength(text) });
    res.end(text);
  };

  const readBody = (req) =>
    new Promise((resolve) => {
      let raw = '';
      req.on('data', (c) => {
        raw += c;
      });
      req.on('end', () => {
        try {
          resolve(raw ? JSON.parse(raw) : {});
        } catch {
          resolve({});
        }
      });
    });

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    const path = url.pathname;

    if (req.method === 'GET' && path === '/health') return send(res, 200, { ok: true, users: users.size });

    if (req.method === 'POST' && path === '/auth/v1/signup') {
      const body = await readBody(req);
      const email = String(body.email || '').toLowerCase();
      if (!email || !body.password || String(body.password).length < 8) {
        return send(res, 422, { code: 422, error_code: 'weak_password', msg: 'كلمة السر ضعيفة' });
      }
      if (users.has(email)) {
        return send(res, 400, { code: 400, error_code: 'user_already_exists', msg: 'User already registered' });
      }
      const user = { id: crypto.randomUUID(), email, password: String(body.password), metadata: body.data || {}, createdAt: new Date().toISOString() };
      users.set(email, user);
      return send(res, 200, session(user));
    }

    if (req.method === 'POST' && path === '/auth/v1/token') {
      const body = await readBody(req);
      const grant = url.searchParams.get('grant_type');
      if (grant === 'password') {
        const email = String(body.email || '').toLowerCase();
        const user = users.get(email);
        if (!user || user.password !== String(body.password || '')) {
          return send(res, 400, { error: 'invalid_grant', error_description: 'Invalid login credentials', msg: 'Invalid login credentials' });
        }
        return send(res, 200, session(user));
      }
      if (grant === 'refresh_token') {
        const claims = decode(body.refresh_token);
        return send(res, 400, { error: 'invalid_grant', error_description: 'Invalid Refresh Token', msg: 'Invalid Refresh Token' });
      }
      return send(res, 400, { error: 'unsupported_grant_type' });
    }

    if (req.method === 'GET' && path === '/auth/v1/user') {
      const auth = String(req.headers.authorization || '');
      const token = auth.replace(/^Bearer\s+/i, '');
      const claims = decode(token);
      const user = claims && claims.email ? users.get(String(claims.email).toLowerCase()) : null;
      if (!user || claims.exp * 1000 < Date.now()) return send(res, 401, { error: 'invalid_token', msg: 'invalid claim: missing sub claim' });
      return send(res, 200, publicUser(user));
    }

    if (req.method === 'POST' && path === '/auth/v1/logout') {
      res.writeHead(204);
      return res.end();
    }

    return send(res, 404, { error: 'not found', path });
  });

  return new Promise((resolve) => {
    server.listen(port, '127.0.0.1', () => resolve({ server, close: () => new Promise((r) => server.close(r)) }));
  });
}

if (process.argv[1] && process.argv[1].endsWith('mock-gotrue.mjs')) {
  const { server } = await startMockGotrue(Number(process.env.PORT || 54321));
  console.log('mock gotrue on', server.address().port);
}
