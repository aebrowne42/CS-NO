import { Script, scene } from 'spritez';

// The script that runs a fighter or a target. It has functions such as died(), blast() and launch().
export const mind = (object) => ['player', 'bot', 'dummy', 'target'].map((name) => object.getScript(name)).find(Boolean);

// Hit points for the player, the bots and things to practise on.
export default class Health extends Script {
  static props = { max: 100, killHeals: 30, safeSeconds: 1.5 };

  start() { this.reset(); }

  reset() {
    this.amount = this.max;
    this.dead = false;
    this.safe = this.safeSeconds;   // nobody can hurt you right after you appear
  }

  update(dt) { this.safe -= dt; }

  heal() { if (!this.dead) this.amount = Math.min(this.max, this.amount + this.killHeals); }

  // `from` is whoever fired the shot.
  hurt(damage, from) {
    const remote = this.object.getScript('remote');
    if (remote) return remote.hurt(damage, from);   // another computer looks after this one
    const match = this.match();
    if (this.dead || this.safe > 0 || (match && match.over)) return;
    this.amount -= damage;
    const shooter = from && from.alive && from.getScript('player');
    if (shooter) shooter.hitSomeone();
    if (this.amount <= 0) this.die(from);
  }

  die(from) {
    if (this.dead) return;
    this.dead = true;
    this.amount = 0;
    mind(this.object).died(from);
    const match = this.match();
    if (match) match.killed(this.object, from);
  }

  match() {
    const game = scene.find('Game');
    return game && game.getScript('match');
  }
}
