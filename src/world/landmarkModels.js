import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const materials = new Map();
const colors = {
  stone: '#a99685', white: '#faf1df', wood: '#572e22', brick: '#9c4939',
  tile: '#6a443a', gold: '#d6a843', red: '#a43536', teal: '#316e70',
  blue: '#427184', dark: '#333536', sand: '#c9a46d',
};

function mesh(group, geometry, color, x, y, z) {
  if (!materials.has(color)) {
    materials.set(color, new THREE.MeshStandardMaterial({ color: colors[color], roughness: 0.82 }));
  }
  const object = new THREE.Mesh(geometry, materials.get(color));
  object.position.set(x, y, z);
  group.add(object);
  return object;
}

function box(group, color, x, y, z, width, height, depth) {
  return mesh(group, new THREE.BoxGeometry(width, height, depth), color, x, y, z);
}

function column(group, color, x, y, z, bottom, top, height, sides = 32) {
  const object = mesh(group, new THREE.CylinderGeometry(top, bottom, height, sides), color, x, y, z);
  if (sides === 4) object.rotation.y = Math.PI / 4;
  return object;
}

function sphere(group, color, x, y, z, width, height, depth, topOnly = false) {
  const object = mesh(group, new THREE.SphereGeometry(1, 32, 18, 0, Math.PI * 2, 0,
    topOnly ? Math.PI / 2 : Math.PI), color, x, y, z);
  object.scale.set(width, height, depth);
  return object;
}

function roof(group, y, size, height, color = 'tile') {
  const radius = size / Math.SQRT2;
  column(group, 'wood', 0, y - 0.1, 0, radius, radius, 0.22, 4);
  column(group, color, 0, y + height * 0.17, 0, radius, radius * 0.74, height * 0.34, 4);
  column(group, color, 0, y + height * 0.67, 0, radius * 0.74, radius * 0.26, height * 0.66, 4);
}

function talBarahi(group) {
  // Architectural interpretation of the tiered shrine and carved woodwork.
  box(group, 'stone', 0, 0.25, 0, 11, 0.5, 11);
  box(group, 'brick', 0, 2.1, 0, 6.4, 3.2, 6.4);
  box(group, 'dark', 0, 1.85, 3.23, 1.5, 2.7, 0.12);
  for (const x of [-3.35, -1.6, 1.6, 3.35]) {
    box(group, 'wood', x, 2.1, 3.55, 0.26, 3.2, 0.28);
  }
  for (const side of [-1, 1]) {
    box(group, 'wood', side * 1.85, 2.3, 3.24, 0.95, 1.15, 0.14);
    box(group, 'gold', side * 1.85, 1.7, 3.3, 1.12, 0.12, 0.25);
  }
  for (let step = 0; step < 3; step++) {
    box(group, 'stone', 0, 0.14 + step * 0.13, 5.7 - step * 0.26, 2.75, 0.28, 0.6);
  }
  for (let face = 0; face < 4; face++) {
    const facade = new THREE.Group();
    facade.rotation.y = face * Math.PI / 2;
    group.add(facade);
    box(facade, 'wood', 0, 3.45, 3.24, 6.35, .24, .17);
    for (const offset of [-2.5, -1.25, 1.25, 2.5]) {
      box(facade, 'wood', offset, 3.38, 3.59, .16, 1.02, .19).rotation.x = Math.PI / 4;
    }
    for (const offset of [-.24, 0, .24]) {
      box(facade, 'wood', offset, 5.58, 1.89, .075, .6, .12);
    }
    box(facade, 'wood', 0, 5.28, 1.89, .69, .12, .17);
  }
  roof(group, 3.7, 8.6, 2.1);
  box(group, 'brick', 0, 5.55, 0, 3.7, 1.6, 3.7);
  roof(group, 6.3, 5.3, 1.9);
  column(group, 'gold', 0, 8.55, 0, 0.6, 0.13, 0.85);
}

function pagoda(group) {
  column(group, 'stone', 0, 0.35, 0, 20, 20, 0.7);
  column(group, 'white', 0, 1.5, 0, 17, 17, 1.6);
  column(group, 'white', 0, 3.2, 0, 14.5, 14.5, 1.8);
  column(group, 'stone', 0, 4.05, 0, 14.65, 14.65, .18);
  column(group, 'white', 0, 5.4, 0, 11.5, 11.5, 2.6);
  sphere(group, 'white', 0, 6.7, 0, 11.5, 12, 11.5, true);
  for (let side = 0; side < 4; side++) {
    const niche = new THREE.Group();
    niche.rotation.y = side * Math.PI / 2;
    group.add(niche);
    box(niche, 'gold', 0, 9.0, 11, 2.1, 3.1, 0.55);
    box(niche, 'dark', 0, 9.0, 11.3, 1.48, 2.48, 0.15);
    sphere(niche, 'gold', 0, 8.8, 11.48, 0.51, 0.69, 0.17);
    sphere(niche, 'gold', 0, 9.58, 11.49, 0.25, 0.25, 0.16);
  }
  box(group, 'white', 0, 18.8, 0, 4.2, 1.25, 4.2);
  for (let ring = 0; ring < 9; ring++) {
    const radius = 2.5 - ring * 0.24;
    column(group, 'gold', 0, 19.7 + ring * 0.45, 0, radius, radius * 0.93, 0.46);
  }
  sphere(group, 'gold', 0, 24, 0, 0.45, 0.65, 0.45);
}

function bindhyabasini(group) {
  box(group, 'stone', 0, 0.25, 0, 15, 0.5, 15);
  for (let step = 0; step < 3; step++) {
    box(group, 'white', 0, 0.52 + step * 0.3, 0, 11 - step, 0.32, 11 - step);
  }
  box(group, 'white', 0, 3, 0, 6.8, 4, 6.8);
  box(group, 'wood', 0, 2.7, 3.43, 1.8, 3.05, 0.1);
  box(group, 'gold', 0, 4.25, 3.47, 2.1, 0.23, 0.13);
  for (const x of [-2.15, 2.15]) {
    box(group, 'stone', x, 2.8, 3.42, .84, 1.48, .14);
    box(group, 'dark', x, 2.8, 3.51, .56, 1.13, .08);
    box(group, 'white', x, 2.04, 3.47, 1.04, .12, .22);
  }
  box(group, 'white', 0, 5.06, 0, 7.5, 0.45, 7.5);
  sphere(group, 'white', 0, 5.25, 0, 3.5, 4.9, 3.5, true);
  column(group, 'gold', 0, 10.35, 0, 0.8, 0.3, 0.74);
  sphere(group, 'gold', 0, 10.9, 0, 0.24, 0.46, 0.24);
}

function pumdikot(group) {
  column(group, 'stone', 0, 0.4, 0, 19.5, 19.5, 0.8);
  column(group, 'white', 0, 2.1, 0, 16, 16, 2.7);
  column(group, 'white', 0, 4.1, 0, 13.4, 13.4, 1.35);
  sphere(group, 'white', 0, 4.7, 0, 13.4, 10.5, 13.4, true);
  column(group, 'sand', 0, 15.65, 0, 5.3, 4.7, 1.4);
  const seat = 16.3;
  for (const side of [-1, 1]) {
    const leg = sphere(group, 'white', side * 2.5, seat + 1.45, 0.85, 3.15, 1.27, 1.9);
    leg.rotation.y = side * -0.38;
    const arm = sphere(group, 'white', side * 2.65, seat + 5.4, 0.35, 1.04, 3.5, 0.97);
    arm.rotation.z = side * 0.24;
    sphere(group, 'white', side * 3.5, seat + 2.8, 1.65, 0.95, 0.65, 1.52);
  }
  sphere(group, 'white', 0, seat + 5.35, 0, 2.55, 4.25, 1.7);
  sphere(group, 'white', 0, seat + 10.15, 0.15, 1.58, 2.16, 1.46);
  sphere(group, 'white', 0, seat + 10.0, 1.52, 0.3, 0.43, 0.32);
  sphere(group, 'white', 0, seat + 12.25, -0.12, 1.46, 1.65, 1.37);
  sphere(group, 'white', 0, seat + 14.05, -0.35, 0.85, 1.45, 0.83);
  column(group, 'gold', -5.8, seat + 6.8, 0, 0.11, 0.11, 13.6, 12);
  box(group, 'gold', -5.8, seat + 13.3, 0, 1.85, 0.16, 0.17);
  for (const dx of [-0.85, 0, 0.85]) {
    column(group, 'gold', -5.8 + dx, seat + 14.03, 0, 0.15, 0.01, 1.5);
  }
}

function matepani(group) {
  box(group, 'stone', 0, 0.25, 0, 34, 0.5, 29);
  box(group, 'white', 0, 4, 0, 23, 7.5, 18);
  box(group, 'red', 0, 7.3, 0, 23.5, 1.15, 18.5);
  for (const x of [-9, -5.6, -2.2, 2.2, 5.6, 9]) {
    box(group, 'wood', x, 4.5, 9.08, 1.85, 2.35, 0.18);
    box(group, 'teal', x, 4.5, 9.2, 1.49, 1.97, 0.1);
    box(group, 'gold', x, 4.5, 9.27, 0.11, 1.97, 0.08);
  }
  box(group, 'dark', 0, 2, 9.1, 2.5, 3.4, 0.2);
  for (const x of [-6, -3, 3, 6]) {
    box(group, 'red', x, 2.3, 10.8, 0.46, 4.1, 0.46);
    box(group, 'gold', x, 4.4, 10.8, 0.65, 0.3, 0.65);
  }
  box(group, 'gold', 0, 4.68, 10.3, 14, 0.4, 3.6);
  roof(group, 7.9, 23.8, 3.3, 'gold');
  box(group, 'red', 0, 11.9, 0, 11.8, 3.2, 9);
  box(group, 'teal', 0, 11.9, 4.55, 8, 1.5, 0.16);
  roof(group, 13.5, 13.6, 2.55, 'gold');
  sphere(group, 'gold', 0, 16.8, 0, 0.52, 0.9, 0.52);
  for (const x of [-9, 9]) {
    column(group, 'gold', x, 8.9, 6, 0.52, 0.07, 1.7);
  }
}

const builders = { talBarahi, pagoda, bindhyabasini, pumdikot, matepani };

export function createLandmark(id) {
  if (!Object.hasOwn(builders, id)) return null;
  const object = new THREE.Group();
  builders[id](object);
  object.updateMatrixWorld(true);
  const batches = new Map();
  object.traverse(child => {
    if (!child.isMesh) return;
    const geometry = child.geometry.toNonIndexed();
    geometry.applyMatrix4(child.matrixWorld);
    child.geometry.dispose();
    const group = batches.get(child.material) ?? [];
    group.push(geometry);
    batches.set(child.material, group);
  });

  const landmark = new THREE.Group();
  for (const [material, group] of batches) {
    landmark.add(new THREE.Mesh(mergeGeometries(group), material));
    for (const geometry of group) geometry.dispose();
  }
  return landmark;
}
