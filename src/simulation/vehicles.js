const paints=['#d3d7d5','#346183','#bd4438','#34413d','#e3b746','#376967'];

export function vehicle(draw,{kind,seed,phase},night) {
  const paint=paints[seed%paints.length],steel='#889191',rubber='#242726',glass='#324d5b';
  const box=(...args)=>draw('box',...args);
  const tyre=(x,z,r,w)=>{
    draw('wheel',x,r,z,2*r,w,2*r,rubber,0,Math.PI/2);
    draw('wheel',x,r,z,1.25*r,w+.012,1.25*r,steel,0,Math.PI/2);
    box(x,r,z,w+.022,.055,r*1.21,'#374246',phase);
  };
  const lamp=(x,y,z,w,color)=>draw(night?'lit':'box',x,y,z,w,.14,.075,color);
  if(kind==='Car'){
    box(0,.61,0,1.77,.62,4.1,paint);
    box(0,1.133,-.24,1.56,.54,2.38,glass);
    box(0,1.431,-.24,1.65,.11,2.45,paint);
    box(0,.52,2.05,1.15,.22,.05,rubber);
    box(0,.35,-2.05,1.78,.14,.09,rubber);
    box(0,.579,-2.066,.421,.148,.04,'#b42427');
    box(0,.843,-2.063,.761,.037,.05,steel);
    box(0,1.064,-1.477,1.264,.032,.06,rubber);
    box(0,1.457,-1.51,1.67,.057,.21,paint);
    for(const side of [-1,1]) box(side*.666,1.511,-.28,.044,.055,1.85,steel);
    for(const s of [-1,1]){
      for(const z of [-1.34,-.28,.85]) box(s*.78,1.15,z,.08,.55,.09,paint);
      for(const z of [-1.29,1.29]) tyre(s*.835,z,.33,.23);
      box(s*.912,1.04,.75,.24,.135,.24,paint);
      lamp(s*.63,.763,2.055,.405,'#fff5bf');
      lamp(s*.67,.763,-2.055,.356,'#ff4326');
    }
    return;
  }
  const scooter=kind==='Scooter',r=scooter?.237:.305;
  for(const s of [-1,1]) tyre(0,s*.674,r,.145);
  box(0,.34,-.03,.37,.132,1.41,rubber);
  draw('round',0,.59,-.37,.503,.444,.922,paint);
  box(0,.787,-.257,.416,.12,.762,rubber);
  if(scooter) box(0,.69,.48,.443,.704,.169,paint,-.18);
  else draw('round',0,.76,.209,.465,.467,.625,paint);
  box(0,.72,.596,.094,.895,.116,steel,-.237);
  box(0,1.126,.467,.794,.074,.08,steel);
  lamp(0,1.028,.631,.247,'#fff5bf');
  lamp(0,.668,-.81,.231,'#ff3016');
  draw('round',0,1.145,-.117,.466,.707,.344,paints[(seed+2)%6],scooter?.06:.28);
  draw('round',0,1.627,.023,.335,.382,.358,rubber);
  draw('round',0,1.643,.148,.306,.173,.175,steel);
  for(const side of [-1,1]) {
    box(.228*side,.762,.078,.163,.154,.53,glass,.364);
    box(.228*side,.531,.22,.145,.434,.133,glass,-.22);
    box(.238*side,.342,.245,.166,.105,.25,rubber);
    box(.238*side,1.241,.212,.126,.134,.588,paints[(seed+2)%6],.435);
  }
}
