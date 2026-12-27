// The 3D chessboard of the projects section: one ivory piece per project.
// The pieces come from assets/models/chess.glb (see LICENSE.txt there); the
// board is built here. Uses the global gsap.
import * as THREE from "../vendor/three.module.min.js";
import { RoomEnvironment } from "../vendor/RoomEnvironment.js";
import { Path } from "./path.js";

const ROOM = 0x10211c; // --room in main.css
const MODELS = new URL("../models/", import.meta.url);

// Where the projects stand. Square (0,0) is a1; the camera looks from white's side.
const PLACES = [["queen", 3, 3], ["rook", 5, 1], ["knight", 2, 5], ["bishop", 5, 4], ["king", 6, 2], ["pawn", 4, 0]];
// The other side, only there to make it a position.
const EXTRAS = [["pawn", 4, 6], ["pawn", 6, 6], ["rook", 3, 7], ["king", 5, 7], ["bishop", 7, 5], ["pawn", 7, 6]];

/** The shapes in chess.glb by name. Only reads what that one file uses. */
async function loadShapes() {
  const response = await fetch(new URL("chess.glb", MODELS));
  if (!response.ok) throw new Error(`chess.glb: HTTP ${response.status}`);
  const buffer = await response.arrayBuffer();
  const jsonLength = new DataView(buffer).getUint32(12, true);
  const gltf = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 20, jsonLength)));
  const start = 28 + jsonLength;
  const attribute = (index) => {
    const { bufferView, componentType, count, type, normalized } = gltf.accessors[index];
    const { byteOffset, byteStride } = gltf.bufferViews[bufferView];
    const Type = { 5120: Int8Array, 5123: Uint16Array, 5126: Float32Array }[componentType];
    const size = { SCALAR: 1, VEC2: 2, VEC3: 3 }[type];
    const step = byteStride ? byteStride / Type.BYTES_PER_ELEMENT : size;
    const array = new Type(buffer, start + byteOffset, count * step);
    if (step === size) return new THREE.BufferAttribute(array, size, normalized);
    return new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(array, step), size, 0, normalized);
  };
  return Object.fromEntries(gltf.meshes.map(({ name, primitives: [{ attributes, indices }] }) => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", attribute(attributes.POSITION));
    geometry.setAttribute("normal", attribute(attributes.NORMAL));
    geometry.setAttribute("uv", attribute(attributes.TEXCOORD_0));
    geometry.setIndex(attribute(indices));
    geometry.computeBoundingBox();
    return [name, geometry];
  }));
}

async function loadTexture(name, color) {
  const texture = await new THREE.TextureLoader().loadAsync(new URL(name, MODELS).href);
  texture.flipY = false; // as glTF expects
  if (color) texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/** A square slab with rounded, bevelled edges, its top at y = 0. */
function slab(size, height, round, bevel) {
  const h = size / 2 - bevel, r = round, s = new THREE.Shape();
  s.moveTo(-h + r, -h); s.lineTo(h - r, -h); s.quadraticCurveTo(h, -h, h, -h + r);
  s.lineTo(h, h - r); s.quadraticCurveTo(h, h, h - r, h); s.lineTo(-h + r, h);
  s.quadraticCurveTo(-h, h, -h, h - r); s.lineTo(-h, -h + r); s.quadraticCurveTo(-h, -h, -h + r, -h);
  const geometry = new THREE.ExtrudeGeometry(s, { depth: height - 2 * bevel, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 5, curveSegments: 8 });
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(0, -height + bevel, 0);
  return geometry;
}

export async function createBoard(canvas, count, { onPick, still }) {
  const [shapes, marble, normals] = await Promise.all([loadShapes(), loadTexture("chess-marble.webp", true), loadTexture("chess-normal.webp", false)]);

  const gl = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  let sharpness = Math.min(devicePixelRatio, 2);
  gl.setPixelRatio(sharpness);
  gl.shadowMap.enabled = true;
  gl.shadowMap.type = THREE.PCFSoftShadowMap;
  gl.shadowMap.autoUpdate = false; // only when a piece moves
  gl.toneMapping = THREE.ACESFilmicToneMapping;
  gl.toneMappingExposure = 1.12;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(ROOM);
  scene.fog = new THREE.Fog(ROOM, 15, 30);
  scene.environment = new THREE.PMREMGenerator(gl).fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.3;

  const stone = { map: marble, normalMap: normals, normalScale: new THREE.Vector2(0.9, 0.9), clearcoatRoughness: 0.22 };
  const ivory = new THREE.MeshPhysicalMaterial({ ...stone, color: 0xf0dfb8, roughness: 0.42, clearcoat: 0.45 });
  const red = new THREE.MeshPhysicalMaterial({ ...stone, color: 0x9c1a12, roughness: 0.36, clearcoat: 0.6 });
  const light = new THREE.MeshStandardMaterial({ color: 0xd6c6a0, roughness: 0.78 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x23483b, roughness: 0.74 });

  const at = (x, z) => [x - 3.5, 0, 3.5 - z];
  const tile = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  for (const which of [0, 1]) {
    const tiles = new THREE.InstancedMesh(tile, which ? light : dark, 32);
    let n = 0;
    for (let x = 0; x < 8; x++) for (let z = 0; z < 8; z++) if ((x + z) % 2 === which) {
      tiles.setMatrixAt(n++, new THREE.Matrix4().makeTranslation(...at(x, z)));
    }
    tiles.receiveShadow = true;
    scene.add(tiles);
  }
  const inlay = new THREE.Mesh(slab(8.16, 0.1, 0.02, 0.01), light);
  inlay.position.y = -0.004;
  const frame = new THREE.Mesh(slab(9.5, 0.5, 0.16, 0.07), new THREE.MeshPhysicalMaterial({ color: 0x45200f, roughness: 0.5, clearcoat: 0.35, clearcoatRoughness: 0.35 }));
  frame.position.y = -0.008;
  const table = new THREE.Mesh(new THREE.CircleGeometry(40, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x1b352d, roughness: 1 }));
  table.position.y = -0.508;
  for (const mesh of [inlay, frame, table]) { mesh.receiveShadow = true; scene.add(mesh); }
  frame.castShadow = true;

  function place([kind, x, z], material) {
    const piece = new THREE.Mesh(shapes[kind], material);
    piece.castShadow = piece.receiveShadow = true;
    piece.position.set(...at(x, z));
    const turn = { knight: 0.75, king: 0.35, bishop: 0.5 }[kind] ?? 0;
    piece.rotation.y = material === red ? Math.PI + turn : turn;
    scene.add(piece);
    return piece;
  }
  const projects = Array.from({ length: count }, (_, i) => {
    const piece = place(PLACES[i % PLACES.length], ivory);
    piece.userData = { index: i, turn: piece.rotation.y, tall: shapes[PLACES[i % PLACES.length][0]].boundingBox.max.y };
    return piece;
  });
  EXTRAS.forEach((extra) => place(extra, red));

  // A warm lamp above the table, and a cool light from behind for the outlines.
  const lamp = new THREE.SpotLight(0xffdfae, 420, 40, 0.5, 0.9, 2);
  lamp.position.set(-4.5, 11, 4.5);
  lamp.castShadow = true;
  lamp.shadow.mapSize.set(2048, 2048);
  lamp.shadow.radius = 7;
  lamp.shadow.camera.near = 5; lamp.shadow.camera.far = 22;
  lamp.shadow.bias = -0.0003; lamp.shadow.normalBias = 0.025;
  const outline = new THREE.SpotLight(0xa9dccb, 170, 40, 0.6, 1, 2);
  outline.position.set(5, 5.5, -11);
  scene.add(lamp, lamp.target, outline, outline.target);

  // ---------------------------------------------------------------- camera

  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 80);
  const eye = new Path(3), look = new Path(3);
  const drift = { x: 0, y: 0 }, wanted = { x: 0, y: 0 };
  const seconds = () => performance.now() / 1000;
  let narrow = false, chosen = -1, dirty = true;

  /** Where the camera stands for the whole board, or close to one piece. */
  function view(index) {
    if (index < 0) return narrow ? { eye: [-3.2, 8.6, 15.4], look: [0, 0.7, 0] } : { eye: [-3.9, 6.2, 12.9], look: [0.35, 0.25, 0] };
    const { position: p, userData: { tall } } = projects[index];
    const side = PLACES[index % PLACES.length][0] === "king" ? 1.7 : -1.5; // past the rook in front of it
    return { eye: [p.x + side, tall * 0.5 + 1.2, p.z + (narrow ? 5.6 : 4.6)], look: [p.x, tall * 0.48, p.z] };
  }
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    narrow = innerWidth <= 760;
    gl.setSize(w, h, false);
    camera.aspect = w / h;
    // On wide screens the subject sits right of the text.
    if (narrow) camera.clearViewOffset(); else camera.setViewOffset(w, h, -w * 0.19, h * 0.015, w, h);
    camera.updateProjectionMatrix();
    dirty = true;
  }
  function settle() {
    const v = view(chosen);
    eye.jump(v.eye); look.jump(v.look);
    dirty = true;
  }
  /** Travels to a view, always from the current place and speed, so a change of mind bends the curve. */
  function travel(v, duration, bow) {
    if (still) { settle(); return; }
    const now = seconds();
    eye.go(now, v.eye, duration, bow);
    look.go(now, v.look, duration * 0.9);
  }

  // ---------------------------------------------------------------- pieces

  const moved = () => { dirty = true; gl.shadowMap.needsUpdate = true; };
  let hovered = -1;

  /** Lift, a part of a turn, and gently down again. */
  function present(piece) {
    gsap.killTweensOf([piece.position, piece.rotation]);
    gsap.timeline({ onUpdate: moved })
      .to(piece.position, { y: 0.42, duration: 1.05, ease: "sine.inOut" }, 0.15)
      .to(piece.rotation, { y: piece.userData.turn - 0.7, duration: 2.1, ease: "sine.inOut" }, 0.3)
      .to(piece.rotation, { z: 0.045, duration: 1, ease: "sine.inOut", yoyo: true, repeat: 1 }, 0.15)
      .to(piece.position, { y: 0, duration: 0.95, ease: "power2.inOut" }, 1.4);
  }
  function putBack(piece, duration = 0.9) {
    gsap.killTweensOf([piece.position, piece.rotation]);
    gsap.to(piece.position, { y: 0, duration, ease: "power2.inOut", onUpdate: moved });
    gsap.to(piece.rotation, { y: piece.userData.turn, z: 0, duration: duration * 1.3, ease: "sine.inOut", onUpdate: moved });
  }
  /** Pointing at a piece (or at its name) lifts it a little. */
  function hover(index) {
    if (index === hovered || still) return;
    if (hovered >= 0 && hovered !== chosen) putBack(projects[hovered], 0.5);
    hovered = index;
    if (index >= 0 && index !== chosen) {
      gsap.killTweensOf(projects[index].position);
      gsap.to(projects[index].position, { y: 0.16, duration: 0.45, ease: "power2.out", onUpdate: moved });
    }
  }

  function show(index) {
    if (chosen >= 0 && !still) putBack(projects[chosen]);
    const closeUp = chosen >= 0 && index >= 0;
    chosen = index;
    entered = true;
    // Between two pieces the camera first rises and steps back, then lands.
    travel(view(index), index < 0 ? 2.2 : 2.5, closeUp ? [0, 1.1, 1.5] : [-0.7, 0.35, 0.5]);
    if (index >= 0 && !still) present(projects[index]);
  }

  // --------------------------------------------------------------- pointer

  const ray = new THREE.Raycaster(), point = new THREE.Vector2();
  function pieceAt(e) {
    const r = canvas.getBoundingClientRect();
    point.set(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2);
    ray.setFromCamera(point, camera);
    return ray.intersectObjects(projects, false)[0]?.object.userData.index ?? -1;
  }
  canvas.addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse") return;
    const index = pieceAt(e);
    canvas.classList.toggle("over", index >= 0);
    hover(index);
    if (still) return;
    wanted.x = e.clientX / innerWidth - 0.5; wanted.y = e.clientY / innerHeight - 0.5;
  });
  canvas.addEventListener("pointerleave", () => hover(-1));
  canvas.addEventListener("click", (e) => { const i = pieceAt(e); if (i >= 0 && i !== chosen) onPick(i); });

  // ----------------------------------------------------------------- frames

  let entered = still;
  resize();
  settle();
  if (!still) eye.jump([3.5, 12.5, 11]); // the opening move starts high above the table
  // Everything is compiled and uploaded before the first frame, so nothing hitches later.
  gl.initTexture(marble); gl.initTexture(normals);
  await gl.compileAsync(scene, camera);

  new ResizeObserver(() => { const was = narrow; resize(); if (was !== narrow && entered) settle(); }).observe(canvas);

  let visible = false, last = 0, slow = 0;
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    dirty = true;
    if (!entered && entry.intersectionRatio > 0.45) { // now somebody is looking
      entered = true;
      travel(view(-1), 3.4);
    }
  }, { threshold: [0, 0.5] }).observe(canvas);

  gl.shadowMap.needsUpdate = true;
  gl.setAnimationLoop(() => {
    const now = seconds(), dt = Math.min(0.1, now - last);
    last = now;
    if (!visible) return;
    const ease = 1 - Math.exp(-dt * 3.2); // the same speed on 60 and 144 Hz screens
    drift.x += (wanted.x - drift.x) * ease; drift.y += (wanted.y - drift.y) * ease;
    const travelling = eye.moving(now) || look.moving(now);
    const drifting = Math.abs(wanted.x - drift.x) + Math.abs(wanted.y - drift.y) > 0.0008;
    if (!dirty && !travelling && !drifting) return; // no work while nothing changes
    // A device that can't keep up gets a slightly less sharp picture instead of a jerky one.
    if (travelling && dt < 0.1) {
      slow = dt > 0.024 ? slow + 1 : Math.max(0, slow - 1);
      if (slow > 12 && sharpness > 1) { slow = 0; sharpness = Math.max(1, sharpness - 0.5); gl.setPixelRatio(sharpness); resize(); }
    }
    dirty = false;
    const e = eye.at(now), l = look.at(now), reach = chosen < 0 ? 1.4 : 0.6;
    camera.position.set(e[0] + drift.x * reach, e[1] - drift.y * reach * 0.6, e[2]);
    camera.lookAt(l[0], l[1], l[2]);
    gl.render(scene, camera);
  });

  return { show, hover };
}
