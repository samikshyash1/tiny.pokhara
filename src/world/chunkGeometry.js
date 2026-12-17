import { roofType, styleFor } from './architecture.js';
import {
  BufferGeometry, Color, Float32BufferAttribute, Path, Shape, ShapeGeometry, ShapeUtils, Vector2,
} from 'three';
import { waterSurfaceAt } from '../geo/water.js';
import { roadSurface, roadLift, ribbonSteps, roadWidth } from '../geo/features.js';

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
const baseColors = wallColors.map(color => color.clone().multiplyScalar(.83));
const roofColors = ['#746b61', '#a16c55', '#737e7e', '#9d8d73'].map(value => new Color(value));

export function buildingGeometry(buildings, terrain) {
  const positions = [];
  const colors = [];
  const uv = [];
  const featureEnds = [];

  function vertex([x, z], y, color, u = 0.02, v = 0.02) {
    positions.push(x, y, z);
    colors.push(color.r, color.g, color.b);
    uv.push(u, v);
  }

  for (const building of buildings) {
    const { rings, height, minHeight, colour, cutEdges = [] } = building;
    const [x, z] = rings[0][0];
    const hash = (Math.imul(Math.round(x), 73856093) ^ Math.imul(Math.round(z), 19349663)) >>> 0;
    const palette = hash % wallColors.length;
    const mappedColour = typeof colour === 'string' && (/^#(?:[a-f\d]{3}|[a-f\d]{6})$/i.test(colour)
      || Object.hasOwn(Color.NAMES, colour.toLowerCase()));
    const style = styleFor(building);
    const wall = mappedColour ? new Color(colour) : style.wall ? new Color(style.wall) : wallColors[palette];
    if(!mappedColour && style.wall) wall.offsetHSL(((hash>>4)%9-4)*.007,0,((hash>>>8)%9-4)*.018);
    const base = mappedColour || style.wall ? wall.clone().multiplyScalar(.83) : baseColors[palette];
    const mappedRoof = building.tags?.['roof:colour'];
    const roof = /^#[a-f0-9]{6}$/i.test(mappedRoof) ? new Color(mappedRoof) : roofColors[hash % roofColors.length];
    let grade = -Infinity;
    for (const [px, pz] of rings[0]) grade = Math.max(grade, terrain.heightAt(px, pz));
    const bottom = grade + minHeight;
    const top = grade + height;
    const levels = height - minHeight >= 2.6 ? Math.max(1, Math.round((height - minHeight) / 3.2)) : 0;
    const contours = rings.map((ring, index) => {
      const points = ring.map(([px, pz]) => new Vector2(px, pz));
      if (ShapeUtils.isClockWise(points) !== (index === 0)) points.reverse();
      return points;
    });
    const faces = ShapeUtils.triangulateShape(contours[0], contours.slice(1));
    const points = contours.flat().map(({ x: px, y: pz }) => [px, pz]);
    let eaves = top;
    const size = points.length === 4 ? points.map(([px, pz], i) => {
      const [nx, nz] = points[(i + 1) % 4];
      return Math.hypot(nx - px, nz - pz);
    }) : [];
    const rectangular = size.length === 4 && Math.min(...size) > 4 && Math.max(...size) < 35
      && Math.abs(size[0] - size[2]) < .4 && Math.abs(size[1] - size[3]) < .4
      && Math.abs(Math.hypot(points[2][0] - points[0][0], points[2][1] - points[0][1]) - Math.hypot(size[0], size[1])) < .4;
    if (rectangular && !cutEdges.length && minHeight === 0 && roofType(building,hash) === 'gabled' && height > 4) {
      const index = size[0] >= size[1] ? 0 : 1;
      const [a, b, c, d] = [0, 1, 2, 3].map(i => points[(index + i) % 4]);
      const left = [(a[0] + d[0]) / 2, (a[1] + d[1]) / 2];
      const right = [(b[0] + c[0]) / 2, (b[1] + c[1]) / 2];
      eaves = top - Math.min(2.4, Math.min(...size) * .19, (height - minHeight) * .24);
      for (const [first, second, ridge] of [[a, b, right], [c, d, left], [b, c, right], [d, a, left]]) {
        const color = first === a || first === c ? roof : wall;
        vertex(first, eaves, color); vertex(second, eaves, color); vertex(ridge, top, color);
      }
      vertex(a, eaves, roof); vertex(right, top, roof); vertex(left, top, roof);
      vertex(c, eaves, roof); vertex(left, top, roof); vertex(right, top, roof);
    } else {
      for (const [a, b, c] of faces) {
        vertex(points[a], top, roof);
        vertex(points[c], top, roof);
        vertex(points[b], top, roof);
      }
    }
    let start = 0;
    for (const contour of contours) {
      for (let i = 0; i < contour.length; i++) {
        const a = points[start + i];
        const b = points[start + (i + 1) % contour.length];
        const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (length < 0.01 || cutEdges.some(([p, q]) =>
          (p[0] === a[0] && p[1] === a[1] && q[0] === b[0] && q[1] === b[1])
          || (q[0] === a[0] && q[1] === a[1] && p[0] === b[0] && p[1] === b[1]))) continue;
        if (minHeight === 0) {
          const steps = Math.ceil(length / 6);
          let previous = a;
          let ground = terrain.heightAt(...a) - .35;
          for (let step = 1; step <= steps; step++) {
            const t = step / steps;
            const next = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
            const nextGround = terrain.heightAt(...next) - .35;
            vertex(previous, ground, base); vertex(next, nextGround, base); vertex(previous, bottom, base);
            vertex(previous, bottom, base); vertex(next, nextGround, base); vertex(next, bottom, base);
            previous = next;
            ground = nextGround;
          }
        }
        const bays = levels && length >= 2.2 ? Math.max(1, Math.round(length / (2.35 + (hash % 5) * .45))) : 0;
        const u = bays || 0.02;
        const v = bays ? levels : 0.02;
        vertex(a, bottom, base, 0.02, 0.02);
        vertex(b, bottom, base, u, 0.02);
        vertex(a, eaves, wall, 0.02, v);
        vertex(a, eaves, wall, 0.02, v);
        vertex(b, bottom, base, u, 0.02);
        vertex(b, eaves, wall, u, v);
      }
      start += contour.length;
    }
    featureEnds.push(positions.length / 9);
  }
  const geometry = positionsGeometry(positions);
  if (geometry) {
    geometry.userData.featureEnds = featureEnds;
    geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
    geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  }
  return geometry;
}

const roadColors = Object.fromEntries(Object.entries({
  motorway: '#777575', trunk: '#777575', primary: '#827e77', secondary: '#928981',
  tertiary: '#a69d90', minor: '#bbb09f', service: '#b0a18e', track: '#a99579',
  path: '#d3c3a2', bridge: '#a09b91', runway: '#696d69', taxiway: '#717672', default: '#b5aa9b',
}).map(([key, value]) => [key, new Color(value)]));

roadColors.asphalt = new Color('#505359');
roadColors.paved = new Color('#726d69');
const riverWidths = { river: 5, canal: 3.5, stream: 2, drain: 1 };

export function ribbonGeometry(features, terrain, water = false) {
  const vertices = [];
  const joins = new Map();
  const colorValues = [];
  const featureEnds = [];
  const featureIndices = [];
  function addColors(count, kind, bridge) {
    if (water) return;
    const color = roadColors[bridge ? 'bridge' : kind] ?? roadColors.default;
    for (let i = 0; i < count; i++) colorValues.push(color.r, color.g, color.b);
  }
  function addEnd(x, z, dx, dz, width, kind, index) {
    const key = `${Math.round(x * 1000)}:${Math.round(z * 1000)}:${kind}`;
    const ends = joins.get(key) ?? [];
    ends.push({ x, z, dx, dz, width, kind, index });
    joins.set(key, ends);
  }
  for (const [index, feature] of features.entries()) {
    const { points, kind, bridge } = feature;
    const surface = roadColors[feature.tags?.surface] ? feature.tags.surface : kind;
    const [[ax, az], [bx, bz]] = points;
    const dx = bx - ax;
    const dz = bz - az;
    const length = Math.hypot(dx, dz);
    if (length < 0.01) continue;
    const width = (water ? riverWidths[kind] ?? 1.2 : roadWidth(feature)) / 2;
    const ox = -dz / length * width;
    const oz = dx / length * width;
    if (!water && !bridge) {
      addEnd(ax, az, dx / length, dz / length, width, kind, index);
      addEnd(bx, bz, -dx / length, -dz / length, width, kind, index);
    }
    const steps = ribbonSteps(length);
    const point = (t, side) => {
      const x = ax + dx * t + ox * side;
      const z = az + dz * t + oz * side;
      const y = water ? terrain.heightAt(x,z) + 1 : roadSurface(terrain,feature,t,x,z);
      return [x, y, z];
    };
    let left = point(0, 1);
    let right = point(0, -1);
    for (let step = 1; step <= steps; step++) {
      const nextLeft = point(step / steps, 1);
      const nextRight = point(step / steps, -1);
      vertices.push(...left, ...nextLeft, ...right, ...right, ...nextLeft, ...nextRight);
      addColors(6, surface, bridge);
      left = nextLeft;
      right = nextRight;
    }
    featureEnds.push(vertices.length / 9);
    featureIndices.push(index);
  }
  for (const ends of joins.values()) {
    if (ends.length !== 2) continue;
    const [a, b] = ends;
    const cross = a.dx * b.dz - a.dz * b.dx;
    if (Math.abs(cross) < .001) continue;
    const side = Math.sign(cross);
    const ax = a.x + a.dz * a.width * side;
    const az = a.z - a.dx * a.width * side;
    const bx = b.x - b.dz * b.width * side;
    const bz = b.z + b.dx * b.width * side;
    const point = (x, z) => [x, terrain.heightAt(x, z) + roadLift, z];
    const first = point(ax, az);
    const second = point(bx, bz);
    vertices.push(...point(a.x, a.z), ...(side > 0 ? first : second), ...(side > 0 ? second : first));
    addColors(3, a.kind, false);
    featureEnds.push(vertices.length / 9);
    featureIndices.push(a.index);
  }
  const geometry = positionsGeometry(vertices);
  if (geometry) {
    geometry.userData.featureEnds = featureEnds;
    geometry.userData.featureIndices = featureIndices;
    if (!water) {
      geometry.setAttribute('color', new Float32BufferAttribute(colorValues, 3));
      const uv=new Float32Array(vertices.length/3*2);
      for(let i=0,j=0;i<vertices.length;i+=3){
        uv[j++]=vertices[i]/5;
        uv[j++]=vertices[i+2]/5;
      }
      geometry.setAttribute('uv',new Float32BufferAttribute(uv,2));
    }
  }
  return geometry;
}

export function surfaceGeometry(polygons, terrain, { lift, spacing, water = false }) {
  const vertices = [];
  const featureEnds = [];
  for (const polygon of polygons) {
    const { rings, level } = polygon;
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
        if (level === undefined && longest > spacing) {
          const side = lengths.indexOf(longest);
          const [a, b, c] = [0, 1, 2].map(offset => triangle[(side + offset) % 3]);
          const midpoint = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
          triangles.push([a, midpoint, c], [midpoint, b, c]);
        } else {
          for (const [x, z] of triangle) {
            const y = water ? waterSurfaceAt(polygon, terrain, x, z) : terrain.heightAt(x, z) + lift;
            vertices.push(x, y, z);
          }
        }
      }
    }
    geometry.dispose();
    featureEnds.push(vertices.length / 9);
  }
  const geometry = positionsGeometry(vertices);
  if (geometry) {
    geometry.userData.featureEnds = featureEnds;
    const uv = new Float32Array(vertices.length / 3 * 2);
    for (let i = 0; i < vertices.length / 3; i++) {
      uv[i * 2] = vertices[i * 3] / 85;
      uv[i * 2 + 1] = -vertices[i * 3 + 2] / 85;
    }
    geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  }
  return geometry;
}

export function featureAtFace(geometry, features, faceIndex) {
  if (!Number.isInteger(faceIndex) || faceIndex < 0) return undefined;
  const ends = geometry.userData.featureEnds;
  let low = 0;
  let high = ends.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    if (faceIndex < ends[middle]) high = middle;
    else low = middle + 1;
  }
  return features[geometry.userData.featureIndices ? geometry.userData.featureIndices[low] : low];
}
