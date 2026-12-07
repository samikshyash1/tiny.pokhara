export function buildingHeight(properties) {
  const number = value => {
    const parsed = Number.parseFloat(value);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  };
  const minHeight = number(properties.render_min_height ?? properties.min_height);
  const height = number(properties.render_height ?? properties.height);
  const levels = number(properties['building:levels']);
  const fallback = properties.class === 'industrial' ? 5 : 7.5;
  const minimum = minHeight + 2.5;
  return {
    minHeight,
    height: Math.max(minimum, height || levels * 3 || fallback),
    heightSource: height >= minimum ? 'mapped' : !height && levels * 3 >= minimum ? 'levels' : 'estimated',
  };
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
