// Vercel's way in. Pages come straight from public/; everything under /api lands here.
import app from '../server/app.js';

export default { fetch: (request) => app.fetch(request) };
