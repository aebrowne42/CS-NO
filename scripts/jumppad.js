import { Script, audio } from 'spritez';
import { mind } from './health.js';

// Throws the player or a bot into the air.
export default class JumpPad extends Script {
  static props = {
    power: 15,
    forward: 0,   // above 0 it is a cannon: it also throws the player this fast toward where the pad is turned
  };

  onTrigger(other) {
    const body = mind(other);
    if (!body?.launch) return;
    body.launch(this.power);
    if (this.forward && other.hasTag('player')) {
      body.move.copy(this.object.forward).multiplyScalar(this.forward);
      body.bonus = Math.max(0, body.topSpeed - body.speed);   // or the air would slow you down at once
    }
    if (other.hasTag('player')) audio.beep({ from: 150, to: 700, time: 0.25, wave: 'triangle', volume: 0.3 });
  }
}
