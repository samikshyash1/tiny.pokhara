import { Color, DataTexture, LinearFilter, LinearMipmapLinearFilter, MeshStandardMaterial, RepeatWrapping, Vector2 } from 'three';

// Shared by the lake and wet roads: raindrop ring ripples as a surface slope, one ring per cell
// per layer so it costs a few hashes per pixel, faded out where the cells shrink below a pixel.
const rippleGlsl = `
  float rainHash(vec2 p) {
    vec3 q = fract(p.xyx * vec3(.1031, .1030, .0973));
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }
  float rainNoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3. - 2. * f);
    return mix(mix(rainHash(i), rainHash(i + vec2(1, 0)), f.x), mix(rainHash(i + vec2(0, 1)), rainHash(i + 1.), f.x), f.y);
  }
  vec2 rainRipples(vec2 p, float time, float amount) {
    vec2 slope = vec2(0.);
    float detail = 1. - smoothstep(.08, .35, length(fwidth(p)));
    if (amount <= 0. || detail <= 0.) return slope;
    for (int layer = 0; layer < 3; layer++) {
      vec2 q = p * (1.9 + float(layer) * .7) + float(layer) * 19.7;
      vec2 cell = floor(q);
      float seed = rainHash(cell + float(layer) * 7.1);
      float clock = time * (1.1 + seed * .6) + seed * 9.;
      float phase = fract(clock);
      if (rainHash(cell + floor(clock) * 1.37) > amount) continue;
      vec2 centre = cell + .3 + .4 * vec2(rainHash(cell + floor(clock) * 3.1), rainHash(cell.yx + floor(clock) * 5.3));
      vec2 away = q - centre;
      float d = length(away) + 1e-4;
      float x = (d - phase * .32) / .045;
      slope += away / d * (-2. * x * exp(-x * x)) * (1. - phase) * (1. - phase);
    }
    return slope * detail;
  }
`;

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
    color: '#178794', roughness: .34, metalness: .08, normalMap, normalScale: new Vector2(.32, .32),
  });
  material.userData.sky = { value: new Color() };
  material.userData.rain = { value: 0 };
  material.userData.time = { value: 0 };
  material.onBeforeCompile = shader => {
    shader.uniforms.skyTint = material.userData.sky;
    shader.uniforms.rainAmount = material.userData.rain;
    shader.uniforms.rainTime = material.userData.time;
    shader.vertexShader = 'varying vec3 vRainWorld;\n' + shader.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\n  vRainWorld = (modelMatrix * vec4(transformed, 1.)).xyz;');
    shader.fragmentShader = `uniform vec3 skyTint;\nuniform float rainAmount, rainTime;\nvarying vec3 vRainWorld;\n${rippleGlsl}\n`
      + shader.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      // Fade the tiled ripple normal with distance so the lake does not alias into a checkerboard.
      normal = normalize(mix(normal, nonPerturbedNormal, smoothstep(40., 260., length(vViewPosition))));
      vec2 dimples = rainRipples(vRainWorld.xz * 1.6, rainTime, rainAmount);
      normal = normalize(normal + mat3(viewMatrix) * vec3(-dimples.x, 0., -dimples.y) * .55);
      `).replace('#include <opaque_fragment>', `
      float reflection = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 4.0);
      vec3 reflectedSky = skyTint;
      outgoingLight = mix(outgoingLight, reflectedSky, reflection * 0.54);
      outgoingLight = mix(outgoingLight, skyTint * .62, rainAmount * .28);
      #include <opaque_fragment>
    `);
  };
  return material;
}

// Rain darkens asphalt, makes it glossy and pools water in low patches that mirror the overcast
// sky and ring with drops. `userData.wetness` (0…1) lags the rain so streets dry gradually.
export function wetRoad(material) {
  Object.assign(material.userData, { wetness: { value: 0 }, rain: { value: 0 }, time: { value: 0 }, sky: { value: new Color() } });
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, { wetness: material.userData.wetness, rainAmount: material.userData.rain,
      rainTime: material.userData.time, skyTint: material.userData.sky });
    shader.vertexShader = 'varying vec3 vRainWorld;\n' + shader.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\n  vRainWorld = (modelMatrix * vec4(transformed, 1.)).xyz;');
    shader.fragmentShader = `uniform vec3 skyTint;\nuniform float wetness, rainAmount, rainTime;\nvarying vec3 vRainWorld;\n${rippleGlsl}\n`
      + shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      float pool = wetness * smoothstep(.76 - .18 * wetness, .84 - .12 * wetness, rainNoise(vRainWorld.xz * .21) * .7 + rainNoise(vRainWorld.xz * .9 + 4.) * .3);
      diffuseColor.rgb *= mix(vec3(1.), vec3(.7, .72, .76), wetness) * (1. - .25 * pool);
      `).replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      roughnessFactor = mix(mix(roughnessFactor, .3, wetness), .05, pool);
      `).replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      vec2 drops = rainRipples(vRainWorld.xz * 2.4, rainTime, rainAmount) * pool;
      normal = normalize(normal + mat3(viewMatrix) * vec3(-drops.x, 0., -drops.y) * .6);
      `).replace('#include <opaque_fragment>', `
      float glance = pow(1. - clamp(abs(dot(normal, normalize(vViewPosition))), 0., 1.), 4.);
      outgoingLight = mix(outgoingLight, skyTint, clamp(pool * (.22 + .6 * glance) + wetness * .2 * glance, 0., .8));
      #include <opaque_fragment>
    `);
  };
  material.customProgramCacheKey = () => 'wet-road';
  material.needsUpdate = true;
  return material;
}
