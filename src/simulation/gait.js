// Advance by measured travel, including sliding along walls. A stalled player rests.
export function gait(actor, distance, dt) {
  const speed = distance / Math.max(dt, .0001);
  const blend = 1 - Math.exp(-dt * 14);
  actor.stride += (Math.min(1, speed / 1.45) - actor.stride) * blend;
  const run = actor.run ?? 0;
  actor.run = run + (Math.min(1, Math.max(0, (speed - 2.3) / 2)) - run) * blend;
  actor.phase += distance * 2 * Math.PI / (1.65 + actor.run * 1.05);
  actor.breath = (actor.breath ?? 0) + dt * 2.4;
}

export function foot(phase, side, stride, run) {
  const t = (phase / (2 * Math.PI) + (side < 0 ? .5 : 0)) % 1;
  const contact = .5 - .18 * run;
  const swing = Math.max(0, (t - contact) / (1 - contact));
  const reach = (1.65 + run * 1.05) * contact * stride;
  return {
    z: reach * (t < contact ? .5 - t/contact : -.5 * Math.cos(Math.PI * swing)),
    y: .08 + (.13 + .22 * run) * Math.sin(Math.PI * swing) * stride,
  };
}

// Bend toward the toes, with a soft limit near full extension. The ankle
// remains fixed to its contact trajectory as weight shifts over that leg.
export function knee(hip,hz,ankle,az){
  const dy=hip-ankle,dz=az-hz;
  const length=Math.hypot(dy,dz);
  const bend=Math.sqrt(Math.max(.0013,.414**2-length**2/4));
  return {ky:(hip+ankle)/2+bend*dz/length,kz:(hz+az)/2+bend*dy/length};
}
