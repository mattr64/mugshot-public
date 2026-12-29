// Copies browser dependencies out of node_modules into public/vendor and
// downloads the two MediaPipe models, so the kiosk never depends on a CDN.
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const vendor = path.join(root, 'public', 'vendor');
const nm = path.join(root, 'node_modules');

const copies = [
  ['@mediapipe/tasks-vision/vision_bundle.mjs', 'mediapipe/vision_bundle.mjs'],
  ['@mediapipe/tasks-vision/wasm/vision_wasm_internal.js', 'mediapipe/wasm/vision_wasm_internal.js'],
  ['@mediapipe/tasks-vision/wasm/vision_wasm_internal.wasm', 'mediapipe/wasm/vision_wasm_internal.wasm'],
  ['@fontsource/big-shoulders-display/files/big-shoulders-display-latin-700-normal.woff2', 'fonts/display-700.woff2'],
  ['@fontsource/big-shoulders-display/files/big-shoulders-display-latin-900-normal.woff2', 'fonts/display-900.woff2'],
  ['@fontsource/space-mono/files/space-mono-latin-400-normal.woff2', 'fonts/mono-400.woff2'],
  ['@fontsource/space-mono/files/space-mono-latin-700-normal.woff2', 'fonts/mono-700.woff2'],
  // Café themes
  ['@fontsource/bowlby-one/files/bowlby-one-latin-400-normal.woff2', 'fonts/bowlby.woff2'],
  ['@fontsource/courier-prime/files/courier-prime-latin-400-normal.woff2', 'fonts/courier-400.woff2'],
  ['@fontsource/courier-prime/files/courier-prime-latin-700-normal.woff2', 'fonts/courier-700.woff2'],
  ['@fontsource/cabin-sketch/files/cabin-sketch-latin-700-normal.woff2', 'fonts/cabin-sketch.woff2'],
  ['@fontsource/patrick-hand/files/patrick-hand-latin-400-normal.woff2', 'fonts/patrick-hand.woff2'],
  ['@fontsource/oleo-script-swash-caps/files/oleo-script-swash-caps-latin-700-normal.woff2', 'fonts/oleo.woff2'],
  ['@fontsource/josefin-sans/files/josefin-sans-latin-400-normal.woff2', 'fonts/josefin-400.woff2'],
  ['@fontsource/josefin-sans/files/josefin-sans-latin-700-normal.woff2', 'fonts/josefin-700.woff2'],
  ['@fontsource/bricolage-grotesque/files/bricolage-grotesque-latin-400-normal.woff2', 'fonts/bricolage-400.woff2'],
  ['@fontsource/bricolage-grotesque/files/bricolage-grotesque-latin-700-normal.woff2', 'fonts/bricolage-700.woff2'],
  ['@fontsource/bricolage-grotesque/files/bricolage-grotesque-latin-800-normal.woff2', 'fonts/bricolage-800.woff2'],
];

const models = [
  ['https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/latest/blaze_face_short_range.tflite', 'models/face.tflite'],
  ['https://storage.googleapis.com/mediapipe-models/object_detector/efficientdet_lite0/int8/latest/efficientdet_lite0.tflite', 'models/person.tflite'],
];

for (const [from, to] of copies) {
  const dest = path.join(vendor, to);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(path.join(nm, from), dest);
}

for (const [url, to] of models) {
  const dest = path.join(vendor, to);
  if (fs.existsSync(dest) && fs.statSync(dest).size > 10000) continue;
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Model download failed (${res.status}): ${url}`);
  fs.writeFileSync(dest, Buffer.from(await res.arrayBuffer()));
}
console.log('vendor: browser assets ready in public/vendor');
