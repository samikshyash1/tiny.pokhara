import {
  BufferGeometry, Color, Float32BufferAttribute, Path, Shape, ShapeGeometry, ShapeUtils, Vector2,
} from 'three';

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

const wallColors = ['#d9b68f', '#eee0c4', '#c68f75', '#b0b4a6', '#d8c39b'].map(value => new Color(value));
const roofColors = ['#746b61', '#a16c55', '#737e7e', '#9d8d73'].map(value => new Color(value));

export function buildingGeometry(buildings, terrain) {
  const positions = [];
  const colors = [];
  const uv = [];

  function vertex([x, z], y, color, u = 0.02, v = 0.02) {
    positions.push(x, y, z);
    colors.push(color.r, color.g, color.b);
    uv.push(u, v);
  }

  for (const { rings, height, minHeight } of buildings) {
    const [x, z] = rings[0][0];
    const hash = (Math.imul(Math.round(x), 73856093) ^ Math.imul(Math.round(z), 19349663)) >>> 0;
    const wall = wallColors[hash % wallColors.length];
    const roof = roofColors[hash % roofColors.length];
    let grade = Infinity;
    for (const [px, pz] of rings[0]) grade = Math.min(grade, terrain.heightAt(px, pz));
    const bottom = grade + minHeight - 0.6;
    const top = grade + height;
    const levels = height - minHeight >= 2.6 ? Math.max(1, Math.round((height - minHeight) / 3.2)) : 0;
    const contours = rings.map((ring, index) => {
      const points = ring.map(([px, pz]) => new Vector2(px, pz));
      if (ShapeUtils.isClockWise(points) !== (index === 0)) points.reverse();
      return points;
    });
    const faces = ShapeUtils.triangulateShape(contours[0], contours.slice(1));
    const points = contours.flat().map(({ x: px, y: pz }) => [px, pz]);
    for (const [a, b, c] of faces) {
      vertex(points[a], top, roof);
      vertex(points[c], top, roof);
      vertex(points[b], top, roof);
    }
    let start = 0;
    for (const contour of contours) {
      for (let i = 0; i < contour.length; i++) {
        const a = points[start + i];
        const b = points[start + (i + 1) % contour.length];
        const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (length < 0.01) continue;
        const bays = levels && length >= 2.2 ? Math.max(1, Math.round(length / 3.1)) : 0;
        const u = bays || 0.02;
        const v = bays ? levels : 0.02;
        vertex(a, bottom, wall, 0.02, 0.02);
        vertex(b, bottom, wall, u, 0.02);
        vertex(a, top, wall, 0.02, v);
        vertex(a, top, wall, 0.02, v);
        vertex(b, bottom, wall, u, 0.02);
        vertex(b, top, wall, u, v);
      }
      start += contour.length;
    }
  }
  const geometry = positionsGeometry(positions);
  if (geometry) {
    geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
    geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  }
  return geometry;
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
        if (longest > 120) {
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
