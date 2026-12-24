// Live weather shared by the renderer, pedestrians and audio. World eases
// `rain` towards `target` every frame so showers build and clear gradually.
export const sky={rain:0,target:0};

export function easeRain(state,dt){
  const rate=state.target>state.rain?1/18:1/30;
  state.rain+=Math.max(-rate*dt,Math.min(rate*dt,state.target-state.rain));
  return state.rain;
}

// A shower cycle: a dry spell, a drizzle, a downpour of varying strength, then easing off.
export function showerPlan(random=Math.random,first=false){
  const pour=.65+random()*.35;
  return [
    {level:0,seconds:first?35+random()*40:110+random()*160},
    {level:.3,seconds:12+random()*14},
    {level:pour,seconds:40+random()*70},
    {level:pour*.4,seconds:15+random()*20},
  ];
}
