import { foot } from './gait.js';
const skin=['#b9744f','#945535','#dd986a','#f3bf91','#814837'];
const cloth=['#e8a527','#2c737a','#a23646','#527c9c','#806a96','#433838','#ecd9b1','#cb6437'];
const jeans=['#30435a','#55373e','#584837','#354540'];

export function person(draw,seed,phase,stride,role='walker',{run=0,breath=0}={}) {
  const tone=skin[seed%skin.length];
  const shirt=role==='player'?'#196a79':role==='student'?'#b8d9ef':role==='vendor'?'#e9dbb7':cloth[(seed>>>3)%cloth.length];
  const pants=jeans[(seed>>>6)%4];
  const swing=Math.cos(phase)*stride, lift=Math.sin(phase)**2*(.035+.048*run)*stride+.006*Math.sin(breath)*(1-stride);
  const box=(shape,x,y,z,w,h,d,color,pitch=0,roll=0)=>draw(shape,x,y+lift,z+Math.max(0,y-.9)*run*.19,w,h,d,color,pitch,roll);
  box('round',0,1.58,.01,.224,.286,.24,tone);
  box('round',0,1.665,-.024,.238,.164,.246,'#281d1c');
  box('round',0,1.45,0,.13,.19,.13,tone);
  box('round',0,1.19,0,.426,.61,.259,shirt);
  box('box',0,1.03,0,.342,.32,.193,shirt);
  box('round',0,.886,0,.356,.25,.236,pants);
  box('round',0,.98,0,.393,.26,.244,shirt);
  for(const side of [-1,1]) {
    box('round',side*.106,1.575,.009,.043,.066,.042,tone);
    box('round',side*.044,1.591,.119,.019,.014,.012,'#362826');
  }
  if(role==='tourist'||role==='student'||role==='player'||seed%5===0) {
    box('box',0,1.17,-.154,.322,.43,.155,role==='player'?'#bb642c':cloth[(seed>>>7)%8]);
    box('box',0,1.111,-.24,.252,.155,.075,'#72412e');
    box('box',0,1.199,-.247,.26,.023,.067,'#f0c78c');
    for(const side of [-1,1]) box('box',.126*side,1.27,.078,.038,.34,.084,'#473c31');
  }
  if(role==='tourist'||seed%7===0) box('round',0,1.71,.045,.32,.076,.375,shirt);
  if(role==='vendor') box('box',0,1.03,.124,.28,.55,.035,'#3c624e');
  for(const side of [-1,1]) {
    const {z:az,y:ay}=foot(phase,side,stride,run);
    const hip=.886+lift;
    const ky=(hip+ay)/2 + az*.12*stride;
    const kz=az/2+.052+(.12+.12*run)*stride*Math.max(0,(ay-.08)/.35);
    const leg=(y,z,endY,endZ,width,depth)=>{
      draw('round',side*.102,(y+endY)/2,(z+endZ)/2,width,
        Math.hypot(endY-y,endZ-z)+.08,depth,pants,Math.atan2(z-endZ,y-endY));
    };
    leg(hip,0,ky,kz,.162,.185);
    leg(ky,kz,ay,az,.128,.144);
    draw('round',side*.102,ay-.019,az+.047,.145,.121,.26,'#272528');
    const arm=role==='vendor'?-.56+Math.sin(phase)*.13:side*swing*(.46+.34*run);
    const ey=1.343-.29*Math.cos(arm),ez=-.29*Math.sin(arm);
    const fore=arm-.22-stride*.22-run*.69;
    box('round',side*.187,1.328,0,.119,.17,.128,shirt);
    box('round',side*.222,(ey+1.343)/2,ez/2,.138,.367,.142,shirt,arm,side*.11);
    box('round',side*.246,ey-.136*Math.cos(fore),ez-.136*Math.sin(fore),.098,.34,.102,tone,fore);
    box('round',side*.246,ey-.295*Math.cos(fore),ez-.295*Math.sin(fore),.095,.14,.112,tone);
  }
}
