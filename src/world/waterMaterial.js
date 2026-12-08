import { DataTexture, LinearFilter, LinearMipmapLinearFilter, MeshStandardMaterial, RepeatWrapping, Vector2 } from 'three';

export function createWaterMaterial() {
  const size = 32;
  const pixels = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const a = Math.PI * 2 * (x + y * 2) / size;
      const b = Math.PI * 2 * (x * 2 - y) / size;
      pixels.set([128 + 32 * Math.cos(a) + 16 * Math.cos(b), 128 + 28 * Math.cos(a) - 16 * Math.cos(b), 248, 255],
        (y * size + x) * 4);
    }
  }
  const normalMap = new DataTexture(pixels, size, size);
  normalMap.wrapS = normalMap.wrapT = RepeatWrapping;
  normalMap.magFilter = LinearFilter;
  normalMap.minFilter = LinearMipmapLinearFilter;
  normalMap.generateMipmaps = true;
  normalMap.needsUpdate = true;
  const material = new MeshStandardMaterial({
    color: '#377b86', roughness: .34, metalness: .08, normalMap, normalScale: new Vector2(.32, .32),
  });
  material.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      float reflection = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 4.0);
      vec3 reflectedSky = vec3(0.44, 0.65, 0.71) * clamp(length(outgoingLight) * 1.75, 0.16, 0.8);
      outgoingLight = mix(outgoingLight, reflectedSky, reflection * 0.54);
      #include <opaque_fragment>
    `);
  };
  return material;
}
