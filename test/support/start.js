import { fork } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const clean = () => Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(VERCEL|KV_|UPSTASH_|ADMIN_PIN|ACCESS_CODE|GEMINI|ANTHROPIC|NODE_TEST)/.test(k)));

export async function start(env) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mugshot-'));
  const child = fork(new URL('./child.js', import.meta.url), { env: { ...clean(), ...env, DATA_DIR: dir }, execArgv: [], stdio: ['ignore', 'ignore', 'ignore', 'ipc'] });
  const port = await new Promise((resolve, reject) => {
    child.once('message', resolve);
    child.once('exit', (code) => reject(new Error(`server stopped (${code})`)));
  });
  const server = async (p, init) => {
    const res = await fetch(`http://127.0.0.1:${port}${p}`, init);
    const text = await res.text();
    let json;
    try { json = JSON.parse(text); } catch { /* streamed lines */ }
    return { status: res.status, text, json, cookies: res.headers.getSetCookie() };
  };
  server.aiCalls = async () => (await fetch(`http://127.0.0.1:${port}/__calls`)).json();
  server.stop = () => { child.kill(); fs.rmSync(dir, { recursive: true, force: true }); };
  return server;
}
