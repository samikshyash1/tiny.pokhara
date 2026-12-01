import {
  BufferGeometry, ExtrudeGeometry, Float32BufferAttribute, Path, Shape, ShapeGeometry,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

function shapeFor(rings) {
  const trace = (path, ring) => {
    ring.forEach(([x, z], index) => {
      if (index === 0) path.moveTo(x, -z);
      else path.lineTo(x, -z);
    });
    path.closePath();
    return path;
  };
  const shape = trace(new Shape(), rings[0]);
  shape.holes = rings.slice(1).map(ring => trace(new Path(), ring));
  return shape;
}

function positionsGeometry(positions) {
  if (!positions.length) return null;
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  return geometry;
}

export function buildingGeometry(buildings, terrain, paletteSize) {
  const groups = Array.from({ length: paletteSize }, () => []);
  for (const { rings, height, minHeight } of buildings) {
    const [x, z] = rings[0][0];
    // A level foundation is sunk slightly into the terrain to avoid floating downhill edges.
    const grade = Math.min(...rings[0].map(([px, pz]) => terrain.heightAt(px, pz)));
    const geometry = new ExtrudeGeometry(shapeFor(rings), { depth: height - minHeight + 0.6, bevelEnabled: false });
    geometry.rotateX(-Math.PI / 2);
    geometry.translate(0, grade + minHeight - 0.6, 0);
    geometry.clearGroups();
    const index = Math.abs(Math.imul(Math.round(x), 73856093) ^ Math.imul(Math.round(z), 19349663)) % paletteSize;
    groups[index].push(geometry);
  }
  return groups.map(group => {
    if (!group.length) return null;
    const combined = mergeGeometries(group);
    for (const geometry of group) geometry.dispose();
    return combined;
  });
}

const roadWidths = {
  motorway: 16, trunk: 12, primary: 10, secondary: 8, tertiary: 7,
  minor: 5, service: 3.5, track: 2.8, path: 1.5,
};
const riverWidths = { river: 5, canal: 3.5, stream: 2, drain: 1 };

export function ribbonGeometry(features, terrain, water = false) {
  const vertices = [];
  for (const { points: [[ax, az], [bx, bz]], kind, bridge } of features) {
    const dx = bx - ax;
    const dz = bz - az;
    const length = Math.hypot(dx, dz);
    if (length < 0.01) continue;
    const width = (water ? riverWidths[kind] ?? 1.2 : roadWidths[kind] ?? 3.5) / 2;
    const ox = -dz / length * width;
    const oz = dx / length * width;
    const steps = Math.ceil(length / 12);
    const point = (t, side) => {
      const x = ax + dx * t + ox * side;
      const z = az + dz * t + oz * side;
      const grade = terrain.heightAt(x, z);
      const deck = bridge ? Math.max(grade, terrain.heightAt(ax, az) * (1 - t) + terrain.heightAt(bx, bz) * t) + 2 : grade;
      return [x, deck + (water ? 1.0 : 0.45), z];
    };
    let left = point(0, 1);
    let right = point(0, -1);
    for (let step = 1; step <= steps; step++) {
      const nextLeft = point(step / steps, 1);
      const nextRight = point(step / steps, -1);
      vertices.push(...left, ...nextLeft, ...right, ...right, ...nextLeft, ...nextRight);
      left = nextLeft;
      right = nextRight;
    }
  }
  return positionsGeometry(vertices);
}

export function waterGeometry(polygons, terrain) {
  const vertices = [];
  for (const { rings } of polygons) {
    const geometry = new ShapeGeometry(shapeFor(rings));
    geometry.rotateX(-Math.PI / 2);
    const points = geometry.attributes.position;
    const indices = geometry.index;
    for (let index = 0; index < indices.count; index += 3) {
      const triangles = [[0, 1, 2].map(offset => {
        const vertex = indices.getX(index + offset);
        return [points.getX(vertex), points.getZ(vertex)];
      })];
      // Subdivide long triangles so the water hugs the DEM while preserving the mapped shoreline.
      while (triangles.length) {
        const triangle = triangles.pop();
        const lengths = triangle.map(([x, z], side) => {
          const [nx, nz] = triangle[(side + 1) % 3];
          return Math.hypot(x - nx, z - nz);
        });
        const longest = Math.max(...lengths);
        if (longest > 55) {
          const side = lengths.indexOf(longest);
          const [a, b, c] = [0, 1, 2].map(offset => triangle[(side + offset) % 3]);
          const midpoint = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
          triangles.push([a, midpoint, c], [midpoint, b, c]);
        } else {
          for (const [x, z] of triangle) vertices.push(x, terrain.heightAt(x, z) + 2.1, z);
        }
      }
    }
    geometry.dispose();
  }
  return positionsGeometry(vertices);
}
