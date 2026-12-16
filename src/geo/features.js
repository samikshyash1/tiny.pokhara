export function buildingHeight(properties, area = 0) {
  const number = value => {
    const parsed = typeof value === 'string' && /^\s*\d+(?:\.\d+)?\s*m\s*$/i.test(value)
      ? Number.parseFloat(value) : Number(value);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  };
  const minHeight = number(properties.min_height) || number(properties.render_min_height);
  const mappedHeight = number(properties.height);
  const renderHeight = number(properties.render_height);
  const levels = number(properties['building:levels']);
  if (mappedHeight > minHeight) return { minHeight, height: mappedHeight, heightSource: 'mapped' };
  if (levels * 3 > minHeight) return { minHeight, height: levels * 3, heightSource: 'levels' };
  // Planetiler assigns an untagged default of 5 m. Exact 5 m tags cannot
  // be distinguished from that default without the original OSM tags.
  if (renderHeight > minHeight && (renderHeight !== 5 || !area || minHeight > 0)) {
    return { minHeight, height: renderHeight, heightSource: 'tileset' };
  }
  if (area && minHeight === 0) {
    const floors = area < 30 ? 1 : area < 72 ? 2 : area < 185 ? 3 : area < 420 ? 4 : 3;
    return { minHeight, height: floors * 3, heightSource: 'footprint' };
  }
  const fallback = properties.class === 'industrial' ? 5 : 7.5;
  return { minHeight, height: Math.max(minHeight + 2.5, fallback), heightSource: 'estimated' };
}

// Liang–Barsky clipping keeps lines inside their tile and the configured region.
export function clipSegment(start, end, [west, south, east, north]) {
  const [x, y] = start;
  const dx = end[0] - x;
  const dy = end[1] - y;
  if (!dx && !dy) return null;
  let from = 0;
  let to = 1;
  for (const [direction, offset] of [[-dx, x - west], [dx, east - x], [-dy, y - south], [dy, north - y]]) {
    if (!direction) {
      if (offset < 0) return null;
      continue;
    }
    if (direction < 0) from = Math.max(from, offset / direction);
    else to = Math.min(to, offset / direction);
    if (from >= to) return null;
  }
  return [[x + dx * from, y + dy * from], [x + dx * to, y + dy * to]];
}

export const ribbonSteps = length => Math.max(1, Math.ceil(length / 4));

export function bridgeHeightAt(terrain, [[ax, az], [bx, bz]], t) {
  const dx = bx - ax;
  const dz = bz - az;
  const start = terrain.heightAt(ax, az);
  const end = terrain.heightAt(bx, bz);
  const steps = ribbonSteps(Math.hypot(dx, dz));
  const station = t * steps;
  const left = Math.floor(station);
  const right = Math.min(steps, left + 1);
  const heightAtStation = index => {
    const fraction = index / steps;
    const grade = terrain.heightAt(ax + dx * fraction, az + dz * fraction);
    return Math.max(grade, start + (end - start) * fraction) + 2.45;
  };
  const height = heightAtStation(left);
  return height + (heightAtStation(right) - height) * (station - left);
}

const roadWidths = {
  motorway: 16, trunk: 12, primary: 10, secondary: 8, tertiary: 7,
  minor: 5, service: 3.5, track: 2.8, path: 1.5, runway: 45, taxiway: 18,
};
export function widthSource(road) {
  const raw=road.tags?.width?.replace?.(',','.');
  return raw && /^\d+(\.\d+)?\s*m?$/.test(raw) && parseFloat(raw)>0 && parseFloat(raw)<=45
    ? 'mapped' : 'estimated';
}

export function roadWidth(road) {
  if(widthSource(road)==='mapped') return parseFloat(road.tags.width.replace(',','.'));
  const lanes = Number(road.tags?.lanes);
  if (lanes > 0 && lanes <= 10) return lanes * 3.2;
  return roadWidths[road.subclass] ?? roadWidths[road.kind] ?? 3.5;
}

export const roadLift = .12;

export function roadSurface(terrain, road, t, x, z) {
  return road.bridge ? bridgeHeightAt(terrain,road.points,t) : terrain.heightAt(x,z) + roadLift;
}
