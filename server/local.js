// Local vision models. Two widely available engines:
//  - Ollama (native API)          macOS / Linux / Windows — `ollama serve`
//  - OpenAI-compatible servers    LM Studio, llama.cpp `llama-server`, mlx-vlm …
// Both run on Apple Silicon (Metal) and on AMD/NVIDIA GPUs.

const trim = (u) => String(u || '').trim().replace(/\/+$/, '');
// Bare host (LM Studio, llama.cpp) gets /v1; a URL with a path (e.g. Gemini's
// https://generativelanguage.googleapis.com/v1beta/openai) is used as given.
const openaiBase = (u) => {
  const base = trim(u);
  try {
    return new URL(base).pathname.replace(/\/+$/, '') ? base : `${base}/v1`;
  } catch {
    return base;
  }
};

function tagged(message, code) {
  const e = new Error(message);
  e.code = code;
  e.friendly = true;
  return e;
}

// What goes over the wire, for the on-screen JSON view. Headers (and so API keys) are
// never included, and the photo is swapped for its size.
const photoNote = (chars) => `[photo, ${Math.round((chars * 0.75) / 1024)} KB]`;
export function withoutPhoto(v, key = '') {
  if (typeof v === 'string') {
    if (v.startsWith('data:image/')) return v.slice(0, v.indexOf(',') + 1) + photoNote(v.length);
    return (key === 'data' || key === 'images') && v.length > 500 ? photoNote(v.length) : v;
  }
  if (Array.isArray(v)) return v.map((x) => withoutPhoto(x, key));
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, withoutPhoto(x, k)]));
  return v;
}

async function request(url, body, timeoutMs = 10_000, headers = {}, trace) {
  const started = Date.now();
  const rx = (status, json) => trace?.({ rx: json, status, ms: Date.now() - started });
  trace?.({ tx: withoutPhoto(body), url });
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: body ? 'POST' : 'GET',
      headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...headers },
      body: body ? JSON.stringify(body) : undefined,
      signal: ctl.signal,
    });
    const text = await res.text();
    let json;
    try {
      json = JSON.parse(text);
    } catch {
      /* not JSON */
    }
    rx(res.status, json ?? text.slice(0, 2000));
    if (Array.isArray(json)) json = json[0]; // Gemini wraps its errors in a list
    if (!res.ok) {
      const msg = json?.error?.message || (typeof json?.error === 'string' ? json.error : '') || text.slice(0, 200) || `HTTP ${res.status}`;
      const e = new Error(msg);
      e.status = res.status;
      throw e;
    }
    return json ?? {};
  } catch (err) {
    const detail = err.cause?.code || err.cause?.errors?.[0]?.code || '';
    if (!err.status) rx(0, { error: err.name === 'AbortError' ? `No answer after ${Math.round(timeoutMs / 1000)} s` : `Connection failed${detail ? ` (${detail})` : ''}` });
    if (err.name === 'AbortError') throw tagged('The local AI took too long. Try a smaller model or a smaller photo size.', 'timeout');
    if (err.status) throw err;
    throw Object.assign(tagged(`Can't reach the local AI at ${new URL(url).origin}. Is Ollama or LM Studio running?`, 'network'), { detail });
  } finally {
    clearTimeout(timer);
  }
}

// ---------------------------------------------------------------- inference

async function ollamaChat({ baseUrl, model, keepAlive, timeoutSeconds, system, userText, image, schema, trace }) {
  const body = {
    model,
    stream: false,
    keep_alive: keepAlive || '4h',
    format: schema,
    think: false, // thinking models (Qwen3) answer much faster without it
    options: { temperature: 0.7, num_predict: 700, num_ctx: 6144 },
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: userText, images: [image.data] },
    ],
  };
  const url = `${trim(baseUrl)}/api/chat`;
  const timeout = (timeoutSeconds || 60) * 1000;
  let json;
  try {
    json = await request(url, body, timeout, {}, trace);
  } catch (err) {
    if (err.status === 400 && /think/i.test(err.message)) {
      delete body.think; // model doesn't support the think switch
      json = await request(url, body, timeout, {}, trace);
    } else if (err.status === 404 || /not found|pull/i.test(err.message)) {
      throw tagged(`The model "${model}" isn't downloaded yet. Pull it from the admin panel (AI model page).`, 'model_missing');
    } else throw err;
  }
  if (!json.message?.content && json.message?.thinking) {
    throw tagged(`"${model}" spent its whole answer thinking. Use an -instruct model (e.g. qwen3-vl:8b-instruct).`, 'thinking_model');
  }
  return {
    text: json.message?.content || '',
    model: json.model || model,
    usage: { input_tokens: json.prompt_eval_count || 0, output_tokens: json.eval_count || 0 },
    timings: { loadMs: Math.round((json.load_duration || 0) / 1e6), totalMs: Math.round((json.total_duration || 0) / 1e6) },
  };
}

const authHeaders = (apiKey) => (apiKey ? { authorization: `Bearer ${apiKey}` } : {});

async function openaiChat({ baseUrl, model, apiKey, timeoutSeconds, system, userText, image, schema, reasoning, trace }) {
  const body = {
    model,
    stream: false,
    temperature: 0.7,
    max_tokens: 2000, // headroom for hosted "thinking" models whose reasoning counts against this
    ...(reasoning ? { reasoning_effort: reasoning } : {}),
    response_format: { type: 'json_schema', json_schema: { name: 'verdict', strict: true, schema } },
    messages: [
      { role: 'system', content: system },
      {
        role: 'user',
        content: [
          { type: 'text', text: userText },
          { type: 'image_url', image_url: { url: `data:${image.mediaType};base64,${image.data}` } },
        ],
      },
    ],
  };
  const url = `${openaiBase(baseUrl)}/chat/completions`;
  const timeout = (timeoutSeconds || 60) * 1000;
  let json;
  try {
    json = await request(url, body, timeout, authHeaders(apiKey), trace);
  } catch (err) {
    if (err.status === 400 && /response_format|json_schema|schema/i.test(err.message)) {
      delete body.response_format; // server can't constrain output; rely on the prompt
      json = await request(url, body, timeout, authHeaders(apiKey), trace);
    } else if (err.status === 404) {
      throw tagged(`The model "${model}" isn't loaded on the local server.`, 'model_missing');
    } else throw err;
  }
  return {
    text: json.choices?.[0]?.message?.content || '',
    model: json.model || model,
    usage: { input_tokens: json.usage?.prompt_tokens || 0, output_tokens: json.usage?.completion_tokens || 0 },
    timings: {},
  };
}

export function callLocal(opts) {
  return opts.engine === 'openai' ? openaiChat(opts) : ollamaChat(opts);
}

// ---------------------------------------------------------------- admin helpers

export async function localStatus({ engine, baseUrl, model, apiKey }) {
  try {
    if (engine === 'openai') {
      const json = await request(`${openaiBase(baseUrl)}/models`, null, 6000, authHeaders(apiKey));
      const models = (json.data || []).map((m) => ({ name: String(m.id).replace(/^models\//, '') }));
      return { ok: true, engine, models, hasModel: models.some((m) => m.name === model) };
    }
    const [tags, version, ps] = await Promise.all([
      request(`${trim(baseUrl)}/api/tags`, null, 4000),
      request(`${trim(baseUrl)}/api/version`, null, 4000).catch(() => ({})),
      request(`${trim(baseUrl)}/api/ps`, null, 4000).catch(() => ({})),
    ]);
    const models = (tags.models || []).map((m) => ({ name: m.name, size: m.size }));
    const norm = (n) => (n.includes(':') ? n : `${n}:latest`);
    return {
      ok: true,
      engine,
      version: version.version,
      models,
      hasModel: models.some((m) => norm(m.name) === norm(model)),
      loaded: (ps.models || []).some((m) => norm(m.name) === norm(model)),
    };
  } catch (err) {
    return { ok: false, engine, error: err.message };
  }
}

// Ollama only: download a model, tracking progress for the admin panel
let pull = { state: 'idle' };
export const pullState = () => pull;

export async function startPull({ baseUrl, model }) {
  if (pull.state === 'pulling') return pull;
  pull = { state: 'pulling', model, status: 'starting', completed: 0, total: 0 };
  (async () => {
    try {
      const res = await fetch(`${trim(baseUrl)}/api/pull`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ model, stream: true }),
      });
      if (!res.ok || !res.body) throw new Error(`Pull failed (${res.status})`);
      const decoder = new TextDecoder();
      let buf = '';
      for await (const chunk of res.body) {
        buf += decoder.decode(chunk, { stream: true });
        let nl;
        while ((nl = buf.indexOf('\n')) >= 0) {
          const line = buf.slice(0, nl).trim();
          buf = buf.slice(nl + 1);
          if (!line) continue;
          const msg = JSON.parse(line);
          if (msg.error) throw new Error(msg.error);
          pull.status = msg.status || pull.status;
          if (msg.total) Object.assign(pull, { total: msg.total, completed: msg.completed || 0 });
        }
      }
      pull = { state: 'done', model, status: 'success' };
    } catch (err) {
      pull = { state: 'error', model, status: err.message };
    }
  })();
  return pull;
}

// Load the model into memory so the first visitor doesn't wait for it
export async function warm({ engine, baseUrl, model, keepAlive }) {
  if (engine !== 'ollama') return;
  try {
    await request(`${trim(baseUrl)}/api/chat`, { model, messages: [], keep_alive: keepAlive || '4h' }, 120_000);
    console.log(`[local] ${model} loaded and ready`);
  } catch (err) {
    console.warn(`[local] could not preload ${model}: ${err.message}`);
  }
}
