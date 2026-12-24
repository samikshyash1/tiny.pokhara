import { BoxGeometry,Color,CylinderGeometry,DirectionalLight,HemisphereLight,InstancedMesh,MeshBasicMaterial,
  MeshStandardMaterial,Object3D,PerspectiveCamera,Scene,SphereGeometry,TorusGeometry,WebGLRenderer } from 'three';
import { anatomy,limits,finish } from '../world/anatomy.js';
import { person,isGirl } from '../simulation/people.js';

// Framing for wardrobe cards: full length, head and shoulders, and a close face.
const frames={body:{eye:[0,1.02,3.9],aim:[0,.9,0],fov:27},bust:{eye:[0,1.42,1.45],aim:[0,1.34,0],fov:30},
  face:{eye:[.08,1.64,.78],aim:[0,1.6,0],fov:30}};

// One small offscreen renderer draws still portraits of the character for the
// wardrobe cards, so every option previews the player's own skin, hair and colours.
export function portraits(width=176,height=220){
  const renderer=new WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true});
  renderer.setPixelRatio(Math.min(2,window.devicePixelRatio||1));
  renderer.setSize(width,height,false);
  const scene=new Scene(),camera=new PerspectiveCamera(27,width/height,.05,30);
  scene.add(new HemisphereLight('#fff1df','#6d5648',1.3));
  for(const [x,y,z,i,c] of [[2.6,5,4,2.5,'#fff3e2'],[-3,2.2,-2.5,1.6,'#ffc9a0'],[-2,1.6,3,.6,'#b9cdf5']]){
    const light=new DirectionalLight(c,i);
    light.position.set(x,y,z);
    scene.add(light);
  }
  const meshes={},owned=[];
  const add=(name,geometry,material,count,own)=>{
    const mesh=new InstancedMesh(geometry,material,count);
    mesh.frustumCulled=false;
    scene.add(mesh);
    meshes[name]=mesh;
    owned.push(material);
    if(own) owned.push(geometry);
  };
  add('box',new BoxGeometry(),new MeshStandardMaterial({roughness:.73}),188,true);
  add('round',new SphereGeometry(.5,26,18),new MeshStandardMaterial({roughness:.73}),72,true);
  add('wheel',new CylinderGeometry(.5,.5,1,16),new MeshStandardMaterial({roughness:.73}),8,true);
  add('lit',new BoxGeometry(),new MeshBasicMaterial(),8,true);
  add('glass',new BoxGeometry(),new MeshStandardMaterial({transparent:true,opacity:.22,depthWrite:false}),16,true);
  add('ring',new TorusGeometry(.45,.052,8,24),new MeshStandardMaterial(),1,true);
  for(const [name,geometry] of Object.entries(anatomy)) add(name,geometry,new MeshStandardMaterial({roughness:.8,...finish[name]}),limits[name]);
  const base=new Object3D(),part=new Object3D(),color=new Color();
  function draw(shape,x,y,z,w,h,d,tint,pitch=0,roll=0,yaw=0){
    const mesh=meshes[shape];
    if(mesh.count>=mesh.instanceMatrix.count) return;
    part.position.set(x,y,z);
    part.rotation.set(pitch,yaw,roll,'YXZ');
    part.scale.set(w,h,d);
    part.updateMatrix();
    part.matrix.premultiply(base.matrix);
    mesh.setMatrixAt(mesh.count,part.matrix);
    mesh.setColorAt(mesh.count++,color.set(tint));
  }
  return {
    shot(profile,frame='body',heading=-.32){
      for(const mesh of Object.values(meshes)) mesh.count=0;
      const girl=isGirl(0,profile);
      base.position.set(0,0,0);
      base.rotation.set(0,heading,0);
      base.scale.set(girl?.91:.95,girl?.965:1,1);
      base.updateMatrix();
      person(draw,87291,0,0,'player',{profile,outfit:profile.outfit,breath:1.2,umbrella:false},true);
      for(const mesh of Object.values(meshes)){
        mesh.instanceMatrix.needsUpdate=true;
        if(mesh.instanceColor) mesh.instanceColor.needsUpdate=true;
      }
      const view=frames[frame];
      camera.fov=view.fov;
      camera.position.set(...view.eye);
      camera.lookAt(...view.aim);
      camera.updateProjectionMatrix();
      renderer.render(scene,camera);
      return renderer.domElement.toDataURL('image/png');
    },
    dispose(){
      for(const item of owned) item.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
