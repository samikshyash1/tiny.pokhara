import { BufferAttribute, BufferGeometry, Color } from 'three';

export function terrainGeometry({ minX, minZ, dx, dz, columns, rows, heights }) {
  const vertices = new Float32Array(heights.length * 3);
  const colors = new Float32Array(vertices.length);
  const indices = new Uint32Array(columns * rows * 6);
  const valley = new Color('#a3a77a');
  const woods = new Color('#557950');
  const ridge = new Color('#8e9b6e');
  const rock = new Color('#9b957a');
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
