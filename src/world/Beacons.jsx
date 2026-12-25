import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { AdditiveBlending, CanvasTexture, Color, CylinderGeometry, DoubleSide, Matrix4, ShaderMaterial,
  SpriteMaterial, SRGBColorSpace } from 'three';
import { landmarkPlaces } from '../geo/places.js';
import { project } from '../geo/projection.js';
import { rideStatus } from './usePassenger.js';

// Tourist landmarks seen while walking or riding: a soft column of light above each
// one and a floating name board in English and Nepali, scaled to stay legible.
const devanagari = '"Noto Sans Devanagari","Mukta","Nirmala UI","Kohinoor Devanagari","Devanagari Sangam MN",FreeSans,sans-serif';
const nature = new Set(['Lake', 'Waterfall', 'Gorge', 'Viewpoint', 'Park', 'Waterfront', 'Cave']);
const gold = new Color('#ffc66e'), teal = new Color('#8fe3d4'), bright = new Color('#ffe7a3');

function fit(ctx, text, weight, size, family, width) {
  let px = size;
  do ctx.font = `${weight} ${px}px ${family}`; while (ctx.measureText(text).width > width && --px > 18);
}

function board(place) {
  const canvas = document.createElement('canvas');
  canvas.width = 512; canvas.height = 196;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = 'rgba(15,49,52,.9)';
  ctx.beginPath(); ctx.roundRect(6, 6, 500, 150, 22); ctx.fill();
  ctx.beginPath(); ctx.moveTo(236, 155); ctx.lineTo(256, 186); ctx.lineTo(276, 155); ctx.fill();
  ctx.fillStyle = '#ffd592'; ctx.fillRect(40, 148, 432, 5);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff6e5';
  fit(ctx, place.name, 'bold', 46, 'system-ui,sans-serif', 456);
  ctx.fillText(place.name, 256, 66);
  ctx.fillStyle = '#ffd592';
  fit(ctx, place.nepali ?? '', '600', 40, devanagari, 456);
  ctx.fillText(place.nepali ?? '', 256, 122);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

const beamMaterial = () => new ShaderMaterial({
  transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide,
  uniforms: { time: { value: 0 } },
  vertexShader: `
    varying float vHeight; varying vec3 vColor; varying vec3 vNormal; varying vec3 vView;
    void main(){
      vHeight=position.y;
      vColor=vec3(1.);
      #ifdef USE_INSTANCING_COLOR
        vColor=instanceColor;
      #endif
      vec4 world=modelMatrix*instanceMatrix*vec4(position,1.);
      vec4 view=viewMatrix*world;
      vView=-view.xyz;
      vNormal=normalize((viewMatrix*modelMatrix*instanceMatrix*vec4(normal,0.)).xyz);
      gl_Position=projectionMatrix*view;
    }`,
  fragmentShader: `
    uniform float time; varying float vHeight; varying vec3 vColor; varying vec3 vNormal; varying vec3 vView;
    void main(){
      float facing=abs(dot(normalize(vNormal),normalize(vView)));
      float core=pow(facing,2.2);
      float rise=pow(1.-vHeight,1.6)*smoothstep(0.,.04,vHeight);
      float shimmer=.86+.14*sin(vHeight*26.-time*1.7);
      gl_FragColor=vec4(vColor*core*rise*shimmer,1.);
    }`,
});

export function Beacons({ terrain, night, visible }) {
  const camera = useThree(state => state.camera);
  const sites = useMemo(() => landmarkPlaces.map(place => {
    const [x, z] = project(place.coordinates);
    return { place, x, z, y: terrain.heightAt(x, z), color: nature.has(place.category) ? teal : gold,
      tall: place.category === 'Lake' ? 190 : 120 + (place.radius ?? 8) * 2 };
  }), [terrain]);
  const textures = useMemo(() => sites.map(site => board(site.place)), [sites]);
  const sprites = useMemo(() => textures.map(map => new SpriteMaterial({ map, transparent: true, depthWrite: false, fog: false })), [textures]);
  const geometry = useMemo(() => new CylinderGeometry(1, 1, 1, 20, 1, true).translate(0, .5, 0), []);
  const material = useMemo(beamMaterial, []);
  const beams = useRef(null), labels = useRef([]);
  const scratch = useMemo(() => ({ matrix: new Matrix4(), color: new Color() }), []);
  useEffect(() => () => {
    for (const texture of textures) texture.dispose();
    for (const sprite of sprites) sprite.dispose();
  }, [textures, sprites]);
  useEffect(() => () => { geometry.dispose(); material.dispose(); }, [geometry, material]);
  useLayoutEffect(() => {
    const mesh = beams.current;
    for (let i = 0; i < sites.length; i++) mesh.setColorAt(i, sites[i].color);
  }, [sites]);

  useFrame((_, delta) => {
    const mesh = beams.current;
    if (!mesh) return;
    material.uniforms.time.value += Math.min(delta, .1);
    const { x: cx, z: cz } = camera.position;
    const destination = rideStatus.to, inside = rideStatus.inside;
    const strength = night ? 1 : .62;
    // Name boards for the nearest few places (and the trip's destination) keep the view calm.
    const order = sites.map((site, i) => [Math.hypot(site.x - cx, site.z - cz), i]).sort((a, b) => a[0] - b[0]);
    const named = new Set(order.slice(0, 6).map(([, i]) => i));
    for (const [distance, i] of order) {
      const site = sites[i], target = site.place.id === destination;
      // Hide the crowd while riding; keep the place you are heading to.
      const shown = visible && (!inside || target) ? 1 : 0;
      const near = Math.min(1, Math.max(0, (distance - 30) / 90));
      const far = 1 - Math.min(1, Math.max(0, (distance - 4200) / 1800));
      const pulse = target ? 1.25 + .35 * Math.sin(material.uniforms.time.value * 2.4) : 1;
      const glow = shown * near * far * strength * pulse;
      const radius = Math.max(2.2, distance * .0042) * (target ? 1.4 : 1);
      scratch.matrix.makeScale(radius, glow > .002 ? site.tall : 0, radius).setPosition(site.x, site.y, site.z);
      mesh.setMatrixAt(i, scratch.matrix);
      mesh.setColorAt(i, scratch.color.copy(target ? bright : site.color).multiplyScalar(glow * .55));
      const label = labels.current[i];
      if (!label) continue;
      const board = visible && (!inside || target) && (named.has(i) || target);
      const fade = Math.min(1, Math.max(0, (distance - 24) / 40)) * (1 - Math.min(1, Math.max(0, (distance - 3000) / 900)));
      label.visible = board && fade > .01;
      if (!label.visible) continue;
      label.material.opacity = fade;
      const width = Math.min(170, Math.max(9, distance * .12));
      label.scale.set(width, width * 196 / 512, 1);
      label.position.set(site.x, site.y + Math.min(site.tall * .6, 16 + distance * .045), site.z);
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.instanceColor.needsUpdate = true;
  });

  return <group>
    <instancedMesh ref={beams} args={[geometry, material, sites.length]} frustumCulled={false} renderOrder={2} />
    {sites.map((site, i) => <sprite key={site.place.id} ref={node => { labels.current[i] = node; }}
      material={sprites[i]} center={[.5, 0]} renderOrder={3} visible={false} />)}
  </group>;
}
