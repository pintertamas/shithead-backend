import {
  AdditiveBlending, BoxGeometry, BufferAttribute, BufferGeometry, CatmullRomCurve3, Color, CylinderGeometry, ExtrudeGeometry,
  Group, HemisphereLight, InstancedMesh, MathUtils, Mesh, MeshBasicMaterial, MeshStandardMaterial, NeutralToneMapping, Object3D, PCFShadowMap, PerspectiveCamera,
  PlaneGeometry, PMREMGenerator, PointLight, Points, PointsMaterial, Raycaster, Scene, Shape, ShapeGeometry, SpotLight, Sprite, SpriteMaterial,
  Texture, TubeGeometry, Vector2, Vector3, WebGLRenderer
} from "three";
import type { Card } from "../../api/game";
import { prefersReducedMotion, type CardStage, type Point } from "../../lib/tableAnimations";
import { cardRank, isRedSuit, suitSymbol } from "../CardFace";
import { RULES } from "../round/cards";
import {
  backTexture, CARD_FONT, cardGeometry, faceTexture, feltTexture, glowTexture, inlayTexture, kingFigure, pawnFigure, stoneTexture, woodTexture, type Figure
} from "./models";

/*
 * The 3D table. The page still lays out every seat, card and button (RoundTable, table-arena.css); this scene reads where
 * they are and draws a model there, so what you see is always what you can tap. It draws a frame only while something moves.
 */

const FLAT = -Math.PI / 2;
const DISTANCE = 27;
const ELEVATION = MathUtils.degToRad(57);
/** Figures lean back a little, so their faces look up at the player. */
const LEAN = -0.32;
const EMBERS = 160;
const IDLE_MS = 2500;

type Seen = { mesh: Mesh; home: Vector3; size: number; turn: number; lift: number; flight?: Flight };
type Flight = { from: Vector3; start: number; duration: number; height: number; spin: number; flip: boolean };
type Loose = { mesh: Mesh; to: Vector3; size: number; flight: Flight; burn: boolean };
type Box = { left: number; top: number; width: number; height: number };

const ease = (t: number) => 1 - (1 - t) ** 3;
/** The same number for the same key, so a card keeps its angle on the pile. */
const jitter = (seed: number) => (Math.sin(seed * 127.1) * 43758.5453 % 1);

export class ArenaScene implements CardStage {
  private renderer: WebGLRenderer;
  private scene = new Scene();
  private camera = new PerspectiveCamera(30, 1, 1, 120);
  private ray = new Raycaster();
  private table = new Group();
  private cards = new Map<string, Seen>();
  private loose: Loose[] = [];
  private pawns = new Map<string, Figure & { face: number; hop: number }>();
  private king: Figure;
  private kingSize = 1;
  private kingLook = 0;
  private laughUntil = 0;
  private plate: Mesh;
  private inlay: Mesh;
  private candles: { flame: Sprite; light: PointLight }[] = [];
  private flash = new PointLight("#ff8a2a", 0, 22, 1.4);
  private embers: { points: Points; speed: Float32Array; life: Float32Array; next: number };
  private faces = new Map<string, MeshStandardMaterial>();
  private back: MeshStandardMaterial;
  private cardShape = cardGeometry(0.018, 0.012);
  private deckShape = cardGeometry(0, 0.012);
  private gold = new MeshStandardMaterial({ color: "#ffd257", metalness: 0.8, roughness: 0.3, envMapIntensity: 3.6, emissive: "#8f6a12", emissiveIntensity: 0.45 });
  private wood = new MeshStandardMaterial({ map: woodTexture(), roughness: 0.42 });
  private felt = new MeshStandardMaterial({ map: feltTexture(), roughness: 0.96 });
  private area: Box = { left: 0, top: 0, width: 1, height: 1 };
  private shape = "";
  private frame = 0;
  private awakeUntil = 0;
  private lastFrame = 0;
  private slowFrames = 0;
  private watcher: ResizeObserver;
  private still = prefersReducedMotion();
  private pileSize = 1;
  private pileAt = new Vector3();

  constructor(private host: HTMLElement, private board: HTMLElement) {
    this.renderer = new WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    this.renderer.toneMapping = NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
    this.renderer.domElement.addEventListener("webglcontextlost", this.lost);
    host.append(this.renderer.domElement);

    this.scene.background = new Color("#07070c");
    this.scene.environment = this.surroundings();
    this.scene.environmentIntensity = 0.55;
    this.scene.add(this.table, this.flash, new HemisphereLight("#8fa8ff", "#3a1c0c", 0.35));
    const key = new SpotLight("#fff1de", 1000, 70, 0.42, 1, 1.75);
    key.position.set(-7, 21, 9);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.near = 8;
    key.shadow.camera.far = 45;
    key.shadow.bias = -0.0008;
    key.shadow.normalBias = 0.03;
    key.shadow.radius = 4;
    const rim = new SpotLight("#6f8dff", 700, 60, 0.7, 1, 1.8);
    rim.position.set(9, 10, -14);
    this.scene.add(key, key.target, rim, rim.target);

    this.back = new MeshStandardMaterial({ map: backTexture(), roughness: 0.5 });
    this.king = kingFigure(this.gold);
    this.king.root.traverse(this.shadowed);
    this.scene.add(this.king.root);
    this.plate = new Mesh(new BufferGeometry(), new MeshBasicMaterial({ color: "#f4b43c", toneMapped: false }));
    this.plate.visible = false;
    this.inlay = new Mesh(new PlaneGeometry(1, 1).rotateX(FLAT), new MeshStandardMaterial({ map: inlayTexture(), transparent: true, metalness: 0.7, roughness: 0.35, emissive: "#7a4a08", emissiveIntensity: 0.5, depthWrite: false }));
    this.inlay.receiveShadow = true;
    this.scene.add(this.plate, this.inlay);

    const glow = glowTexture();
    for (let i = 0; i < 2; i++) {
      const flame = new Sprite(new SpriteMaterial({ map: glow, blending: AdditiveBlending, depthWrite: false }));
      const light = new PointLight("#ff9a3c", 26, 16, 1.7);
      this.candles.push({ flame, light });
      this.scene.add(flame, light);
    }
    this.embers = this.makeEmbers(glow);

    this.watcher = new ResizeObserver(() => this.sync());
    this.watcher.observe(host);
    const felt = board.querySelector(".rt-felt");
    if (felt) this.watcher.observe(felt);
    document.addEventListener("visibilitychange", this.shown);
    // The faces are drawn with the web font, so draw them again once it is here.
    document.fonts?.load(`900 40px ${CARD_FONT}`).then(() => {
      for (const material of this.faces.values()) { material.map?.dispose(); material.dispose(); }
      this.faces.clear();
      this.cards.forEach((seen, key) => { this.scene.remove(seen.mesh); this.cards.delete(key); });
      this.sync();
    }, () => undefined);
  }

  // ---------- Reading the page ----------

  /** Reads the page again. Called after every render of the table and when a size changes. */
  sync(pile = this.pile, pileCount = this.pileCount, deckCount = this.deckCount) {
    this.pile = pile;
    this.pileCount = pileCount;
    this.deckCount = deckCount;
    if (!this.measure()) return;
    const kept = new Set<string>();

    for (const element of Array.from(this.board.querySelectorAll<HTMLElement>(".rt-felt .rt-stack > *"))) {
      const stack = element.parentElement!;
      const owner = element.closest<HTMLElement>("[data-seat-id]")?.dataset.seatId ?? "own";
      const slot = Array.prototype.indexOf.call(stack.parentElement!.children, stack);
      const down = element.classList.contains("rt-back");
      const name = down ? "back" : element.dataset.card ?? "back";
      const key = `${owner}/${slot}/${name}`;
      kept.add(key);
      this.place(key, name, this.boxOf(element), down ? 0.02 : 0.06, 0, element.classList.contains("is-selected"));
    }

    const top = this.board.querySelector<HTMLElement>(".rt-pile-top");
    const under = this.board.querySelector<HTMLElement>(".rt-pile-under");
    const slot = this.board.querySelector<HTMLElement>(".rt-pile");
    if (slot) {
      const box = this.boxOf(top ?? slot);
      this.pileAt = this.onTable(box.left + box.width / 2, box.top + box.height / 2);
      this.pileSize = this.unitsAt(this.pileAt) * box.width;
      const middle = this.boxOf(slot);
      this.inlay.position.copy(this.onTable(middle.left + middle.width / 2, middle.top + middle.height / 2, 0.012));
      this.inlay.scale.setScalar(this.pileSize * 2.9);
    }
    this.inlay.visible = Boolean(slot);
    if (top) {
      const shownCards = pile.slice(-7);
      const split = top.parentElement!.classList.contains("is-split");
      shownCards.forEach((card, i) => {
        const place = pileCount - shownCards.length + i;
        const last = i === shownCards.length - 1;
        const key = `pile/${place}/${card.suit}|${card.value}|${card.rule}`;
        kept.add(key);
        this.place(key, `${card.suit}|${card.value}|${card.rule}`, this.boxOf(last || !under ? top : under), 0.03 + i * 0.03, split && last ? 0 : last ? -0.05 : jitter(place + 1) * 0.4, false);
      });
    }

    const deck = this.board.querySelector<HTMLElement>(".rt-back[data-fx=\"draw\"]");
    if (deck) {
      kept.add("deck");
      const seen = this.place("deck", "back", this.boxOf(deck), 0, 0, false);
      const layers = Math.min(30, Math.max(1, deckCount));
      seen.mesh.geometry = this.deckShape;
      // The back is the lower side of a card, so a pile of backs is turned over and stands on its faces.
      seen.home.y = layers * 0.022 * seen.size;
      seen.mesh.userData.layers = layers;
    }
    for (const [key, seen] of this.cards) if (!kept.has(key)) { this.scene.remove(seen.mesh); this.cards.delete(key); }
    this.seats();
    this.wake(IDLE_MS);
  }
  private pile: Card[] = [];
  private pileCount = 0;
  private deckCount = 0;

  private boxOf(element: Element): Box {
    const rect = element.getBoundingClientRect();
    return { left: rect.left - this.area.left, top: rect.top - this.area.top, width: rect.width, height: rect.height };
  }

  /** Points the camera so that the middle of the felt is the middle of the table. False while the page has no size. */
  private measure(): boolean {
    const host = this.host.getBoundingClientRect();
    const felt = this.board.querySelector(".rt-felt")?.getBoundingClientRect();
    if (!felt || host.width < 10 || felt.height < 10) return false;
    this.area = { left: host.left, top: host.top, width: host.width, height: host.height };
    const shape = [host.width, host.height, felt.left - host.left, felt.top - host.top, felt.width, felt.height].map(Math.round).join();
    if (shape === this.shape) return true;
    this.shape = shape;
    this.renderer.setSize(host.width, host.height);
    const { camera } = this;
    camera.aspect = host.width / host.height;
    camera.fov = 2 * MathUtils.radToDeg(Math.atan((5 * host.height) / (felt.height * DISTANCE)));
    camera.position.set(0, Math.sin(ELEVATION) * DISTANCE, Math.cos(ELEVATION) * DISTANCE);
    camera.lookAt(0, 0, 0);
    camera.setViewOffset(host.width, host.height, host.width / 2 - (felt.left - host.left + felt.width / 2), host.height / 2 - (felt.top - host.top + felt.height / 2), host.width, host.height);
    camera.updateMatrixWorld();
    const left = felt.left - host.left;
    const top = felt.top - host.top;
    const corner = this.onTable(left, top);
    const near = this.onTable(left + felt.width / 2, top + felt.height);
    this.buildTable(Math.abs(corner.x), corner.z, near.z + 0.75);
    return true;
  }

  /** The point of the table (or of a plane above it) that is drawn at this point of the page. */
  private onTable(x: number, y: number, height = 0): Vector3 {
    this.ray.setFromCamera(new Vector2((x / this.area.width) * 2 - 1, 1 - (y / this.area.height) * 2), this.camera);
    const { origin, direction } = this.ray.ray;
    return origin.clone().addScaledVector(direction, (height - origin.y) / direction.y);
  }

  /** How long one pixel is at this point. */
  private unitsAt(point: Vector3): number {
    const depth = point.clone().applyMatrix4(this.camera.matrixWorldInverse).z;
    return (-depth * 2 * Math.tan(MathUtils.degToRad(this.camera.fov / 2))) / this.area.height;
  }

  // ---------- Models ----------

  private shadowed = (object: Object3D) => { object.castShadow = object.receiveShadow = object instanceof Mesh; };

  private material(name: string): MeshStandardMaterial {
    let material = this.faces.get(name);
    if (!material) {
      const [suit, value, rule] = name.split("|");
      const map = faceTexture(cardRank(Number(value)), suitSymbol(suit), isRedSuit(suit), RULES[rule]?.icon ?? null);
      material = new MeshStandardMaterial({ map, color: "#c4ccd6", roughness: 0.6, emissive: "#ffffff", emissiveMap: map, emissiveIntensity: 0.34 });
      this.faces.set(name, material);
    }
    return material;
  }

  private cardMesh(name: string): Mesh {
    const mesh = new Mesh(this.cardShape, [name === "back" ? this.back : this.material(name), this.back]);
    this.shadowed(mesh);
    this.scene.add(mesh);
    return mesh;
  }

  private place(key: string, name: string, box: Box, height: number, turn: number, selected: boolean): Seen {
    let seen = this.cards.get(key);
    if (!seen) {
      seen = { mesh: this.cardMesh(name), home: new Vector3(), size: 1, turn: 0, lift: 0 };
      seen.mesh.userData.fresh = key.startsWith("pile/");
      this.cards.set(key, seen);
    }
    seen.home = this.onTable(box.left + box.width / 2, box.top + box.height / 2, height);
    seen.size = this.unitsAt(seen.home) * box.width;
    seen.turn = turn;
    seen.mesh.userData.selected = selected;
    return seen;
  }

  private seats() {
    const watcher = this.board.querySelector(".rt-watcher");
    this.king.root.visible = Boolean(watcher);
    if (watcher) {
      const box = this.boxOf(watcher);
      const at = this.onTable(box.left + box.width / 2, box.top + box.height * 0.74);
      this.king.root.position.copy(at);
      this.kingSize = this.unitsAt(at) * Math.min(box.height * 0.4, box.width * 0.46);
    }

    const seen = new Set<string>();
    let active: Box | null = null;
    for (const seat of Array.from(this.board.querySelectorAll<HTMLElement>(".rt-felt .rt-seat"))) {
      const button = seat.querySelector("button")!;
      if (seat.classList.contains("is-turn")) active = this.boxOf(button);
      const picture = seat.querySelector<HTMLElement>(".rt-avatar");
      if (!picture || picture.offsetWidth === 0) continue;
      const id = seat.dataset.seatId!;
      seen.add(id);
      let pawn = this.pawns.get(id);
      if (!pawn) {
        const face = Number(picture.dataset.face);
        pawn = { ...pawnFigure(face), face, hop: 0 };
        pawn.root.traverse(this.shadowed);
        this.scene.add(pawn.root);
        this.pawns.set(id, pawn);
      }
      const box = this.boxOf(picture);
      const at = this.onTable(box.left + box.width / 2, box.top + box.height * 0.86);
      pawn.root.position.copy(at);
      pawn.root.scale.setScalar(this.unitsAt(at) * box.width * 0.47);
      pawn.root.rotation.set(LEAN, -at.x * 0.05, 0);
      const turn = seat.classList.contains("is-turn");
      if (turn && !pawn.root.userData.turn) pawn.hop = performance.now();
      pawn.root.userData.turn = turn;
      pawn.root.visible = !seat.classList.contains("is-out");
    }
    for (const [id, pawn] of this.pawns) if (!seen.has(id)) { this.scene.remove(pawn.root); this.pawns.delete(id); }

    // The marker is the player's box itself: the same corners as the button on the page, laid on the table.
    this.plate.visible = Boolean(active);
    this.kingLook = active ? MathUtils.clamp((active.left + active.width / 2 - this.area.width / 2) / this.area.width, -0.5, 0.5) * 1.5 : 0;
    if (active) {
      const { left, top, width, height } = active;
      const outline = new Shape();
      roundedPath(outline, 0, 0, width / 2, height / 2, 12);
      const flat = new ShapeGeometry(outline, 6);
      const points = flat.getAttribute("position");
      for (let i = 0; i < points.count; i++) {
        const spot = this.onTable(left + width / 2 + points.getX(i), top + height / 2 - points.getY(i), 0.01);
        points.setXYZ(i, spot.x, spot.y, spot.z);
      }
      this.plate.geometry.dispose();
      this.plate.geometry = flat;
    }
  }

  private buildTable(half: number, far: number, near: number) {
    this.table.traverse((object) => { if (object instanceof Mesh) object.geometry.dispose(); });
    this.table.clear();
    const middle = (far + near) / 2;
    const deep = (near - far) / 2 + 0.35;
    const wide = half + 0.15;
    const radius = Math.min(3.4, wide * 0.6);
    const top = new Shape();
    roundedPath(top, 0, 0, wide, deep, radius);
    const felt = new Mesh(new ShapeGeometry(top, 24).rotateX(FLAT), this.felt);
    const uv = felt.geometry.getAttribute("uv");
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 3, uv.getY(i) / 3);
    felt.receiveShadow = true;

    const rail = new Shape();
    roundedPath(rail, 0, 0, wide + 0.95, deep + 0.95, radius + 0.95);
    const hole = new Shape();
    roundedPath(hole, 0, 0, wide, deep, radius);
    rail.holes.push(hole);
    const frame = new Mesh(new ExtrudeGeometry(rail, { depth: 0.55, bevelEnabled: true, bevelSize: 0.16, bevelThickness: 0.16, bevelSegments: 4, curveSegments: 24 }).rotateX(FLAT), this.wood);
    frame.position.y = -0.4;
    const railUv = frame.geometry.getAttribute("uv");
    for (let i = 0; i < railUv.count; i++) railUv.setXY(i, railUv.getX(i) / 5, railUv.getY(i) / 5);
    this.shadowed(frame);
    this.table.add(felt, frame);
    for (const [grow, thick, height] of [[0.02, 0.07, 0.1], [0.95, 0.05, 0.28]]) {
      const line = new Shape();
      roundedPath(line, 0, 0, wide + grow, deep + grow, radius + grow);
      const curve = new CatmullRomCurve3(line.getSpacedPoints(160).slice(0, -1).map((p) => new Vector3(p.x, height, -p.y)), true);
      this.table.add(new Mesh(new TubeGeometry(curve, 240, thick, 8, true), this.gold));
    }
    this.table.position.z = middle;

    const stone = stoneTexture();
    stone.repeat.set(9, 9);
    const floor = new Mesh(new PlaneGeometry(90, 90).rotateX(FLAT), new MeshStandardMaterial({ map: stone, roughness: 0.75 }));
    floor.position.set(0, -7, 0);
    this.table.add(floor);

    // Candles on the far rail, and the king's gold around his feet.
    const wax = new MeshStandardMaterial({ color: "#efe2c4", roughness: 0.6, emissive: "#a8541a", emissiveIntensity: 0.35 });
    // On a phone the header covers that rail: only the light stays.
    const room = this.area.width > 700;
    this.candles.forEach(({ flame, light }, i) => {
      const side = i ? 1 : -1;
      const x = side * Math.min(wide * 0.52, 7);
      flame.visible = room;
      for (const [dx, height] of room ? [[0, 0.9], [side * 0.42, 0.55]] : []) {
        const candle = new Mesh(new CylinderGeometry(0.15, 0.17, height, 14), wax);
        candle.position.set(x + dx, 0.3 + height / 2, -deep - 0.48);
        this.shadowed(candle);
        this.table.add(candle);
      }
      flame.position.set(x, 1.45, middle - deep - 0.48);
      flame.scale.set(1.5, 2, 1);
      light.position.set(x, 1.9, middle - deep + 0.2);
    });
    this.coins(far);
  }

  private hoard: InstancedMesh | null = null;
  private coins(far: number) {
    if (!this.hoard) {
      this.hoard = new InstancedMesh(new CylinderGeometry(0.17, 0.17, 0.045, 16), this.gold, 64);
      this.hoard.castShadow = this.hoard.receiveShadow = true;
      this.scene.add(this.hoard);
    }
    const watcher = this.board.querySelector(".rt-watcher");
    this.hoard.visible = Boolean(watcher);
    if (!watcher) return;
    const box = this.boxOf(watcher);
    const at = this.onTable(box.left + box.width / 2, box.top + box.height * 0.74);
    const reach = this.unitsAt(at) * Math.min(box.height * 0.4, box.width * 0.46);
    const spot = new Object3D();
    for (let i = 0; i < 64; i++) {
      const angle = jitter(i + 3) * Math.PI;
      const pileUp = i % 4;
      const base = Math.floor(i / 4);
      const around = (base / 16) * Math.PI * 2 + 0.2;
      const radius = reach * (0.98 + Math.abs(jitter(base + 20)) * 0.28);
      const tall = pileUp <= Math.abs(jitter(base + 9)) * 4;
      spot.position.set(at.x + Math.cos(around) * radius + (tall ? jitter(i) * 0.04 : jitter(i) * 0.5), tall ? 0.025 + pileUp * 0.048 : 0.025, Math.max(far, at.z + Math.sin(around) * radius * 0.85 + (tall ? 0 : jitter(i + 7) * 0.4)));
      spot.rotation.set(0, angle, 0);
      spot.updateMatrix();
      this.hoard.setMatrixAt(i, spot.matrix);
    }
    this.hoard.instanceMatrix.needsUpdate = true;
  }

  /** What the gold reflects: a dark hall with warm and cold windows. */
  private surroundings(): Texture {
    const hall = new Scene();
    hall.background = new Color("#3a2c22");
    const lamp = (color: string, power: number, x: number, y: number, z: number, w: number, h: number) => {
      const mesh = new Mesh(new BoxGeometry(w, h, 0.2), new MeshBasicMaterial({ color: new Color(color).multiplyScalar(power) }));
      mesh.position.set(x, y, z);
      mesh.lookAt(0, 0, 0);
      hall.add(mesh);
    };
    lamp("#ffd9a0", 14, -5, 7, 4, 4, 3);
    lamp("#ff9a45", 9, 7, 3, 3, 2, 5);
    lamp("#5f7dff", 6, 4, 5, -7, 6, 2);
    lamp("#ffe9c8", 5, 0, 9, 0, 5, 1);
    const maker = new PMREMGenerator(this.renderer);
    const { texture } = maker.fromScene(hall, 0.03);
    maker.dispose();
    return texture;
  }

  private makeEmbers(glow: Texture) {
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(new Float32Array(EMBERS * 3).fill(-50), 3));
    const points = new Points(geometry, new PointsMaterial({ map: glow, size: 0.34, color: "#ffb35c", transparent: true, blending: AdditiveBlending, depthWrite: false }));
    points.frustumCulled = false;
    this.scene.add(points);
    return { points, speed: new Float32Array(EMBERS * 3), life: new Float32Array(EMBERS), next: 0 };
  }

  private spark(at: Vector3, count: number, power: number) {
    const { points, speed, life } = this.embers;
    const position = points.geometry.getAttribute("position");
    for (let n = 0; n < count; n++) {
      const i = this.embers.next = (this.embers.next + 1) % EMBERS;
      const angle = Math.random() * Math.PI * 2;
      const out = Math.random() * power;
      position.setXYZ(i, at.x + Math.cos(angle) * this.pileSize * 0.4 * Math.random(), at.y + 0.1, at.z + Math.sin(angle) * this.pileSize * 0.5 * Math.random());
      speed.set([Math.cos(angle) * out, power * (0.6 + Math.random() * 1.2), Math.sin(angle) * out], i * 3);
      life[i] = 0.7 + Math.random() * 1.1;
    }
  }

  // ---------- Moves (called by lib/tableAnimations) ----------

  private spot(point: Point, height: number) { return this.onTable(point.x - this.area.left, point.y - this.area.top, height); }

  fly(card: Card | null, from: Point, to: Point, delay: number, duration: number) {
    const start = performance.now() + delay;
    const origin = this.spot(from, 0.8);
    const target = this.spot(to, 0.1);
    const flight: Flight = { from: origin, start, duration: duration * 1.25, height: 2.2, spin: jitter(start) * 2.5, flip: false };
    const landing = target.distanceTo(this.pileAt) < this.pileSize;
    // A played card is the card on the pile itself, arriving.
    const fresh = landing ? [...this.cards.values()].find((seen) => seen.mesh.userData.fresh && !seen.flight) : undefined;
    if (fresh) {
      fresh.mesh.userData.fresh = false;
      fresh.flight = { ...flight, spin: jitter(start) * 5 };
    } else {
      const mesh = this.cardMesh(card ? `${card.suit}|${card.value}|${card.rule}` : "back");
      mesh.visible = false;
      this.loose.push({ mesh, to: target, size: this.pileSize * 0.8, flight, burn: false });
    }
    if (!landing && origin.distanceTo(this.pileAt) < this.pileSize * 1.2) this.laughUntil = start + 1500;
    this.wake(delay + duration * 1.25 + IDLE_MS);
  }

  burn(card: Card, at: Point, index: number, delay: number, duration: number) {
    const start = performance.now() + delay;
    const place = this.spot(at, 0.05 + index * 0.05);
    const mesh = this.cardMesh(`${card.suit}|${card.value}|${card.rule}`);
    // Its own copy of the face, because only this card catches fire.
    mesh.material = [this.material(`${card.suit}|${card.value}|${card.rule}`).clone(), this.back];
    this.loose.push({ mesh, to: place, size: this.pileSize, flight: { from: place, start, duration: duration * 1.9, height: 0, spin: jitter(index + 1) * 0.4, flip: false }, burn: true });
    this.laughUntil = start + 2200;
    this.wake(delay + duration * 1.9 + IDLE_MS);
  }

  // ---------- Drawing ----------

  private wake(ms: number) {
    this.awakeUntil = Math.max(this.awakeUntil, performance.now() + (this.still ? 0 : ms));
    if (!this.frame) this.frame = requestAnimationFrame(this.tick);
  }

  private shown = () => { if (!document.hidden) this.wake(0); };

  private lost = (event: Event) => { event.preventDefault(); delete this.board.dataset.scene; };

  private tick = (now: number) => {
    this.frame = 0;
    const step = Math.min(0.05, (now - this.lastFrame) / 1000);
    this.watchSpeed(now - this.lastFrame);
    this.lastFrame = now;
    let moving = false;

    for (const seen of this.cards.values()) {
      const { mesh, home, size } = seen;
      const lift = mesh.userData.selected ? 1 : 0;
      seen.lift = this.still ? lift : seen.lift + (lift - seen.lift) * Math.min(1, step * 16);
      if (Math.abs(seen.lift - lift) > 0.01) moving = true;
      mesh.position.copy(home);
      mesh.position.y += seen.lift * 0.45;
      mesh.position.z += seen.lift * -0.12;
      mesh.rotation.set(FLAT + seen.lift * 0.22, 0, seen.turn);
      mesh.scale.setScalar(size);
      if (mesh.userData.layers) { mesh.rotation.x = -FLAT; mesh.scale.z = (mesh.userData.layers * 0.022 * size) / 0.012; }
      if (seen.flight) {
        moving = true;
        if (this.travel(mesh, seen.flight, home, seen.turn, now)) {
          this.spark(home, 7, 1.1);
          seen.flight = undefined;
        }
      }
      if (mesh.userData.fresh && !seen.flight) mesh.userData.fresh = false;
    }

    let fire = 0;
    this.loose = this.loose.filter((item) => {
      const { mesh, to, size, flight, burn } = item;
      const t = (now - flight.start) / flight.duration;
      mesh.scale.setScalar(size);
      let over = t >= 1;
      if (burn) {
        const heat = MathUtils.clamp(t, 0, 1);
        const face = (mesh.material as MeshStandardMaterial[])[0];
        face.emissive.set("#ffffff").lerp(new Color("#ff5a10"), Math.min(1, heat * 2.5));
        face.emissiveIntensity = 0.34 + Math.sin(heat * Math.PI) * 3;
        face.color.setScalar(1 - heat * 0.9);
        mesh.position.copy(to);
        mesh.position.y += heat * heat * 2.6;
        mesh.rotation.set(FLAT + heat * 0.5, heat * flight.spin * 3, flight.spin);
        mesh.scale.setScalar(size * (1 - heat ** 4));
        fire = Math.max(fire, Math.sin(heat * Math.PI));
        if (t > 0 && t < 0.8) this.spark(mesh.position, 2, 2.6);
        if (over) face.dispose();
      } else {
        mesh.visible = t > 0;
        over = this.travel(mesh, flight, to, 0, now);
      }
      if (over) this.scene.remove(mesh);
      return !over;
    });
    if (this.loose.length) moving = true;
    this.flash.position.set(this.pileAt.x, 2, this.pileAt.z);
    this.flash.intensity = fire * 85;

    this.animateFigures(now, step);
    this.animateEmbers(step);
    this.renderer.render(this.scene, this.camera);
    if (moving || now < this.awakeUntil || now < this.laughUntil) this.frame = requestAnimationFrame(this.tick);
  };

  /** Moves a card along its throw. True once it has landed. */
  private travel(mesh: Mesh, flight: Flight, to: Vector3, turn: number, now: number): boolean {
    const t = MathUtils.clamp((now - flight.start) / flight.duration, 0, 1);
    const share = ease(t);
    mesh.position.lerpVectors(flight.from, to, share);
    mesh.position.y += Math.sin(share * Math.PI) * flight.height;
    mesh.rotation.set(FLAT + Math.sin(share * Math.PI) * 0.45, 0, turn + (1 - share) * flight.spin);
    return t >= 1;
  }

  private animateFigures(now: number, step: number) {
    const { root, eyes } = this.king;
    const seconds = now / 1000;
    const laugh = now < this.laughUntil ? Math.min(1, (this.laughUntil - now) / 400) : 0;
    const bounce = laugh * Math.abs(Math.sin(seconds * 13)) * 0.09;
    const breath = this.still ? 0 : Math.sin(seconds * 2.1) * 0.012;
    const squash = 1 + breath + bounce;
    root.scale.set(this.kingSize * (1 - (squash - 1) * 0.6), this.kingSize * squash, this.kingSize * (1 - (squash - 1) * 0.6));
    root.rotation.y += (this.kingLook - root.rotation.y) * (this.still ? 1 : Math.min(1, step * 5));
    root.rotation.x = LEAN;
    root.rotation.z = laugh * Math.sin(seconds * 9) * 0.05;
    const blink = seconds % 3.7 < 0.13 && !this.still ? 0.1 : 1;
    eyes.scale.y = blink;
    eyes.position.y = (1 - blink) * 0.05;
    for (const pawn of this.pawns.values()) {
      const t = (now - pawn.hop) / 500;
      const seat = pawn.root.position;
      seat.y = t < 1 && !this.still ? Math.sin(t * Math.PI) * 0.45 : 0;
    }
    this.candles.forEach(({ flame, light }, i) => {
      const flicker = this.still ? 1 : 1 + Math.sin(seconds * 11 + i * 2) * 0.07 + Math.sin(seconds * 23 + i) * 0.05;
      flame.scale.set(1.5 * flicker, 2.1 * flicker, 1);
      light.intensity = 26 * flicker;
    });
  }

  private animateEmbers(step: number) {
    const { points, speed, life } = this.embers;
    const position = points.geometry.getAttribute("position");
    for (let i = 0; i < EMBERS; i++) {
      if (life[i] <= 0) continue;
      life[i] -= step;
      if (life[i] <= 0) { position.setXYZ(i, 0, -50, 0); continue; }
      speed[i * 3 + 1] -= step * 1.6;
      position.setXYZ(i, position.getX(i) + speed[i * 3] * step, position.getY(i) + speed[i * 3 + 1] * step, position.getZ(i) + speed[i * 3 + 2] * step);
    }
    position.needsUpdate = true;
  }

  /** A phone that can't keep up gets a softer picture instead of a slow game. */
  private watchSpeed(ms: number) {
    if (ms > 200) return;
    this.slowFrames = Math.max(0, this.slowFrames + (ms > 26 ? 1 : -1));
    if (this.slowFrames < 40) return;
    this.slowFrames = 0;
    const ratio = this.renderer.getPixelRatio();
    if (ratio > 1) this.renderer.setPixelRatio(Math.max(1, ratio - 0.5));
    else this.renderer.shadowMap.autoUpdate = false;
  }

  dispose() {
    cancelAnimationFrame(this.frame);
    // Nothing may start another frame after this.
    this.frame = -1;
    this.watcher.disconnect();
    document.removeEventListener("visibilitychange", this.shown);
    this.renderer.domElement.removeEventListener("webglcontextlost", this.lost);
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }
}

function roundedPath(path: Shape, x: number, y: number, w: number, h: number, r: number) {
  path.moveTo(x - w + r, y - h);
  path.lineTo(x + w - r, y - h);
  path.absarc(x + w - r, y - h + r, r, -Math.PI / 2, 0, false);
  path.lineTo(x + w, y + h - r);
  path.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2, false);
  path.lineTo(x - w + r, y + h);
  path.absarc(x - w + r, y + h - r, r, Math.PI / 2, Math.PI, false);
  path.lineTo(x - w, y - h + r);
  path.absarc(x - w + r, y - h + r, r, Math.PI, Math.PI * 1.5, false);
}
