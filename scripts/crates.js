import { Script, scene, audio } from 'spritez';

// Crates that stack themselves up again. Put an object with this script next to a pile of crates: it looks after all crates near it.
export default class Crates extends Script {
  static props = {
    reach: 5,          // crates within this many metres belong to it
    backAfter: 2,      // seconds after the last one fell
    patience: 14,      // if some are still up and nothing happens for this long, it tidies up anyway
  };

  start() {
    this.pile = scene.findAll('crate').filter((c) => c.distanceTo(this.object) < this.reach).map((crate) => ({ crate, at: crate.position.clone(), turn: crate.rotation.clone() }));
    this.off = 0;     // how many are not in their place
    this.quiet = 0;   // seconds since that last changed
  }

  update(dt) {
    const off = this.pile.filter(({ crate, at }) => crate.position.distanceTo(at) > 0.8).length;
    if (off > this.off) {
      scene.find('Game')?.getScript('game')?.scored('crates', off - this.off);
      this.quiet = 0;
    }
    this.off = off;
    this.quiet += dt;
    if (off && this.quiet > (off === this.pile.length ? this.backAfter : this.patience)) this.tidy();
  }

  tidy() {
    for (const { crate, at, turn } of this.pile) {
      crate.position.copy(at);
      crate.rotation.copy(turn);
      crate.stop();
    }
    this.off = 0;
    scene.flash({ position: this.object.position, color: '#9fe8ff', brightness: 0.5, range: this.reach * 2, time: 0.4 });
    audio.beep({ from: 200, to: 900, time: 0.3, wave: 'triangle', volume: 0.12 });
  }
}
