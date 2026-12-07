import { bounds, elevationDatum, elevationTiles, elevationZoom, terrainSpacing } from './config.js';
import { createHeightSampler, terrarium } from './heightField.js';
import { projectedBounds, unproject } from './projection.js';
import { fetchTile, loadTiles, tilePoint, tilesInBounds, tileUrl } from './tiles.js';

const fallbackElevationTiles = 'https://elevation-tiles-prod.s3.amazonaws.com/terrarium/{z}/{x}/{y}.png';

async function readElevation(tile, source, signal) {
  const response = await fetchTile(tileUrl(source, tile), AbortSignal.any([signal, AbortSignal.timeout(8000)]));
  // Elevation values are encoded in RGB. Disable profile conversions during decode.
  const png = await createImageBitmap(await response.blob(), { colorSpaceConversion: 'none' });
  try {
    const canvas = document.createElement('canvas');
    canvas.width = png.width;
    canvas.height = png.height;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    context.drawImage(png, 0, 0);
    return context.getImageData(0, 0, png.width, png.height);
  } finally {
    png.close();
  }
}

export async function createTerrain(signal) {
  const [minX, minZ, maxX, maxZ] = projectedBounds(bounds);
  const corners = [[minX, minZ], [minX, maxZ], [maxX, minZ], [maxX, maxZ]]
    .map(([x, z]) => unproject(x, z));
  const coverage = [
    Math.min(...corners.map(([lng]) => lng)) - 0.001,
    Math.min(...corners.map(([, lat]) => lat)) - 0.001,
    Math.max(...corners.map(([lng]) => lng)) + 0.001,
    Math.max(...corners.map(([, lat]) => lat)) + 0.001,
  ];
  const images = new Map();
  await loadTiles(tilesInBounds(coverage, elevationZoom), 5, async tile => {
    try {
      images.set(tile.id, await readElevation(tile, elevationTiles, signal));
    } catch {
      signal.throwIfAborted();
      images.set(tile.id, await readElevation(tile, fallbackElevationTiles, signal));
    }
  }, signal);
  signal.throwIfAborted();

  const columns = Math.ceil((maxX - minX) / terrainSpacing);
  const rows = Math.ceil((maxZ - minZ) / terrainSpacing);
  const dx = (maxX - minX) / columns;
  const dz = (maxZ - minZ) / rows;
  const heights = new Float32Array((columns + 1) * (rows + 1));

  for (let row = 0; row <= rows; row++) {
    for (let column = 0; column <= columns; column++) {
      const [tileX, tileY] = tilePoint(unproject(minX + column * dx, minZ + row * dz), elevationZoom);
      const x = Math.floor(tileX);
      const y = Math.floor(tileY);
      const image = images.get(`${elevationZoom}/${x}/${y}`);
      if (!image) throw new Error('Elevation data is missing for part of the prototype boundary.');
      const pixel = (Math.floor((tileY - y) * image.height) * image.width
        + Math.floor((tileX - x) * image.width)) * 4;
      heights[row * (columns + 1) + column] = terrarium(...image.data.subarray(pixel, pixel + 3)) - elevationDatum;
    }
  }

  return { minX, minZ, maxX, maxZ, columns, rows, dx, dz, heights,
    heightAt: createHeightSampler({ minX, minZ, columns, rows, dx, dz, heights }),
  };
}
