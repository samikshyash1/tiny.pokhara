// Local +Z points forwards, +X is the left (boarding) side. All units in metres.
export const cabin={doorZ:.63,seatX:.55,seatZ:-.83,floor:.46,eye:1.82,halfWidth:.99};
export function microbus(draw,actor,night,tyre,lamp){
  const {door=0,detailed=false,steering=0}=actor;
  const green='#a2d985',trim='#357354',frame='#263a39',chrome='#bac7be';
  const box=(...args)=>draw('box',...args);
  const pane=(x,y,z,w,h,d,pitch=0)=>draw('glass',x,y,z,w,h,d,'#bbe4e7',pitch);
  const cushion='#365161',fabric='#65888a';
  const seat=(x,z)=>{
    box(x,.68,z,.54,.37,.46,frame);
    box(x,.92,z,.55,.13,.51,fabric);
    box(x,1.27,z-.226,.56,.71,.119,cushion,-.084);
    if(detailed){
      box(x,1.27,z-.153,.49,.58,.075,fabric,-.084);
      draw('round',x,1.68,z-.252,.39,.22,.165,cushion);
      box(x,1.52,z-.303,.32,.042,.042,chrome);
    }
  };
  box(0,.394,0,1.93,.132,5.18,'#454944');
  box(0,2.385,-.069,1.99,.134,5.09,green);
  box(0,2.301,-.06,1.87,.047,4.96,'#e7e2d1');
  box(0,.848,-2.555,1.97,.94,.105,green);
  box(0,.854,2.52,1.96,.932,.2,green);
  pane(0,1.794,-2.555,1.78,1.01,.026);
  pane(0,1.781,2.43,1.84,1.085,.023,-.19);
  box(0,2.242,2.35,1.96,.22,.09,trim);
  box(0,2.224,-2.555,1.96,.18,.088,trim);
  box(0,.746,2.631,1.02,.34,.047,frame);
  for(let i=0;i<4;i++) box(0,.615+i*.083,2.66,.94,.021,.024,chrome);
  for(const s of [-1,1]){
    for(const z of [-1.72,1.72]) tyre(.9*s,z,.364,.218);
    box(0,.37,2.627*s,1.99,.139,.14,frame);
    box(0,.614,s*2.685,.5,.15,.04,'#802823');
    box(.96*s,1.79,-2.542,.075,1.12,.116,green);
    box(.95*s,1.79,2.42,.092,1.11,.093,green,-.19);
    box(1.065*s,1.61,2.12,.293,.053,.069,frame);
    box(1.21*s,1.67,2.12,.153,.289,.093,frame);
    box(1.21*s,1.67,2.064,.127,.257,.023,chrome);
    lamp(.746*s,.865,2.631,.386,'#fff8db');
    lamp(.836*s,.9,-2.622,.225,'#e44330');
    lamp(.836*s,.735,-2.622,.225,'#f9a347');
    if(detailed) box(.437*s,1.436,2.528,.701,.026,.026,frame,0,.151);
    for(const [a,b] of [[-2.55,-1.26],[-1.26,.03],[.03,1.23],[1.23,2.4]]){
      const sliding=s===1 && a===.03;
      const x=s*.957+(sliding?door*.104:0),z=(a+b)/2-(sliding?door*1.26:0),len=b-a;
      box(x,.866,z,.079,.862,len,green);
      box(x+s*.046,1.088,z,.022,.119,len,trim);
      box(x+s*.046,.968,z,.026,.041,len,'#ffd16e');
      box(x+s*.046,.504,z,.024,.102,len,'#929e78');
      pane(x,1.78,z,.022,1.002,len-.055);
      for(const end of [-1,1]) box(x,1.781,z+end*(len-.032)/2,.07,1.03,.043,frame);
      box(x,1.284,z,.084,.053,len,frame);
      if(sliding){
        box(x+.056,1.173,z+.436,.063,.044,.171,chrome);
        box(x,2.264,z,.069,.119,len,green);
      }
    }
    for(const z of [-1.93,-.83]) seat(s*.55,z);
  }
  if(!detailed) return;
  box(.999,.29,.63,.36,.071,1.14,frame);
  box(.999,.335,.63,.38,.018,1.14,'#efb13e');
  seat(-.52,1.439);
  seat(.55,1.643);
  seat(-.55,.368);
  box(0,1.151,2.239,1.782,.284,.378,frame);
  box(-.52,1.328,2.11,.47,.132,.139,'#161d21');
  box(-.52,1.266,1.974,.084,.082,.312,frame,.29);
  draw('ring',-.52,1.32,1.872,.403,.403,.403,frame,-.46,steering*.66);
  box(-.52,1.32,1.87,.34,.039,.044,frame,-.46,steering*.66);
  box(0,2.092,2.168,.331,.106,.032,chrome);
  box(0,2.198,2.19,.034,.174,.037,frame);
  for(const x of [-.236,.236]) box(x,2.129,-.487,.036,.036,3.62,chrome);
  for(const z of [.024,1.234]) box(.852,1.43,z,.039,1.78,.039,'#e9b439');
  for(const z of [-1.41,.658]){
    draw(night?'lit':'box',0,2.266,z,.335,.039,.165,'#fff2ce');
    for(const x of [-.623,.623]) box(x,2.258,z,.176,.034,.182,frame);
  }
}
