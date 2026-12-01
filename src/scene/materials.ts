import * as T from "three";

export function randomGenerator(seed: number) {
  return () => {
    seed += 0x6d2b79f5;
    let bits = Math.imul(seed ^ (seed >>> 15), seed | 1);
    bits ^= bits + Math.imul(bits ^ (bits >>> 7), bits | 61);
    return ((bits ^ (bits >>> 14)) >>> 0) / 4294967296;
  };
}

export function artTexture(width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas 2D is unavailable");
  draw(context);
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function oakTexture(base: string, seed: number) {
  const random = randomGenerator(seed);
  return artTexture(768, 384, (ctx) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, 768, 384);
    for (let line = 0; line < 1480; line += 1) {
      const y = random() * 384;
      const phase = random() * Math.PI * 2;
      const width = random() * 1.3 + 0.25;
      ctx.lineWidth = width;
      ctx.strokeStyle = random() < 0.63
        ? `rgba(38,20,12,${random() * 0.18})`
        : `rgba(255,219,164,${random() * 0.23})`;
      ctx.beginPath();
      for (let x = 0; x < 790; x += 19) {
        const knot = Math.exp(-((x - 495) ** 2) / 9000) * Math.exp(-((y - 161) ** 2) / 1100);
        const shift = Math.sin(x * 0.013 + phase) * 2.3 + knot * (y - 161) * 0.56;
        if (x === 0) ctx.moveTo(x, y + shift);
        else ctx.lineTo(x, y + shift);
      }
      ctx.stroke();
    }
    for (let i = 0; i < 4200; i += 1) {
      ctx.fillStyle = random() < 0.6 ? "rgba(48,30,19,0.12)" : "rgba(255,232,198,0.12)";
      ctx.fillRect(random() * 768, random() * 384, random() * 4 + 0.5, 0.6);
    }
  });
}

export function materials() {
  const chestnut = oakTexture("#a16b41", 17);
  const oak = oakTexture("#b98b61", 32);
  return {
    wheel: new T.MeshStandardMaterial({ map: chestnut, roughness: 0.53, color: "#c2a38a" }),
    wheelEdge: new T.MeshStandardMaterial({ map: chestnut, roughness: 0.64, color: "#70513c" }),
    oak: new T.MeshStandardMaterial({ map: oak, roughness: 0.65, color: "#dcb38a" }),
    oakDark: new T.MeshStandardMaterial({ map: oak, roughness: 0.64, color: "#997151" }),
    brass: new T.MeshStandardMaterial({ color: "#c49a50", metalness: 0.79, roughness: 0.31 }),
    brightBrass: new T.MeshStandardMaterial({ color: "#eaca83", metalness: 0.70, roughness: 0.25 }),
    darkBrass: new T.MeshStandardMaterial({ color: "#927043", metalness: 0.64, roughness: 0.43 }),
    steel: new T.MeshStandardMaterial({ color: "#a8afad", metalness: 0.86, roughness: 0.33 }),
    darkSteel: new T.MeshStandardMaterial({ color: "#454748", metalness: 0.71, roughness: 0.45 }),
    teal: new T.MeshStandardMaterial({ color: "#365650", metalness: 0.22, roughness: 0.41 }),
    enamel: new T.MeshStandardMaterial({ color: "#233d39", roughness: 0.36, metalness: 0.08 }),
    rope: new T.MeshStandardMaterial({ color: "#cdb48a", roughness: 0.94 }),
    braidLight: new T.MeshStandardMaterial({ color: "#e3c99b", roughness: 0.95 }),
    braidDark: new T.MeshStandardMaterial({ color: "#977859", roughness: 0.91 }),
    outerIndex: new T.MeshStandardMaterial({ color: "#f1bf67", emissive: "#bd7e26", emissiveIntensity: 0.32, metalness: 0.32, roughness: 0.33 }),
    innerIndex: new T.MeshStandardMaterial({ color: "#72d1bc", emissive: "#2c947e", emissiveIntensity: 0.33, metalness: 0.23, roughness: 0.4 }),
  };
}

export type Materials = ReturnType<typeof materials>;

export function mesh(geometry: T.BufferGeometry, material: T.Material | T.Material[], parent: T.Object3D,
  x = 0, y = 0, z = 0, shadows = true) {
  const part = new T.Mesh(geometry, material);
  part.position.set(x, y, z);
  part.castShadow = shadows;
  part.receiveShadow = shadows;
  parent.add(part);
  return part;
}

export function box(parent: T.Object3D, dims: [number, number, number], material: T.Material,
  xyz: [number, number, number], shadows = true) {
  return mesh(new T.BoxGeometry(...dims), material, parent, ...xyz, shadows);
}

export function spindle(parent: T.Object3D, front: number, back: number, depth: number, material: T.Material,
  xyz: [number, number, number], segments = 40) {
  const part = mesh(new T.CylinderGeometry(front, back, depth, segments, 1), material, parent, ...xyz);
  part.rotation.x = Math.PI / 2;
  return part;
}

export function surfaceAlong(parent: T.Object3D, from: T.Vector3, to: T.Vector3, startRadius: number, endRadius: number,
  material: T.Material, segments = 12) {
  const direction = to.clone().sub(from);
  const part = mesh(new T.CylinderGeometry(endRadius, startRadius, direction.length(), segments), material, parent);
  part.position.copy(from).addScaledVector(direction, 0.5);
  part.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), direction.normalize());
  return part;
}

export function ring(parent: T.Object3D, profile: [number, number][], material: T.Material, z: number, segments = 96) {
  const geometry = new T.LatheGeometry(profile.map(([r, depth]) => new T.Vector2(r, depth)), segments);
  // The lathe axis maps to screen-depth. This orientation keeps the exposed face in front.
  const part = mesh(geometry, material, parent, 0, 0, z);
  part.rotation.x = Math.PI / 2;
  return part;
}

/** Batch fixed parts that share material and shadow flags. Animated parts keep their own transforms. */
export function batchFixedParts(parent: T.Group, parts: T.Mesh[]) {
  parent.updateWorldMatrix(true, true);
  const worldToParent = new T.Matrix4().copy(parent.matrixWorld).invert();
  const groups = new Map<string, T.Mesh[]>();
  for (const part of parts) {
    if (part instanceof T.InstancedMesh || Array.isArray(part.material)) continue;
    const key = `${part.material.uuid}:${part.castShadow}:${part.receiveShadow}`;
    const list = groups.get(key) ?? [];
    list.push(part);
    groups.set(key, list);
  }
  for (const group of groups.values()) {
    if (group.length < 2) continue;
    const first = group[0];
    const matrix = new T.Matrix4();
    const geometry = new T.BufferGeometry();
    const positions: number[] = [];
    const normals: number[] = [];
    const uvs: number[] = [];
    for (const part of group) {
      const original = part.geometry as T.BufferGeometry;
      const copy = original.index ? original.toNonIndexed() : original.clone();
      copy.applyMatrix4(matrix.copy(worldToParent).multiply(part.matrixWorld));
      const pos = copy.getAttribute("position");
      const norm = copy.getAttribute("normal");
      const uv = copy.getAttribute("uv");
      for (let i = 0; i < pos.count; i += 1) {
        positions.push(pos.getX(i), pos.getY(i), pos.getZ(i));
        normals.push(norm.getX(i), norm.getY(i), norm.getZ(i));
        uvs.push(uv.getX(i), uv.getY(i));
      }
      copy.dispose();
      original.dispose();
      part.removeFromParent();
    }
    geometry.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
    geometry.setAttribute("normal", new T.Float32BufferAttribute(normals, 3));
    geometry.setAttribute("uv", new T.Float32BufferAttribute(uvs, 2));
    const part = mesh(geometry, first.material, parent);
    part.castShadow = first.castShadow;
    part.receiveShadow = first.receiveShadow;
  }
}
