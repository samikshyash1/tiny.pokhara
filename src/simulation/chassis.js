export const wheels={
  Motorcycle:[.305,1.348],Scooter:[.237,1.348],Car:[.33,2.58],Taxi:[.33,2.58],
  Microbus:[.364,3.44],Bus:[.42,5.12],Delivery:[.42,3.136],
};

export function chassis(actor,distance,steering,height){
  const [radius,base]=wheels[actor.kind];
  actor.phase+=distance/radius;
  actor.steering=Math.max(-1,Math.min(1,steering));
  const front=height(base/2),rear=height(-base/2);
  actor.pitch=-Math.atan2(front-rear,base);
  actor.y=(front+rear)/2;
  const bike=radius<.31;
  actor.roll=bike?actor.steering*Math.min(.21,Math.abs(actor.speed)*.035):0;
  actor.bob=Math.sin(actor.phase*.52)*Math.min(.018,Math.abs(actor.speed)*.0025);
}
