/**
 * EngineGeometry — Procedural 3D engine geometry generation.
 * All geometry is generated in code. No external model files.
 *
 * Returns flat arrays of positions and normals (interleaved per-vertex),
 * plus an index buffer for triangulation.
 *
 * Vertex budget target: ~8,000–12,000 vertices for Intel HD 4400.
 */

export interface MeshData {
  positions: number[]; // xyz per vertex
  normals: number[];   // xyz per vertex
  indices: number[];   // triangle indices
}

/**
 * Generate a box (cuboid) centered at origin with given dimensions.
 * 24 vertices (4 per face), 12 triangles.
 */
export function makeBox(
  cx: number, cy: number, cz: number,
  w: number, h: number, d: number,
): MeshData {
  const hw = w / 2, hh = h / 2, hd = d / 2;
  const x0 = cx - hw, x1 = cx + hw;
  const y0 = cy - hh, y1 = cy + hh;
  const z0 = cz - hd, z1 = cz + hd;

  // 6 faces, each 4 vertices + 2 triangles
  // face: [nx,ny,nz, x,y,z, nx,ny,nz]
  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];

  const faces: [number, number, number][][] = [
    // +X face
    [[1,0,0], [x1,y0,z0],[x1,y1,z0],[x1,y1,z1],[x1,y0,z1]],
    // -X face
    [[-1,0,0],[x0,y0,z1],[x0,y1,z1],[x0,y1,z0],[x0,y0,z0]],
    // +Y face
    [[0,1,0], [x0,y1,z0],[x1,y1,z0],[x1,y1,z1],[x0,y1,z1]],
    // -Y face
    [[0,-1,0],[x0,y0,z1],[x1,y0,z1],[x1,y0,z0],[x0,y0,z0]],
    // +Z face
    [[0,0,1], [x0,y0,z1],[x1,y0,z1],[x1,y1,z1],[x0,y1,z1]],
    // -Z face
    [[0,0,-1],[x1,y0,z0],[x0,y0,z0],[x0,y1,z0],[x1,y1,z0]],
  ];

  faces.forEach((face) => {
    const base = positions.length / 3;
    const [n, v0, v1, v2, v3] = face as [number, number, number][] & [number[], number[], number[], number[], number[]];
    const [nx, ny, nz] = n;
    for (const v of [v0, v1, v2, v3]) {
      positions.push(v[0], v[1], v[2]);
      normals.push(nx, ny, nz);
    }
    indices.push(base, base+1, base+2, base, base+2, base+3);
  });

  return { positions, normals, indices };
}

/**
 * Generate a cylinder (open-ended) with given radius, height, and radial segments.
 * Axis aligned along Y by default; position via cx, cy, cz.
 */
export function makeCylinder(
  cx: number, cy: number, cz: number,
  radius: number, height: number,
  segments: number,
  axis: 'x' | 'y' | 'z' = 'y',
): MeshData {
  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];

  const half = height / 2;
  for (let i = 0; i <= segments; i++) {
    const theta = (i / segments) * Math.PI * 2;
    const c = Math.cos(theta), s = Math.sin(theta);

    let nx: number, ny: number, nz: number;
    let by0: number, by1: number, by2: number;
    let ty0: number, ty1: number, ty2: number;

    if (axis === 'y') {
      nx = c; ny = 0; nz = s;
      by0 = cx + c * radius; by1 = cy - half; by2 = cz + s * radius;
      ty0 = cx + c * radius; ty1 = cy + half; ty2 = cz + s * radius;
    } else if (axis === 'x') {
      nx = 0; ny = c; nz = s;
      by0 = cx - half; by1 = cy + c * radius; by2 = cz + s * radius;
      ty0 = cx + half; ty1 = cy + c * radius; ty2 = cz + s * radius;
    } else {
      nx = c; ny = s; nz = 0;
      by0 = cx + c * radius; by1 = cy + s * radius; by2 = cz - half;
      ty0 = cx + c * radius; ty1 = cy + s * radius; ty2 = cz + half;
    }

    positions.push(by0, by1, by2);
    normals.push(nx, ny, nz);
    positions.push(ty0, ty1, ty2);
    normals.push(nx, ny, nz);
  }

  for (let i = 0; i < segments; i++) {
    const b0 = i * 2;
    const b1 = (i + 1) * 2;
    indices.push(b0, b0 + 1, b1, b0, b1, b1 + 1);
  }

  return { positions, normals, indices };
}

/**
 * Generate a ring (torus-like cross-section) — used for pulleys, gaskets.
 */
export function makeRing(
  cx: number, cy: number, cz: number,
  innerR: number, outerR: number, height: number,
  segments: number,
  axis: 'x' | 'y' | 'z' = 'x',
): MeshData {
  // Approximate with two cylinders (outer and inner) + top/bottom discs
  const outer = makeCylinder(cx, cy, cz, outerR, height, segments, axis);
  const inner = makeCylinder(cx, cy, cz, innerR, height, segments, axis);
  return {
    positions: [...outer.positions, ...inner.positions],
    normals: [...outer.normals, ...inner.normals],
    indices: [...outer.indices, ...inner.indices],
  };
}

/**
 * Generate a cone (tapered cylinder) — used for bolts, spark plugs.
 */
export function makeCone(
  cx: number, cy: number, cz: number,
  baseR: number, topR: number, height: number,
  segments: number,
  axis: 'x' | 'y' | 'z' = 'y',
): MeshData {
  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];

  const half = height / 2;
  const slope = (topR - baseR) / height;
  // Normal for a cone: tilt = atan(slope) from axis
  const tilt = Math.atan(slope);

  for (let i = 0; i <= segments; i++) {
    const theta = (i / segments) * Math.PI * 2;
    const c = Math.cos(theta), s = Math.sin(theta);

    const r0 = baseR, r1 = topR;
    // bottom ring
    let p0x: number, p0y: number, p0z: number;
    let p1x: number, p1y: number, p1z: number;

    if (axis === 'y') {
      p0x = cx + c * r0; p0y = cy - half; p0z = cz + s * r0;
      p1x = cx + c * r1; p1y = cy + half; p1z = cz + s * r1;
    } else if (axis === 'x') {
      p0x = cx - half; p0y = cy + c * r0; p0z = cz + s * r0;
      p1x = cx + half; p1y = cy + c * r1; p1z = cz + s * r1;
    } else {
      p0x = cx + c * r0; p0y = cy + s * r0; p0z = cz - half;
      p1x = cx + c * r1; p1y = cy + s * r1; p1z = cz + half;
    }

    positions.push(p0x, p0y, p0z);
    positions.push(p1x, p1y, p1z);

    // Normal tilted toward axis
    let nx: number, ny: number, nz: number;
    if (axis === 'y') {
      nx = c * Math.cos(tilt); ny = Math.sin(tilt); nz = s * Math.cos(tilt);
    } else if (axis === 'x') {
      nx = -Math.sin(tilt); ny = c * Math.cos(tilt); nz = s * Math.cos(tilt);
    } else {
      nx = c * Math.cos(tilt); ny = s * Math.cos(tilt); nz = Math.sin(tilt);
    }
    normals.push(nx, ny, nz);
    normals.push(nx, ny, nz);
  }

  for (let i = 0; i < segments; i++) {
    const b0 = i * 2;
    const b1 = (i + 1) * 2;
    indices.push(b0, b0+1, b1, b0, b1, b1+1);
  }

  return { positions, normals, indices };
}

/**
 * Combine multiple meshes into one.
 */
export function mergeMeshes(...meshes: MeshData[]): MeshData {
  let offset = 0;
  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];

  for (const m of meshes) {
    positions.push(...m.positions);
    normals.push(...m.normals);
    for (const idx of m.indices) {
      indices.push(idx + offset);
    }
    offset += m.positions.length / 3;
  }

  return { positions, normals, indices };
}

/**
 * Build the complete procedural inline-4 engine.
 * Coordinate system: Y up, X right, Z toward viewer.
 * Engine is roughly 3.0 × 2.0 × 1.8 units, centered at origin.
 */
export function buildEngine(): MeshData {
  const parts: MeshData[] = [];

  // === ENGINE BLOCK (main body) ===
  // Lower block: graphite
  parts.push(makeBox(0, -0.3, 0, 2.4, 1.0, 1.4));

  // === CYLINDER HEAD ===
  // Head casting: slightly wider, aluminum
  parts.push(makeBox(0, 0.35, 0, 2.5, 0.5, 1.5));

  // === VALVE COVER ===
  // Top of head: dark steel
  parts.push(makeBox(0, 0.7, 0, 2.2, 0.25, 1.2));

  // === INTAKE MANIFOLD ===
  // 4 intake runners on top-left side
  for (let i = 0; i < 4; i++) {
    const x = -0.75 + i * 0.5;
    // Runner tube (cylinder along Z)
    parts.push(makeCylinder(x, 0.85, -0.3, 0.09, 0.45, 12, 'z'));
    // Runner base (small box)
    parts.push(makeBox(x, 0.78, -0.1, 0.16, 0.1, 0.14));
  }
  // Intake plenum (top box)
  parts.push(makeBox(0, 1.0, -0.3, 2.0, 0.3, 0.5));

  // === EXHAUST MANIFOLD ===
  // 4 exhaust ports on right side
  for (let i = 0; i < 4; i++) {
    const x = -0.75 + i * 0.5;
    parts.push(makeCylinder(x, 0.1, 0.65, 0.07, 0.4, 10, 'z'));
    parts.push(makeBox(x, 0.05, 0.8, 0.14, 0.08, 0.12));
  }

  // === PISTON / CYLINDER BORES (visible on top of head) ===
  for (let i = 0; i < 4; i++) {
    const x = -0.75 + i * 0.5;
    // Cylinder bore opening (dark ring)
    parts.push(makeRing(x, 0.62, 0, 0.1, 0.14, 0.06, 12, 'y'));
    // Piston top (small cylinder)
    parts.push(makeCylinder(x, 0.65, 0, 0.1, 0.08, 10, 'y'));
    // Spark plug (small cone)
    parts.push(makeCone(x + 0.15, 0.72, 0, 0.03, 0.01, 0.12, 6, 'y'));
  }

  // === CRANKSHAFT PULLEY (front) ===
  // Large pulley disc on front face
  parts.push(makeCylinder(0.95, -0.3, 0, 0.35, 0.08, 20, 'x'));
  // Pulley ring
  parts.push(makeRing(0.95, -0.3, 0, 0.28, 0.35, 0.08, 20, 'x'));
  // Center bearing
  parts.push(makeCylinder(1.05, -0.3, 0, 0.08, 0.12, 10, 'x'));

  // === FLYWHEEL (rear) ===
  parts.push(makeCylinder(-1.0, -0.3, 0, 0.3, 0.06, 16, 'x'));

  // === OIL PAN ===
  // Lower sump
  parts.push(makeBox(0, -0.95, 0, 2.2, 0.3, 1.3));

  // === BELT PULLEY SYSTEM (front, below main pulley) ===
  // Small tensioner pulley
  parts.push(makeCylinder(0.9, -0.75, 0.1, 0.1, 0.06, 10, 'x'));
  // Alternator mount
  parts.push(makeCylinder(0.9, -0.75, -0.15, 0.12, 0.08, 12, 'x'));
  // Belt (thin box approximation)
  parts.push(makeBox(0.88, -0.5, 0, 0.02, 0.5, 0.02));

  // === BOLT DETAILS ===
  // Head bolts (8 small cylinders along head edges)
  for (let i = 0; i < 8; i++) {
    const x = -1.0 + i * 0.28;
    parts.push(makeCylinder(x, 0.68, 0.68, 0.03, 0.08, 6, 'z'));
    parts.push(makeCylinder(x, 0.68, -0.68, 0.03, 0.08, 6, 'z'));
  }

  // === COOLING HOSES (top) ===
  // Thermostat housing


  // Thermostat housing
  parts.push(makeCylinder(1.2, 0.2, 0.2, 0.08, 0.15, 8, 'z'));
  // Water pump
  parts.push(makeCylinder(1.1, -0.5, 0.4, 0.15, 0.1, 12, 'z'));
  // Radiator hose top
  parts.push(makeCylinder(0.8, 0.5, 0.7, 0.05, 0.2, 8, 'z'));
  // Radiator hose bottom
  parts.push(makeCylinder(0.8, -0.6, 0.7, 0.05, 0.2, 8, 'z'));

  // === ACCESSORY DRIVE (front) ===
  // Power steering pump
  parts.push(makeCylinder(1.0, -0.6, -0.3, 0.1, 0.08, 10, 'x'));

  // === MOUNTING LUGS ===
  for (let i = 0; i < 4; i++) {
    const x = -0.9 + i * 0.6;
    parts.push(makeCylinder(x, -1.1, 0.5, 0.04, 0.1, 6, 'z'));
    parts.push(makeCylinder(x, -1.1, -0.5, 0.04, 0.1, 6, 'z'));
  }

  // === CABLES / WIRE DETAILS (small thin cylinders on top) ===
  // Ignition coil pack
  parts.push(makeBox(-1.1, 0.5, 0.5, 0.15, 0.15, 0.3));
  // Wiring harness
  parts.push(makeCylinder(-1.0, 0.5, 0.65, 0.02, 0.4, 6, 'z'));

  const merged = mergeMeshes(...parts);
  return merged;
}
