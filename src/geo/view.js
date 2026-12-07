import { bounds } from './config.js';

export function parseView(hash) {
  const value = new URLSearchParams(hash.replace(/^#/, '')).get('view');
  if (!value) return null;

  const fields = value.split('/');
  if (fields.length < 3 || fields.length > 5
    || fields.some(field => !/^-?\d+(?:\.\d+)?$/.test(field))) return null;

  const [zoom, latitude, longitude, bearing = 0, pitch = 0] = fields.map(Number);
  const [west, south, east, north] = bounds;
  if (!Number.isFinite(bearing) || zoom < 10 || zoom > 19 || pitch < 0 || pitch > 78
    || longitude < west || longitude > east || latitude < south || latitude > north) return null;

  return { coordinates: [longitude, latitude], zoom, bearing, pitch };
}

export function orbitOffset({ coordinates: [, latitude], zoom, bearing, pitch }, viewportHeight, fov) {
  const radians = Math.PI / 180;
  const metresPerPixel = 40075016.69 * Math.cos(latitude * radians) / (512 * 2 ** zoom);
  const distance = Math.min(20000, Math.max(24, metresPerPixel * viewportHeight / (2 * Math.tan(fov * radians / 2))));
  const horizontal = distance * Math.sin(pitch * radians);
  return [
    -horizontal * Math.sin((bearing % 360) * radians),
    distance * Math.cos(pitch * radians),
    horizontal * Math.cos((bearing % 360) * radians),
  ];
}
