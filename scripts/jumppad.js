import { Script, audio } from 'spritez';
import { mind } from './health.js';

// Throws the player or a bot into the air.
export default class JumpPad extends Script {
  static props = { power: 15 };

  onTrigger(other) {
    const body = mind(other);
    if (!body?.launch) return;
    body.launch(this.power);
    if (other.hasTag('player')) audio.beep({ from: 150, to: 700, time: 0.25, wave: 'triangle', volume: 0.3 });
  }
}
