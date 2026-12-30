import {
  BufferAttribute, BufferGeometry, CanvasTexture, CapsuleGeometry, Color, DoubleSide, Float32BufferAttribute, Group, Mesh, MeshStandardMaterial,
  RepeatWrapping, SphereGeometry, SRGBColorSpace, TorusGeometry, Vector3
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

/* Everything on the 3D table is modelled here in code: the king, the cards and the surfaces. */

// ---------- The king ----------

const smooth = (a: number, b: number, k: number) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};
const ring = (x: number, y: number, z: number, radius: number, tube: number) => Math.hypot(Math.hypot(x, z) - radius, y) - tube;
const blob = (x: number, y: number, z: number, a: number, b: number) => {
  const k = Math.hypot(x / a, y / b, z / a);
  return (k * (k - 1)) / Math.max(1e-6, Math.hypot(x / (a * a), y / (b * b), z / (a * a)));
};

/** Three stacked swirls, melted together. Same shape as the king in the pictures (assets/king.webp). */
function bodyDistance(x: number, y0: number, z: number): number {
  const y = y0 - 0.05 * Math.sin(Math.atan2(z, x) + 0.6);
  const low = Math.min(ring(x, y + 0.62, z, 0.62, 0.33), blob(x, y + 0.62, z, 0.8, 0.32));
  const middle = Math.min(ring(x - 0.02, y + 0.12, z, 0.42, 0.29), blob(x - 0.02, y + 0.12, z, 0.6, 0.28));
  const top = Math.min(ring(x + 0.01, y - 0.33, z, 0.21, 0.235), blob(x, y - 0.33, z, 0.35, 0.22));
  return smooth(smooth(low, middle, 0.07), top, 0.07);
}

function mouthDistance(x: number, y: number, z: number): number {
  const across = Math.abs(x) / 0.27;
  const lip = y + 0.34 - (x * x * 1.7 - 0.05);
  const open = Math.max(Math.abs(x) - 0.27, Math.abs(lip) - (0.075 * (1 - across * across) + 0.008));
  return Math.max(open * 0.6, Math.abs(z + 0.87) - 0.3);
}

/** Turns the shape into triangles (surface nets): one point per cell that the surface crosses. */
function bodyGeometry(cells: number, color: Color): BufferGeometry {
  const low = [-1.05, -1.02, -1.05];
  const step = 2.1 / cells;
  const size = cells + 1;
  const at = (i: number, j: number, k: number) => i + size * (j + size * k);
  const distance = (x: number, y: number, z: number) => Math.max(bodyDistance(x, y, z), -mouthDistance(x, y, z));
  const field = new Float32Array(size ** 3);
  for (let k = 0; k < size; k++) for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    field[at(i, j, k)] = distance(low[0] + i * step, low[1] + j * step, low[2] + k * step);
  }
  const vertexOf = new Int32Array(size ** 3).fill(-1);
  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const index: number[] = [];
  const mouth = new Color("#3a0906");
  const e = 0.004;
  for (let k = 0; k < cells; k++) for (let j = 0; j < cells; j++) for (let i = 0; i < cells; i++) {
    let crossings = 0;
    const sum = [0, 0, 0];
    for (let axis = 0; axis < 3; axis++) for (let u = 0; u < 2; u++) for (let v = 0; v < 2; v++) {
      const from = [i, j, k];
      from[(axis + 1) % 3] += u;
      from[(axis + 2) % 3] += v;
      const to = [...from];
      to[axis] += 1;
      const a = field[at(from[0], from[1], from[2])];
      const b = field[at(to[0], to[1], to[2])];
      if (a < 0 === b < 0) continue;
      const share = a / (a - b);
      for (let n = 0; n < 3; n++) sum[n] += from[n] + (n === axis ? share : 0);
      crossings++;
    }
    if (crossings === 0) continue;
    const [x, y, z] = sum.map((value, n) => low[n] + (value / crossings) * step);
    vertexOf[at(i, j, k)] = positions.length / 3;
    positions.push(x, y, z);
    const normal = new Vector3(
      distance(x + e, y, z) - distance(x - e, y, z), distance(x, y + e, z) - distance(x, y - e, z), distance(x, y, z + e) - distance(x, y, z - e)
    ).normalize();
    normals.push(normal.x, normal.y, normal.z);
    const tone = mouthDistance(x, y, z) < 0.012 ? mouth : color;
    colors.push(tone.r, tone.g, tone.b);
  }
  for (let k = 1; k < cells; k++) for (let j = 1; j < cells; j++) for (let i = 1; i < cells; i++) {
    const inside = field[at(i, j, k)] < 0;
    for (let axis = 0; axis < 3; axis++) {
      const next = [i, j, k];
      next[axis] += 1;
      if (inside === field[at(next[0], next[1], next[2])] < 0) continue;
      const u = [0, 0, 0];
      const v = [0, 0, 0];
      u[(axis + 1) % 3] = 1;
      v[(axis + 2) % 3] = 1;
      const a = vertexOf[at(i, j, k)];
      const b = vertexOf[at(i - u[0], j - u[1], k - u[2])];
      const c = vertexOf[at(i - u[0] - v[0], j - u[1] - v[1], k - u[2] - v[2])];
      const d = vertexOf[at(i - v[0], j - v[1], k - v[2])];
      if (a < 0 || b < 0 || c < 0 || d < 0) continue;
      if (inside) index.push(a, b, c, a, c, d);
      else index.push(a, c, b, a, d, c);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new Float32BufferAttribute(normals, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  geometry.setIndex(index);
  return geometry;
}

function painted(geometry: BufferGeometry, color: string): BufferGeometry {
  const { r, g, b } = new Color(color);
  const count = geometry.getAttribute("position").count;
  geometry.setAttribute("color", new BufferAttribute(new Float32Array(Array.from({ length: count }, () => [r, g, b]).flat()), 3));
  geometry.deleteAttribute("uv");
  return geometry;
}

function eyesGeometry(): BufferGeometry {
  const parts: BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    parts.push(painted(new SphereGeometry(1, 20, 14).scale(0.125, 0.165, 0.09).translate(side * 0.175, 0.05, -0.615), "#f4f1ea"));
    parts.push(painted(new SphereGeometry(1, 16, 12).scale(0.074, 0.074, 0.046).translate(side * 0.165, 0.03, -0.69), "#0d0706"));
    parts.push(painted(new SphereGeometry(0.02, 8, 6).translate(side * 0.165 - 0.026, 0.062, -0.738), "#ffffff"));
    parts.push(painted(new CapsuleGeometry(0.03, 0.22, 4, 8).rotateZ(Math.PI / 2 + side * 0.24).translate(side * 0.185, 0.27, -0.63), "#2c0f06"));
  }
  return mergeGeometries(parts);
}

function crown(gold: MeshStandardMaterial, ruby: MeshStandardMaterial): Group {
  const POINTS = 7;
  const STEPS = POINTS * 10;
  const wall: number[] = [];
  const index: number[] = [];
  for (let i = 0; i <= STEPS; i++) {
    const angle = (i / STEPS) * Math.PI * 2;
    const spike = Math.abs(((i / STEPS) * POINTS) % 1 - 0.5) * 2;
    const top = 0.09 + 0.25 * spike ** 1.15;
    for (const y of [-0.02, top]) wall.push(Math.cos(angle) * (0.29 + y * 0.16), y, Math.sin(angle) * (0.29 + y * 0.16));
    if (i < STEPS) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  const band = new BufferGeometry();
  band.setAttribute("position", new Float32BufferAttribute(wall, 3));
  band.setIndex(index);
  band.computeVertexNormals();
  const metal: BufferGeometry[] = [new TorusGeometry(0.292, 0.042, 10, 40).rotateX(Math.PI / 2), new TorusGeometry(0.31, 0.018, 8, 40).rotateX(Math.PI / 2).translate(0, 0.09, 0)];
  const gems: BufferGeometry[] = [];
  for (let i = 0; i < POINTS; i++) {
    const angle = (i / POINTS) * Math.PI * 2;
    metal.push(new SphereGeometry(0.046, 12, 10).translate(Math.cos(angle) * 0.345, 0.365, Math.sin(angle) * 0.345));
    const between = angle + Math.PI / POINTS;
    gems.push(new SphereGeometry(0.04, 10, 8).translate(Math.cos(between) * 0.318, 0.05, Math.sin(between) * 0.318));
  }
  const group = new Group();
  const wallGold = gold.clone();
  wallGold.side = DoubleSide;
  group.add(new Mesh(band, wallGold), new Mesh(mergeGeometries(metal), gold), new Mesh(mergeGeometries(gems), ruby));
  group.position.set(0.03, 0.565, 0);
  group.rotation.set(-0.12, 0, -0.16);
  return group;
}

export type Figure = { root: Group; eyes: Mesh };

const FACES = ["#8a4a1f", "#e0a92e", "#5fae45", "#d4568a", "#d9783a", "#7a57c9", "#2f9fb0", "#b8463a", "#5870d6", "#8b9099"];
let shared: { king: BufferGeometry; eyes: BufferGeometry } | null = null;
const pawns = new Map<number, BufferGeometry>();

function figure(body: BufferGeometry, eyes: BufferGeometry, material: MeshStandardMaterial): Figure {
  const root = new Group();
  const inner = new Group();
  // The shape looks away from the camera and stands on -0.95.
  inner.rotation.y = Math.PI;
  inner.position.y = 0.95;
  const eyeMesh = new Mesh(eyes, material);
  inner.add(new Mesh(body, material), eyeMesh);
  root.add(inner);
  return { root, eyes: eyeMesh };
}

export function kingFigure(gold: MeshStandardMaterial): Figure {
  shared ??= { king: bodyGeometry(64, new Color("#5e2c10")), eyes: eyesGeometry() };
  const result = figure(shared.king, shared.eyes, new MeshStandardMaterial({ vertexColors: true, roughness: 0.32, envMapIntensity: 1.1 }));
  const tongue = new Mesh(new SphereGeometry(1, 16, 10).scale(0.14, 0.05, 0.12).translate(0, -0.44, -0.79), new MeshStandardMaterial({ color: "#d3554b", roughness: 0.4 }));
  result.root.children[0].add(tongue, crown(gold, new MeshStandardMaterial({ color: "#d3122b", roughness: 0.12, emissive: "#5c0410" })));
  return result;
}

/** A player's own little figure, in the colour of their picture elsewhere in the game. */
export function pawnFigure(face: number): Figure {
  shared ??= { king: bodyGeometry(64, new Color("#5e2c10")), eyes: eyesGeometry() };
  let body = pawns.get(face);
  if (!body) pawns.set(face, body = bodyGeometry(34, new Color(FACES[face % FACES.length])));
  return figure(body, shared.eyes, new MeshStandardMaterial({ vertexColors: true, roughness: 0.35 }));
}

// ---------- Cards ----------

/** A card lying in the XY plane, 1 wide and 1.4 high, slightly bent. Group 0 is the face, group 1 the back and the edge. */
export function cardGeometry(bend: number, thickness: number): BufferGeometry {
  const RADIUS = 0.075;
  const xs = [0, 0.15, 0.4, 0.7, 1].map((share) => -0.5 + RADIUS * (1 - Math.cos((share * Math.PI) / 2)));
  for (let i = 1; i < 8; i++) xs.push(-0.5 + RADIUS + ((1 - RADIUS * 2) * i) / 8);
  xs.push(...xs.slice(0, 5).map((x) => -x).reverse());
  const half = (x: number) => {
    const into = Math.max(0, Math.abs(x) - (0.5 - RADIUS));
    return 0.7 - RADIUS + Math.sqrt(Math.max(0, RADIUS * RADIUS - into * into));
  };
  const positions: number[] = [];
  const uvs: number[] = [];
  const index: number[] = [];
  const count = xs.length;
  const add = (x: number, y: number, z: number, u: number, v: number) => { positions.push(x, y, z); uvs.push(u, v); return positions.length / 3 - 1; };
  const lift = (x: number) => bend * 4 * x * x;
  const front = xs.map((x) => [add(x, -half(x), lift(x) + thickness, x + 0.5, 0.5 - half(x) / 1.4), add(x, half(x), lift(x) + thickness, x + 0.5, 0.5 + half(x) / 1.4)]);
  for (let i = 0; i < count - 1; i++) index.push(front[i][0], front[i + 1][0], front[i + 1][1], front[i][0], front[i + 1][1], front[i][1]);
  const faceEnd = index.length;
  const back = xs.map((x) => [add(x, -half(x), lift(x), 0.5 - x, 0.5 - half(x) / 1.4), add(x, half(x), lift(x), 0.5 - x, 0.5 + half(x) / 1.4)]);
  for (let i = 0; i < count - 1; i++) index.push(back[i][0], back[i + 1][1], back[i + 1][0], back[i][0], back[i][1], back[i + 1][1]);
  const outline = [...xs.map((x) => [x, -half(x)]), ...[...xs].reverse().map((x) => [x, half(x)])];
  outline.forEach(([x, y], i) => {
    const [nx, ny] = outline[(i + 1) % outline.length];
    const a = add(x, y, lift(x), 0.012, 0.5);
    const b = add(nx, ny, lift(nx), 0.012, 0.5);
    const c = add(nx, ny, lift(nx) + thickness, 0.012, 0.5);
    const d = add(x, y, lift(x) + thickness, 0.012, 0.5);
    index.push(a, b, c, a, c, d);
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new Float32BufferAttribute(uvs, 2));
  geometry.setIndex(index);
  geometry.addGroup(0, faceEnd, 0);
  geometry.addGroup(faceEnd, index.length - faceEnd, 1);
  geometry.computeVertexNormals();
  return geometry;
}

function draw(width: number, height: number, paint: (pen: CanvasRenderingContext2D) => void): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  paint(canvas.getContext("2d")!);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

export const CARD_FONT = "\"Alegreya Sans\", system-ui, sans-serif";

export function faceTexture(rank: string, suit: string, red: boolean, icon: string | null): CanvasTexture {
  return draw(256, 358, (pen) => {
    const paper = pen.createLinearGradient(0, 0, 256, 358);
    paper.addColorStop(0, icon ? "#ffe9b0" : "#fffdf6");
    paper.addColorStop(1, icon ? "#f0b94a" : "#ece4d2");
    pen.fillStyle = paper;
    pen.fillRect(0, 0, 256, 358);
    pen.strokeStyle = icon ? "#8a5a12" : "#c9b27a";
    pen.lineWidth = 5;
    pen.beginPath();
    pen.roundRect(9, 9, 238, 340, 16);
    pen.stroke();
    pen.fillStyle = red ? "#c00f26" : "#14131a";
    pen.textBaseline = "alphabetic";
    pen.font = `900 ${rank.length > 1 ? 158 : 184}px ${CARD_FONT}`;
    pen.letterSpacing = rank.length > 1 ? "-12px" : "0px";
    pen.fillText(rank, 18, 146);
    pen.letterSpacing = "0px";
    pen.font = "170px system-ui, sans-serif";
    pen.textAlign = "right";
    pen.fillText(suit, 244, 332);
    if (icon) {
      pen.translate(20, 232);
      pen.scale(4, 4);
      pen.strokeStyle = "#5b3505";
      pen.lineWidth = 2.6;
      pen.lineCap = pen.lineJoin = "round";
      pen.stroke(new Path2D(icon));
    }
  });
}

export function backTexture(): CanvasTexture {
  return draw(256, 358, (pen) => {
    pen.fillStyle = "#e9c877";
    pen.fillRect(0, 0, 256, 358);
    const cloth = pen.createRadialGradient(128, 179, 10, 128, 179, 210);
    cloth.addColorStop(0, "#a01c36");
    cloth.addColorStop(1, "#4a0a1c");
    pen.fillStyle = cloth;
    pen.beginPath();
    pen.roundRect(13, 13, 230, 332, 14);
    pen.fill();
    pen.strokeStyle = "#e9c877";
    pen.lineWidth = 3;
    for (const inset of [24, 32]) { pen.beginPath(); pen.roundRect(inset, inset, 256 - inset * 2, 358 - inset * 2, 10); pen.stroke(); }
    pen.translate(128, 179);
    for (let i = 0; i < 8; i++) { pen.rotate(Math.PI / 4); pen.beginPath(); pen.moveTo(0, -112); pen.lineTo(17, -44); pen.lineTo(0, -28); pen.lineTo(-17, -44); pen.closePath(); pen.stroke(); }
    pen.beginPath();
    pen.arc(0, 0, 52, 0, Math.PI * 2);
    pen.fillStyle = "#e9c877";
    pen.fill();
    pen.fillStyle = "#5c0c21";
    pen.fill(new Path2D("M-30 24H30V14H-30ZM-32 8-37-20-15-4 0-32 15-4 37-20 32 8Z"));
  });
}

// ---------- Surfaces ----------

/** Fine random grain over a base colour. */
function grain(pen: CanvasRenderingContext2D, size: number, amount: number) {
  const image = pen.getImageData(0, 0, size, size);
  for (let i = 0; i < image.data.length; i += 4) {
    const shift = (Math.random() - 0.5) * amount;
    for (let n = 0; n < 3; n++) image.data[i + n] += shift;
  }
  pen.putImageData(image, 0, 0);
}

const repeating = (texture: CanvasTexture) => { texture.wrapS = texture.wrapT = RepeatWrapping; return texture; };

export const feltTexture = () => repeating(draw(256, 256, (pen) => {
  pen.fillStyle = "#123f55";
  pen.fillRect(0, 0, 256, 256);
  grain(pen, 256, 34);
}));

export const woodTexture = () => repeating(draw(512, 512, (pen) => {
  pen.fillStyle = "#55290f";
  pen.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 170; i++) {
    const y = Math.random() * 512;
    pen.strokeStyle = `rgba(${Math.random() > 0.35 ? "30,10,3" : "190,110,60"},${0.08 + Math.random() * 0.24})`;
    pen.lineWidth = 0.8 + Math.random() * 3;
    pen.beginPath();
    pen.moveTo(-10, y);
    pen.bezierCurveTo(150, y + Math.random() * 22 - 11, 340, y + Math.random() * 22 - 11, 522, y);
    pen.stroke();
  }
  grain(pen, 512, 16);
}));

export const stoneTexture = () => repeating(draw(512, 512, (pen) => {
  pen.fillStyle = "#0b0c12";
  pen.fillRect(0, 0, 512, 512);
  for (let row = 0; row < 4; row++) for (let column = -1; column < 3; column++) {
    const x = column * 200 + (row % 2) * 100;
    for (const shift of [0, 512]) {
      const light = 38 + ((row * 7 + ((column + 3) % 3) * 13) % 5) * 5;
      pen.fillStyle = `rgb(${light + 6},${light + 2},${light + 8})`;
      pen.beginPath();
      pen.roundRect(x + 4 + (column < 0 ? shift : 0), row * 128 + 4, 192, 120, 12);
      pen.fill();
    }
  }
  grain(pen, 512, 20);
}));

/** The gold ornament inlaid around the pile. */
export const inlayTexture = () => draw(512, 512, (pen) => {
  pen.translate(256, 256);
  pen.strokeStyle = "#f0c464";
  pen.fillStyle = "#f0c464";
  for (const [radius, width] of [[246, 6], [228, 2.5], [166, 4], [156, 1.5]]) { pen.lineWidth = width; pen.beginPath(); pen.arc(0, 0, radius, 0, Math.PI * 2); pen.stroke(); }
  for (let i = 0; i < 24; i++) {
    pen.save();
    pen.rotate((i * Math.PI) / 12);
    if (i % 6 === 0) { pen.font = "56px system-ui"; pen.textAlign = "center"; pen.textBaseline = "middle"; pen.fillText("♠♥♣♦"[i / 6] + "\uFE0E", 0, -197); }
    else { pen.beginPath(); pen.moveTo(0, -220); pen.lineTo(9, -197); pen.lineTo(0, -174); pen.lineTo(-9, -197); pen.closePath(); pen.lineWidth = 3; if (i % 2) pen.stroke(); else pen.fill(); }
    pen.restore();
  }
});

export const glowTexture = () => draw(64, 64, (pen) => {
  const light = pen.createRadialGradient(32, 32, 0, 32, 32, 32);
  light.addColorStop(0, "rgba(255,255,255,1)");
  light.addColorStop(0.25, "rgba(255,210,120,.75)");
  light.addColorStop(0.6, "rgba(255,120,30,.2)");
  light.addColorStop(1, "rgba(255,80,0,0)");
  pen.fillStyle = light;
  pen.fillRect(0, 0, 64, 64);
});
