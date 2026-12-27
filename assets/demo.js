// The small neural-network demo on the CV page. It uses the same Rust →
// WebAssembly network and trained weights as the full demo in ../ai/web.

import init, { Model, preprocess } from "../ai/web/pkg/nn_wasm.js";

const WEIGHTS = new URL("../ai/web/weights-trained.bin", import.meta.url);
const PAD = 280; // canvas pixels
const BRUSH = 24;
const INK = "#15152e";
const LIVE_INTERVAL_MS = 100;
// The "3" from the design, shown until the visitor starts drawing.
const SAMPLE = "M28 30c10-16 54-20 62 2 6 18-14 30-34 36 24 2 40 14 36 34-6 26-52 28-66 10";

const pad = document.getElementById("demo-canvas");
const ctx = pad.getContext("2d", { willReadFrequently: true });
const layersEl = document.getElementById("demo-layers");
const guessEl = document.getElementById("demo-guess");

let model = null;
let sizes = [];
let seenCtx = null;
let dotColumns = []; // per layer after the input: its dot elements
let digits = []; // the ten output neurons, shown as the digits themselves
let hasInk = false;
let showingSample = false;

// ---------------------------------------------------------------- drawing

function resetPad() {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, PAD, PAD);
  ctx.strokeStyle = INK;
  ctx.fillStyle = INK;
  ctx.lineWidth = BRUSH;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  hasInk = false;
  showingSample = false;
}

function drawSample() {
  resetPad();
  ctx.save();
  ctx.translate((PAD - 120 * 1.4) / 2, (PAD - 140 * 1.4) / 2);
  ctx.scale(1.4, 1.4);
  ctx.lineWidth = BRUSH / 1.4;
  ctx.stroke(new Path2D(SAMPLE));
  ctx.restore();
  hasInk = true;
  showingSample = true;
}

function padPoint(e) {
  // offsetX/Y stay correct although the paper lies at an angle.
  return { x: (e.offsetX / pad.clientWidth) * PAD, y: (e.offsetY / pad.clientHeight) * PAD };
}

let stroke = null; // last point of the stroke being drawn
let liveTimer = 0;

pad.addEventListener("pointerdown", (e) => {
  if (e.button !== 0 && e.pointerType === "mouse") return;
  e.preventDefault();
  try {
    pad.setPointerCapture(e.pointerId); // keep the stroke when the pointer leaves the pad
  } catch {
    // Not fatal: the stroke just ends at the edge.
  }
  if (showingSample) resetPad();
  stroke = padPoint(e);
  // A dot, so a single tap leaves ink too.
  ctx.beginPath();
  ctx.arc(stroke.x, stroke.y, BRUSH / 2, 0, Math.PI * 2);
  ctx.fill();
  hasInk = true;
  scheduleLive();
});

pad.addEventListener("pointermove", (e) => {
  if (!stroke) return;
  e.preventDefault();
  const events = e.getCoalescedEvents?.() ?? [];
  for (const ev of events.length ? events : [e]) {
    const p = padPoint(ev);
    ctx.beginPath();
    ctx.moveTo(stroke.x, stroke.y);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    stroke = p;
  }
  scheduleLive();
});

function endStroke() {
  if (!stroke) return;
  stroke = null;
  clearTimeout(liveTimer);
  liveTimer = 0;
  predict();
}
pad.addEventListener("pointerup", endStroke);
pad.addEventListener("pointercancel", endStroke);

/** While drawing: predict at most every 100 ms. */
function scheduleLive() {
  if (liveTimer) return;
  liveTimer = setTimeout(() => {
    liveTimer = 0;
    predict();
  }, LIVE_INTERVAL_MS);
}

document.getElementById("demo-clear").addEventListener("click", () => {
  resetPad();
  predict();
});

// ---------------------------------------------------------------- display

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function layer(content, size) {
  const figure = element("figure");
  figure.append(content, element("figcaption", "", String(size)));
  layersEl.append(figure);
}

/** The 28×28 picture the network sees, a dot per hidden neuron, then the ten digits. */
function buildLayers() {
  const seen = element("canvas");
  seen.width = 28;
  seen.height = 28;
  seenCtx = seen.getContext("2d");
  layersEl.replaceChildren();
  layer(seen, sizes[0]);

  dotColumns = sizes.slice(1, -1).map((n) => {
    const box = element("div", "dots");
    const dots = Array.from({ length: n }, () => element("span"));
    box.append(...dots);
    layer(box, n);
    return dots;
  });

  const row = element("div", "digits");
  digits = Array.from({ length: sizes[sizes.length - 1] }, (_, digit) => element("span", "", String(digit)));
  row.append(...digits);
  layersEl.append(row);
}

function show(pixels, layers) {
  const image = seenCtx.createImageData(28, 28);
  for (let i = 0; i < 784; i++) {
    image.data.set([255, 255, 255, 30 + 225 * (pixels ? pixels[i] : 0)], i * 4);
  }
  seenCtx.putImageData(image, 0, 0);

  dotColumns.forEach((dots, l) => {
    const values = layers ? layers[l] : null;
    // Hidden layers have no fixed range, so each is scaled to its own strongest neuron.
    const max = values ? Math.max(...values, 1e-6) : 1;
    dots.forEach((dot, i) => {
      dot.style.opacity = 0.16 + 0.84 * (values ? Math.max(0, values[i]) / max : 0);
    });
  });

  const output = layers ? layers[layers.length - 1] : null;
  const top = output ? output.indexOf(Math.max(...output)) : -1;
  digits.forEach((node, digit) => {
    const chance = output ? output[digit] : 0;
    node.style.scale = 1 + 1.5 * chance;
    node.classList.toggle("is-top", digit === top);
  });
  guessEl.textContent = output ? String(top) : "?";
}

// ------------------------------------------------------------- prediction

function predict() {
  if (!model) return;
  if (!hasInk) {
    show(null, null);
    return;
  }
  // The pad is transparent with dark ink, so the alpha channel is the ink.
  const rgba = ctx.getImageData(0, 0, PAD, PAD).data;
  const ink = new Float32Array(PAD * PAD);
  for (let i = 0; i < ink.length; i++) ink[i] = rgba[i * 4 + 3] / 255;

  const pixels = preprocess(ink, PAD, PAD);
  const all = model.predict(pixels);
  const layers = [];
  let offset = 0;
  for (const n of sizes.slice(1)) {
    layers.push(all.subarray(offset, offset + n));
    offset += n;
  }
  show(pixels, layers);
}

// ------------------------------------------------------------------ start

async function start() {
  drawSample();
  try {
    const [, response] = await Promise.all([init(), fetch(WEIGHTS)]);
    if (!response.ok) throw new Error(`${WEIGHTS}: HTTP ${response.status}`);
    model = Model.from_bytes(new Uint8Array(await response.arrayBuffer()));
    sizes = [...model.layer_sizes()];
    buildLayers();
    predict();
  } catch (error) {
    console.error(error);
    document.getElementById("demo-error").hidden = false;
  }
}

start();
