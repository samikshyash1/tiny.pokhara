export function tilePoint([lng, lat], zoom) {
  const size = 2 ** zoom;
  return [(lng + 180) / 360 * size, (1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2 * size];
}

export function tileCorners(x, y, zoom) {
  const size = 2 ** zoom;
  const lng = value => value / size * 360 - 180;
  const lat = value => Math.atan(Math.sinh(Math.PI * (1 - 2 * value / size))) * 180 / Math.PI;
  return [lng(x), lat(y + 1), lng(x + 1), lat(y)];
}

export function tilesInBounds([west, south, east, north], zoom) {
  const [left, top] = tilePoint([west, north], zoom).map(Math.floor);
  const [right, bottom] = tilePoint([east, south], zoom).map(Math.floor);
  const tiles = [];
  for (let y = top; y <= bottom; y++) {
    for (let x = left; x <= right; x++) {
      tiles.push({ x, y, zoom, id: `${zoom}/${x}/${y}` });
    }
  }
  return tiles;
}

export function tileUrl(template, { x, y, zoom }) {
  return template.replace('{z}', zoom).replace('{x}', x).replace('{y}', y);
}

export async function fetchTile(url, signal) {
  const response = await fetch(url, { signal });
  if (!response.ok) {
    throw new Error(`Tile request failed (${response.status})`);
  }
  return response;
}

export async function loadTiles(tiles, concurrency, load, signal) {
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(concurrency, tiles.length) }, async () => {
    while (!signal.aborted && next < tiles.length) {
      const tile = tiles[next++];
      await load(tile);
    }
  }));
}
