import { bridgeHeightAt, roadWidth } from './features.js';
import { waterSurfaceAt } from './water.js';

const settings = {
  Walk: { speed: 4.8, response: 11, radius: .38, clearance: 1.85 },
  Drive: { speed: 23, response: 2.8, radius: .95, clearance: 1.7 },
  Sail: { speed: 11, response: 2.3, radius: 1.05 },
  Fly: { speed: 72, response: 2.8, radius: 0 },
};
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const angleDelta = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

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
  const bridge = bridgeAt(spatial, x, z);
  return bridge ? bridgeHeightAt(terrain, bridge.road.points, bridge.t) : terrain.heightAt(x, z) + .05;
}

export function advanceMovement(mode, state, input, dt, terrain, spatial, covered = () => true) {
  const config = settings[mode];
  const isWalk = mode === 'Walk';
  const isFly = mode === 'Fly';
  const response = 1 - Math.exp(-config.response * dt);
  const forward = input.forward;
  const steering = input.steer;
  const braking = mode === 'Drive' && input.brake;
  const right = isWalk || isFly ? input.strafe : 0;
  const normalized = forward && right ? Math.SQRT1_2 : 1;
  const desired = (braking ? 0 : forward) * config.speed * normalized
    * (isFly && input.boost ? 1.85 : mode === 'Drive' && forward < 0 ? .4 : 1);
  state.speed += (desired - state.speed) * (braking ? 1 - Math.exp(-9 * dt) : response);
  const steerScale = mode === 'Drive' ? Math.min(1, Math.abs(state.speed) / 2) * Math.sign(state.speed) : 1;
  if (!isWalk) state.heading -= steering * dt * (isFly ? 1.05 : 1.85) * steerScale;
  state.sideSpeed += (right * config.speed * normalized - state.sideSpeed) * response;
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
      const road = spatial.nearestRoad(x, z, 10);
      if (!road || road.distance > roadWidth(road.road) / 2 + .75
        || (!road.road.bridge && spatial.waterAt(x, z))
        || spatial.blocksBuilding(x, z, config.radius, config.clearance)) {
        state.speed = 0;
        break;
      }
      state.x = x;
      state.z = z;
      if (!steering && Math.abs(state.speed) > .2) {
        const [[ax, az], [bx, bz]] = road.road.points;
        const bearing = Math.atan2(bx - ax, bz - az);
        const forwardBearing = Math.abs(angleDelta(state.heading, bearing)) > Math.PI / 2 ? bearing + Math.PI : bearing;
        state.heading += angleDelta(state.heading, forwardBearing) * (1 - Math.exp(-3 * dt / steps));
      }
    } else {
      function passable(px, pz) {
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
