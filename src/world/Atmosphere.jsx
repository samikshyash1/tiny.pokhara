import { useFrame } from '@react-three/fiber';
import { useMemo } from 'react';
import { BackSide, Vector2 } from 'three';

const vertexShader = `
  varying vec3 ray;
  void main() {
    ray = position;
    vec4 clip = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.);
    gl_Position = clip.xyww;
  }
`;

const fragmentShader = `
  varying vec3 ray;
  uniform vec3 horizon, zenith, cloud, sun;
  uniform vec2 drift;
  uniform bool night;
  uniform float rain, flash;

  float hash(vec2 p) {
    vec3 q = fract(p.xyx * vec3(.1031, .1030, .0973));
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
               mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
  }
  float billows(vec2 p) {
    float n = 0., weight = .52;
    for(int i=0; i<5; i++) {
      n += weight*noise(p);
      p = mat2(1.6,1.3,-1.3,1.6)*p + 7.;
      weight *= .5;
    }
    return n;
  }
  void main() {
    vec3 d = normalize(ray);
    float h = max(0.,d.y);
    vec3 sky = mix(horizon, zenith, 1.-exp(-5.2*h));
    float clear = 1. - smoothstep(.05, .45, rain);
    if (night) {
      vec2 stars = d.xz/(1.+h)*370.;
      float spot = 1.-smoothstep(.02,.32,length(fract(stars)-.5));
      sky += clear*spot*step(.991,hash(floor(stars)))*smoothstep(.04,.28,h);
    }
    vec3 body = night ? normalize(vec3(.34,.25,-1.)) : sun;
    float r = distance(d,body);
    vec3 glow = night ? vec3(.36,.57,1.) : vec3(1.,.62,.28);
    sky += glow*(.6*exp(-r*7.)*(1.-.75*rain)+2.*exp(-r*42.)*clear);
    sky = mix(sky, night ? vec3(.8,.9,1.) : vec3(1.,1.,.88), clear*(1.-smoothstep(.014,.016,r)));
    vec2 p = d.xz/(h+.09)*1.25 + drift;
    float n = billows(p);
    // Showers thicken the deck into an even overcast with darker, lower-contrast bases.
    float cover = smoothstep(.49-.3*rain,.7-.18*rain,n+.28*rain)*smoothstep(.01,.14,h);
    float rim = clamp((n-billows(p+sun.xz*.07))*4.,-.3,.4)*(1.-.7*rain);
    vec3 deck = cloud*mix(1.25-n*.74+rim, .98-n*.42, rain);
    sky = mix(sky, deck, cover*mix(.91,.97,rain));
    // Distant veils of rain grey the lower sky into the horizon.
    sky = mix(sky, horizon, rain*.55*(1.-smoothstep(0.,.32,h)));
    sky += flash*vec3(.72,.78,1.)*(.45+.55*cover)*(.6+.4*smoothstep(0.,.4,h));
    gl_FragColor = vec4(sky,1.);
    #include <colorspace_fragment>
  }
`;

// `light` is the live (rain blended) palette; `weather` carries the eased rain and lightning flash.
export function Atmosphere({ light, weather, active }) {
  const drift = useMemo(() => new Vector2(), []);
  const uniforms = useMemo(() => ({
    drift: { value: drift },
    horizon: { value: light.horizon }, zenith: { value: light.zenith },
    cloud: { value: light.cloud }, sun: { value: light.direction },
    night: { value: light.night }, rain: { value: 0 }, flash: { value: 0 },
  }), [light, drift]);
  useFrame((_, delta) => {
    uniforms.night.value = light.night;
    uniforms.rain.value = weather.rain;
    uniforms.flash.value = weather.flash;
    if (active) drift.x += Math.min(delta, .05) * (.017 + .03 * weather.rain);
  });
  return <mesh frustumCulled={false} renderOrder={100}>
    <boxGeometry />
    <shaderMaterial side={BackSide} depthWrite={false}
      uniforms={uniforms} vertexShader={vertexShader} fragmentShader={fragmentShader} />
  </mesh>;
}
