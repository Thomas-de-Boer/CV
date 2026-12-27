// Settles the page on a section when somebody stops scrolling between two.
// It waits a moment, then glides to the section that fills most of the screen.
// Sections taller than the screen settle on their nearest edge, and only when
// that edge is in view, so reading inside one never moves the page.

const WAIT = 950;      // ms of rest before it moves
const now = () => performance.now();

export function snapSections(sections, busy) {
  let timer = 0, frame = 0;
  let landed = -1;        // where the last glide ended
  let held = false;       // a finger or mouse button is down
  let byHand = false;     // the last scrolling was by wheel, touch or scrollbar
  let moved = false;      // scrolled since it last came to rest; a click alone never moves the page

  /** Where the page should rest, or null to leave it alone. */
  function restingPlace() {
    const y = scrollY, height = innerHeight, end = document.documentElement.scrollHeight - height;
    if (y <= 1 || y >= end - 2) return null; // the very end always stays reachable
    const boxes = sections.map((section, i) => {
      const r = section.getBoundingClientRect();
      const top = i ? r.top + y : 0; // the navigation belongs to the opening
      const bottom = r.bottom + y;
      return { top, bottom, seen: Math.min(bottom, y + height) - Math.max(top, y) };
    });
    const main = boxes.reduce((a, b) => (b.seen > a.seen ? b : a));
    if (main.top <= y && main.bottom >= y + height) return null; // only one section in view
    const fits = main.bottom - main.top <= height + 2;
    const target = Math.min(end, Math.max(0, fits || main.top > y ? main.top : main.bottom - height));
    return Math.abs(target - y) < 2 ? null : target;
  }

  function cancel() {
    clearTimeout(timer);
    cancelAnimationFrame(frame);
    frame = 0;
  }

  function wait() {
    clearTimeout(timer);
    if (!moved) return;
    timer = setTimeout(settle, WAIT);
  }

  function settle() {
    if (held || !byHand || document.hidden) return;
    if (busy() || !getSelection().isCollapsed || (visualViewport?.scale ?? 1) > 1.01) return;
    const target = restingPlace();
    if (target === null) { moved = false; return; }
    const from = scrollY, distance = target - from, start = now();
    const duration = 620 + Math.min(330, Math.abs(distance) * 0.7);
    const step = () => {
      const t = Math.min(1, (now() - start) / duration);
      const eased = t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2;
      scrollTo({ top: from + distance * eased, behavior: "instant" });
      frame = t < 1 ? requestAnimationFrame(step) : 0;
      if (!frame) landed = scrollY;
    };
    frame = requestAnimationFrame(step);
  }

  addEventListener("scroll", () => {
    if (frame) return;
    if (held) byHand = true; // the scrollbar
    moved = Math.abs(scrollY - landed) > 1; // the last step of a glide reports itself afterwards
    wait();
  }, { passive: true });
  const take = () => { cancel(); byHand = true; };
  addEventListener("wheel", () => { take(); wait(); }, { passive: true });
  addEventListener("touchstart", () => { take(); held = true; }, { passive: true });
  for (const type of ["touchend", "touchcancel"]) addEventListener(type, (e) => { held = e.touches.length > 0; wait(); }, { passive: true });
  addEventListener("pointerdown", (e) => { if (e.pointerType === "mouse") { cancel(); held = true; } }, { passive: true, capture: true });
  for (const type of ["pointerup", "pointercancel", "blur"]) addEventListener(type, () => { if (held) { held = false; wait(); } }, { passive: true, capture: true });
  // With the keyboard you decide yourself where the page stands.
  addEventListener("keydown", () => { cancel(); byHand = false; }, { capture: true });
}
