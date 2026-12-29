# MUGSHOT

A trade-show kiosk that watches the floor, locks onto a face, takes one photo when someone presses the button, and has an AI prescribe them a coffee, with a printed-receipt verdict, made-up metrics and a "what else could it have done?" reveal.

It runs in a browser with a USB webcam, served by a small Node server on the same machine. The AI runs either on that machine (Ollama) or in the cloud (Claude or Gemini). With no AI connected it runs as a demo.

---

## Run it

### On the Mac (Apple Silicon): the event machine

```bash
./scripts/mac/setup.sh
```

This one-time setup installs Homebrew (if needed), Node.js, **Ollama**, Google Chrome, the local vision model (`qwen3-vl:8b-instruct`, about 6 GB) and MUGSHOT itself. Then:

```bash
./scripts/mac/start-kiosk.sh
```

That starts everything, keeps the Mac awake and opens Chrome full screen. Quit with Cmd+Q. To start it automatically at login:

```bash
./scripts/mac/autostart.sh install
```

Or just double-click `start.command`, which runs the setup the first time and then starts the kiosk.

### On Linux with an AMD GPU (Bazzite): for testing

```bash
./scripts/bazzite/setup.sh
```

This runs Ollama in a Podman container with ROCm, so nothing is layered onto the OS, pulls the same model and installs MUGSHOT. Then:

```bash
./scripts/bazzite/start.sh
```

### Anywhere else

Install Node.js 20+, run `npm install` then `npm start`. Use Ollama or LM Studio for local AI, or Claude with an API key.

| Screen | URL | What it is |
|---|---|---|
| Kiosk | http://localhost:8080 | The big screen |
| Control room | http://localhost:8080/admin | Settings. Default PIN **1234**, so change it. |
| Barista | http://localhost:8080/barista | Order tickets for the barista's tablet or laptop |

> The webcam only works on `http://localhost` or over HTTPS. Use the machine's own browser for the kiosk. Other devices can open `/admin` and `/barista` via `http://<machine-ip>:8080`.

---

## Themes

Control room → **Brand** switches theme: Surveillance (the original), The Caff, Chalkboard, Espresso Bar, Roastery and **Dashboard**. Dashboard shows the most of what is going on, including the live JSON and everything the AI says it saw, and is the only one laid out for portrait screens and phones. Add `?theme=dashboard` to the kiosk address to preview one without saving.

- **Tiredness** is the plain average of three scores: eyes, expression and posture. All three run from 0 (fresh) to 100 (tired). The jokes follow the same number.
- **Variety:** an AI gives the same face the same answer every time, so it offers a shortlist of three and the server picks one, steering away from the last six served.
- **Dim rooms:** when no face is found, the kiosk tries again on a brightened copy of the picture.

---

## On the web (Vercel)

**As a free showcase:** deploy it with nothing connected. Face detection and the whole show work, but verdicts are made up, no AI is called, and the visitor's photo never leaves their browser. The kiosk says so on screen.

**With a real AI**, it needs these in the Vercel project:

1. **Storage:** an Upstash Redis database (Storage tab, free plan) connected to the project. It holds settings, counts, orders and the activity log. Vercel adds its connection settings by itself.
2. **`ADMIN_PIN`:** 8 characters or more. The control room stays shut without it.
3. **`GEMINI_API_KEY`:** or paste the key in the control room.

Redeploy after changing any of them. Then sign in at `/admin` and choose an access code under **Access & limits**: every other browser has to type it once, and it lasts 30 days. The same page has the daily limit on AI photos (500 to begin with; 0 pauses it). **Activity log** lists every photo sent and every wrong code, with time, IP address and result. Photos are never stored, apart from the zone editor's camera frame, which expires after 30 seconds.

The local AI can't be used from the web copy. For an offline backup, run MUGSHOT on the Mac as usual; the two copies keep separate settings and counts.

---

## Where the AI runs

**Control room → AI model** has a switch:

- **Run inference on the Mac (default):** a vision model runs locally through **Ollama** (or LM Studio, or any OpenAI-compatible local server). Free, private, works offline, and the photo never leaves the building. The page checks the connection, lists installed models and can download Ollama models for you.
- **Run inference on Claude:** sharpest wit and best at following the rules. Needs internet and an Anthropic API key.
- **Run inference on Gemini:** Google's vision models (default `gemini-3.5-flash`, about 3 s per verdict in testing). Needs internet and a Gemini API key from aistudio.google.com.
- **"If it fails, use a backup":** a cloud failure falls back to the local model (for example if the venue Wi-Fi dies). A local failure falls back to whichever cloud has a key.

**API keys:** paste them into **Control room → AI model** (they stay on this machine, and the kiosk never sees them), or put them in a `.env` file next to `package.json`:

```
ANTHROPIC_API_KEY=sk-ant-…
GEMINI_API_KEY=AIza…
```

Local models that fit a 16 GB Mac:

| Model | Download | Notes |
|---|---|---|
| `qwen3-vl:8b-instruct` | ~6 GB | Recommended all-rounder |
| `qwen3-vl:4b-instruct` | ~3.5 GB | Fastest, a bit blunter |
| `gemma3:4b` | ~3.3 GB | Fast, friendly tone |
| `qwen2.5vl:7b` | ~6 GB | Older, well-tested |
| `gemma3:12b` | ~8 GB | Better wit, needs 24 GB+ |

Use the **`-instruct`** Qwen3-VL tags. The plain `qwen3-vl:8b` tag is a "thinking" model that spends ages reasoning before it answers.

Local models get a shorter reply format and spelled-out field rules, because small models follow instructions less reliably. Run **Test lab → Run on: Both, side by side** with 20–30 varied photos before the show, to compare local against Claude and check the privacy rules hold.

Rough speed on Apple Silicon, M4 with 16 GB: 4B models about 4–8 s per verdict, 8B models about 8–15 s. That's untested, so measure it in the Test lab. The analysing animation is built to cover the wait.

---

## At the event

**Full-screen kiosk (Chrome):**

Mac:

```bash
/Applications/Google\ Chrome.app/Contents/MacOS/Google\ Chrome --kiosk --app=http://localhost:8080 --autoplay-policy=no-user-gesture-required
```

Windows:

```bat
"C:\Program Files\Google\Chrome\Application\chrome.exe" --kiosk http://localhost:8080 --autoplay-policy=no-user-gesture-required
```

Allow the camera once and Chrome remembers it. The autoplay flag lets the sound effects play without a first tap.

**Kiosk keys** (most USB arcade buttons can be set to send Space or Enter):

| Key | Does |
|---|---|
| Space / Enter | The big button: take photo, dismiss result |
| ← → | Switch mode while locked on |
| Esc | Cancel |
| F | Fullscreen (or double-click) |
| C | Cycle cameras. Use it if the laptop camera was picked instead of the USB one. Remembered per browser. |
| Z | Show/hide exclusion zones |
| Ctrl+Shift+A | Open the control room (or tap the logo 5 times) |

Add `?debug` to the kiosk URL to show the detection frame rate next to the clock.

---

## What runs where

```
 ┌──────────── Laptop browser (kiosk) ────────────┐        ┌────── Node server (same laptop) ──────┐        ┌─ Claude API ─┐
 │ Webcam → MediaPipe face + person detection     │        │ Holds the API key and the admin PIN   │        │              │
 │ (on-device, every frame, nothing uploaded)     │        │ Builds the prompt from admin settings │──────▶ │ Vision model │
 │ Tracking, lock-on, HUD, motion shimmer         │        │ Forces a strict JSON reply            │◀────── │ returns JSON │
 │ On button press: one cropped JPEG ─────────────┼──────▶ │ Validates, counts stats, queues order │        └──────────────┘
 │                                                │        │      └──or──▶ Ollama on this machine     │
 │ Renders verdict, receipt, gauges, reveal       │◀───────┼ Never writes the photo anywhere       │
 └────────────────────────────────────────────────┘        └───────────────────────────────────────┘
```

- **The photo** exists only in the kiosk tab and inside one server request. It is never written to disk. The kiosk drops it when someone presses Next customer, or when the result times out if that setting is on.
- **What is stored** (`data/` folder): your settings, plus anonymous counts and averages for the Stats page. No images and no identities.
- **The prompt's privacy rules are hard-coded** (`server/prompt.js`). Admins can change the menu, story and tone, but not switch off the rule against using age, gender, ethnicity or similar.

---

## Claude models (cloud option)

| Model | Per verdict* | 500 visitors | Feel |
|---|---|---|---|
| Claude Haiku 5.5 | ~$0.0007 | ~$0.35 | Fastest and almost free |
| Claude Sonnet 5.5 | ~$0.01 | ~$7 | Good balance |
| Claude Opus 5.5 | ~$0.03 | ~$14 | Sharpest, funniest lines |

\*About 2,400 tokens in and 900 out. The Stats page shows actual spend.

---

## Files

```
server/        Node server (Hono). index.js routes, prompt.js guardrails + schema,
               llm.js Claude / local routing + fallback + demo mode,
               local.js Ollama & OpenAI-compatible clients, defaults.js factory settings
public/        Kiosk (index.html + js/kiosk/*), control room (admin.html, js/admin.js),
               barista screen (barista.html)
scripts/       vendor.mjs (browser assets), mac/ (setup, kiosk, autostart), bazzite/ (setup, start)
test/          npm test
data/          Created at runtime: config.json, stats.json
```

---

## If you change the code

- The privacy rules in `server/prompt.js` are hard-coded on purpose: no age, gender, ethnicity or body judgements.
- Keep the shortlist of three. Asking the AI for a single pick gives everyone the same drink.
- Local engines enforce the JSON shape but never show the model the field descriptions, so the rules are written into the prompt (`COMPACT_GUIDE`).
- Never keep state in a module variable. Several hosted copies run at once, so use `server/db.js`.
- Not yet tested: Claude, a range of real faces, and the Mac and Bazzite scripts on a fresh machine.
