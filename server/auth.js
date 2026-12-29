// Signed cookies: one for the kiosk (access code) and one for the control room (PIN).
import crypto from 'node:crypto';
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import { HOSTED, TOKEN } from './db.js';

const SECRET = TOKEN ? `mugshot:${TOKEN}` : crypto.randomBytes(32).toString('hex');
const hash = (s) => crypto.createHash('sha256').update(`${SECRET}|${s}`).digest('hex');
const mac = (s) => crypto.createHmac('sha256', SECRET).update(s).digest('hex');
export const same = (a, b) => crypto.timingSafeEqual(Buffer.from(hash(a)), Buffer.from(hash(b)));

export const COOKIES = { site: 'mugshot_site', admin: 'mugshot_admin' };
const HOURS = { site: 30 * 24, admin: 12 };

// `code` is part of the signature's payload (hashed), so changing the code signs everyone out
export function issue(c, kind, code) {
  const payload = `${kind}.${Date.now() + HOURS[kind] * 3600_000}.${hash(code).slice(0, 16)}`;
  setCookie(c, COOKIES[kind], `${payload}.${mac(payload)}`, { httpOnly: true, secure: HOSTED, sameSite: kind === 'admin' ? 'Strict' : 'Lax', path: '/', maxAge: HOURS[kind] * 3600 });
}
export function valid(c, kind, code) {
  const [k, exp, version, sig] = String(getCookie(c, COOKIES[kind]) || '').split('.');
  return k === kind && +exp > Date.now() && same(sig || '', mac(`${k}.${exp}.${version}`)) && version === hash(code).slice(0, 16);
}

export const clear = (c, kind) => deleteCookie(c, COOKIES[kind], { path: '/' });
