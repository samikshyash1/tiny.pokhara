export function terrarium(red, green, blue) {
  return red * 256 + green + blue / 256 - 32768;
}

export function createHeightSampler({ minX, minZ, columns, rows, dx, dz, heights }) {
  // Interpolate the same triangles as the rendered mesh when placing roads and buildings.
  return (x, z) => {
    const u = Math.min(columns, Math.max(0, (x - minX) / dx));
    const v = Math.min(rows, Math.max(0, (z - minZ) / dz));
    const column = Math.min(columns - 1, Math.floor(u));
    const row = Math.min(rows - 1, Math.floor(v));
    const a = row * (columns + 1) + column;
    const b = a + columns + 1;
    const s = u - column;
    const t = v - row;
    return s + t <= 1
      ? heights[a] * (1 - s - t) + heights[a + 1] * s + heights[b] * t
      : heights[b + 1] * (s + t - 1) + heights[b] * (1 - s) + heights[a + 1] * (1 - t);
  };
}
