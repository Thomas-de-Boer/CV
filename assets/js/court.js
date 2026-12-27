// The badminton court of the "Other" section: a rally you can play.
// Click the shuttlecock to serve; your pointer is the racket. Where it lands,
// that service box and its words feel it. Uses the global gsap.
//
// The court is measured in metres: u runs along its length (0 = your back line,
// net at 6.7), v across it, z is the height. On phones the court stands upright
// and you play the lower half.

const LENGTH = 13.4, WIDTH = 6.1, NET = LENGTH / 2;
const REACH = 1.25;          // how close the racket has to be
const DRAG = 2.3;            // a shuttlecock leaves fast and then brakes hard
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const between = (a, b) => a + Math.random() * (b - a);

export function badminton(court, still) {
  const find = (selector) => court.querySelector(selector);
  const shuttle = find(".shuttle"), body = find(".shuttle svg"), shadow = find(".shuttle-shadow");
  const rackets = [find(".racket-you"), find(".racket-them")];
  const hint = find(".rally-hint"), count = find(".rally-count"), best = find(".rally-best");

  let w = 0, h = 0, upright = false, unit = 1;
  let side = 0;            // the half it lies in: 0 yours, 1 theirs
  let playing = false, shots = 0, frame = 0, last = 0, tidy = null;
  let flight = null;       // { from, to, start, time, peak, by }
  const spot = { u: 0, v: 0, z: 0 };
  const you = { u: 3, v: 3, vu: 0, vv: 0 }, them = { u: 10.4, v: 3 };
  const goal = { u: 3, v: 3, touch: false };
  let record = 0;
  try { record = Number(localStorage.getItem("cv-rally")) || 0; } catch { /* private mode */ }

  // ---------------------------------------------------------------- places

  function measure() {
    w = court.clientWidth; h = court.clientHeight;
    upright = h > w;
    unit = (upright ? h : w) / LENGTH;
  }
  const toScreen = (u, v) => (upright
    ? { x: (v / WIDTH) * w, y: (1 - u / LENGTH) * h }
    : { x: (u / LENGTH) * w, y: (v / WIDTH) * h });
  function toCourt(e) {
    const r = court.getBoundingClientRect();
    const x = (e.clientX - r.left - court.clientLeft) / w, y = (e.clientY - r.top - court.clientTop) / h;
    return upright ? { u: (1 - y) * LENGTH, v: x * WIDTH } : { u: x * LENGTH, v: y * WIDTH };
  }
  /** Where it lies when nobody plays: in the dark area at the net, beside a racket. */
  const restSpot = () => ({ u: side ? NET + 1 : NET - 1, v: upright ? 1.6 : 3.05 });

  // --------------------------------------------------------------- drawing

  function drawShuttle(angle) {
    const p = toScreen(spot.u, spot.v), size = shuttle.offsetWidth, tall = shuttle.offsetHeight;
    const lift = spot.z * unit * 0.42, grow = playing ? 0.66 + spot.z * 0.13 : 1;
    gsap.set(shuttle, { x: p.x - size / 2, y: p.y - tall / 2 - lift, scale: grow });
    if (angle !== undefined) gsap.set(body, { rotation: angle });
    gsap.set(shadow, { x: p.x - shadow.offsetWidth / 2, y: p.y - shadow.offsetHeight / 2, scale: 0.55 + spot.z * 0.07, opacity: spot.z > 0.05 ? 0.34 : 0 });
  }
  function drawRacket(i, u, v) {
    const p = toScreen(u, v), node = rackets[i];
    const wide = node.clientWidth;
    gsap.set(node, { x: p.x - wide / 2, y: p.y - wide * 0.63 }); // the middle of the head
  }
  /** The angle at which a racket is held: the handle points to its own back line. */
  const held = (i) => (upright ? (i ? 160 : -20) : (i ? -118 : 62));

  function layOut() {
    measure();
    Object.assign(spot, restSpot(), { z: 0 });
    drawShuttle(upright ? 62 : side ? -38 : 42);
    gsap.set([shuttle, ...rackets], { visibility: "visible" });
    gsap.set(rackets[0], { rotation: held(0) - 20 });
    gsap.set(rackets[1], { rotation: held(1) - 20 });
    you.u = goal.u = upright ? NET - 0.95 : 5.75; you.v = goal.v = upright ? 4.1 : 1.35;
    them.u = upright ? NET + 0.95 : 7.65; them.v = upright ? 2.6 : 4.8;
    drawRacket(0, you.u, you.v); drawRacket(1, them.u, them.v);
  }

  // ------------------------------------------------------------------ play

  function swing(i) {
    const back = i ? -1 : 1;
    gsap.killTweensOf(rackets[i], "rotation,scale");
    gsap.timeline()
      .fromTo(rackets[i], { rotation: held(i) - 58 * back, scale: 1.12 }, { rotation: held(i) + 42 * back, duration: 0.13, ease: "power3.out" })
      .to(rackets[i], { rotation: held(i), scale: 1, duration: 0.5, ease: "elastic.out(1, 0.55)" });
  }

  /** Sends the shuttlecock to the other half. `aim` is a wanted v, or nothing. */
  function hit(by, aim) {
    swing(by);
    shots++;
    count.textContent = shots;
    gsap.fromTo(count, { scale: 1.35 }, { scale: 1, duration: 0.4, ease: "back.out(2)" });
    const deep = between(1.5, 4.1);
    const time = Math.max(1.02, 1.85 - shots * 0.035) * (by ? 1 : 0.9);
    flight = {
      by, time, start: performance.now(),
      from: { u: spot.u, v: spot.v, z: Math.max(spot.z, 0.5) },
      to: { u: by ? deep : LENGTH - deep, v: clamp(aim ?? between(0.9, 5.2), 0.7, 5.4) },
      peak: between(2.5, 3.6),
    };
    // They miss now and then, more often as the rally gets longer; never at the start.
    if (!by) them.misses = Math.random() < clamp((shots - 7) * 0.022, 0, 0.3);
  }

  function along(f, t) {
    const ground = (1 - Math.exp(-DRAG * t)) / (1 - Math.exp(-DRAG));
    return {
      u: f.from.u + (f.to.u - f.from.u) * ground,
      v: f.from.v + (f.to.v - f.from.v) * ground,
      z: Math.max(0, f.from.z * (1 - t) + f.peak * 4 * t * (1 - t)),
    };
  }

  function tick(now) {
    frame = requestAnimationFrame(tick);
    const dt = clamp((now - last) / 1000, 0.001, 0.04);
    last = now;
    const t = clamp((now - flight.start) / 1000 / flight.time, 0, 1);
    const before = toScreen(spot.u, spot.v), lift = spot.z;
    Object.assign(spot, along(flight, t));
    const after = toScreen(spot.u, spot.v);
    // The cork leads, also up and down.
    const dx = after.x - before.x, dy = after.y - before.y - (spot.z - lift) * unit * 0.42;
    drawShuttle(Math.hypot(dx, dy) > 0.2 ? (Math.atan2(dy, dx) * 180) / Math.PI - 90 : undefined);

    // Your racket follows the pointer. By touch you steer sideways; the depth is taken care of.
    const catching = along(flight, 0.86);
    const wantU = goal.touch && flight.by ? catching.u : goal.u;
    const pull = 1 - Math.exp(-dt * (goal.touch ? 13 : 30));
    const u = you.u + (clamp(wantU, 0.3, NET - 0.35) - you.u) * pull, v = you.v + (goal.v - you.v) * pull;
    you.vu = (u - you.u) / dt; you.vv = you.vv * 0.7 + ((v - you.v) / dt) * 0.3;
    you.u = u; you.v = v;
    drawRacket(0, you.u, you.v);

    // Theirs runs to where it will come down, or just too late.
    const home = flight.by ? { u: 10.6, v: 3.05 } : { u: catching.u, v: catching.v + (them.misses ? (catching.v > 3 ? -2 : 2) : 0) };
    const run = 1 - Math.exp(-dt * (flight.by ? 2.2 : 5.5));
    them.u += (home.u - them.u) * run; them.v += (home.v - them.v) * run;
    drawRacket(1, them.u, them.v);

    const falling = t > 0.5 && spot.z < 2.3;
    if (flight.by && falling && spot.u < NET && Math.hypot(you.u - spot.u, you.v - spot.v) < REACH) {
      hit(0, Math.abs(you.vv) > 1.5 ? spot.v + clamp(you.vv * 0.28, -3.2, 3.2) : undefined);
    } else if (!flight.by && t > 0.84 && !them.misses) hit(1);
    else if (t >= 1) land();
  }

  function serve() {
    tidy?.kill();
    measure();
    playing = true;
    shots = 0;
    court.classList.add("is-playing");
    hint.hidden = true;
    count.hidden = false;
    gsap.killTweensOf([shuttle, body, spot, count]);
    const by = side; // it is served from the half it lies in
    const from = by ? them : you;
    from.u = spot.u + (by ? 0.25 : -0.25); from.v = spot.v;
    spot.z = 0.9;
    hit(by);
    last = performance.now();
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(tick);
  }

  function stop() {
    cancelAnimationFrame(frame);
    playing = false;
    court.classList.remove("is-playing");
  }

  function land() {
    stop();
    side = spot.u > NET ? 1 : 0;
    spot.z = 0;
    drawShuttle();
    gsap.to(shuttle, { scale: 1, duration: 0.3, ease: "back.out(2)" });
    gsap.to(body, { rotation: "+=26", duration: 0.45, ease: "power2.out" });
    const p = toScreen(spot.u, spot.v);
    shake(p.x, p.y);
    record = Math.max(record, shots);
    try { localStorage.setItem("cv-rally", String(record)); } catch { /* private mode */ }
    best.hidden = false;
    best.querySelector("b").textContent = record;
    tidy = gsap.delayedCall(1.5, () => { // out of the way of the text, ready for the next serve
      const rest = restSpot(), lob = { t: 0 }, from = { ...spot };
      gsap.to(lob, {
        t: 1, duration: 0.8, ease: "power1.inOut",
        onUpdate() {
          if (playing) return;
          spot.u = from.u + (rest.u - from.u) * lob.t; spot.v = from.v + (rest.v - from.v) * lob.t; spot.z = 1.2 * 4 * lob.t * (1 - lob.t);
          drawShuttle();
        },
        onComplete() { if (!playing) glideRackets(); },
      });
    });
  }

  function glideRackets() {
    const old = [rackets[0], rackets[1]].map((node) => ({ x: gsap.getProperty(node, "x"), y: gsap.getProperty(node, "y"), rotation: gsap.getProperty(node, "rotation") }));
    layOut();
    rackets.forEach((node, i) => gsap.from(node, { ...old[i], duration: 0.6, ease: "power2.inOut" }));
  }

  /** The box where it lands lights up and its words are knocked away from the spot. */
  function shake(x, y) {
    const c = court.getBoundingClientRect(), px = c.left + court.clientLeft + x, py = c.top + court.clientTop + y;
    const box = [...court.querySelectorAll(".side li")].find((li) => {
      const r = li.getBoundingClientRect();
      return px >= r.left - 60 && px <= r.right + 60 && py >= r.top - 4 && py <= r.bottom + 4;
    });
    if (!box) return;
    gsap.fromTo(box, { backgroundColor: "#00a872" }, { backgroundColor: "#00a87200", duration: 1.3, ease: "power2.out", clearProps: "backgroundColor" });
    const title = box.querySelector("strong");
    if (!title.querySelector("i")) {
      title.replaceChildren(...title.textContent.split(/(\s+)/).map((part) => {
        if (!part.trim()) return part;
        const word = document.createElement("i");
        word.textContent = part;
        return word;
      }));
    }
    const parts = [...title.querySelectorAll("i"), title.nextElementSibling];
    gsap.killTweensOf(parts);
    const push = parts.map((node) => {
      const r = node.getBoundingClientRect(), dx = r.left + r.width / 2 - px, dy = r.top + r.height / 2 - py, d = Math.hypot(dx, dy) || 1;
      const force = 46 * Math.exp(-d / 190) + 9;
      return { x: (dx / d) * force, y: (dy / d) * force, rotation: clamp(dx / d, -1, 1) * force * 0.32 };
    });
    gsap.timeline({ onComplete() {
      gsap.set(parts, { clearProps: "transform" });
      if (title.querySelector("i")) title.textContent = title.textContent; // plain text again, in the current language
    } })
      .to(parts, { x: (i) => push[i].x, y: (i) => push[i].y, rotation: (i) => push[i].rotation, duration: 0.11, ease: "power2.out" })
      .to(parts, { x: 0, y: 0, rotation: 0, duration: 1.25, ease: "elastic.out(1.1, 0.32)", stagger: 0.02 });
  }

  // ----------------------------------------------------------------- input

  const steer = (e) => {
    const p = toCourt(e);
    goal.u = p.u; goal.v = clamp(p.v, 0.2, WIDTH - 0.2); goal.touch = e.pointerType !== "mouse";
  };
  court.addEventListener("pointermove", (e) => { if (playing) steer(e); });
  court.addEventListener("pointerdown", (e) => { if (playing) steer(e); });

  shuttle.addEventListener("click", (e) => {
    if (still) { side = 1 - side; layOut(); return; }
    if (!playing) {
      goal.touch = false; goal.u = 3.1; goal.v = 3.05;
      if (e.detail) steer(e);
      goal.touch = matchMedia("(pointer: coarse)").matches;
      serve();
      return;
    }
    // From the keyboard: swing when it comes down on your side.
    if (e.detail === 0 && flight.by && spot.u < NET && (performance.now() - flight.start) / 1000 / flight.time > 0.5 && spot.z < 2.7) {
      goal.u = you.u = spot.u; goal.v = you.v = spot.v;
      hit(0);
    }
  });

  layOut();
  let size = "";
  new ResizeObserver(() => {
    const now = `${court.clientWidth}x${court.clientHeight}`;
    if (now === size) return;
    size = now;
    if (playing) stop();
    tidy?.kill();
    layOut();
  }).observe(court);
  new IntersectionObserver(([entry]) => { // nobody is looking any more
    if (!entry.isIntersecting && playing) { stop(); layOut(); }
  }).observe(court);
}
