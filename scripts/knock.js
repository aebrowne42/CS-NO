import { Script, scene, audio, vec } from 'spritez';
import { hud } from './hud.js';

const WIDE = 0.32, TALL = 0.72;   // half of the player's size, a bit less than real, so a near miss is a miss

// Whoever touches this gets thrown away: spinning bars, hammers, lasers. It works on boxes, and they need no physics.
export default class Knock extends Script {
  static props = {
    power: 13,      // how hard it throws you
    up: 7,          // and how high
    sound: 'thud',  // thud or zap
  };

  start() {
    this.player = scene.find('Player');
    this.quiet = 0;   // seconds until it can hit again
  }

  update(dt) {
    this.quiet -= dt;
    const { node } = this.object, at = this.player.position;
    node.updateWorldMatrix(true, false);
    // Where the player is as seen from this box: from -0.5 to 0.5 is inside it.
    const spot = node.worldToLocal(vec(at.x, at.y, at.z)), size = node.getWorldScale(vec(1, 1, 1));
    const { was } = this;
    this.was = node.matrixWorld.clone();
    if (this.quiet > 0 || dt <= 0 || !was) return;
    const inside = (k, extra) => Math.abs(spot[k]) * size[k] < size[k] / 2 + extra;
    if (!inside('x', WIDE) || !inside('y', TALL) || !inside('z', WIDE)) return;

    // It throws you the way it moves. When it hangs still, you bounce back to where you came from.
    const body = this.player.getScript('player'), way = vec(at.x, at.y, at.z).sub(spot.applyMatrix4(was)).setY(0);
    if (way.length() < dt * 1.5) way.set(-body.move.x, 0, -body.move.z);
    way.normalize().multiplyScalar(this.power);
    this.quiet = 0.6;
    body.move.set(0, 0, 0);
    body.blast(way.x, this.up, way.z);
    hud.bump();
    if (this.sound === 'zap') audio.beep({ from: 1800, to: 120, time: 0.25, wave: 'sawtooth', volume: 0.16 });
    else audio.beep({ from: 200, to: 50, time: 0.22, wave: 'square', volume: 0.22 });
  }
}
