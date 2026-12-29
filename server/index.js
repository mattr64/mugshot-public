// Runs MUGSHOT on this machine: the API plus the pages.
import { Hono } from 'hono';
import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { getConnInfo } from '@hono/node-server/conninfo';
import api from './app.js';
import * as config from './config.js';
import { warm } from './local.js';

const PORT = +process.env.PORT || 8080;
const app = new Hono();

app.all('/api/*', (c) => api.fetch(c.req.raw, { ip: getConnInfo(c).remote.address }));

// Browsers must check for new page code every time. Without this, Firefox ran an old page
// against a newer server. The big vendor files rarely change, so those may be kept.
app.use('/*', async (c, next) => {
  await next();
  if (!c.req.path.startsWith('/vendor/') && !c.res.headers.has('cache-control')) c.res.headers.set('cache-control', 'no-cache');
});
const page = (file) => serveStatic({ path: `./public/${file}` });
app.get('/', page('index.html'));
app.get('/admin', page('admin.html'));
app.get('/barista', page('barista.html'));
app.get('/unlock', page('unlock.html'));
app.use('/*', serveStatic({ root: './public' }));

serve({ fetch: app.fetch, port: PORT }, () => {
  const { llm } = config.get();
  const ai = config.isDemo()
    ? 'DEMO MODE (no API key yet)'
    : { local: `${llm.local.model} on this machine (${llm.local.engine})`, gemini: `${llm.gemini.model} (Google cloud)`, claude: `${llm.model} (Anthropic cloud)` }[llm.provider];
  console.log(`\n  MUGSHOT is running\n  Kiosk    http://localhost:${PORT}/\n  Admin    http://localhost:${PORT}/admin\n  Barista  http://localhost:${PORT}/barista\n  AI       ${ai}\n`);
  if (llm.provider === 'local') warm(llm.local);
});
