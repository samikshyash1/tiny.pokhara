import proj4 from 'proj4';
import { bounds, origin } from './config.js';

// WGS84 / UTM 44N. The world has east +X, north -Z and elevations in metres.
const projection = proj4('EPSG:4326', '+proj=utm +zone=44 +datum=WGS84 +units=m +no_defs');
const [originEast, originNorth] = projection.forward(origin);

export function project(coordinate) {
  const [east, north] = projection.forward(coordinate);
  return [east - originEast, originNorth - north];
}

export function unproject(x, z) {
  return projection.inverse([originEast + x, originNorth - z]);
}

export function projectedBounds([west, south, east, north]) {
  const corners = [[west, south], [west, north], [east, south], [east, north]].map(project);
  return [
    Math.min(...corners.map(([x]) => x)), Math.min(...corners.map(([, z]) => z)),
    Math.max(...corners.map(([x]) => x)), Math.max(...corners.map(([, z]) => z)),
  ];
}

export function clampCoordinates([longitude, latitude]) {
  const [west, south, east, north] = bounds;
  return [
    Math.max(west, Math.min(east, longitude)),
    Math.max(south, Math.min(north, latitude)),
  ];
}
