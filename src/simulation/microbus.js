import { person } from './people.js';
// Local +Z points forwards, +X is the left (boarding) side. All units in metres.
export const cabin={doorZ:.63,seatX:.55,seatZ:-.83,floor:.46,eye:1.82,halfWidth:.99};
// Toyota HiAce high-roof commuter in a white and green Lakeside livery.
export function microbus(draw,actor,night,tyre,lamp){
  const {door=0,detailed=false,steering=0}=actor;
  const white='#eeede6',green='#2f8a57',frame='#263a39',chrome='#bac7be',black='#1a1c1d';
  const box=(...args)=>draw('box',...args);
  const pane=(x,y,z,w,h,d,pitch=0)=>draw('glass',x,y,z,w,h,d,'#bbe4e7',pitch);
  const cushion='#5c1d27',fabric='#8a2e3a',rake=-.36;
  const seat=(x,z)=>{
    box(x,.68,z,.54,.37,.46,frame);
    box(x,.92,z,.55,.13,.51,fabric);
    box(x,1.27,z-.226,.56,.71,.119,cushion,-.084);
    if(detailed){
      box(x,1.27,z-.153,.49,.58,.075,fabric,-.084);
      draw('round',x,1.68,z-.252,.39,.22,.165,'#ece4d2');
      box(x,1.52,z-.303,.32,.042,.042,chrome);
    }
  };
  box(0,.394,0,1.93,.132,5.18,'#454944');
  draw('nose',0,0,0,1,1,1,white);
  draw('slab',0,2.41,-.17,1.99,.22,4.88,white);
  box(0,2.301,-.22,1.87,.047,4.64,'#e7e2d1');
  box(0,.848,-2.555,1.97,.94,.105,white);
  pane(0,1.794,-2.555,1.78,1.01,.026);
  pane(0,1.8,2.3,1.84,1.05,.023,rake);
  box(0,2.28,2.14,1.96,.1,.12,white,rake);
  box(0,2.224,-2.555,1.96,.18,.088,white);
  box(0,.82,2.69,1.0,.22,.03,frame);
  for(let i=0;i<2;i++) box(0,.78+i*.08,2.7,.92,.02,.02,chrome);
  box(0,.5,-2.615,1.9,.2,.02,green);
  for(const s of [-1,1]){
    tyre(.93*s,-1.72,.364,.218,undefined,undefined,2);
    tyre(.93*s,1.72,.364,.218,undefined,undefined,2);
    for(const z of [-1.72,1.72]){
      draw('well',s*1.02,.364,z,.02,.88,.88,'#141516');
      draw('fender',s*1.02,.364,z,.05,.92,.92,black,0,0,0);
    }
    box(0,.37,2.66*s,2.0,.15,.14,black);
    box(.957*s,1.79,2.33,.085,1.0,.2,white,rake);
    box(.96*s,1.79,2.42,.07,1.0,.05,frame,rake);
    box(.96*s,1.79,-2.542,.075,1.12,.116,white);
    box(1.065*s,1.61,2.12,.293,.053,.069,frame);
    box(1.21*s,1.67,2.12,.153,.289,.093,frame);
    box(1.21*s,1.67,2.064,.127,.257,.023,chrome);
    box(.6*s,.9,2.655,.36,.16,.05,'#dfe7ea');
    lamp(.6*s,.9,2.67,.3,'#fff8db');
    lamp(.86*s,.95,-2.61,.2,'#e44330');
    lamp(.86*s,.8,-2.61,.2,'#f9a347');
    if(detailed) box(.4*s,1.39,2.47,.68,.026,.026,frame,rake,.151*s);
    for(const [a,b] of [[-2.55,-1.26],[-1.26,.03],[.03,1.23],[1.23,2.25]]){
      const sliding=s===1 && a===.03;
      const x=s*.957+(sliding?door*.104:0),z=(a+b)/2-(sliding?door*1.26:0),len=b-a;
      box(x,.866,z,.079,.862,len,white);
      box(x+s*.046,.6,z,.024,.3,len,green);
      box(x+s*.046,.8,z,.026,.05,len,'#ffd16e');
      box(x+s*.046,1.1,z,.024,.035,len,'#c8322b');
      pane(x,1.78,z,.022,1.002,len-.055);
      for(const end of [-1,1]) box(x,1.781,z+end*(len-.032)/2,.07,1.03,.043,frame);
      box(x,1.284,z,.084,.053,len,frame);
      if(sliding){
        box(x+.056,1.173,z+.436,.063,.044,.171,chrome);
        box(x,2.264,z,.069,.119,len,white);
      }
    }
    for(const z of [-1.93,-.83]) seat(s*.55,z);
  }
  plate(box,0,.6,2.705,.42,1,'#121314',1);
  plate(box,0,.62,-2.63,.42,-1,'#121314',1);
  if(!detailed) return;
  box(.999,.29,.63,.36,.071,1.14,frame);
  box(.999,.335,.63,.38,.018,1.14,'#efb13e');
  seat(-.52,1.439);
  seat(.55,1.643);
  seat(-.55,.368);
  box(0,1.19,2.26,1.782,.284,.42,frame);
  box(-.52,1.328,2.11,.47,.132,.139,'#161d21');
  box(-.52,1.266,1.974,.084,.082,.312,frame,.29);
  draw('ring',-.52,1.32,1.872,.403,.403,.403,frame,-.46,steering*.66);
  box(-.52,1.32,1.87,.34,.039,.044,frame,-.46,steering*.66);
  box(0,2.06,2.08,.331,.106,.032,chrome);
  box(0,2.2,2.1,.034,.174,.037,frame);
  for(const x of [-.236,.236]) box(x,2.129,-.487,.036,.036,3.62,chrome);
  for(const z of [.024,1.234]) box(.852,1.43,z,.039,1.78,.039,'#e9b439');
  for(const z of [-1.41,.658]){
    draw(night?'lit':'box',0,2.266,z,.335,.039,.165,'#fff2ce');
    for(const x of [-.623,.623]) box(x,2.258,z,.176,.034,.182,frame);
  }
  // Cabin touches of a Pokhara microbus: prayer flags along the windscreen,
  // a Ganesh picture and marigold garland, dash fur, gathered curtains.
  box(0,2.235,2.04,1.7,.008,.008,'#d9d2c0');
  for(let i=0;i<10;i++) box(-.81+i*.18,2.17,2.04,.15,.12,.006,['#2f63c4','#f4f1e8','#c8322b','#2c9a4b','#f6c431'][i%5],.06*Math.sin(i*1.7));
  box(0,1.43,2.33,.17,.19,.02,'#d8a441',-.3);
  box(0,1.43,2.32,.12,.14,.006,'#e2672c',-.3);
  draw('round',0,1.348,2.3,1.3,.045,.24,'#7a2430');
  for(let i=0;i<7;i++){
    const t=i/3-1;
    draw('round',t*.13,1.86+.12*t*t,2.075,.045,.045,.045,i%2?'#f6a21a':'#f2c12e');
  }
  box(0,.468,-.25,.86,.012,3.6,'#2b2d2e');
  for(const s of [-1,1]){
    box(.925*s,2.235,-1.1,.012,.012,3.4,chrome);
    for(const z of [-2.47,-1.2,-.02]) box(.915*s,1.86,z,.05,.78,.11,'#7c2433');
  }
  // The khalasi stands at the doorway, facing the passengers.
  const turn=Math.PI-.5,c=Math.cos(turn),sn=Math.sin(turn);
  person((shape,x,y,z,w,h,d,color,pitch=0,roll=0,yaw=0)=>draw(shape,.6+x*c+z*sn,.46+y,1.02-x*sn+z*c,w,h,d,color,pitch,roll,yaw+turn),
    49,0,0,'walker',{outfit:'Shirt & jeans',umbrella:false,breath:(actor.phase??0)*.05},true);
}
// Nepali number plates: black with white script for public transport, red for private.
export function plate(box,x,y,z,w,side,color='#121314',lines=2){
  box(x,y,z,w,w*.3,.02,color);
  box(x,y+(lines-1)*w*.055,z+side*.012,w*.7,w*.07,.006,'#f4f1e8');
  if(lines>1) box(x,y-w*.07,z+side*.012,w*.55,w*.07,.006,'#f4f1e8');
}
