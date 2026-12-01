import * as T from "three";
import { GRIP_PHASE, GROOVE_PITCH, grooveRadius, INITIAL_WRAP, radii, TRAVEL_LIMIT, TURN, type BenchState, type Settings } from "../physics";
import { artTexture, batchFixedParts, box, mesh, ring, spindle, surfaceAlong, type Materials } from "./materials";

import { AXIS_Y, GRIP_Z, HOOK_ZERO, INDEX_PHASE, SCALE } from "../spatial";

const WHEEL_Z = 0.31;
const DRUM_Z = -0.37;
const ROPE_RADIUS = 0.0114;
const PITCH = GROOVE_PITCH * SCALE / TURN;
const ANCHOR_Z = DRUM_Z + 0.091;
const COIL_SEGMENTS = 104;
const SPAN_SEGMENTS = 69;

function woodSpoke() {
  const path = new T.Shape();
  path.moveTo(-0.084, 0.18);
  path.bezierCurveTo(-0.055, 0.36, -0.061, 0.56, -0.116, 0.82);
  path.quadraticCurveTo(-0.125, 0.89, -0.103, 0.925);
  path.lineTo(0.098, 0.925);
  path.quadraticCurveTo(0.12, 0.89, 0.109, 0.81);
  path.bezierCurveTo(0.056, 0.59, 0.052, 0.37, 0.083, 0.18);
  path.closePath();
  const geometry = new T.ExtrudeGeometry(path, {
    depth: 0.072, bevelEnabled: true, bevelThickness: 0.019,
    bevelSize: 0.02, bevelSegments: 2, curveSegments: 7, steps: 1,
  });
  const position = geometry.getAttribute("position");
  const uv = geometry.getAttribute("uv");
  for (let i = 0; i < uv.count; i += 1) uv.setXY(i, position.getY(i) * 1.07, position.getX(i) * 2.1 + 0.48);
  return geometry;
}

function makeFasteners(parent: T.Object3D, radius: number, z: number, count: number, tint: T.Material, size: number) {
  const screwGeometry = new T.CylinderGeometry(size * 0.86, size, size * 0.45, 6);
  const screws = new T.InstancedMesh(screwGeometry, tint, count);
  screws.castShadow = true;
  screws.receiveShadow = true;
  parent.add(screws);
  const part = new T.Object3D();
  for (let i = 0; i < count; i += 1) {
    const a = i * TURN / count;
    part.position.set(radius * Math.sin(a), radius * Math.cos(a), z);
    part.rotation.set(Math.PI / 2, -a / 2, 0);
    part.updateMatrix();
    screws.setMatrixAt(i, part.matrix);
  }
}

function labelTexture(weight: number) {
  return artTexture(256, 130, (ctx) => {
    ctx.fillStyle = "#223d38";
    ctx.fillRect(0, 0, 256, 130);
    ctx.strokeStyle = "#d5b777";
    ctx.lineWidth = 3;
    ctx.strokeRect(8, 8, 240, 114);
    ctx.fillStyle = "#f0d799";
    ctx.font = "600 60px Georgia, serif";
    ctx.textAlign = "center";
    ctx.fillText(`${weight} N`, 128, 80);
    ctx.font = "700 14px sans-serif";
    ctx.fillText("L O A D", 128, 103);
  });
}

function rulerTexture() {
  return artTexture(180, 1080, (ctx) => {
    ctx.fillStyle = "#ddc5a3";
    ctx.fillRect(0, 0, 180, 1080);
    ctx.strokeStyle = "#826244";
    ctx.lineWidth = 4;
    ctx.strokeRect(5, 5, 170, 1070);
    ctx.fillStyle = "#283a31";
    ctx.font = "600 19px sans-serif";
    ctx.fillText("cm", 88, 33);
    for (let i = 0; i <= 38; i += 1) {
      const y = 1037 - i * 25.5;
      const length = i % 10 === 0 ? 76 : i % 5 === 0 ? 49 : 25;
      ctx.fillRect(14, y, length, i % 5 === 0 ? 3 : 1.3);
      if (i % 5 === 0) {
        ctx.font = i % 10 === 0 ? "800 36px sans-serif" : "700 27px sans-serif";
        ctx.fillText(String(i), 103, y + 8);
      }
    }
  });
}

class Rope {
  private position: T.BufferAttribute;
  private colour: T.BufferAttribute;
  private sides: number;
  private mesh: T.Mesh;
  private centres = Array.from({ length: COIL_SEGMENTS + SPAN_SEGMENTS + 1 }, () => new T.Vector3());
  private along = new Float32Array(COIL_SEGMENTS + SPAN_SEGMENTS + 1);
  private tangent = new T.Vector3();
  private normal = new T.Vector3();
  private bitangent = new T.Vector3();
  private axis = new T.Vector3(0, 0, 1);
  readonly freeEnd = this.centres[0];

  constructor(parent: T.Object3D, material: T.MeshStandardMaterial) {
    this.sides = 8;
    const geometry = new T.BufferGeometry();
    const count = this.centres.length;
    this.position = new T.BufferAttribute(new Float32Array(count * this.sides * 3), 3).setUsage(T.DynamicDrawUsage);
    this.colour = new T.BufferAttribute(new Float32Array(count * this.sides * 3), 3).setUsage(T.DynamicDrawUsage);
    geometry.setAttribute("position", this.position);
    geometry.setAttribute("color", this.colour);
    const indices: number[] = [];
    for (let i = 0; i < count - 1; i += 1) {
      for (let j = 0; j < this.sides; j += 1) {
        const a = i * this.sides + j;
        const b = i * this.sides + (j + 1) % this.sides;
        indices.push(a, b, a + this.sides, b, b + this.sides, a + this.sides);
      }
    }
    geometry.setIndex(indices);
    const braided = material.clone();
    braided.vertexColors = true;
    this.mesh = mesh(geometry, braided, parent, 0, 0, 0);
    this.mesh.frustumCulled = false;
    geometry.setAttribute("normal", new T.BufferAttribute(new Float32Array(count * this.sides * 3), 3).setUsage(T.DynamicDrawUsage));
  }

  update(radius: number, angle: number, height: number) {
    const wrap = INITIAL_WRAP + angle;
    const tangentZ = ANCHOR_Z - PITCH * wrap;
    const hookY = HOOK_ZERO + height;
    const drop = AXIS_Y - hookY;
    const tilt = PITCH / radius;
    const tangentLead = 0.09;
    const normals = this.mesh.geometry.getAttribute("normal");
    for (let i = 0; i <= SPAN_SEGMENTS; i += 1) {
      const along = drop * (1 - i / SPAN_SEGMENTS);
      const transition = tangentLead * (1 - Math.exp(-along / tangentLead));
      this.centres[i].set(radius, AXIS_Y - along, tangentZ - tilt * transition);
      this.along[i] = drop - along;
    }
    const effective = Math.hypot(radius, PITCH);
    for (let i = 1; i <= COIL_SEGMENTS; i += 1) {
      const arc = wrap * i / COIL_SEGMENTS;
      this.centres[i + SPAN_SEGMENTS].set(radius * Math.cos(arc), AXIS_Y + radius * Math.sin(arc), tangentZ + PITCH * arc);
      this.along[i + SPAN_SEGMENTS] = drop + effective * arc;
    }
    for (let i = 0; i < this.centres.length; i += 1) {
      this.tangent.subVectors(this.centres[Math.min(i + 1, this.centres.length - 1)], this.centres[Math.max(0, i - 1)]).normalize();
      this.normal.crossVectors(this.tangent, this.axis).normalize();
      this.bitangent.crossVectors(this.tangent, this.normal);
      const point = this.centres[i];
      const length = this.along[i];
      for (let j = 0; j < this.sides; j += 1) {
        const side = j * TURN / this.sides;
        const x = this.normal.x * Math.cos(side) + this.bitangent.x * Math.sin(side);
        const y = this.normal.y * Math.cos(side) + this.bitangent.y * Math.sin(side);
        const z = this.normal.z * Math.cos(side) + this.bitangent.z * Math.sin(side);
        const idx = i * this.sides + j;
        const pattern = Math.cos(3 * side + length * 147) * 0.11 + Math.sin(2 * side - length * 162) * 0.06;
        const threadRadius = ROPE_RADIUS * (1 + pattern * 0.36);
        this.position.setXYZ(idx, point.x + x * threadRadius, point.y + y * threadRadius, point.z + z * threadRadius);
        normals.setXYZ(idx, x, y, z);
        this.colour.setXYZ(idx, 0.83 + pattern, 0.78 + pattern, 0.69 + pattern);
      }
    }
    this.position.needsUpdate = true;
    this.colour.needsUpdate = true;
    normals.needsUpdate = true;
    return this.centres[0];
  }
}

function arcLine(parent: T.Object3D, color: string, z: number) {
  const segments = 100;
  const points = new T.BufferAttribute(new Float32Array((segments + 1) * 3), 3).setUsage(T.DynamicDrawUsage);
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", points);
  const material = new T.LineBasicMaterial({ color, transparent: true, opacity: 0, depthTest: false, toneMapped: false });
  const line = new T.Line(geometry, material);
  line.frustumCulled = false;
  line.renderOrder = 9;
  parent.add(line);
  return (radius: number, angle: number, amount: number) => {
    line.visible = amount > 0.02 && angle > 0.002;
    if (!line.visible) return;
    material.opacity = amount * 0.95;
    for (let i = 0; i <= segments; i += 1) {
      const a = INDEX_PHASE + Math.min(TURN, angle) * i / segments;
      points.setXYZ(i, Math.cos(a) * radius, AXIS_Y + Math.sin(a) * radius, z);
    }
    points.needsUpdate = true;
  };
}

function ghostRing(parent: T.Object3D, tint: string, z: number) {
  const points = Array.from({ length: 97 }, (_, i) => {
    const a = i / 96 * TURN;
    return new T.Vector3(Math.cos(a), Math.sin(a), 0);
  });
  const ghost = new T.Line(new T.BufferGeometry().setFromPoints(points),
    new T.LineDashedMaterial({ dashSize: 0.085, gapSize: 0.055, color: tint, transparent: true, opacity: 0.96, depthTest: false, toneMapped: false }));
  ghost.computeLineDistances();
  ghost.renderOrder = 10;
  ghost.position.set(0, AXIS_Y, z);
  parent.add(ghost);
  return ghost;
}

export function buildRig(scene: T.Scene, palette: Materials) {
  const chassis = new T.Group();
  scene.add(chassis);
  const pad = new T.MeshStandardMaterial({ color: "#665341", roughness: 0.91 });
  const head = new T.Vector3(0, AXIS_Y, 0);
  const bolts = new T.CylinderGeometry(0.044, 0.045, 0.037, 6);
  for (const z of [-0.86, -0.008]) {
    const front = z > -0.1;
    const group = new T.Group();
    chassis.add(group);
    group.position.z = z;
    for (const x of front ? [-0.82, -0.28] : [-0.83, 0.67]) {
      box(group, [0.32, 0.048, 0.32], pad, [x, 0.116, 0]);
      box(group, [0.29, 0.07, 0.27], palette.darkSteel, [x, 0.16, 0]);
      surfaceAlong(group, new T.Vector3(x, 0.18, 0), head, front ? 0.105 : 0.125, 0.105, palette.teal, 10);
      for (const offset of [-0.096, 0.096]) mesh(bolts, palette.brass, group, x + offset, 0.212, 0.074);
    }
    spindle(group, 0.17, 0.175, 0.25, palette.teal, [0, AXIS_Y, 0]);
    spindle(group, 0.144, 0.144, 0.040, palette.darkBrass, [0, AXIS_Y, 0.137]);
    spindle(group, 0.103, 0.103, 0.051, palette.darkSteel, [0, AXIS_Y, 0.17]);
    const cap = new T.Group();
    group.add(cap);
    cap.position.y = AXIS_Y;
    makeFasteners(cap, 0.122, 0.163, 4, palette.brightBrass, 0.019);
  }
  const bearingParts: T.Mesh[] = [];
  chassis.traverse((part) => { if (part instanceof T.Mesh) bearingParts.push(part); });
  batchFixedParts(chassis, bearingParts);
  const rotor = new T.Group();
  rotor.position.y = AXIS_Y;
  scene.add(rotor);
  spindle(rotor, 0.069, 0.069, 1.73, palette.steel, [0, 0, -0.28]);
  for (const z of [-0.94, -0.11, 0.101, 0.57]) {
    spindle(rotor, 0.096, 0.096, 0.057, palette.brightBrass, [0, 0, z]);
  }

  const wheel = new T.Group();
  rotor.add(wheel);
  wheel.position.z = WHEEL_Z;
  const wheelMats = [palette.wheel, palette.wheelEdge, palette.brass, palette.darkBrass, palette.brightBrass].map((m) => m.clone());
  const [oak, darkOak, brass, darkBrass, highlight] = wheelMats;
  ring(wheel, [[0.78,0.056],[0.79,0.083],[0.83,0.104],[0.96,0.104],[0.984,0.081],[0.987,0.025],
    [0.985,-0.049],[0.957,-0.072],[0.81,-0.070],[0.779,-0.038],[0.780,0.056]], oak, 0);
  ring(wheel, [[0.969,0.077],[0.985,0.085],[0.997,0.071],[1.002,0.052],[1.002,-0.047],
    [0.997,-0.061],[0.978,-0.073],[0.959,-0.071],[0.967,-0.050],[0.969,0.077]], brass, 0);
  ring(wheel, [[0.789,0.021],[0.805,0.014],[0.817,-0.047],[0.817,-0.074],[0.785,-0.071],[0.777,-0.045],[0.789,0.021]], darkOak, 0);
  ring(wheel, [[0.823,-0.064],[0.831,-0.064],[0.834,-0.077],[0.827,-0.081],[0.821,-0.073],[0.823,-0.064]], highlight, 0);
  ring(wheel, [[0.914,-0.068],[0.919,-0.068],[0.919,-0.072],[0.913,-0.071],[0.914,-0.068]], darkBrass, 0);
  const spokes = woodSpoke();
  for (let i = 0; i < 6; i += 1) {
    const spoke = mesh(spokes, oak, wheel, 0, 0, -0.024);
    spoke.rotation.z = i * TURN / 6;
  }
  const rimAccent = mesh(new T.TorusGeometry(0.981, 0.018, 7, 115), highlight, wheel, 0, 0, 0.067);
  rimAccent.receiveShadow = false;
  makeFasteners(wheel, 0.883, 0.094, 12, darkBrass, 0.019);
  spindle(wheel, 0.233, 0.241, 0.148, darkOak, [0, 0, 0.033]);
  spindle(wheel, 0.196, 0.210, 0.054, brass, [0, 0, 0.119]);
  makeFasteners(wheel, 0.157, 0.15, 6, highlight, 0.023);
  batchFixedParts(wheel, wheel.children.filter((part): part is T.Mesh => part instanceof T.Mesh));
  spindle(rotor, 0.093, 0.123, 0.072, palette.darkSteel, [0, 0, WHEEL_Z + 0.17]);
  spindle(rotor, 0.057, 0.082, 0.030, palette.brightBrass, [0, 0, WHEEL_Z + 0.219], 30);

  const makeSpool = (big: boolean) => {
    const spool = new T.Group();
    rotor.add(spool);
    spool.position.z = DRUM_Z;
    const body = spindle(spool, 1, 1, 0.227, big ? palette.wheelEdge : palette.darkSteel, [0, 0, 0]);
    for (const z of [-0.125, 0.124]) {
      ring(spool, [[0.83,0.028],[1.08,0.028],[1.115,0.016],[1.122,-0.006],
        [1.10,-0.022],[1.03,-0.027],[0.83,-0.023],[0.83,0.028]], big ? palette.darkBrass : palette.brass, z);
    }
    class BarrelGroove extends T.Curve<T.Vector3> {
      constructor() { super(); }
      getPoint(fraction: number, point = new T.Vector3()) {
        const a = INITIAL_WRAP - (1 - fraction) * 23.5;
        return point.set(Math.cos(a) * 0.975, Math.sin(a) * 0.975, ANCHOR_Z - DRUM_Z + (a - INITIAL_WRAP) * PITCH);
      }
    }
    mesh(new T.TubeGeometry(new BarrelGroove(), 106, big ? 0.006 : 0.012, 5, false), big ? palette.oakDark : palette.darkBrass, spool);
    return { spool, body };
  };
  const small = makeSpool(false);
  const big = makeSpool(true);
  const indexMark = (group: T.Object3D, material: T.Material, radius: number, z: number, size: number) =>
    mesh(new T.SphereGeometry(size, 16, 10), material, group, radius * Math.cos(INDEX_PHASE), radius * Math.sin(INDEX_PHASE), z);
  const wheelIndex = indexMark(wheel, palette.outerIndex, 0.996, 0.071, 0.049);
  const drumIndex = indexMark(rotor, palette.innerIndex, 1, DRUM_Z + 0.156, 0.032);

  const crank = new T.Group();
  rotor.add(crank);
  crank.position.z = WHEEL_Z + 0.21;
  crank.rotation.z = GRIP_PHASE;
  const crankLink = box(crank, [1, 0.070, 0.058], palette.darkBrass, [0, 0, 0]);
  const grip = new T.Group();
  rotor.add(grip);
  spindle(grip, 0.057, 0.077, 0.144, palette.darkBrass, [0, 0, 0.475]);
  spindle(grip, 0.051, 0.060, 0.256, palette.steel, [0, 0, 0.61]);
  ring(grip, [[0.047,0.118],[0.065,0.111],[0.075,0.087],[0.080,0.02],[0.080,-0.047],[0.074,-0.094],
    [0.057,-0.109],[0.036,-0.107],[0.035,0.114],[0.047,0.118]], palette.brightBrass, 0.704, 56);
  for (let i = 0; i < 6; i += 1) {
    const handleRing = mesh(new T.TorusGeometry(0.077, 0.0017, 5, 36), palette.darkBrass, grip, 0, 0, 0.678 + i * 0.012);
    handleRing.castShadow = false;
  }
  spindle(grip, 0.049, 0.048, 0.025, palette.brass, [0, 0, 0.818], 36);
  spindle(grip, 0.021, 0.027, 0.009, palette.darkBrass, [0, 0, 0.834], 24);

  const rope = new Rope(scene, palette.rope);
  const load = new T.Group();
  scene.add(load);
  const hook = mesh(new T.TorusGeometry(0.051, 0.012, 8, 24, Math.PI * 1.62), palette.steel, load, 0, -0.058, 0);
  hook.rotation.z = Math.PI * 0.14;
  spindle(load, 0.049, 0.049, 0.072, palette.darkSteel, [0, -0.129, 0]).rotation.x = 0;
  const loadBody = new T.Group();
  load.add(loadBody);
  loadBody.scale.set(1.35, 1, 1.24);
  const loadProfile = [[0,-0.320],[0.106,-0.320],[0.132,-0.306],[0.136,-0.282],[0.132,-0.255],[0.114,-0.228],
    [0.111,-0.198],[0.102,-0.168],[0.075,-0.154],[0.052,-0.154],[0,-0.161]].map(([r, y]) => new T.Vector2(r, y));
  mesh(new T.LatheGeometry(loadProfile, 56), palette.brass, loadBody);
  for (const y of [-0.293, -0.271, -0.169]) {
    const rim = mesh(new T.TorusGeometry(y < -0.20 ? 0.129 : 0.094, 0.006, 8, 48), palette.darkBrass, loadBody, 0, y, 0);
    rim.rotation.x = Math.PI / 2;
  }
  const plate = new T.MeshStandardMaterial({ map: labelTexture(60), roughness: 0.69, metalness: 0.04 });
  box(loadBody, [0.188, 0.102, 0.013], palette.darkBrass, [0, -0.222, 0.104]);
  mesh(new T.PlaneGeometry(0.171, 0.087), plate, loadBody, 0, -0.222, 0.112, false);

  const ruler = new T.Group();
  scene.add(ruler);
  const rulerHeight = TRAVEL_LIMIT * SCALE * 1080 / (25.5 * 38);
  const rulerZeroOffset = (1037 / 1080 - 0.5) * rulerHeight;
  ruler.position.y = HOOK_ZERO + rulerZeroOffset;
  ruler.position.z = -0.57;
  box(ruler, [0.254, rulerHeight + 0.07, 0.058], palette.oakDark, [0, 0, 0]);
  const rulerFace = new T.MeshStandardMaterial({ map: rulerTexture(), roughness: 0.88 });
  mesh(new T.PlaneGeometry(0.216, rulerHeight), rulerFace, ruler, 0, 0, 0.031, false);
  box(ruler, [0.09, 0.45, 0.075], palette.teal, [0, 0.315 - ruler.position.y, 0]);
  box(ruler, [0.28, 0.035, 0.21], palette.darkSteel, [0, 0.114 - ruler.position.y, 0.05]);
  const witness = box(ruler, [0.13, 0.021, 0.035], palette.innerIndex, [-0.047, -rulerZeroOffset, 0.059]);
  const shadowMap = artTexture(128, 128, (ctx) => {
    const soft = ctx.createRadialGradient(64, 64, 4, 64, 64, 60);
    soft.addColorStop(0, "rgba(55,31,21,0.38)");
    soft.addColorStop(0.42, "rgba(55,31,21,0.17)");
    soft.addColorStop(1, "rgba(55,31,21,0)");
    ctx.fillStyle = soft;
    ctx.fillRect(0, 0, 128, 128);
  });
  for (const z of [-0.86, -0.008]) {
    for (const x of z > -0.1 ? [-0.82, -0.28] : [-0.83, 0.67]) {
      const shadow = mesh(new T.PlaneGeometry(0.53, 0.49),
        new T.MeshBasicMaterial({ map: shadowMap, transparent: true, depthWrite: false }), chassis, x, 0.093, z, false);
      shadow.rotation.x = -Math.PI / 2;
    }
  }
  const wheelGhost = ghostRing(scene, "#a04961", WHEEL_Z + 0.1);
  const drumGhost = ghostRing(scene, "#327e71", DRUM_Z + 0.15);
  const wheelArc = arcLine(scene, "#ffca72", WHEEL_Z + 0.114);
  const axleArc = arcLine(scene, "#6adbc3", DRUM_Z + 0.17);
  let previousAngle = NaN;
  let previousSettings: Settings | null = null;
  let previousAlpha = NaN;
  let ghostWheel = 0;
  let ghostDrum = 0;
  let currentWeight = 60;

  function update(state: BenchState, inside: number, draft: Settings | null, dt: number) {
    const { angle, settings } = state;
    const drive = radii(settings);
    const geometryChanged = !previousSettings || settings.wheel !== previousSettings.wheel
      || settings.drum !== previousSettings.drum || settings.drive !== previousSettings.drive;
    const settingsChanged = geometryChanged || settings.weight !== currentWeight;
    let loadMoved = false;
    if (geometryChanged) {
      wheel.scale.set(settings.wheel * SCALE, settings.wheel * SCALE, 1);
      wheelIndex.scale.z = Math.min(1, settings.wheel / 0.15);
      for (const [assembly, radius] of [[small, settings.drum], [big, settings.wheel]] as const) {
        const root = grooveRadius(radius) * SCALE;
        assembly.spool.scale.set(root, root, 1);
        const core = 1 - ROPE_RADIUS / root - 0.004;
        assembly.body.scale.set(core, 1, core);
      }
      big.spool.visible = settings.drive === "axle";
      small.spool.position.z = settings.drive === "wheel" ? DRUM_Z : WHEEL_Z + 0.11;
      const crankRadius = drive.input * SCALE;
      crankLink.visible = settings.drive === "axle";
      crankLink.scale.x = crankRadius;
      crankLink.position.x = crankRadius / 2;
      grip.position.set(crankRadius * Math.cos(GRIP_PHASE), crankRadius * Math.sin(GRIP_PHASE), 0);
      drumIndex.position.x = settings.drum * SCALE * Math.cos(INDEX_PHASE);
      drumIndex.position.y = settings.drum * SCALE * Math.sin(INDEX_PHASE);
      if (settings.drive === "axle") drumIndex.position.z = WHEEL_Z + 0.27;
      else drumIndex.position.z = DRUM_Z + 0.156;
    }
    if (settingsChanged || angle !== previousAngle) {
      const rise = Math.min(TRAVEL_LIMIT, angle * drive.output) * SCALE;
      const ropeRadius = grooveRadius(drive.output) * SCALE;
      rotor.rotation.z = angle;
      load.position.copy(rope.update(ropeRadius, angle, rise));
      ruler.position.x = ropeRadius + (settings.drive === "wheel" ? 0.33 : 0.30);
      witness.position.y = rise - rulerZeroOffset;
      if (settings.weight !== currentWeight) {
        plate.map?.dispose();
        plate.map = labelTexture(settings.weight);
        plate.needsUpdate = true;
        currentWeight = settings.weight;
      }
      loadMoved = true;
    }
    if (Math.abs(previousAlpha - inside) > 0.003 || !Number.isFinite(previousAlpha)) {
      const alpha = 1 - inside * 0.80;
      const transparent = alpha < 0.995;
      wheelMats.forEach((m) => {
        if (m.transparent !== transparent) {
          m.transparent = transparent;
          m.depthWrite = !transparent;
          m.needsUpdate = true;
        }
        m.opacity = alpha;
      });
      wheel.traverse((obj) => { if (obj !== wheelIndex) obj.castShadow = inside < 0.32; });
    }
    if (loadMoved || previousAlpha !== inside) {
      wheelArc(settings.wheel * SCALE, angle, inside);
      axleArc(settings.drum * SCALE, angle, inside);
    }
    wheelGhost.visible = Boolean(draft && draft.wheel !== settings.wheel);
    drumGhost.visible = Boolean(draft && draft.drum !== settings.drum);
    const settle = 1 - Math.exp(-16 * dt);
    ghostWheel = ghostWheel === 0 || dt >= 0.15 ? (draft ?? settings).wheel : T.MathUtils.lerp(ghostWheel, (draft ?? settings).wheel, settle);
    ghostDrum = ghostDrum === 0 || dt >= 0.15 ? (draft ?? settings).drum : T.MathUtils.lerp(ghostDrum, (draft ?? settings).drum, settle);
    wheelGhost.scale.setScalar(ghostWheel * SCALE);
    drumGhost.scale.setScalar(ghostDrum * SCALE);
    previousAlpha = inside;
    previousAngle = angle;
    previousSettings = settings;
  }

  const diagnosticPosition = new T.Vector3();
  return {
    update,
    inspect() {
      const shaft = rotor.rotation.z;
      const wheelPhase = wheelIndex.getWorldPosition(diagnosticPosition);
      const outer = Math.atan2(wheelPhase.y - AXIS_Y, wheelPhase.x);
      const drumPhase = drumIndex.getWorldPosition(diagnosticPosition);
      const inner = Math.atan2(drumPhase.y - AXIS_Y, drumPhase.x);
      return { shaft, outer, inner, rise: (load.position.y - HOOK_ZERO) / SCALE, ropeGap: rope.freeEnd.distanceTo(load.position) };
    },
    getHandle(state: BenchState, target: T.Vector3, offset = 0) {
      const radius = radii(state.settings).input * SCALE;
      const theta = state.angle + GRIP_PHASE + offset;
      return target.set(radius * Math.cos(theta), AXIS_Y + radius * Math.sin(theta), GRIP_Z);
    },
  };
}
