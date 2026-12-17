import { direction } from './roadGraph.js';
import { roadSurface, roadWidth } from './features.js';
import { waterSurfaceAt } from './water.js';

const settings = {
  Walk: { speed: 2.25, response: 13, radius: .38, clearance: 1.85 },
  Microbus: { speed: 16, acceleration: 3.5, turn: 6.4, response: 2, radius: 1.08, clearance: 2.4 },
  Motorcycle: { speed: 20, acceleration: 7, turn: 2.8, response: 3.7, radius:.43, clearance:1.9 },
  Scooter: { speed: 15, acceleration: 4.8, turn: 2.3, response: 3.1, radius:.4, clearance:1.85 },
  Drive: { speed: 23, acceleration: 5.5, turn: 4.7, response: 2.8, radius: .95, clearance: 1.7 },
  Sail: { speed: 11, response: 2.3, radius: 1.05 },
  Fly: { speed: 72, response: 2.8, radius: 0 },
};
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
function drive(state, input, config, desired, dt) {
  const reversing = desired * state.speed < 0;
  const brake = input.brake || reversing;
  const target = brake ? 0 : desired;
  const rate = brake ? 10 : !desired ? 2.7 : desired < 0 ? 3.4 : config.acceleration;
  state.speed += clamp(target-state.speed, -rate*dt, rate*dt);
  state.steering = (state.steering ?? 0) + (clamp(input.steer || 0,-1,1)-(state.steering ?? 0)) * (1-Math.exp(-10*dt));
  const yaw = state.speed / (config.turn + .05 * state.speed ** 2);
  state.heading -= state.steering * yaw * dt;
}

export function sidewalkHeight(road,distance){
  if (!road.tags?.sidewalk?.match(/^(both|yes)$/)) return 0;
  const offset=distance-roadWidth(road)/2;
  return offset>=0 && offset<1.36?.15:0;
}

function bridgeAt(spatial, x, z) {
  const match = spatial.nearestRoad(x, z, 11, true);
  return match?.road.bridge && match.distance <= roadWidth(match.road) / 2 ? match : null;
}

export function movementHeight(mode, state, terrain, spatial) {
  const { x, z } = state;
  if (mode === 'Fly') return state.altitude;
  if (mode === 'Sail') {
    const water = spatial.waterAt(x, z);
    if (water) return waterSurfaceAt(water, terrain, x, z) + .16;
  }
  const match = spatial.nearestRoad(x,z,20,true);
  const step=match && sidewalkHeight(match.road,match.distance);
  return match && (step || match.distance <= roadWidth(match.road)/2)
    ? roadSurface(terrain,match.road,match.t,x,z)+step : terrain.heightAt(x,z)+.03;
}

export function advanceMovement(mode, state, input, dt, terrain, spatial, covered = () => true) {
  const config = mode==='Drive' ? settings[input.vehicle]??settings.Drive : settings[mode];
  const isWalk = mode === 'Walk';
  const isFly = mode === 'Fly';
  const response = 1 - Math.exp(-config.response * dt);
  const forward = input.forward;
  const steering = input.steer;
  const braking = mode === 'Drive' && input.brake;
  const right = isWalk || isFly ? input.strafe : 0;
  const normalized = forward && right ? Math.SQRT1_2 : 1;
  const desired = (braking ? 0 : forward) * config.speed * normalized
    * (isWalk && input.boost ? 2.35 : isFly && input.boost ? 1.85 : mode === 'Drive' && forward < 0 ? .4 : 1);
  if (mode==='Drive' && input.vehicle) drive(state,input,config,desired,dt);
  else {
    state.speed += (desired - state.speed) * (braking ? 1 - Math.exp(-9 * dt) : response);
    if (!isWalk) state.heading -= steering * dt * (isFly ? 1.05 : 1.85);
  }
  state.sideSpeed += (right * config.speed * normalized * (isWalk && input.boost ? 2.35 : 1) - state.sideSpeed) * response;
  if (isFly) {
    state.climb += (input.vertical * 55 - state.climb) * response;
    state.altitude += state.climb * dt;
  }

  const length = Math.hypot(state.speed * dt, state.sideSpeed * dt);
  const steps = Math.max(1, Math.ceil(length / (isFly ? 4 : .3)));
  for (let step = 0; step < steps; step++) {
    const dx = (Math.sin(state.heading) * state.speed - Math.cos(state.heading) * state.sideSpeed) * dt / steps;
    const dz = (Math.cos(state.heading) * state.speed + Math.sin(state.heading) * state.sideSpeed) * dt / steps;
    const x = clamp(state.x + dx, terrain.minX + 2, terrain.maxX - 2);
    const z = clamp(state.z + dz, terrain.minZ + 2, terrain.maxZ - 2);
    if (isFly) {
      state.x = x;
      state.z = z;
    } else if (mode === 'Sail') {
      const reach = 1.95;
      const lateral = config.radius;
      const sin = Math.sin(state.heading), cos = Math.cos(state.heading);
      if (![[0, 0], [sin * reach, cos * reach], [-sin * reach, -cos * reach],
        [cos * lateral, -sin * lateral], [-cos * lateral, sin * lateral]]
        .every(([ax, az]) => spatial.waterAt(x + ax, z + az))) {
        state.speed = 0;
        break;
      }
      state.x = x;
      state.z = z;
    } else if (mode === 'Drive') {
      const road = spatial.nearestRoad(x, z, 15, false, input.vehicle);
      const way = direction(road?.road.tags??{},input.vehicle);
      const points = road?.road.points;
      const wrongWay = way && way*((points[1][0]-points[0][0])*dx+(points[1][1]-points[0][1])*dz)<-1e-5;
      if (!road || wrongWay || !covered(x,z) || road.distance > roadWidth(road.road) / 2 + .75
        || (!road.road.bridge && spatial.waterAt(x, z))
        || spatial.blocksBuilding(x, z, config.radius, config.clearance)
        || input.obstacles?.some(p=>{
          if(p.hidden) return false;
          const gap=Math.hypot(p.x-x,p.z-z);
          return gap<config.radius+({Car:1.8,Taxi:1.8,Bus:3.8,Microbus:2.5,Delivery:2.4}[p.kind]??.7)
            && gap<=Math.hypot(p.x-state.x,p.z-state.z);
        })) {
        state.speed = 0;
        break;
      }
      state.x = x;
      state.z = z;
    } else {
      function passable(px, pz) {
        if(input.shuttle){
          const bus=input.shuttle,dx=px-bus.x,dz=pz-bus.z;
          if(Math.abs(dx*Math.cos(bus.heading)-dz*Math.sin(bus.heading))<1.3 &&
            Math.abs(dx*Math.sin(bus.heading)+dz*Math.cos(bus.heading))<3.01) return false;
        }
        return covered(px, pz) && (!spatial.waterAt(px, pz) || bridgeAt(spatial, px, pz))
          && !spatial.blocksBuilding(px, pz, config.radius, config.clearance)
          && Math.abs(terrain.heightAt(px, pz) - terrain.heightAt(state.x, state.z)) < .6;
      }
      if (passable(x, z)) {
        state.x = x;
        state.z = z;
      } else if (passable(x, state.z)) state.x = x;
      else if (passable(state.x, z)) state.z = z;
    }
  }
  if (isFly) {
    const ground = terrain.heightAt(state.x, state.z);
    state.altitude = clamp(state.altitude, ground + 10, ground + 1800);
  }
}
