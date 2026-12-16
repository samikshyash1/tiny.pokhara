import { bounds, detailedTerrainSpacing, elevationDatum, elevationTiles, elevationZoom, terrainSpacing } from './config.js';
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

export function elevationAtTilePoint(images, zoom, tileX, tileY) {
  const x = Math.floor(tileX);
  const y = Math.floor(tileY);
  const image = images.get(`${zoom}/${x}/${y}`);
  if (!image) throw new Error('Elevation data is missing for part of the prototype boundary.');
  const px = (tileX - x) * image.width - .5;
  const py = (tileY - y) * image.height - .5;
  const left = Math.floor(px);
  const top = Math.floor(py);
  const u = px - left;
  const v = py - top;

  function sample(column, row) {
    let source = image;
    if (column < 0 || row < 0 || column >= image.width || row >= image.height) {
      const sampleX = x + (column + .5) / image.width;
      const sampleY = y + (row + .5) / image.height;
      const sx = Math.floor(sampleX);
      const sy = Math.floor(sampleY);
      const neighbor = images.get(`${zoom}/${sx}/${sy}`);
      if (neighbor) {
        source = neighbor;
        column = Math.floor((sampleX - sx) * source.width);
        row = Math.floor((sampleY - sy) * source.height);
      }
    }
    const offset = (Math.max(0, Math.min(source.height - 1, row)) * source.width
      + Math.max(0, Math.min(source.width - 1, column))) * 4;
    return terrarium(source.data[offset], source.data[offset + 1], source.data[offset + 2]);
  }

  return (sample(left, top) * (1 - u) + sample(left + 1, top) * u) * (1 - v)
    + (sample(left, top + 1) * (1 - u) + sample(left + 1, top + 1) * u) * v;
}

export async function createTerrain(signal, local = false) {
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
  const index = local ? await fetchTile('/elevation/index.json',signal).then(r => r.json()).catch(() => null) : null;
  await loadTiles(tilesInBounds(coverage, elevationZoom), 5, async tile => {
    if (index?.[tile.id]) {
      try {
        images.set(tile.id,await readElevation(tile,'/elevation/' + index[tile.id],signal));
        return;
      } catch { signal.throwIfAborted(); }
    }
    try {
      images.set(tile.id, await readElevation(tile, elevationTiles, signal));
    } catch (primaryError) {
      signal.throwIfAborted();
      try {
        images.set(tile.id, await readElevation(tile, fallbackElevationTiles, signal));
      } catch (fallbackError) {
        throw new AggregateError([primaryError, fallbackError], `Elevation tile ${tile.id} is unavailable`, { cause: fallbackError });
      }
    }
  }, signal);
  signal.throwIfAborted();

  const spacing = [...images.values()].every(image => image.width >= 512 && image.height >= 512)
    ? detailedTerrainSpacing : terrainSpacing;
  const columns = Math.ceil((maxX - minX) / spacing);
  const rows = Math.ceil((maxZ - minZ) / spacing);
  const dx = (maxX - minX) / columns;
  const dz = (maxZ - minZ) / rows;
  const heights = new Float32Array((columns + 1) * (rows + 1));

  for (let row = 0; row <= rows; row++) {
    if (row % 32 === 0) {
      await new Promise(resolve => setTimeout(resolve, 0));
      signal.throwIfAborted();
    }
    for (let column = 0; column <= columns; column++) {
      const [tileX, tileY] = tilePoint(unproject(minX + column * dx, minZ + row * dz), elevationZoom);
      heights[row * (columns + 1) + column] =
        elevationAtTilePoint(images, elevationZoom, tileX, tileY) - elevationDatum;
    }
  }

  return { minX, minZ, maxX, maxZ, columns, rows, dx, dz, heights,
    heightAt: createHeightSampler({ minX, minZ, columns, rows, dx, dz, heights }),
  };
}

// A separate coarse DEM for the northern skyline, never used for collisions.
export async function northernTerrain(signal) {
  const area=[83.45,28.285,84.55,28.88];
  const images=new Map();
  const index=await (await fetchTile('/elevation/index.json',signal)).json();
  await loadTiles(tilesInBounds(area,9),3,async tile=>{
    if(!index[tile.id]) throw Error('Missing mountain tile');
    images.set(tile.id,await readElevation(tile,'/elevation/'+index[tile.id],signal));
  },signal);
  const [minX,minZ,maxX]=projectedBounds(area);
  const maxZ=projectedBounds(bounds)[1];
  const columns=310,rows=190,dx=(maxX-minX)/columns,dz=(maxZ-minZ)/rows;
  const heights=new Float32Array((columns+1)*(rows+1));
  for(let j=0;j<=rows;j++){
    if(j%30===0) await new Promise(resolve=>setTimeout(resolve,0));
    signal.throwIfAborted();
    for(let i=0;i<=columns;i++){
      const [x,y]=tilePoint(unproject(minX+i*dx,minZ+j*dz),9);
      heights[j*(columns+1)+i]=elevationAtTilePoint(images,9,x,y)-elevationDatum;
    }
  }
  return {heights,columns,rows,minX,minZ,dx,dz};
}
