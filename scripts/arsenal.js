import { Script, input, clamp, lerp } from 'spritez';
import { hud } from './hud.js';
import { readyBeam } from './beam.js';
import { readySwarm } from './swarm.js';

// Sits on the Eyes and decides which gun is in your hands. Number keys or the mouse wheel.
// It also makes the gun feel heavy: it lags behind when you turn, bobs when you run and dips when you land. Your aim does not move.
export default class Arsenal extends Script {
  static props = { swaying: 1 };   // 0 keeps the gun perfectly still, 2 makes it swing twice as much

  start() {
    readyBeam();
    readySwarm();
    this.guns = this.object.children.filter((c) => c.getScript('weapon'));
    this.arm = this.object.children.map((c) => c.getScript('melee')).find(Boolean);
    this.hidden = false;   // true while looking from outside
    this.sway = { x: 0, y: 0, z: 0, tilt: 0, turn: 0, lean: 0 };
    this.steps = 0;        // counts footsteps
    this.raise = 1;        // 0 right after changing guns, 1 when it is up
    this.dip = 0;
    this.dipSpeed = 0;
    this.lag = { turn: 0, tilt: 0 };
    this.select(0);
  }

  usable(i) {
    const gun = this.guns[i].getScript('weapon');
    return gun.owned && gun.ammo !== 0;
  }

  select(i) {
    this.current = i;
    this.raise = 0;
    this.refresh();
  }

  // Show only the gun being held, on screen and on the character model.
  refresh() {
    if (!this.guns) return;
    this.guns.forEach((gun, i) => {
      gun.getScript('weapon').active = i === this.current;
      gun.visible = i === this.current && !this.hidden;
    });
    const player = this.object.parent.getScript('player');
    if (player && player.fighter) player.fighter.getScript('fighter').hold(this.guns[this.current].name);
  }

  update(dt) {
    this.guns.forEach((gun, i) => {
      if (input.pressed(String(i + 1)) && this.usable(i) && i !== this.current) this.select(i);
    });
    if (input.mouse.wheel) {
      const step = input.mouse.wheel > 0 ? 1 : this.guns.length - 1;
      let i = this.current;
      do i = (i + step) % this.guns.length; while (!this.usable(i));
      if (i !== this.current) this.select(i);
    }
    if (!this.usable(this.current)) this.select(0);   // out of ammo: back to the ray gun
    this.move(dt);

    hud.gun(this.guns.map((gun, i) => ({ name: gun.name, usable: this.usable(i), held: i === this.current })), this.guns[this.current].getScript('weapon').ammo);
  }

  move(dt) {
    if (dt <= 0) return;
    const player = this.object.parent, body = player.getScript('player');
    const turned = player.rotation.y - (this.lastTurn ?? player.rotation.y), tilted = this.object.rotation.x - (this.lastTilt ?? this.object.rotation.x);
    this.lastTurn = player.rotation.y;
    this.lastTilt = this.object.rotation.x;
    const ease = Math.min(1, dt * 9);
    this.lag.turn = lerp(this.lag.turn, clamp(turned / dt * 0.02, -5, 5), ease);
    this.lag.tilt = lerp(this.lag.tilt, clamp(tilted / dt * 0.02, -4, 4), ease);

    // Landing pushes the gun down, and a spring brings it back.
    const fall = player.velocity.y;
    if (player.grounded && !this.wasGrounded) this.dipSpeed -= clamp(-(this.lastFall ?? 0) * 0.03, 0, 0.45);
    this.wasGrounded = player.grounded;
    this.lastFall = fall;
    this.dipSpeed += (-this.dip * 160 - this.dipSpeed * 16) * dt;
    this.dip += this.dipSpeed * dt;

    const pace = player.grounded && body.move ? Math.min(1.3, Math.hypot(body.move.x, body.move.z) / 11) : 0;
    this.pace = lerp(this.pace ?? 0, pace, Math.min(1, dt * 8));
    this.steps += dt * (3 + this.pace * 9);
    this.raise = Math.min(1, this.raise + dt * 5);
    const down = (1 - this.raise) ** 2, s = this.swaying, bob = this.pace * s;
    this.sway.x = (Math.cos(this.steps) * 0.011 * bob - this.lag.turn * 0.003 * s);
    this.sway.y = (-Math.abs(Math.sin(this.steps)) * 0.013 * bob + Math.sin(this.steps * 0.35) * 0.0015 + this.dip * s - this.lag.tilt * 0.003 * s) - down * 0.22;
    this.sway.z = 0;
    this.sway.tilt = this.lag.tilt * 0.9 * s - down * 38 + this.dip * 60 * s;
    this.sway.turn = this.lag.turn * 0.9 * s;
    this.sway.lean = (Math.cos(this.steps) * 1.1 * bob - input.x * 2.2 * s * Math.min(1, this.pace + 0.4) + this.lag.turn * 0.8 * s);
  }

  // Called by pickups.
  give(name, ammo) {
    const i = this.guns.findIndex((gun) => gun.name === name);
    if (i < 0) return;
    const gun = this.guns[i].getScript('weapon');
    gun.owned = true;
    gun.ammo = Math.max(0, gun.ammo) + ammo;
    this.select(i);
  }
}
