/**
 * Bakes the landing page bunny into public/models/bunny.bin.
 *
 * The shape is a smooth blend of ellipsoids. The numbers below are the same ones used for the
 * "Bunny Body" shape blend in the Spline file, so change both together.
 *
 * Run from the frontend folder: node scripts/buildBunnyMesh.mjs
 *
 * File layout (little endian): uint32 vertexCount, uint32 indexCount,
 * int16 positions (x, y, z in 1/100 of a Spline unit), uint16 indices.
 */
import { writeFileSync } from 'node:fs';

const BLEND_RANGE = 22;
const CELL = 4.6;

// name, width, height, depth, x, y, z, rotation x (degrees), rotation z (degrees)
const PARTS = [
  ['Body', 120, 130, 140, 0, 62, -12, 0, 0],
  ['Chest', 90, 100, 80, 0, 78, 28, 0, 0],
  ['Head', 92, 84, 90, 0, 152, 38, 0, 0],
  ['Muzzle', 50, 38, 36, 0, 140, 76, 0, 0],
  ['CheekL', 44, 40, 40, -22, 140, 58, 0, 0],
  ['CheekR', 44, 40, 40, 22, 140, 58, 0, 0],
  ['EarL', 32, 124, 20, -26, 238, 18, -10, 9],
  ['EarR', 32, 124, 20, 26, 238, 18, -10, -9],
  ['HaunchL', 56, 80, 96, -48, 42, -12, 0, 0],
  ['HaunchR', 56, 80, 96, 48, 42, -12, 0, 0],
  ['FootL', 34, 22, 80, -46, 11, 34, 0, 0],
  ['FootR', 34, 22, 80, 46, 11, 34, 0, 0],
  ['PawL', 28, 64, 28, -20, 30, 62, 0, 0],
  ['PawR', 28, 64, 28, 20, 30, 62, 0, 0],
  ['Tail', 46, 46, 46, 0, 46, -88, 0, 0],
].map(([, w, h, d, x, y, z, rx, rz]) => {
  const a = (rx * Math.PI) / 180;
  const b = (rz * Math.PI) / 180;
  return { r: [w / 2, h / 2, d / 2], c: [x, y, z], ca: Math.cos(a), sa: Math.sin(a), cb: Math.cos(b), sb: Math.sin(b) };
});

/** Signed distance to one ellipsoid, after undoing its rotation (Euler XYZ, y is always 0). */
function ellipsoid(part, x, y, z) {
  const dx = x - part.c[0];
  const dy = y - part.c[1];
  const dz = z - part.c[2];
  const y1 = dy * part.ca + dz * part.sa;
  const lz = -dy * part.sa + dz * part.ca;
  const lx = dx * part.cb + y1 * part.sb;
  const ly = -dx * part.sb + y1 * part.cb;
  const [a, b, c] = part.r;
  const k0 = Math.hypot(lx / a, ly / b, lz / c);
  const k1 = Math.hypot(lx / (a * a), ly / (b * b), lz / (c * c));
  return k1 < 1e-9 ? -Math.min(a, b, c) : (k0 * (k0 - 1)) / k1;
}

function field(x, y, z) {
  let d = Infinity;
  for (const part of PARTS) {
    const e = ellipsoid(part, x, y, z);
    if (d === Infinity) {
      d = e;
      continue;
    }
    const h = Math.max(BLEND_RANGE - Math.abs(d - e), 0) / BLEND_RANGE;
    d = Math.min(d, e) - (h * h * BLEND_RANGE) / 4;
  }
  return d;
}

// Surface nets: one vertex per grid cell that the surface crosses
const min = [-96, -8, -128];
const max = [96, 316, 116];
const n = min.map((v, i) => Math.ceil((max[i] - v) / CELL) + 1);
const at = (i, j, k) => i + n[0] * (j + n[1] * k);
const values = new Float32Array(n[0] * n[1] * n[2]);
for (let k = 0; k < n[2]; k++)
  for (let j = 0; j < n[1]; j++)
    for (let i = 0; i < n[0]; i++)
      values[at(i, j, k)] = field(min[0] + i * CELL, min[1] + j * CELL, min[2] + k * CELL);

const cellVertex = new Int32Array(values.length).fill(-1);
const positions = [];
for (let k = 0; k < n[2] - 1; k++)
  for (let j = 0; j < n[1] - 1; j++)
    for (let i = 0; i < n[0] - 1; i++) {
      const sum = [0, 0, 0];
      let crossings = 0;
      const corner = (c) => values[at(i + (c & 1), j + ((c >> 1) & 1), k + ((c >> 2) & 1))];
      for (let c = 0; c < 8; c++)
        for (let axis = 0; axis < 3; axis++) {
          if (c & (1 << axis)) continue;
          const a = corner(c);
          const b = corner(c | (1 << axis));
          if (a < 0 === b < 0) continue;
          const t = a / (a - b);
          for (let q = 0; q < 3; q++) sum[q] += ((c >> q) & 1) + (q === axis ? t : 0);
          crossings++;
        }
      if (!crossings) continue;
      const p = [i, j, k].map((v, q) => min[q] + (v + sum[q] / crossings) * CELL);
      // Pull the vertex onto the exact surface
      for (let step = 0; step < 3; step++) {
        const e = 0.5;
        const g = [
          field(p[0] + e, p[1], p[2]) - field(p[0] - e, p[1], p[2]),
          field(p[0], p[1] + e, p[2]) - field(p[0], p[1] - e, p[2]),
          field(p[0], p[1], p[2] + e) - field(p[0], p[1], p[2] - e),
        ];
        const len2 = g[0] ** 2 + g[1] ** 2 + g[2] ** 2 || 1;
        const s = field(...p) / len2;
        for (let q = 0; q < 3; q++) p[q] -= g[q] * s;
      }
      cellVertex[at(i, j, k)] = positions.length / 3;
      positions.push(...p);
    }

const indices = [];
for (let k = 1; k < n[2] - 1; k++)
  for (let j = 1; j < n[1] - 1; j++)
    for (let i = 1; i < n[0] - 1; i++) {
      const inside = values[at(i, j, k)] < 0;
      const quads = [
        [at(i + 1, j, k), [i, j - 1, k - 1], [i, j, k - 1], [i, j, k], [i, j - 1, k]],
        [at(i, j + 1, k), [i - 1, j, k - 1], [i - 1, j, k], [i, j, k], [i, j, k - 1]],
        [at(i, j, k + 1), [i - 1, j - 1, k], [i, j - 1, k], [i, j, k], [i - 1, j, k]],
      ];
      for (const [next, ...cells] of quads) {
        if (inside === values[next] < 0) continue;
        const [a, b, c, d] = cells.map((q) => cellVertex[at(...q)]);
        if (inside) indices.push(a, b, c, a, c, d);
        else indices.push(a, c, b, a, d, c);
      }
    }

const vertexCount = positions.length / 3;
if (vertexCount > 65535) throw new Error(`Too many vertices for 16-bit indices: ${vertexCount}`);
const header = new Uint32Array([vertexCount, indices.length]);
const packed = Int16Array.from(positions, (v) => Math.round(v * 100));
const out = Buffer.concat([header, packed, Uint16Array.from(indices)].map((a) => Buffer.from(a.buffer)));
writeFileSync(new URL('../public/models/bunny.bin', import.meta.url), out);
console.log(`bunny.bin: ${vertexCount} vertices, ${indices.length / 3} triangles, ${(out.length / 1024).toFixed(0)} KB`);
