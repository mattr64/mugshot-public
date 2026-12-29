import { THEMES, themeId } from './themes.js';

// Hosted copies: the access code ran out or was changed
const askForCode = (code) => code === 'gate' && location.replace(`/unlock?next=${location.pathname.startsWith('/barista') ? 'barista' : 'kiosk'}`);

export async function api(path, { method = 'GET', body, signal } = {}) {
  const res = await fetch(path, {
    method,
    signal,
    headers: body ? { 'content-type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    credentials: 'same-origin',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.status = res.status;
    err.code = data.code;
    askForCode(err.code);
    throw err;
  }
  return data;
}

// Sets the theme on <html> plus its colours, and returns the theme definition.
// `preview` (from ?theme= in the address) shows another theme without saving it.
export function applyTheme(brand, preview) {
  const html = document.documentElement;
  const id = themeId(THEMES[preview] ? preview : brand?.theme);
  const theme = { ...THEMES[id], id, words: { ...THEMES[id].words, ...brand?.words?.[id] } };
  try { localStorage.setItem('mugshot.theme', id); } catch { /* private mode */ } // so the next load starts in the right look
  html.dataset.theme = id;
  html.toggleAttribute('data-cafe', !!(theme.cafe || theme.framed));
  applyColors(id === themeId(brand?.theme) ? brand?.colors : theme.colors);
  return theme;
}

export function applyColors(colors) {
  const root = document.documentElement.style;
  for (const [k, v] of Object.entries(colors || {})) {
    if (/^#[0-9a-f]{3,8}$/i.test(v)) root.setProperty(`--${k}`, v);
  }
}

// Like api(), but for replies that arrive as one JSON message per line. `onTrace` gets each
// message as it lands; the last line is the actual answer.
export async function apiStream(path, { body, signal, onTrace }) {
  const res = await fetch(path, { method: 'POST', signal, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), credentials: 'same-origin' });
  let final = null;
  if ((res.headers.get('content-type') || '').includes('ndjson')) {
    const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
    let buf = '';
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += value;
      const lines = buf.split('\n');
      buf = lines.pop();
      for (const line of lines.filter(Boolean)) {
        const msg = JSON.parse(line);
        if (msg.trace) onTrace?.(msg.trace);
        if (msg.final) final = msg.final;
      }
    }
  } else final = { status: res.status, data: await res.json().catch(() => ({})) };
  if (!final || final.status !== 200) {
    const err = new Error(final?.data?.error || 'The connection dropped. Try again.');
    err.code = final?.data?.code;
    askForCode(err.code);
    throw err;
  }
  return final.data;
}

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ESC[c]);

export const pad = (n, w) => String(Math.max(0, Math.floor(n))).padStart(w, '0');
