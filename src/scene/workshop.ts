import * as T from "three";
import { artTexture, batchFixedParts, box, mesh, randomGenerator, surfaceAlong, type Materials } from "./materials";

const WALL_Z = -2.60;
const WINDOW = { minX: 1.30, maxX: 5.30, bottom: 1.23, top: 5.65 };

function plasterTexture() {
  const random = randomGenerator(219);
  return artTexture(512, 512, (ctx) => {
    const data = ctx.createImageData(512, 512);
    for (let y = 0; y < 512; y += 1) {
      for (let x = 0; x < 512; x += 1) {
        const i = (y * 512 + x) * 4;
        const shade = (random() - 0.52) * 11 + Math.sin(x / 42) * Math.sin(y / 33) * 2.5;
        data.data[i] = 227 + shade;
        data.data[i + 1] = 212 + shade;
        data.data[i + 2] = 190 + shade;
        data.data[i + 3] = 255;
      }
    }
    ctx.putImageData(data, 0, 0);
  });
}

function gardenTexture() {
  const random = randomGenerator(318);
  return artTexture(512, 512, (ctx) => {
    const sky = ctx.createLinearGradient(0, 0, 0, 512);
    sky.addColorStop(0, "#e9efdf");
    sky.addColorStop(0.46, "#dce4c0");
    sky.addColorStop(1, "#819772");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, 512, 512);
    const shades = ["#7c9769", "#b4c08e", "#d1c68d", "#f7efdd", "#9aa879", "#f2d9d6"];
    for (let i = 0; i < 110; i += 1) {
      const x = random() * 620 - 54;
      const y = 62 + random() * 530;
      const radius = 13 + random() * 96;
      const shade = shades[Math.floor(random() * shades.length)];
      const light = ctx.createRadialGradient(x, y, 0, x, y, radius);
      light.addColorStop(0, shade + "a0");
      light.addColorStop(1, shade + "00");
      ctx.fillStyle = light;
      ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
    }
  });
}

function foliageShape(petal: boolean) {
  const positions: number[] = [];
  const indices: number[] = [];
  const rows = 9;
  for (let i = 0; i <= rows; i += 1) {
    const v = i / rows;
    const breadth = petal ? Math.sin(Math.PI * v ** 1.38) * 0.45 : Math.sin(Math.PI * v) ** 0.80 * 0.28;
    positions.push(-breadth, v, 0.19 * v ** 2 - breadth * 0.14, 0, v, 0.19 * v ** 2 + breadth * 0.18,
      breadth, v, 0.19 * v ** 2 - breadth * 0.14);
    if (!i) continue;
    for (let side = 0; side < 2; side += 1) {
      const a = (i - 1) * 3 + side;
      indices.push(a, a + 1, a + 3, a + 1, a + 4, a + 3);
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

export function buildWorkshop(scene: T.Scene, palette: Materials, software: boolean) {
  const room = new T.Group();
  scene.add(room);
  const plasterMap = plasterTexture();
  const plaster = software
    ? new T.MeshBasicMaterial({ map: plasterMap, color: "#fffbed", toneMapped: false })
    : new T.MeshStandardMaterial({ map: plasterMap, roughness: 0.99, color: "#fff1de" });
  const oak = software ? new T.MeshBasicMaterial({ map: palette.oak.map, color: "#f2dbc6", toneMapped: false }) : palette.oak;
  const darkOak = software ? new T.MeshBasicMaterial({ map: palette.oak.map, color: "#d4b399", toneMapped: false }) : palette.oakDark;
  const sky = new T.MeshBasicMaterial({ map: gardenTexture(), color: "#fff9ec", toneMapped: false });
  const wall = (left: number, right: number, bottom: number, top: number) => {
    const part = box(room, [right - left, top - bottom, 0.19], plaster,
      [(left + right) * 0.5, (top + bottom) * 0.5, WALL_Z], false);
    part.receiveShadow = true;
    return part;
  };
  wall(-13, WINDOW.minX, -1.6, 8);
  wall(WINDOW.maxX, 13, -1.6, 8);
  wall(WINDOW.minX, WINDOW.maxX, -1.6, WINDOW.bottom);
  wall(WINDOW.minX, WINDOW.maxX, WINDOW.top, 8);
  mesh(new T.PlaneGeometry(16, 11), sky, room, 3.1, 2.9, -6.1, false);

  const windowCentre = (WINDOW.minX + WINDOW.maxX) / 2;
  const width = WINDOW.maxX - WINDOW.minX;
  const windowHeight = WINDOW.top - WINDOW.bottom;
  const z = WALL_Z + 0.075;
  for (const x of [WINDOW.minX, WINDOW.maxX]) {
    box(room, [0.19, windowHeight + 0.13, 0.24], darkOak, [x, WINDOW.bottom + windowHeight / 2, z], false);
    box(room, [0.066, windowHeight + 0.25, 0.25], oak, [x - 0.075, WINDOW.bottom + windowHeight / 2, z + 0.08], false);
  }
  box(room, [width + 0.44, 0.16, 0.55], oak, [windowCentre, WINDOW.bottom - 0.05, z + 0.07]);
  box(room, [width + 0.21, 0.14, 0.23], darkOak, [windowCentre, WINDOW.top + 0.022, z], false);
  box(room, [width - 0.07, 0.09, 0.15], darkOak, [windowCentre, 4.83, z - 0.04], false);

  // One open, hinged casement leaves a clear view of the branch outside.
  const casement = new T.Group();
  room.add(casement);
  casement.position.set(WINDOW.maxX - 0.12, WINDOW.bottom + 0.04, z + 0.02);
  casement.rotation.y = -0.39;
  const sashWidth = 1.17;
  const sashHeight = 3.54;
  for (const x of [0, -sashWidth, -sashWidth / 2]) {
    box(casement, [x === -sashWidth / 2 ? 0.048 : 0.085, sashHeight, 0.088], darkOak, [x, sashHeight / 2, 0.015], false);
  }
  for (const y of [0.04, 1.21, 2.36, sashHeight]) {
    box(casement, [sashWidth + 0.04, 0.054, 0.084], oak, [-sashWidth / 2, y, 0.017], false);
  }
  box(casement, [0.044, 0.22, 0.062], palette.brass, [-sashWidth - 0.052, 1.52, 0.06], false);

  const boards = [-0.985, -0.368, 0.249, 0.866, 1.483];
  const warmedOak = oak.clone();
  warmedOak.color.set("#cba886");
  for (const [i, z] of boards.entries()) {
    const top = box(room, [5.58, 0.18, 0.613], i % 3 === 0 ? warmedOak : oak, [0.11, 0, z]);
    top.receiveShadow = true;
  }
  box(room, [5.58, 0.21, 0.17], darkOak, [0.115, -0.13, 1.78]);
  box(room, [5.62, 0.047, 0.061], oak, [0.115, -0.026, 1.887]);
  for (const x of [-2.22, 2.49]) box(room, [0.25, 1.28, 0.31], darkOak, [x, -0.75, 1.37]);
  const ground = mesh(new T.PlaneGeometry(32, 25), software ? new T.MeshBasicMaterial({ color: "#cbbbad", toneMapped: false }) : new T.MeshStandardMaterial({ color: "#b6a28d", roughness: 0.99 }), room, 0, -1.37, 0);
  ground.rotation.x = -Math.PI / 2;

  const bark = new T.MeshStandardMaterial({ color: "#5a483c", roughness: 0.91 });
  const twig = new T.MeshStandardMaterial({ color: "#806354", roughness: 0.87 });
  const canopy = new T.Group();
  room.add(canopy);
  canopy.position.set(-0.35, -0.62, 0);
  const vec = (x: number, y: number, z: number) => new T.Vector3(x, y, z);
  const main = [
    vec(6.0, 0.9, -4.11), vec(5.58, 2.7, -3.96), vec(4.95, 3.64, -3.84),
    vec(3.75, 4.57, -3.76), vec(2.49, 4.99, -3.50), vec(1.43, 4.88, -3.34),
  ];
  main.slice(1).forEach((point, i) => surfaceAlong(canopy, main[i], point, 0.136 - i * 0.021, 0.121 - i * 0.022, bark));
  const twigs = [
    [main[2], vec(4.25, 3.78, -3.53), vec(3.52, 3.54, -3.36), vec(2.82, 3.68, -3.24)],
    [main[2], vec(5.1, 4.57, -3.85), vec(4.94, 5.27, -3.68), vec(4.43, 5.77, -3.35)],
    [main[3], vec(3.76, 5.05, -3.74), vec(3.45, 5.55, -3.62), vec(2.85, 5.79, -3.30)],
    [main[4], vec(2.21, 4.47, -3.20), vec(1.59, 4.22, -3.22), vec(0.96, 4.36, -3.17)],
    [main[1], vec(4.85, 2.84, -3.78), vec(4.22, 2.67, -3.66), vec(3.86, 2.87, -3.57)],
    [main[3], vec(3.62, 4.24, -3.39), vec(3.02, 4.16, -3.33), vec(2.62, 4.22, -3.17)],
  ];
  twigs.forEach((branch) => branch.slice(1).forEach((point, i) =>
    surfaceAlong(canopy, branch[i], point, 0.049 - i * 0.014, 0.038 - i * 0.017, twig)));
  batchFixedParts(canopy, canopy.children.filter((part): part is T.Mesh => part instanceof T.Mesh));
  const leafMat = software ? new T.MeshBasicMaterial({ color: "#e8ead6", side: T.DoubleSide, toneMapped: false }) : new T.MeshStandardMaterial({ color: "#ffffff", roughness: 0.86, side: T.DoubleSide });
  const petalMat = software ? new T.MeshBasicMaterial({ color: "#fff6ec", side: T.DoubleSide, toneMapped: false }) : new T.MeshStandardMaterial({ color: "#ffffff", roughness: 0.8, side: T.DoubleSide });
  const leafShape = foliageShape(false);
  const petalShape = foliageShape(true);
  const random = randomGenerator(411);
  const leaves = new T.InstancedMesh(leafShape, leafMat, 132);
  const blossoms = new T.InstancedMesh(petalShape, petalMat, 230);
  canopy.add(leaves, blossoms);
  const dummy = new T.Object3D();
  const leafColours = ["#718d4d", "#435f3c", "#8c9d50", "#597243", "#a3ab63"];
  const blossomColours = ["#f1cfca", "#f7e0d8", "#e5a8ad", "#ffede1"];
  const clusters = twigs.flatMap((branch) => branch.slice(1));
  for (let i = 0; i < leaves.count; i += 1) {
    const spot = clusters[i % clusters.length];
    dummy.position.copy(spot).add(vec((random() - 0.5) * 0.59, (random() - 0.5) * 0.56, (random() - 0.5) * 0.42));
    dummy.rotation.set((random() - 0.5) * 2.1, (random() - 0.5) * 2.4, random() * Math.PI * 2);
    dummy.scale.setScalar(0.14 + random() * 0.24);
    dummy.updateMatrix();
    leaves.setMatrixAt(i, dummy.matrix);
    leaves.setColorAt(i, new T.Color(leafColours[i % leafColours.length]));
  }
  const clusterOrigin = new T.Vector3();
  for (let i = 0; i < blossoms.count; i += 1) {
    if (i % 5 === 0) {
      const spot = clusters[Math.floor(random() * clusters.length)];
      clusterOrigin.copy(spot).add(vec((random() - 0.5) * 0.50, (random() - 0.5) * 0.45, (random() - 0.5) * 0.38));
    }
    dummy.position.copy(clusterOrigin);
    dummy.rotation.set(0.12, 0.30, i % 5 * Math.PI * 2 / 5 + Math.floor(i / 5) * 0.6);
    dummy.scale.setScalar(0.092 + random() * 0.065);
    dummy.updateMatrix();
    blossoms.setMatrixAt(i, dummy.matrix);
    blossoms.setColorAt(i, new T.Color(blossomColours[i % blossomColours.length]));
  }
  const loosePetals = new T.InstancedMesh(petalShape, petalMat, 9);
  const looseLeaves = new T.InstancedMesh(leafShape, leafMat, 4);
  loosePetals.frustumCulled = false;
  looseLeaves.frustumCulled = false;
  scene.add(loosePetals, looseLeaves);
  for (let i = 0; i < loosePetals.count; i += 1) loosePetals.setColorAt(i, new T.Color(blossomColours[i % 4]));
  for (let i = 0; i < looseLeaves.count; i += 1) looseLeaves.setColorAt(i, new T.Color(leafColours[i % 5]));

  // Faint leaf-patterned occlusion on the plaster stays behind the mechanism.
  const leafShadow = artTexture(512, 448, (ctx) => {
    const rand = randomGenerator(610);
    ctx.fillStyle = "rgba(83,64,49,0.20)";
    ctx.filter = "blur(5px)";
    ctx.strokeStyle = "rgba(83,64,49,0.18)";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(488, 82);
    ctx.bezierCurveTo(360, 124, 246, 205, 105, 343);
    ctx.moveTo(389, 126);
    ctx.quadraticCurveTo(277, 118, 223, 65);
    ctx.moveTo(305, 183);
    ctx.quadraticCurveTo(290, 254, 221, 313);
    ctx.stroke();
    for (let i = 0; i < 58; i += 1) {
      const x = 70 + rand() * 364;
      const y = 58 + rand() * 320;
      ctx.beginPath();
      ctx.ellipse(x, y, 6 + rand() * 20, 3 + rand() * 8, rand() * 6.28, 0, Math.PI * 2);
      ctx.fill();
    }
  });
  const wallShadows = mesh(new T.PlaneGeometry(5.6, 4.9),
    new T.MeshBasicMaterial({ map: leafShadow, transparent: true, depthWrite: false, opacity: 0.58 }),
    room, -2.17, 3.55, WALL_Z + 0.106, false);

  const stationary: T.Mesh[] = [];
  room.traverse((part) => {
    if (part instanceof T.Mesh && part !== wallShadows && !canopy.getObjectById(part.id)) stationary.push(part);
  });
  batchFixedParts(room, stationary);

  const hemisphere = new T.HemisphereLight("#fff6e7", "#887369", 1.51);
  const morning = new T.DirectionalLight("#ffdfac", 3.55);
  morning.position.set(3.45, 6.8, 3.30);
  morning.target.position.set(0, 1.48, -0.35);
  morning.castShadow = true;
  morning.shadow.mapSize.set(1024, 1024);
  const volume = morning.shadow.camera;
  volume.left = -3.7; volume.right = 3.7; volume.top = 3.9; volume.bottom = -3.1;
  volume.near = 0.5; volume.far = 15;
  morning.shadow.normalBias = 0.027;
  morning.shadow.bias = -0.00014;
  morning.shadow.radius = 3;
  const skylight = new T.DirectionalLight("#e8efdf", 1.63);
  skylight.position.set(4.1, 3.85, -3.40);
  const fill = new T.DirectionalLight("#e4e9ff", 0.52);
  fill.position.set(-4.3, 4.2, 5.2);
  scene.add(hemisphere, morning, morning.target, skylight);
  if (!software) scene.add(fill);

  function updateFoliage(time: number, high: boolean, reduced: boolean) {
    const t = reduced ? 1.2 : time;
    canopy.rotation.set(0, 0, 0.007 * Math.sin(t * 0.42));
    for (const group of [loosePetals, looseLeaves]) {
      group.count = high ? (group === loosePetals ? 9 : 4) : (group === loosePetals ? 4 : 1);
      for (let i = 0; i < group.count; i += 1) {
        const isPetal = group === loosePetals;
        const life = ((t * (0.10 + (i % 3) * 0.025) + i * 0.157 + (isPetal ? 0 : 0.32)) % 1);
        dummy.position.set(4.05 - life * 2.05 + 0.35 * Math.sin(t * 0.57 + i),
          4.42 - life * (2.45 + (i % 3) * 0.24), -1.70 + 0.32 * Math.cos(t * 0.79 + i) + (i % 3) * 0.38);
        dummy.rotation.set(t * (0.59 + i * 0.16) + i, Math.cos(t * 0.73 + i) * 1.6, t * (0.49 + i * 0.12));
        dummy.scale.setScalar(Math.min(1, life * 13, (1 - life) * 12) * (isPetal ? 0.10 : 0.18));
        dummy.updateMatrix();
        group.setMatrixAt(i, dummy.matrix);
      }
      group.instanceMatrix.needsUpdate = true;
    }
    wallShadows.visible = high;
    wallShadows.position.y = 3.53 + 0.067 * Math.cos(t * 0.55);
    wallShadows.rotation.z = 0.022 * Math.sin(t * 0.41);
  }

  return { morning, updateFoliage };
}
