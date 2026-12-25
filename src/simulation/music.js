// Original lok-geet and adhunik style tunes for the cabin radio, written in sargam. Bars are
// space separated notes: S r R g G m M P d D n N, ' for the upper and , for the lower octave,
// a digit for eighth notes, - for rest, ~ for a meend slide from the previous note, ^ for a kan grace.
export const songs=[
  {name:'Phewa ko saanjh',sa:587,step:.19,meter:6,form:'i a b a b A B i',parts:{
    i:['P3 D2 S\'1','~R\'4 S\'2','D2 P2 G2','R4 -2'],
    a:['S2 R1 G2 G1','P2 G1 R3','G2 P1 D2 P1','~G6','S2 R1 G2 P1','D2 P1 G2 R1','^R2 G1 R2 D,1','~S6'],
    b:['P2 D1 S\'3','R\'2 S\'1 D2 P1','D2 S\'1 D2 P1','~G6','P2 D1 S\'2 R\'1','^G\'2 R\'1 S\'3','D2 P1 G2 R1','~S6']}},
  {name:'Bazaar ko mela',sa:523,step:.155,meter:8,form:'i a b A B b i',parts:{
    i:['S\'4 n2 D2','P4 m2 G2','R2 G2 m2 G2','~S8'],
    a:['G2 m1 G1 R2 S2','R2 G2 m2 P2','n2 D1 P1 m2 G2','~R6 -2','G2 m1 G1 R2 S2','R2 G2 m2 G2','R2 S1 n,1 S4','S6 -2'],
    b:['P2 P1 n1 ~S\'4','n2 D2 P4','m2 P1 D1 n2 D2','~P6 -2','S\'2 n1 D1 P2 m2','G2 m2 P4','^m2 G1 R1 S2 R2','~S8']}},
  {name:'Himal pari',sa:466,step:.27,meter:6,form:'i a b A b i',parts:{
    i:['D,3 S3','R3 ~m3','P2 m1 R3','~S6'],
    a:['S3 R2 m1','~P4 m2','R2 m1 P2 D1','~P6','D2 P1 m2 R1','m3 R2 S1','R2 S1 D,2 S1','~S6'],
    b:['P2 D1 S\'3','D2 S\'1 ~R\'3','S\'2 D1 P2 m1','~P6','m2 P1 D2 S\'1','^R\'2 S\'1 D3','P2 m1 R2 m1','~S6']}},
  {name:'Deurali ko bato',sa:554,step:.14,meter:8,form:'i a b a b B i',parts:{
    i:['P2 D2 ~S\'4','D2 P2 G4','R2 G2 P2 G1 R1','S8'],
    a:['S1 S1 R1 G1 P2 G2','R1 G1 R1 S1 D,4','S1 R1 G1 P1 D2 P2','~G4 R4','S1 S1 R1 G1 P2 D2','P1 G1 R1 G1 P4','G2 R1 S1 R2 G2','S8'],
    b:['D2 D1 S\'1 D2 P2','G2 P2 ~D4','S\'2 D1 P1 G2 R2','G4 -4','D2 D1 S\'1 R\'2 S\'2','D2 P1 G1 P4','^G2 R1 S1 R2 G2','~S8']}},
];
const swara={S:0,r:1,R:2,g:3,G:4,m:5,M:6,P:7,d:8,D:9,n:10,N:11};
export function parse(bar){
  return bar.split(' ').map(token=>{
    const [,ornament,name,marks,length]=/^([~^]?)([-SrRgGmMPdDnN])([',]*)(\d*)$/.exec(token);
    const octave=[...marks].reduce((sum,mark)=>sum+(mark==='\''?12:-12),0);
    return {ornament,semi:name==='-'?null:swara[name]+octave,length:+length||1};
  });
}

// Madal strokes: dha both heads, dhin the bending bass head, ta the slap, tin the open ring.
const groove={6:'dha dhin ta dha dhin ta',8:'dha dhin tin ta tin ta dha tin'};
const fill={6:'dha ta ta dha ta ta',8:'dha ta ta dha ta ta dha ta'};
function compile(song){
  const events=[],bars=song.meter;
  let at=0,previous=null;
  const push=(time,type,extra)=>events.push({at:time,type,...extra});
  for(const section of song.form.split(' ')){
    const part=song.parts[section.toLowerCase()],lead=section==='A'?'sarangi':'flute';
    part.forEach((bar,index)=>{
      const notes=parse(bar),intro=section==='i',last=index===part.length-1;
      push(at,'drone',{length:bars});
      if(!intro || last) (intro || index%4===3 ? fill : groove)[bars].split(' ').forEach((stroke,step)=>{
        push(at+step,stroke,{volume:step%(bars/2)?.8:1});
        if(index%4===3 && step===bars-1) push(at+step+.5,'ta',{volume:.45});
      });
      if('bB'.includes(section)) for(let beat=0;beat<bars;beat+=bars/2) push(at+beat,'jhyamta',{open:!beat});
      let time=at;
      for(const note of notes){
        if(note.semi!==null){
          push(time,lead,{semi:note.semi-(lead==='sarangi'?12:0),length:note.length,from:previous,ornament:note.ornament});
          if(section==='B') push(time+.12,'sarangi',{semi:note.semi-12,length:note.length,from:previous,soft:true});
          previous=note.semi;
        }
        time+=note.length;
      }
      // A held note leaves room for the other instrument to answer the previous bar.
      if(index && notes[0].length>=4 && section!=='i'){
        let answer=at+1;
        for(const note of parse(part[index-1]).filter(n=>n.semi!==null).slice(-3)){
          if(answer+note.length>at+bars) break;
          push(answer,lead==='flute'?'sarangi':'flute',{semi:note.semi-(lead==='flute'?12:0),length:note.length,soft:true});
          answer+=note.length;
        }
      }
      at+=bars;
    });
  }
  return {events:events.sort((a,b)=>a.at-b.at),length:at};
}
const compiled=songs.map(compile);

export function nextTrack(previous,random=Math.random,count=songs.length){
  if(count<2) return 0;
  return previous<0 ? Math.floor(random()*count) : (previous+1+Math.floor(random()*(count-1)))%count;
}

export function note(ctx,out,time,freq,duration,volume,type='sine',end=freq){
  const osc=ctx.createOscillator(),gain=ctx.createGain();
  osc.type=type;
  osc.frequency.setValueAtTime(freq,time);
  osc.frequency.exponentialRampToValueAtTime(end,time+duration);
  gain.gain.setValueAtTime(0,time);
  gain.gain.linearRampToValueAtTime(volume,time+.013);
  gain.gain.exponentialRampToValueAtTime(.0001,time+duration);
  osc.connect(gain).connect(out);
  osc.start(time);
  osc.stop(time+duration+.01);
}

function band(ctx,out){
  const noise=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate),data=noise.getChannelData(0);
  for(let i=0;i<data.length;i++) data[i]=Math.random()*2-1;
  // A soft fundamental with weak upper partials, close to a bamboo flute's spectrum.
  const bamboo=ctx.createPeriodicWave?.(new Float32Array([0,1,.3,.12,.05,.02]),new Float32Array(6));
  function envelope(gain,time,attack,volume,length,release){
    gain.gain.setValueAtTime(0,time);
    gain.gain.linearRampToValueAtTime(volume,time+attack);
    gain.gain.setValueAtTime(volume,time+Math.max(attack,length-release));
    gain.gain.linearRampToValueAtTime(0,time+length);
  }
  function hiss(time,length,center,q,volume,decay=length){
    const source=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),gain=ctx.createGain();
    source.buffer=noise;
    filter.type='bandpass';
    filter.frequency.value=center;
    filter.Q.value=q;
    gain.gain.setValueAtTime(volume,time);
    gain.gain.exponentialRampToValueAtTime(.0001,time+decay);
    source.connect(filter).connect(gain).connect(out);
    source.start(time,Math.random()*1.5,length);
    return gain;
  }
  function pitch(osc,time,freq,from,ornament,length){
    if(ornament==='^'){
      osc.frequency.setValueAtTime(freq*1.122,time);
      osc.frequency.setValueAtTime(freq,time+.05);
    } else if(from && (ornament==='~' || Math.random()<.18)){
      osc.frequency.setValueAtTime(from,time);
      osc.frequency.exponentialRampToValueAtTime(freq,time+Math.min(.16,length*.45));
    } else osc.frequency.setValueAtTime(freq,time);
  }
  function vibrato(osc,time,freq,length,rate,depth,delay){
    if(length<.42) return;
    const lfo=ctx.createOscillator(),amount=ctx.createGain();
    lfo.frequency.value=rate;
    amount.gain.setValueAtTime(0,time);
    amount.gain.linearRampToValueAtTime(0,time+delay);
    amount.gain.linearRampToValueAtTime(freq*depth,time+delay+.3);
    lfo.connect(amount).connect(osc.frequency);
    lfo.start(time);
    lfo.stop(time+length+.05);
  }
  const strokes={
    dhin(time,volume){note(ctx,out,time,88,.46,.2*volume,'triangle',114);hiss(time,.03,700,1,.05*volume,.03);},
    ta(time,volume){note(ctx,out,time,415,.09,.1*volume,'sine',372);hiss(time,.06,2900,1.3,.11*volume,.055);},
    tin(time,volume){note(ctx,out,time,523,.24,.07*volume);hiss(time,.02,3400,2,.03*volume,.02);},
    dha(time,volume){strokes.dhin(time,volume);strokes.ta(time,volume*.8);},
    jhyamta(time,open){
      hiss(time,open?.4:.1,3300,6,open?.05:.035,open?.38:.09);
      if(open) for(const f of [2637,3489]) note(ctx,out,time,f,.32,.012);
    },
  };
  return {
    play(event,time,song){
      const length=event.length*song.step,sa=song.sa;
      if(strokes[event.type]) return event.type==='jhyamta' ? strokes.jhyamta(time,event.open) : strokes[event.type](time,event.volume);
      if(event.type==='drone'){
        // Harmonium reeds on lower Sa and Pa, slightly detuned against each other.
        const filter=ctx.createBiquadFilter(),gain=ctx.createGain();
        filter.type='lowpass';
        filter.frequency.value=1150;
        envelope(gain,time,.25,.022,length+.12,.2);
        filter.connect(gain).connect(out);
        for(const [ratio,cents] of [[.5,-4],[.75,3]]){
          const reed=ctx.createOscillator();
          reed.type='sawtooth';
          reed.frequency.value=sa*ratio;
          reed.detune.value=cents;
          reed.connect(filter);
          reed.start(time);
          reed.stop(time+length+.15);
        }
        return;
      }
      const freq=sa*2**(event.semi/12),from=event.from===null||event.from===undefined?null:sa*2**((event.from-(event.type==='sarangi'?12:0))/12);
      const osc=ctx.createOscillator(),gain=ctx.createGain(),soft=event.soft?.55:1;
      if(event.type==='flute'){
        if(bamboo) osc.setPeriodicWave(bamboo); else osc.type='sine';
        pitch(osc,time,freq,from,event.ornament,length);
        vibrato(osc,time,freq,length,5.2,.011,.22);
        envelope(gain,time,.05,.085*soft,length*.96,.07);
        osc.connect(gain).connect(out);
        hiss(time,.09,freq*1.6,1.2,.045*soft,.09);
        if(length>.3) hiss(time,length,freq*2.1,2.5,.012*soft);
      } else {
        // A bowed answer: bright sawtooth through a body resonance, slow bow attack.
        const body=ctx.createBiquadFilter();
        body.type='bandpass';
        body.frequency.value=1050;
        body.Q.value=1.1;
        osc.type='sawtooth';
        pitch(osc,time,freq,from,event.ornament,length);
        vibrato(osc,time,freq,length,6.1,.007,.12);
        envelope(gain,time,.13,.11*soft,length+.05,.18);
        osc.connect(body).connect(gain).connect(out);
      }
      osc.start(time);
      osc.stop(time+length+.25);
    },
  };
}

export function playlist(ctx,out,random=Math.random){
  const instruments=band(ctx,out);
  let track=-1,position=0,start=0;
  return ()=>{
    const now=ctx.currentTime,horizon=now+.24;
    if(track<0){track=nextTrack(track,random);start=now+.05;position=0;}
    const song=songs[track],{events,length}=compiled[track];
    // Resume where the song paused if the radio was off for a while.
    if(position<events.length && start+events[position].at*song.step<now-.05) start=now+.02-events[position].at*song.step;
    while(position<events.length && start+events[position].at*song.step<horizon){
      const event=events[position++];
      instruments.play(event,Math.max(now,start+event.at*song.step),song);
    }
    if(position>=events.length){
      const end=start+length*song.step+1.6;
      if(end<horizon){track=nextTrack(track,random);position=0;start=Math.max(now,end);}
    }
  };
}

// Recorded Nepali music for the cabin radio: openly licensed field recordings, credited in
// public/audio/README.md. Used when there is no personal song, before the made-up tunes above.
export const recordings=[
  {file:'/audio/music/village-song.mp3',title:'Nepali Village Song',author:'dkaufman'},
  {file:'/audio/music/flute-procession.mp3',title:'Wedding',author:'__O'},
  {file:'/audio/music/evening-song.mp3',title:'God Singing',author:'__O'},
  {file:'/audio/music/street-sarangi.mp3',title:'Sarangi',author:'captainnoone'},
];

// A shuffled playlist of the recordings through one media element. Boarding joins the first song
// somewhere in the middle, like a radio already playing; later boardings carry on where it left
// off. If a file cannot be loaded the playlist reports itself unavailable.
export function recordedRadio(ctx,out,random=Math.random,tracks=recordings){
  if(typeof window==='undefined' || typeof window.Audio!=='function' || !ctx.createMediaElementSource || !tracks.length) return null;
  const element=new window.Audio(),gain=ctx.createGain();
  element.preload='none';
  gain.gain.value=0;
  ctx.createMediaElementSource(element).connect(gain).connect(out);
  let track=-1,timer=0,playing=false,joined=false;
  const radio={available:true,element};
  function load(){
    track=nextTrack(track,random,tracks.length);
    element.src=tracks[track].file;
    element.preload='auto';
  }
  element.addEventListener('ended',()=>{
    window.clearTimeout(timer);
    // A short pause between songs, then the next one.
    timer=window.setTimeout(()=>{load();if(playing) element.play().catch(()=>{});},1400+random()*1200);
  });
  element.addEventListener('error',()=>{if(element.getAttribute('src')) radio.available=false;});
  radio.play=()=>{
    window.clearTimeout(radio.fadeTimer);
    playing=true;
    if(track<0) load();
    if(!joined){
      joined=true;
      const jump=()=>{element.currentTime=random()*element.duration*.6;};
      if(Number.isFinite(element.duration)) jump(); else element.addEventListener('loadedmetadata',jump,{once:true});
    }
    gain.gain.setTargetAtTime(1,ctx.currentTime,.25);
    if(element.paused && !element.ended) element.play().catch(error=>{if(error?.name!=='AbortError') radio.available=false;});
  };
  radio.pause=()=>{
    if(!playing) return;
    playing=false;
    gain.gain.setTargetAtTime(0,ctx.currentTime,.06);
    window.clearTimeout(radio.fadeTimer);
    radio.fadeTimer=window.setTimeout(()=>element.pause(),320);
  };
  radio.stop=()=>{
    playing=false;
    window.clearTimeout(timer);
    window.clearTimeout(radio.fadeTimer);
    element.pause();
    element.removeAttribute('src');
  };
  return radio;
}
