import * as T from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { TurnGesture, type Point } from "../drag";
import { clamp, radii, type Bench, type Settings } from "../physics";
import { materials } from "./materials";
import { AXIS_Y, GRIP_Z, SCALE } from "../spatial";
import { buildRig } from "./rig";
import { buildWorkshop } from "./workshop";

export type View = "operate" | "inside" | "projection";
export type StudioOptions = {
  view: View;
  high: boolean;
  reduced: boolean;
  draft: Settings | null;
};

export type FrameSink = (mode: "turn" | "cutaway", interval: number, cpu: number) => void;

export function mountStudio(
  host: HTMLDivElement,
  handleHint: HTMLDivElement,
  bench: Bench,
  options: () => StudioOptions,
  onFailure: () => void,
  onFrame?: FrameSink,
) {
  const initial = options();
  const renderer = new T.WebGLRenderer({ antialias: initial.high, alpha: false, powerPreference: "high-performance" });
  renderer.setClearColor("#e3d5c1");
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.AgXToneMapping;
  renderer.toneMappingExposure = 1.04;
  const gl = renderer.getContext();
  const gpuInfo = gl.getExtension("WEBGL_debug_renderer_info");
  const gpuName = gpuInfo ? String(gl.getParameter(gpuInfo.UNMASKED_RENDERER_WEBGL)) : "";
  const software = /swiftshader|llvmpipe|software rasterizer/i.test(gpuName);
  const shadowsEnabled = (config: StudioOptions) => config.high && !software;
  renderer.shadowMap.enabled = shadowsEnabled(initial);
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;

  const canvas = renderer.domElement;
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", "Interactive 3D windlass. Drag the brass handle, or use the turn controls below.");
  host.append(canvas);
  if (onFrame) canvas.dataset.gpu = gpuName;
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(35, 1, 0.12, 40);
  const palette = materials();
  const workshop = buildWorkshop(scene, palette, software);
  const rig = buildRig(scene, palette);

  let envTarget: T.WebGLRenderTarget | null = null;
  let environmentTimer = 0;
  let shadowTime = -10;
  let lastFoliageTime = -10;
  let priorTime = 0;
  let priorAngle = NaN;
  let priorSettings: Settings | null = null;
  let priorOptions: StudioOptions | null = null;
  let frameId = 0;
  let disposed = false;
  let width = 1;
  let height = 1;
  let ratio = 0;
  let softwareMotion = false;
  let manualYaw: number | null = null;
  let manualPitch: number | null = null;
  let cutaway = initial.view === "inside" ? 1 : 0;
  let yaw = initial.view === "inside" ? 0.11 : 0.55;
  let pitch = initial.view === "inside" ? 0.055 : 0.115;
  let distance = 6.45;
  let targetX = 0.33;
  let targetY = 1.86;
  let pointer: number | null = null;
  let gesture: TurnGesture | null = null;
  let orbitPrev: Point | null = null;
  let projecting = false;
  let dirty = true;
  let firstDraw = true;

  const handle = new T.Vector3();
  const adjacent = new T.Vector3();
  const projectedCenter = new T.Vector3();
  const position = new T.Vector3();
  const aim = new T.Vector3();
  const raycaster = new T.Raycaster();
  const plane = new T.Plane(new T.Vector3(0, 0, 1), -GRIP_Z);
  const intersection = new T.Vector3();
  const normalized = new T.Vector2();

  function project(world: T.Vector3) {
    world.project(camera);
    return { x: (world.x + 1) * width / 2, y: (1 - world.y) * height / 2 };
  }

  function coords(event: PointerEvent) {
    const rect = canvas.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }

  function sample(point: Point) {
    normalized.set(point.x / width * 2 - 1, 1 - point.y / height * 2);
    raycaster.setFromCamera(normalized, camera);
    const found = raycaster.ray.intersectPlane(plane, intersection);
    const x = intersection.x;
    const y = intersection.y - AXIS_Y;
    const gripRadius = radii(bench.get().settings).input * SCALE;
    const radial = found ? Math.hypot(x, y) : Infinity;
    return {
      angle: Math.atan2(y, x), radial,
      stable: Boolean(found) && Math.abs(raycaster.ray.direction.z) > 0.43 && radial > gripRadius * 0.23,
    };
  }

  function size() {
    const rect = host.getBoundingClientRect();
    if (rect.width < 1 || rect.height < 1) return;
    const { high } = options();
    const nextRatio = Math.min(devicePixelRatio, software ? (softwareMotion ? 0.56 : 0.88) : high ? 1.25 : 1);
    if (Math.abs(rect.width - width) < 0.1 && Math.abs(rect.height - height) < 0.1 && nextRatio === ratio) return;
    if (pointer !== null && (Math.abs(rect.width - width) > 0.1 || Math.abs(rect.height - height) > 0.1)) finish();
    width = rect.width;
    height = rect.height;
    ratio = nextRatio;
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    dirty = true;
  }

  const observer = new ResizeObserver(size);
  observer.observe(host);
  size();

  function finish(event?: PointerEvent) {
    if (pointer === null || (event && event.pointerId !== pointer)) return;
    const id = pointer;
    pointer = null;
    if (gesture) bench.brake();
    gesture = null;
    orbitPrev = null;
    if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
    canvas.classList.remove("dragging", "on-grip");
  }

  function down(event: PointerEvent) {
    if (!event.isPrimary || event.button !== 0 || pointer !== null) return;
    const point = coords(event);
    const state = bench.get();
    const visible = Number.isFinite(priorAngle) ? { ...state, angle: priorAngle } : state;
    const grip = project(rig.getHandle(visible, handle));
    const offset = Math.hypot(point.x - grip.x, point.y - grip.y);
    const touch = event.pointerType === "touch";
    const first = sample(point);
    const radius = radii(state.settings).input * SCALE;
    // The swept grip remains catchable during a demonstration, even between frames.
    const onSweep = state.phase === "auto" && Math.abs(first.radial - radius) < Math.max(0.145, radius * 0.34);
    const near = offset < (touch ? 39 : 28) || onSweep;
    if (near) {
      const step = 0.027;
      const after = project(rig.getHandle(visible, adjacent, step));
      const dx = after.x - grip.x;
      const dy = after.y - grip.y;
      const magnitude = Math.hypot(dx, dy);
      const center = project(projectedCenter.set(0, AXIS_Y, GRIP_Z));
      const estimated = Math.max(30, Math.hypot(grip.x - center.x, grip.y - center.y) * 0.62);
      gesture = new TurnGesture(point, first, magnitude > 0.15 ? { x: dx / magnitude, y: dy / magnitude } : { x: 0, y: -1 },
        Math.max(estimated, magnitude / step));
      bench.startDrag();
    } else {
      orbitPrev = point;
    }
    pointer = event.pointerId;
    canvas.setPointerCapture(pointer);
    canvas.classList.add("dragging");
    event.preventDefault();
  }

  function move(event: PointerEvent) {
    const point = coords(event);
    if (pointer === null && event.pointerType === "mouse") {
      const grip = project(rig.getHandle(bench.get(), handle));
      canvas.classList.toggle("on-grip", Math.hypot(point.x - grip.x, point.y - grip.y) < 28);
      return;
    }
    if (event.pointerId !== pointer) return;
    if (gesture) {
      const samples = event.getCoalescedEvents?.() ?? [];
      for (const subEvent of samples.length ? samples : [event]) {
        const position = coords(subEvent);
        bench.dragBy(gesture.move(position, sample(position)));
      }
      dirty = true;
    } else if (orbitPrev) {
      manualYaw = clamp((manualYaw ?? yaw) - (point.x - orbitPrev.x) * 0.0065, -0.74, 1.06);
      manualPitch = clamp((manualPitch ?? pitch) + (point.y - orbitPrev.y) * 0.0047, -0.055, 0.46);
      orbitPrev = point;
    }
  }

  function fail() {
    finish();
    onFailure();
  }

  canvas.addEventListener("pointerdown", down);
  canvas.addEventListener("pointermove", move);
  canvas.addEventListener("pointerup", finish);
  canvas.addEventListener("pointercancel", finish);
  canvas.addEventListener("lostpointercapture", finish);
  canvas.addEventListener("webglcontextlost", fail);
  window.addEventListener("blur", finish as EventListener);

  function draw(now: number) {
    if (disposed) return;
    frameId = requestAnimationFrame(draw);
    const dt = priorTime ? clamp((now - priorTime) / 1000, 0, 0.18) : 0.16;
    const frameInterval = priorTime ? now - priorTime : 0;
    priorTime = now;
    const config = options();
    if (config.view === "projection") {
      if (!projecting) finish();
      projecting = true;
      return;
    }
    if (projecting) { projecting = false; size(); }
    if (config.view !== priorOptions?.view) {
      manualYaw = null;
      manualPitch = null;
      finish();
    }
    const inside = config.view === "inside";
    const state = bench.get();
    const additionalRadius = Math.max(0, state.settings.wheel - 0.16, (config.draft?.wheel ?? 0) - 0.16);
    const narrow = width < 520;
    const settle = config.reduced ? 1 : firstDraw || gesture ? 0 : 1 - Math.exp(-dt * (orbitPrev ? 18 : 6.5));
    const settled = (a: number, b: number) => Math.abs(a - b) > 0.001 ? T.MathUtils.lerp(a, b, settle) : b;
    const nextYaw = settled(yaw, manualYaw ?? (inside ? 0.11 : narrow ? 0.31 : 0.40));
    const nextPitch = settled(pitch, manualPitch ?? (inside ? 0.062 : 0.178));
    const nextDistance = settled(distance, (inside ? (narrow ? 6.42 : 6.12) : narrow ? 6.52 : 6.04) + additionalRadius * 5.8);
    const nextTargetX = settled(targetX, inside ? 0.15 : narrow ? 0.15 : 0.36);
    const nextTargetY = settled(targetY, (inside ? 1.84 : 1.74) + additionalRadius * 2.1);
    const alpha = settled(cutaway, inside ? 1 : 0);
    const cameraMoved = nextYaw !== yaw || nextPitch !== pitch || nextDistance !== distance
      || nextTargetY !== targetY || nextTargetX !== targetX;
    yaw = nextYaw; pitch = nextPitch; distance = nextDistance; targetX = nextTargetX; targetY = nextTargetY;
    cutaway = alpha;
    const limitSoftwareCost = software && (state.phase !== "brake" || alpha > 0.002 && alpha < 0.998);
    if (softwareMotion !== limitSoftwareCost) {
      softwareMotion = limitSoftwareCost;
      size();
    }
    position.set(targetX + Math.sin(yaw) * Math.cos(pitch) * distance, targetY + Math.sin(pitch) * distance,
      Math.cos(yaw) * Math.cos(pitch) * distance);
    aim.set(targetX, targetY, -0.11);
    camera.position.copy(position);
    camera.lookAt(aim);
    camera.updateMatrixWorld();
    const angleChanged = state.angle !== priorAngle;
    const changed = config !== priorOptions;
    const settingsChanged = priorSettings !== state.settings;
    const foliageDue = (!config.reduced && now - lastFoliageTime > (software ? 125 : config.high ? 68 : 112)) || changed;
    if (changed) { size(); renderer.shadowMap.enabled = shadowsEnabled(config); }
    if (foliageDue) {
      workshop.updateFoliage(now / 1000, config.high, config.reduced);
      lastFoliageTime = now;
    }
    if (shadowsEnabled(config) && (firstDraw || changed || angleChanged || settingsChanged) && now - shadowTime > 75) {
      renderer.shadowMap.needsUpdate = true;
      shadowTime = now;
    }
    if (dirty || firstDraw || cameraMoved || angleChanged || foliageDue || changed || settingsChanged || config.draft || (alpha > 0 && alpha < 1)) {
      const cpuStart = performance.now();
      rig.update(state, alpha, config.draft, config.reduced ? 0.17 : dt);
      renderer.render(scene, camera);
      if (onFrame && frameInterval > 0 && !document.hidden && (state.phase !== "brake" || alpha > 0.001 && alpha < 0.999)) {
        onFrame(inside ? "cutaway" : "turn", frameInterval, performance.now() - cpuStart);
      }
      dirty = false;
      const location = project(rig.getHandle(state, handle));
      handleHint.style.transform = `translate3d(${location.x}px, ${location.y}px, 0)`;
      handleHint.style.visibility = location.x >= 0 && location.x <= width && location.y >= 0 && location.y <= height ? "visible" : "hidden";
      if (onFrame) {
        canvas.dataset.angle = state.angle.toFixed(6);
        const origin = project(projectedCenter.set(0, AXIS_Y, GRIP_Z));
        canvas.dataset.centre = `${origin.x},${origin.y}`;
        canvas.dataset.handle = `${location.x},${location.y}`;
        canvas.dataset.radius = String(radii(state.settings).input);
        canvas.dataset.buffer = `${canvas.width} × ${canvas.height}`;
        canvas.dataset.cutaway = alpha.toFixed(3);
        canvas.dataset.phase = JSON.stringify(rig.inspect());
      }
    }
    firstDraw = false;
    priorAngle = state.angle;
    priorSettings = state.settings;
    priorOptions = config;
  }
  draw(performance.now());

  // The bench is already operable while the studio's shared reflection map is prepared.
  environmentTimer = window.setTimeout(() => {
    if (disposed) return;
    const environment = new RoomEnvironment();
    const pmrem = new T.PMREMGenerator(renderer);
    envTarget = pmrem.fromScene(environment, 0.031, 0.1, 30);
    scene.environment = envTarget.texture;
    scene.environmentIntensity = 1.1;
    environment.dispose();
    pmrem.dispose();
    dirty = true;
  }, 320);

  return {
    home() { manualYaw = null; manualPitch = null; },
    dispose() {
      if (disposed) return;
      disposed = true;
      finish();
      observer.disconnect();
      cancelAnimationFrame(frameId);
      window.clearTimeout(environmentTimer);
      window.removeEventListener("blur", finish as EventListener);
      const geometries = new Set<T.BufferGeometry>();
      const materials = new Set<T.Material>();
      scene.traverse((object) => {
        if (!(object instanceof T.Mesh || object instanceof T.Line)) return;
        geometries.add(object.geometry);
        (Array.isArray(object.material) ? object.material : [object.material]).forEach((material) => materials.add(material));
      });
      const textures = new Set<T.Texture>();
      geometries.forEach((geometry) => geometry.dispose());
      materials.forEach((material) => {
        Object.values(material).forEach((value) => { if (value instanceof T.Texture) textures.add(value); });
        material.dispose();
      });
      textures.forEach((texture) => texture.dispose());
      envTarget?.dispose();
      renderer.dispose();
      canvas.remove();
    },
  };
}
