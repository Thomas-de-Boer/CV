// The network in 3D: a wall of 28×28 pixels, two layers of neurons and the ten
// digits. What it knows about the network (strongest connections, tooltip) it
// shares with the flat view in visualizer.js, which is used without WebGL.

import * as THREE from "../../assets/vendor/three.module.min.js";
import { Path } from "../../assets/js/path.js";
import { NetworkBase, HOVER_CONNECTIONS } from "./visualizer.js";
import { t } from "./i18n.js";

const BLUE = new THREE.Color("#1f6bff"); // --blue: the background
const OFF = new THREE.Color("#1550cf");
const WHITE = new THREE.Color("#ffffff"); // pushes a neuron on
const CORAL = new THREE.Color("#ff9d8e"); // holds it back
const YELLOW = new THREE.Color("#ffc800"); // the answer

const REVEAL_S = 2.3;
const CELL = 0.158;
const LAYER_X = [-4.5, -1.35, 1.3, 3.9];
const MAX_LINKS = 400;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth = (v) => { const s = clamp(v, 0, 1); return s * s * (3 - 2 * s); };
const seconds = () => performance.now() / 1000;

export class Network3D extends NetworkBase {
  constructor(canvas, tooltip, labels, model) {
    super(tooltip, model);
    this.canvas = canvas;
    this.labelBox = labels;
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.gl.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.scene = new THREE.Scene();
    this.scene.background = BLUE;
    const sun = new THREE.DirectionalLight(0xffffff, 1.5);
    sun.position.set(-5, 7, 8);
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x6f9cff, 2.1), sun);
    this.camera = new THREE.PerspectiveCamera(26, 1, 0.1, 100);
    this.pose = new Path(4); // where it looks (x), closeness, extra turn, extra tilt
    this.pose.jump([0, 1, 0, 0]);
    this.turn = { yaw: 0, tilt: 0, vy: 0 }; // by the visitor
    this.reveal = 1;
    this.started = null;
    this.stage = 0;
    this.frame = 0;
    this.last = 0;
    this.visible = true;

    this.build();
    this.listen();
    new ResizeObserver(() => this.resize()).observe(canvas.parentElement);
    new IntersectionObserver(([entry]) => { this.visible = entry.isIntersecting; this.requestDraw(); }).observe(canvas);
    this.resize();
    document.fonts.load("900 100px Gabarito").finally(() => this.paintDigits());
  }

  // ------------------------------------------------------------- building

  /** The centre of every neuron; layer 0 is the wall of pixels. */
  placeLayers() {
    const { sizes } = this.model, last = sizes.length - 1;
    this.positions = sizes.map((n, k) => {
      const x = last === 3 ? LAYER_X[k] : LAYER_X[0] + ((LAYER_X[3] - LAYER_X[0]) * k) / last;
      const rows = k === 0 ? 28 : k === last ? 5 : Math.min(8, Math.ceil(Math.sqrt(n * 2)));
      const columns = Math.ceil(n / rows);
      const gap = k === 0 ? CELL : k === last ? 1.02 : 0.62;
      return Array.from({ length: n }, (_, i) => {
        // The pixels and digits read left to right, like the drawing itself.
        const byRow = k === 0 || k === last;
        const row = byRow ? Math.floor(i / columns) : i % rows, column = byRow ? i % columns : Math.floor(i / rows);
        return new THREE.Vector3(x, ((rows - 1) / 2 - row) * gap, (column - (columns - 1) / 2) * gap * (k === last ? 1.25 : 1));
      });
    });
  }

  build() {
    this.world?.removeFromParent();
    this.world?.traverse((node) => { node.geometry?.dispose(); node.material?.map?.dispose(); node.material?.dispose(); });
    this.world = new THREE.Group();
    this.scene.add(this.world);
    this.placeLayers();
    const { sizes } = this.model, last = sizes.length - 1;
    const make = (geometry, material, count) => {
      const mesh = new THREE.InstancedMesh(geometry, material, count);
      mesh.setColorAt(0, WHITE); // creates the colours
      mesh.frustumCulled = false;
      this.world.add(mesh);
      return mesh;
    };
    this.wall = make(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial(), sizes[0]);
    this.neurons = sizes.slice(1, -1).map((n) => make(new THREE.SphereGeometry(1, 28, 20), new THREE.MeshLambertMaterial(), n));
    this.links = make(new THREE.CylinderGeometry(1, 1, 1, 6, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.5), new THREE.MeshBasicMaterial(), MAX_LINKS);
    this.sparks = make(new THREE.SphereGeometry(1, 12, 8), new THREE.MeshBasicMaterial(), MAX_LINKS);
    this.digits = this.positions[last].map(() => {
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false }));
      this.world.add(sprite);
      return sprite;
    });
    this.paintDigits();

    // Every connection between the neurons, and the strongest ones from the pixels, very faint.
    const points = [];
    for (let k = 1; k <= last; k++) {
      this.positions[k].forEach((to, j) => {
        const from = k === 1 ? this.contributions(0, j, 5).map((c) => c.source) : this.positions[k - 1].keys();
        for (const i of from) points.push(this.positions[k - 1][i], to);
      });
    }
    this.web = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(points), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.13, depthWrite: false }));
    this.world.add(this.web);

    this.labels = sizes.map(() => document.createElement("span"));
    this.labelBox.replaceChildren(...this.labels);
    this.writeLabels();
  }

  paintDigits() {
    this.digits.forEach((sprite, d) => {
      const c = document.createElement("canvas");
      c.width = c.height = 256;
      const x = c.getContext("2d");
      x.font = "900 236px Gabarito, system-ui, sans-serif";
      x.textAlign = "center";
      x.fillStyle = "#fff";
      const m = x.measureText(String(d));
      x.fillText(String(d), 128, 128 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
      sprite.material.map?.dispose();
      sprite.material.map = new THREE.CanvasTexture(c);
      sprite.material.map.colorSpace = THREE.SRGBColorSpace;
      sprite.material.needsUpdate = true;
    });
    this.requestDraw();
  }

  writeLabels() {
    const last = this.labels.length - 1;
    this.labels.forEach((label, k) => {
      const short = this.narrow ? "Short" : "";
      label.textContent = k === 0 ? t(`netInput${short}`) : k === last ? t("netAnswer") : t(`netHidden${short}`, { k });
    });
  }

  resize() {
    const box = this.canvas.parentElement;
    this.w = box.clientWidth; this.h = box.clientHeight;
    if (!this.w || !this.h) return;
    this.narrow = this.w < 560;
    this.gl.setSize(this.w, this.h, false);
    this.camera.aspect = this.w / this.h;
    this.camera.updateProjectionMatrix();
    this.writeLabels();
    this.requestDraw();
  }

  // ---------------------------------------------------------------- state

  setModel(model) {
    this.model = model;
    this.hover = null;
    this.input = this.layers = null;
    this.connections = [];
    this.build();
    this.refreshTooltip();
    this.requestDraw();
  }

  relabel() {
    this.writeLabels();
    this.refreshTooltip();
    this.requestDraw();
  }

  show(input, layers, animate) {
    super.show(input, layers);
    if (animate && !this.reducedMotion) {
      this.started = seconds();
      this.reveal = 0;
      this.stage = 1;
      this.pose.go(this.started, [-0.5, 1, 0.16, 0.03], 0.9);
    }
    this.requestDraw();
  }

  clear() {
    super.clear();
    this.reveal = 1;
    this.goHome();
    this.requestDraw();
  }

  goHome() {
    this.started = null;
    if (this.stage) this.pose.go(seconds(), [0, 1, 0, 0], 1.7);
    this.stage = 0;
  }

  // -------------------------------------------------------------- pointer

  listen() {
    const { canvas } = this;
    let drag = null;
    canvas.addEventListener("pointerdown", (e) => {
      if (e.button) return;
      drag = { x: e.clientX, y: e.clientY, far: 0 };
      this.point(e);
    });
    canvas.addEventListener("pointermove", (e) => {
      if (!drag) { this.point(e); return; }
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      drag.x = e.clientX; drag.y = e.clientY; drag.far += Math.abs(dx) + Math.abs(dy);
      if (drag.far < 5) return;
      if (!canvas.hasPointerCapture(e.pointerId)) canvas.setPointerCapture(e.pointerId);
      canvas.classList.add("is-turning");
      this.setHover(null);
      this.turn.vy = dx * 0.006;
      this.turn.yaw = clamp(this.turn.yaw + this.turn.vy, -0.75, 1.2);
      if (e.pointerType === "mouse") this.turn.tilt = clamp(this.turn.tilt + dy * 0.004, -0.35, 0.8);
      this.requestDraw();
    });
    const end = () => { drag = null; canvas.classList.remove("is-turning"); this.requestDraw(); };
    canvas.addEventListener("pointerup", end);
    canvas.addEventListener("pointercancel", end);
    canvas.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse" && !drag) this.setHover(null); });
    this.dragging = () => drag !== null;
  }

  point(e) {
    const r = this.canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    let best = null, nearest = e.pointerType === "mouse" ? 18 : 26;
    for (let k = 1; k < this.positions.length; k++) {
      for (let index = 0; index < this.positions[k].length; index++) {
        const p = this.anchor(k, index), d = Math.hypot(p.x - x, p.y - y);
        if (d < nearest) { nearest = d; best = { layer: k, index }; }
      }
    }
    this.canvas.classList.toggle("over", best !== null);
    this.setHover(best);
  }

  /** Where a neuron is on the screen, in pixels of the canvas. */
  anchor(layer, index) {
    const at = layer === this.positions.length - 1 ? this.digits[index].position : this.positions[layer][index];
    return this.project(at);
  }
  project(at) {
    const p = (this.scratch ??= new THREE.Vector3()).copy(at).project(this.camera);
    return { x: ((p.x + 1) / 2) * this.w, y: ((1 - p.y) / 2) * this.h };
  }

  // -------------------------------------------------------------- drawing

  requestDraw() {
    if (this.frame || !this.visible) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = 0;
      this.draw();
    });
  }

  draw() {
    const now = seconds(), dt = clamp(now - this.last, 0.001, 0.05);
    this.last = now;
    const steps = this.model.sizes.length - 1;
    if (this.started !== null) {
      const p = (now - this.started) / REVEAL_S;
      this.reveal = Math.min(1, p);
      if (this.stage === 1 && p > 0.28) { // follow the signals to the answer
        this.stage = 2;
        this.pose.go(now, [0.35, 1, -0.24, 0.05], 1.7);
      }
      if (p > 1.15) this.goHome();
    }
    if (!this.dragging() && Math.abs(this.turn.vy) > 0.0004) {
      this.turn.vy *= Math.exp(-dt * 5);
      this.turn.yaw = clamp(this.turn.yaw + this.turn.vy, -0.75, 1.2);
    }

    this.placeCamera(now);
    const at = this.reveal * (steps + 0.35); // which transition the signals are in
    this.drawWall();
    this.drawNeurons(at);
    this.drawDigits(at);
    this.drawLinks(at);
    this.gl.render(this.scene, this.camera);
    this.placeLabels();
    if (this.hover) this.placeTooltip();

    if (this.started !== null || this.pose.moving(now) || (!this.dragging() && Math.abs(this.turn.vy) > 0.0004)) this.requestDraw();
  }

  placeCamera(now) {
    const [along, near, turn, tilt] = this.pose.at(now);
    const x = along - 0.55; // the wall is nearest, so it needs the most room
    const yaw = (this.narrow ? -0.78 : -0.66) + turn - this.turn.yaw;
    const pitch = 0.16 + tilt + this.turn.tilt;
    const half = Math.tan((this.camera.fov * Math.PI) / 360);
    // Far enough to fit the whole network, whatever the shape of the canvas.
    const distance = Math.max((this.narrow ? 5.3 : 5.15) / (half * this.camera.aspect), 3.5 / half) * near;
    this.camera.position.set(x + Math.sin(yaw) * Math.cos(pitch) * distance, Math.sin(pitch) * distance - 0.3, Math.cos(yaw) * Math.cos(pitch) * distance);
    this.camera.lookAt(x, -0.3, 0);
    this.camera.updateMatrixWorld();
  }

  set(mesh, i, position, scale, color) {
    const m = (this.matrix ??= new THREE.Matrix4());
    if (typeof scale === "number") m.makeScale(scale, scale, scale); else m.makeScale(...scale);
    m.setPosition(position);
    mesh.setMatrixAt(i, m);
    mesh.setColorAt(i, color);
  }
  changed(mesh) {
    mesh.instanceMatrix.needsUpdate = true;
    mesh.instanceColor.needsUpdate = true;
  }

  drawWall() {
    const color = new THREE.Color();
    this.positions[0].forEach((p, i) => {
      const ink = this.input ? this.input[i] : 0;
      this.set(this.wall, i, p, [0.05 + 0.3 * ink, CELL * 0.9, CELL * 0.9], color.copy(OFF).lerp(WHITE, ink));
    });
    this.changed(this.wall);
  }

  drawNeurons(at) {
    const color = new THREE.Color();
    this.neurons.forEach((mesh, l) => {
      const values = this.layers?.[l];
      // Brightness is relative to the busiest neuron of the layer.
      const max = values ? Math.max(0.5, ...values) : 1;
      const lit = smooth((at - l - 0.75) / 0.35);
      this.positions[l + 1].forEach((p, i) => {
        const level = values ? clamp(values[i] / max, 0, 1) * lit : 0;
        const hovered = this.hover?.layer === l + 1 && this.hover.index === i;
        const pop = values ? Math.sin(Math.PI * clamp((at - l - 0.75) / 0.6, 0, 1)) * level * 0.05 : 0;
        this.set(mesh, i, p, 0.15 + 0.07 * level + pop + (hovered ? 0.05 : 0), color.copy(OFF).lerp(WHITE, hovered ? Math.max(level, 0.55) : level));
      });
      this.changed(mesh);
    });
  }

  drawDigits(at) {
    const last = this.positions.length - 1, values = this.layers?.[last - 1];
    const best = values ? values.indexOf(Math.max(...values)) : -1;
    const lit = smooth((at - last + 0.2) / 0.5);
    this.digits.forEach((sprite, d) => {
      const chance = values ? values[d] * lit : 0, winner = d === best && lit > 0;
      const hovered = this.hover?.layer === last && this.hover.index === d;
      sprite.position.copy(this.positions[last][d]);
      if (winner) sprite.position.lerp(this.answerSpot ??= new THREE.Vector3(4.5, 0, 1.6), 0.55 * chance); // the answer steps forward
      sprite.scale.setScalar(0.74 + (winner ? 2.1 : 0.8) * chance + (hovered ? 0.12 : 0));
      sprite.material.color.copy(WHITE).lerp(YELLOW, winner ? lit : 0);
      sprite.material.opacity = Math.min(1, 0.5 + chance * 2 + (hovered ? 0.4 : 0) + (winner ? lit * 0.5 : 0)) * (best >= 0 && !winner && !hovered ? 1 - 0.45 * lit * values[best] : 1);
      sprite.renderOrder = winner ? 2 : 1;
    });
  }

  drawLinks(at) {
    let n = 0, s = 0;
    const color = new THREE.Color(), tip = new THREE.Vector3(), m = new THREE.Object3D();
    const link = (c, travelled, brightness, width) => {
      if (n >= MAX_LINKS || travelled <= 0) return;
      const last = c.t + 1 === this.positions.length - 1;
      const from = this.positions[c.t][c.source], to = last ? this.digits[c.target].position : this.positions[c.t + 1][c.target];
      tip.lerpVectors(from, to, travelled * (last ? 0.96 : 1));
      m.position.copy(from);
      m.scale.set(width, width, Math.max(1e-4, from.distanceTo(tip)));
      m.lookAt(to);
      m.updateMatrix();
      this.links.setMatrixAt(n, m.matrix);
      this.links.setColorAt(n++, color.copy(BLUE).lerp(c.value >= 0 ? WHITE : CORAL, brightness));
      if (travelled < 1) this.set(this.sparks, s++, tip, 0.045 + 0.035 * (c.strength ?? 1), c.value >= 0 ? YELLOW : CORAL);
    };
    for (const list of this.connections) {
      for (const c of list) {
        if (this.hover) continue; // only what this one neuron listens to
        link(c, smooth((at - c.t) / 0.95), (c.t ? 0.35 : 0.22) + 0.55 * c.strength, 0.008 + 0.016 * c.strength);
      }
    }
    if (this.hover) {
      const tr = this.hover.layer - 1, list = this.contributions(tr, this.hover.index, HOVER_CONNECTIONS * 2);
      const strongest = Math.max(1e-6, ...list.map((c) => c.size));
      for (const c of list) link({ t: tr, source: c.source, target: this.hover.index, value: c.value }, 1, 0.5 + 0.5 * (c.size / strongest), 0.012 + 0.022 * (c.size / strongest));
    }
    this.links.count = n;
    this.sparks.count = s;
    this.changed(this.links);
    this.changed(this.sparks);
  }

  placeLabels() {
    const bottom = new THREE.Vector3();
    this.labels.forEach((label, k) => {
      const ys = this.positions[k].map((p) => p.y);
      bottom.set(this.positions[k][0].x, Math.min(...ys) - (k === 0 ? 0.42 : 0.62), 0);
      const p = this.project(bottom);
      label.style.transform = `translate(-50%, 0) translate(${p.x.toFixed(1)}px, ${Math.min(p.y, this.h - 26).toFixed(1)}px)`;
    });
  }
}
