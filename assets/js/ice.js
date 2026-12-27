// The opening: an air hockey table with big letters that the puck bounces off.
// Used on the CV page (the name) and on the 404 page.

const RED = "#ff4b33", BLUE = "#1f6bff";
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

function fit(canvas, w, h) {
  const dpr = Math.min(devicePixelRatio || 1, 2);
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return ctx;
}

function disc(ctx, x, y, r, color, inner) {
  ctx.fillStyle = "#15152e26";
  ctx.beginPath(); ctx.arc(x + r * 0.16, y + r * 0.22, r, 0, 7); ctx.fill();
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
  ctx.fillStyle = inner;
  ctx.beginPath(); ctx.arc(x, y, r * 0.52, 0, 7); ctx.fill();
}

/** Moves the puck out of the mallet and gives it the mallet's speed. */
function strike(puck, mallet, dt) {
  const dx = puck.x - mallet.x, dy = puck.y - mallet.y;
  const reach = puck.r + mallet.r, d = Math.hypot(dx, dy) || 0.01;
  if (d >= reach) return;
  const nx = dx / d, ny = dy / d;
  puck.x = mallet.x + nx * reach;
  puck.y = mallet.y + ny * reach;
  const mvx = (mallet.x - mallet.px) / dt, mvy = (mallet.y - mallet.py) / dt;
  const push = (mvx - puck.vx) * nx + (mvy - puck.vy) * ny;
  if (push > 0) { puck.vx += nx * push * 1.5; puck.vy += ny * push * 1.5; }
  else { puck.vx += nx * 60; puck.vy += ny * 60; }
}

function limit(puck, max) {
  const v = Math.hypot(puck.vx, puck.vy);
  if (v > max) { puck.vx *= max / v; puck.vy *= max / v; }
}

/** Runs `step(dt)` every frame, only while the element is on screen. */
function loop(target, step) {
  let last = 0, frame = 0;
  const tick = (now) => {
    const dt = clamp((now - last) / 1000, 0.001, 0.033);
    last = now;
    step(dt);
    frame = requestAnimationFrame(tick);
  };
  new IntersectionObserver(([entry]) => {
    cancelAnimationFrame(frame);
    if (entry.isIntersecting) { last = performance.now(); frame = requestAnimationFrame(tick); }
  }).observe(target);
}

/** `box` holds an h1 with one span per line, and a canvas. `still`: don't launch the puck. */
export function iceTable(box, still) {
  const canvas = box.querySelector("canvas");
  const letters = [];
  for (const word of box.querySelectorAll("h1 span")) {
    const parts = [...word.textContent].map((c) => {
      const node = document.createElement("i");
      node.textContent = c === " " ? "\u00a0" : c;
      return node;
    });
    word.replaceChildren(...parts);
    letters.push(...parts.filter((p) => p.textContent.trim()).map((node) => ({ node, x: 0, y: 0, vx: 0, vy: 0, r: 0, vr: 0 })));
  }
  let ctx, w, h, corner;
  const puck = { x: 0, y: 0, vx: 0, vy: 0, r: 22 };
  const mallet = { x: 0, y: 0, px: 0, py: 0, r: 38, on: false };
  const goal = { x: 0, y: 0 };

  function measure() {
    w = canvas.clientWidth; h = canvas.clientHeight;
    ctx = fit(canvas, w, h);
    corner = parseFloat(getComputedStyle(box).borderTopLeftRadius) - 10;
    puck.r = clamp(w * 0.019, 13, 26); mallet.r = puck.r * 1.75;
    const measureCtx = document.createElement("canvas").getContext("2d");
    const size = parseFloat(getComputedStyle(box.querySelector("h1")).fontSize);
    measureCtx.font = `900 ${size}px Gabarito`;
    const origin = canvas.getBoundingClientRect();
    for (const l of letters) {
      l.node.style.transform = "";
      const r = l.node.getBoundingClientRect(), m = measureCtx.measureText(l.node.textContent);
      // The ink of the glyph, not its line box: baseline sits at a fixed share of the box.
      const f = measureCtx.measureText("x");
      const base = r.top + r.height / 2 + (f.fontBoundingBoxAscent - f.fontBoundingBoxDescent) / 2;
      l.left = r.left - origin.left; l.right = r.right - origin.left;
      l.top = base - m.actualBoundingBoxAscent - origin.top;
      l.bottom = base + m.actualBoundingBoxDescent - origin.top;
    }
  }
  measure();
  puck.x = w * 0.12; puck.y = h * 0.8;
  mallet.x = mallet.px = goal.x = w * 0.06 + mallet.r; mallet.y = mallet.py = goal.y = h * 0.6;
  if (!still) { puck.vx = w * 0.62; puck.vy = -h * 0.95; }
  addEventListener("resize", () => { measure(); puck.x = clamp(puck.x, puck.r, w - puck.r); puck.y = clamp(puck.y, puck.r, h - puck.r); });

  const move = (e) => {
    const r = canvas.getBoundingClientRect();
    goal.x = clamp(e.clientX - r.left, mallet.r, w - mallet.r);
    goal.y = clamp(e.clientY - r.top, mallet.r, h - mallet.r);
    if (!mallet.on) { mallet.on = true; mallet.x = mallet.px = goal.x; mallet.y = mallet.py = goal.y; }
  };
  box.addEventListener("pointermove", move);
  box.addEventListener("pointerdown", move);

  loop(box, (dt) => {
    mallet.px = mallet.x; mallet.py = mallet.y;
    mallet.x += (goal.x - mallet.x) * Math.min(1, dt * 32);
    mallet.y += (goal.y - mallet.y) * Math.min(1, dt * 32);
    strike(puck, mallet, dt);
    limit(puck, 1700);

    const steps = Math.ceil((Math.hypot(puck.vx, puck.vy) * dt) / (puck.r * 0.5)) || 1;
    for (let s = 0; s < steps; s++) {
      puck.x += (puck.vx * dt) / steps; puck.y += (puck.vy * dt) / steps;
      if (puck.x < puck.r) { puck.x = puck.r; puck.vx = Math.abs(puck.vx) * 0.9; }
      if (puck.x > w - puck.r) { puck.x = w - puck.r; puck.vx = -Math.abs(puck.vx) * 0.9; }
      if (puck.y < puck.r) { puck.y = puck.r; puck.vy = Math.abs(puck.vy) * 0.9; }
      if (puck.y > h - puck.r) { puck.y = h - puck.r; puck.vy = -Math.abs(puck.vy) * 0.9; }
      // Rounded corners of the table.
      const cx = clamp(puck.x, corner, w - corner), cy = clamp(puck.y, corner, h - corner);
      const ox = puck.x - cx, oy = puck.y - cy, od = Math.hypot(ox, oy);
      if (ox && oy && od > corner - puck.r) {
        const nx = ox / od, ny = oy / od, out = puck.vx * nx + puck.vy * ny;
        puck.x = cx + nx * (corner - puck.r); puck.y = cy + ny * (corner - puck.r);
        if (out > 0) { puck.vx -= 1.9 * out * nx; puck.vy -= 1.9 * out * ny; }
      }
      for (const l of letters) {
        const nearX = clamp(puck.x, l.left + l.x, l.right + l.x), nearY = clamp(puck.y, l.top + l.y, l.bottom + l.y);
        let dx = puck.x - nearX, dy = puck.y - nearY, d = Math.hypot(dx, dy);
        if (d >= puck.r) continue;
        if (d < 0.01) { // centre inside the letter: leave through the closest side
          const sides = [[puck.x - l.left - l.x, -1, 0], [l.right + l.x - puck.x, 1, 0], [puck.y - l.top - l.y, 0, -1], [l.bottom + l.y - puck.y, 0, 1]];
          const [depth, sx, sy] = sides.sort((a, b) => a[0] - b[0])[0];
          dx = sx; dy = sy; d = 1;
          puck.x += sx * (depth + puck.r); puck.y += sy * (depth + puck.r);
        } else { puck.x += (dx / d) * (puck.r - d); puck.y += (dy / d) * (puck.r - d); }
        const nx = dx / d, ny = dy / d, into = puck.vx * nx + puck.vy * ny;
        if (into < 0) {
          puck.vx -= 1.88 * into * nx; puck.vy -= 1.88 * into * ny;
          l.vx += nx * into * 0.5; l.vy += ny * into * 0.5;
          l.vr += clamp((puck.x - (l.left + l.right) / 2) * ny * into * 0.012, -260, 260);
        }
      }
    }
    const drag = Math.exp(-dt * 0.42);
    puck.vx *= drag; puck.vy *= drag;

    for (const l of letters) { // every letter springs back to its place
      l.vx += (-l.x * 190 - l.vx * 9) * dt; l.vy += (-l.y * 190 - l.vy * 9) * dt; l.vr += (-l.r * 170 - l.vr * 8) * dt;
      l.x += l.vx * dt; l.y += l.vy * dt; l.r += l.vr * dt;
      l.node.style.transform = Math.abs(l.x) + Math.abs(l.y) + Math.abs(l.r) > 0.05 ? `translate(${l.x}px,${l.y}px) rotate(${l.r}deg)` : "";
    }
    ctx.clearRect(0, 0, w, h);
    disc(ctx, puck.x, puck.y, puck.r, RED, "#ff7d6b");
    disc(ctx, mallet.x, mallet.y, mallet.r, BLUE, "#7fabff");
  });
}
