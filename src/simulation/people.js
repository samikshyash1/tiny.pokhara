const skin=['#b9744f','#945535','#dd986a','#f3bf91','#814837'];
const cloth=['#e8a527','#2c737a','#a23646','#527c9c','#806a96','#433838','#ecd9b1','#cb6437'];
const jeans=['#30435a','#55373e','#584837','#354540'];

export function person(draw,seed,phase,stride,role='walker') {
  const tone=skin[seed%skin.length];
  const shirt=role==='player'?'#196a79':role==='student'?'#b8d9ef':role==='vendor'?'#e9dbb7':cloth[(seed>>>3)%cloth.length];
  const pants=jeans[(seed>>>6)%4];
  const swing=Math.sin(phase)*stride, lift=Math.abs(Math.sin(phase))*.037*stride;
  const box=(shape,x,y,z,w,h,d,color,pitch=0,roll=0)=>draw(shape,x,y+lift,z,w,h,d,color,pitch,roll);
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
    const thigh=side*swing*.55;
    const knee=thigh+Math.max(0,-side*Math.cos(phase))*.82*stride;
    const ky=.88-.4*Math.cos(thigh),kz=-.4*Math.sin(thigh);
    const ay=ky-.39*Math.cos(knee),az=kz-.39*Math.sin(knee);
    box('round',side*.102,(ky+.88)/2,kz/2,.162,.5,.185,pants,thigh);
    box('round',side*.102,(ay+ky)/2,(az+kz)/2,.128,.48,.144,pants,knee);
    box('round',side*.102,ay-.018,az+.047,.145,.121,.26,'#272528');
    const arm=role==='vendor'?-.56+Math.sin(phase)*.13:-side*swing*.46;
    const ey=1.343-.29*Math.cos(arm),ez=-.29*Math.sin(arm);
    const fore=arm-.22-stride*.22;
    box('round',side*.187,1.328,0,.119,.17,.128,shirt);
    box('round',side*.222,(ey+1.343)/2,ez/2,.138,.367,.142,shirt,arm,side*.11);
    box('round',side*.246,ey-.136*Math.cos(fore),ez-.136*Math.sin(fore),.098,.34,.102,tone,fore);
    box('round',side*.246,ey-.295*Math.cos(fore),ez-.295*Math.sin(fore),.095,.14,.112,tone);
  }
}
