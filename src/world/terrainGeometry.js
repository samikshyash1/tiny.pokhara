import { BufferAttribute, BufferGeometry, Color, MathUtils, ShaderChunk } from 'three';

// Thin valley haze separates nearby ridgelines while leaving high peaks visible.
export function terrainHaze(shader) {
  shader.fragmentShader = shader.fragmentShader.replace('#include <fog_fragment>',
    ShaderChunk.fog_fragment.replace('gl_FragColor.rgb = mix', `
      fogFactor = max(fogFactor, .16 * smoothstep(250., 3500., vFogDepth) + .19 * smoothstep(3100., 12500., vFogDepth));
      gl_FragColor.rgb = mix`));
}

export function terrainGeometry({ minX, minZ, dx, dz, columns, rows, heights }, alpine = false) {
  const vertices = new Float32Array(heights.length * 3);
  const colors = new Float32Array(vertices.length);
  const indices = new Uint32Array(columns * rows * 6);
  const valley = new Color('#a7b96b');
  const woods = new Color('#296342');
  const ridge = new Color('#568749');
  const rock = new Color('#877d70');
  const slate = new Color('#536580');
  const snow = new Color('#f6faff');
  const color = new Color();
  for (let row = 0; row <= rows; row++) {
    for (let column = 0; column <= columns; column++) {
      const index = row * (columns + 1) + column;
      const offset = index * 3;
      vertices.set([minX + column * dx, heights[index], minZ + row * dz], offset);
      color.copy(valley).lerp(woods, Math.min(1, Math.max(0, heights[index] / 330)));
      color.lerp(ridge, Math.min(0.65, Math.max(0, (heights[index] - 550) / 760)));
      const east = heights[index + (column < columns ? 1 : 0)];
      const west = heights[index - (column > 0 ? 1 : 0)];
      const north = heights[index - (row > 0 ? columns + 1 : 0)];
      const south = heights[index + (row < rows ? columns + 1 : 0)];
      const slope = Math.hypot((east - west) / (2 * dx), (south - north) / (2 * dz));
      color.lerp(rock, Math.min(.58, Math.max(0, (slope - .24) * .65)));
      // Keep the elevation mesh intact. Vary vegetation and exposed rock at two scales.
      const grain = (Math.imul(index ^ (row * 193), 1597334677) >>> 0) / 4294967296 - .5;
      const patch = Math.sin(column * .38 + Math.cos(row * .24) * 3) * Math.cos(row * .43);
      const h = heights[index];
      color.multiplyScalar(1 + (.26 * grain + .15 * patch) * MathUtils.smoothstep(h, 15, 230));
      if (alpine) {
        color.lerp(slate, MathUtils.smoothstep(h, 1050, 3100));
        const snowline = 3500 + 1150 * slope + 440 * grain + 165 * patch;
        color.lerp(snow, MathUtils.smoothstep(h, snowline - 350, snowline + 300));
      }
      colors.set([color.r, color.g, color.b], offset);
      if (row < rows && column < columns) {
        const below = index + columns + 1;
        indices.set([index, below, index + 1, index + 1, below, below + 1], (row * columns + column) * 6);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(vertices, 3));
  geometry.setAttribute('color', new BufferAttribute(colors, 3));
  geometry.setIndex(new BufferAttribute(indices, 1));
  geometry.computeVertexNormals();
  return geometry;
}

// Traverse only cells crossed in X/Z. The triangle order matches terrainGeometry.
export function terrainHit(terrain, ray, near, far, scratch) {
  const { minX, minZ, maxX, maxZ, columns, rows, dx, dz, heights } = terrain;
  const { origin, direction } = ray;
  let enter = near, exit = far;
  for (const [o, d, low, high] of [[origin.x, direction.x, minX, maxX], [origin.z, direction.z, minZ, maxZ]]) {
    if (!d) {
      if (o < low || o > high) return null;
      continue;
    }
    const first = (low - o) / d, second = (high - o) / d;
    enter = Math.max(enter, Math.min(first, second));
    exit = Math.min(exit, Math.max(first, second));
  }
  if (enter > exit) return null;

  const col = (x) => Math.max(0, Math.min(columns - 1, Math.floor((x - minX) / dx)));
  const row = (z) => Math.max(0, Math.min(rows - 1, Math.floor((z - minZ) / dz)));
  const [a, b, c, d, hit, other] = scratch;
  let i = col(origin.x + direction.x * enter);
  let j = row(origin.z + direction.z * enter);
  const sx = Math.sign(direction.x), sz = Math.sign(direction.z);
  while (i >= 0 && i < columns && j >= 0 && j < rows && enter <= exit) {
    const x = minX + i * dx, z = minZ + j * dz;
    const above = j * (columns + 1) + i, below = above + columns + 1;
    a.set(x, heights[above], z);
    b.set(x, heights[below], z + dz);
    c.set(x + dx, heights[above + 1], z);
    d.set(x + dx, heights[below + 1], z + dz);
    const first = ray.intersectTriangle(a, b, c, true, hit);
    const second = ray.intersectTriangle(c, b, d, true, other);
    const candidate = first && second
      ? (first.distanceToSquared(origin) <= second.distanceToSquared(origin) ? first : second)
      : first ?? second;
    if (candidate) {
      const distance = candidate.distanceTo(origin);
      if (distance >= near && distance <= far) return { distance, point: candidate.clone() };
    }

    const tx = sx ? (x + (sx > 0 ? dx : 0) - origin.x) / direction.x : Infinity;
    const tz = sz ? (z + (sz > 0 ? dz : 0) - origin.z) / direction.z : Infinity;
    if (!sx && !sz) break;
    if (tx <= tz) i += sx;
    if (tz <= tx) j += sz;
    enter = Math.min(tx, tz);
  }
  return null;
}
