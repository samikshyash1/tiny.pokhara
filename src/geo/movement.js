import { roadSurface, roadWidth } from './features.js';

// Walking pace in m/s; running (Shift or the Run toggle) multiplies it.
const walk = { speed: 2.25, response: 13, radius: .38, clearance: 1.85 };
const run = 2.35;
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

function sidewalkHeight(road,distance){
  if (!road.tags?.sidewalk?.match(/^(both|yes)$/)) return 0;
  const offset=distance-roadWidth(road)/2;
  return offset>=0 && offset<1.36?.15:0;
}

function bridgeAt(spatial, x, z) {
  const match = spatial.nearestRoad(x, z, 11, true);
  return match?.road.bridge && match.distance <= roadWidth(match.road) / 2 ? match : null;
}

// The surface underfoot or under a wheel: the road deck plus any raised sidewalk, else the terrain.
export function groundHeight(state, terrain, spatial) {
  const { x, z } = state;
  const match = spatial.nearestRoad(x,z,20,true);
  const step=match && sidewalkHeight(match.road,match.distance);
  return match && (step || match.distance <= roadWidth(match.road)/2)
    ? roadSurface(terrain,match.road,match.t,x,z)+step : terrain.heightAt(x,z)+.03;
}

// One frame of walking: ease towards the pressed direction, then step in small increments so
// walls, water, steep edges, unloaded tiles and the parked microbus stop the walker.
export function advanceWalk(state, input, dt, terrain, spatial, covered = () => true) {
  const response = 1 - Math.exp(-walk.response * dt);
  const { forward, strafe: right } = input;
  const normalized = forward && right ? Math.SQRT1_2 : 1;
  const pace = walk.speed * normalized * (input.boost ? run : 1);
  state.speed += (forward * pace - state.speed) * response;
  state.sideSpeed += (right * pace - state.sideSpeed) * response;

  function passable(px, pz) {
    if(input.shuttle){
      const bus=input.shuttle,dx=px-bus.x,dz=pz-bus.z;
      if(Math.abs(dx*Math.cos(bus.heading)-dz*Math.sin(bus.heading))<1.3 &&
        Math.abs(dx*Math.sin(bus.heading)+dz*Math.cos(bus.heading))<3.01) return false;
    }
    return covered(px, pz) && (!spatial.waterAt(px, pz) || bridgeAt(spatial, px, pz))
      && !spatial.blocksBuilding(px, pz, walk.radius, walk.clearance)
      && Math.abs(terrain.heightAt(px, pz) - terrain.heightAt(state.x, state.z)) < .6;
  }
  const length = Math.hypot(state.speed * dt, state.sideSpeed * dt);
  const steps = Math.max(1, Math.ceil(length / .3));
  for (let step = 0; step < steps; step++) {
    const dx = (Math.sin(state.heading) * state.speed - Math.cos(state.heading) * state.sideSpeed) * dt / steps;
    const dz = (Math.cos(state.heading) * state.speed + Math.sin(state.heading) * state.sideSpeed) * dt / steps;
    const x = clamp(state.x + dx, terrain.minX + 2, terrain.maxX - 2);
    const z = clamp(state.z + dz, terrain.minZ + 2, terrain.maxZ - 2);
    if (passable(x, z)) {
      state.x = x;
      state.z = z;
    } else if (passable(x, state.z)) state.x = x;
    else if (passable(state.x, z)) state.z = z;
  }
}
